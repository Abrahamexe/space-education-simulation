import {
  AddEquation,
  type Texture,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CustomBlending,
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
  NoBlending,
  OneFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RawShaderMaterial,
  RepeatWrapping,
  Scene,
  Sphere,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { DISC_IMAGE } from '../../config/galaxy';
import { BODIES, bodiesAt, DT, placeAt, SPINS, sunPath } from '../../physics/fallingStars';
import { KMS, type Future } from '../../physics/localGroupFutures';
import beginFrag from '../../shaders/futures/begin.frag?raw';
import common from '../../shaders/futures/common.glsl?raw';
import showFrag from '../../shaders/futures/show.frag?raw';
import starsFrag from '../../shaders/futures/stars.frag?raw';
import starsVert from '../../shaders/futures/stars.vert?raw';
import stepFrag from '../../shaders/futures/step.frag?raw';

const FULL = /* glsl */ `precision highp float; in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** The eye closes a little where the picture's brightest part would burn out: a power mean over its small copies. */
const SHOW_VERT = /* glsl */ `
uniform sampler2D uBack; uniform sampler2D uFront; uniform vec2 uPx;
varying vec2 vP; varying float vEye;
void main() {
  vP = position.xy;
  float lod = max(0.0, log2(1.0 / uPx.y / 24.0)), sum = 0.0;
  for (int i = 0; i < 16; i++) for (int j = 0; j < 10; j++) {
    vec2 uv = (vec2(i, j) + 0.5) / vec2(16.0, 10.0);
    vec3 c = textureLod(uBack, uv, lod).rgb + textureLod(uFront, uv, lod).rgb;
    float l = max(c.r, max(c.g, c.b));
    sum += l * l * l * l;
  }
  float peak = pow(sum / 6.0, 0.25);
  vEye = 1.0 / max(1.0, peak / 0.9);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

/** Galactic axes to the scene's: the Galaxy's north up. */
const toScene = (v: ArrayLike<number>, i = 0, out = new Vector3()) => out.set(v[i], v[i + 2], -v[i + 1]);

const smooth = MathUtils.smoothstep;

/**
 * Half a million stars of four galaxies, led by gravity on the graphics card along one of the possible futures:
 * the galaxies' haloes run on the paths worked out beforehand, and each star falls in the pull of all four.
 */
export class FuturesScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.01, 1e6);
  /** Gyr from now that the stars stand at. */
  time = 0;
  future: Future | null = null;
  /** The Sun's own way, a point every step. */
  private sun: Float32Array = new Float32Array(0);
  private at = 0;
  private readonly grid: Vector2;
  private readonly now: WebGLRenderTarget[] = [];
  private flip = 0;
  private readonly light: WebGLRenderTarget;
  private readonly begin: Mesh<PlaneGeometry, RawShaderMaterial>;
  private readonly step: Mesh<PlaneGeometry, RawShaderMaterial>;
  private readonly stars: Points<BufferGeometry, RawShaderMaterial>;
  private readonly show: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly passes = new Scene();
  private readonly flat = new Camera();
  private readonly gal = {
    uC: { value: [0, 1, 2, 3].map(() => new Vector3()) },
    uCv: { value: [0, 1, 2, 3].map(() => new Vector3()) },
    uN: { value: SPINS.map((n) => toScene(n)) },
    uE: { value: [0, 1, 2, 3].map(() => new Vector3()) },
    uHalo: { value: [0, 1, 2, 3].map(() => new Vector4()) },
    uDisc: { value: [0, 1, 2, 3].map(() => new Vector4()) },
    uFix: { value: [0, 1, 2, 3].map(() => new Vector4()) },
    uReach: { value: new Vector4() },
    uGrid: { value: new Vector2() },
  };
  private readonly shift = new Vector2();

  constructor(private readonly renderer: WebGLRenderer, small: boolean) {
    this.grid = small ? new Vector2(512, 384) : new Vector2(1024, 640);
    this.gal.uGrid.value.copy(this.grid);
    // Where each disc's own angle begins: in the Milky Way's, from the Sun through the centre.
    this.gal.uN.value.forEach((n, i) => this.gal.uE.value[i].copy(i ? new Vector3(0, 0, 1).cross(n).normalize() : new Vector3(1, 0, 0)));
    for (let i = 0; i < 2; i++) this.now.push(new WebGLRenderTarget(this.grid.x, this.grid.y, { count: 2, type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false }));
    this.light = new WebGLRenderTarget(4, 4, { count: 2, type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false });
    const glsl = (s: string) => s.replace('//COMMON', common);
    const quad = new PlaneGeometry(2, 2);
    const pass = (frag: string, uniforms: Record<string, { value: unknown }>) => {
      const m = new Mesh(quad, new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: FULL, fragmentShader: glsl(frag), uniforms: { ...this.gal, ...uniforms }, depthTest: false, depthWrite: false, blending: NoBlending }));
      m.frustumCulled = false;
      return m;
    };
    this.begin = pass(beginFrag, { uSize: { value: BODIES.map((b) => new Vector4(b.scale, b.edge, b.rb, b.thick)) } });
    this.step = pass(stepFrag, { uPos: { value: null }, uVel: { value: null }, uDt: { value: DT } });

    const n = this.grid.x * this.grid.y;
    const id = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) (id[i * 2] = i % this.grid.x), (id[i * 2 + 1] = Math.floor(i / this.grid.x));
    const geo = new BufferGeometry();
    geo.boundingSphere = new Sphere();
    geo.setAttribute('position', new BufferAttribute(id, 2));
    this.stars = new Points(geo, new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: glsl(starsVert), fragmentShader: starsFrag, transparent: true, depthTest: false, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      uniforms: { ...this.gal, uPos: { value: null }, uVel: { value: null }, uFace: { value: null }, uHasFace: { value: 0 }, uView: { value: new Matrix4() }, uProj: { value: new Matrix4() }, uEye: { value: new Vector3() }, uFocal: { value: 1000 }, uTurn: { value: [0, 0] }, uAge: { value: 0 }, uBurst: { value: [0, 0] }, uGain: { value: 1 }, uInside: { value: 0 }, uBandOn: { value: 0 } },
    }));
    this.stars.frustumCulled = false;
    this.show = new Mesh(quad, new ShaderMaterial({
      vertexShader: SHOW_VERT, fragmentShader: showFrag, depthTest: false, depthWrite: false,
      uniforms: { uBack: { value: this.light.textures[0] }, uFront: { value: this.light.textures[1] }, uExposure: { value: 1 }, uPx: { value: new Vector2() }, uRight: { value: new Vector3() }, uTop: { value: new Vector3() }, uAhead: { value: new Vector3() }, uLens: { value: new Vector2() }, uShift: { value: this.shift }, uInside: { value: 0 }, uBand: { value: null }, uBandOn: { value: 0 }, uToBand: { value: new Matrix3() } },
    }));
    this.show.frustumCulled = false;
    this.scene.add(this.show);
    new TextureLoader().load(`${import.meta.env.BASE_URL}textures/surface/milkyway-eso-4k.jpg`, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.wrapS = RepeatWrapping;
      if (this.keep(t)) return;
      this.show.material.uniforms.uBand.value = t;
      this.bandHere = true;
    });
    new TextureLoader().load(`${import.meta.env.BASE_URL}${small ? DISC_IMAGE.low : DISC_IMAGE.high}`, (t) => {
      t.colorSpace = SRGBColorSpace;
      if (this.keep(t)) return;
      this.stars.material.uniforms.uFace.value = t;
      this.stars.material.uniforms.uHasFace.value = 1;
    });
  }

  private bandHere = false;
  private over = false;
  private readonly pictures: Texture[] = [];

  /** Remembered, to be given back; true if the scene has closed meanwhile. */
  private keep(t: Texture): boolean {
    if (this.over) t.dispose();
    else this.pictures.push(t);
    return this.over;
  }

  /** How far a disc reaches down in the picture from its centre (kpc). */
  below(k: number): number {
    const lean = this.camera.up.dot(this.gal.uN.value[k]);
    return [15, 19, 6, 4][k] * Math.sqrt(Math.max(0, 1 - lean * lean)) + 2;
  }

  /** Whether this graphics card can carry the stars at all. */
  static able(renderer: WebGLRenderer): boolean {
    return !!renderer.getContext().getExtension('EXT_color_buffer_float') && renderer.capabilities.maxVertexTextures > 3;
  }

  /** A galaxy's place at a time (Gyr), scene axes. */
  place(k: number, t: number, out = new Vector3()): Vector3 {
    return toScene(placeAt(this.future!, k, t), 0, out);
  }

  private setBodies(t: number): void {
    const { uC, uCv, uHalo, uDisc, uFix, uReach } = this.gal;
    bodiesAt(this.future!, t).forEach((b, k) => {
      toScene(b.c, 0, uC.value[k]);
      toScene(b.v, 0, uCv.value[k]);
      uHalo.value[k].fromArray(b.halo);
      uDisc.value[k].fromArray(b.disc);
      uFix.value[k].set(b.fix[0], b.fix[2], -b.fix[1], b.hold);
      uReach.value.setComponent(k, b.reach);
    });
  }

  /** Another future: the stars go back to today. */
  begins(f: Future): void {
    this.future = f;
    this.at = 0;
    this.time = 0;
    this.setBodies(0);
    this.draw(this.begin, this.now[this.flip]);
    this.sun = sunPath(f);
  }

  private draw(m: Mesh | Points, to: WebGLRenderTarget): void {
    const { renderer } = this;
    this.passes.clear();
    this.passes.add(m);
    const [was, auto] = [renderer.getRenderTarget(), renderer.autoClear];
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    renderer.render(this.passes, this.flat);
    renderer.setRenderTarget(was);
    renderer.autoClear = auto;
  }

  /** Leads the stars towards a time (Gyr), no more than `most` steps now; true once there. */
  lead(t: number, most: number): boolean {
    const want = Math.round((t * 1000) / DT);
    // Back past half the way: quicker from today on again.
    if (want < this.at / 2) {
      this.setBodies(0);
      this.draw(this.begin, this.now[this.flip]);
      this.at = 0;
    }
    const u = this.step.material.uniforms;
    for (let i = 0; i < most && this.at !== want; i++) {
      const dir = Math.sign(want - this.at);
      this.setBodies(((this.at + dir * 0.5) * DT) / 1000);
      const from = this.now[this.flip];
      u.uPos.value = from.textures[0];
      u.uVel.value = from.textures[1];
      u.uDt.value = dir * DT;
      this.flip = 1 - this.flip;
      this.draw(this.step, this.now[this.flip]);
      this.at += dir;
    }
    this.time = (this.at * DT) / 1000;
    return this.at === want;
  }

  sunAt(t: number, out = new Vector3()): Vector3 {
    const i = MathUtils.clamp(Math.round((t * 1000) / DT), 0, this.sun.length / 3 - 1);
    return toScene(this.sun, i * 3, out);
  }

  // ---- The picture ----------------------------------------------------------------------------------

  /** The camera; `lift`: the picture's middle moved up, of its half height. */
  look(eye: Vector3, target: Vector3, up: Vector3, lift: number, fov: number): void {
    const { camera } = this;
    const [w, h] = [window.innerWidth, window.innerHeight];
    camera.aspect = w / h;
    camera.fov = fov;
    camera.position.copy(eye);
    camera.up.copy(up);
    camera.lookAt(target);
    camera.setViewOffset(w, h, 0, (lift * h) / 2, w, h);
    this.shift.set(0, -lift);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  /** Light of the stars where they stand, drawn for the camera. `inside`: seen from the Sun. */
  paint(inside: boolean): void {
    const f = this.future!;
    const { camera, renderer, light } = this;
    const t = this.time;
    const size = renderer.getDrawingBufferSize(new Vector2());
    const k = Math.min(1, 2560 / size.x);
    const [w, h] = [Math.round(size.x * k), Math.round(size.y * k)];
    if (light.width !== w || light.height !== h) light.setSize(w, h);
    this.setBodies(t);
    const u = this.stars.material.uniforms;
    const from = this.now[this.flip];
    u.uPos.value = from.textures[0];
    u.uVel.value = from.textures[1];
    u.uView.value.copy(camera.matrixWorldInverse);
    u.uProj.value.copy(camera.projectionMatrix);
    u.uEye.value.copy(camera.position);
    const lens = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    u.uFocal.value = h / 2 / lens;
    // The arms go round as a whole, slower than the stars that pass through them: 18 km/s for each kpc.
    u.uTurn.value = [t * 18 * KMS, t * 14 * KMS];
    const end = f.merged === null ? 99 : f.merged;
    u.uAge.value = smooth(t, end + 0.2, end + 2.2);
    // Each close passage crushes the gas: stars are born for some hundred million years after it.
    let burst = 0;
    for (const p of this.passes_) if (t > p.t - 0.05) burst = Math.max(burst, p.force * smooth(t, p.t - 0.05, p.t + 0.12) * Math.exp(-Math.max(0, t - p.t - 0.12) / 0.35));
    u.uBurst.value = [burst, burst * 0.6];
    u.uGain.value = (inside ? 0.0022 : 0.0042) * (655360 / (this.grid.x * this.grid.y));
    u.uInside.value = inside ? 1 : 0;
    const band = inside && this.bandHere ? this.bandOf(t) : 0;
    u.uBandOn.value = band;
    this.show.material.uniforms.uBandOn.value = band;
    const clear = renderer.getClearAlpha();
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(light);
    renderer.setClearAlpha(0);
    renderer.clear(true, false, false);
    renderer.setClearAlpha(clear);
    renderer.setRenderTarget(was);
    this.draw(this.stars, light);
    const s = this.show.material.uniforms;
    s.uPx.value.set(1 / w, 1 / h);
    s.uInside.value = inside ? 1 : 0;
    camera.matrixWorld.extractBasis(s.uRight.value, s.uTop.value, s.uAhead.value);
    s.uAhead.value.negate();
    s.uLens.value.set(lens * camera.aspect, lens);
  }

  /** How far the sky round the Sun is still today's Milky Way: 1 … 0 once its disc is torn or the Sun thrown out of it. */
  private bandOf(t: number): number {
    const f = this.future!;
    const n = this.gal.uN.value[0];
    const to = this.gal.uC.value[0].clone().sub(this.sunAt(t));
    const z = to.dot(n);
    const flat = to.addScaledVector(n, -z);
    const r = flat.length();
    const x = flat.normalize();
    // Galactic north is against the spin.
    const north = n.clone().negate();
    const y = new Vector3().crossVectors(north, x);
    this.show.material.uniforms.uToBand.value.set(x.x, x.y, x.z, y.x, y.y, y.z, north.x, north.y, north.z);
    return (1 - smooth(Math.abs(z), 1.5, 4)) * (1 - smooth(Math.abs(r - 8), 5, 9)) * (f.merged === null ? 1 : 1 - smooth(t, f.merged - 0.5, f.merged + 0.1));
  }

  /** The close passages of this future: when, and how hard. */
  passes_: { t: number; d: number; force: number }[] = [];

  private readonly d = new Vector3();

  project(p: Vector3): { x: number; y: number } | null {
    const v = this.d.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z >= 0) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }

  dispose(): void {
    this.over = true;
    for (const t of [...this.now, this.light, ...this.pictures]) t.dispose();
    for (const m of [this.begin, this.step, this.stars, this.show]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
