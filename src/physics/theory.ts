import { AstroTime, Body, GeoMoon, HelioVector, type Vector } from 'astronomy-engine';
import { Vector3 } from 'three';
import fitted from '../data/generated/orbits.json';
import { JD_J2000, KM_PER_AU, OBLIQUITY_J2000_DEG } from '../config/astro';
import { SeriesOrbit, type ElementRow, type OrbitModel, type OrbitalElements, type OsculatingElementsData } from './orbits';

/**
 * Where the planets and the Moon really are: astronomy-engine's theories (VSOP87 for the planets,
 * ELP for the Moon; about one arcminute), and orbits fitted to JPL Horizons for the rest.
 */

const DEG = Math.PI / 180;
const CE = Math.cos(OBLIQUITY_J2000_DEG * DEG);
const SE = Math.sin(OBLIQUITY_J2000_DEG * DEG);
/** The theories hold some thousands of years; beyond that the mean orbit alone goes on. */
const THEORY_DAYS = 3000 * 365.25;

const BODY: Record<string, Body> = {
  mercury: Body.Mercury, venus: Body.Venus, earth: Body.Earth, mars: Body.Mars,
  jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune,
};

/** Equatorial J2000 (AU) → ecliptic J2000. */
function ecliptic(v: Vector, scale: number, out: Vector3): Vector3 {
  return out.set(v.x * scale, (v.y * CE + v.z * SE) * scale, (-v.y * SE + v.z * CE) * scale);
}

/** Heliocentric ecliptic position (AU) of a planet, `d` days (TDB) after J2000. */
export function planetPosition(id: string, d: number, out: Vector3): Vector3 {
  return ecliptic(HelioVector(BODY[id], AstroTime.FromTerrestrialTime(d)), 1, out);
}

/** Geocentric ecliptic position (km) of the Moon. */
export function moonPosition(d: number, out: Vector3): Vector3 {
  return ecliptic(GeoMoon(AstroTime.FromTerrestrialTime(d)), KM_PER_AU, out);
}

/**
 * The mean ellipse, tilted, scaled and phased just so much that it runs through point `p`: the drawn
 * orbit stays smooth and the body stands both on it and in its true place.
 */
function through(o: OrbitalElements, p: Vector3): OrbitalElements {
  const varpi = o.Omega + o.omega;
  const r = p.length();
  let nx = Math.sin(o.I) * Math.sin(o.Omega), ny = -Math.sin(o.I) * Math.cos(o.Omega), nz = Math.cos(o.I);
  const k = (nx * p.x + ny * p.y + nz * p.z) / (r * r);
  nx -= k * p.x; ny -= k * p.y; nz -= k * p.z;
  o.I = Math.atan2(Math.hypot(nx, ny), nz);
  o.Omega = Math.atan2(nx, -ny);
  o.omega = varpi - o.Omega;
  // Angle from the node along the orbit → from perihelion.
  const cO = Math.cos(o.Omega), sO = Math.sin(o.Omega);
  const u = Math.atan2((-p.x * sO + p.y * cO) * Math.cos(o.I) + p.z * Math.sin(o.I), p.x * cO + p.y * sO);
  const nu = u - o.omega;
  const E = 2 * Math.atan2(Math.sqrt(1 - o.e) * Math.sin(nu / 2), Math.sqrt(1 + o.e) * Math.cos(nu / 2));
  o.a = r / (1 - o.e * Math.cos(E));
  const M = E - o.e * Math.sin(E);
  o.M = Math.atan2(Math.sin(M), Math.cos(M));
  return o;
}

const P = new Vector3();

/** A mean orbit led through the places that a theory gives. */
export class TheoryOrbit implements OrbitModel {
  constructor(
    private readonly mean: OrbitModel,
    private readonly place: (d: number, out: Vector3) => Vector3,
    readonly rebuildEveryDays: number,
  ) {}
  elements(d: number, out?: OrbitalElements): OrbitalElements {
    const o = this.mean.elements(d, out);
    return Math.abs(d) > THEORY_DAYS ? o : through(o, this.place(d, P));
  }
}

export interface FittedMoon {
  aKm: number;
  e: number;
  iDeg: number;
  nodeDeg: number;
  /** Longitude of the pericentre, mean longitude (degrees) and their rates (degrees per day). */
  periDeg: number;
  longDeg: number;
  n: number;
  periRate: number;
  nodeRate: number;
  /** Slow swings of the longitude: [sine, cosine (degrees), radians per day]. */
  swings?: number[][];
  /** Longitude ahead of an even motion, step by step (Epimetheus, which trades orbits with Janus). */
  lag?: { t0: number; step: number; deg: number[] };
  errDeg: number;
}

const MOONS = fitted.moons as unknown as Record<string, FittedMoon>;
const SMALL = fitted.small as unknown as Record<string, ElementRow[]>;
/** The swings were fitted on 1990–2050; outside they keep their last value. */
const SWING_FROM = -36.9 * 365.25;
const SWING_TO = 23 * 365.25;

/** A moon's ellipse as fitted to JPL Horizons, in the frame of its row in satellites.json. */
export class FittedMoonOrbit implements OrbitModel {
  readonly rebuildEveryDays: number;
  constructor(private readonly f: FittedMoon) {
    const turn = Math.max(Math.abs(f.periRate) * f.e * 10, Math.abs(f.nodeRate) * f.iDeg * 0.1, 1e-4);
    this.rebuildEveryDays = Math.min(100, 0.05 / turn);
  }
  static of(id: string): FittedMoonOrbit | null {
    return MOONS[id] ? new FittedMoonOrbit(MOONS[id]) : null;
  }
  elements(d: number, out?: OrbitalElements): OrbitalElements {
    const f = this.f;
    const t = d - fitted.refDays;
    const s = Math.min(SWING_TO, Math.max(SWING_FROM, t));
    let L = f.longDeg + ((f.n * t) % 360);
    for (const [A, B, w] of f.swings ?? []) L += A * Math.sin(w * s) + B * Math.cos(w * s);
    if (f.lag) {
      const x = Math.min(Math.max((t - f.lag.t0) / f.lag.step, 0), f.lag.deg.length - 1.001);
      const i = Math.floor(x);
      L += f.lag.deg[i] + (f.lag.deg[i + 1] - f.lag.deg[i]) * (x - i);
    }
    const peri = f.periDeg + f.periRate * t;
    const node = f.nodeDeg + f.nodeRate * t;
    const o = out ?? ({} as OrbitalElements);
    o.a = f.aKm;
    o.e = f.e;
    o.I = f.iDeg * DEG;
    o.Omega = (node % 360) * DEG;
    o.omega = ((peri - node) % 360) * DEG;
    const M = (L - peri) * DEG;
    o.M = Math.atan2(Math.sin(M), Math.cos(M));
    return o;
  }
}

/** Root mean square error of a fitted moon against JPL Horizons (degrees along its orbit). */
export const moonErrorDeg = (id: string): number | null => MOONS[id]?.errDeg ?? null;

/** A small body's orbit as the planets keep changing it (JPL Horizons every two years), if there is one. */
export function smallBodyOrbit(id: string, until?: OsculatingElementsData): OrbitModel | null {
  const rows = SMALL[id];
  if (!rows) return null;
  if (!until) return new SeriesOrbit(rows);
  // Only up to a close encounter, and there with the elements of that moment.
  const t = until.epochJd - JD_J2000;
  return new SeriesOrbit([...rows.filter((r) => r[0] < t), [t, until.aAu, until.e, until.iDeg, until.nodeDeg, until.periDeg, until.meanAnomalyDeg, until.meanMotionDegPerDay]]);
}
