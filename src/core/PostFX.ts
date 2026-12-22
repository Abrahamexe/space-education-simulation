import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  FXAAEffect,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import {
  HalfFloatType,
  MathUtils,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  Texture,
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type WebGLRenderer,
  type Material,
  type Mesh,
} from 'three';
import { LENS_FLARE, POSTFX } from '../config/visual';
import { GradeEffect } from './effects/GradeEffect';
import { BlackHoleEffect, type BlackHoleView } from './effects/BlackHoleEffect';
import { LensFlareEffect } from './effects/LensFlareEffect';
import { SanitizeEffect } from './effects/SanitizeEffect';
import type { FrameContext } from './types';
import { calm, flying } from './calm';
import { Dissolve } from './Dissolve';
import { nextFrame, sendTexture } from './uploads';

/** A bright source that drives the lens flare (the Sun). */
export interface FlareSource {
  getRenderPosition(out: Vector3): Vector3;
  getRadius(): number;
}

/** A sphere that can block the flare source (planets, moons — Phase 2+). */
export interface FlareOccluder {
  getRenderPosition(out: Vector3): Vector3;
  getRadius(): number;
}

/**
 * Post-processing chain, all in a half-float HDR target:
 *
 *   RenderPass ─▶ [Sanitize → Bloom → LensFlare → Grade(exposure, vignette) → ToneMapping]
 *              ─▶ [SMAA | FXAA]  (anti-aliasing on the tone-mapped, display-range image)
 *
 * The renderer's own tone mapping stays off; ToneMappingEffect does it so
 * bloom and flare operate on true HDR values.
 */
export class PostFX {
  readonly composer: EffectComposer;
  /** One view fading into the next (ViewSwitch.ts). */
  readonly dissolve: Dissolve;
  readonly blackHole = new BlackHoleEffect();
  private readonly lensPass: EffectPass;
  readonly bloom: BloomEffect;
  readonly flare: LensFlareEffect;
  readonly grade: GradeEffect;
  readonly toneMapping: ToneMappingEffect;
  readonly smaa: SMAAEffect;
  private readonly smaaPass: EffectPass;
  private readonly fxaaPass: EffectPass;

  private flareSource: FlareSource | null = null;
  private readonly occluders = new Set<FlareOccluder>();
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();
  private readonly tmpView = new Vector3();

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    private readonly camera: PerspectiveCamera,
  ) {
    this.dissolve = new Dissolve(renderer);
    this.composer = new EffectComposer(renderer, {
      frameBufferType: HalfFloatType,
      multisampling: 0,
    });

    this.bloom = new BloomEffect({
      mipmapBlur: true,
      intensity: POSTFX.bloom.intensity,
      luminanceThreshold: POSTFX.bloom.luminanceThreshold,
      luminanceSmoothing: POSTFX.bloom.luminanceSmoothing,
      radius: POSTFX.bloom.radius,
      levels: POSTFX.bloom.levels,
    });
    this.flare = new LensFlareEffect();
    this.grade = new GradeEffect();
    this.toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });
    // Bloom builds its mip chain from the raw render: keep NaN / Inf out of it
    // (the image itself is scrubbed by the SanitizeEffect in the same pass).
    const lum = this.bloom.luminanceMaterial;
    lum.fragmentShader = lum.fragmentShader.replace(
      'vec4 texel=texture2D(inputBuffer,vUv);',
      'vec4 texel=texture2D(inputBuffer,vUv);if(any(equal(floatBitsToUint(texel)&0x7f800000u,uvec4(0x7f800000u))))texel=vec4(0.0);texel=clamp(texel,0.0,3.0e4);',
    );
    lum.needsUpdate = true;
    // The bright-pass feeds a blur that starts at half resolution anyway.
    this.bloom.luminancePass.resolution.scale = 0.5;

    const hdrPass = new EffectPass(camera, new SanitizeEffect(), this.bloom, this.flare, this.grade, this.toneMapping);
    // Antialiasing: SMAA (three passes) on high / ultra, FXAA (one) below.
    this.smaaPass = new EffectPass(camera, this.smaa);
    this.fxaaPass = new EffectPass(camera, new FXAAEffect());
    this.fxaaPass.enabled = false;
    // Breaks up banding in dark sky gradients.
    this.smaaPass.dithering = this.fxaaPass.dithering = true;

    this.composer.addPass(new RenderPass(scene, camera));
    // Ray-traced black hole (galaxy view): its own pass so the lensed image
    // feeds bloom and the rest; off unless a hole is near.
    this.lensPass = new EffectPass(camera, this.blackHole);
    this.lensPass.enabled = false;
    this.composer.addPass(this.lensPass);
    this.composer.addPass(hdrPass);
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(this.fxaaPass);
  }

  /** Antialiasing level (quality presets): 0–1 FXAA, 2–3 SMAA high / ultra. */
  setAntialias(level: number): void {
    const smaa = level >= 2;
    this.smaaPass.enabled = smaa;
    this.fxaaPass.enabled = !smaa;
    // The composer only marks the last pass ADDED (FXAA) as rendering to the
    // screen; disabling it left SMAA drawing into a buffer and the canvas black
    // on high / ultra (strong GPUs). Hand the screen to whichever pass is on.
    this.smaaPass.renderToScreen = smaa;
    this.fxaaPass.renderToScreen = !smaa;
    if (smaa) this.smaa.applyPreset(level);
  }

  /** Bloom mip chain depth (quality presets). */
  setBloomLevels(levels: number): void {
    if (this.bloom.mipmapBlurPass.levels !== levels) this.bloom.mipmapBlurPass.levels = levels;
  }

  private compileTarget: WebGLRenderTarget | null = null;

  /**
   * Compile every shader of a scene ahead of its first frame, without
   * blocking (KHR_parallel_shader_compile). Programs depend on where they
   * draw: the scene renders into the composer's half-float target (linear,
   * no tone mapping), so compile with a target bound too, or the programs
   * would be the canvas variants and the first real frame would compile
   * again. `target`: the scene an object is about to join.
   */
  precompile(scene: Object3D, camera: Camera, target: Scene | null = null): Promise<void> {
    const r = this.composer.getRenderer();
    this.compileTarget ??= new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.compileTarget);
    try {
      return r.compileAsync(scene, camera, target).then(() => this.touch(scene));
    } finally {
      r.setRenderTarget(prev);
    }
  }

  private readonly touched = new WeakSet<object>();

  /**
   * three asks a program for its uniforms and attributes when it is first drawn, and each answer waits for
   * the graphics process: ~100 ms in the frame that first shows the galaxy. Asked here, a little a frame.
   */
  private async touch(root: Object3D): Promise<void> {
    const r = this.composer.getRenderer();
    const programs: { getUniforms(): unknown; getAttributes(): unknown }[] = [];
    root.traverse((o) => {
      const mats = (o as { material?: object | object[] }).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        for (const p of (r.properties.get(m) as { programs?: Map<string, (typeof programs)[number]> }).programs?.values() ?? []) {
          if (this.touched.has(p)) continue;
          this.touched.add(p);
          programs.push(p);
        }
      }
    });
    let t = performance.now();
    for (const p of programs) {
      p.getUniforms();
      p.getAttributes();
      if (performance.now() - t < 2) continue;
      await nextFrame();
      t = performance.now();
    }
  }

  /**
   * The same in the background, a few programs at a time: a hundred at once keep every core and the
   * graphics process busy, and the frames of the view on screen wait behind them (over a second).
   * `hurry`: true once someone is on the way to the scene; more at a time then, and it resolves as soon as
   * what is in view can be drawn. The rest (planets and stars seen only from beside them) follows
   * behind it, each left out of the frames until its shader is made.
   */
  async precompileGently(scene: Scene, camera: Camera, hurry: () => boolean): Promise<void> {
    const leaves: Object3D[] = [];
    scene.traverse((o) => {
      if ((o as { material?: unknown }).material) leaves.push(o);
    });
    const shown = (o: Object3D): boolean => {
      for (let x: Object3D | null = o; x; x = x.parent) if (!x.visible) return false;
      return true;
    };
    const first = leaves.filter(shown);
    const seen = new Set(first);
    const later = leaves.filter((o) => !seen.has(o));
    await this.compileList(first, scene, camera, hurry);
    // Someone may click meanwhile: then only what is not compiled yet stays behind.
    const rest = this.compileList(later, scene, camera, hurry, true).then(() => this.precompile(scene, camera));
    let done = false;
    void rest.then(() => (done = true));
    while (!done && !hurry()) await new Promise((ok) => setTimeout(ok, 50));
    if (done) return;
    const used = new Set(first.map((o) => (o as Mesh).material));
    const waiting = new Set<Material>();
    for (const o of later) {
      const m = (o as Mesh).material;
      if (Array.isArray(m) || !m.visible || used.has(m) || this.ready.has(m)) continue;
      m.visible = false;
      waiting.add(m);
    }
    this.gates.push(waiting);
    void rest.catch(() => undefined).then(() => {
      for (const m of waiting) m.visible = true;
      this.gates.splice(this.gates.indexOf(waiting), 1);
      // Their pictures first: drawn without them, each would go over whole, in one frame.
      // Not in the queue: what waits for a quiet moment must not hold up what a flight needs.
      return this.uploadGradually(scene, () => false).then(() => this.rehearse(scene, camera, () => false));
    });
  }

  /** Materials whose programs are made. */
  private readonly ready = new WeakSet<Material>();
  /** Materials left out of the frames until theirs is. */
  private readonly gates: Set<Material>[] = [];

  /** Programs being made now, for whichever scene: they share the processor. */
  private readonly making = new Set<Promise<void>>();

  /** An object made while the app runs, for the scene it will join. */
  precompileObject(o: Object3D, camera: Camera, scene: Scene): Promise<void> {
    const leaves: Object3D[] = [];
    o.traverse((x) => {
      if ((x as { material?: unknown }).material) leaves.push(x);
    });
    return this.compileList(leaves, scene, camera, () => true);
  }

  /** `unseen`: nothing in view waits for these; on a flight they are made one at a time. */
  private async compileList(leaves: Object3D[], scene: Scene, camera: Camera, hurry: () => boolean, unseen = false): Promise<void> {
    const programs = () => this.composer.getRenderer().info.programs?.length ?? 0;
    const open = (o: Object3D) => {
      const m = (o as Mesh).material;
      if (Array.isArray(m)) return;
      this.ready.add(m);
      for (const g of this.gates) if (g.delete(m)) m.visible = true;
    };
    // Each program keeps two or three cores busy. With all of them taken, the page's own thread waits for
    // one: a frame of 7 ms of work took over 200.
    const cores = navigator.hardwareConcurrency || 4;
    const most = () => (unseen && flying() ? 1 : Math.max(1, Math.min(6, Math.round(cores * (hurry() ? 0.375 : 0.25)))));
    const { making } = this;
    const mine: Promise<void>[] = [];
    for (const o of leaves) {
      await calm(hurry);
      while (making.size >= most()) await Promise.race(making);
      const before = programs();
      const done = this.precompile(o, camera, scene).then(() => open(o));
      if (programs() === before) continue; // known already
      const job = done.finally(() => making.delete(job));
      making.add(job);
      mine.push(job);
    }
    await Promise.all(mine);
  }

  private readonly uploaded = new WeakSet<Texture>();
  private readonly uploading: Record<'now' | 'later', Promise<void>> = { now: Promise.resolve(), later: Promise.resolve() };

  /**
   * Upload every texture a scene's materials use (maps and uniforms) ahead of the frames that draw
   * them, without freezing the page (uploads.ts). Calls queue behind each other; textures already sent are skipped.
   * What is wanted now (no `hurry` given) does not queue behind background work, which rests during flights.
   */
  uploadTextures(root: Object3D, hurry?: () => boolean): Promise<void> {
    const queue = hurry ? 'later' : 'now';
    const job = this.uploading[queue].then(() => this.uploadGradually(root, hurry ?? (() => true)));
    this.uploading[queue] = job.catch(() => undefined);
    return job;
  }

  private async uploadGradually(root: Object3D, hurry: () => boolean): Promise<void> {
    const r = this.composer.getRenderer();
    const list: Texture[] = [];
    const seen = new Set<Texture>();
    const visit = (v: unknown) => {
      if (v instanceof Texture && !seen.has(v) && v.image && !this.uploaded.has(v)) {
        seen.add(v);
        list.push(v);
      }
    };
    root.traverse((o) => {
      const mats = (o as { material?: unknown }).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        for (const value of Object.values(m as Record<string, unknown>)) visit(value);
        const uniforms = (m as { uniforms?: Record<string, { value: unknown }> }).uniforms;
        if (uniforms) for (const u of Object.values(uniforms)) visit(u?.value);
      }
    });
    let budget = performance.now();
    for (const t of list) {
      await calm(hurry);
      await sendTexture(r, t);
      this.uploaded.add(t);
      // Small textures share a frame until ~2 ms are spent.
      if (performance.now() - budget > 2) {
        await nextFrame();
        budget = performance.now();
      }
    }
  }

  private readonly rehearsed = new WeakSet<Object3D>();

  /**
   * Draw everything in `root` once, one pixel large, a little a frame: the graphics driver finishes a
   * shader and takes a geometry's buffers only when they are first drawn (over 100 ms for a whole view at
   * once). After precompile and uploadTextures.
   */
  async rehearse(root: Object3D, camera: Camera, hurry: () => boolean = () => true): Promise<void> {
    const r = this.composer.getRenderer();
    const list: Object3D[] = [];
    root.traverse((o) => {
      if ((o as { material?: unknown }).material && !this.rehearsed.has(o)) list.push(o);
    });
    await nextFrame();
    let t = performance.now();
    for (const o of list) {
      const m = (o as Mesh).material;
      // Not to be drawn yet: its turn comes with its shader.
      if (this.rehearsed.has(o) || (!Array.isArray(m) && !m.visible)) continue;
      this.rehearsed.add(o);
      const { visible, frustumCulled } = o;
      const prev = r.getRenderTarget();
      o.visible = true;
      o.frustumCulled = false;
      r.setRenderTarget(this.compileTarget);
      try {
        r.render(o, camera);
      } finally {
        r.setRenderTarget(prev);
        o.visible = visible;
        o.frustumCulled = frustumCulled;
      }
      if (performance.now() - t < 1.5) continue;
      await calm(hurry);
      await nextFrame();
      t = performance.now();
    }
  }

  /** The black hole in view this frame, or null to switch the pass off. */
  setBlackHole(view: BlackHoleView | null): void {
    this.blackHole.set(view);
    this.lensPass.enabled = view !== null;
  }

  setFlareSource(src: FlareSource | null): void {
    this.flareSource = src;
  }

  addOccluder(o: FlareOccluder): void {
    this.occluders.add(o);
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height, false);
  }

  update(ctx: FrameContext): void {
    this.flare.u('uFlareTime').value = ctx.time.elapsed;
    this.flare.u('uVisibility').value = this.computeFlareVisibility();
  }

  render(deltaS: number): void {
    this.composer.render(deltaS);
    this.dissolve.draw(deltaS);
  }

  /**
   * 0..1: is the source in front of the camera, on (or just off) screen,
   * and not hidden behind an occluding sphere?
   */
  private computeFlareVisibility(): number {
    const src = this.flareSource;
    if (!src) return 0;
    const cam = this.camera;
    const pos = src.getRenderPosition(this.tmp);

    // Behind the camera → no flare.
    this.tmpView.copy(pos).applyMatrix4(cam.matrixWorldInverse);
    if (this.tmpView.z >= 0) return 0;

    // Inside the source (should not happen thanks to minDistance).
    const dist = pos.distanceTo(cam.position);
    if (dist <= src.getRadius()) return 0;

    const ndc = this.tmp2.copy(pos).project(cam);
    this.flare.u<Vector2>('uSunPos').value.set(
      ndc.x * 0.5 + 0.5,
      ndc.y * 0.5 + 0.5,
    );
    const over = Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) - 1;
    let vis = 1 - MathUtils.smoothstep(over, 0, LENS_FLARE.edgeFade);

    // Sphere occlusion: compare angular separation with angular radii.
    if (vis > 0 && this.occluders.size > 0) {
      const toSrc = this.tmp2.copy(pos).sub(cam.position).normalize();
      const srcAng = Math.asin(Math.min(1, src.getRadius() / dist));
      for (const o of this.occluders) {
        const op = o.getRenderPosition(this.tmpView);
        const od = op.distanceTo(cam.position);
        if (od >= dist || od <= o.getRadius()) continue;
        const occAng = Math.asin(Math.min(1, o.getRadius() / od));
        const sep = Math.acos(MathUtils.clamp(op.sub(cam.position).normalize().dot(toSrc), -1, 1));
        // Fully hidden when sep + srcAng < occAng, free when sep > occAng + srcAng.
        const cover = 1 - MathUtils.smoothstep(sep, occAng - srcAng, occAng + srcAng);
        vis *= 1 - cover;
        if (vis <= 0) break;
      }
    }
    return vis;
  }
}
