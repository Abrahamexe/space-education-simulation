import { BufferAttribute, BufferGeometry, Matrix3, type Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import type { Engine } from '../core/Engine';
import type { Loader } from '../core/Loader';
import type { FrameContext, Updatable } from '../core/types';
import { hurry } from '../core/uploads';
import { DAYS_PER_JULIAN_YEAR, JD_J2000, SECONDS_PER_DAY } from '../config/astro';
import {
  altAz,
  computeSky,
  constellationAt,
  fromAltAz,
  limitingMagnitude,
  mulMat3Vec,
  refract,
  type Mat3,
  type Site,
  type SkyBodyId,
  type SkyState,
  type Vec3,
} from './astro';
import { luminance, moonLightFactor, skyRadiance } from './atmosphere';
import { CITIES, DEFAULT_CITY, type City } from './cities';
import { ConstellationArt } from './ConstellationArt';
import { ConstellationLines } from './ConstellationLines';
import { DeepSkyLayer } from './DeepSkyLayer';
import { FaintStars } from './FaintStars';
import { Landscape, landscapeFor, LANDSCAPES, type LandscapeId } from './Landscape';
import { Meteors, SHOWERS } from './Meteors';
import { Satellites } from './Satellites';
import { MilkyWayBand } from './MilkyWayBand';
import { LookControls } from './LookControls';
import { SkyDome } from './SkyDome';
import { circlePoints, gridPoints, pushRaDecSegment, SkyLines } from './SkyLines';
import { earthShadow, SolarBodies } from './SolarBodies';
import { StarLayer, STAR_STRIDE } from './StarLayer';
import { DustSky } from './dustSky';
import { Terrain } from './Terrain';
import { computeWorldSky, sunAt } from './worldSky';
import { worldSite, type WorldSite } from './worlds';
import { PROJECTIONS, projectNdc, type Projection } from './projection';

/**
 * The surface view ("Yüzey"): the sky from one place on Earth at the simulation's moment. Its own
 * scene and camera, entered from the Solar System view like the galaxy view; the simulation clock
 * (engine.time) is shared, so time runs on in both. Positions come from astronomy-engine (astro.ts),
 * never from the solar scene (whose cinematic scale would make the Moon and planets the wrong size).
 * On the Moon and Mars (worlds.ts) the ground is the measured terrain round a landing site, by the light
 * it has at that moment, day or night (worldSky.ts, Terrain.ts, dustSky.ts). On Earth
 * it is always shown as the night sky: the Sun is left out (its light, its disc), so at any hour the
 * stars and planets above the place are seen as on a dark night; only the Moon still brightens it.
 */

export interface StarMeta {
  i: number;
  name: string;
  designation: string;
  hip: number;
  distPc: number;
  spect: string;
  con: string;
}

export interface ConstellationDef {
  id: string;
  la: string;
  en: string;
  tr: string;
  gen: string;
  rank: number;
  label: [number, number];
  lines: [number, number][][];
  bounds: [number, number][][];
}

/** Arriving for something: when, what to look at and how wide (deg). */
export interface SurfaceArrival {
  /** Without one: now. */
  jd?: number;
  target?: SurfaceTarget;
  /** A landing site (worlds.ts) instead of the Earth. */
  world?: string;
  fov?: number;
  /** Looking this way instead of at the target (deg). */
  look?: { az: number; alt: number };
}

export type SurfaceTarget =
  | { kind: 'body'; id: SkyBodyId }
  | { kind: 'star'; i: number }
  | { kind: 'dso'; id: string }
  | { kind: 'sat'; id: number }
  | { kind: 'shower'; id: string }
  | { kind: 'gaia'; tier: string; i: number }
  /** The ground stood on (on the Moon and Mars). */
  | { kind: 'place' };

export interface SurfaceLayers {
  lines: boolean;
  art: boolean;
  names: boolean;
  bounds: boolean;
  altaz: boolean;
  equatorial: boolean;
  ecliptic: boolean;
  meridian: boolean;
  galactic: boolean;
  deepsky: boolean;
  satellites: boolean;
  meteors: boolean;
  atmosphere: boolean;
  ground: boolean;
  labels: boolean;
}

const DEG = Math.PI / 180;
const STORE_KEY = 'kosmos.surface';
/** Sun's radiance scale in the sky shader (relative units, see atmosphere.ts). */
const SUN_E = 20;
/** The adapted eye: zenith shown at this value in the brightest day. */
const KEY = 0.22;
const ADAPT_P = 0.8;
const L_DAY = 1.2;
const L_FLOOR = SUN_E * 2e-8;

const OBLIQUITY = 23.4392911 * DEG;
/** Ecliptic (J2000) → EQJ, row-major. */
const ECL_TO_EQJ: Mat3 = [1, 0, 0, 0, Math.cos(OBLIQUITY), -Math.sin(OBLIQUITY), 0, Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)];
/** Galactic → EQJ (transpose of the IAU EQJ→galactic matrix). */
const GAL_TO_EQJ: Mat3 = [
  -0.0548755604, 0.4941094279, -0.867666149,
  -0.8734370902, -0.44482963, -0.1980763734,
  -0.4838350155, 0.7469822445, 0.4559837762,
];
/** Points as (lon, lat) unit vectors → view (x = east, y = up, z = south), for alt/az grids. */
const HOR_GRID: Mat3 = [0, -1, 0, 0, 0, 1, -1, 0, 0];
/** The meridian: the plane through north, zenith and south. */
const MERIDIAN: Mat3 = [0, 0, 1, 0, 1, 0, 1, 0, 0];

/** Planet's distance from the Sun (AU), from the topocentric Sun and planet vectors. */
function helioAu(sky: SkyState, id: SkyBodyId): number {
  const AU = 149_597_870.7;
  const p = sky.bodies[id];
  const s = sky.bodies.Sun;
  const px = p.geomDir.map((c) => (c * p.distKm) / AU);
  const sx = s.geomDir.map((c) => (c * s.distKm) / AU);
  return Math.hypot(px[0] - sx[0], px[1] - sx[1], px[2] - sx[2]);
}

function mul3(a: Mat3, b: Mat3): Mat3 {
  const o = new Array(9).fill(0) as Mat3;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o;
}
const toThree = (m: Mat3, out: Matrix3) => out.set(...m);
const noCull = (o: Object3D) => (o.frustumCulled = false);

interface Saved {
  city?: string;
  lat?: number;
  lon?: number;
  h?: number;
  bortle?: number;
  layers?: Partial<SurfaceLayers>;
  projection?: Projection;
  landscape?: LandscapeId;
  /** 2: `art` is the picture of the constellation looked at (before: all of them at once). */
  v?: number;
}

export class SurfaceView implements Updatable {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(70, 1, 0.05, 200);
  readonly look: LookControls;
  readonly layers: SurfaceLayers = {
    lines: true,
    art: true,
    names: true,
    bounds: false,
    altaz: false,
    equatorial: false,
    ecliptic: false,
    meridian: false,
    galactic: false,
    deepsky: true,
    satellites: false,
    meteors: true,
    atmosphere: true,
    ground: true,
    labels: true,
  };
  site: Site = { latDeg: DEFAULT_CITY.lat, lonDeg: DEFAULT_CITY.lon, heightM: DEFAULT_CITY.h };
  siteName = DEFAULT_CITY.name;
  bortle = DEFAULT_CITY.bortle;
  /** Last computed sky (null before the first frame). */
  sky: SkyState | null = null;
  stars: StarLayer | null = null;
  starMeta = new Map<number, StarMeta>();
  constellations: ConstellationDef[] = [];
  selected: SurfaceTarget | null = null;
  tracking = false;
  /** Current naked-eye limit (for labels and picking). */
  limit = 6;
  /** Eye adaptation: zenith brightness on a clear day, and how fully the eye adapts (0…1). */
  tune = { key: KEY, p: ADAPT_P, mw: 0.52 };
  /** The constellation being looked at (IAU symbol): its figure, picture and name come forward. */
  focusCon: string | null = null;
  private figures: ConstellationLines | null = null;
  private readonly conWeight = new Map<string, number>();
  /** How deep the Moon's centre is in Earth's shadow (0…1). */
  moonShadow = 0;
  /**
   * Equatorial mount: screen-up is the celestial pole, and with `skyLock` the camera stays on one
   * J2000 direction, so stars stand still while the clock races (a planet's loop, the Moon's month).
   */
  mount: 'altaz' | 'equatorial' = 'altaz';
  skyLock: Vec3 | null = null;

  private activeFlag = false;
  private loading: Promise<void> | null = null;
  private readonly dome = new SkyDome();
  private readonly milkyWay = new MilkyWayBand();
  private readonly art: ConstellationArt;
  readonly landscape: Landscape;
  readonly terrain: Terrain;
  private readonly dust = new DustSky();
  /** Standing on the Moon or Mars: where. */
  world: WorldSite | null = null;
  /** What the user chose ('auto': by place). */
  landscapeChoice: LandscapeId = 'auto';
  readonly satellites = new Satellites();
  /** Gaia DR3 stars past V = 8, fetched as zooming in reaches them. */
  readonly faint = new FaintStars((t) => {
    // Same uniforms as the catalogue stars (one write per frame reaches both).
    if (this.stars) t.points.material.uniforms = this.stars.points.material.uniforms;
    this.scene.add(t.points);
  });
  readonly meteors = new Meteors();
  /** Nebulae, galaxies and clusters (glow and pictures). */
  readonly dso: DeepSkyLayer;
  private readonly bodies: SolarBodies;
  private readonly grid: Record<'bounds' | 'altaz' | 'equatorial' | 'ecliptic' | 'meridian' | 'galactic' | 'equator', SkyLines>;
  private readonly fns = new Set<(on: boolean) => void>();
  private readonly changeFns = new Set<() => void>();
  private exitHandler: (() => void) | null = null;
  private lastSkyMs = 0;
  private lastJd = Number.NaN;

  constructor(
    private readonly engine: Engine,
    loader: Loader,
  ) {
    this.look = new LookControls(this.camera, engine.canvas);
    this.look.onUserInput(() => (this.tracking = false));
    this.bodies = new SolarBodies(loader);
    this.dso = new DeepSkyLayer(loader);
    this.art = new ConstellationArt(loader);
    this.landscape = new Landscape(loader);
    this.terrain = new Terrain(loader);
    this.scene.add(this.landscape.mesh, this.terrain.mesh, this.dust.mesh);
    this.scene.add(this.art.group, this.satellites.points, this.meteors.streaks);
    this.scene.add(this.milkyWay.mesh, this.dso.group, this.dome.mesh, this.bodies.group, this.camera);
    this.panorama = loader
      .loadDeferred('textures/surface/milkyway-eso-4k.jpg', { wrapRepeatS: true })
      .then((t) => this.milkyWay.setTexture(t))
      .catch(() => undefined);
    const eqGrid = new SkyLines(gridPoints(15, 15), 0x3f6d9a, 0.35);
    const altGrid = new SkyLines(gridPoints(10, 15), 0x5b8f5b, 0.35);
    altGrid.uniforms.uRefract.value = 0;
    toThree(HOR_GRID, altGrid.uniforms.uFrame.value);
    const meridian = new SkyLines(circlePoints(), 0x9fb46a, 0.45, false);
    toThree(MERIDIAN, meridian.uniforms.uFrame.value);
    this.grid = {
      bounds: new SkyLines([], 0x8a7650, 0.4),
      altaz: altGrid,
      equatorial: eqGrid,
      equator: new SkyLines(circlePoints(), 0x5f9fe0, 0.55),
      ecliptic: new SkyLines(circlePoints(), 0xe0b25f, 0.6),
      meridian,
      galactic: new SkyLines(circlePoints(), 0xc77fd6, 0.5),
    };
    for (const l of Object.values(this.grid)) this.scene.add(l.lines);
    this.restore();
    this.syncLayers();
    engine.addLate(this, 20);
  }

  private readonly panorama: Promise<void>;

  get active(): boolean {
    return this.activeFlag;
  }

  onActiveChange(fn: (on: boolean) => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }

  /** Site, layers or selection changed (the HUD re-syncs). */
  onChange(fn: () => void): () => void {
    this.changeFns.add(fn);
    return () => this.changeFns.delete(fn);
  }

  private changed(): void {
    this.save();
    this.changeFns.forEach((f) => f());
  }

  setExitHandler(fn: () => void): void {
    this.exitHandler = fn;
  }

  // ---- Data ---------------------------------------------------------------------------

  /** Catalogue and figures, ahead of the hand-over. */
  prepare(): Promise<void> {
    this.loading ??= (async () => {
      const base = import.meta.env.BASE_URL;
      const [bin, meta, cons] = await Promise.all([
        fetch(`${base}data/stars/stars.bin`).then((r) => r.arrayBuffer()),
        fetch(`${base}data/stars/stars.json`).then((r) => r.json() as Promise<{ meta: [number, string, string, number, number, string, string][] }>),
        fetch(`${base}data/stars/constellations.json`).then((r) => r.json() as Promise<ConstellationDef[]>),
      ]);
      this.stars = new StarLayer(new Float32Array(bin));
      this.scene.add(this.stars.points);
      for (const [i, name, designation, hip, distPc, spect, con] of meta.meta) this.starMeta.set(i, { i, name, designation, hip, distPc, spect, con });
      this.constellations = cons;
      const bounds: number[] = [];
      for (const c of cons) {
        for (const ring of c.bounds) for (let k = 1; k < ring.length; k++) pushRaDecSegment(bounds, ring[k - 1][0], ring[k - 1][1], ring[k][0], ring[k][1], 1);
      }
      this.figures = new ConstellationLines(cons);
      this.scene.add(this.figures.mesh);
      this.syncLayers();
      this.setPoints(this.grid.bounds, bounds);
      await this.engine.postfx.precompileObject(this.scene, this.camera, this.scene);
      await this.panorama;
      await this.dress();
    })();
    return this.loading;
  }

  /** The surroundings too, decoded and on the GPU, so the first frames of the view run smoothly. */
  async prepareEntry(world?: string): Promise<void> {
    const w = worldSite(world);
    this.terrain.fine = this.landscape.sharp;
    await hurry(Promise.all(w ? [this.prepare(), this.terrain.load(w), this.bodies.loadEarth()] : [this.prepare(), this.landscape.set(this.landscapeId())]));
    await this.dress();
  }

  private async dress(): Promise<void> {
    await this.engine.postfx.uploadTextures(this.scene);
    await this.engine.postfx.rehearse(this.scene, this.camera);
  }

  private setPoints(l: SkyLines, pts: number[]): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
    l.lines.geometry.dispose();
    l.lines.geometry = g;
  }

  // ---- Site and settings -----------------------------------------------------------------

  /** The user's own place while someone else's is visited (a shared link): it is that one that is kept. */
  private own: { site: Site; name: string; bortle: number } | null = null;

  /**
   * To a landing site on the Moon or Mars, for this visit. Without a moment of one's own the clock goes on to
   * the next morning there if it is night or the Sun stands too high for the ground to show its shapes.
   */
  async goWorld(id: string, keepTime = false): Promise<boolean> {
    const w = worldSite(id);
    if (!w) return false;
    if (this.activeFlag) {
      await this.prepareEntry(id);
      if (!this.activeFlag) return false;
    }
    this.own ??= { site: this.site, name: this.siteName, bortle: this.bortle };
    if (!this.world) {
      const { jd } = this.engine.time;
      const now = Date.now() / 86_400_000 + 2440587.5;
      // A link's own date stays; ours moves on to daylight and comes back on leaving.
      this.homeClock = keepTime ? null : { jd: Math.abs(jd - now) < 1e-3 ? null : jd };
    }
    this.world = w;
    this.site = w.site;
    this.siteName = w.name;
    this.selected = null;
    this.tracking = false;
    this.lastJd = Number.NaN;
    if (!keepTime) {
      const time = this.engine.time;
      const alt = computeWorldSky(w.world, time.date, w.site).bodies.Sun.alt;
      if (alt < 5 || alt > 50) this.sunTo(14, true);
    }
    this.syncLayers();
    if (this.activeFlag) {
      this.look.lookAt(fromAltAz(w.look.alt, w.look.az), w.look.fov);
      this.selected = { kind: 'place' };
      this.firstShadows();
    }
    this.changeFns.forEach((f) => f());
    return true;
  }

  /** On the Moon or Mars: the clock on to the next time the Sun stands so high. */
  sunTo(deg: number, climbing: boolean): void {
    if (!this.world) return;
    const t = sunAt(this.world.world, deg, climbing, this.engine.time.date, this.site);
    if (t) this.engine.time.setJd(t.getTime() / 86_400_000 + 2440587.5);
    this.lastJd = Number.NaN;
  }

  /** Back under the Earth's sky, at one's own place. */
  leaveWorld(): void {
    if (!this.world) return;
    this.endVisit();
    this.applyLandscape();
    this.look.lookAt(fromAltAz(30, this.look.az), 75);
  }

  /** The clock before the Moon or Mars (null in it: now). */
  private homeClock: { jd: number | null } | null = null;

  private endWorld(): void {
    if (!this.world) return;
    this.world = null;
    this.selected = null;
    const c = this.homeClock;
    this.homeClock = null;
    if (c?.jd === null) this.engine.time.setNow();
    else if (c) this.engine.time.setJd(c.jd);
    this.terrain.release();
    this.syncLayers();
  }

  private firstShadows(): void {
    if (!this.world) return;
    const s = computeWorldSky(this.world.world, this.engine.time.date, this.site).bodies.Sun.geomDir;
    this.terrain.shadeNow(new Vector3(...s));
  }

  /** Below the horizon, or behind the hills of the Moon's or Mars's ground. */
  behindGround(d: Vec3): boolean {
    return this.layers.ground && (this.world ? this.terrain.hides(d) : d[1] < 0);
  }

  /** The Earth's air is there to bend, dim and redden the light. */
  get air(): boolean {
    return this.layers.atmosphere && !this.world;
  }

  /** Until the view is left or a place is chosen. */
  visit(site: Site, name: string): void {
    this.endWorld();
    this.own ??= { site: this.site, name: this.siteName, bortle: this.bortle };
    const c = CITIES.find((x) => x.name === name);
    this.site = c ? { latDeg: c.lat, lonDeg: c.lon, heightM: c.h } : site;
    this.siteName = name;
    if (c) this.bortle = c.bortle;
    this.lastJd = Number.NaN;
    this.applyLandscape();
    this.changeFns.forEach((f) => f());
  }

  /** Home again; on leaving, only once the last picture of the place visited has been kept for the dissolve. */
  endVisit(): void {
    this.endWorld();
    if (!this.own) return;
    this.site = this.own.site;
    this.siteName = this.own.name;
    this.bortle = this.own.bortle;
    this.own = null;
    this.lastJd = Number.NaN;
    this.changeFns.forEach((f) => f());
  }

  setCity(c: City): void {
    this.endWorld();
    this.own = null;
    this.site = { latDeg: c.lat, lonDeg: c.lon, heightM: c.h };
    this.siteName = c.name;
    this.bortle = c.bortle;
    this.lastJd = Number.NaN;
    this.applyLandscape();
    this.changed();
  }

  setSite(lat: number, lon: number, name: string, heightM = 0): void {
    this.endWorld();
    this.own = null;
    this.site = { latDeg: Math.max(-90, Math.min(90, lat)), lonDeg: ((((lon + 180) % 360) + 360) % 360) - 180, heightM };
    this.siteName = name;
    this.lastJd = Number.NaN;
    this.applyLandscape();
    this.changed();
  }

  setBortle(b: number): void {
    this.bortle = Math.max(1, Math.min(9, Math.round(b)));
    this.changed();
  }

  /** How the sky is laid on the screen (stereographic by default, as in planetarium programs). */
  get projection(): Projection {
    return this.look.projection;
  }

  setProjection(p: Projection): void {
    this.look.setProjection(p);
    this.changed();
  }

  /** The photographed landscape round the observer. */
  setLandscape(id: LandscapeId): void {
    this.landscapeChoice = id;
    this.applyLandscape();
    this.changed();
  }

  /** Load and show the chosen surroundings (only while the view is open: the pictures are large). */
  private applyLandscape(): void {
    if (!this.activeFlag || this.world) return;
    const id = this.landscapeId();
    if (id !== this.landscape.current || !this.landscape.ready) void this.landscape.set(id);
  }

  private landscapeId(): Exclude<LandscapeId, 'auto'> {
    return this.landscapeChoice === 'auto' ? landscapeFor(this.site.heightM) : this.landscapeChoice;
  }

  setLayer(k: keyof SurfaceLayers, v: boolean): void {
    this.layers[k] = v;
    this.syncLayers();
    this.changed();
  }

  private syncLayers(): void {
    const L = this.layers;
    if (this.figures) this.figures.mesh.visible = L.lines;
    const earth = !this.world;
    this.satellites.points.visible = L.satellites && earth;
    if (L.satellites && earth) void this.satellites.load().then(() => this.changeFns.forEach((f) => f()));
    this.meteors.streaks.visible = L.meteors && earth;
    this.grid.bounds.visible = L.bounds;
    this.grid.altaz.visible = L.altaz;
    this.grid.equatorial.visible = L.equatorial;
    this.grid.equator.visible = L.equatorial;
    this.grid.ecliptic.visible = L.ecliptic;
    this.grid.meridian.visible = L.meridian;
    this.grid.galactic.visible = L.galactic;
    this.dso.group.visible = L.deepsky;
    this.dome.mesh.visible = L.atmosphere && earth;
    this.landscape.mesh.visible = L.ground && earth;
    this.terrain.mesh.visible = L.ground && !earth;
    this.dust.mesh.visible = L.atmosphere && this.world?.world === 'Mars';
  }

  private save(): void {
    try {
      const { site, name, bortle } = this.own ?? { site: this.site, name: this.siteName, bortle: this.bortle };
      const s: Saved = { city: name, lat: site.latDeg, lon: site.lonDeg, h: site.heightM, bortle, layers: this.layers, projection: this.look.projection, landscape: this.landscapeChoice, v: 2 };
      localStorage.setItem(STORE_KEY, JSON.stringify(s));
    } catch {
      /* storage blocked */
    }
  }

  private restore(): void {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Saved | null;
      if (!s) return;
      if (typeof s.lat === 'number' && typeof s.lon === 'number') {
        this.site = { latDeg: s.lat, lonDeg: s.lon, heightM: s.h ?? 0 };
        this.siteName = s.city ?? CITIES[0].name;
      }
      if (typeof s.bortle === 'number') this.bortle = s.bortle;
      if (s.layers) Object.assign(this.layers, s.layers, s.v === 2 ? null : { art: true });
      if (s.projection && PROJECTIONS.includes(s.projection)) this.look.setProjection(s.projection);
      if (s.landscape && LANDSCAPES.some((l) => l.id === s.landscape)) this.landscapeChoice = s.landscape;
    } catch {
      /* ignore */
    }
  }

  // ---- Enter / leave ---------------------------------------------------------------------

  enter(at?: SurfaceArrival): void {
    if (this.activeFlag) return;
    this.activeFlag = true;
    this.look.enabled = true;
    // The real sky of this moment, and it goes on as the real one does.
    const time = this.engine.time;
    this.clockBefore = { paused: time.paused, rate: time.rate };
    if (at?.jd !== undefined) time.setJd(at.jd);
    else time.setNow();
    const w = worldSite(at?.world);
    if (w) {
      this.activeFlag = false; // its ground is in already
      void this.goWorld(w.id, at?.jd !== undefined);
      this.activeFlag = true;
    }
    if (at?.target?.kind === 'sat') this.setLayer('satellites', true);
    time.paused = false;
    time.setRate(1 / SECONDS_PER_DAY);
    this.applyLandscape();
    this.firstShadows();
    // Start facing the brightest thing worth seeing: the Moon if up at night, otherwise south-ish.
    this.update(this.frameCtx());
    const s = this.sky;
    if (s) {
      let alt = 26;
      const pick = (['Moon', 'Jupiter', 'Venus', 'Saturn', 'Mars'] as const).find((id) => s.bodies[id].alt > 8 && s.bodies[id].alt < 70);
      if (pick) {
        this.look.az = s.bodies[pick].az;
        // The horizon in the picture too: it says which way is up.
        alt = Math.min(45, Math.max(24, s.bodies[pick].alt));
      } else {
        this.look.az = this.site.latDeg >= 0 ? 180 : 0;
      }
      // Landing: from the horizon the eyes lift to the sky.
      this.look.alt = 5;
      this.look.fov = 100;
      const seen = at?.target ? this.dirOf(at.target) : null;
      const dir = at?.look ? fromAltAz(at.look.alt, at.look.az) : seen;
      if (w && !seen) this.selected = { kind: 'place' };
      if (at && dir) {
        this.look.az = altAz(dir).az;
        if (seen && at.target) this.selected = at.target;
        this.tracking = !at.look && at.target?.kind === 'body';
        this.look.lookAt(dir, at.fov, 1.5);
      } else if (w) {
        this.look.az = w.look.az;
        this.look.lookAt(fromAltAz(w.look.alt, w.look.az), w.look.fov, 1.5);
      } else this.look.lookAt(fromAltAz(alt, this.look.az), 75, 1.5);
    }
    this.engine.setView(this.scene, this.camera);
    this.fns.forEach((f) => f(true));
  }

  private clockBefore: { paused: boolean; rate: number } | null = null;

  leave(): void {
    if (!this.activeFlag) return;
    this.activeFlag = false;
    if (this.clockBefore) {
      this.engine.time.paused = this.clockBefore.paused;
      this.engine.time.setRate(this.clockBefore.rate);
      this.clockBefore = null;
    }
    this.look.enabled = false;
    this.selected = null;
    this.tracking = false;
    this.setMount('altaz');
    this.fns.forEach((f) => f(false));
    this.exitHandler?.();
  }

  private frameCtx(): FrameContext {
    return {
      time: this.engine.time,
      camera: this.camera,
      cameraPosition: this.camera.position,
      viewportHeight: this.engine.canvas.height,
      pixelRatio: this.engine.renderer.getPixelRatio(),
    };
  }

  // ---- Selection -------------------------------------------------------------------------

  /** Equatorial mount on / off; `lockEqj` pins the view to a J2000 direction. */
  setMount(mode: 'altaz' | 'equatorial', lockEqj: Vec3 | null = null): void {
    this.mount = mode;
    this.skyLock = mode === 'equatorial' ? lockEqj : null;
    this.changeFns.forEach((f) => f());
  }

  select(t: SurfaceTarget | null, opts: { look?: boolean; track?: boolean; fov?: number } = {}): void {
    this.selected = t;
    this.tracking = !!(t && opts.track);
    if (t && opts.look) {
      const d = this.dirOf(t);
      if (d) this.look.lookAt(d, opts.fov);
    }
    this.changeFns.forEach((f) => f());
  }

  /** Current view-frame direction of a target (refracted when the atmosphere is on). */
  dirOf(t: SurfaceTarget): Vec3 | null {
    const s = this.sky;
    if (!s || t.kind === 'place') return null;
    if (t.kind === 'body') return this.air ? s.bodies[t.id].dir : s.bodies[t.id].geomDir;
    if (t.kind === 'dso') {
      const v = this.dso.dirOf(t.id, s.eqjToView);
      return v && this.air ? refract(v) : v;
    }
    if (t.kind === 'sat') return this.satellites.get(t.id)?.dir ?? null;
    if (t.kind === 'gaia') {
      const tier = this.faint.get(t.tier);
      if (!tier) return null;
      const v = mulMat3Vec(s.eqjToView, [tier.dir[t.i * 3], tier.dir[t.i * 3 + 1], tier.dir[t.i * 3 + 2]]);
      return this.air ? refract(v) : v;
    }
    if (t.kind === 'shower') {
      const sh = SHOWERS.find((x) => x.id === t.id);
      if (!sh) return null;
      const v = mulMat3Vec(s.eqjToView, Meteors.radiant(sh));
      return this.air ? refract(v) : v;
    }
    if (!this.stars) return null;
    const v = mulMat3Vec(s.eqjToView, this.stars.dirEqj(t.i));
    return this.air ? refract(v) : v;
  }

  /** Nearest visible body or star to a CSS pixel, within `maxPx`. */
  pick(x: number, y: number, maxPx = 14): SurfaceTarget | null {
    const s = this.sky;
    if (!s) return null;
    const ray = this.look.dirAt(x, y);
    const radPerPx = this.look.radPerPx;
    let best: SurfaceTarget | null = null;
    let bestPx = maxPx;
    const consider = (t: SurfaceTarget, d: Vec3, extraPx = 0) => {
      const ang = Math.acos(Math.min(1, (ray.x * d[0] + ray.y * d[1] + ray.z * d[2]) / Math.hypot(d[0], d[1], d[2])));
      const px = ang / radPerPx - extraPx;
      if (px < bestPx) {
        bestPx = px;
        best = t;
      }
    };
    for (const id of Object.keys(s.bodies) as SkyBodyId[]) {
      if (id === s.home || (id === 'Sun' && !this.world)) continue;
      const b = s.bodies[id];
      if (this.world ? this.behindGround(b.geomDir) : this.layers.ground && b.alt < -1) continue;
      consider({ kind: 'body', id }, this.air ? b.dir : b.geomDir, b.radius / radPerPx + 4);
    }
    if (this.layers.satellites && !this.world) {
      for (const sat of this.satellites.sats) {
        if (!sat.up || !sat.lit || sat.mag > this.limit + 1) continue;
        consider({ kind: 'sat', id: sat.norad }, sat.dir, 2);
      }
    }
    if (this.layers.meteors && !this.world) {
      for (const a of this.meteors.active) {
        const v = mulMat3Vec(s.eqjToView, Meteors.radiant(a.s));
        if (this.layers.ground && v[1] < 0) continue;
        consider({ kind: 'shower', id: a.s.id }, this.air ? refract(v) : v, 0);
      }
    }
    if (this.layers.deepsky) {
      for (const it of this.dso.items) {
        if (it.vis < 0.08) continue;
        const v = mulMat3Vec(s.eqjToView, [it.c.x, it.c.y, it.c.z]);
        if (this.world ? this.behindGround(v) : this.layers.ground && v[1] < -0.01) continue;
        // A bit of leeway beyond the object's size; stars and planets win close calls.
        consider({ kind: 'dso', id: it.obj.id }, this.air ? refract(v) : v, Math.max(2, Math.min((this.dso.radiusDeg(it) * DEG) / radPerPx * 0.7, 160) - 4));
      }
    }
    // Gaia's faint stars, when zoomed in far enough to see them (ordered by G, so stop a little past the limit).
    if (this.limit > 8) {
      const lim = this.limit + 0.3;
      for (const tier of this.faint.tiers) {
        for (let i = 0; i < tier.count; i++) {
          const m = tier.vmag[i];
          if (m > lim + 0.6) break;
          if (m > lim) continue;
          const v = mulMat3Vec(s.eqjToView, [tier.dir[i * 3], tier.dir[i * 3 + 1], tier.dir[i * 3 + 2]]);
          if (this.world ? this.behindGround(v) : this.layers.ground && v[1] < -0.01) continue;
          consider({ kind: 'gaia', tier: tier.id, i }, v, 0);
        }
      }
    }
    const st = this.stars;
    if (st) {
      const lim = this.limit + 0.3;
      for (let i = 0; i < st.count; i++) {
        if (st.data[i * STAR_STRIDE + 2] > lim) break; // sorted by magnitude
        const v = mulMat3Vec(s.eqjToView, st.dirEqj(i));
        if (this.world ? this.behindGround(v) : this.layers.ground && v[1] < -0.01) continue;
        // Brighter stars win close calls.
        consider({ kind: 'star', i }, v, Math.max(0, 3 - st.data[i * STAR_STRIDE + 2]));
      }
    }
    return best;
  }

  /** Screen position (CSS px) of a view-frame direction, or null when behind the camera. */
  project(d: Vec3, out = new Vector3()): Vector3 | null {
    if (!projectNdc(this.look.projection, this.camera, out.set(d[0], d[1], d[2]), out)) return null;
    const el = this.engine.canvas;
    out.set(((out.x + 1) / 2) * el.clientWidth, ((1 - out.y) / 2) * el.clientHeight, 0);
    return out;
  }

  // ---- Frame ------------------------------------------------------------------------------

  update(ctx: FrameContext): void {
    if (!this.activeFlag) return;
    const cam = this.camera;
    const main = this.engine.camera;
    if (cam.aspect !== main.aspect) {
      cam.aspect = main.aspect;
      cam.updateProjectionMatrix();
    }
    const time = ctx.time;
    // Sky positions: every frame when the clock runs (cheap), at least every 2 s when paused.
    const now = performance.now();
    if (time.jd !== this.lastJd || now - this.lastSkyMs > 2000) {
      this.lastJd = time.jd;
      this.lastSkyMs = now;
      this.sky = this.world ? computeWorldSky(this.world.world, time.date, this.site) : computeSky(time.date, this.site);
      this.stars?.setEpoch((time.jd - JD_J2000) / DAYS_PER_JULIAN_YEAR);
    }
    const sky = this.sky!;
    // Mount: the pole as screen-up; a sky lock follows the stars (a drag or zoom moves the lock).
    const phi = this.site.latDeg * DEG;
    if (this.mount === 'equatorial') this.look.up.set(0, Math.sin(phi), -Math.cos(phi)); // the pole of the world stood on
    else this.look.up.set(0, 1, 0);
    if (this.skyLock && !this.tracking) {
      const m = sky.eqjToView;
      if (this.look.interacting) {
        // Back to J2000: the transpose of the rotation.
        const d = fromAltAz(this.look.alt, this.look.az);
        this.skyLock = [m[0] * d[0] + m[3] * d[1] + m[6] * d[2], m[1] * d[0] + m[4] * d[1] + m[7] * d[2], m[2] * d[0] + m[5] * d[1] + m[8] * d[2]];
      } else this.look.snap(mulMat3Vec(m, this.skyLock));
    }
    if (this.tracking && this.selected) {
      const d = this.dirOf(this.selected);
      if (d) this.look.retarget(d);
    }
    this.look.update(time.delta);
    // Wider projections show what a perspective frustum would cull.
    if (this.look.projection !== 'perspective') this.scene.traverse(noCull);

    const atm = this.air;
    const sun = sky.bodies.Sun;
    const moon = sky.bodies.Moon;
    const pxPerRad = 1 / this.look.radPerPx;
    const pr = this.engine.renderer.getPixelRatio();

    // Always night: no sunlight in the sky. A lunar eclipse dims the Moon and its light.
    const moonVis = this.world ? 1 : earthShadow(sky).sunVis;
    this.moonShadow = 1 - moonVis;
    // Eye adaptation from the zenith brightness of the moonlit sky.
    const moonE = SUN_E * moonLightFactor(moon.phase) * Math.max(moonVis, 1e-3) * (moon.alt > -2 ? 1 : 0);
    const zen: Vec3 = [0, 1, 0];
    const Lmoon = moon.alt > -2 ? luminance(skyRadiance(zen, moon.geomDir, this.site.heightM)) * moonE : 0;
    const Ladapt = Math.max(Lmoon, L_FLOOR);
    const k = this.tune.key / (Math.pow(Ladapt, this.tune.p) * Math.pow(L_DAY, 1 - this.tune.p));

    const lp = Math.pow((this.bortle - 1) / 8, 1.6);
    const du = this.dome.uniforms;
    du.uSun.value.set(sun.geomDir[0], sun.geomDir[1], sun.geomDir[2]);
    du.uMoon.value.set(moon.geomDir[0], moon.geomDir[1], moon.geomDir[2]);
    du.uHeight.value = Math.min(this.site.heightM, 5000);
    du.uSunE.value = 0;
    du.uMieK.value = 1;
    du.uMoonE.value = moonE;
    du.uK.value = k;
    du.uNight.value.set(0.0018 + 0.004 * lp, 0.003 + 0.007 * lp, 0.0075 + 0.014 * lp);
    du.uGlow.value.set(0.002 + 0.006 * lp, 0.0042 + 0.012 * lp, 0.0105 + 0.024 * lp);
    du.uNightK.value = 1;

    // What the eye can see (a dark night: the Sun well below the horizon). Zooming in acts like
    // binoculars, then a small telescope: a magnitude deeper for each 2.5× narrower field (1°: ≈ +4.4).
    const zoomGain = Math.max(0, 2.5 * Math.log10(60 / this.look.fov));
    const mars = this.world?.world === 'Mars' && this.layers.atmosphere;
    const naked = atm ? limitingMagnitude(-30, this.bortle, moon.alt, moon.phase * moonVis) : mars ? limitingMagnitude(sun.alt, 2, -90, 0) : 7.6;
    // Zoomed in, the view reaches past the catalogue's V = 8 into Gaia's stars (to about 11.5).
    this.limit = Math.min(11.6, naked + zoomGain);
    if (this.stars) this.faint.want(this.limit);

    const eq = sky.eqjToView;
    // The Milky Way's glow: only under a dark sky (fades out by a naked-eye limit of ≈ 4.8).
    const mwDark = Math.min(1, Math.max(0, (naked - 4.8) / 2.6));
    const mwu = this.milkyWay.uniforms;
    // Zoomed in, the glow resolves into the catalogue's stars (and the panorama's texels would show).
    const mwZoom = Math.min(1, Math.max(0, (this.look.fov - 8) / 17));
    // Under a bright city sky it stays a faint silhouette behind the stars (never quite gone), so the
    // band's place in the sky still reads; a dark site brings it up in full.
    // The Moon's sunlit ground: a brighter picture, a fainter Milky Way.
    const day = this.world ? Math.min(1, Math.max(0, (sun.alt + 1) / 4)) : 0;
    mwu.uK.value = (atm ? Math.max(mwDark * mwDark, 0.3) : mars ? mwDark * mwDark : 1 - 0.55 * day) * this.tune.mw * mwZoom;
    toThree(mul3(eq, GAL_TO_EQJ), mwu.uViewToGal.value);
    mwu.uViewToGal.value.transpose();
    this.milkyWay.mesh.visible = !!mwu.uMap.value && mwu.uK.value > 0.002;
    this.dso.update({
      eq: eq,
      limit: this.limit,
      fovDeg: this.look.fov,
      radPerPx: this.look.radPerPx,
      atm,
      ground: this.layers.ground,
      gain: 1,
    });
    if (this.stars) {
      const u = this.stars.uniforms;
      toThree(eq, u.uEq.value);
      u.uLimit.value = this.limit;
      u.uExtK.value = atm ? 0.22 : 0;
      u.uRefract.value = atm ? 1 : 0;
      u.uPixelRatio.value = pr;
      u.uGround.value = this.layers.ground ? 1 : 0;
      u.uTime.value = time.elapsed;
      u.uScintill.value = atm ? 1 : 0;
    }
    const pu = this.bodies.pointUniforms;
    pu.uLimit.value = this.limit;
    pu.uExtK.value = atm ? 0.22 : 0;
    pu.uPixelRatio.value = pr;
    pu.uGround.value = this.layers.ground ? 1 : 0;
    pu.uTime.value = time.elapsed;
    pu.uScintill.value = atm ? 0.4 : 0;
    pu.uSpikes.value = 0;

    // Surfaces lit by the Sun shown in the same units as the sky: radiance = E·albedo·cos i / π.
    // The Moon's map averages ≈ 0.15 in linear units for a true mean albedo of 0.12.
    const kSun = (atm ? k : KEY * 40) * SUN_E / Math.PI;
    this.bodies.update(sky, pxPerRad, {
      // The Earth's sky is always the night's; elsewhere the Sun shines.
      sunI: this.world ? (mars ? 14 : 40) : 0,
      sunGlow: this.world ? (mars ? 0.5 : 1) : 0,
      corona: 0,
      moonGlare: atm ? moon.phase ** 1.2 * moonVis : 0,
      moonBright: Math.min(3.4, kSun * (0.12 / 0.15)),
      planetBright: (id) => (id === 'Earth' && this.world?.world === 'Moon') || id === 'Moon' ? 1.5 : Math.min(3, (kSun * 0.4) / Math.max(0.3, sky.bodies[id].distKm > 0 ? helioAu(sky, id) ** 2 : 1)),
      ground: this.layers.ground,
    });
    if (this.world) this.updateWorld(sky);

    // Ground (albedo ≈ 0.1): moonlight and the night glow of the place.
    const diffuse = (2.2 * Lmoon) / SUN_E;
    const amb = (atm ? k : 0) * SUN_E * 0.05 / Math.PI * diffuse + 0.003 + 0.008 * lp;
    const gu = this.landscape.uniforms;
    gu.uAmbient.value.setScalar(Math.min(0.6, amb * 0.85));
    gu.uHaze.value.set(
      Math.min(1, du.uNight.value.x + du.uGlow.value.x),
      Math.min(1, du.uNight.value.y + du.uGlow.value.y),
      Math.min(1, du.uNight.value.z + du.uGlow.value.z),
    );

    // Lines follow the sky.
    this.updateFigures(time.delta, eq, atm, pr);
    toThree(eq, this.art.uniforms.uEq.value);
    if (this.layers.satellites && !this.world && this.satellites.sats.length) {
      this.satellites.update(sky.date, time.jdTdb, this.site, eq, this.limit);
      const su = this.satellites.uniforms;
      su.uPixelRatio.value = pr;
      su.uGround.value = this.layers.ground ? 1 : 0;
    }
    if (this.layers.meteors && !this.world) {
      toThree(eq, this.meteors.streaks.material.uniforms.uEq.value);
      this.meteors.update(sky.date, time.simDelta * 24, time.delta, eq, this.limit, this.look.radPerPx);
    }
    this.art.uniforms.uRefract.value = atm ? 1 : 0;
    toThree(eq, this.grid.bounds.uniforms.uFrame.value);
    toThree(eq, this.grid.equatorial.uniforms.uFrame.value);
    toThree(eq, this.grid.equator.uniforms.uFrame.value);
    toThree(mul3(eq, ECL_TO_EQJ), this.grid.ecliptic.uniforms.uFrame.value);
    toThree(mul3(eq, GAL_TO_EQJ), this.grid.galactic.uniforms.uFrame.value);
    for (const l of [this.grid.bounds, this.grid.equatorial, this.grid.equator, this.grid.ecliptic, this.grid.galactic]) {
      l.uniforms.uRefract.value = atm ? 1 : 0;
    }
    this.grid.bounds.uniforms.uOpacity.value = 0.4;
  }

  private readonly sunDir = new Vector3();

  /** The ground's light: sunshine, what the sky and the lit ground send into the shadows, the Earth over the Moon. */
  private updateWorld(sky: SkyState): void {
    const u = this.terrain.uniforms;
    const sun = sky.bodies.Sun;
    const e = sky.bodies.Earth;
    this.sunDir.set(...sun.geomDir);
    this.dust.mesh.material.uniforms.uSun.value.copy(this.sunDir);
    const mix = (a: number, b: number, k: number) => a + (b - a) * k;
    const ease = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    if (sky.home === 'Moon') {
      // The eye opens as the light goes: a low Sun is shown less dark than it is, Earthlight as the eye finds it.
      const day = ease(-1.5, 1.5, sun.alt);
      const high = Math.sin(Math.max(sun.alt, 0) * DEG);
      u.uGain.value = 2.9 * mix(1.75, 0.68, Math.sqrt(high));
      u.uSunI.value = 1;
      const f = 0.012 * day + 0.004;
      u.uFill.value.set(f, f, f * 1.05);
      const k = 0.05 * e.phase * (1 - day * 0.9) * (e.alt > -1 ? 1 : 0);
      u.uEarth.value.set(...e.geomDir);
      u.uEarthI.value.set(k * 0.8, k * 0.95, k * 1.25);
    } else {
      const day = ease(-11, 5, sun.alt);
      const high = Math.sin(Math.max(sun.alt, 0) * DEG);
      u.uGain.value = 2.1 * mix(1.35, 0.95, high) * (this.world?.exposure ?? 1);
      // Through the dust: reddened and dimmed the lower it stands.
      u.uSunI.value = 1.15 * Math.exp(-0.16 / Math.max(high, 0.06));
      const f = 0.012 + 0.27 * day * day * mix(0.45, 1, Math.sqrt(high));
      u.uFill.value.set(f, f * 0.8, f * 0.64);
      u.uEarthI.value.setScalar(0);
    }
    if (this.layers.ground) this.terrain.update(this.camera, this.look.az, this.look.alt, this.look.fov, this.sunDir);
  }

  /** Constellation figures and pictures: the one looked at eases forward, the others rest behind. */
  private updateFigures(dt: number, eq: Mat3, atm: boolean, pr: number): void {
    const fig = this.figures;
    if (!fig) return;
    toThree(eq, fig.uniforms.uFrame.value);
    fig.uniforms.uRefract.value = atm ? 1 : 0;
    fig.uniforms.uPixelRatio.value = pr;
    this.engine.renderer.getDrawingBufferSize(fig.uniforms.uRes.value);
    const L = this.layers;
    const focus = L.lines || L.art ? this.focusCon : null;
    if (focus && L.art) void this.art.want(focus);
    const step = 1 - Math.exp(-Math.min(dt, 0.1) * 7);
    // Zoomed in past the figure, its picture steps back from the stars.
    const near = Math.min(1, Math.max(0, (this.look.fov - 6) / 20));
    this.constellations.forEach((c, i) => {
      const w0 = this.conWeight.get(c.id) ?? 0;
      const w = w0 + ((c.id === focus ? 1 : 0) - w0) * step;
      this.conWeight.set(c.id, w);
      fig.setWeight(i, w);
      this.art.setOpacity(c.id, L.art ? near * 0.42 * w : 0);
    });
  }

  private heldUntil = 0;

  /** Keep one constellation forward for a while (chosen from the list), whatever is under the cursor. */
  holdFocus(id: string): void {
    this.focusCon = id;
    this.heldUntil = performance.now() + 6000;
  }

  /** Bring a constellation forward unless a chosen one is being held. */
  suggestFocus(id: string | null): void {
    if (performance.now() > this.heldUntil) this.focusCon = id;
  }

  /** The constellation (IAU symbol) under a CSS pixel, or at the centre of the view. */
  constellationUnder(x: number, y: number): string | null {
    const m = this.sky?.eqjToView;
    if (!m) return null;
    const d = this.look.dirAt(x, y);
    if (this.behindGround([d.x, d.y, d.z])) return null;
    const e = [m[0] * d.x + m[3] * d.y + m[6] * d.z, m[1] * d.x + m[4] * d.y + m[7] * d.z, m[2] * d.x + m[5] * d.y + m[8] * d.z];
    const ra = (Math.atan2(e[1], e[0]) / DEG / 15 + 24) % 24;
    return constellationAt(ra, Math.asin(Math.max(-1, Math.min(1, e[2]))) / DEG);
  }
}
