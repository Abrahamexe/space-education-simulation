import * as A from 'astronomy-engine';
import { altAz, fromAltAz, observer, refraction, type Site, type Vec3 } from './astro.ts';

/**
 * Geometry for the surface lessons, pure (astronomy-engine + arithmetic), tested in node:
 * the analemma (the Sun at one clock time through a year), a planet's path against the stars
 * (retrograde loops), and the wandering of the celestial pole over the precession cycle.
 */

const DAY = 86_400_000;

/** Noon altitude of the Sun (deg) at latitude φ for declination δ: h = 90° − |φ − δ|. */
export function noonAltitude(latDeg: number, decDeg: number): number {
  return 90 - Math.abs(latDeg - decDeg);
}

export interface AnalemmaPoint {
  date: Date;
  /** View-frame direction (refracted). */
  dir: Vec3;
  alt: number;
  az: number;
}

/**
 * The Sun's place every `stepDays` through one year at the same mean-solar clock time: hour `hourUT`
 * in Universal Time (fixed clock, so the figure-8 comes from the equation of time and the tilt).
 */
export function analemma(site: Site, year: number, hourUT: number, stepDays = 1): AnalemmaPoint[] {
  const obs = observer(site);
  const out: AnalemmaPoint[] = [];
  const t0 = Date.UTC(year, 0, 1) + hourUT * 3600e3;
  for (let d = 0; d < 366; d += stepDays) {
    const date = new Date(t0 + d * DAY);
    if (date.getUTCFullYear() !== year) break;
    const eq = A.Equator(A.Body.Sun, date, obs, true, true);
    const h = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
    out.push({ date, dir: fromAltAz(h.altitude, h.azimuth), alt: h.altitude, az: h.azimuth });
  }
  return out;
}

export interface PathPoint {
  date: Date;
  /** Geocentric J2000 unit vector (the path stays fixed against the stars). */
  eqj: Vec3;
}

/** A planet's geocentric J2000 direction every `stepDays` over [center − span, center + span]. */
export function planetPath(body: string, center: Date, spanDays: number, stepDays: number): PathPoint[] {
  const b = A.Body[body as keyof typeof A.Body];
  const out: PathPoint[] = [];
  for (let d = -spanDays; d <= spanDays; d += stepDays) {
    const date = new Date(center.getTime() + d * DAY);
    const v = A.GeoVector(b, date, true);
    const l = Math.hypot(v.x, v.y, v.z);
    out.push({ date, eqj: [v.x / l, v.y / l, v.z / l] });
  }
  return out;
}

/** Ecliptic longitude (deg) along a path, for finding where it turns back (stationary points). */
export function stationaryPoints(path: PathPoint[]): number[] {
  const eps = 23.4392911 * (Math.PI / 180);
  const lon = path.map((p) => {
    const [x, y, z] = p.eqj;
    const ye = y * Math.cos(eps) + z * Math.sin(eps);
    return Math.atan2(ye, x);
  });
  const idx: number[] = [];
  for (let i = 1; i < lon.length - 1; i++) {
    let a = lon[i] - lon[i - 1];
    let b = lon[i + 1] - lon[i];
    a = Math.atan2(Math.sin(a), Math.cos(a));
    b = Math.atan2(Math.sin(b), Math.cos(b));
    if (a * b < 0) idx.push(i);
  }
  return idx;
}

/** The true celestial north pole of `year` as a J2000 unit vector (precession + nutation). */
export function northPoleAt(year: number): Vec3 {
  const d = new Date(Date.UTC(2000, 0, 1, 12));
  d.setUTCFullYear(year);
  const r = A.Rotation_EQD_EQJ(d);
  const v = A.RotateVector(r, new A.Vector(0, 0, 1, A.MakeTime(d)));
  return [v.x, v.y, v.z];
}

/** Date at the same month/day/time in another year (proleptic Gregorian, years before 0 allowed). */
export function withYear(date: Date, year: number): Date {
  const d = new Date(date.getTime());
  d.setUTCFullYear(year);
  return d;
}

/** Altitude of the celestial pole equals the latitude (refraction lifts it a little at low φ). */
export function poleAltitude(latDeg: number): number {
  const h = Math.abs(latDeg);
  return h + refraction(h);
}

export { altAz };
