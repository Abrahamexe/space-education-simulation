import type { FlowHit } from './FlowField';
import { BufferGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, MathUtils, PerspectiveCamera, type Quaternion, Scene, Vector2, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { RENDER } from '../config/visual';
import { comovingMpc, LANDMARKS, SCALES, UNIVERSE_VIEW as UV, type Landmark, type Scale } from '../config/universe';
import { PLACES } from '../config/closeups';
import { zoomPanPath } from '../core/CameraRig';
import { applyMapMode } from '../core/mapControls';
import type { Engine } from '../core/Engine';
import { sizeMode } from '../core/sizeMode';
import type { Loader } from '../core/Loader';
import type { FrameContext, Updatable } from '../core/types';
import { EQ_TO_SCENE, radecUnit, UniverseModel } from './UniverseModel';
import { AGE_NOW, CosmicWebSim, type SimDetail } from './CosmicWebSim';
import { VoidShells } from './VoidShells';
import { LocalGroupDeep } from './LocalGroupDeep';
import { CloseUps, type CloseView } from './CloseUps';
import { GalaxyPoints } from './catalog/GalaxyPoints';

/** Formation time-lapse: first moment shown (Gyr, the CMB) and the pace (decades of time per second). */
const SIM_T0 = 3.8e-4;
const SIM_DECADES_PER_S = 0.32;

interface Tween {
  start: number;
  duration: number;
  ease: (t: number) => number;
  step: (e: number, raw: number) => void;
  done: () => void;
  /** Settles the flight's promise when it is dropped or replaced (no hand-over side effects). */
  cancel?: () => void;
}

/** A labelled place on the map, in scene Mpc. */
export interface UniverseTarget {
  def: Landmark;
  position: Vector3;
  distMpc: number;
}

const UP_SCENE = new Vector3(0, 1, 0);

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scene direction of an equatorial RA/Dec. */
export function sceneDir(ra: number, dec: number, out = new Vector3()): Vector3 {
  return radecUnit(ra, dec, out).applyMatrix4(EQ_TO_SCENE).normalize();
}

/**
 * The universe map: a third scene, in megaparsecs, with the Milky Way at
 * the origin and the same orientation as the galaxy scene, so the hand-over
 * keeps the line of sight. Orbits about the supergalactic pole (the plane
 * the nearby structures lie in). Entered from the galaxy view's "Evrene çık"
 * button only; the return flies back to the Milky Way and hands over.
 */
export class UniverseView implements Updatable {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly model: UniverseModel;
  readonly targets: UniverseTarget[];
  /** Supergalactic north pole, scene frame. */
  readonly up = sceneDir(283.75, 15.71);
  private activeFlag = false;
  private tween: Tween | null = null;
  /** The camera is on a flight. */
  get moving(): boolean {
    return this.tween !== null;
  }


  /** Stops the current flight; its promise settles so nothing waits on it for ever. */
  private dropTween(): void {
    const t = this.tween;
    this.tween = null;
    t?.cancel?.();
  }
  private readonly fns = new Set<(on: boolean) => void>();
  private readonly settingFns = new Set<() => void>();
  private exitHandler: ((dir: Vector3) => void) | null = null;
  private readonly tmp = new Vector3();
  private zoomLog = 0;
  private readonly zoomCursor = { x: 0, y: 0 };
  private clock = 0;
  private returning = false;

  /** Look: cinematic glow or a plain scientific map. */
  private scienceFlag = false;
  private darkMatterFlag = true;
  private readonly size = new Vector2();
  private flowFlag = true;
  private basinFlag = true;
  private voidsFlag = true;
  private readonly voids: VoidShells;
  private galaxiesFlag = true;
  /** The formation time-lapse (built on first use). */
  private sim: CosmicWebSim | null = null;
  /** The run before, shown until the new one has worked out its field. */
  private simBefore: CosmicWebSim | null = null;
  private simOn = false;
  private simT = SIM_T0;
  private simPlaying = true;
  readonly simLayers = { darkMatter: true, gas: true, galaxies: true, slab: true };
  private gasFlag = false;

  /** Supergalactic grid: rings every 50 Mpc in the supergalactic plane and the SGX / SGY axes. */
  readonly sgGrid = new Group();

  private buildSgGrid(): void {
    const x = sceneDir(42.31, 59.53); // SGL = 0, SGB = 0
    const z = this.up.clone();
    const y = new Vector3().crossVectors(z, x).normalize();
    const pts: number[] = [];
    for (const r of [50, 100, 150, 200]) {
      for (let i = 0; i < 128; i++) {
        const a0 = (i / 128) * Math.PI * 2;
        const a1 = ((i + 1) / 128) * Math.PI * 2;
        for (const a of [a0, a1]) {
          const p = x.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r);
          pts.push(p.x, p.y, p.z);
        }
      }
    }
    for (const ax of [x, y]) {
      const p0 = ax.clone().multiplyScalar(-220);
      const p1 = ax.clone().multiplyScalar(220);
      pts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pts, 3));
    const lines = new LineSegments(g, new LineBasicMaterial({ color: 0x6f8fb8, transparent: true, opacity: 0.35, depthWrite: false }));
    lines.frustumCulled = false;
    this.sgGrid.add(lines);
    this.sgGrid.visible = false;
    this.sgAxes = { x, y };
  }

  /** Supergalactic X and Y directions (scene frame), for axis labels. */
  sgAxes = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0) };

  /** The Local Group's members in 3-D up close (drawn after the map, in parsecs). */
  private readonly lgDeep: LocalGroupDeep;
  /** The places as bodies (galaxies, clusters, quasars, the first galaxies). */
  readonly closeUps: CloseUps;
  /** The named galaxies of Laniakea, as dots. */
  readonly catalog = new GalaxyPoints();
  /** A place is picked: the glowing sky behind it steps back so that it can be seen. */
  subject = false;
  private calm = 0;
  private lensing = false;

  constructor(
    private readonly engine: Engine,
    loader: Loader,
  ) {
    this.model = new UniverseModel(loader);
    this.camera = new PerspectiveCamera(RENDER.fovDeg, 1, 1e-4, 1e6);
    this.camera.up.copy(this.up);
    this.scene.add(this.camera, this.model.group, this.model.sceneGroup, this.sgGrid, this.catalog.group);
    this.lgDeep = new LocalGroupDeep(loader);
    this.buildSgGrid();
    const c = new OrbitControls(this.camera, engine.canvas);
    c.enableDamping = true;
    c.dampingFactor = 0.07;
    c.rotateSpeed = 0.5;
    c.enableZoom = false;
    c.screenSpacePanning = true;
    c.minDistance = UV.minMpc;
    c.maxDistance = UV.maxMpc;
    c.enabled = false;
    c.addEventListener('start', () => this.dropTween());
    this.controls = c;
    engine.canvas.addEventListener('wheel', this.onWheel, { passive: false });

    this.targets = [...LANDMARKS, ...PLACES].map((def) => {
      const d = def.distMpc ?? comovingMpc(def.z ?? 0);
      return { def, distMpc: d, position: sceneDir(def.ra, def.dec).multiplyScalar(d) };
    });
    this.closeUps = new CloseUps(this.targets, loader);
    // The camera stays where it is, so that the change of size shows.
    this.closeUps.onResize = (views) => {
      const v = views.find((x) => x === this.closeView);
      if (v) this.controls.minDistance = v.minDistance;
    };
    this.scene.onAfterRender = (renderer) => {
      this.lgDeep.render(renderer);
      this.closeUps.render(renderer);
    };
    this.voids = new VoidShells(this.targets);
    this.scene.add(this.voids.group);
    engine.addLate(this, 20);
  }

  get active(): boolean {
    return this.activeFlag;
  }

  onActiveChange(fn: (on: boolean) => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }

  /** Look or layer switched (the HUD re-syncs its buttons). */
  onSettingsChange(fn: () => void): () => void {
    this.settingFns.add(fn);
    return () => this.settingFns.delete(fn);
  }

  setExitHandler(fn: (dir: Vector3) => void): void {
    this.exitHandler = fn;
  }

  get science(): boolean {
    return this.scienceFlag;
  }
  set science(v: boolean) {
    this.scienceFlag = v;
    this.settingFns.forEach((f) => f());
  }
  get darkMatter(): boolean {
    return this.darkMatterFlag;
  }
  set darkMatter(v: boolean) {
    this.darkMatterFlag = v;
    this.settingFns.forEach((f) => f());
  }
  get flow(): boolean {
    return this.flowFlag;
  }
  set flow(v: boolean) {
    this.flowFlag = v;
    this.settingFns.forEach((f) => f());
  }

  get simActive(): boolean {
    return this.simOn;
  }
  get simTime(): number {
    return this.simT;
  }
  set simTime(t: number) {
    this.simT = Math.min(Math.max(t, SIM_T0), AGE_NOW);
    this.settingFns.forEach((f) => f());
  }
  get simRunning(): boolean {
    return this.simPlaying;
  }
  set simRunning(v: boolean) {
    // Play from the start again once the end is reached.
    if (v && this.simT >= AGE_NOW - 1e-3) this.simT = SIM_T0;
    this.simPlaying = v;
    this.settingFns.forEach((f) => f());
  }
  setSimLayer(k: keyof UniverseView['simLayers'], v: boolean): void {
    this.simLayers[k] = v;
    this.settingFns.forEach((f) => f());
  }

  /** Open the formation time-lapse: the map gives way to a 300 Mpc box of matter. */
  enterSim(): void {
    if (this.simOn) return;
    this.sim ??= new CosmicWebSim(7, { detail: this.simDetail });
    if (!this.sim.group.parent) this.scene.add(this.sim.group);
    this.simOn = true;
    this.simT = SIM_T0;
    this.simPlaying = true;
    this.sim.group.visible = true;
    this.model.group.visible = false;
    this.model.sceneGroup.visible = false;
    this.voids.group.visible = false;
    // Looking down on the slab (the box's z axis), slightly tilted.
    void this.flyTo(new Vector3(), 265, new Vector3(0.12, 0.2, 1).normalize(), 0);
    this.settingFns.forEach((f) => f());
  }

  /** Rebuild the time-lapse with other parameters (lab experiment) and show today. */
  rebuildSim(opts: { amp: number; om: number }): void {
    if (this.sim?.ready) {
      this.dropSimBefore();
      this.simBefore = this.sim;
    } else if (this.sim) {
      this.scene.remove(this.sim.group);
      this.sim.dispose();
    }
    this.sim = new CosmicWebSim(7, { ...opts, detail: this.simDetail });
    this.scene.add(this.sim.group);
    if (!this.simOn) this.enterSim();
    this.sim.group.visible = true;
    this.simT = AGE_NOW;
    this.simPlaying = false;
    this.settingFns.forEach((f) => f());
  }

  private dropSimBefore(): void {
    if (!this.simBefore) return;
    this.scene.remove(this.simBefore.group);
    this.simBefore.dispose();
    this.simBefore = null;
  }

  /** Points of the time-lapse, by quality level (used by the next run). */
  simDetail: SimDetail = 600_000;

  /** The time-lapse is still working out its matter field. */
  get simLoading(): boolean {
    return this.simOn && !this.sim?.ready;
  }

  exitSim(): void {
    if (!this.simOn) return;
    this.simOn = false;
    this.dropSimBefore();
    if (this.sim) this.sim.group.visible = false;
    this.model.group.visible = true;
    this.model.sceneGroup.visible = true;
    this.voids.group.visible = true;
    void this.goScale(SCALES[1]);
    this.settingFns.forEach((f) => f());
  }

  get galaxies(): boolean {
    return this.galaxiesFlag;
  }
  set galaxies(v: boolean) {
    this.galaxiesFlag = v;
    this.settingFns.forEach((f) => f());
  }
  get gas(): boolean {
    return this.gasFlag;
  }
  set gas(v: boolean) {
    this.gasFlag = v;
    this.settingFns.forEach((f) => f());
  }

  get voidsOn(): boolean {
    return this.voidsFlag;
  }
  set voidsOn(v: boolean) {
    this.voidsFlag = v;
    this.settingFns.forEach((f) => f());
  }

  get basin(): boolean {
    return this.basinFlag;
  }
  set basin(v: boolean) {
    this.basinFlag = v;
    this.settingFns.forEach((f) => f());
  }

  /** Camera distance from the Milky Way (Mpc). */
  get distance(): number {
    return this.camera.position.length();
  }

  /**
   * Whether a map layer clearly shows from the current camera distance: the fade ranges of
   * `update`, trimmed to where the layer is more than a trace. The menu lists only these.
   */
  layerSeen(k: 'galaxies' | 'darkMatter' | 'gas' | 'flow' | 'basin' | 'voidsOn'): boolean {
    const d = this.distance;
    const range: [number, number] =
      k === 'galaxies' ? [UV.twoMrsFade[1], 15_000]
      : k === 'darkMatter' ? [10, 4000]
      : k === 'gas' ? [8, 20_000]
      : k === 'flow' ? [UV.flowFade[0] * 1.5, 2500]
      : k === 'basin' ? [30, 5000]
      : this.voids.span();
    return d > range[0] && d < range[1];
  }

  /** Radius (CSS px) of the light drawn for a Local Group galaxy, at most 70; 0 for other places. */
  lightRadiusPx(t: UniverseTarget, h: number): number {
    const m = this.model;
    const p = t.def.kind === 'home' ? m.home : t.def.id.startsWith('lg-') ? m.photos.find((x) => x.name === this.lgName(t)) : undefined;
    if (!p || this.distance > 20 || p.show < 0.5) return 0;
    const px = h / (2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2));
    return Math.min(70, (0.5 * p.lightMpc * p.enlarge * px) / Math.max(this.camera.position.distanceTo(p.centre), 1e-6));
  }

  /** A satellite hidden for now inside the enlarged picture of its galaxy. */
  swallowed(t: UniverseTarget): boolean {
    if (!t.def.id.startsWith('lg-') || this.distance > 20) return false;
    const p = this.model.photos.find((x) => x.name === this.lgName(t));
    return !!p && p.show < 0.5;
  }

  private lgName(t: UniverseTarget): string {
    return t.def.id.slice(3);
  }

  /** A Local Group member drawn from its photograph. */
  hasPhoto(name: string): boolean {
    return this.model.photos.some((p) => p.name === name);
  }

  /** How many times larger than life the Milky Way and Andromeda are drawn (1: true size). */
  get localGroupEnlarged(): number {
    if (!this.activeFlag || this.simOn || this.distance >= 12) return 1;
    // The galaxy the view turns about: up close that one, not the far ones behind it.
    let near = this.model.home;
    for (const p of this.model.photos) if (p.centre.distanceToSquared(this.controls.target) < near.centre.distanceToSquared(this.controls.target)) near = p;
    return near.enlarge;
  }

  /** Camera distance to the pivot (Mpc). */
  get zoom(): number {
    return this.camera.position.distanceTo(this.controls.target);
  }

  /** Someone is on the way here: the preparation no longer waits for a quiet moment. */
  private wanted = false;
  private ready: Promise<void> | null = null;

  /** Data, shaders and textures, in the background. */
  warmUp(): Promise<void> {
    const fx = this.engine.postfx;
    const hurry = () => this.wanted;
    return (this.ready ??= this.model
      .load()
      .then(() => fx.precompileGently(this.scene, this.camera, hurry))
      .then(() => fx.uploadTextures(this.scene, hurry))
      .then(() => fx.rehearse(this.scene, this.camera, hurry))
      .then(() => {
        // The far places' own go on behind it.
        void fx
          .precompileGently(this.closeUps.scene, this.camera, () => false)
          .then(() => fx.rehearse(this.closeUps.scene, this.camera, () => false))
          .catch(() => undefined);
      })
      .catch((e: unknown) => {
        this.ready = null;
        throw e;
      }));
  }

  /** The same, ahead of the hand-over. */
  prepare(): Promise<void> {
    this.wanted = true;
    return this.warmUp();
  }

  /** Take over from the galaxy view: `dir` is Milky Way → camera (scene frame). */
  enter(dir: Vector3): void {
    if (this.activeFlag) return;
    this.activeFlag = true;
    this.returning = false;
    this.camera.position.copy(dir).normalize().multiplyScalar(UV.entryMpc);
    this.camera.up.copy(this.up);
    this.controls.target.set(0, 0, 0);
    this.camera.lookAt(0, 0, 0);
    this.controls.enabled = false;
    this.engine.setView(this.scene, this.camera);
    this.fns.forEach((f) => f(true));
    void this.goScale(SCALES[1], 7);
  }

  private leave(): void {
    if (!this.activeFlag) return;
    this.exitSim();
    this.activeFlag = false;
    this.dropTween();
    this.controls.enabled = false;
    this.setLens(null);
    this.calm = 0;
    const dir = this.camera.position.clone().normalize();
    this.fns.forEach((f) => f(false));
    this.exitHandler?.(dir);
  }

  /** On the way home to the galaxy view. */
  get goingHome(): boolean {
    return this.activeFlag && this.returning;
  }

  /** Back to the galaxy: fly to the Milky Way, then hand over. */
  returnHome(): Promise<void> {
    if (this.returning || !this.activeFlag) return Promise.resolve();
    this.returning = true;
    const dir = this.camera.position.lengthSq() > 1e-12 ? this.camera.position.clone().normalize() : this.up.clone();
    return this.flyTo(new Vector3(), UV.entryMpc, dir, 2.5).then(() => this.leave());
  }

  /** The scale last flown to (drives the scale path). */
  scaleId: Scale['id'] = SCALES[1].id;

  goScale(s: Scale, minS = 0): Promise<void> {
    this.scaleId = s.id;
    this.closeView = null;
    this.controls.minDistance = UV.minMpc;
    const pivot = sceneDir(s.ra, s.dec).multiplyScalar(s.distMpc);
    // From above the supergalactic plane, a little tilted.
    const dir = s.view
      ? sceneDir(s.view[0], s.view[1])
      : this.up.clone().multiplyScalar(0.75).add(sceneDir(s.ra + 180, 0).multiplyScalar(0.66)).normalize();
    return this.flyTo(pivot, s.frameMpc, dir, minS);
  }

  goTarget(t: UniverseTarget): Promise<void> {
    if (t.def.kind === 'edge') return this.goScale(SCALES[3]);
    this.closeView = null;
    // Small targets (Local Group dwarfs are a few kpc) need the camera closer than the map's
    // usual limit: else the controls push it back out the moment the flight ends.
    this.controls.minDistance = Math.min(UV.minMpc, t.def.frameMpc * 0.1);
    const fromHome = t.position.lengthSq() > 1e-9 ? t.position.clone().normalize().negate() : this.up.clone();
    // A Local Group member: face on, from the Milky Way's side (as photographed from Earth), so
    // the picture is neither foreshortened nor turned away as the flight ends.
    if (t.def.id.startsWith('lg-')) {
      this.lgDeep.preload(t.def.id.slice(3), t.def.frameMpc);
      return this.flyTo(t.position, t.def.frameMpc, fromHome, 0);
    }
    // Arrive from the Milky Way's side so the way home stays in view.
    const dir = fromHome.multiplyScalar(0.6).add(this.up.clone().multiplyScalar(0.8)).normalize();
    return this.flyTo(t.position, t.def.frameMpc, dir, 0);
  }

  /** Fly right up to a place that is drawn as a body. */
  private closeView: CloseView | null = null;

  goClose(t: UniverseTarget, v: CloseView): Promise<void> {
    this.closeUps.preload(t.def.id, v);
    this.closeView = v;
    this.controls.minDistance = v.minDistance;
    const dir = v.target.viewDir ?? v.position.clone().normalize().negate();
    return this.flyTo(v.position, v.distance, dir, 0, v.target.up);
  }

  /** OrbitControls fixes its axis at construction; re-derive it for this up. */
  private setOrbitUp(up: Vector3): void {
    this.camera.up.copy(up).normalize();
    const c = this.controls as unknown as { _quat: Quaternion; _quatInverse: Quaternion };
    c._quat.setFromUnitVectors(this.camera.up, UP_SCENE);
    c._quatInverse.copy(c._quat).invert();
  }

  private setLens(v: ReturnType<CloseUps['blackHole']>): void {
    if (!v && !this.lensing) return;
    this.lensing = !!v;
    this.engine.postfx.setBlackHole(v);
  }

  // ---- Camera motion ----------------------------------------------------------------------

  private readonly onWheel = (e: WheelEvent) => {
    if (!this.activeFlag) return;
    e.preventDefault();
    if (this.tween) return;
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    this.zoomLog = MathUtils.clamp(this.zoomLog + (MathUtils.clamp(px, -250, 250) / 100) * 0.55, -6, 6);
    this.zoomCursor.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.zoomCursor.y = -(e.clientY / window.innerHeight) * 2 + 1;
  };

  /** Free camera (M): the Solar System's mouse controls; a right drag slides over the supergalactic plane. */
  private mapMode = false;
  setMapMode(on: boolean): void {
    this.mapMode = on;
    applyMapMode(this.controls, on, { dampingFactor: 0.07, rotateSpeed: 0.5, panSpeed: 1 });
  }

  private applyZoom(dt: number): void {
    if (Math.abs(this.zoomLog) < 1e-4) {
      this.zoomLog = 0;
      return;
    }
    const step = this.zoomLog * (1 - Math.exp(-dt * 7));
    this.zoomLog -= step;
    const target = this.controls.target;
    const off = this.tmp.subVectors(this.camera.position, target);
    const d = off.length();
    const d1 = MathUtils.clamp(d * Math.exp(step), this.controls.minDistance, this.controls.maxDistance);
    // Free camera: the wheel dollies straight towards the pivot (Solar System map mode).
    if (step < 0 && !this.mapMode) {
      const ray = new Vector3(this.zoomCursor.x, this.zoomCursor.y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
      const fwd = off.clone().negate().normalize();
      const t = d / Math.max(ray.dot(fwd), 0.2);
      const p = this.camera.position.clone().addScaledVector(ray, t);
      target.lerp(p, 1 - d1 / d);
    }
    off.setLength(d1);
    this.camera.position.copy(target).add(off);
  }

  /** Zoom-and-pan flight (van Wijk–Nuij), constant perceived speed. */
  private flyTo(target: Vector3, distance: number, direction: Vector3, minS: number, upEnd = this.up): Promise<void> {
    const t0 = this.controls.target.clone();
    const off = this.camera.position.clone().sub(t0);
    const d0 = Math.max(off.length(), 1e-12);
    const dir0 = off.divideScalar(d0);
    const dir1 = direction.clone().normalize();
    const up0 = this.camera.up.clone();
    const wpd = 2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2);
    const path = zoomPanPath(d0 * wpd, distance * wpd, target.distanceTo(t0), 1.4);
    const reduce = reducedMotion();
    const duration = reduce ? 0.8 : MathUtils.clamp(1.6 + 0.4 * path.S, Math.max(minS, 2.5), 11);
    const uw: [number, number] = [0, 0];
    const dir = new Vector3();
    const tgt = new Vector3();
    this.controls.enabled = false;
    return new Promise((resolve) => {
      this.dropTween();
      this.tween = {
        start: performance.now(),
        duration: duration * 1000,
        ease: gsap.parseEase(reduce ? 'sine.inOut' : 'power2.inOut'),
        step: (e, raw) => {
          path.at(path.S * e, uw);
          const along = raw >= 1 ? 1 : path.u1 > 0 ? MathUtils.clamp(uw[0] / path.u1, 0, 1) : e;
          tgt.copy(t0).lerp(target, along);
          dir.copy(dir0).lerp(dir1, e);
          if (dir.lengthSq() < 1e-8) dir.copy(dir1);
          dir.normalize();
          const dist = raw >= 1 ? distance : uw[1] / wpd;
          this.camera.up.copy(up0).lerp(upEnd, MathUtils.smoothstep(e, 0.1, 0.8)).normalize();
          this.controls.target.copy(tgt);
          this.camera.position.copy(tgt).addScaledVector(dir, dist);
          this.camera.lookAt(tgt);
        },
        done: resolve,
        cancel: resolve,
      };
    });
  }

  // ---- Frame ----------------------------------------------------------------------------

  update(ctx: FrameContext): void {
    if (!this.activeFlag) return;
    const solar = this.engine.camera;
    if (this.camera.aspect !== solar.aspect) {
      this.camera.aspect = solar.aspect;
      this.camera.updateProjectionMatrix();
    }
    this.clock += ctx.time.delta;

    const tw = this.tween;
    if (tw) {
      const raw = Math.min(1, (performance.now() - tw.start) / tw.duration);
      tw.step(tw.ease(raw), raw);
      if (raw >= 1) {
        this.tween = null;
        this.setOrbitUp(this.camera.up);
        this.controls.enabled = true;
        tw.done();
        if (!this.activeFlag) return;
      }
    } else {
      this.controls.enabled = true;
      this.applyZoom(ctx.time.delta);
      this.controls.update();
    }

    const zoom = Math.max(this.zoom, 1e-12);
    // Close to a black hole the frame is a fraction of a parsec wide.
    const near = MathUtils.clamp(zoom * 0.002, 1e-14, 20);
    if (Math.abs(near - this.camera.near) > this.camera.near * 0.05) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();

    const scale = ctx.viewportHeight / (2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2));
    this.lgDeep.update(this.camera, ctx.time.delta, ctx.viewportHeight, this.simOn, this.closeUps.inCloud);
    this.closeUps.update(this.camera, this.lgDeep.camera, ctx.time.delta, scale, this.simOn);
    this.catalog.update(this.simOn ? 0 : 1 - this.closeUps.amount, scale, this.distance);
    this.setLens(this.simOn ? null : this.closeUps.blackHole(window.innerHeight));
    if (this.simOn && this.sim) {
      if (this.simPlaying && this.sim.ready) {
        // Logarithmic in time: the early, fast-changing epochs get their share of the show.
        const lt = Math.log10(this.simT) + ctx.time.delta * SIM_DECADES_PER_S;
        this.simT = Math.min(10 ** lt, AGE_NOW);
        if (this.simT >= AGE_NOW) {
          this.simPlaying = false;
          this.settingFns.forEach((f) => f());
        }
      }
      if (this.sim.ready) this.dropSimBefore();
      const s = this.simBefore ?? this.sim;
      s.setTime(this.simT);
      s.setScale(scale);
      // Gas joins after recombination, falling into the wells dark matter has already dug.
      const gasIn = MathUtils.smoothstep(Math.log10(this.simT), Math.log10(0.04), Math.log10(0.6));
      const on = this.simLayers;
      s.setLight(on.darkMatter ? 0.017 : 0, on.gas ? 0.075 * gasIn : 0, on.galaxies ? 0.5 : 0);
      s.setSlab(on.slab ? 22 : 0);
      return;
    }
    const m = this.model;
    // Up close to one body the map is only its backdrop: the far galaxies stay, the rest steps back.
    const close = this.closeUps.amount;
    const rest = 1 - close;
    this.calm += ((this.subject ? 1 : 0) - this.calm) * Math.min(1, ctx.time.delta * 1.6);
    const d = this.distance;
    const sci = this.scienceFlag;
    const fadeIn = (a: readonly [number, number]) => MathUtils.smoothstep(d, a[0], a[1]);
    const out = (a: number, b: number) => 1 - MathUtils.smoothstep(d, a, b);
    const set = (p: (typeof m.pointLayers)[number] | null, b: number, minPx: number) => {
      if (!p) return;
      const u = p.material.uniforms;
      u.uScale.value = scale;
      u.uBrightness.value = b;
      u.uCrisp.value = sci ? 1 : 0;
      u.uMinPx.value = sci ? Math.max(minPx, 1.6) : minPx;
      p.visible = b > 0.002;
    };
    // The Local Group: galaxies enlarged to a readable size from afar (enlarge.ts), true up close.
    const lgK = 1 - fadeIn(UV.localGroupFade);
    m.placeLocalGroup(this.camera.position, scale, sizeMode.real ? 0 : out(7, 18));
    // Beyond, the Milky Way is a plain glow that marks home.
    set(m.milkyWay, 1.6 * MathUtils.smoothstep(d, 8, 20), 5);
    for (const p of m.photos) {
      // Up close the full-resolution version takes over (LocalGroupDeep).
      m.drawMember(p, this.camera, (sci ? 0.9 : 1.25) * lgK * p.show * (1 - this.lgDeep.amount(p.name)) * rest, scale);
    }
    // Evidence pictures: from a few dozen of their own widths in (the data frame equals scene up to rotation).
    for (const p of m.evidencePhotos) {
      const dist = this.tmp.copy(p.centre).applyMatrix4(EQ_TO_SCENE).distanceTo(this.camera.position);
      const k = 1 - MathUtils.smoothstep(dist, p.widthMpc * 25, p.widthMpc * 90);
      const u = p.mesh.material.uniforms;
      u.uOpacity.value = 1.3 * k;
      p.mesh.visible = k > 0.002 && u.uMap.value !== null;
    }
    m.drawMember(m.home, this.camera, 1.1 * out(8, 22), scale);
    m.yieldPoints((n) => this.lgDeep.amount(n));
    set(m.localGroup, (sci ? 1 : 1.6) * (1 - fadeIn(UV.localGroupFade) * 0.85), 3.2);
    const gal = this.galaxiesFlag ? 1 : 0;
    // The catalogue galaxies (≥ 3 Mpc) are the sky behind the Local Group: bright up close to a
    // member (else it hangs in a black void), faint when the group itself is the subject.
    const nearMember = 1 - MathUtils.smoothstep(this.zoom, 0.25, 1.4);
    set(m.twoMrs, gal * (sci ? 0.6 : 1.4) * Math.max(fadeIn(UV.twoMrsFade), 0.2 + 0.7 * nearMember * rest) * out(1500, 5000) * (1 - 0.75 * close), 1.2);
    // Up close to a Local Group member the view is a few degrees wide: the SDSS galaxies behind
    // fill it as a faint deep field (they show from the map's far end otherwise).
    const deepField = 0.5 * (1 - MathUtils.smoothstep(this.zoom, 0.3, 2));
    set(m.sdss, gal * (sci ? 1.4 : 2.4) * Math.max(fadeIn(UV.sdssFade), deepField) * out(6000, 20000) * (1 - 0.75 * close), 1);
    // Behind them all, the far universe as Hubble sees it; gone before the map of the near one fills the view.
    // The same behind a body seen up close, and behind a far place once the glow of the CMB has stepped back.
    m.showDeepField(gal * (sci ? 0.25 : 0.55) * Math.max(out(4, 14), 0.7 * close, 0.6 * this.calm * fadeIn(UV.cmbFade)));
    // Hot gas: soft glows, never crisp (it is diffuse even in the science look).
    if (m.gas) {
      set(m.gas, (this.gasFlag ? 1 : 0) * 1.1 * fadeIn([4, 12]) * out(8000, 25000) * rest, 3.5);
      m.gas.material.uniforms.uCrisp.value = 0;
    }

    if (m.density) {
      const k = this.darkMatterFlag ? fadeIn([6, 25]) * out(1500, 5000) * rest : 0;
      const u = m.density.material.uniforms;
      u.uIntensity.value = (sci ? 1.6 : 1.3) * k;
      u.uScience.value = sci ? 1 : 0;
      // The web is drawn as a thick slice round what the camera looks at: depth, not a tangle.
      u.uFocus.value = this.camera.position.distanceTo(this.controls.target);
      m.toData(this.camera.position, u.uCamObj.value);
      m.density.visible = k > 0.002;
    }
    if (m.flow) {
      const k = this.flowFlag ? fadeIn(UV.flowFade) * out(900, 3000) * rest : 0;
      // Light runs down the lines in steps that suit the zoom.
      m.flow.update((sci ? 0.75 : 1) * k, sci, this.clock, MathUtils.clamp(zoom * (sci ? 0.04 : 0.1), 6, 40), this.engine.renderer.getDrawingBufferSize(this.size), this.engine.renderer.getPixelRatio());
    }
    if (m.basin) {
      const k = this.basinFlag ? fadeIn([20, 60]) * out(2000, 6000) * rest : 0;
      const u = m.basin.material.uniforms;
      u.uIntensity.value = (sci ? 3 : 1.5) * k;
      m.toData(this.camera.position, u.uCamObj.value);
      m.basin.visible = k > 0.002;
    }
    this.voids.update(this.voidsFlag && close < 0.5, d, this.camera.position);
    const cmb = 0.55 * fadeIn(UV.cmbFade) * (1 - 0.88 * this.calm) * rest;
    m.cmb.material.uniforms.uOpacity.value = cmb;
    m.cmb.visible = cmb > 0.002;
  }

  private readonly flowTmp = new Vector3();

  /** The flow line under a screen point (CSS px), or null. */
  pickFlow(x: number, y: number): FlowHit | null {
    const f = this.model.flow;
    if (!f?.group.visible || this.simOn) return null;
    const w = window.innerWidth;
    const h = window.innerHeight;
    return f.pick(x, y, (p) => this.project(this.flowTmp.copy(p).applyMatrix4(EQ_TO_SCENE), w, h));
  }

  /** Screen position (CSS px) of a scene point, or null when behind the camera. */
  project(p: Vector3, w: number, h: number): { x: number; y: number } | null {
    this.tmp.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    if (this.tmp.z >= 0) return null;
    this.tmp.copy(p).project(this.camera);
    return { x: (this.tmp.x * 0.5 + 0.5) * w, y: (-this.tmp.y * 0.5 + 0.5) * h };
  }

  /** The scale whose framing is closest to the current camera distance. */
  currentScale(): Scale {
    const d = Math.max(this.distance, this.zoom);
    let best = SCALES[0];
    let bd = Infinity;
    for (const s of SCALES) {
      const e = Math.abs(Math.log(d / s.frameMpc));
      if (e < bd) {
        bd = e;
        best = s;
      }
    }
    return best;
  }
}
