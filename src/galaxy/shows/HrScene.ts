import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineSegments, Matrix3, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { equatorialToScene } from '../../physics/frames';
import { blackbodyLinear, saturate } from '../../utils/color';
import { inflate } from '../../utils/inflate.ts';

export interface HrMeta {
  near: number;
  of: number;
  clusters: { id: string; n: number; at: [number, number]; pc: number; myr: number }[];
}

type Knots = readonly (readonly [number, number])[];
const along = (t: Knots, x: number): number => {
  let i = 1;
  while (i < t.length - 1 && x > t[i][0]) i++;
  const [[a, p], [b, q]] = [t[i - 1], t[i]];
  return p + ((Math.min(Math.max(x, t[0][0]), t[t.length - 1][0]) - a) / (b - a)) * (q - p);
};
/** Colour BP − RP to temperature (K), and Johnson B − V to BP − RP: main sequence, Pecaut & Mamajek 2013. */
const KELVIN: Knots = [[-0.55, 32000], [-0.4, 25000], [-0.2, 14500], [0, 9700], [0.38, 7200], [0.59, 6550], [0.82, 5770], [0.98, 5280], [1.4, 4450], [1.84, 3850], [2.2, 3560], [2.8, 3210], [3.4, 2900], [4, 2650], [4.9, 2300]];
const FROM_BV: Knots = [[-0.32, -0.5], [-0.15, -0.2], [0, 0], [0.29, 0.38], [0.44, 0.59], [0.65, 0.82], [0.82, 0.98], [1.13, 1.4], [1.42, 1.84], [1.65, 2.5], [1.95, 3.1], [5.5, 4.4]];
export const kelvinOf = (c: number): number => along(KELVIN, c);
export const colourOf = (kelvin: number): number => along([...KELVIN].reverse().map(([c, k]) => [k, c] as const), kelvin);
export const fromBv = (bv: number): number => along(FROM_BV, bv);
/** Johnson V to Gaia G (Evans et al. 2018). */
export const gOf = (v: number, c: number): number => v - 0.0176 - 0.00686 * c - 0.1732 * c * c;
/** The Sun in Gaia's bands (Casagrande & VandenBerg 2018). */
export const SUN = { c: 0.82, m: 4.67 };

/** What the diagram's edges stand for. */
const C = [-0.75, 4.7] as const;
const M = [-8.6, 17] as const;
/** Kinds, as in the shader: main sequence, giants, white dwarfs. */
export const kindOf = (c: number, m: number): 0 | 1 | 2 => (m > 9.3 + 2.6 * c ? 2 : m < 3.5 && c > 0.9 - 0.12 * Math.max(0, 1 - m) ? 1 : 0);

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute vec4 aStar;   // colour, brightness, group, a number of its own
attribute vec3 aOwn;
uniform vec2 uGo[7];
uniform float uLight[7];
uniform mat3 uTurn;
uniform vec4 uAxes;     // colour from, 1 / span; brightness from, 1 / span
uniform vec2 uHalf;
uniform vec3 uKinds;
uniform float uPx;
uniform float uTime;
varying vec3 vColor;
varying float vGlow;
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
void main() {
  int g = int(aStar.z + 0.5);
  float x = (aStar.x - uAxes.x) * uAxes.y, y = (aStar.y - uAxes.z) * uAxes.w;
  // They set out one after another: the hot ones first, the bright ones first.
  float kx = ease(uGo[g].x * 1.7 - 0.7 * (0.65 * x + 0.35 * aStar.w));
  float ky = ease(uGo[g].y * 1.7 - 0.7 * (0.65 * y + 0.35 * aStar.w));
  vec3 s = uTurn * position;
  vec3 p = vec3(mix(s.x, (x * 2.0 - 1.0) * uHalf.x, kx), mix(s.y, (1.0 - y * 2.0) * uHalf.y, ky), mix(s.z, aOwn.z * 1.2, max(kx * 0.8, ky)));
  float air = sin(3.14159 * kx) + sin(3.14159 * ky);
  p += aOwn * air * 9.0;
  vec4 v = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * v;
  float set = max(kx, ky);
  // At home a star shines by its own light; in its row each counts the same.
  float power = clamp(pow(10.0, -0.13 * (aStar.y - 4.0)), 0.18, 5.0);
  float near = clamp(170.0 / -v.z, 0.5, 2.4);
  bool white = aStar.y > 9.3 + 2.6 * aStar.x;
  bool giant = !white && aStar.y < 3.5 && aStar.x > 0.9 - 0.12 * max(0.0, 1.0 - aStar.y);
  float kind = white ? uKinds.z : giant ? uKinds.y : uKinds.x;
  float own = g == 0 ? 1.0 : 1.35;
  float px = mix(1.1 * near * (0.7 + 0.8 * power), 1.55 * own * (giant ? 1.45 : 1.0), set) * uPx;
  float least = 1.6;
  float dim = min(1.0, px * px / (least * least));
  px = max(px, least);
  gl_PointSize = px * 2.6;
  float twinkle = 1.0 + 0.12 * sin(uTime * (1.0 + aStar.w * 2.0) + aStar.w * 90.0) * (1.0 - set);
  vColor = aColor * uLight[g] * dim * mix(1.0, kind, set) * mix(min(0.6 + 0.6 * power, 2.4), (g == 0 ? mix(0.42, 0.17, ky) : 0.5), set) * twinkle * (1.0 + 0.25 * air);
  vGlow = mix(0.22, g == 0 ? 0.03 : 0.12, set);
  if (uLight[g] < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vGlow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 11.0), halo = (1.0 - r) * (1.0 - r) * vGlow;
  gl_FragColor = vec4(vColor * (core + halo), 1.0);
}`;

/**
 * Real stars at their places round the Sun, and the same stars in the order of their colour and their light: the
 * Hertzsprung–Russell diagram. One draw call; every star knows both of its places.
 */
export class HrScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(36, 1, 1, 4000);
  meta: HrMeta | null = null;
  /** Naked-eye stars, and how many of them outshine the Sun. */
  naked = { n: 0, over: 0 };
  /** Shares of the near ones: fainter than the Sun, red dwarfs. */
  share = { faint: 0, red: 0 };
  readonly go = Array.from({ length: 7 }, () => new Vector2());
  readonly light = new Array<number>(7).fill(0);
  readonly kinds = new Vector3(1, 1, 1);
  /** Half width and height of the diagram, scene units. */
  readonly half = new Vector2(100, 60);
  yaw = 0;
  pitch = 0;
  private points: Points<BufferGeometry, ShaderMaterial> | null = null;
  private grid: LineSegments<BufferGeometry, ShaderMaterial> | null = null;
  private loading: Promise<void> | null = null;
  private time = 0;

  ready(): Promise<void> {
    return (this.loading ??= this.load().catch((e: unknown) => {
      this.loading = null;
      throw e;
    }));
  }

  private async load(): Promise<void> {
    const get = async (f: string) => {
      const r = await fetch(`${import.meta.env.BASE_URL}data/stars/${f}`);
      if (!r.ok) throw new Error(f);
      return r;
    };
    const [meta, packed, bright] = await Promise.all([get('hr.json').then((r) => r.json() as Promise<HrMeta>), get('hr.bin.z').then(async (r) => inflate(await r.arrayBuffer())), get('stars-3d.bin').then(async (r) => new Float32Array(await r.arrayBuffer()))]);
    const a = new Int16Array(packed.buffer, packed.byteOffset, packed.byteLength >> 1);
    const n = a.length / 5;
    const eye: number[] = [];
    for (let i = 0; i < bright.length; i += 5) {
      const d = Math.hypot(bright[i], bright[i + 1], bright[i + 2]);
      if (bright[i + 3] + 5 * Math.log10(d / 10) < 6.5 && bright[i + 3] > -9) eye.push(i);
    }
    const N = n + eye.length;
    const [pos, col, star, own] = [new Float32Array(N * 3), new Float32Array(N * 3), new Float32Array(N * 4), new Float32Array(N * 3)];
    const v = new Vector3();
    // The eye sees colour the better the more light: the shades are drawn somewhat stronger than they are.
    const shades = Array.from({ length: 256 }, (_, i) => {
      const c = saturate(blackbodyLinear(kelvinOf(C[0] + (i / 255) * (C[1] - C[0])), new Color()), 1.45);
      return [c.r, c.g, c.b];
    });
    const [ex, ey, ez] = [equatorialToScene(0, 0), equatorialToScene(90, 0), equatorialToScene(0, 90)];
    const put = (i: number, x: number, y: number, z: number, c: number, m: number, g: number) => {
      v.set(0, 0, 0).addScaledVector(ex, x).addScaledVector(ey, y).addScaledVector(ez, z).toArray(pos, i * 3);
      const s = shades[Math.max(0, Math.min(255, Math.round(((c - C[0]) / (C[1] - C[0])) * 255)))];
      col.set(s, i * 3);
      star.set([c, m, g, Math.random()], i * 4);
      own.set([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5], i * 3);
    };
    const at = (q: number, i: number, k: number) => a[q * n + i] / k;
    let [faint, red] = [0, 0];
    for (let i = 0; i < meta.near; i++) {
      const [c, m] = [at(3, i, 5000), at(4, i, 1500)];
      put(i, at(0, i, 300), at(1, i, 300), at(2, i, 300), c, m, 0);
      if (m > SUN.m) faint++;
      if (c > 1.84 && m > 7 && kindOf(c, m) === 0) red++;
    }
    this.share = { faint: faint / meta.near, red: red / meta.near };
    let from = meta.near;
    meta.clusters.forEach((k, j) => {
      const r: number[] = [];
      for (let i = from; i < from + k.n; i++) r.push(Math.hypot(at(0, i, 300), at(1, i, 300), at(2, i, 300)));
      // Each cluster fills the same room, whatever its size: they stand at very different distances.
      const s = 46 / [...r].sort((x, y) => x - y)[Math.floor(k.n * 0.9)];
      for (let i = from; i < from + k.n; i++) put(i, at(0, i, 300) * s, at(1, i, 300) * s, at(2, i, 300) * s, at(3, i, 5000), at(4, i, 1500), j + 2);
      from += k.n;
    });
    let over = 0;
    eye.forEach((q, j) => {
      const c = fromBv(bright[q + 4]);
      const m = gOf(bright[q + 3], c);
      if (m < SUN.m) over++;
      // Out to thousands of light years: drawn nearer, the farther the more.
      const d = Math.hypot(bright[q], bright[q + 1], bright[q + 2]);
      const s = (34 * Math.log1p(d / 25)) / d;
      put(n + j, bright[q] * s, bright[q + 1] * s, bright[q + 2] * s, c, m, 1);
    });
    this.naked = { n: eye.length, over: over / eye.length };
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aColor', new BufferAttribute(col, 3));
    g.setAttribute('aStar', new BufferAttribute(star, 4));
    g.setAttribute('aOwn', new BufferAttribute(own, 3));
    this.points = new Points(g, new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      uniforms: { uGo: { value: this.go }, uLight: { value: this.light }, uTurn: { value: new Matrix3() }, uAxes: { value: new Vector4(C[0], 1 / (C[1] - C[0]), M[0], 1 / (M[1] - M[0])) }, uHalf: { value: this.half }, uKinds: { value: this.kinds }, uPx: { value: 1 }, uTime: { value: 0 } },
    }));
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.lines();
    this.meta = meta;
  }

  /** Hairlines at the temperatures and brightnesses that are written beside them. */
  private lines(): void {
    const p: number[] = [];
    for (const k of TEMPS) p.push(this.unit(colourOf(k), 0).x, 1, 0, this.unit(colourOf(k), 0).x, -1, 0);
    for (const t of POWERS) p.push(-1, this.unit(0, SUN.m - 2.5 * t).y, 1, 1, this.unit(0, SUN.m - 2.5 * t).y, 1);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    this.grid = new LineSegments(g, new ShaderMaterial({
      vertexShader: 'uniform vec2 uHalf; uniform vec2 uOn; varying float vOn; void main() { vOn = position.z < 0.5 ? uOn.x : uOn.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uHalf, 0.0, 1.0); }',
      fragmentShader: 'varying float vOn; void main() { gl_FragColor = vec4(vec3(0.5, 0.56, 0.62) * vOn * 0.09, 1.0); }',
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uHalf: { value: this.half }, uOn: { value: this.axes } },
    }));
    this.grid.frustumCulled = false;
    this.grid.renderOrder = -1;
    this.scene.add(this.grid);
  }
  /** How far each axis has come out. */
  readonly axes = new Vector2();

  private unit(c: number, m: number): Vector2 {
    return new Vector2(((c - C[0]) / (C[1] - C[0])) * 2 - 1, 1 - ((m - M[0]) / (M[1] - M[0])) * 2);
  }

  /** A star's place in the diagram. */
  spot(c: number, m: number): Vector3 {
    const u = this.unit(c, m);
    return new Vector3(u.x * this.half.x, u.y * this.half.y, 0);
  }

  /** `room`: the free part of the window (px) the diagram fills; `deep`: 1 while the stars stand in space. */
  paint(room: { x0: number; y0: number; x1: number; y1: number }, deep: number, zoom: number, dt: number): void {
    const { camera, points } = this;
    if (!points) return;
    this.time += dt;
    const [W, H] = [window.innerWidth, window.innerHeight];
    const [w, h] = [room.x1 - room.x0, room.y1 - room.y0];
    this.half.set(100, Math.min(170, (100 * h) / w));
    // The whole of the near stars, or the whole diagram; both fill the room.
    const flat = 200 / w;
    const round = 205 / Math.min(w, h * 1.02);
    const unit = Math.exp(Math.log(flat) * (1 - deep) + Math.log(round) * deep) * zoom;
    const dist = (H * unit) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.aspect = W / H;
    camera.setViewOffset(W, H, W / 2 - (room.x0 + room.x1) / 2, H / 2 - (room.y0 + room.y1) / 2, W, H);
    const [ty, tp] = [this.yaw * (1 - deep), this.pitch * (1 - deep)];
    camera.position.set(Math.sin(ty) * Math.cos(tp), Math.sin(tp), Math.cos(ty) * Math.cos(tp)).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const u = points.material.uniforms;
    const [a, b] = [this.yaw * deep + this.spin, this.pitch * deep + 0.32];
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    (u.uTurn.value as Matrix3).set(ca, 0, sa, sb * sa, cb, -sb * ca, -cb * sa, sb, cb * ca);
    u.uPx.value = this.ratio * Math.max(0.8, Math.min(W, 1700) / 1500) * Math.min(1.8, 1 / Math.sqrt(zoom));
    u.uTime.value = this.time;
  }
  /** Pixels of the picture for one of the page. */
  ratio = 1;
  /** The slow turn of the stars in space (rad). */
  spin = 0;

  project(p: Vector3): { x: number; y: number } | null {
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z >= 0) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }

  dispose(): void {
    for (const o of [this.points, this.grid]) {
      o?.geometry.dispose();
      o?.material.dispose();
    }
  }
}

export const TEMPS = [30000, 10000, 7000, 5000, 4000, 3000, 2500];
/** Powers of ten of the Sun's light. */
export const POWERS = [4, 2, 0, -2, -4];
