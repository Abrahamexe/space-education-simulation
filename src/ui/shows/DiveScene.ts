import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Matrix3,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import type { Dive } from '../../config/dives';
import { column, fallSpeed, TABLE_N, type Column } from '../../physics/dives';
import marchFrag from '../../shaders/dives/march.frag?raw';
import showFrag from '../../shaders/dives/show.frag?raw';
import noise from '../../shaders/sunsets/noise.glsl?raw';
import { puffs } from './puffs';

const DEG = Math.PI / 180;
const VERT = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LUM = [0.2126, 0.7152, 0.0722];

/** What the instruments read at a height. */
export interface Reading {
  bar: number;
  kelvin: number;
  speed: number;
  /** Daylight, against the light of the Sun straight overhead above the Earth's air. */
  light: number;
}

/** The inside of an air: its light worked out beforehand by height, its clouds marched through. */
export class DiveScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(60, 1, 0.01, 100);
  dive: Dive | null = null;
  readonly sun = new Vector3(0, 0.6, -0.8);
  time = 0;
  private air: Column | null = null;
  private speeds: Float64Array = new Float64Array(0);
  private readonly known = new Map<string, { air: Column; speeds: Float64Array; tab: DataTexture }>();
  private readonly passScene = new Scene();
  private readonly passCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly march: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly show: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly rt = [0, 1].map(() => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, count: 2 }));
  private turn = 0;
  private frame = 0;
  private open = 1;
  private fresh = true;
  private readonly was = { h: 0, look: new Matrix3() };
  private flash = 0;
  private nextFlash = 1;
  private readonly u: Record<string, IUniform>;

  constructor(private readonly renderer: WebGLRenderer) {
    const val = <T>(value: T) => ({ value });
    this.u = {
      uLook: val(new Matrix3()), uLens: val(new Vector2()), uShift: val(new Vector2()), uPx: val(new Vector2()), uSpan: val(new Vector3()), uR: val(6371), uEye: val(1), uSun: val(this.sun), uDrift: val(new Vector2()), uTime: val(0),
    };
    const plate = (frag: string, extra: Record<string, IUniform>) => {
      const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms: { ...this.u, ...extra }, depthTest: false, depthWrite: false }));
      m.frustumCulled = false;
      return m;
    };
    this.march = plate(marchFrag, {
      uPx: val(new Vector2()), uTab: val(null), uPuffs: val(null), uDecks: val(0), uBox: val([0, 1, 2, 3].map(() => new Vector4())), uInk: val([0, 1, 2, 3].map(() => new Vector4())),
      uFrame: val(0), uFlash: val(new Vector4()), uOldLight: val(null), uOldThrough: val(null), uKeep: val(0),
    });
    this.show = plate(noise + showFrag, { uLight: val(null), uThrough: val(null), uWide: val(0.005), uFloorSun: val(new Vector3()), uFloorSky: val(new Vector3()), uSeven: val(7), uOpen: val(1) });
    this.passScene.add(this.march);
    this.show.material.defines = { KIND: 0 };
    this.scene.add(this.show);
  }

  static able(r: WebGLRenderer): boolean {
    return !!r.extensions.get('EXT_color_buffer_float');
  }

  async enter(d: Dive): Promise<void> {
    this.march.material.uniforms.uPuffs.value = await puffs();
    let k = this.known.get(d.id);
    if (!k) {
      const air = column(d.air, d.light);
      k = { air, speeds: fallSpeed(d.air, air, d.speed), tab: this.table(air) };
      this.known.set(d.id, k);
    }
    this.dive = d;
    this.air = k.air;
    this.speeds = k.speeds;
    const floor = d.ground ? 0 : k.air.low;
    (this.u.uSpan.value as Vector3).set(k.air.low, k.air.high, floor);
    this.u.uR.value = d.air.R;
    this.sun.set(0, d.light.mu0, -Math.sqrt(1 - d.light.mu0 ** 2));
    const m = this.march.material.uniforms;
    m.uTab.value = k.tab;
    m.uDecks.value = d.light.clouds.length;
    d.light.clouds.forEach((c, i) => {
      (m.uBox.value as Vector4[])[i].set(c.from, c.to, d.size[i], c.cover);
      const a = c.albedo;
      (m.uInk.value as Vector4[])[i].set((a[5] + a[6] + a[7]) / 3, (a[3] + a[4]) / 2, (a[0] + a[1]) / 2, c.ext);
    });
    const s = this.show.material.uniforms;
    this.faces[d.ground] ??= this.face(d.ground);
    this.show.material = this.faces[d.ground];
    s.uWide.value = (d.wide / 2) * DEG;
    const at = (t: Float32Array, i: number) => new Vector3(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]);
    const g = this.index(floor);
    (s.uFloorSun.value as Vector3).copy(at(k.air.sun, g));
    // Falling on level ground from all round.
    (s.uFloorSky.value as Vector3).copy(at(k.air.mean, g).multiplyScalar(Math.PI).addScaledVector(at(k.air.flow, g), -2 * Math.PI));
    this.fresh = true;
    this.flash = 0;
  }

  /** One picture's material for each kind of ground: they share what they are told. */
  private readonly faces: ShaderMaterial[] = [];
  private face(kind: number): ShaderMaterial {
    const from = this.show.material;
    if (kind === 0) return from;
    const m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: from.vertexShader, fragmentShader: from.fragmentShader, uniforms: from.uniforms, defines: { KIND: kind }, depthTest: false, depthWrite: false });
    return m;
  }

  private table(c: Column): DataTexture {
    const data = new Uint16Array(TABLE_N * 5 * 4);
    [c.ext, c.sca, c.mean, c.flow, c.sun].forEach((t, row) => {
      for (let i = 0; i < TABLE_N; i++) for (let q = 0; q < 3; q++) data[(row * TABLE_N + i) * 4 + q] = DataUtils.toHalfFloat(MathUtils.clamp(t[i * 3 + q], -6e4, 6e4));
    });
    const t = new DataTexture(data, TABLE_N, 5, RGBAFormat, HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.colorSpace = NoColorSpace;
    t.needsUpdate = true;
    return t;
  }

  private index(h: number): number {
    const c = this.air!;
    return MathUtils.clamp(Math.round(((h - c.low) / (c.high - c.low)) * (TABLE_N - 1)), 0, TABLE_N - 1);
  }

  private lum(t: Float32Array, i: number): number {
    return LUM.reduce((s, w, q) => s + w * t[i * 3 + q], 0);
  }

  read(h: number): Reading {
    const c = this.air!;
    const i = this.index(h);
    const down = Math.PI * this.lum(c.mean, i) - 2 * Math.PI * this.lum(c.flow, i) + this.dive!.light.mu0 * this.lum(c.sun, i);
    return { bar: c.P[i], kelvin: c.T[i], speed: this.speeds[i], light: Math.max(0, down) * this.dive!.sun };
  }

  /** Temperature against height, for the chart. */
  kelvin(h: number): number {
    return this.air!.T[this.index(h)];
  }

  /** How far the eye opens: for the light where it is, and for the bright clouds under it. */
  private wants(h: number, pitch: number): number {
    const c = this.air!;
    const here = this.lum(c.mean, this.index(h));
    let below = here;
    const reach = (c.high - c.low) * 0.12;
    for (let k = 1; k <= 12; k++) below = Math.max(below, this.lum(c.mean, this.index(h - (reach * k) / 12)) * 0.95);
    let seen = 0.35 * here + 0.65 * below + 1e-9;
    // Dark ground fills the picture at the end.
    const { ground } = this.dive!;
    if (ground === 1 || ground === 2) seen *= 1 + (0.9 * MathUtils.smoothstep(pitch, 5, 45) - 0.55 * (1 - MathUtils.smoothstep(pitch, 0, 30))) * (1 - MathUtils.smoothstep(h, 0.01, 1.2));
    // It never makes up for all of the dark, and in the deep it gives up: black is black.
    return 0.27 / (0.06 * (seen / 0.06) ** 0.94 + 0.00004);
  }

  /** yaw from the Sun, pitch, roll and opening in degrees. */
  paint(h: number, yaw: number, pitch: number, roll: number, fov: number, lift: number, dt: number, quiet: boolean): void {
    const d = this.dive;
    if (!d) return;
    const { u, camera, renderer } = this;
    this.time += dt;
    this.frame++;
    u.uTime.value = this.time;
    u.uEye.value = h;
    // Carried by the wind, much quicker than in truth as the fall is.
    (u.uDrift.value as Vector2).x += dt * Math.min(0.6, (d.wind / 1000) * 1.4) * MathUtils.smoothstep(h, 0, Math.max(1, d.chute * 0.1));
    const [W, H] = [window.innerWidth, window.innerHeight];
    camera.aspect = W / H;
    camera.fov = fov;
    const [y, p] = [yaw * DEG, pitch * DEG];
    camera.position.set(0, 0, 0);
    camera.up.set(0, 1, 0);
    camera.lookAt(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    camera.rotateZ(roll * DEG);
    if (lift) camera.setViewOffset(W, H, 0, (lift * H) / 2, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const lens = Math.tan((fov * DEG) / 2);
    (u.uLens.value as Vector2).set(lens * camera.aspect, lens);
    (u.uShift.value as Vector2).set(0, -lift);
    const look = u.uLook.value as Matrix3;
    look.setFromMatrix4(camera.matrixWorld);
    const size = renderer.getDrawingBufferSize(new Vector2());
    (u.uPx.value as Vector2).set(1 / size.x, 1 / size.y);

    const k = Math.min(0.5, (Math.min(W, H) < 600 ? 460 : 900) / size.x);
    const [a, b] = [Math.max(8, Math.round(size.x * k)), Math.max(8, Math.round(size.y * k))];
    if (this.rt[0].width !== a || this.rt[0].height !== b) {
      for (const t of this.rt) t.setSize(a, b);
      this.fresh = true;
    }
    const m = this.march.material.uniforms;
    (m.uPx.value as Vector2).set(1 / a, 1 / b);
    m.uFrame.value = this.frame % 64;
    // The picture before is kept as far as the eye has not turned or fallen since.
    let turned = 0;
    for (let i = 0; i < 9; i++) turned = Math.max(turned, Math.abs(look.elements[i] - this.was.look.elements[i]));
    const near = d.light.clouds.reduce((s, c, i) => (h > c.from - 1 && h < c.to + 1 ? Math.min(s, d.size[i]) : s), 6);
    const fell = Math.abs(h - this.was.h) / near;
    m.uKeep.value = this.fresh ? 0 : 0.9 * Math.exp(-turned * 90 - fell * 16);
    this.was.h = h;
    this.was.look.copy(look);
    this.lightning(dt, quiet);

    const from = this.rt[this.turn];
    this.turn = 1 - this.turn;
    const to = this.rt[this.turn];
    [m.uOldLight.value, m.uOldThrough.value] = from.textures;
    const was = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    renderer.render(this.passScene, this.passCam);
    renderer.setRenderTarget(was);
    renderer.autoClear = auto;

    const want = Math.log2(this.wants(h, pitch));
    this.open = this.fresh ? want : this.open + (want - this.open) * (1 - Math.exp(-dt * 2.4));
    const s = this.show.material.uniforms;
    s.uOpen.value = 2 ** this.open;
    [s.uLight.value, s.uThrough.value] = to.textures;
    this.fresh = false;
  }

  /** Now and then a flash within the water clouds, two or three strokes long. */
  private lightning(dt: number, quiet: boolean): void {
    const d = this.dive!;
    const f = this.march.material.uniforms.uFlash.value as Vector4;
    const h = this.u.uEye.value as number;
    if (!d.bolts || quiet || h > d.bolts[1] + 45 || h < d.bolts[0] - 50) return void (f.w = 0);
    this.nextFlash -= dt;
    if (this.nextFlash < 0) {
      const a = (Math.random() - 0.5) * 1.5 + Math.atan2(this.camera.matrixWorld.elements[8] * -1, this.camera.matrixWorld.elements[10]);
      const far = 18 + Math.random() * 30;
      f.set(Math.sin(a) * far, MathUtils.lerp(d.bolts[0], d.bolts[1], Math.random()) , -Math.cos(a) * far, 0);
      this.nextFlash = 1.4 + Math.random() * 4.2;
      this.flash = 0.42;
      this.bolt = f.y;
    }
    this.flash = Math.max(0, this.flash - dt);
    const t = 0.42 - this.flash;
    const stroke = this.flash > 0 ? Math.exp(-t * 16) + 0.8 * Math.exp(-(((t - 0.17) / 0.03) ** 2)) + 0.45 * Math.exp(-(((t - 0.29) / 0.035) ** 2)) : 0;
    f.y = this.bolt - h;
    // As bright as the eye's opening makes it stand out by.
    f.w = (stroke * 190) / 2 ** this.open;
  }
  private bolt = 0;

  /** The great pictures go when the scene is left; the tables are small and stay. */
  rest(): void {
    this.dive = null;
    for (const t of this.rt) t.setSize(4, 4);
  }
}
