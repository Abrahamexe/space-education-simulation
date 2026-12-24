import { BufferGeometry, Line, LineBasicMaterial, MathUtils, Matrix4, Mesh, Object3D, PerspectiveCamera, Points, Quaternion, Scene, Vector3, type ShaderMaterial, type Texture } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { ARM_LABELS, DISC_IMAGE, GALAXY_VIEW as GV, NEIGHBOURHOOD, SATELLITES, type GalaxyMarker } from '../config/galaxy';
import type { Loader } from '../core/Loader';
import type { Category, Facts } from '../config/deepsky';
import { RENDER } from '../config/visual';
import { zoomPanPath } from '../core/CameraRig';
import { applyMapMode } from '../core/mapControls';
import type { Engine } from '../core/Engine';
import type { FrameContext, Updatable } from '../core/types';
import type { Starfield } from '../bodies/Starfield';
import { NearStars } from './NearStars';
import { NearBodies } from './NearBodies';
import { MYR_PER_S, PATTERN_OMEGA } from './discWave';
import { DISC_WAVE, GAL, GalaxyModel, imageToScene, markerPosition } from './GalaxyModel';
import { DeepSky } from './DeepSky';
import { CatalogLayer } from './catalog/CatalogLayer';
import { groupMember } from './objects/groupMember';
import type { SlicedNebula } from './objects/SlicedNebula';
import { GalaxyStructures } from './Structures';
import { ArmsOverlay } from './ArmsOverlay';
import { sunAt, SUN_TURN_MYR } from './sunOrbit';
import { science } from '../core/Science';
import { tx } from '../i18n/core.ts';

/** Longest the view dissolve waits for the galaxy's pictures before entering anyway (ms). */
const PREPARE_MAX_MS = 6000;
/** Page time (ms) after which background texture uploads start: the opening shot is over. */
const UPLOAD_AFTER_MS = 13000;
/** Entry pull-out after the hand-over: part of the path already behind (the solar trip out), and its length (s). */
const ENTRY_SKIP = 0.04;
const ENTRY_GLIDE_S = 6;
/** Way home: approach to the Sun down to the hand-over distance; length per e-fold of distance, clamped (s). */
const RETURN_S_PER_EFOLD = 0.22;
const RETURN_S = [1.6, 4] as const;

/** Something a galaxy label points at. */
export interface GalaxyTarget {
  id: string;
  name: string;
  fact: string;
  kind: 'sun' | 'centre' | 'arm' | 'star' | 'satellite' | 'nebula' | 'galaxy' | 'blackhole' | 'pulsar' | 'system' | 'cluster' | 'planet' | 'structure';
  /** Rich card content for destinations. */
  facts?: Facts;
  category?: Category;
  /** Distance from the Sun for the card (pc). */
  distPc?: number;
  position: Vector3;
  range: readonly [number, number];
  framePc: number;
  priority: number;
  /** What the camera looks at on arrival, where that is not the label's place. */
  aim?: Vector3;
  /** Arrive from this side (world, unit). */
  viewDir?: Vector3;
  /** Closest useful zoom (pc). */
  minPc?: number;
  /** Camera up on arrival (world); the Galactic pole when omitted. */
  up?: Vector3;
  /** Label only within this camera distance (pc). */
  maxDistPc?: number;
  /** Solid enough to hide the labels of things behind it: its radius on the sky (pc). */
  occludePc?: number;
}

interface Tween {
  start: number;
  duration: number;
  ease: (t: number) => number;
  step: (e: number, raw: number) => void;
  done: () => void;
  /** Settles the flight's promise when it is dropped or replaced (no hand-over side effects). */
  cancel?: () => void;
}

/** Zoom (pc) from which the view stops following the Sun round and the whole disc is seen to turn. */
const TURN_ZOOM = [6000, 18_000] as const;
/** The disc's clock runs no faster than this (× 1 Myr/s): at 100× one turn would take two seconds. */
const DISC_MAX_SPEED = 25;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const UP_SCENE = new Vector3(0, 1, 0);
/** Below this camera distance from the Sun (pc), zooming in dives back into the Solar System. */
const DIVE_START_PC = 0.8;

/**
 * Galaxy scale: a second scene in parsecs, centred on the
 * Sun and oriented like the solar scene, so it continues the same view
 * when the camera leaves the Solar System. Only the important parts are
 * modelled: the measured spiral arms (extended to a whole disc), the bar
 * and bulge, an old disc, a sparse halo, the satellite galaxies, nearby
 * landmark stars and the Galactic centre.
 *
 * The engine renders either the solar scene or this one. Entering pulls
 * the camera out along a zoom/pan path from the Sun to an overview of the
 * disc; zooming back towards the Sun (or the return button) dives in and
 * hands back to the solar view.
 */
export class GalaxyView implements Updatable {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly targets: GalaxyTarget[] = [];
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
    this.skyAim = null;
    t?.cancel?.();
  }
  private readonly sky: Mesh;
  private readonly skyStars: Points;
  readonly model = new GalaxyModel();
  /** Hipparcos and Gaia stars round the Sun, in 3-D (N). */
  readonly nearStars = new NearStars(this.model);
  /** Near stars the camera comes close to, built as bodies. */
  nearBodies!: NearBodies;
  /** Measured spiral arms, drawn while science.spiralArms is on. */
  readonly arms = new ArmsOverlay();
  /** Most disc slices drawn (quality preset). */
  readonly deep: DeepSky;
  /** Large structures: the Local Bubble, Radcliffe Wave, Fermi bubbles, streams (layer V). */
  readonly structures = new GalaxyStructures();
  /** The full catalogues as points on the map. */
  readonly catalog = new CatalogLayer();
  private saved = { sky: 1, stars: 1 };
  private lastWheelIn = 0;
  private readonly enterFns = new Set<(on: boolean) => void>();
  private exitHandler: ((dir: Vector3) => void) | null = null;
  private readonly tmp = new Vector3();
  /** Position the camera follows (a target's live position), if any. */
  private follow: Vector3 | null = null;
  /** Radius (pc) of the object in focus, so the disc's glow stands back behind it; 0 for none. */
  private focusR = 0;
  private readonly followLast = new Vector3();
  /** Where the current flight ends (or passes slowly), for the Milky Way's sky there. */
  private skyAim: Vector3 | null = null;

  constructor(
    private readonly engine: Engine,
    private readonly starfield: Starfield,
    loader: Loader,
  ) {
    // Far enough for the farthest quasars (TON 618: 5.6 Gpc); log depth keeps precision.
    this.camera = new PerspectiveCamera(RENDER.fovDeg, 1, 1e-4, 1e11);
    // Orbit about the Galactic pole: the disc stays level.
    this.camera.up.copy(GAL.n);
    this.scene.add(this.camera);

    const c = new OrbitControls(this.camera, engine.canvas);
    c.enableDamping = true;
    c.dampingFactor = 0.07;
    c.rotateSpeed = 0.5;
    // Zoom is ours (smooth, logarithmic, towards the cursor); see onWheel.
    c.enableZoom = false;
    c.minDistance = 0.05;
    c.maxDistance = GV.maxDistancePc;
    c.enabled = false;
    c.addEventListener('start', () => this.dropTween());
    this.controls = c;
    engine.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    // Free camera: a right drag lets go of the followed target (as in the Solar System).
    let panDown: { x: number; y: number } | null = null;
    engine.canvas.addEventListener('pointerdown', (e) => {
      panDown = this.activeFlag && this.mapMode && e.button === 2 ? { x: e.clientX, y: e.clientY } : null;
    });
    engine.canvas.addEventListener('pointermove', (e) => {
      if (panDown && Math.hypot(e.clientX - panDown.x, e.clientY - panDown.y) > 4) {
        panDown = null;
        this.follow = null;
        this.focusR = 0;
      }
    });
    engine.canvas.addEventListener('pointerup', () => (panDown = null));

    // The painted sky and the far stars, shared with the solar scene (same
    // geometry and materials): they carry on seamlessly, then fade out.
    this.sky = new Mesh(starfield.sky.geometry, starfield.sky.material);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = starfield.sky.renderOrder;
    this.skyStars = new Points(starfield.stars.geometry, starfield.stars.material);
    this.skyStars.frustumCulled = false;
    this.skyStars.renderOrder = starfield.stars.renderOrder;
    this.scene.add(this.sky, this.skyStars);

    this.scene.add(this.model.group, this.arms.group);
    science.onChange(() => (this.arms.visible = science.spiralArms));
    this.deep = new DeepSky(loader);
    // The camera stays where it is, so that the change of size shows.
    this.deep.onResize = (targets) => {
      const t = targets.find((x) => x.id === this.deep.focusId);
      if (!t) return;
      this.controls.minDistance = t.minPc ?? 0.05;
      this.focusR = t.occludePc ?? t.framePc * 0.25;
    };
    this.nearBodies = new NearBodies(this.nearStars, this.deep);
    this.scene.add(this.deep.group);
    for (const id of ['lmc', 'smc']) {
      const m = groupMember(id, loader, 400);
      if (!m) continue;
      this.satellites.push(m);
      this.scene.add(m.group);
    }
    // Disc picture: 2K first, 4K later.
    loader
      .loadDeferred(DISC_IMAGE.low)
      .then((t) => {
        this.model.setDiscTexture(t);
        return loader.loadDeferred(DISC_IMAGE.high);
      })
      .then((t) => this.model.setDiscTexture(t))
      .catch(() => {
        /* the particle halo and markers still show */
      });

    this.buildTargets();
    this.targets.push(...this.deep.targets);
    this.scene.add(this.structures.group, this.catalog.group);
    this.catalog.onPoints = (m) => this.catalogMats.push(m);
    for (const d of this.structures.defs) {
      // The halo structures and the bubbles over the centre read best from the side of the disc.
      const side = ['fermibubbles', 'sgrstream', 'smithcloud'].includes(d.id);
      this.targets.push({
        id: d.id,
        name: d.name,
        fact: d.facts.text,
        kind: 'structure',
        facts: d.facts,
        distPc: d.distPc,
        position: d.label,
        range: d.range,
        framePc: d.framePc,
        priority: 6,
        aim: d.aim,
        viewDir: d.viewDir ?? (side ? GAL.ys.clone().multiplyScalar(-1).addScaledVector(GAL.n, 0.35).normalize() : undefined),
      });
    }
    // The Sun's route round the Galaxy (one turn), drawn while its path is on.
    const pts: Vector3[] = [];
    for (let i = 0; i <= 1440; i++) pts.push(sunAt((i / 1440) * SUN_TURN_MYR));
    this.sunRoute = new Line(
      new BufferGeometry().setFromPoints(pts),
      new LineBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }),
    );
    this.sunRoute.frustumCulled = false;
    this.sunRoute.visible = false;
    this.sunRoute.renderOrder = 4;
    this.scene.add(this.sunRoute);
    engine.addLate(this, 20);
  }

  private readonly catalogMats: ShaderMaterial[] = [];

  /** Satellite galaxies drawn from their photographs. */
  private readonly satellites: SlicedNebula[] = [];

  private buildTargets(): void {
    this.targets.push({
      id: 'sun',
      name: tx('Güneş · buradasınız'),
      fact: tx("Güneş, Orion Kolu'nda, merkezden 26.700 ışık yılı uzakta; galaksinin çevresinde bir turunu yaklaşık 230 milyon yılda atar."),
      kind: 'sun',
      position: new Vector3(),
      range: [0, Infinity],
      framePc: 3,
      priority: 10,
    });
    this.targets.push({
      id: 'centre',
      name: tx('Galaktik Merkez (Sgr A*)'),
      fact: tx('4 milyon Güneş kütlesinde bir kara delik. Çevresindeki çubuk ve şişkinlik eski, sarımsı yıldızlarla dolu.'),
      kind: 'centre',
      position: GAL.centre.clone(),
      range: [1500, Infinity],
      framePc: 9000,
      priority: 9,
    });
    for (const a of ARM_LABELS) {
      this.targets.push({
        id: a.id,
        name: a.name,
        fact:
          a.id === 'local'
            ? tx('Güneş Sistemi bu küçük kolun içinde. Orion Bulutsusu ve Ülker de burada.')
            : a.id === 'bar'
              ? tx('Merkezdeki yaklaşık 27.000 ışık yılı uzunluğunda yıldız çubuğu; yaşlı, sarımsı yıldızlardan oluşur.')
              : tx("Genç, mavi yıldızların ve yıldız doğum bölgelerinin yoğunlaştığı sarmal kol. Galaksinin öbür yanı tozun ardında kaldığı için henüz haritalanamadı."),
        kind: 'arm',
        position: imageToScene(a.at[0], a.at[1]),
        range: a.local ? [700, 30_000] : [3000, Infinity],
        framePc: a.local ? 2500 : 14_000,
        priority: a.local ? 6 : 5,
      });
    }
    const add = (m: GalaxyMarker, kind: GalaxyTarget['kind']) =>
      this.targets.push({
        id: m.id,
        name: m.name,
        fact: m.fact,
        kind,
        position: markerPosition(m),
        range: m.range,
        framePc: m.framePc,
        priority: m.priority,
        // A satellite is met from the Galaxy's side, a little from above: its face, not its edge.
        // The Sagittarius dwarf hangs just under the disc: from beside it, or the disc's haze is in the way.
        viewDir: m.id === 'sgr-dwarf' ? GAL.ys.clone().negate().addScaledVector(GAL.xs, -0.35).addScaledVector(GAL.n, 0.12).normalize() : kind === 'satellite' ? markerPosition(m).normalize().negate().addScaledVector(GAL.n, 0.35).normalize() : undefined,
      });
    NEIGHBOURHOOD.forEach((m) => add(m, 'star'));
    SATELLITES.forEach((m) => add(m, 'satellite'));
  }

  get active(): boolean {
    return this.activeFlag;
  }

  /** Camera distance from the Sun (pc). */
  get sunDistance(): number {
    return this.camera.position.length();
  }

  /** Zoom level: camera → pivot distance (pc). */
  // ---- Galaxy time: orbits, spins and discs of the destinations ----------------------

  /**
   * The Sun's path round the Galaxy: while on, a galactic clock runs (million years from now,
   * MYR_PER_SECOND at 1×, with the speed button and pause) and the Sun's marker and label move
   * along the route. Off (and on the way home) the Sun is back where it is today.
   */
  private sunPathOn = false;
  private galMyr = 0;
  private readonly sunRoute: Line;
  static readonly MYR_PER_SECOND = 0.5;

  get sunPath(): boolean {
    return this.sunPathOn;
  }

  /** Million years from now on the galactic clock (0 while the path is off). */
  get galacticMyr(): number {
    return this.galMyr;
  }

  setSunPath(on: boolean): void {
    this.sunPathOn = on;
    this.sunRoute.visible = on;
    if (!on) this.galMyr = 0;
    if (on) this.deepPausedFlag = false;
    // Its clock counts millions of years: at the real speed nothing would move.
    if (on && this.deepSpeedValue === 0) this.deepSpeedValue = 1;
    else if (!on && this.deepSpeedValue === 1) {
      this.deepSpeedValue = 0;
      this.resetDisc();
    }
    this.placeSun();
    this.timeFns.forEach((fn) => fn());
  }

  private sunMarker: Object3D | null = null;

  private placeSun(): void {
    const t = this.targets.find((x) => x.id === 'sun');
    if (t) sunAt(this.galMyr, t.position);
    this.sunMarker ??= this.model.group.getObjectByName('galaxy-sun') ?? null;
    if (this.sunMarker && t) this.sunMarker.position.copy(t.position);
  }

  private deepPausedFlag = false;
  /** From the start the real speed: everything where it is now. Faster is the user's choice. */
  private deepSpeedValue = 0;
  /** Seconds run at a faster speed. */
  private fastClock = 0;
  /** Animation clock (real seconds while running; stops when paused). */
  private deepClock = 0;
  private readonly timeFns = new Set<() => void>();
  static readonly SPEEDS: readonly number[] = [0, 1, 10, 100];

  get deepPaused(): boolean {
    return this.deepPausedFlag;
  }

  set deepPaused(v: boolean) {
    this.deepPausedFlag = v;
    this.timeFns.forEach((fn) => fn());
  }

  get deepSpeed(): number {
    return this.deepSpeedValue;
  }

  /**
   * Real speed (0) → 1× → 10× → 100× → real. At the real speed every orbit stands where it is at
   * this moment and the disc does not turn.
   */
  cycleDeepSpeed(): void {
    const S = GalaxyView.SPEEDS;
    this.deepSpeedValue = S[(S.indexOf(this.deepSpeedValue) + 1) % S.length];
    if (this.deepSpeedValue === 0) this.resetDisc();
    this.deepPausedFlag = false;
    this.timeFns.forEach((fn) => fn());
  }

  onTimeChange(fn: () => void): () => void {
    this.timeFns.add(fn);
    return () => this.timeFns.delete(fn);
  }

  /** The point the camera turns about. */
  get focus(): Vector3 {
    return this.controls.target;
  }

  /** Shown, or someone is on the way: what it still loads is needed now. */
  get wanted(): boolean {
    return this.activeFlag || this.entering;
  }

  get zoom(): number {
    return this.camera.position.distanceTo(this.controls.target);
  }

  onActiveChange(fn: (on: boolean) => void): () => void {
    this.enterFns.add(fn);
    return () => this.enterFns.delete(fn);
  }

  /** Called with the Sun → camera direction when the view hands back. */
  setExitHandler(fn: (dir: Vector3) => void): void {
    this.exitHandler = fn;
  }

  /**
   * Orbit axis: the Galactic pole for the galaxy, a nebula's celestial
   * north on arrival there (its Hubble picture then stands upright).
   * OrbitControls fixes its axis at construction; re-derive it.
   */
  private setOrbitUp(up: Vector3): void {
    this.camera.up.copy(up).normalize();
    const c = this.controls as unknown as { _quat: Quaternion; _quatInverse: Quaternion };
    c._quat.setFromUnitVectors(this.camera.up, UP_SCENE);
    c._quatInverse.copy(c._quat).invert();
  }

  /** Free camera (M): the Solar System's mouse controls; a right drag slides over the disc. */
  private mapMode = false;
  setMapMode(on: boolean): void {
    this.mapMode = on;
    applyMapMode(this.controls, on, { dampingFactor: 0.07, rotateSpeed: 0.5, panSpeed: 0.8 });
  }

  // ---- Enter / leave ------------------------------------------------------------------

  private warm: Promise<void> | null = null;
  /** Someone has asked for the galaxy: the warm-up stops being gentle and waits no longer for a slow network. */
  private entering = false;
  private hurry: () => void = () => undefined;

  /**
   * Get the galaxy ready in the background, once: fetch and decode the
   * pictures the deep-sky objects show from the Sun (left to the entry,
   * they loaded one by one for ~7 s, M31 and M33 in 4K), then compile the
   * shaders (left to the first frames that show them, the bulge volume and
   * dust lane alone stalled the entry for ~0.9 s).
   */
  warmUp(): Promise<void> {
    if (this.warm) return this.warm;
    const late = new Promise<void>((r) => (this.hurry = () => void window.setTimeout(r, PREPARE_MAX_MS)));
    this.warm = Promise.race([this.deep.preload(new Vector3(), () => this.entering), late])
      .then(() => {
        // What the first frames show, as they will be seen: those shaders come first.
        if (this.activeFlag) return;
        this.camera.position.set(0, 0, GV.entryPc);
        this.deep.update(0, this.deepClock, this.camera, this.zoom);
      })
      .then(() => Promise.all([this.scene, this.model.volume.scene, this.model.sky.scene].map((s) => this.engine.postfx.precompileGently(s, this.camera, () => this.entering))))
      .then(() => undefined)
      .catch(() => undefined);
    // GPU uploads too, a texture per frame, long before anyone clicks — but after the opening shot
    // (each 4K upload is a ~50–90 ms frame). Not part of `warm`: an early click does them itself.
    void this.warm
      .then(() => new Promise((r) => window.setTimeout(r, Math.max(0, UPLOAD_AFTER_MS - performance.now()))))
      .then(() => this.dress(() => this.entering))
      .catch(() => undefined);
    return this.warm;
  }

  /**
   * Everything the first galaxy frames need, under the view dissolve:
   * shaders (normally compiled already) and the textures' GPU uploads.
   */
  async prepareEntry(): Promise<void> {
    this.entering = true;
    // Entered right after start: the shaders are always waited for (a frame that needs one stops until it is made).
    const warm = this.warmUp();
    this.hurry();
    await warm;
    // Whatever is left goes up a texture per frame, under the outbound flight (never one long stall).
    await this.dress(() => true);
  }

  /** Textures and buffers on the graphics card, every object drawn once. */
  private async dress(hurry: () => boolean): Promise<void> {
    const fx = this.engine.postfx;
    for (const s of [this.scene, this.model.volume.scene, this.model.sky.scene]) {
      await fx.uploadTextures(s, hurry);
      await fx.rehearse(s, this.camera, hurry);
    }
  }

  /**
   * Take over from the solar view. `dir`: Sun → camera, `quat`: the solar
   * camera's orientation, so the first galaxy frame looks the same.
   */
  enter(dir: Vector3, quat: Quaternion): void {
    if (this.activeFlag) return;
    this.activeFlag = true;
    this.returning = false;
    const sm = this.starfield.sky.material.uniforms;
    const st = this.starfield.stars.material.uniforms;
    this.saved = { sky: sm.uBrightness.value as number, stars: st.uBrightness.value as number };
    this.sky.visible = this.starfield.sky.visible;

    const d0 = dir.clone().normalize();
    this.camera.position.copy(d0).multiplyScalar(GV.entryPc);
    this.camera.quaternion.copy(quat);
    this.camera.up.copy(UP_SCENE);
    this.controls.target.set(0, 0, 0);
    this.controls.enabled = false;
    this.engine.setView(this.scene, this.camera);
    this.enterFns.forEach((fn) => fn(true));
    void this.cinematicEntry();
  }

  private leave(): void {
    if (!this.activeFlag) return;
    const dir = this.camera.position.clone().normalize();
    this.suspend();
    this.exitHandler?.(dir);
  }

  /** Stop drawing and listening (the universe view takes over, or the Solar System). */
  suspend(): void {
    if (!this.activeFlag) return;
    this.activeFlag = false;
    if (this.sunPathOn) this.setSunPath(false);
    this.dropTween();
    this.resetDisc();
    this.controls.enabled = false;
    this.engine.postfx.setBlackHole(null);
    const sm = this.starfield.sky.material.uniforms;
    const st = this.starfield.stars.material.uniforms;
    sm.uBrightness.value = this.saved.sky;
    st.uBrightness.value = this.saved.stars;
    this.enterFns.forEach((fn) => fn(false));
  }

  /**
   * "Evrene çık": pull straight out from the Galaxy along the current line of
   * sight to the universe map's hand-over distance (Local Group scale).
   */
  pullOut(distancePc: number): Promise<void> {
    this.follow = null;
    this.focusR = 0;
    const pivot = this.controls.target.clone();
    const off = this.camera.position.clone().sub(pivot);
    const dir = off.lengthSq() > 1e-12 ? off.normalize() : GAL.n.clone();
    return this.flyTo(new Vector3(), distancePc, dir, 3);
  }

  /**
   * Back from the universe map: start far out along `dir` (scene frame, from
   * the Milky Way) and glide in to the disc overview.
   */
  resumeFromFar(dir: Vector3, distancePc: number): void {
    if (this.activeFlag) return;
    this.activeFlag = true;
    this.returning = false;
    const sm = this.starfield.sky.material.uniforms;
    const st = this.starfield.stars.material.uniforms;
    this.saved = { sky: sm.uBrightness.value as number, stars: st.uBrightness.value as number };
    this.camera.position.copy(dir).normalize().multiplyScalar(distancePc);
    this.camera.up.copy(GAL.n);
    this.controls.target.set(0, 0, 0);
    this.camera.lookAt(0, 0, 0);
    this.controls.enabled = false;
    this.engine.setView(this.scene, this.camera);
    this.enterFns.forEach((fn) => fn(true));
    void this.overview(true);
  }

  // ---- Smooth zoom ------------------------------------------------------------------

  /** Pending zoom (log of the distance factor) and the cursor it heads for. */
  private zoomLog = 0;
  private readonly zoomCursor = { x: 0, y: 0 };

  private readonly onWheel = (e: WheelEvent) => {
    if (!this.activeFlag) return;
    e.preventDefault();
    if (e.deltaY < 0) this.lastWheelIn = performance.now();
    if (this.tween) return;
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    this.zoomLog = MathUtils.clamp(this.zoomLog + (MathUtils.clamp(px, -250, 250) / 100) * 0.55, -6, 6);
    this.zoomCursor.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.zoomCursor.y = -(e.clientY / window.innerHeight) * 2 + 1;
  };

  /**
   * Ease the pending zoom in: distance changes by e^step each frame, and
   * zooming in drifts the pivot towards the point under the cursor.
   */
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
      // Point under the cursor at the pivot's depth.
      const ray = new Vector3(this.zoomCursor.x, this.zoomCursor.y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
      const fwd = off.clone().negate().normalize();
      const t = d / Math.max(ray.dot(fwd), 0.2);
      const p = this.camera.position.clone().addScaledVector(ray, t);
      target.lerp(p, 1 - d1 / d);
    }
    off.setLength(d1);
    this.camera.position.copy(target).add(off);
  }

  /**
   * Leaving the Solar System: ease straight back from the Sun first (the
   * neighbourhood stars and nebulae drift past), then rise above the disc
   * and glide over to the overview — slow at both ends, never a jump.
   */
  private cinematicEntry(): Promise<void> {
    const el = MathUtils.degToRad(GV.overviewElevationDeg);
    const az = MathUtils.degToRad(-28);
    const dir1 = new Vector3()
      .addScaledVector(GAL.xs, Math.cos(el) * Math.cos(az))
      .addScaledVector(GAL.ys, Math.cos(el) * Math.sin(az))
      .addScaledVector(GAL.n, Math.sin(el));
    const dir0 = this.camera.position.clone().normalize();
    const up0 = this.camera.up.clone();
    const d0 = Math.max(this.camera.position.length(), 1e-6);
    const d1 = GV.overviewDistancePc;
    const l0 = Math.log(d0);
    const l1 = Math.log(d1);
    const dir = new Vector3();
    const tgt = new Vector3();
    const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
    const duration = reducedMotion() ? 1.2 : ENTRY_GLIDE_S;
    this.controls.enabled = false;
    return new Promise((resolve) => {
      this.dropTween();
      this.skyAim = dir0.clone().multiplyScalar(700);
      this.tween = {
        start: performance.now(),
        duration: duration * 1000,
        ease: (t) => t,
        step: (u) => {
          // The view dissolve covers the first stretch: drop out of it already far out.
          const t = ENTRY_SKIP + (1 - ENTRY_SKIP) * u;
          const k = smoother(t);
          // Distance in log steps, but quick through the near-empty
          // 2 pc to 2.5 kpc stretch and lingering where the disc appears.
          const keys = [
            [0, l0],
            [0.2, Math.log(2)],
            [0.42, Math.log(2500)],
            [1, l1],
          ];
          let dist: number = d1;
          for (let i = 1; i < keys.length; i++) {
            if (k <= keys[i][0]) {
              const f = (k - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
              dist = Math.exp(keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * f);
              break;
            }
          }
          // The pivot slides to the centre only once we are far out.
          tgt.copy(GAL.centre).multiplyScalar(MathUtils.smoothstep(t, 0.45, 1));
          dir.copy(dir0).lerp(dir1, MathUtils.smoothstep(t, 0.3, 0.95));
          if (dir.lengthSq() < 1e-8) dir.copy(dir1);
          dir.normalize();
          this.camera.up.copy(up0).lerp(GAL.n, MathUtils.smoothstep(t, 0.2, 0.9)).normalize();
          this.controls.target.copy(tgt);
          this.camera.position.copy(tgt).addScaledVector(dir, dist);
          this.camera.lookAt(tgt);
        },
        done: resolve,
        cancel: resolve,
      };
    });
  }

  /** The whole disc from above, the Sun's side towards the viewer. */
  overview(fromEntry = false): Promise<void> {
    this.follow = null;
    this.focusR = 0;
    this.controls.minDistance = 0.05;
    const el = MathUtils.degToRad(GV.overviewElevationDeg);
    const az = MathUtils.degToRad(-28);
    const dir = new Vector3()
      .addScaledVector(GAL.xs, Math.cos(el) * Math.cos(az))
      .addScaledVector(GAL.ys, Math.cos(el) * Math.sin(az))
      .addScaledVector(GAL.n, Math.sin(el));
    return this.flyTo(GAL.centre, GV.overviewDistancePc, dir, fromEntry ? GV.pullOutMinS : 0);
  }

  private returning = false;
  /** On the way back to the Solar System. */
  get leaving(): boolean {
    return this.returning;
  }

  /** A scene of its own is on beside the Sun: zooming in there does not mean "home". */
  holdDive = false;

  /**
   * Head for the Sun and hand back to the Solar System: a short, quickening
   * approach (the distance shrinks to RETURN_APPROACH of itself while the
   * pivot slides onto the Sun), then the view dissolve takes over.
   */
  returnToSun(): Promise<void> {
    if (this.returning) return Promise.resolve();
    this.returning = true;
    if (this.sunPathOn) this.setSunPath(false);
    this.follow = null;
    this.focusR = 0;
    this.controls.enabled = false;
    const p0 = this.camera.position.clone();
    const look0 = this.controls.target.clone();
    const toCam = p0.lengthSq() > 1e-12 ? p0.clone().normalize() : GAL.n.clone();
    const l0 = Math.log(Math.max(p0.length(), 1e-9));
    const l1 = Math.min(l0, Math.log(GV.entryPc));
    const seconds = reducedMotion() ? 0.3 : MathUtils.clamp((l0 - l1) * RETURN_S_PER_EFOLD, RETURN_S[0], RETURN_S[1]);
    const look = new Vector3();
    const up0 = this.camera.up.clone();
    return new Promise((resolve) => {
      this.dropTween();
      this.tween = {
        start: performance.now(),
        duration: seconds * 1000,
        // Distance in log space: constant perceived speed, easing out of the start.
        ease: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) * 0.6 + t * 0.4,
        step: (k) => {
          look.copy(look0).multiplyScalar(1 - MathUtils.smoothstep(k, 0, 0.6));
          this.camera.position.copy(toCam).multiplyScalar(Math.exp(l0 + (l1 - l0) * k));
          this.camera.up.copy(up0);
          this.camera.lookAt(look);
        },
        done: () => {
          this.leave();
          resolve();
        },
        cancel: resolve,
      };
    });
  }

  /** Where the camera stands from the point it looks at (pc), which way is up, and that point. */
  get pose(): { offset: Vector3; up: Vector3; at: Vector3 } {
    return { offset: this.camera.position.clone().sub(this.controls.target), up: this.camera.up.clone(), at: this.controls.target.clone() };
  }

  /** To a view as it once stood (a shared link); round the object it was of, if there is one. */
  flyToPose(offset: Vector3, up: Vector3, at?: Vector3): Promise<void> {
    if (at) {
      this.follow = null;
      this.focusR = 0;
      this.controls.minDistance = 0.05;
    }
    return this.flyTo(at ?? this.follow ?? this.controls.target.clone(), Math.max(offset.length(), this.controls.minDistance), offset, 0, up);
  }

  /** Fly to a label's object. */
  flyToTarget(t: GalaxyTarget): Promise<void> {
    if (t.kind === 'sun') return this.returnToSun();
    this.controls.minDistance = t.minPc ?? 0.05;
    // Keep moving targets (stars in orbit, a hole in a binary) centred.
    const at = t.aim ?? t.position;
    this.follow = at;
    this.focusR = t.occludePc ?? t.framePc * 0.25;
    this.deep.focusId = t.id;
    if (t.viewDir) return this.flyTo(at, t.framePc, t.viewDir, 0, t.up ?? GAL.n);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    // Keep a pleasant angle on the disc: at least 25° above it.
    const minEl = Math.sin(MathUtils.degToRad(25));
    const h = dir.dot(GAL.n);
    if (h < minEl) {
      dir.addScaledVector(GAL.n, minEl - h).normalize();
    }
    return this.flyTo(at, t.framePc, dir, 0);
  }

  /**
   * Zoom/pan path flight (same maths as the solar camera). `up` blends the
   * camera's roll from the scene's up (solar view) to the Galactic pole,
   * or back when diving into the Solar System.
   */
  private flyTo(target: Vector3, distance: number, direction: Vector3, minS: number, upEnd = GAL.n): Promise<void> {
    const t0 = this.controls.target.clone();
    const off = this.camera.position.clone().sub(t0);
    const d0 = Math.max(off.length(), 1e-6);
    const dir0 = off.divideScalar(d0);
    const dir1 = direction.clone().normalize();
    const up0 = this.camera.up.clone();
    const wpd = 2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2);
    const travel = target.distanceTo(t0);
    const path = zoomPanPath(d0 * wpd, distance * wpd, travel, 1.4);
    const reduce = reducedMotion();
    // Unhurried: long trips take their time instead of snapping across.
    const duration = reduce ? 0.8 : MathUtils.clamp(1.6 + 0.45 * path.S, Math.max(minS, 2.5), 11);
    const uw: [number, number] = [0, 0];
    const dir = new Vector3();
    const tgt = new Vector3();
    this.controls.enabled = false;
    return new Promise((resolve) => {
      this.dropTween();
      const end = target.clone().addScaledVector(dir1, distance);
      if (this.skyShare(end, distance) > 0.05) this.skyAim = end;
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
          this.camera.up.copy(up0).lerp(upEnd, MathUtils.smoothstep(e, 0.15, 0.85)).normalize();
          this.controls.target.copy(tgt);
          this.camera.position.copy(tgt).addScaledVector(dir, dist);
          this.camera.lookAt(tgt);
        },
        done: resolve,
        cancel: resolve,
      };
    });
  }

  /**
   * How much of the Milky Way is a sky round the view (DiscSky) for a camera at `p` looking at something
   * `zoom` pc away: none near the Sun (the painted sky is the real one there), none from outside (the volume).
   */
  private skyShare(p: Vector3, zoom: number): number {
    const d = p.length();
    const volume = MathUtils.smoothstep(Math.min(d, zoom * 4), GV.glowFade[0], GV.glowFade[1]);
    return MathUtils.smoothstep(d, GV.skyFade[0], GV.skyFade[1]) * (1 - volume) * (1 - MathUtils.smoothstep(d, 60_000, 120_000));
  }

  // ---- The disc's rotation ---------------------------------------------------------------

  /** 0..1: how much of the rotation shows (eases in after a flight). */
  private turnK = 0;
  private readonly turnQ = new Quaternion();
  private readonly turnM = new Matrix4();

  /**
   * The galaxy turns. Everything in the disc (the arms, the Sun, the nebulae, their labels) goes round
   * together at the Sun's rate, so the scene keeps the disc still and the camera goes round it the other
   * way, with what does not turn: the far galaxies, the halo, the Magellanic Clouds and the streams.
   * Close to an object the view travels with it instead.
   */
  private turnDisc(dt: number, myr: number): void {
    const want = this.sunPathOn || this.tween ? 0 : MathUtils.smoothstep(this.zoom, TURN_ZOOM[0], TURN_ZOOM[1]);
    this.turnK = this.tween ? 0 : this.turnK + (want - this.turnK) * (1 - Math.exp(-dt * 1.2));
    const a = PATTERN_OMEGA * myr * this.turnK;
    if (a < 1e-9) return;
    this.carryBack(-a);
    const off = this.tmp.subVectors(this.camera.position, this.controls.target).applyQuaternion(this.turnQ);
    this.camera.position.copy(this.controls.target).add(off);
  }

  /** Turn what stands outside the disc by `a` (rad, along the rotation) about the Galaxy's axis. */
  private carryBack(a: number): void {
    // Rotation runs from the Sun's side (xs) towards ys.
    const s = this.tmp.crossVectors(GAL.xs, GAL.ys).dot(GAL.n) > 0 ? 1 : -1;
    const q = this.turnQ.setFromAxisAngle(GAL.n, a * s);
    const c = this.tmp.copy(GAL.centre).applyQuaternion(q).negate().add(GAL.centre);
    const m = this.turnM.makeRotationFromQuaternion(q).setPosition(c);
    DISC_WAVE.uTurn.value -= a;
    this.model.turnBack(m, q);
    this.structures.turnBack(m);
    for (const x of this.satellites) x.carry(m, q);
    for (const t of this.targets) {
      if (t.kind !== 'satellite') continue;
      t.position.applyMatrix4(m);
      t.viewDir?.applyQuaternion(q);
    }
  }

  /** Back to today: the next visit starts with everything in its measured place. */
  private resetDisc(): void {
    if (DISC_WAVE.uTurn.value !== 0) this.carryBack(DISC_WAVE.uTurn.value);
    DISC_WAVE.uTurn.value = 0;
    DISC_WAVE.uWaveT.value = 0;
    DISC_WAVE.uFlowT.value = 0;
    this.turnK = 0;
  }

  // ---- Frame ---------------------------------------------------------------------------

  update(ctx: FrameContext): void {
    if (!this.activeFlag) return;
    const solar = this.engine.camera;
    if (this.camera.aspect !== solar.aspect) {
      this.camera.aspect = solar.aspect;
      this.camera.updateProjectionMatrix();
    }

    // Destinations move first (orbits), so flights and following see this
    // frame's positions.
    const running = !this.deepPausedFlag;
    if (running) this.deepClock += ctx.time.delta;
    if (running && this.deepSpeedValue > 0) this.fastClock += ctx.time.delta;
    // The disc turns, its matter streams through the arms and its outer warp and wave move with the
    // time multiplier (1×/10×/100×); all stop when paused.
    if (running) {
      const s = ctx.time.delta * Math.min(this.deepSpeedValue, DISC_MAX_SPEED);
      DISC_WAVE.uWaveT.value += s;
      DISC_WAVE.uFlowT.value += s * MYR_PER_S;
      this.turnDisc(ctx.time.delta, s * MYR_PER_S);
    }
    this.nearBodies.update(ctx.time.delta, this.camera.position);
    if (this.focusR === 0) this.deep.focusId = null;
    this.deep.update(running ? ctx.time.delta * this.deepSpeedValue : 0, this.deepClock, this.camera, this.zoom, this.deepSpeedValue === 0 && running, this.fastClock);
    this.structures.update(this.zoom, this.camera);
    if (this.sunPathOn && running) {
      this.galMyr += ctx.time.delta * this.deepSpeedValue * GalaxyView.MYR_PER_SECOND;
      this.placeSun();
    }

    const tw = this.tween;
    if (tw) {
      const raw = Math.min(1, (performance.now() - tw.start) / tw.duration);
      tw.step(tw.ease(raw), raw);
      if (raw >= 1) {
        this.tween = null;
        this.skyAim = null;
        if (this.follow) this.followLast.copy(this.follow);
        this.setOrbitUp(this.camera.up);
        this.controls.enabled = true;
        tw.done();
        // The tween may have handed back to the Solar System (leave() restored the sky).
        if (!this.activeFlag) return;
      }
    } else {
      this.controls.enabled = true;
      this.applyZoom(ctx.time.delta);
      // Follow the target's motion (orbiting bodies), keeping the view.
      if (this.follow) {
        this.tmp.subVectors(this.follow, this.followLast);
        if (this.tmp.lengthSq() > 0) {
          this.camera.position.add(this.tmp);
          this.controls.target.add(this.tmp);
        }
        this.followLast.copy(this.follow);
      }
      this.controls.update();
      // A right drag in the free camera lets go of the target: no object to stand out any more.
      if (!this.follow) this.focusR = 0;
      // Zooming in on the Sun: dive back into the Solar System.
      if (!this.holdDive && this.sunDistance < DIVE_START_PC && performance.now() - this.lastWheelIn < 400) void this.returnToSun();
    }

    // Near plane follows the zoom (log depth keeps precision).
    const near = MathUtils.clamp(this.zoom * 0.01, 1e-11, 50);
    if (Math.abs(near - this.camera.near) > this.camera.near * 0.05) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();

    // Fades: painted sky out, disc glow in, as the camera leaves the neighbourhood.
    const d = this.sunDistance;
    const skyK = 1 - MathUtils.smoothstep(d, GV.skyFade[0], GV.skyFade[1]);
    this.starfield.sky.material.uniforms.uBrightness.value = this.saved.sky * skyK;
    this.starfield.stars.material.uniforms.uBrightness.value = this.saved.stars * skyK;
    this.sky.visible = this.starfield.sky.visible && skyK > 0.001;
    this.skyStars.visible = skyK > 0.001;
    // The volume is the view from outside; zoomed onto something inside, the disc is a sky round it.
    const discD = Math.min(d, this.zoom * 4);
    const discK = MathUtils.smoothstep(discD, GV.glowFade[0], GV.glowFade[1]);
    this.structures.volumeStrength(this.model.volume.structures);
    this.model.volume.render(this.engine.renderer, this.camera, discK);
    this.model.sky.update(this.engine.renderer, this.camera, ctx.viewportHeight, this.skyShare(this.camera.position, this.zoom), this.skyAim, this.tween !== null, this.follow ?? this.controls.target, this.focusR, ctx.time.delta);
    // Beyond the Milky Way: the distant galaxies take over as the painted sky fades.
    this.model.setDeepField(1 - skyK);
    // Round the Sun the catalogue stars fill the backdrop the painted sky is too coarse for (zoomed
    // onto a nearby nebula); not on the way through (a flight), where loading them would stutter.
    const nearK = MathUtils.smoothstep(d, 60, 250) * (1 - MathUtils.smoothstep(d, 1500, 3000));
    this.nearStars.setBackdrop(this.tween && !this.nearStars.loaded ? 0 : nearK);

    const sky = this.starfield.sky.material.uniforms.uMap.value as Texture | null;
    this.engine.postfx.setBlackHole(this.deep.blackHole(this.camera, window.innerHeight, sky, this.deepClock));

    // Zoomed into an object the disc is only a backdrop: dimmer. Near the Sun the painted sky is the
    // backdrop; far from it (skyK → 0) the disc's own stars are all there is, so they stay bright.
    const backdrop = MathUtils.lerp(0.3, 0.9, 1 - skyK);
    const fieldK =
      MathUtils.smoothstep(d, GV.fieldFade[0], GV.fieldFade[1]) * MathUtils.lerp(backdrop, 1, MathUtils.smoothstep(this.zoom, 60, 4000));
    // Zoomed in (inside the disc), the field is a backdrop: smaller points.
    const fieldMaxPx = MathUtils.lerp(MathUtils.lerp(2.2, 3.4, 1 - skyK), GV.maxPointPx, MathUtils.smoothstep(this.zoom, 300, 8000));
    for (const p of this.model.field) {
      p.material.uniforms.uBrightness.value = (p.userData.baseBrightness as number) * fieldK;
      p.material.uniforms.uMaxPx.value = fieldMaxPx;
      p.visible = fieldK > 0.001;
    }
    // The near-star cloud and the landmark stars shrink the same way: zoomed onto one star, its
    // neighbours (a few pc off, so all at the size cap) would otherwise crowd the view as big blobs.
    const closeK = MathUtils.smoothstep(this.zoom, 20, 2000);
    for (const p of this.model.points) {
      if (p.name !== 'galaxy-near-stars' && p.name !== 'galaxy-markers' && p.name !== 'galaxy-sun') continue;
      const u = p.material.uniforms;
      p.userData.baseMaxPx ??= u.uMaxPx.value;
      const base = p.userData.baseMaxPx as number;
      // Never below the marker's own floor (the Sun keeps its 5 px).
      u.uMaxPx.value = Math.max(u.uMinPx.value, MathUtils.lerp(p.name === 'galaxy-near-stars' ? 3 : 4, base, closeK));
    }

    const scale = ctx.viewportHeight / (2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2));
    // Stars stay points through a telescope's narrow view (lessons).
    const wide = ctx.viewportHeight / (2 * Math.tan(MathUtils.degToRad(Math.max(20, this.camera.fov)) / 2));
    for (const p of this.model.points) p.material.uniforms.uScale.value = wide;
    for (const m of this.deep.scaled()) m.uniforms.uScale.value = scale;
    for (const m of this.catalogMats) m.uniforms.uScale.value = scale;
    this.catalog.update(this.zoom);
    this.structures.setScale(scale);
    // The Magellanic Clouds: only from outside the disc, where they are part of the view.
    const satK = MathUtils.smoothstep(this.zoom, 4000, 12_000);
    this.model.updateDwarf(this.camera, satK, scale);
    for (const s of this.satellites) {
      s.fade = satK;
      if (satK < 0.002) {
        s.group.visible = false;
        continue;
      }
      s.update({ camera: this.camera, dt: ctx.time.delta, elapsed: this.deepClock, focusId: null });
      for (const m of s.scaled()) m.uniforms.uScale.value = scale;
    }
  }

  /** Screen position (CSS px) and depth of a scene point, or null when behind. */
  project(p: Vector3, w: number, h: number): { x: number; y: number } | null {
    this.tmp.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    if (this.tmp.z >= 0) return null;
    this.tmp.copy(p).project(this.camera);
    return { x: (this.tmp.x * 0.5 + 0.5) * w, y: (-this.tmp.y * 0.5 + 0.5) * h };
  }
}
