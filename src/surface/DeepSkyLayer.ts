import { AdditiveBlending, DataTexture, Group, LinearFilter, Matrix3, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import type { Loader } from '../core/Loader';
import { edgeAlpha } from '../galaxy/objects/edgeMask';
import { mulMat3Vec, radecToVec, type Mat3 } from './astro';
import { objectRadiusDeg, SKY_OBJECTS, type SkyObject } from './deepSkyCatalog';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * Nebulae, galaxies and clusters on the surface sky. Each object is a flat quad on the tangent plane
 * at its RA/Dec (y to the north, x to the west), drawn in two parts:
 *  - the naked-eye glow: a soft ellipse of its true size, as bright as its magnitude and area allow
 *    under this sky (it follows the limiting magnitude, so a city sees M31 as nothing and a dark site
 *    as a long smudge);
 *  - the picture (Hubble, Webb, ESO …, the same ones the galaxy view uses), fading in as you zoom
 *    until it fills enough of the screen: what a telescope or a long exposure shows.
 * The quads are lifted by refraction like the stars, are dimmed by air mass and are hidden under the
 * horizon. They sit between the Milky Way and the stars, and the sky dome's light adds over them.
 */

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform mat3 uEq;
uniform float uRefract;
uniform vec3 uC;
uniform vec3 uE;
uniform vec3 uN;
uniform vec2 uHalf;
varying vec2 vLoc;
varying float vAlt;
const float DEG = 0.017453292519943295;
void main() {
  vLoc = position.xy * 2.0 * uHalf;
  // Tangent plane at (ra, dec): x to the west (east is left on the sky), y to the north.
  vec3 d = normalize(uEq * normalize(uC - uE * vLoc.x + uN * vLoc.y));
  float h = asin(clamp(d.y, -1.0, 1.0)) / DEG;
  if (uRefract > 0.0 && h > -2.0) {
    float hh = max(h, -1.0);
    float R = 1.02 / tan((hh + 10.3 / (hh + 5.11)) * DEG) / 60.0;
    float h2 = (h + R) * DEG;
    vec2 hz = normalize(d.xz + vec2(1e-9));
    d = vec3(hz.x * cos(h2), sin(h2), hz.y * cos(h2));
  }
  vAlt = d.y;
  vec4 p = skyProject(viewMatrix * vec4(d * 38.0, 1.0));
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uMask; // where the picture shows (r), rows top-down
uniform vec3 uSky; // its own sky level, taken off
uniform float uHasMap;
uniform float uPhoto;
uniform float uGlow;
uniform float uGround;
uniform vec3 uColor;
uniform vec2 uGlowAxes;
uniform vec2 uGlowDir;
uniform vec2 uPhotoSize;
uniform vec2 uAnchor;
uniform vec2 uTurn; // the picture's turn on the sky (cos, sin)
uniform vec2 uShift; // where its anchor lies from RA/Dec
varying vec2 vLoc;
varying float vAlt;
void main() {
  float above = uGround > 0.5 ? smoothstep(-0.004, 0.006, vAlt) : 1.0;
  if (above <= 0.0) discard;
  vec3 col = vec3(0.0);
  if (uGlow > 0.0) {
    float u = dot(vLoc, uGlowDir) / uGlowAxes.x;
    float v = dot(vLoc, vec2(-uGlowDir.y, uGlowDir.x)) / uGlowAxes.y;
    float r2 = u * u + v * v;
    // A soft body plus a brighter core.
    float g = 0.75 * exp(-r2 * 1.3) + 0.55 * exp(-r2 * 9.0);
    col += uColor * g * uGlow;
  }
  if (uPhoto > 0.0 && uHasMap > 0.5) {
    vec2 o = vLoc - uShift;
    o = vec2(o.x * uTurn.x + o.y * uTurn.y, o.y * uTurn.x - o.x * uTurn.y);
    vec2 uv = vec2(uAnchor.x, 1.0 - uAnchor.y) + o / uPhotoSize;
    float e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    if (e > 0.0) {
      vec3 c = texture2D(uMap, uv).rgb;
      c = max(c - uSky, vec3(0.0)) * 1.25;
      col += c * uPhoto * texture2D(uMask, vec2(uv.x, 1.0 - uv.y)).r;
    }
  }
  gl_FragColor = vec4(col * above, 1.0);
}
`;

const DEG = Math.PI / 180;
/** The fade is worked out on a small copy of the picture. */
const MASK_N = 128;

/** The picture's fade along its own shapes, never along its frame, and its sky level (linear). */
function pictureMask(px: Uint8ClampedArray, wide: boolean, field: boolean): { mask: DataTexture; sky: [number, number, number] } {
  const lin = new Float32Array(MASK_N * MASK_N * 3);
  for (let k = 0; k < MASK_N * MASK_N; k++)
    for (let c = 0; c < 3; c++) {
      const v = px[k * 4 + c] / 255;
      lin[k * 3 + c] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }
  const { alpha, sky } = edgeAlpha(lin, MASK_N, wide, field);
  const data = new Uint8Array(MASK_N * MASK_N * 4);
  for (let k = 0; k < alpha.length; k++) data[k * 4] = Math.round(alpha[k] * 255);
  const mask = new DataTexture(data, MASK_N, MASK_N);
  mask.magFilter = mask.minFilter = LinearFilter;
  mask.needsUpdate = true;
  return { mask, sky };
}

interface Item {
  obj: SkyObject;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  c: Vector3;
  tex: Texture | null;
  texState: 'none' | 'loading' | 'ready';
  hi: 'none' | 'loading' | 'ready';
  /** Visibility of the glow and of the picture (0…1), for labels and picking. */
  glow: number;
  photo: number;
  /** Naked-eye visibility incl. the picture, for labels. */
  vis: number;
}

export interface DeepSkyFrame {
  eq: Mat3;
  limit: number;
  fovDeg: number;
  radPerPx: number;
  atm: boolean;
  ground: boolean;
  /** 0 … 1: how much deep-sky pictures show (1 = layer on). */
  gain: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class DeepSkyLayer {
  readonly group = new Group();
  readonly items: Item[] = [];
  private readonly byId = new Map<string, Item>();
  private readonly shared = {
    uEq: { value: new Matrix3() },
    uRefract: { value: 1 },
    uGround: { value: 1 },
  };

  constructor(private readonly loader: Loader) {
    const geo = new PlaneGeometry(1, 1, 4, 4);
    for (const obj of SKY_OBJECTS) {
      const c = radecToVec(obj.ra * DEG, obj.dec * DEG);
      const cv = new Vector3(c[0], c[1], c[2]);
      const east = new Vector3(-Math.sin(obj.ra * DEG), Math.cos(obj.ra * DEG), 0);
      const north = new Vector3(-Math.sin(obj.dec * DEG) * Math.cos(obj.ra * DEG), -Math.sin(obj.dec * DEG) * Math.sin(obj.ra * DEG), Math.cos(obj.dec * DEG));
      const p = obj.photo;
      const photoW = p ? p.widthDeg * DEG : 0;
      const photoH = p ? photoW / p.aspect : 0;
      const anchor = p?.anchor ?? [0.5, 0.5];
      const glowA = Math.max(obj.majArcmin, 0.01) / 60 * DEG * 0.5 * 0.6;
      const glowB = Math.max(obj.minArcmin, 0.01) / 60 * DEG * 0.5 * 0.6;
      const glowExtent = obj.mag < 90 ? glowA * 3.2 : 0;
      // The quad holds the turned picture: its farthest corner on each axis.
      const roll = (p?.rollDeg ?? 0) * DEG;
      const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
      const shift = new Vector2(...(p?.shiftDeg ?? [0, 0])).multiplyScalar(DEG);
      let halfX = glowExtent;
      let halfY = glowExtent;
      if (p)
        for (const x of [-anchor[0] * photoW, (1 - anchor[0]) * photoW])
          for (const y of [(anchor[1] - 1) * photoH, anchor[1] * photoH]) {
            halfX = Math.max(halfX, Math.abs(shift.x + x * cos - y * sin));
            halfY = Math.max(halfY, Math.abs(shift.y + x * sin + y * cos));
          }
      const pa = obj.paDeg * DEG;
      const mat = new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...projUniforms,
          ...this.shared,
          uC: { value: cv },
          uE: { value: east },
          uN: { value: north },
          uHalf: { value: new Vector2(halfX, halfY) },
          uMap: { value: null as Texture | null },
          uMask: { value: null as Texture | null },
          uSky: { value: new Vector3() },
          uHasMap: { value: 0 },
          uPhoto: { value: 0 },
          uGlow: { value: 0 },
          uColor: { value: new Vector3(...obj.color) },
          uGlowAxes: { value: new Vector2(Math.max(glowA, 1e-5), Math.max(glowB, 1e-5)) },
          // Major axis: north through east → (x west, y north) = (−sin PA, cos PA).
          uGlowDir: { value: new Vector2(-Math.sin(pa), Math.cos(pa)) },
          uPhotoSize: { value: new Vector2(Math.max(photoW, 1e-6), Math.max(photoH, 1e-6)) },
          uAnchor: { value: new Vector2(anchor[0], anchor[1]) },
          uTurn: { value: new Vector2(cos, sin) },
          uShift: { value: shift },
        },
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      mesh.visible = false;
      this.group.add(mesh);
      const item: Item = { obj, mesh, c: cv, tex: null, texState: 'none', hi: 'none', glow: 0, photo: 0, vis: 0 };
      this.items.push(item);
      this.byId.set(obj.id, item);
    }
  }

  get(id: string): Item | undefined {
    return this.byId.get(id);
  }

  /** Where an object is now, in the view frame (unrefracted). */
  dirOf(id: string, eq: Mat3): [number, number, number] | null {
    const it = this.byId.get(id);
    return it ? mulMat3Vec(eq, [it.c.x, it.c.y, it.c.z]) : null;
  }

  private loadPicture(it: Item, hires: boolean): void {
    const p = it.obj.photo;
    if (!p) return;
    const path = `textures/${p.folder}/${p.file}_${hires ? '4k' : '1k'}.jpg`;
    if (hires) it.hi = 'loading';
    else it.texState = 'loading';
    this.loader
      .loadSampled(path, hires ? 0 : MASK_N)
      .then(({ tex: t, px }) => {
        t.generateMipmaps = true;
        t.needsUpdate = true;
        const u = it.mesh.material.uniforms;
        if (px) {
          const { mask, sky } = pictureMask(px, !!p.wide, !!p.field);
          u.uMask.value = mask;
          u.uSky.value.set(...sky);
        }
        u.uMap.value = t;
        u.uHasMap.value = 1;
        it.tex?.dispose();
        it.tex = t;
        if (hires) it.hi = 'ready';
        else it.texState = 'ready';
      })
      .catch(() => {
        if (hires) it.hi = 'ready';
        else it.texState = 'ready';
      });
  }

  update(f: DeepSkyFrame): void {
    this.shared.uEq.value.set(...f.eq);
    this.shared.uRefract.value = f.atm ? 1 : 0;
    this.shared.uGround.value = f.ground ? 1 : 0;
    const darkSky = smooth(2.5, 5.0, f.limit);
    for (const it of this.items) {
      const o = it.obj;
      const d = mulMat3Vec(f.eq, [it.c.x, it.c.y, it.c.z]);
      const alt = Math.asin(Math.max(-1, Math.min(1, d[1]))) / DEG;
      let ext = 1;
      if (f.atm) {
        const h = Math.max(alt, 0);
        const X = 1 / (Math.sin(h * DEG) + 0.50572 * Math.pow(h + 6.07995, -1.6364));
        ext = Math.pow(10, -0.4 * 0.25 * (Math.min(X, 30) - 1));
      }
      const hidden = f.ground && alt < -4;
      // Glow: brightness against the sky; large faint objects count for less than their magnitude says.
      let glow = 0;
      if (o.mag < 90 && !hidden) {
        const area = (Math.PI / 4) * o.majArcmin * o.minArcmin;
        const eff = o.mag + 0.8 * Math.log10(Math.max(1, area / 50));
        glow = Math.min(1, Math.max(0, (f.limit + 0.8 - eff) / 2.5)) * ext;
      }
      // Picture: the more of the screen it fills, the more it shows; city skies and daylight hide it.
      let photo = 0;
      const p = o.photo;
      if (p && !hidden) {
        const sizePx = (p.widthDeg * DEG) / f.radPerPx;
        photo = smooth(28, 130, sizePx) * darkSky * Math.sqrt(ext) * f.gain;
        if (photo > 0.02 && it.texState === 'none') this.loadPicture(it, false);
        if (photo > 0.3 && sizePx > 520 && it.hi === 'none') this.loadPicture(it, true);
      }
      // Overlap: when the picture shows, the smudge gives way.
      glow *= 1 - 0.75 * Math.min(1, photo * 1.5);
      it.glow = glow;
      it.photo = photo;
      it.vis = Math.max(glow, photo);
      const u = it.mesh.material.uniforms;
      // The glow's peak: about 0.2 for a bright, compact object; sparse for a large faint one.
      u.uGlow.value = glow * 0.22 * f.gain;
      u.uPhoto.value = photo * 0.95;
      it.mesh.visible = (u.uGlow.value > 0.001 || u.uPhoto.value > 0.002) && !hidden;
    }
  }

  /** Angular radius (deg) used for picking and fitting. */
  radiusDeg(it: Item): number {
    return objectRadiusDeg(it.obj);
  }
}
