import {
  AdditiveBlending,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Group,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  ZeroFactor,
  type Texture,
} from 'three';
import sliceVert from '../../shaders/deepsky/slice.vert?raw';
import coverFrag from '../../shaders/deepsky/cover.frag?raw';
import contextFrag from '../../shaders/deepsky/context.frag?raw';
import reliefVert from '../../shaders/deepsky/relief.vert?raw';
import reliefFrag from '../../shaders/deepsky/relief.frag?raw';
import type { NebulaDef } from '../../config/deepsky';
import { sendTexture } from '../../core/uploads';
import { warm } from '../../core/warm';
import type { Loader } from '../../core/Loader';
import { equatorialToScene } from '../../physics/frames';
import { makePoints } from '../GalaxyModel';
import { DEG, freeMeshes, skyFrame, type BlackHoleInfo, type DeepContext, type DeepObject, type DeepTarget, type StarPoints } from './common';
import { makeGlow } from './StarGlow';
import { PulsarBeams } from './PulsarBeams';
import { Surround, type SurroundSpec } from './Surround';
import { DetailWindow } from './DetailWindow';
import { PhotoVolume } from './PhotoVolume';
import { StarDots } from './StarDots';
import { buildNebula, type NebulaBuildInput, type NebulaBuildOutput } from './nebulaBuild';

/** Depth layers the build normalises over (nebulaBuild). */
const SLICES = 16;
const DEPTH_N = 512;
/** The survey round a picture is read at this size to match its light. */
const CONTEXT_N = 256;

/**
 * Round a galaxy small on the sky the survey shows nothing of its own, only stars of the Milky Way, as
 * large as the galaxy itself: they do not belong beside it. Kept where the neighbours are real ones.
 */
const OWN_STARS_RAD = (0.2 * Math.PI) / 180;
const REAL_NEIGHBOURS: ReadonlySet<string> = new Set(['cartwheel']);
/** The picture holds the whole of it: the survey would only double its rim. */
const NO_SURVEY: ReadonlySet<string> = new Set(['ngc4567']);

/**
 * Width (radians) of the survey cut-out round a picture. Must match fieldDeg() in
 * scripts/fetch-context.mjs: nebulae 6 picture widths and at least 1.5° (a close-up crop then sits
 * inside its whole nebula), galaxies 3 widths.
 */
function contextFieldRad(def: NebulaDef): number {
  const w = (def.stagedWidthPc ?? def.widthPc) / def.distPc;
  return def.category === 'galaxy' ? w * 3 : Math.max((1.5 * Math.PI) / 180, w * 6);
}

/**
 * A nebula (or galaxy) from its Hubble/Webb picture, set into space the way NASA/STScI built their
 * Orion flights: the picture is draped over one continuous relief from the object's structure model
 * (pin-sharp from Earth's side, a sculpted surface from any other), its own stars are lifted off
 * into 3-D points, and a thin veil of its faint light hangs in front. Round it, the same sky from
 * the DSS2 survey continues the picture into the real gas and dust it sits in. The 1K picture loads
 * on approach, the 4K one only up close (and is freed again when you leave).
 */
export class SlicedNebula implements DeepObject {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly blackHoles: BlackHoleInfo[] = [];
  readonly position: Vector3;
  readonly toSun: Vector3;
  readonly frame: Matrix4;
  private readonly toSurvey: Vector2;
  /** Anchor in centred image widths (y up). */
  private readonly ax: number;
  private readonly ay: number;
  private readonly W: number;
  private readonly H: number;
  private readonly uniforms;
  /** Hides what lies behind the picture (its own background, dark dust). */
  private readonly cover: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly coverAmount = { value: 0 };
  /** The draped picture, the veil in front of it, the picture's stars as points. */
  private relief: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  /** Fine, and coarse for a picture small on screen (32 000 triangles in a few pixels otherwise). */
  private reliefGeo: [PlaneGeometry, PlaneGeometry] | null = null;
  private veil: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  private stars: StarPoints | null = null;
  /** Point sources found in the 512 px picture: x, y (0..1, y down), r, g, b, brightness. */
  private photoStars: number[] = [];
  /** The survey round the picture: its gas light and its dust. */
  private readonly ctxGas: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly ctxDust: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly ctxK = { value: 0 };
  private ctxState: 'none' | 'loading' | 'ready' | 'missing' = 'none';
  /** The picture's mean colour (linear, sky removed), to match the survey's level to it. */
  private photoMean: [number, number, number] | null = null;
  private particles: StarPoints | null = null;
  /** The gas, dust and stars it sits in (nebulae of the Milky Way). */
  private surround: Surround | null = null;
  /** The object as a body, for every side but the one it was photographed from. */
  private volume: PhotoVolume | null = null;
  /** The Local Group's dwarfs: their brightest stars one by one, for the sides the photograph does not show. */
  private members: StarDots | null = null;
  /** The disc galaxies' own axis (world, unit). */
  private discAxis: Vector3 | null = null;
  /** How far above its plane a disc's photograph still holds: a steeply tilted one was drawn out to get there. */
  private discHold = 0.45;
  private readonly glows: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  private readonly pulsar: PulsarBeams | null = null;
  private lowState: 'none' | 'loading' | 'ready' = 'none';
  private hiState: 'none' | 'loading' | 'ready' = 'none';
  private hiTex: Texture | null = null;
  private lowTex: Texture | null = null;
  /** Full-resolution tiles streamed in up close (when built: npm run hires). */
  private readonly detail: DetailWindow;
  /** Depth map built (the relief may show). */
  private depthReady = false;
  /** 0..1 from outside: the universe map crossfades its flat photo into this (1 in the galaxy view). */
  fade = 1;

  /** How much it matters on screen now: its angular size, the object in focus before all. */
  private weight = 0;

  /** Pictures of whole clusters or deep fields hold many far-apart galaxies: no single body. */
  private get hasBody(): boolean {
    return !this.def.bodyApart && !(this.def.depth.model === 'flat' && (this.def.stagedWidthPc ?? this.def.widthPc) > 170_000);
  }

  /** 0..1: how far the photograph itself is what is seen (from the Sun's side). */
  photoAmount = 1;

  /** The relief is built: it can be shown. */
  get ready(): boolean {
    return this.depthReady;
  }

  constructor(
    readonly def: NebulaDef,
    private readonly loader: Loader,
  ) {
    const dir = equatorialToScene(def.ra, def.dec);
    this.position = dir.clone().multiplyScalar(def.distPc);
    this.toSun = dir.clone().negate();
    const [roll, trueWidth, right = 0, up = 0] = def.onSky ?? [0, 1];
    // The picture's own up: the camera keeps to it, so the picture stands as its makers framed it.
    this.frame = skyFrame(dir, this.position).multiply(new Matrix4().makeRotationZ(roll * DEG));
    // Picture plane → survey plane (north up).
    this.toSurvey = new Vector2(Math.cos(roll * DEG), Math.sin(roll * DEG)).multiplyScalar(trueWidth);
    this.W = def.widthPc;
    this.H = def.widthPc / def.aspect;
    const anchor = def.anchor ?? [0.5, 0.5];
    this.ax = anchor[0] - 0.5;
    this.ay = (0.5 - anchor[1]) / def.aspect;
    // The anchor sits at RA/Dec. A disc galaxy's picture is sheared back onto
    // its tilted plane: (x, y) -> (x, y, v tan i), v the minor-axis coordinate,
    // so from the Sun's side it is still exactly the photograph.
    const c = new Vector3(this.ax * this.W, this.ay * this.W, 0);
    const local = new Matrix4().makeTranslation(-c.x, -c.y, 0);
    if (def.depth.model === 'disc') {
      const a = def.depth.majorDeg * DEG;
      const d0 = def.depth.incDeg * DEG;
      const t = Math.tan(d0);
      const shear = new Matrix4().makeBasis(new Vector3(1, 0, -Math.sin(a) * t), new Vector3(0, 1, Math.cos(a) * t), new Vector3(0, 0, 1));
      const ti = Math.tan(d0);
      this.discHold = d0 > 50 * DEG ? 2 : 0.45;
      this.discAxis = new Vector3(Math.sin(a) * ti, -Math.cos(a) * ti, 1).normalize().transformDirection(this.frame);
      local.premultiply(new Matrix4().makeTranslation(c.x, c.y, 0).multiply(shear).multiply(new Matrix4().makeTranslation(-c.x, -c.y, 0)));
    }
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(this.frame).multiply(local);
    this.group.name = `deepsky-${def.id}`;
    this.group.visible = false;

    this.detail = new DetailWindow(loader.renderer, def.image, this.W, this.H);
    this.uniforms = {
      ...this.detail.uniforms,
      uMap: { value: null as Texture | null },
      uDepth: { value: null as Texture | null },
      uEdge: { value: null as Texture | null },
      uIntensity: { value: 0.95 * def.brightness },
      uSky: { value: new Vector3() },
      // slice.vert (cover and survey planes): flat, at the picture's plane.
      uZ: { value: 0 },
      uZRange: { value: 1 },
      uZDir: { value: new Vector3(0, 0, 1) },
      uEye: { value: 0 },
      uAnchor: { value: new Vector2(c.x, c.y) },
      // A tilted disc is seen at a grazing angle even from Earth: it fades only when nearly edge-on.
      uFacing: { value: def.depth.model === 'disc' ? new Vector2(0.02, 0.1) : new Vector2(0.5, 0.88) },
    };

    // Drawn after the galaxy behind (render order 2–2.6) and before the picture.
    this.cover = new Mesh(
      new PlaneGeometry(this.W, this.H),
      new ShaderMaterial({
        vertexShader: sliceVert,
        fragmentShader: coverFrag,
        uniforms: { ...this.uniforms, uCover: this.uniforms.uEdge, uCoverAmount: this.coverAmount, uOpaque: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: ZeroFactor,
        blendDst: OneMinusSrcAlphaFactor,
        side: DoubleSide,
      }),
    );
    this.cover.frustumCulled = false;
    this.cover.renderOrder = 2.9;
    this.cover.visible = false;
    this.group.add(this.cover);

    // The survey round the picture, centred on RA/Dec like its cut-out.
    const size = contextFieldRad(def) * def.distPc;
    const ctxGeo = new PlaneGeometry(size, size);
    const ctxMaterial = (dust: boolean) =>
      new ShaderMaterial({
        vertexShader: sliceVert,
        fragmentShader: contextFrag,
        defines: { ...(dust ? { DUST: '' } : {}), ...(def.category === 'galaxy' ? { STARS: '' } : {}) },
        uniforms: {
          ...this.uniforms,
          uCtx: { value: null as Texture | null },
          uK: this.ctxK,
          uGain: { value: 1 },
          uSize: { value: size },
          uCentre: { value: new Vector2(c.x, c.y) },
          uTurn: { value: this.toSurvey },
          uShift: { value: new Vector2(right, up).multiplyScalar(def.widthPc / size) },
          uWH: { value: new Vector2(this.W, this.H) },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        ...(dust ? { blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneMinusSrcAlphaFactor } : { blending: AdditiveBlending }),
      });
    this.ctxDust = new Mesh(ctxGeo, ctxMaterial(true));
    this.ctxGas = new Mesh(ctxGeo, ctxMaterial(false));
    // Dust dims the galaxy behind (with the cover); the gas adds after, before the picture.
    this.ctxDust.renderOrder = 2.92;
    this.ctxGas.renderOrder = 2.97;
    for (const m of [this.ctxDust, this.ctxGas]) {
      m.position.set(c.x, c.y, 0);
      m.frustumCulled = false;
      m.visible = false;
      this.group.add(m);
    }

    const at = (f: readonly [number, number]) => new Vector3((f[0] - 0.5) * this.W, (0.5 - f[1]) * this.H, 0);
    if (def.core) {
      const g = makeGlow(def.core.color, this.W * 0.004, 2.2, 5, 0.3);
      g.position.copy(at(def.core.at));
      this.glows.push(g);
      this.group.add(g);
    }
    if (def.pulsar) {
      this.pulsar = new PulsarBeams(def.pulsar, def.pulsar.beamLengthPc, [0.6, 0.78, 1.0], this.W * 0.004);
      this.pulsar.group.position.copy(at(def.pulsar.at ?? [0.5, 0.5]));
      this.group.add(this.pulsar.group);
    }

    const north = new Vector3().setFromMatrixColumn(this.frame, 1).normalize();
    this.targets.push({
      id: def.id,
      name: def.name,
      fact: def.facts.text,
      facts: def.facts,
      kind: def.category === 'galaxy' ? 'galaxy' : 'nebula',
      category: def.category,
      position: this.position,
      range: [0, Math.max(6000, def.widthPc * 2000)],
      framePc: def.framePc,
      priority: 8,
      viewDir: this.toSun,
      up: north,
      minPc: def.widthPc * 0.04,
      maxDistPc: Math.max(4000, def.widthPc * 1500),
      distPc: def.distPc,
      // The bright body of the picture, not its dark margins.
      occludePc: 0.35 * Math.min(def.widthPc, def.widthPc / def.aspect),
    });
    if (def.core?.label) {
      this.targets.push({
        id: `${def.id}-core`,
        name: def.core.label,
        fact: def.facts.text,
        kind: 'star',
        position: at(def.core.at).applyMatrix4(this.frame),
        range: [0, def.widthPc * 3],
        framePc: def.widthPc * 0.4,
        priority: 4,
        maxDistPc: def.widthPc * 6,
      });
    }
  }

  scaled(): ShaderMaterial[] {
    const out: ShaderMaterial[] = this.glows.map((g) => g.material);
    if (this.particles) out.push(this.particles.material);
    if (this.stars) out.push(this.stars.material);
    if (this.members) out.push(this.members.points.material);
    if (this.surround) out.push(this.surround.stars.material);
    if (this.pulsar) out.push(this.pulsar.glow.material);
    return out;
  }

  /**
   * Fetch (and decode) now what update() would ask for seen from `from`,
   * so entering the galaxy finds the pictures ready instead of loading them
   * over the first seconds.
   */
  preload(from: Vector3): Promise<void> {
    const dist = from.distanceTo(this.position);
    const W = this.W;
    const jobs: Promise<void>[] = [];
    if (this.lowState === 'none' && dist < W * 2 * (this.def.visibleWidths ?? 1500)) jobs.push(this.loadLow());
    if (this.hiState === 'none' && dist < W * 25) jobs.push(this.loadHigh());
    return Promise.all(jobs).then(() => undefined);
  }

  private loadLow(): Promise<void> {
    this.lowState = 'loading';
    return this.loader
      .loadSampled(`textures/${this.def.folder ?? 'deepsky'}/${this.def.image}_1k.jpg`, DEPTH_N)
      .then(async ({ tex: t, px }) => {
        if (this.dead) return t.dispose();
        this.lowTex = t;
        if (px) this.build(px);
        await sendTexture(this.loader.renderer, t);
        if (this.hiState !== 'ready') this.uniforms.uMap.value = t;
        this.lowState = 'ready';
      })
      .catch(() => {
        this.lowState = 'none';
      });
  }

  private loadHigh(): Promise<void> {
    this.hiState = 'loading';
    return this.loader
      .loadDeferred(`textures/${this.def.folder ?? 'deepsky'}/${this.def.image}_4k.jpg`)
      .then((t) => {
        // Left again while loading: drop it.
        if (this.hiState !== 'loading') {
          t.dispose();
          return;
        }
        this.hiTex = t;
        this.uniforms.uMap.value = t;
        this.hiState = 'ready';
      })
      .catch(() => {
        this.hiState = 'none';
      });
  }

  private dead = false;

  /** Free everything it holds: another takes its place (PictureSizes). */
  dispose(): void {
    this.dead = true;
    this.dropHigh();
    this.lowTex?.dispose();
    this.volume?.dispose();
    for (const m of [this.ctxGas, this.ctxDust]) (m.material.uniforms.uCtx.value as Texture | null)?.dispose();
    for (const u of [this.uniforms.uDepth, this.uniforms.uEdge]) u.value?.dispose();
    this.reliefGeo?.forEach((g) => g.dispose());
    freeMeshes(this.group);
  }

  private dropHigh(): void {
    if (this.hiTex) this.hiTex.dispose();
    this.hiTex = null;
    this.hiState = 'none';
    this.uniforms.uMap.value = this.lowTex;
    this.detail.dispose();
  }

  /** The survey round the picture (absent for objects without a cut-out: nothing is drawn). */
  private loadContext(): void {
    // A painted picture has no survey of its own either.
    if (this.def.image.startsWith('painted/') || NO_SURVEY.has(this.def.id) || (this.def.category === 'galaxy' && contextFieldRad(this.def) < OWN_STARS_RAD && !REAL_NEIGHBOURS.has(this.def.id))) {
      this.ctxState = 'missing';
      return;
    }
    this.ctxState = 'loading';
    const base = `textures/context/${this.def.id}`;
    Promise.all([this.loader.loadSampled(`${base}.jpg`, CONTEXT_N), this.loader.loadDeferred(`${base}-dust.jpg`)])
      .then(async ([{ tex: gas, px }, dust]) => {
        if (this.dead) {
          gas.dispose();
          dust.dispose();
          return;
        }
        this.ctxGas.material.uniforms.uGain.value = this.contextGain(px);
        await sendTexture(this.loader.renderer, gas);
        await sendTexture(this.loader.renderer, dust);
        this.ctxGas.material.uniforms.uCtx.value = gas;
        this.ctxDust.material.uniforms.uCtx.value = dust;
        this.ctxState = 'ready';
      })
      .catch(() => {
        this.ctxState = 'missing';
      });
  }

  /**
   * Survey plates and space-telescope pictures are stretched differently: scale the survey so its
   * mean light inside the picture's frame equals the picture's own (both sky-subtracted).
   */
  private contextGain(px: Uint8ClampedArray | null): number {
    const m = this.photoMean;
    const N = CONTEXT_N;
    if (!px || !m) return 1;
    const size = this.ctxGas.material.uniforms.uSize.value as number;
    const centre = this.ctxGas.material.uniforms.uCentre.value as Vector2;
    const turn = this.toSurvey;
    let sum = 0;
    let n = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        // Survey uv → local → picture uv (canvas rows top-down, v up in the plane).
        const sx = ((i + 0.5) / N - 0.5) * size;
        const sy = (0.5 - (j + 0.5) / N) * size;
        const lx = centre.x + (sx * turn.x + sy * turn.y) / turn.lengthSq();
        const ly = centre.y + (sy * turn.x - sx * turn.y) / turn.lengthSq();
        if (Math.abs(lx / this.W) > 0.35 || Math.abs(ly / this.H) > 0.35) continue;
        const k = (j * N + i) * 4;
        let l = 0;
        for (let ch = 0; ch < 3; ch++) {
          // As context.frag: sky level off, soft knee.
          const v = Math.max(px[k + ch] / 255 - 0.02, 0) / 0.98;
          l += [0.2126, 0.7152, 0.0722][ch] * (v / (1 + v));
        }
        sum += l;
        n++;
      }
    }
    const ctxMean = n ? sum / n : 0;
    const photo = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
    return ctxMean > 1e-5 ? Math.min(1.5, Math.max(0.05, (0.95 * this.def.brightness * photo) / ctxMean)) : 1;
  }

  /** Depth map and particles from the 1K picture (computed in a worker). */
  private build(px: Uint8ClampedArray): void {
    const d = this.def;
    const spec = surroundOf(d);
    const input: NebulaBuildInput = {
      px,
      N: DEPTH_N,
      members: this.hasBody && d.depth.model === 'ellipsoid' && (d.folder === 'localgroup' || !!d.depth.lumpy),
      surroundStars: spec ? spec.stars : null,
      slices: SLICES,
      depth: d.depth,
      ax: this.ax,
      ay: this.ay,
      aspect: d.aspect,
      W: this.W,
      H: this.H,
      seed: d.id.length * 7919 + Math.round(d.distPc),
      count: this.hasBody || d.bodyApart ? 0 : (d.particles ?? 120_000),
      particleSize: d.particleSize ?? 1 / 160,
      wide: d.category === 'birth' && !d.folder,
      field: d.starField,
    };
    void buildNebula(input, () => this.weight).then((out) => this.applyBuild(out));
  }

  private applyBuild(out: NebulaBuildOutput): void {
    if (this.dead) return;
    const d = this.def;
    const N = DEPTH_N;
    const depthTex = new DataTexture(out.depth, N, N, RGBAFormat, HalfFloatType);
    depthTex.minFilter = LinearFilter;
    depthTex.magFilter = LinearFilter;
    depthTex.needsUpdate = true;
    const edgeTex = new DataTexture(out.cover, N, N, RedFormat);
    edgeTex.minFilter = LinearFilter;
    edgeTex.magFilter = LinearFilter;
    edgeTex.needsUpdate = true;
    this.uniforms.uDepth.value = depthTex;
    this.uniforms.uEdge.value = edgeTex;
    (this.uniforms.uSky.value as Vector3).set(...out.sky);
    this.photoMean = out.mean;
    this.photoStars = out.stars;
    // Put together apart, and joined to the scene when its shaders are ready.
    const parts = new Group();
    this.buildRelief(parts, out.zRange * this.W, out.cover);
    if (this.hasBody) {
      this.volume = new PhotoVolume(d, this.W, [this.ax, this.ay], out.zRange, this.uniforms);
      parts.add(this.volume.mesh);
      if (out.members) {
        this.members = new StarDots(out.members, 7, this.W * 0.7);
        parts.add(this.members.points);
      }
    }
    const spec = surroundOf(d);
    if (spec && out.surround) {
      this.surround = new Surround(out.surround, this.W, this.H, d.id.length * 7919 + Math.round(d.distPc), spec, edgeTex);
      parts.add(this.surround.group);
    }
    if (!this.hasBody && !d.bodyApart) this.buildParticles(parts, out);
    void warm(parts).then(() => {
      this.group.add(...parts.children);
      this.depthReady = true;
    });
  }

  private buildParticles(parts: Group, out: NebulaBuildOutput): void {
    const d = this.def;
    // Without a body: at grazing views (where the relief thins out) soft particles from the same depth model carry
    // the shape; many fine splats read as gas from the side.
    const pts = makePoints(out.pos, out.col, out.size, {
      brightness: (d.particleGain ?? 0.12) * d.brightness,
      nearFade: this.W * 0.01,
      minPx: 0,
      maxPx: 40,
      soft: 'haze',
      cloudPc: this.W * (d.particleSize ?? 1 / 160) * 1.5,
      glow: 1,
    });
    pts.name = `deepsky-${d.id}-gas`;
    pts.userData.base = (d.particleGain ?? 0.12) * d.brightness;
    pts.visible = false;
    this.particles = pts;
    parts.add(pts);
  }

  /** The draped picture and its veil (one relief mesh, shared), and the picture's stars as points. */
  private buildRelief(parts: Group, zRange: number, edge: Uint8Array): void {
    const geo = new PlaneGeometry(this.W, this.H, 127, 127);
    this.reliefGeo = [geo, new PlaneGeometry(this.W, this.H, 16, 16)];
    const make = (veil: number, zOff: number, face: Vector2) =>
      new Mesh(
        geo,
        new ShaderMaterial({
          vertexShader: reliefVert,
          fragmentShader: reliefFrag,
          uniforms: {
            ...this.uniforms,
            uZRange: { value: zRange },
            uZOff: { value: zOff },
            uVeil: { value: veil },
            // A disc galaxy is seen at a grazing angle even from Earth.
            uFace: { value: this.def.depth.model === 'disc' ? new Vector2(0.01, 0.06) : face },
          },
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          side: DoubleSide,
        }),
      );
    this.relief = make(0, 0, new Vector2(0.05, 0.35));
    // The veil: the faint, smooth light a little in front; it goes before the surface does at a
    // grazing angle (there it would read as a second sheet).
    this.veil = make(0.12, zRange * 0.9, new Vector2(0.4, 0.8));
    for (const m of [this.relief, this.veil]) {
      m.frustumCulled = false;
      m.renderOrder = 3;
      parts.add(m);
    }
    // The picture's stars at depths through the nebula (embedded young stars and the field in it),
    // only within the nebula's own outline and fading towards it: a field star in a corner of the
    // frame would trace the rectangle. A galaxy's picture holds only Milky Way foreground stars:
    // those are just taken out (the scene draws its own).
    if (this.def.category === 'galaxy') return;
    const rnd = (i: number) => {
      const x = Math.sin(i * 12.9898 + this.def.ra) * 43758.5453;
      return x - Math.floor(x);
    };
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    const st = this.photoStars;
    for (let i = 0; i < st.length; i += 6) {
      // Edge rows are bottom-up (texture v).
      const ex = Math.min(DEPTH_N - 1, Math.floor(st[i] * DEPTH_N));
      const ey = DEPTH_N - 1 - Math.min(DEPTH_N - 1, Math.floor(st[i + 1] * DEPTH_N));
      const a = Math.min(1, edge[ey * DEPTH_N + ex] / 255 / 0.75);
      if (a < 0.35) continue;
      const k = (a - 0.35) / 0.65;
      pos.push((st[i] - 0.5) * this.W, (0.5 - st[i + 1]) * this.H, (rnd(i) * 2 - 1) * zRange * 1.2);
      const m = Math.max(st[i + 2], st[i + 3], st[i + 4], 1e-3);
      col.push((st[i + 2] / m) * k, (st[i + 3] / m) * k, (st[i + 4] / m) * k);
      size.push(this.W * (0.0012 + 0.004 * st[i + 5]));
    }
    if (pos.length) {
      this.stars = makePoints(pos, col, size, { brightness: 1.2 * this.def.brightness, nearFade: this.W * 0.005, minPx: 1, maxPx: 7 });
      this.stars.name = `deepsky-${this.def.id}-stars`;
      parts.add(this.stars);
    }
  }

  /** Carried round by `m` (its rotation: `q`), as seen from a turning view. */
  carry(m: Matrix4, q: Quaternion): void {
    this.position.applyMatrix4(m);
    this.toSun.applyQuaternion(q);
    this.discAxis?.applyQuaternion(q);
    this.frame.premultiply(m);
    this.group.matrix.premultiply(m);
  }

  update(ctx: DeepContext): void {
    const cam = ctx.camera.position;
    const dist = cam.distanceTo(this.position);
    const W = this.W;
    this.weight = W / Math.max(dist, 1e-9) + (ctx.focusId?.startsWith(this.def.id) ? 1e6 : 0);
    if (this.lowState === 'none' && dist < W * 2 * (this.def.visibleWidths ?? 1500)) this.loadLow();
    if (this.hiState === 'none' && dist < W * 25) this.loadHigh();
    else if (this.hiState !== 'none' && dist > W * 120) this.dropHigh();
    this.group.visible = this.lowState === 'ready' && this.fade > 0.002 && dist < W * (this.def.visibleWidths ?? 1500);
    if (!this.group.visible) return;
    // Deep inside (at a galaxy's black hole, say) the picture means nothing: fade it.
    // Looking at something within or beside this cloud (the Pillars in the Eagle): it stays a faint veil, not a wall.
    const veil = ctx.focusId && !ctx.focusId.startsWith(this.def.id) ? MathUtils.lerp(0.12, 1, MathUtils.smoothstep(dist, W * 0.7, W * 2)) : 1;
    const inside = veil * MathUtils.smoothstep(dist, W * 0.002, W * 0.05) * this.fade;
    const toCam = cam.clone().sub(this.position);
    const view = toCam.clone().normalize();
    const facing = Math.abs(view.dot(this.toSun));
    const px0 = (W / Math.max(dist, 1e-9)) * (window.innerHeight / 2) / Math.tan(MathUtils.degToRad(ctx.camera.fov) / 2);
    if (this.reliefGeo && this.relief && this.veil) this.relief.geometry = this.veil.geometry = this.reliefGeo[px0 < 150 ? 1 : 0];
    // The photograph holds from the Sun's side (a flat disc: from anywhere well above its plane, either
    // side); from elsewhere the body made from it takes over. A few pixels wide, it stays the photograph.
    let photo = 1;
    if (this.volume?.ready) {
      const signed = view.dot(this.toSun);
      photo = this.discAxis
        ? Math.max(MathUtils.smoothstep(signed, 0.95, 0.99), MathUtils.smoothstep(Math.abs(view.dot(this.discAxis)), this.discHold, this.discHold + 0.27))
        : this.def.category === 'galaxy'
          ? MathUtils.smoothstep(signed, 0.93, 0.99)
          : MathUtils.smoothstep(signed, 0.8, 0.96);
      // A disc shows its tilt even when small: only as a dot is it the flat picture from every side.
      photo = Math.max(photo, this.discAxis ? 1 - MathUtils.smoothstep(px0, 8, 20) : 1 - MathUtils.smoothstep(px0, 24, 70));
    }
    if (this.def.bodyApart) photo = MathUtils.smoothstep(view.dot(this.toSun), 0.86, 0.98);
    this.photoAmount = photo;
    this.volume?.update(ctx.camera, (1 - photo) * inside, 0.95 * this.def.brightness, px0);
    this.members?.update(ctx.camera, (1 - photo) * inside * 0.8);
    this.uniforms.uIntensity.value = 0.95 * this.def.brightness * inside * photo;
    // On (or near) the Earth-side axis the relief is scaled by its depth so it lines up with the
    // photograph exactly.
    const along = toCam.dot(this.toSun);
    const onAxis = MathUtils.smoothstep(facing, 0.9, 0.99);
    this.uniforms.uEye.value = along > 0 && onAxis > 0 ? along / onAxis : 0;
    // What the picture hides of what lies behind: up close it fades (inside), and so does that.
    // Gas is thin: the Milky Way glows faintly through a nebula. A galaxy in focus is opaque.
    const galaxy = this.def.category === 'galaxy';
    this.coverAmount.value = inside * photo * MathUtils.smoothstep(facing, 0.5, 0.9) * (galaxy ? 1 : 0.6) * (this.def.bodyApart === 'light' ? 0 : 1);
    const focused = galaxy && ctx.focusId === this.def.id;
    this.cover.material.uniforms.uOpaque.value = MathUtils.lerp(this.cover.material.uniforms.uOpaque.value as number, focused ? 1 : 0, Math.min(1, ctx.dt * 3 || 1));
    this.cover.visible = this.depthReady && this.coverAmount.value > 0.004;

    // The survey round the picture, once the picture has its depth map (for the level match).
    // Round a nebula its own gas goes on instead (Surround): the survey's colours never matched.
    if (this.depthReady && !this.surround && this.def.bodyApart !== 'light' && this.ctxState === 'none' && dist < W * 300) this.loadContext();
    // A survey is a flat picture of a whole region: from inside that region it would be a fog over
    // everything (and over the Milky Way behind), so it gives way as the camera comes close to it.
    const ctxSize = this.ctxGas.material.uniforms.uSize.value as number;
    // It is flat, too: it goes as the photograph gives way to the body.
    this.ctxK.value = inside * photo * MathUtils.smoothstep(dist, ctxSize * 0.12, ctxSize * 0.35);
    this.ctxGas.visible = this.ctxDust.visible = this.ctxState === 'ready' && this.ctxK.value > 0.003;

    // At grazing views the relief thins out and the particles carry the shape.
    if (this.particles) {
      const pts = this.particles;
      const b = (pts.userData.base as number) * 1.75 * (1 - MathUtils.smoothstep(facing, 0.12, 0.45)) * inside;
      // Off (facing the picture, say): skip the 120k vertices altogether.
      pts.visible = b > 1e-5;
      // Small on screen: a random subset (samples are in random order) carries
      // the same light; the full cloud only when it spans ~600 px.
      const count = pts.geometry.getAttribute('position').count;
      const px = (W / Math.max(dist, 1e-9)) * (window.innerHeight / 2) / Math.tan(MathUtils.degToRad(ctx.camera.fov) / 2);
      const n = Math.min(count, Math.max(6000, Math.round(count * (px / 600) ** 2)));
      pts.geometry.setDrawRange(0, n);
      pts.material.uniforms.uBrightness.value = b * (count / n);
    }
    if (this.surround) {
      const px = (W / Math.max(dist, 1e-9)) * (window.innerHeight / 2) / Math.tan(MathUtils.degToRad(ctx.camera.fov) / 2);
      this.surround.update(ctx.camera, inside, px);
    }
    if (this.hiState === 'ready') this.detail.update(ctx.camera, this.group, ctx.dt);
    this.pulsar?.update(ctx.elapsed, ctx.camera);
  }
}

/** What to draw round a picture: a star-forming region lies in gas, a dying star's shell in almost none. */
function surroundOf(d: NebulaDef): SurroundSpec | null {
  if (d.category === 'galaxy' || d.folder) return null;
  if (d.category === 'birth') return { gas: 2.6, dust: 2.6, stars: 12_000 };
  // Close-ups and small shells: the stars of the disc, a trace of gas.
  return { gas: 0.6, dust: 0.9, stars: 9000 };
}
