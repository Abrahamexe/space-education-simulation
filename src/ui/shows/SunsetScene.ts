import {
  CustomBlending,
  Data3DTexture,
  DataTexture,
  DataUtils,
  FloatType,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  NoColorSpace,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { SunsetWorld } from '../../config/sunsets';
import type { Loader } from '../../core/Loader';
import { grains, haze, PHASE_N, rayleigh, scaleHeight, weights, widthOf, type Dust } from '../../physics/skies';
import air from '../../shaders/sunsets/air.glsl?raw';
import deckFrag from '../../shaders/sunsets/deck.frag?raw';
import depthFrag from '../../shaders/sunsets/depth.frag?raw';
import domeFrag from '../../shaders/sunsets/dome.frag?raw';
import groundFrag from '../../shaders/sunsets/ground.frag?raw';
import groundVert from '../../shaders/sunsets/ground.vert?raw';
import layFrag from '../../shaders/sunsets/lay.frag?raw';
import light from '../../shaders/sunsets/light.glsl?raw';
import madeFrag from '../../shaders/sunsets/made.frag?raw';
import manyFrag from '../../shaders/sunsets/many.frag?raw';
import meterFrag from '../../shaders/sunsets/meter.frag?raw';
import noise from '../../shaders/sunsets/noise.glsl?raw';
import seaFrag from '../../shaders/sunsets/sea.frag?raw';
import showFrag from '../../shaders/sunsets/show.frag?raw';
import shown from '../../shaders/sunsets/shown.glsl?raw';
import sky from '../../shaders/sunsets/sky.glsl?raw';
import slopeFrag from '../../shaders/sunsets/slope.frag?raw';
import viewFrag from '../../shaders/sunsets/view.frag?raw';
import { Terrain } from '../../surface/Terrain';
import { TERRAIN } from '../../surface/terrainMap';
import { worldSite } from '../../surface/worlds';

const DEG = Math.PI / 180;
/** Tilt of the ecliptic, and of the galaxy: to equatorial and on to galactic directions. */
const ECL = 23.4393 * DEG;
const TO_GALACTIC = new Matrix3().set(-0.0548756, -0.8734371, -0.4838350, 0.4941094, -0.4448296, 0.7469822, -0.8676661, -0.1980764, 0.4559838);

const VERT = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** The measured grounds' layout; made ones have a quarter of the points. */
const LAYOUT = (w: number, h: number) => `const float GW = ${w}.0;\nconst float GH = ${h}.0;\nconst float GD0 = ${TERRAIN.D0};\nconst float GLOG = ${TERRAIN.LOG};\n`;

type Uniforms = Record<string, IUniform>;
const v4 = (a: readonly number[], from: number) => new Vector4(a[from], a[from + 1], a[from + 2], a[from + 3]);
const pair = (a: readonly number[]) => [v4(a, 0), v4(a, 4)];
const smooth = (x: number, a: number, b: number) => MathUtils.smoothstep(x, a, b);

export interface Seen {
  name: string;
  at: Vector3;
  wide: number;
}

/**
 * The sky of another world and the ground under it. The light is worked out, not painted: at eight wavelengths it is led
 * through the gas and the haze, once scattered and many times (Bruneton & Neyret 2008, Hillaire 2020).
 */
export class SunsetScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(55, 1, 0.01, 100);
  world: SunsetWorld | null = null;
  readonly suns = [new Vector3(0, 0, -1), new Vector3(0, 0, -1)];
  /** Names for the sky: stars, moons, neighbours. */
  seen: Seen[] = [];
  time = 0;

  private readonly u: Uniforms;
  private readonly passScene = new Scene();
  private readonly passCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly depth: ShaderMaterial;
  private readonly many: ShaderMaterial;
  private readonly view: ShaderMaterial;
  private readonly dome: ShaderMaterial;
  private readonly meter: ShaderMaterial;
  private readonly deck: ShaderMaterial;
  private readonly depthRT = this.target(256, 64, 2);
  private readonly manyRT = this.target(32, 32, 2);
  private readonly viewRT = this.target(4, 4);
  private readonly domeRT = this.target(128, 48);
  private readonly deckRT = this.target(4, 4);
  private readonly meters = [0, 1].map(() => new WebGLRenderTarget(4, 1, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false }));
  private turn = 0;
  private fresh = true;
  private frame = 0;
  private readonly skyQuad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly sea: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly lay: Mesh<PlaneGeometry, ShaderMaterial>;
  private terrain: Terrain | null = null;
  private terrainOn = false;
  private puffs: Promise<void> | null = null;
  private readonly made: ShaderMaterial;
  private readonly slope: ShaderMaterial;
  private readonly phone = Math.min(window.innerWidth, window.innerHeight) < 600;

  constructor(private readonly renderer: WebGLRenderer, private readonly loader: Loader) {
    const V = (n = 2) => Array.from({ length: n }, () => new Vector4());
    const val = <T>(value: T) => ({ value });
    this.u = {
      uR: val(6371), uTop: val(80), uFade: val(new Vector4()), uRay: val(V()), uExt: val(V()), uSca: val(V()), uAbs: val(V()), uOzone: val(V()), uGround: val(new Vector3()),
      uDepthA: val(this.depthRT.textures[0]), uDepthB: val(this.depthRT.textures[1]), uManyA: val(this.manyRT.textures[0]), uManyB: val(this.manyRT.textures[1]),
      uPhase: val(null), uSuns: val(1), uStarAt: val(this.suns), uWide: val([0.005, 0.005]), uTint: val(Array.from({ length: 16 }, () => new Vector3())),
      uEye: val(0.002), uPre: val(1), uLook: val(new Matrix3()), uLens: val(new Vector2()), uShift: val(new Vector2()),
      uDome: val(this.domeRT.texture), uSky: val(this.viewRT.texture), uMeter: val(null), uLast: val(null), uEase: val(1), uDark: val(new Vector2(3e5, 0.2)), uAhead: val(0), uShine: val(new Vector3()), uRidge: val(-0.02),
      uHazeRgb: val(new Vector3()), uPx: val(new Vector2()), uTime: val(0), uFrame: val(0), uRkm: val(6371),
    };
    const head = 'precision highp float;\n';
    this.depth = this.pass(air + depthFrag);
    this.many = this.pass(air + light + manyFrag);
    this.view = this.pass(air + light + sky + viewFrag);
    this.dome = this.pass(air + light + sky + domeFrag);
    this.meter = this.pass(air + light + sky + meterFrag);
    this.deck = this.pass(head + shown + deckFrag, { uPuffs: val(null), uDeckTop: val(20), uUp: val(20), uCloud: val(new Vector3()), uCover: val(0.6), uDrift: val(new Vector2()) });
    this.made = this.pass(LAYOUT(2048, 1024) + head + noise + madeFrag, { uKind: val(0), uSeed: val(new Vector2()) });
    this.slope = this.pass(LAYOUT(2048, 1024) + head + noise + slopeFrag, { uHeight: val(null), uLow: val(new Vector3()), uHigh: val(new Vector3()), uSteep: val(new Vector3()) });
    this.quad.frustumCulled = false;
    this.passScene.add(this.quad);

    const plate = (frag: string, extra: Uniforms, order: number) => {
      const m = new Mesh(new PlaneGeometry(2, 2), this.pass(frag, extra));
      m.frustumCulled = false;
      m.renderOrder = order;
      this.scene.add(m);
      return m;
    };
    this.skyQuad = plate(
      air + light + shown + noise + showFrag,
      {
        uStars: val(null), uGlow: val(null), uStarGain: val(0), uToStars: val(new Matrix3()), uBodies: val(V(7)), uBodyLight: val(V(7)), uBodyN: val(0), uBodyMap: val(null), uBodyMapOn: val(0),
        uBodyUp: val(new Vector3(0, 1, 0)), uRing: val(null), uPole: val(new Vector4(0, 1, 0, 0)), uRingFrom: val(new Vector2()), uHorizon: val(0),
      },
      0,
    );
    this.sea = plate(head + shown + noise + seaFrag, { uKind: val(0), uDeep: val(new Vector3()) }, 1);
    this.lay = plate(head + shown + layFrag, { uDeck: val(this.deckRT.texture) }, 2);
    this.lay.material.transparent = true;
    this.lay.material.blending = CustomBlending;
    this.lay.material.blendSrc = OneFactor;
    this.lay.material.blendDst = OneMinusSrcAlphaFactor;
    this.picture('textures/stars/8k_stars_milky_way.jpg', (t) => (this.skyQuad.material.uniforms.uStars.value = t));
    this.picture('textures/surface/milkyway-eso-4k.jpg', (t) => (this.skyQuad.material.uniforms.uGlow.value = t));
  }

  /** Whether this graphics card can hold such light. */
  static able(r: WebGLRenderer): boolean {
    return !!r.extensions.get('EXT_color_buffer_float');
  }

  private target(w: number, h: number, count = 1): WebGLRenderTarget {
    return new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, count });
  }

  private pass(fragmentShader: string, extra: Uniforms = {}): ShaderMaterial {
    return new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader, uniforms: { ...this.u, ...extra }, depthTest: false, depthWrite: false });
  }

  private picture(file: string, use: (t: Texture) => void): void {
    new TextureLoader().load(`${import.meta.env.BASE_URL}${file}`, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.wrapS = RepeatWrapping;
      t.minFilter = LinearMipmapLinearFilter;
      t.anisotropy = 4;
      use(t);
    });
  }

  private run(m: ShaderMaterial, to: WebGLRenderTarget): void {
    const r = this.renderer;
    const was = r.getRenderTarget();
    const auto = r.autoClear;
    r.autoClear = false;
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.passScene, this.passCam);
    r.setRenderTarget(was);
    r.autoClear = auto;
  }

  // ---- A world -----------------------------------------------------------------------------------

  /** Everything of a world, ready to be drawn. */
  async enter(w: SunsetWorld): Promise<void> {
    const { ground } = w;
    this.wanted = w;
    if (ground.kind === 'site' || ground.kind === 'made') await this.land(w);
    if (ground.kind === 'deck') await (this.puffs ??= this.blow());
    // Another one was asked for meanwhile.
    if (this.wanted !== w) return;
    this.world = w;
    this.optics(w);
    const s = this.skyQuad.material.uniforms;
    this.terrainOn = ground.kind === 'site' || ground.kind === 'made';
    if (this.terrain) this.terrain.mesh.visible = this.terrainOn;
    this.sea.visible = ground.kind === 'sea';
    this.lay.visible = ground.kind === 'deck';
    if (ground.kind === 'sea') {
      const m = this.sea.material.uniforms;
      m.uKind.value = ground.sea;
      (m.uDeep.value as Vector3).fromArray(ground.sea ? [0.03, 0.022, 0.012] : [0.004, 0.03, 0.045]);
      (this.u.uShine.value as Vector3).setScalar(ground.sea === 2 ? 0.035 : 0);
    } else (this.u.uShine.value as Vector3).setScalar(0);
    if (ground.deck) {
      const m = this.deck.uniforms;
      m.uDeckTop.value = ground.deck.top;
      m.uUp.value = ground.deck.up;
      (m.uCloud.value as Vector3).set(...ground.deck.cloud);
      m.uCover.value = ground.deck.cover;
      (m.uDrift.value as Vector2).set(...ground.deck.drift);
    }
    s.uBodyMapOn.value = 0;
    if (w.body) this.picture(w.body.map, (t) => {
      if (this.world !== w) return t.dispose();
      s.uBodyMap.value = t;
      s.uBodyMapOn.value = 1;
    });
    if (w.rings && !s.uRing.value) this.picture('textures/saturn/8k_saturn_ring_alpha.png', (t) => (s.uRing.value = t));
    (s.uPole.value as Vector4).set(0, Math.sin(w.lat * DEG), -Math.cos(w.lat * DEG), w.rings ? 1 : 0);
    (s.uRingFrom.value as Vector2).set(...(w.rings ?? [1, 2]));
    // Against this star's light the others look the brighter the farther out one stands.
    s.uStarGain.value = 2.2e-7 / w.light;
    this.u.uRidge.value = w.ridge ? Math.sin(w.ridge * DEG) : -0.02;
    this.fresh = true;
  }

  private optics(w: SunsetWorld): void {
    const { u } = this;
    const zero = new Array<number>(8).fill(0);
    const H = w.gas ? scaleHeight(w.gas) : 1;
    const ray = w.gas ? rayleigh(w.gas) : zero;
    const dust: Dust = w.haze ? ('grains' in w.haze ? grains(w.haze.grains.n, w.haze.grains.k, w.haze.grains.reff, w.haze.grains.veff) : haze(w.haze.slope, w.haze.albedo, w.haze.g)) : haze(0, zero, 0);
    const on = w.haze ? w.haze.tau / w.haze.height : 0;
    const ext = dust.ext.map((e) => e * on);
    const gas = w.absorbs?.k ?? zero;
    // Ozone (300 Dobson units, a tent 30 km wide about 25 km): its Chappuis band.
    const o3 = w.ozone ? [0.0, 0.002, 0.0055, 0.0195, 0.0375, 0.047, 0.032, 0.0165].map((t) => t / 15) : zero;
    u.uR.value = u.uRkm.value = w.R;
    u.uTop.value = w.top;
    (u.uFade.value as Vector4).set(H, w.haze?.height ?? 1, w.absorbs?.height ?? 1, w.ozone ? 25 : 0);
    u.uRay.value = pair(ray);
    u.uExt.value = pair(ext);
    u.uSca.value = pair(ext.map((e, i) => e * dust.albedo[i]));
    u.uAbs.value = pair(gas);
    u.uOzone.value = pair(o3);
    (u.uGround.value as Vector3).set(...w.ground.albedo);
    const all = ray.map((r, i) => r + ext[i] + gas[i]);
    (u.uHazeRgb.value as Vector3).set((all[5] + all[6]) / 2, (all[3] + all[4]) / 2, all[1]);
    const data = new Uint16Array(PHASE_N * 2 * 4);
    for (let row = 0; row < 2; row++) for (let i = 0; i < PHASE_N; i++) for (let c = 0; c < 4; c++) data[(row * PHASE_N + i) * 4 + c] = DataUtils.toHalfFloat(Math.min(6e4, dust.phase[row * 4 + c][i]));
    (u.uPhase.value as Texture | null)?.dispose();
    const t = new DataTexture(data, PHASE_N, 2, RGBAFormat, HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.colorSpace = NoColorSpace;
    t.needsUpdate = true;
    u.uPhase.value = t;
    u.uSuns.value = w.stars.length;
    w.stars.forEach((s, i) => {
      (u.uWide.value as number[])[i] = (widthOf(s.radius, s.au) / 2) * DEG;
      const rgb = weights(s.T);
      rgb.forEach((c, l) => (u.uTint.value as Vector3[])[i * 8 + l].set(...c).multiplyScalar(s.share));
    });
    const { deck, kind } = w.ground;
    u.uEye.value = deck ? deck.top + deck.up : kind === 'sea' ? 0.004 : 0.0017;
    this.skyQuad.material.uniforms.uHorizon.value = kind === 'sea' ? -1e-5 : -1.5e-3 - (deck ? Math.sqrt((2 * (deck.top + deck.up)) / w.R) : kind === 'made' || kind === 'site' ? 0.2 : 0);
    this.run(this.depth, this.depthRT);
    this.run(this.many, this.manyRT);
  }

  // ---- Grounds --------------------------------------------------------------------------------------

  private async land(w: SunsetWorld): Promise<void> {
    if (!this.terrain) {
      this.terrain = new Terrain(this.loader);
      const mesh = this.terrain.mesh;
      const shared = mesh.material.uniforms;
      const add: Uniforms = { ...shared, ...this.u, uTone: { value: new Vector3(1, 1, 1) }, uGrey: { value: 0 }, uAirless: { value: 0 }, uFromBody: { value: new Vector3() }, uBodyAt: { value: new Vector3(0, 1, 0) } };
      const make = (gw: number, gh: number) =>
        new ShaderMaterial({ glslVersion: GLSL3, vertexShader: LAYOUT(TERRAIN.W, TERRAIN.H) + groundVert, fragmentShader: LAYOUT(gw, gh) + shown.replace('uniform sampler2D uMeter;', 'precision highp float;\nuniform sampler2D uMeter;') + noise + groundFrag, uniforms: add, side: 2, depthTest: false, depthWrite: false, transparent: true });
      mesh.material = make(TERRAIN.W, TERRAIN.H);
      mesh.renderOrder = 1;
      this.scene.add(mesh);
    }
    const t = this.terrain;
    const m = t.mesh.material.uniforms;
    const g = w.ground;
    if (g.kind === 'site') {
      if (!(await t.load(worldSite(g.site)!))) throw new Error('ground');
      if (this.wanted !== w) return;
    } else if (this.madeFor !== w.id) this.make(w);
    this.madeFor = w.id;
    (m.uTone.value as Vector3).set(...(g.tone ?? ([1, 1, 1] as const)));
    m.uGrey.value = g.grey ?? 0;
    m.uAirless.value = w.gas ? 0 : 1;
  }

  private madeFor = '';
  private wanted: SunsetWorld | null = null;

  private make(w: SunsetWorld): void {
    const g = w.ground;
    const [W, H] = this.phone ? [1024, 512] : [2048, 1024];
    const exact = this.renderer.extensions.has('OES_texture_float_linear');
    const height = new WebGLRenderTarget(W, H, { format: RedFormat, type: exact ? FloatType : HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, depthBuffer: false });
    this.made.uniforms.uKind.value = g.made;
    (this.made.uniforms.uSeed.value as Vector2).set(g.made ? 41_000 : 13_000, g.made ? 9_000 : 27_000);
    this.run(this.made, height);
    const rest = new WebGLRenderTarget(W, H, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: 8, wrapS: RepeatWrapping, depthBuffer: false, count: 2 });
    const u = this.slope.uniforms;
    u.uHeight.value = height.texture;
    const [low, high, steep] = g.colors!;
    (u.uLow.value as Vector3).set(...low);
    (u.uHigh.value as Vector3).set(...high);
    (u.uSteep.value as Vector3).set(...steep);
    this.run(this.slope, rest);
    this.targets.forEach((x) => x.dispose());
    this.targets = [height, rest];
    this.terrain!.adopt(height.texture, rest.textures[0], rest.textures[1]);
  }

  private targets: WebGLRenderTarget[] = [];

  /** Billows for the clouds: a cube of noise that repeats, made in slices so that no frame waits. */
  private async blow(): Promise<void> {
    const N = 64;
    const out = new Uint8Array(N * N * N);
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const octave = (n: number) => ({ n, p: Float32Array.from({ length: n * n * n * 3 }, rnd), g: Float32Array.from({ length: n * n * n }, rnd) });
    const set = [octave(4), octave(8), octave(16)];
    const worley = (o: (typeof set)[number], x: number, y: number, z: number) => {
      const [a, b, c] = [x * o.n, y * o.n, z * o.n];
      const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
      let best = 9;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const q = (((k + dz + o.n) % o.n) * o.n + ((j + dy + o.n) % o.n)) * o.n + ((i + dx + o.n) % o.n);
        const d = (i + dx + o.p[q * 3] - a) ** 2 + (j + dy + o.p[q * 3 + 1] - b) ** 2 + (k + dz + o.p[q * 3 + 2] - c) ** 2;
        if (d < best) best = d;
      }
      return 1 - Math.min(1, Math.sqrt(best));
    };
    const value = (o: (typeof set)[number], x: number, y: number, z: number) => {
      const [a, b, c] = [x * o.n, y * o.n, z * o.n];
      const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
      const f = [a - i, b - j, c - k].map((t) => t * t * (3 - 2 * t));
      const at = (l: number, m: number, n: number) => o.g[(((k + n) % o.n) * o.n + ((j + m) % o.n)) * o.n + ((i + l) % o.n)];
      const mix = (p: number, q: number, t: number) => p + (q - p) * t;
      return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), f[0]), mix(at(0, 1, 0), at(1, 1, 0), f[0]), f[1]), mix(mix(at(0, 0, 1), at(1, 0, 1), f[0]), mix(at(0, 1, 1), at(1, 1, 1), f[0]), f[1]), f[2]);
    };
    let t0 = performance.now();
    for (let z = 0; z < N; z++) {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const [a, b, c] = [(x + 0.5) / N, (y + 0.5) / N, (z + 0.5) / N];
        const billow = 0.6 * worley(set[0], a, b, c) + 0.27 * worley(set[1], a, b, c) + 0.13 * worley(set[2], a, b, c);
        const soft = 0.65 * value(set[0], a, b, c) + 0.35 * value(set[1], a, b, c);
        out[(z * N + y) * N + x] = Math.round(255 * MathUtils.clamp(0.72 * billow + 0.5 * soft - 0.12, 0, 1));
      }
      if (performance.now() - t0 > 7) {
        await new Promise((r) => requestAnimationFrame(r));
        t0 = performance.now();
      }
    }
    const t = new Data3DTexture(out, N, N, N);
    t.format = RedFormat;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
    t.generateMipmaps = true;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.deck.uniforms.uPuffs.value = t;
  }

  // ---- Where the star stands ---------------------------------------------------------------------------

  /** How far the horizon lies under the level from this height (deg): over clouds one looks down on it. */
  dip(w: SunsetWorld): number {
    const d = w.ground.deck;
    return d ? Math.acos((w.R + d.top * 0.7) / (w.R + d.top + d.up)) / DEG : 0;
  }

  /** Azimuth of the last ray, from north over east (rad). */
  west(w: SunsetWorld): number {
    return Math.atan2(this.toward(w, 0).x, -this.toward(w, 0).z);
  }

  /** The star's direction when it stands this high (deg), on its way down; x east, y up, z south. */
  private toward(w: SunsetWorld, alt: number, ahead = 0, dec = w.dec): Vector3 {
    const [p, d] = [w.lat * DEG, dec * DEG];
    const c = MathUtils.clamp((Math.sin(alt * DEG) - Math.sin(p) * Math.sin(w.dec * DEG)) / (Math.cos(p) * Math.cos(w.dec * DEG)), -1, 1);
    const h = Math.acos(c) + ahead * DEG;
    return new Vector3(-Math.cos(d) * Math.sin(h), Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h), -(Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(h))).normalize();
  }

  /** Puts the star at a height (deg) and all that depends on it. */
  private place(w: SunsetWorld, alt: number): void {
    const s = this.suns;
    s[0].copy(this.toward(w, alt));
    const b = w.stars[1];
    s[1].copy(b ? this.toward(w, alt, b.after, w.dec + (b.beside ?? 0)) : s[0]);
    const m = this.skyQuad.material.uniforms;
    this.seen = w.stars.map((q, i) => ({ name: q.name, at: s[i].clone(), wide: widthOf(q.radius, q.au) }));
    const bodies = m.uBodies.value as Vector4[];
    const lights = m.uBodyLight.value as Vector4[];
    let n = 0;
    const az = this.west(w);
    if (w.body) {
      const q = w.body;
      const [a, e] = [az + q.az * DEG, q.alt * DEG];
      bodies[0].set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e), (q.wide / 2) * DEG);
      // Far nearer than the star: lit from the same side as the ground.
      lights[0].set(s[0].x, s[0].y, s[0].z, q.back);
      (m.uBodyUp.value as Vector3).copy(this.poleOf(w));
      const at = new Vector3(bodies[0].x, bodies[0].y, bodies[0].z);
      this.seen.push({ name: q.name, at, wide: q.wide });
      n = 1;
      if (this.terrain) {
        const g = this.terrain.mesh.material.uniforms;
        (g.uBodyAt.value as Vector3).copy(at);
        // Its lit part, as a full one sends back albedo × (half width)² of the light.
        const lit = (1 - at.dot(s[0])) / 2;
        (g.uFromBody.value as Vector3).setScalar(q.back * (Math.sin((q.wide / 2) * DEG) ** 2) * lit * (this.u.uPre.value as number));
      }
    } else (m.uBodyUp.value as Vector3).set(0, 1, 0);
    if (w.siblings) {
      // Their orbits lie in one plane, edge on: a line in the sky through the star, here slanting up from the horizon.
      const own = w.stars[0].au;
      const across = new Vector3().crossVectors(s[0], new Vector3(0, 1, 0)).normalize();
      const line = across.applyAxisAngle(s[0], -58 * DEG);
      const day = this.time * 0.00012;
      for (const q of w.siblings) {
        const f = q.phase * DEG + day * ((own / q.au) ** 1.5 - 1);
        // From the star: x towards us, y along the line.
        const p = s[0].clone().multiplyScalar(own - q.au * Math.cos(f)).addScaledVector(line, q.au * Math.sin(f));
        const d = p.length();
        const at = p.clone().divideScalar(d);
        const wide = (2 * q.radius * 6371) / (d * 149_597_870.7) / DEG;
        const toStar = s[0].clone().multiplyScalar(own).sub(p).normalize();
        bodies[n].set(at.x, at.y, at.z, (wide / 2) * DEG);
        lights[n++].set(toStar.x, toStar.y, toStar.z, 0.3 * (own / q.au) ** 2);
        this.seen.push({ name: q.name, at, wide });
      }
    }
    m.uBodyN.value = n;
    (m.uToStars.value as Matrix3).copy(this.starsOf(w));
  }

  /** The world's axis in this ground's directions. */
  private poleOf(w: SunsetWorld): Vector3 {
    return new Vector3(0, Math.sin(w.lat * DEG), -Math.cos(w.lat * DEG));
  }

  /** From this ground's directions to galactic ones: the axis is known, and the Sun stands on the ecliptic at the height it has here. */
  private starsOf(w: SunsetWorld): Matrix3 {
    const basis = (a: Vector3, b: Vector3) => {
      const x = a.clone().normalize();
      const z = new Vector3().crossVectors(x, b).normalize();
      return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z);
    };
    const [ra, dec] = (w.pole ?? [80, 40]).map((q) => q * DEG);
    const pole = new Vector3(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec));
    let sun = new Vector3();
    let off = 9;
    for (let l = 0; l < 720; l++) {
      const q = l * 0.5 * DEG;
      const v = new Vector3(Math.cos(q), Math.sin(q) * Math.cos(ECL), Math.sin(q) * Math.sin(ECL));
      const e = Math.abs(v.dot(pole) - Math.sin(w.dec * DEG));
      if (e < off) [off, sun] = [e, v];
    }
    const here = basis(this.poleOf(w), this.suns[0]);
    const there = basis(pole, sun);
    const m = there.multiply(here.transpose());
    return new Matrix3().multiplyMatrices(TO_GALACTIC, new Matrix3().setFromMatrix4(m));
  }

  // ---- Each frame -----------------------------------------------------------------------------------------

  /** Draws everything the picture is made of. `alt`: the star's height; yaw from north, pitch and opening in degrees. */
  paint(alt: number, yaw: number, pitch: number, fov: number, lift: number, dt: number): void {
    const w = this.world;
    if (!w) return;
    const { u, camera, renderer } = this;
    this.time += dt;
    this.frame++;
    u.uTime.value = this.time;
    u.uFrame.value = this.frame % 8;
    const lowest = w.stars[1] ? Math.max(alt, alt + 9) : alt;
    // A tenth of the light every two and a half degrees, once the star is down.
    u.uPre.value = 10 ** MathUtils.clamp(-(lowest + 0.5) / 2.5, 0, 4);
    this.place(w, alt - this.dip(w));
    const [W, H] = [window.innerWidth, window.innerHeight];
    camera.aspect = W / H;
    camera.fov = fov;
    const [y, p] = [yaw * DEG, pitch * DEG];
    camera.position.set(0, 0, 0);
    camera.lookAt(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    if (lift) camera.setViewOffset(W, H, 0, (lift * H) / 2, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const lens = Math.tan((fov * DEG) / 2);
    (u.uLens.value as Vector2).set(lens * camera.aspect, lens);
    (u.uShift.value as Vector2).set(0, -lift);
    (u.uLook.value as Matrix3).setFromMatrix4(camera.matrixWorld);
    u.uAhead.value = y;
    const size = renderer.getDrawingBufferSize(new Vector2());
    (u.uPx.value as Vector2).set(1 / size.x, 1 / size.y);
    const fit = (t: WebGLRenderTarget, most: number, k: number) => {
      const s = Math.min(k, most / size.x);
      const [a, b] = [Math.max(8, Math.round(size.x * s)), Math.max(8, Math.round(size.y * s))];
      if (t.width !== a || t.height !== b) t.setSize(a, b);
    };
    fit(this.viewRT, 640, 1 / 3);
    this.run(this.dome, this.domeRT);
    this.run(this.view, this.viewRT);
    // The eye takes a moment to get used to the dark.
    u.uEase.value = this.fresh ? 1 : 1 - Math.exp(-dt * 2.2);
    this.fresh = false;
    (u.uDark.value as Vector2).set(w.gas ? 2.6e4 / Math.max(w.light, 0.02) ** 0.5 : 9e3, w.key ?? 0.17);
    u.uLast.value = this.meters[this.turn].texture;
    this.turn = 1 - this.turn;
    this.run(this.meter, this.meters[this.turn]);
    u.uMeter.value = this.meters[this.turn].texture;
    if (w.ground.deck) {
      fit(this.deckRT, this.phone ? 420 : 960, 1 / 2);
      const px = (u.uPx.value as Vector2).clone();
      (u.uPx.value as Vector2).set(1 / this.deckRT.width, 1 / this.deckRT.height);
      this.run(this.deck, this.deckRT);
      (u.uPx.value as Vector2).copy(px);
    }
    if (this.terrainOn && this.terrain) {
      const t = this.terrain;
      t.fine = !this.phone;
      t.update(camera, yaw, pitch, fov * 1.25, this.suns[0]);
    }
  }

  /** The shadows all at once, before the first picture of a place. */
  settle(alt: number): void {
    const w = this.world;
    if (!w || !this.terrainOn) return;
    this.place(w, alt);
    this.terrain!.shadeNow(this.suns[0]);
  }

  project(p: Vector3): { x: number; y: number } | null {
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z >= 0) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }

  /** The great maps go when the scene is left. */
  rest(): void {
    this.terrain?.release();
    this.targets.forEach((x) => x.dispose());
    this.targets = [];
    this.madeFor = '';
    this.world = null;
  }
}

/** How dark the sky has become, in words. */
export const isDark = (alt: number): number => smooth(-alt, 0, 9);
