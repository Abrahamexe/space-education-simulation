import { AdditiveBlending, BufferAttribute, DoubleSide, Group, Matrix3, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Texture } from 'three';
import type { Loader } from '../core/Loader';
import { radecToVec, type Vec3 } from './astro';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * Constellation figures: Johan Meuris's drawings from Stellarium's "modern" sky culture (Free Art
 * License), each pinned to the sky by three anchor stars. The linear map that sends the anchors' pixel
 * positions (x, y, 1) to their J2000 unit vectors is applied to a grid over the picture and every point
 * normalised back onto the sphere, as Stellarium does. Shown additively and faintly, under the stick
 * figures; refraction lifts them like the stars, and the ground hides what is below the horizon.
 * A picture loads the first time its constellation is looked at, all of them with the layer.
 */

interface ArtDef {
  id: string;
  file: string;
  w: number;
  h: number;
  anchors: [number, number, number, number][];
}

const DEG = Math.PI / 180;
const GRID = 10;

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform mat3 uEq;
uniform float uRefract;
varying vec2 vUv;
varying float vAlt;
const float DEG = 0.017453292519943295;
void main() {
  vUv = uv;
  vec3 d = normalize(uEq * position);
  float h = asin(clamp(d.y, -1.0, 1.0)) / DEG;
  if (uRefract > 0.0 && h > -2.0) {
    float hh = max(h, -1.0);
    float R = 1.02 / tan((hh + 10.3 / (hh + 5.11)) * DEG) / 60.0;
    float h2 = (h + R) * DEG;
    vec2 hz = normalize(d.xz + vec2(1e-9));
    d = vec3(hz.x * cos(h2), sin(h2), hz.y * cos(h2));
  }
  vAlt = d.y;
  vec4 p = skyProject(viewMatrix * vec4(d * 36.0, 1.0));
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform vec3 uTint;
varying vec2 vUv;
varying float vAlt;
void main() {
  float v = texture2D(uMap, vUv).r;
  gl_FragColor = vec4(uTint * v * uOpacity, 1.0);
}
`;

/** 3×3 inverse (row-major in, row-major out). */
function inv3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((x) => x / det);
}

export class ConstellationArt {
  readonly group = new Group();
  /** Shared by every figure. */
  readonly uniforms = {
    ...projUniforms,
    uEq: { value: new Matrix3() },
    uRefract: { value: 1 },
    uTint: { value: new Vector3(0.75, 0.82, 1.0) },
  };
  private defs: Promise<ArtDef[]> | null = null;
  private readonly wanted = new Set<string>();
  private readonly meshes = new Map<string, Mesh<PlaneGeometry, ShaderMaterial>>();

  constructor(private readonly loader: Loader) {}

  /** Fetch the picture of one constellation (once). */
  async want(id: string): Promise<void> {
    if (this.wanted.has(id)) return;
    this.wanted.add(id);
    this.defs ??= fetch(`${import.meta.env.BASE_URL}data/stars/conart.json`).then((r) => r.json() as Promise<ArtDef[]>);
    const def = (await this.defs).find((d) => d.id === id);
    const tex = def && (await this.loader.load(`textures/surface/conart/${def.file}`).catch(() => null));
    if (!def || !tex) return;
    const mesh = this.build(def, tex);
    this.meshes.set(id, mesh);
    this.group.add(mesh);
  }

  setOpacity(id: string, v: number): void {
    const m = this.meshes.get(id);
    if (!m) return;
    m.visible = v > 0.004;
    m.material.uniforms.uOpacity.value = v;
  }

  private build(def: ArtDef, tex: Texture): Mesh<PlaneGeometry, ShaderMaterial> {
    // M · (x, y, 1)ᵀ = anchor vector: M = V · P⁻¹ (columns per anchor).
    const P: number[] = [];
    const V: number[] = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const a = def.anchors[c];
      P.push(r === 0 ? a[0] : r === 1 ? a[1] : 1);
      const v: Vec3 = radecToVec(a[2] * DEG, a[3] * DEG);
      V.push(v[r]);
    }
    const Pi = inv3(P);
    const M = new Array(9).fill(0);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) M[r * 3 + c] += V[r * 3 + k] * Pi[k * 3 + c];
    const g = new PlaneGeometry(1, 1, GRID, GRID);
    const uv = g.getAttribute('uv') as BufferAttribute;
    const pos = g.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      // Picture x right, y down (from the top-left); uv has y up.
      const x = uv.getX(i);
      const y = 1 - uv.getY(i);
      const px = M[0] * x + M[1] * y + M[2];
      const py = M[3] * x + M[4] * y + M[5];
      const pz = M[6] * x + M[7] * y + M[8];
      const n = Math.hypot(px, py, pz);
      pos.setXYZ(i, px / n, py / n, pz / n);
    }
    const mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...this.uniforms, uMap: { value: tex }, uOpacity: { value: 0 } },
      transparent: true,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(g, mat);
    mesh.name = def.id;
    mesh.frustumCulled = false;
    mesh.renderOrder = 38;
    return mesh;
  }
}
