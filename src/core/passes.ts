import * as A from 'astronomy-engine';
import { OBLIQUITY_J2000_DEG } from '../config/astro.ts';
import { tleState, type TleElements } from '../spacecraft/tle.ts';
import { TDB_MINUS_UTC_S } from './Time.ts';

/**
 * When a satellite passes over a place so that it can be seen: up in the sky, itself in sunlight, the
 * ground below in the dark. Pure. Tested in node.
 */

const AU_KM = 149_597_870.7;
const RE = 6378.137;
const DEG = Math.PI / 180;
const COS = Math.cos(OBLIQUITY_J2000_DEG * DEG);
const SIN = Math.sin(OBLIQUITY_J2000_DEG * DEG);

/** Brightness of a diffuse sphere: `std` at 1000 km and half phase; `cosPhase` of the angle Sun–satellite–observer. */
export function satMagnitude(std: number, rangeKm: number, cosPhase: number): number {
  const ph = Math.acos(Math.max(-1, Math.min(1, cosPhase)));
  const F = (Math.sin(ph) + (Math.PI - ph) * Math.cos(ph)) / Math.PI;
  return std + 5 * Math.log10(rangeKm / 1000) - 2.5 * Math.log10(Math.max(F, 1e-3) * Math.PI);
}

export interface Look {
  alt: number;
  /** From north through east (deg). */
  az: number;
  lit: boolean;
  mag: number;
}

export interface Pass {
  /** First and last moment seen above MIN_ALT, and the highest. */
  start: Date;
  end: Date;
  peak: Date;
  from: Look;
  to: Look;
  top: Look;
}

/** Lower than this it is lost in the haze and behind houses (deg). */
export const MIN_ALT = 10;
/** The Sun this far down: dark enough for a bright satellite (deg). */
const SUN_ALT = -5;

/** Where a satellite stands for a place. */
export function lookAt(el: TleElements, date: Date, obs: A.Observer, std: number): Look {
  const r = [0, 0, 0];
  tleState(el, date.getTime() / 86_400_000 + 2_440_587.5 + TDB_MINUS_UTC_S / 86400, r, [0, 0, 0]);
  const p = [r[0], r[1] * COS - r[2] * SIN, r[1] * SIN + r[2] * COS];
  const t = A.MakeTime(date);
  const o = A.ObserverVector(t, obs, false);
  const d = [p[0] - o.x * AU_KM, p[1] - o.y * AU_KM, p[2] - o.z * AU_KM];
  const range = Math.hypot(d[0], d[1], d[2]);
  const h = A.RotateVector(A.Rotation_EQJ_HOR(t, obs), new A.Vector(d[0] / range, d[1] / range, d[2] / range, t));
  const s = A.GeoVector(A.Body.Sun, t, false);
  const sl = s.Length();
  const sun = [s.x / sl, s.y / sl, s.z / sl];
  const along = p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2];
  const perp = Math.hypot(p[0] - along * sun[0], p[1] - along * sun[1], p[2] - along * sun[2]);
  const lit = along > 0 || perp > RE;
  return {
    alt: Math.asin(h.z) / DEG,
    // x north, y west.
    az: (((Math.atan2(-h.y, h.x) / DEG) % 360) + 360) % 360,
    lit,
    mag: lit ? satMagnitude(std, range, -(d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2]) / range) : 99,
  };
}

/** Visible passes from `from` on, for `days`, no more than `max`. */
export function visiblePasses(el: TleElements, place: { latDeg: number; lonDeg: number; heightM: number }, std: number, from: Date, days: number, max = 20): Pass[] {
  const obs = new A.Observer(place.latDeg, place.lonDeg, place.heightM);
  const out: Pass[] = [];
  const t0 = from.getTime();
  const MIN = 60_000;
  const dark = (ms: number) => {
    const d = new Date(ms);
    const eq = A.Equator(A.Body.Sun, d, obs, true, true);
    return A.Horizon(d, obs, eq.ra, eq.dec).altitude < SUN_ALT;
  };
  const seen = (ms: number): Look | null => {
    const l = lookAt(el, new Date(ms), obs, std);
    return l.alt >= MIN_ALT && l.lit ? l : null;
  };
  for (let ms = t0; ms < t0 + days * 86_400_000 && out.length < max; ms += MIN) {
    // By day there is nothing to look for: a quarter of an hour on.
    if (!dark(ms)) {
      ms += 9 * MIN;
      continue;
    }
    if (!seen(ms)) continue;
    // Finer: out from here to both ends.
    let a = ms;
    let b = ms;
    while (a > t0 && seen(a - 5000) && dark(a - 5000)) a -= 5000;
    while (seen(b + 5000) && dark(b + 5000)) b += 5000;
    let top = seen(ms)!;
    let peak = ms;
    for (let k = a; k <= b; k += 5000) {
      const l = seen(k);
      if (l && l.alt > top.alt) [top, peak] = [l, k];
    }
    if (b - a >= 30_000) out.push({ start: new Date(a), end: new Date(b), peak: new Date(peak), from: seen(a)!, to: seen(b)!, top });
    ms = b + 20 * MIN;
  }
  return out;
}
