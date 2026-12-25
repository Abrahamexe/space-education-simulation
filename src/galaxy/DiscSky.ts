import {
  AddEquation,
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  ConstantAlphaFactor,
  CustomBlending,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Matrix3,
  Mesh,
  OneFactor,
  OrthographicCamera,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import bakeVert from '../shaders/galaxy/volume.vert?raw';
import bakeFrag from '../shaders/galaxy/discSkyBake.frag?raw';
import gasNoise from '../shaders/deepsky/gasnoise.glsl?raw';
import vert from '../shaders/galaxy/discSky.vert?raw';
import frag from '../shaders/galaxy/discSky.frag?raw';
import { DISC_IMAGE_WIDTH_PC } from '../config/galaxy';
import { GAL } from './GalaxyModel';
import { gpuBudget } from '../core/gpuBudget';
import { galaxyNoise } from './noise';

/** Size of the baked sky, jittered passes averaged in it, and rows drawn a frame. */
export interface SkyQuality {
  width: number;
  passes: number;
  rows: number;
}

/** Camera this far (pc) from where a sky was made: it no longer fits, and fades. */
const FITS_PC = [300, 1500] as const;
/** Made anew when the camera (or where it is flying to) is this far from the last one (pc). */
const REMAKE_PC = 60;
const PROBE = [128, 24] as const;

interface Sky {
  target: WebGLRenderTarget;
  /** Scene position (pc) it was made for. */
  at: Vector3;
  /** Exposure, and the one it eases to (measured again when all passes are in). */
  gain: number;
  goal: number;
  /** Passes that are whole, and rows of the next one. */
  pass: number;
  row: number;
  q: SkyQuality;
  /** 0..1, eases to 1 once the first pass is in and back to 0 when the next one takes over. */
  shown: number;
}

/**
 * The Milky Way behind the objects inside it. The volume of the whole disc (DiscVolume) is made for
 * the view from outside; from within, the same picture, light and dust are marched once for the whole
 * sky, a strip a frame, and reused: near an object the backdrop hardly changes. A flight makes the sky
 * of its destination on the way. It shows from the first pass on, a little grainy; the others clear it up.
 */
export class DiscSky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  quality: SkyQuality = { width: 3072, passes: 8, rows: 128 };
  private readonly bake: ShaderMaterial;
  private readonly bakeQuad: Mesh;
  private readonly probe: ShaderMaterial;
  private readonly probeTarget = new WebGLRenderTarget(PROBE[0], PROBE[1], { type: HalfFloatType, depthBuffer: false });
  readonly scene = new Scene();
  private readonly ortho = new OrthographicCamera();
  private readonly skies: (Sky | null)[] = [null, null];
  private current = 0;
  private job: { slot: number; at: Vector3; q: SkyQuality; resume: boolean; waiting: boolean } | null = null;
  private hasPicture = false;
  private hasNoise = false;
  private readonly tmp = new Vector3();

  constructor() {
    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.bake = new ShaderMaterial({
      vertexShader: bakeVert,
      fragmentShader: gasNoise + bakeFrag,
      uniforms: {
        uN: { value: null },
        uFil: { value: null },
        uImg: { value: null as Texture | null },
        uWidth: { value: DISC_IMAGE_WIDTH_PC / 1000 },
        uLod: { value: 0 },
        uPass: { value: 0 },
        uTexel: { value: 0.002 },
        uCam: { value: new Vector3() },
      },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: ConstantAlphaFactor,
      blendDst: OneFactor,
    });
    // A few hundred samples along the band, to set the exposure by.
    this.probe = new ShaderMaterial({
      vertexShader: bakeVert,
      fragmentShader: `uniform sampler2D uSky; varying vec2 vNdc;
        void main() { gl_FragColor = textureLod(uSky, vec2(vNdc.x * 0.5 + 0.5, 0.5 + 0.2 * vNdc.y), 0.0); }`,
      uniforms: { uSky: { value: null } },
      depthTest: false,
      depthWrite: false,
    });
    this.bakeQuad = new Mesh(tri, this.bake);
    this.bakeQuad.frustumCulled = false;
    this.scene.add(this.bakeQuad);

    this.mesh = new Mesh(
      new SphereGeometry(1, 64, 32),
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          uSkyA: { value: null },
          uSkyB: { value: null },
          uFillA: { value: new Vector3(0, 1, 1) },
          uFillB: { value: new Vector3(0, 1, 1) },
          uGain: { value: { x: 0, y: 0 } },
          uPix: { value: 0.001 },
          uFocus: { value: new Vector4() },
          uToDisc: { value: new Matrix3().set(-GAL.ys.x, -GAL.ys.y, -GAL.ys.z, -GAL.xs.x, -GAL.xs.y, -GAL.xs.z, GAL.n.x, GAL.n.y, GAL.n.z) },
        },
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        // Not `transparent`: it is drawn first, behind the solid bodies.
        blending: AdditiveBlending,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
    this.mesh.name = 'galaxy-disc-sky';
    this.mesh.visible = false;
    galaxyNoise()
      .then((n) => {
        this.bake.uniforms.uN.value = n.smooth;
        this.bake.uniforms.uFil.value = n.threads;
        this.hasNoise = true;
      })
      .catch(() => undefined);
  }

  setPicture(tex: Texture): void {
    this.bake.uniforms.uImg.value = tex;
    this.bake.uniforms.uLod.value = Math.log2(((tex.image as { width?: number } | null)?.width ?? 4096) / 4096);
    this.hasPicture = true;
  }

  /** Makes the whole sky of one place a strip a call, for a scene of its own; true once all of it is in. */
  make(renderer: WebGLRenderer, at: Vector3): boolean {
    if (!this.hasNoise || !this.hasPicture) return false;
    const cur = this.skies[this.current];
    if (cur && cur.at.distanceTo(at) < 1 && cur.pass >= cur.q.passes) return true;
    if (!this.job) this.plan(at, true);
    if (this.job && !this.job.waiting) this.strip(renderer);
    return false;
  }

  /** That sky: longitude and latitude in the disc's frame, and what to multiply it by. */
  get made(): { map: Texture; gain: number } | null {
    const s = this.skies[this.current];
    return s && s.goal > 0 ? { map: s.target.texture, gain: (s.goal * s.q.passes) / Math.max(1, s.pass) } : null;
  }

  dispose(): void {
    for (const s of this.skies) s?.target.dispose();
    this.probeTarget.dispose();
    this.skies.fill(null);
    this.job = null;
  }

  private toDisc(v: Vector3, out: Vector3): Vector3 {
    return out.set(-v.dot(GAL.ys), -v.dot(GAL.xs), v.dot(GAL.n));
  }

  /**
   * Every frame. `k`: how much of it shows here; `aim`: where a flight will end, if that is a place to
   * see it from; `focus`: the object in focus (scene) and its radius (pc), 0 for none.
   */
  update(renderer: WebGLRenderer, camera: PerspectiveCamera, viewportH: number, k: number, aim: Vector3 | null, flying: boolean, focus: Vector3, focusR: number, dt: number): void {
    if (!this.hasNoise || !this.hasPicture) return;
    const want = aim ?? (!flying && k > 0.002 ? camera.position : null);
    if (want) this.plan(want, aim !== null);
    if (this.job && !this.job.waiting) this.strip(renderer);

    const u = this.mesh.material.uniforms;
    const g = [0, 0];
    for (let i = 0; i < 2; i++) {
      const s = this.skies[i];
      if (!s) continue;
      s.shown = MathUtils.clamp(s.shown + (i === this.current ? dt : -dt) / 0.7, 0, 1);
      s.gain += (s.goal - s.gain) * (1 - Math.exp(-dt * 3));
      const fill = (i ? u.uFillB : u.uFillA).value as Vector3;
      fill.set(s.row / (s.q.width / 2), s.q.passes / (s.pass + 1), s.q.passes / Math.max(1, s.pass));
      const off = s.at.distanceTo(camera.position) / Math.max(1, this.outside(s.at));
      g[i] = s.gain * k * MathUtils.smoothstep(s.shown, 0, 1) * (1 - MathUtils.smoothstep(off, FITS_PC[0], FITS_PC[1]));
    }
    this.mesh.visible = g[0] + g[1] > 1e-4;
    if (!this.mesh.visible) return;
    u.uGain.value.x = g[0];
    u.uGain.value.y = g[1];
    u.uSkyA.value = this.skies[0]?.target.texture ?? null;
    u.uSkyB.value = this.skies[1]?.target.texture ?? null;
    u.uPix.value = (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2)) / viewportH;
    this.tmp.subVectors(focus, camera.position);
    const D = Math.max(this.tmp.length(), 1e-12);
    const f = u.uFocus.value as Vector4;
    this.toDisc(this.tmp.clone().divideScalar(D), this.tmp);
    f.set(this.tmp.x, this.tmp.y, this.tmp.z, focusR > 0 ? Math.min(Math.atan(focusR / D), 0.5) : 0);
  }

  /** From well outside the disc the view changes more slowly with the camera's place. */
  private outside(p: Vector3): number {
    return p.distanceTo(GAL.centre) / 15_000;
  }

  private plan(want: Vector3, aimed: boolean): void {
    const near = (p: Vector3) => p.distanceTo(want) < REMAKE_PC * Math.max(1, this.outside(p));
    if (this.job) {
      // A new destination: what is being made is for nowhere. Moving about: let it finish.
      if (!aimed || this.job.waiting || near(this.job.at)) return;
      this.job = null;
    }
    const cur = this.skies[this.current];
    if (cur && near(cur.at)) {
      if (cur.pass >= cur.q.passes) return;
      // Left half made for a flight that came back: carried on with.
      if (cur.q === this.quality) {
        this.job = { slot: this.current, at: cur.at.clone(), q: cur.q, resume: true, waiting: false };
        return;
      }
    }
    const slot = cur ? 1 - this.current : this.current;
    // The other one is still fading out.
    if ((this.skies[slot]?.shown ?? 0) > 0) return;
    this.job = { slot, at: want.clone(), q: this.quality, resume: false, waiting: false };
  }

  private strip(renderer: WebGLRenderer): void {
    const job = this.job!;
    const { width: w, passes } = job.q;
    const h = w / 2;
    let sky = this.skies[job.slot];
    if (!sky || sky.target.width !== w) {
      sky?.target.dispose();
      const target = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping });
      sky = { target, at: new Vector3(), gain: 0, goal: 0, pass: 0, row: 0, q: job.q, shown: 0 };
      this.skies[job.slot] = sky;
    }
    const fresh = !job.resume;
    if (fresh) {
      job.resume = true;
      sky.pass = sky.row = sky.gain = sky.goal = 0;
      sky.q = job.q;
      sky.at.copy(job.at);
    }
    // The band of the disc costs several times what the poles do; a slower screen leaves a frame more time, a busy card less.
    const band = Math.abs((sky.row + job.q.rows / 2) / h - 0.5) < 0.17;
    const rows = Math.round(job.q.rows * (band ? 0.35 : 1.35) * gpuBudget.piece * MathUtils.clamp(gpuBudget.refresh / 7, 1, 2.2)) || 1;
    const u = this.bake.uniforms;
    const old = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    const t = sky.target;
    if (fresh) {
      renderer.setRenderTarget(t);
      renderer.clear();
    }
    this.toDisc(this.tmp.copy(job.at).sub(GAL.centre).multiplyScalar(0.001), u.uCam.value as Vector3);
    u.uPass.value = sky.pass;
    u.uTexel.value = (2 * Math.PI) / w;
    this.bake.blendAlpha = 1 / passes;
    this.bakeQuad.material = this.bake;
    t.scissorTest = true;
    t.scissor.set(0, sky.row, w, rows);
    renderer.setRenderTarget(t);
    renderer.render(this.scene, this.ortho);
    t.scissorTest = false;
    sky.row += rows;
    if (sky.row >= h) {
      sky.row = 0;
      sky.pass++;
      // The first is enough to show, the last settles the exposure.
      if (sky.pass === 1 || sky.pass >= passes) this.expose(renderer, sky);
    }
    renderer.setRenderTarget(old);
    renderer.autoClear = autoClear;
  }

  /** Read a few hundred samples back, set the exposure and show it; with all passes in, the job is done. */
  private expose(renderer: WebGLRenderer, sky: Sky): void {
    const job = this.job!;
    const last = sky.pass >= sky.q.passes;
    const missing = sky.q.passes / sky.pass;
    job.waiting = last;
    this.probe.uniforms.uSky.value = sky.target.texture;
    this.bakeQuad.material = this.probe;
    renderer.setRenderTarget(this.probeTarget);
    renderer.render(this.scene, this.ortho);
    const buf = new Uint16Array(PROBE[0] * PROBE[1] * 4);
    renderer
      .readRenderTargetPixelsAsync(this.probeTarget, 0, 0, PROBE[0], PROBE[1], buf)
      .then(() => {
        // Given up meanwhile for another destination.
        if (this.job !== job) return;
        const f = (i: number) => DataUtils.fromHalfFloat(buf[i]);
        const L: number[] = [];
        for (let i = 0; i < buf.length; i += 4) L.push(f(i) * 0.3 + f(i + 1) * 0.5 + f(i + 2) * 0.2);
        L.sort((a, b) => a - b);
        // Not brightened without end: from far outside the band is a small part of the sky.
        sky.goal = 0.8 / Math.max(L[Math.floor(L.length * 0.93)] * missing, 0.02);
        if (sky.gain > 0) return;
        sky.gain = sky.goal;
        sky.shown = 0;
        this.current = job.slot;
      })
      .catch(() => undefined)
      .finally(() => {
        if (last && this.job === job) this.job = null;
      });
  }
}
