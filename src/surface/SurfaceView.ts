import { BufferAttribute, BufferGeometry, Matrix3, PerspectiveCamera, Scene, Vector3 } from 'three';
import type { Engine } from '../core/Engine';
import type { Loader } from '../core/Loader';
import type { FrameContext, Updatable } from '../core/types';
import { DAYS_PER_JULIAN_YEAR, JD_J2000 } from '../config/astro';
import {
  computeSky,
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
import { luminance, moonLightFactor, skyRadiance, transmittance } from './atmosphere';
import { CITIES, DEFAULT_CITY, type City } from './cities';
import { DeepSkyLayer } from './DeepSkyLayer';
import { Ground } from './Ground';
import { MilkyWayBand } from './MilkyWayBand';
import { LessonLayers } from './LessonLayers';
import { LookControls } from './LookControls';
import { SkyDome } from './SkyDome';
import { circlePoints, gridPoints, pushRaDecSegment, SkyLines } from './SkyLines';
import { earthShadow, SolarBodies } from './SolarBodies';
import { discOverlap } from './events';
import { StarLayer, STAR_STRIDE } from './StarLayer';

/**
 * The surface view ("Yüzey"): the sky from one place on Earth at the simulation's moment. Its own
 * scene and camera, entered from the Solar System view like the galaxy view; the simulation clock
 * (engine.time) is shared, so time runs on in both. Positions come from astronomy-engine (astro.ts),
 * never from the solar scene (whose cinematic scale would make the Moon and planets the wrong size).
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

export type SurfaceTarget = { kind: 'body'; id: SkyBodyId } | { kind: 'star'; i: number } | { kind: 'dso'; id: string };

export interface SurfaceLayers {
  lines: boolean;
  names: boolean;
  bounds: boolean;
  altaz: boolean;
  equatorial: boolean;
  ecliptic: boolean;
  meridian: boolean;
  galactic: boolean;
  deepsky: boolean;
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

interface Saved {
  city?: string;
  lat?: number;
  lon?: number;
  h?: number;
  bortle?: number;
  layers?: Partial<SurfaceLayers>;
}

export class SurfaceView implements Updatable {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(70, 1, 0.05, 200);
  readonly look: LookControls;
  readonly layers: SurfaceLayers = {
    lines: true,
    names: true,
    bounds: false,
    altaz: false,
    equatorial: false,
    ecliptic: false,
    meridian: false,
    galactic: false,
    deepsky: true,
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
  tune = { key: KEY, p: ADAPT_P, mw: 1.0 };
  /** 0 at night … 1 in daylight (fades figures and names). */
  dayness = 0;
  /** Fraction of the Sun hidden by the Moon, and how deep the Moon's centre is in Earth's shadow (0…1). */
  eclipsed = 0;
  moonShadow = 0;
  /** Looking at the Sun through a filter (set each frame). */
  solarFilter = false;
  /**
   * Equatorial mount: screen-up is the celestial pole, and with `skyLock` the camera stays on one
   * J2000 direction, so stars stand still while the clock races (a planet's loop, the Moon's month).
   */
  mount: 'altaz' | 'equatorial' = 'altaz';
  skyLock: Vec3 | null = null;

  private activeFlag = false;
  private loading: Promise<void> | null = null;
  private readonly dome = new SkyDome();
  private readonly ground = new Ground();
  private readonly milkyWay = new MilkyWayBand();
  /** Nebulae, galaxies and clusters (glow and pictures). */
  readonly dso: DeepSkyLayer;
  /** What the lessons draw (trails, analemma, planet paths, the pole's circle). */
  readonly lessons = new LessonLayers();
  private readonly bodies: SolarBodies;
  private readonly grid: Record<'lines' | 'bounds' | 'altaz' | 'equatorial' | 'ecliptic' | 'meridian' | 'galactic' | 'equator', SkyLines>;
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
    this.scene.add(this.milkyWay.mesh, this.dso.group, this.dome.mesh, this.bodies.group, this.lessons.group, this.ground.mesh, this.camera);
    void loader
      .load('textures/surface/milkyway-eso-4k.jpg', { wrapRepeatS: true })
      .then((t) => this.milkyWay.setTexture(t))
      .catch(() => undefined);
    const eqGrid = new SkyLines(gridPoints(15, 15), 0x3f6d9a, 0.35);
    const altGrid = new SkyLines(gridPoints(10, 15), 0x5b8f5b, 0.35);
    altGrid.uniforms.uRefract.value = 0;
    toThree(HOR_GRID, altGrid.uniforms.uFrame.value);
    const meridian = new SkyLines(circlePoints(), 0x9fb46a, 0.45, false);
    toThree(MERIDIAN, meridian.uniforms.uFrame.value);
    this.grid = {
      lines: new SkyLines([], 0x6f9ad6, 0.6),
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
      this.lessons.initTrails(this.stars);
      for (const [i, name, designation, hip, distPc, spect, con] of meta.meta) this.starMeta.set(i, { i, name, designation, hip, distPc, spect, con });
      this.constellations = cons;
      const lines: number[] = [];
      const bounds: number[] = [];
      for (const c of cons) {
        for (const l of c.lines) for (let k = 1; k < l.length; k++) pushRaDecSegment(lines, l[k - 1][0], l[k - 1][1], l[k][0], l[k][1], 3);
        for (const ring of c.bounds) for (let k = 1; k < ring.length; k++) pushRaDecSegment(bounds, ring[k - 1][0], ring[k - 1][1], ring[k][0], ring[k][1], 1);
      }
      this.setPoints(this.grid.lines, lines);
      this.setPoints(this.grid.bounds, bounds);
      await this.engine.postfx.uploadTextures(this.scene);
    })();
    return this.loading;
  }

  private setPoints(l: SkyLines, pts: number[]): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
    l.lines.geometry.dispose();
    l.lines.geometry = g;
  }

  // ---- Site and settings -----------------------------------------------------------------

  setCity(c: City): void {
    this.site = { latDeg: c.lat, lonDeg: c.lon, heightM: c.h };
    this.siteName = c.name;
    this.bortle = c.bortle;
    this.lastJd = Number.NaN;
    this.changed();
  }

  setSite(lat: number, lon: number, name: string, heightM = 0): void {
    this.site = { latDeg: Math.max(-90, Math.min(90, lat)), lonDeg: ((((lon + 180) % 360) + 360) % 360) - 180, heightM };
    this.siteName = name;
    this.lastJd = Number.NaN;
    this.changed();
  }

  setBortle(b: number): void {
    this.bortle = Math.max(1, Math.min(9, Math.round(b)));
    this.changed();
  }

  setLayer(k: keyof SurfaceLayers, v: boolean): void {
    this.layers[k] = v;
    this.syncLayers();
    this.changed();
  }

  private syncLayers(): void {
    const L = this.layers;
    this.grid.lines.visible = L.lines;
    this.grid.bounds.visible = L.bounds;
    this.grid.altaz.visible = L.altaz;
    this.grid.equatorial.visible = L.equatorial;
    this.grid.equator.visible = L.equatorial;
    this.grid.ecliptic.visible = L.ecliptic;
    this.grid.meridian.visible = L.meridian;
    this.grid.galactic.visible = L.galactic;
    this.dso.group.visible = L.deepsky;
    this.dome.mesh.visible = L.atmosphere;
    this.ground.mesh.visible = L.ground;
  }

  private save(): void {
    try {
      const s: Saved = { city: this.siteName, lat: this.site.latDeg, lon: this.site.lonDeg, h: this.site.heightM, bortle: this.bortle, layers: this.layers };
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
      if (s.layers) Object.assign(this.layers, s.layers);
    } catch {
      /* ignore */
    }
  }

  // ---- Enter / leave ---------------------------------------------------------------------

  enter(): void {
    if (this.activeFlag) return;
    this.activeFlag = true;
    this.look.enabled = true;
    // Start facing the brightest thing worth seeing: the Moon if up at night, otherwise south-ish.
    this.update(this.frameCtx());
    const s = this.sky;
    if (s) {
      const pick = (['Moon', 'Jupiter', 'Venus', 'Saturn', 'Mars'] as const).find((id) => s.bodies[id].alt > 8 && s.bodies[id].alt < 70);
      if (pick && s.bodies.Sun.alt < -6) {
        this.look.az = s.bodies[pick].az;
        this.look.alt = Math.min(45, s.bodies[pick].alt + 10);
      } else if (s.bodies.Sun.alt > 0) {
        // Day: look away from the Sun (no glare), up a little.
        this.look.az = (s.bodies.Sun.az + 180) % 360;
        this.look.alt = 25;
      } else {
        this.look.az = this.site.latDeg >= 0 ? 180 : 0;
        this.look.alt = 30;
      }
      this.look.fov = 75;
    }
    this.engine.setView(this.scene, this.camera);
    this.fns.forEach((f) => f(true));
  }

  leave(): void {
    if (!this.activeFlag) return;
    this.activeFlag = false;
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
    if (!s) return null;
    if (t.kind === 'body') return this.layers.atmosphere ? s.bodies[t.id].dir : s.bodies[t.id].geomDir;
    if (t.kind === 'dso') {
      const v = this.dso.dirOf(t.id, s.eqjToView);
      return v && this.layers.atmosphere ? refract(v) : v;
    }
    if (!this.stars) return null;
    const v = mulMat3Vec(s.eqjToView, this.stars.dirEqj(t.i));
    return this.layers.atmosphere ? refract(v) : v;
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
      const b = s.bodies[id];
      if (this.layers.ground && b.alt < -1) continue;
      consider({ kind: 'body', id }, this.layers.atmosphere ? b.dir : b.geomDir, b.radius / radPerPx + 4);
    }
    if (this.layers.deepsky) {
      for (const it of this.dso.items) {
        if (it.vis < 0.08) continue;
        const v = mulMat3Vec(s.eqjToView, [it.c.x, it.c.y, it.c.z]);
        if (this.layers.ground && v[1] < -0.01) continue;
        // A bit of leeway beyond the object's size; stars and planets win close calls.
        consider({ kind: 'dso', id: it.obj.id }, this.layers.atmosphere ? refract(v) : v, Math.max(2, Math.min((this.dso.radiusDeg(it) * DEG) / radPerPx * 0.7, 160) - 4));
      }
    }
    const st = this.stars;
    if (st) {
      const lim = this.limit + 0.3;
      for (let i = 0; i < st.count; i++) {
        if (st.data[i * STAR_STRIDE + 2] > lim) break; // sorted by magnitude
        const v = mulMat3Vec(s.eqjToView, st.dirEqj(i));
        if (this.layers.ground && v[1] < -0.01) continue;
        // Brighter stars win close calls.
        consider({ kind: 'star', i }, v, Math.max(0, 3 - st.data[i * STAR_STRIDE + 2]));
      }
    }
    return best;
  }

  /** Screen position (CSS px) of a view-frame direction, or null when behind the camera. */
  project(d: Vec3, out = new Vector3()): Vector3 | null {
    out.set(d[0], d[1], d[2]).applyMatrix4(this.camera.matrixWorldInverse);
    if (out.z >= -1e-6) return null;
    out.applyMatrix4(this.camera.projectionMatrix);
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
      this.sky = computeSky(time.date, this.site);
      this.stars?.setEpoch((time.jd - JD_J2000) / DAYS_PER_JULIAN_YEAR);
    }
    const sky = this.sky!;
    // Mount: the pole as screen-up; a sky lock follows the stars (a drag or zoom moves the lock).
    const phi = this.site.latDeg * DEG;
    if (this.mount === 'equatorial') this.look.up.set(0, Math.sin(phi), -Math.cos(phi));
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

    const atm = this.layers.atmosphere;
    const sun = sky.bodies.Sun;
    const moon = sky.bodies.Moon;
    const pxPerRad = 1 / this.look.radPerPx;
    const pr = this.engine.renderer.getPixelRatio();

    // Solar eclipse: the part of the Sun still showing lights the sky. Lunar eclipse: the Moon dims.
    const sep = Math.acos(Math.min(1, sun.geomDir[0] * moon.geomDir[0] + sun.geomDir[1] * moon.geomDir[1] + sun.geomDir[2] * moon.geomDir[2]));
    this.eclipsed = discOverlap(sun.radius, moon.radius, sep);
    const sunLeft = Math.max(1 - this.eclipsed, 2e-6);
    const sunE = SUN_E * sunLeft;
    const moonVis = earthShadow(sky).sunVis;
    this.moonShadow = 1 - moonVis;
    // Eye adaptation from the zenith brightness of sunlit and moonlit sky.
    const moonE = SUN_E * moonLightFactor(moon.phase) * Math.max(moonVis, 1e-3) * (moon.alt > -2 ? 1 : 0);
    const zen: Vec3 = [0, 1, 0];
    const Lsun = sun.alt > -20 ? luminance(skyRadiance(zen, sun.geomDir, this.site.heightM)) * sunE : 0;
    const Lmoon = moon.alt > -2 ? luminance(skyRadiance(zen, moon.geomDir, this.site.heightM)) * moonE : 0;
    // The eye adapts to the bright part of the scene too: in twilight the horizon under the Sun is
    // a hundred times the zenith, so weigh it in (otherwise the afterglow burns out).
    const sunAzDir: Vec3 = [Math.sin(sun.az * DEG) * 0.995, 0.1, -Math.cos(sun.az * DEG) * 0.995];
    const Lhor = sun.alt > -18 && sun.alt < 10 ? luminance(skyRadiance(sunAzDir, sun.geomDir, this.site.heightM)) * sunE : 0;
    const Ladapt = Math.max(Lsun + Lmoon, 0.08 * Lhor, L_FLOOR);
    const k = this.tune.key / (Math.pow(Ladapt, this.tune.p) * Math.pow(L_DAY, 1 - this.tune.p));

    const lp = Math.pow((this.bortle - 1) / 8, 1.6);
    const du = this.dome.uniforms;
    du.uSun.value.set(sun.geomDir[0], sun.geomDir[1], sun.geomDir[2]);
    du.uMoon.value.set(moon.geomDir[0], moon.geomDir[1], moon.geomDir[2]);
    du.uHeight.value = Math.min(this.site.heightM, 5000);
    du.uSunE.value = sunE;
    // In an eclipse the air along the line of sight near the Sun lies in the Moon's shadow: no aureole.
    du.uMieK.value = sunLeft;
    du.uMoonE.value = moonE;
    // Solar filter: a big, uneclipsed Sun in view is looked at through a filter (as it must be):
    // the disc shows its limb darkening and spots of passing planets, the sky goes dark.
    const sunPx = sun.radius * pxPerRad;
    const camDir = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const sunOff = Math.acos(Math.min(1, camDir.x * sun.dir[0] + camDir.y * sun.dir[1] + camDir.z * sun.dir[2]));
    this.solarFilter = sunPx > 18 && sun.alt > -1 && this.eclipsed < 0.98 && sunOff < (this.look.fov * DEG) * 0.9;
    du.uK.value = this.solarFilter ? k * 0.002 : k;
    du.uNight.value.set(0.0025 + 0.012 * lp, 0.003 + 0.011 * lp, 0.006 + 0.01 * lp);
    du.uGlow.value.set(0.004 + 0.06 * lp, 0.004 + 0.045 * lp, 0.006 + 0.028 * lp);
    du.uNightK.value = 1;
    // The place's skyline and the towns round it, from its light pollution (seeded by its coordinates).
    const seed = Math.abs(Math.sin(this.site.latDeg * 12.9898 + this.site.lonDeg * 78.233) * 43758.5453) % 1;
    const city = Math.min(1, Math.max(0, (this.bortle - 4.5) / 4.5));
    const gu0 = this.ground.uniforms;
    gu0.uSeed.value = seed * 100;
    gu0.uCity.value = city;
    gu0.uTrees.value = this.bortle <= 6 ? 1 - city * 0.8 : 0.25;
    gu0.uNight.value = 1 - Math.min(1, Math.max(0, (sun.alt + 4) / 8));
    const domeK = this.bortle <= 2 ? 0 : 0.012 * Math.pow(this.bortle - 2, 1.3);
    du.uDomeAz.value.set(seed * 6.2832, seed * 6.2832 + 2.2, seed * 6.2832 + 4.1);
    du.uDomeK.value.set(domeK, this.bortle >= 5 ? domeK * 0.7 : domeK * 0.3, this.bortle >= 7 ? domeK * 0.8 : 0);

    // What the eye can see.
    const zoomGain = Math.max(0, 2.5 * Math.log10(60 / this.look.fov)) * 0.55;
    let naked = atm ? limitingMagnitude(sun.alt, this.bortle, moon.alt, moon.phase * moonVis) : 7.6;
    // The eclipsed Sun dims the sky by its uncovered fraction (2.5 mag per factor 10 of light, a bit less).
    if (atm && this.eclipsed > 0) naked = Math.min(limitingMagnitude(-30, this.bortle, -10, 0), naked + 2.5 * Math.log10(1 / sunLeft) * 0.85);
    this.limit = this.solarFilter ? -6 : Math.min(8.4, naked + zoomGain);

    const eq = sky.eqjToView;
    // The Milky Way's glow: only under a dark sky (fades out by a naked-eye limit of ≈ 4.8).
    const mwDark = Math.min(1, Math.max(0, (naked - 4.8) / 2.6));
    const mwu = this.milkyWay.uniforms;
    // Zoomed in, the glow resolves into the catalogue's stars (and the panorama's texels would show).
    const mwZoom = Math.min(1, Math.max(0, (this.look.fov - 8) / 17));
    mwu.uK.value = (atm ? mwDark * mwDark : 1) * this.tune.mw * mwZoom;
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
      gain: this.solarFilter ? 0 : 1,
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

    const dayness = Math.min(1, Math.max(0, (sun.alt + 6) / 12)) * Math.min(1, sunLeft * 4);
    // Surfaces lit by the Sun shown in the same units as the sky: radiance = E·albedo·cos i / π.
    // The Moon's map averages ≈ 0.15 in linear units for a true mean albedo of 0.12.
    const kSun = (atm ? k : KEY * 40) * SUN_E / Math.PI;
    this.bodies.update(sky, pxPerRad, {
      sunI: this.solarFilter ? 0.72 : 40, // under the bloom threshold: spots and transiting planets stay black
      // Aureole (sunlight scattered round the disc) goes with the uncovered Sun; the corona shows in totality.
      sunGlow: this.solarFilter ? 0 : sunLeft,
      corona: Math.max(0, Math.min(1, (this.eclipsed - 0.985) / 0.015)) * 1.6,
      moonBright: Math.min(3, kSun * (0.12 / 0.15)),
      planetBright: (id) => Math.min(3, (kSun * 0.4) / Math.max(0.3, sky.bodies[id].distKm > 0 ? helioAu(sky, id) ** 2 : 1)),
      ground: this.layers.ground,
    });
    this.bodies.sunMesh.quaternion.copy(cam.quaternion);

    // Ground (albedo ≈ 0.1): direct sunlight plus sky light, the same units as the sky; a little night glow.
    const sunTr = transmittance(sun.geomDir);
    const direct = Math.max(0, Math.sin(sun.alt * DEG)) * luminance(sunTr) * sunLeft;
    const diffuse = (2.2 * (Lsun + Lmoon)) / SUN_E;
    const amb = (atm ? k : 0) * SUN_E * 0.05 / Math.PI * (direct + diffuse) + 0.003 + 0.008 * lp;
    const horDir: Vec3 = [Math.cos((sun.az + 90) * DEG), 0.03, Math.sin((sun.az + 90) * DEG)];
    const haze = skyRadiance(horDir, sun.geomDir, this.site.heightM);
    const gu = this.ground.uniforms;
    gu.uAmbient.value.set(Math.min(0.6, amb * 0.9), Math.min(0.6, amb * 0.85), Math.min(0.6, amb * 0.6));
    const hk = atm && !this.solarFilter ? k * sunE * 0.6 : 0;
    gu.uHaze.value.set(
      Math.min(1, haze[0] * hk + du.uNight.value.x + du.uGlow.value.x),
      Math.min(1, haze[1] * hk + du.uNight.value.y + du.uGlow.value.y),
      Math.min(1, haze[2] * hk + du.uNight.value.z + du.uGlow.value.z),
    );
    gu.uPxPerRad.value = pxPerRad;

    this.lessons.update(eq, this.site.latDeg, atm);
    // Lines follow the sky.
    toThree(eq, this.grid.lines.uniforms.uFrame.value);
    toThree(eq, this.grid.bounds.uniforms.uFrame.value);
    toThree(eq, this.grid.equatorial.uniforms.uFrame.value);
    toThree(eq, this.grid.equator.uniforms.uFrame.value);
    toThree(mul3(eq, ECL_TO_EQJ), this.grid.ecliptic.uniforms.uFrame.value);
    toThree(mul3(eq, GAL_TO_EQJ), this.grid.galactic.uniforms.uFrame.value);
    for (const l of [this.grid.lines, this.grid.bounds, this.grid.equatorial, this.grid.equator, this.grid.ecliptic, this.grid.galactic]) {
      l.uniforms.uRefract.value = atm ? 1 : 0;
    }
    // Figures fade out in daylight.
    const night = 1 - dayness * (atm ? 0.97 : 0);
    this.dayness = atm ? dayness : 0;
    this.grid.lines.uniforms.uOpacity.value = 0.6 * night;
    this.grid.bounds.uniforms.uOpacity.value = 0.4 * night;
  }
}
