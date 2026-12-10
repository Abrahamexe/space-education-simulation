import { Vector3, type PerspectiveCamera } from 'three';

/**
 * How the sky is laid on the screen. Perspective is a camera's (straight lines stay straight, but the
 * edges stretch past ≈ 120°); stereographic keeps small shapes true (circles stay circles) and reaches
 * 200°+, as planetarium programs show it; fisheye (equidistant) spaces angles evenly from the centre,
 * so the whole sky fits in a circle like an all-sky camera. Every sky shader projects through
 * `skyProject`, and the same maths runs on the CPU for labels and picking.
 */

export type Projection = 'perspective' | 'stereographic' | 'fisheye';
export const PROJECTIONS: Projection[] = ['stereographic', 'perspective', 'fisheye'];
export const PROJ_MODE: Record<Projection, number> = { perspective: 0, stereographic: 1, fisheye: 2 };
/** Widest vertical field of view per projection (degrees). */
export const PROJ_MAX_FOV: Record<Projection, number> = { perspective: 120, stereographic: 200, fisheye: 220 };

/** Shared by every sky material (the same objects, so one write reaches all). */
export const projUniforms = {
  uProjMode: { value: 1 },
  uProjK: { value: 1 },
  uProjAspect: { value: 1 },
};

/** View-space → clip space. Callers that want the far plane keep using `.xyww`. */
export const SKY_PROJECT = /* glsl */ `
uniform int uProjMode;
uniform float uProjK;
uniform float uProjAspect;
vec4 skyProject(vec4 v) {
  if (uProjMode == 0) return projectionMatrix * v;
  float L = length(v.xyz);
  vec3 d = v.xyz / max(L, 1e-9);
  // Too far behind the viewer to draw: outside every clip plane. A triangle cut here is clipped
  // towards its own outward side (off screen), never back across the view.
  if (d.z > 0.985) return vec4(normalize(d.xy + vec2(1e-9)) * 4.0, 0.0, -1.0);
  vec2 xy;
  if (uProjMode == 1) {
    xy = 2.0 * d.xy / (1.0 - d.z);
  } else {
    float th = acos(clamp(-d.z, -1.0, 1.0));
    float r = length(d.xy);
    xy = r > 1e-9 ? d.xy / r * th : vec2(0.0);
  }
  xy *= uProjK;
  xy.x /= uProjAspect;
  float z = clamp((L - 0.05) / 199.95, 0.0, 1.0) * 2.0 - 1.0;
  return vec4(xy, z, 1.0);
}
`;

/** Scale so that half the vertical field of view reaches the screen's edge (NDC 1). */
export function projScale(p: Projection, fovDeg: number): number {
  const half = (fovDeg * Math.PI) / 360;
  if (p === 'stereographic') return 1 / (2 * Math.tan(half / 2));
  if (p === 'fisheye') return 1 / half;
  return 1 / Math.tan(half);
}

/** Pixels per radian at the centre of the view. */
export function pxPerRadCentre(p: Projection, fovDeg: number, heightPx: number): number {
  if (p === 'perspective') return heightPx / ((fovDeg * Math.PI) / 180);
  return (projScale(p, fovDeg) * heightPx) / 2;
}

const tmp = new Vector3();

/** World direction → NDC (x, y), or null when it can't be drawn. */
export function projectNdc(p: Projection, camera: PerspectiveCamera, d: Vector3, out: Vector3): Vector3 | null {
  tmp.copy(d).transformDirection(camera.matrixWorldInverse);
  if (p === 'perspective') {
    if (tmp.z >= -1e-6) return null;
    tmp.applyMatrix4(camera.projectionMatrix);
    return out.set(tmp.x, tmp.y, 0);
  }
  if (tmp.z > 0.985) return null;
  const k = projUniforms.uProjK.value;
  let x: number;
  let y: number;
  if (p === 'stereographic') {
    x = (2 * tmp.x) / (1 - tmp.z);
    y = (2 * tmp.y) / (1 - tmp.z);
  } else {
    const th = Math.acos(Math.max(-1, Math.min(1, -tmp.z)));
    const r = Math.hypot(tmp.x, tmp.y);
    x = r > 1e-9 ? (tmp.x / r) * th : 0;
    y = r > 1e-9 ? (tmp.y / r) * th : 0;
  }
  return out.set((x * k) / camera.aspect, y * k, 0);
}

/** NDC → world direction (unit). */
export function unprojectNdc(p: Projection, camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Vector3): Vector3 {
  if (p === 'perspective') return out.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
  const k = projUniforms.uProjK.value;
  const x = (ndcX * camera.aspect) / k;
  const y = ndcY / k;
  const r = Math.hypot(x, y);
  const th = p === 'stereographic' ? 2 * Math.atan(r / 2) : Math.min(r, Math.PI);
  const s = r > 1e-12 ? Math.sin(th) / r : 0;
  return out.set(x * s, y * s, -Math.cos(th)).transformDirection(camera.matrixWorld);
}
