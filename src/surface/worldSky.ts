import * as A from 'astronomy-engine';
import { altAz, axisEqj, BODY_RADIUS_KM, cross, mulMat3Vec, norm, SKY_BODIES, sub, underfoot, type BodyState, type Mat3, type Site, type SkyBodyId, type SkyState, type Vec3 } from './astro.ts';

/**
 * The sky from a place on the Moon or Mars: the same frames as astro.ts, with the ground turned by the
 * IAU rotation of that world and every body seen from where it stands (light time included). The Moon's
 * librations are in its rotation, so the Earth sways there as it does. Pure maths, tested in node.
 */

export type World = 'Moon' | 'Mars';

const KM_PER_AU = 149_597_870.7;
const LIGHT_AU_PER_DAY = 173.144632674;
const DEG = Math.PI / 180;
/** Mean solar day (Earth days). */
export const WORLD_DAY: Record<World, number> = { Moon: 29.530589, Mars: 1.02749125 };

const helio = (id: SkyBodyId, date: Date): Vec3 => {
  if (id === 'Sun') return [0, 0, 0];
  const v = A.HelioVector(A.Body[id], date);
  return [v.x, v.y, v.z];
};

/** EQJ → view (x = east, y = zenith, z = south) at a planetocentric place, east longitudes. */
export function worldFrame(world: World, date: Date, site: Site): Mat3 {
  const { pole, meridian } = axisEqj(A.Body[world], date);
  const east90 = cross(pole, meridian);
  const [p, l] = [site.latDeg * DEG, site.lonDeg * DEG];
  const up = [0, 1, 2].map((i) => Math.cos(p) * (Math.cos(l) * meridian[i] + Math.sin(l) * east90[i]) + Math.sin(p) * pole[i]) as Vec3;
  const east = norm(cross(pole, up));
  const north = cross(up, east);
  return [...east, ...up, -north[0], -north[1], -north[2]] as Mat3;
}

/** Where the place stands (AU, EQJ, from the Sun). */
function standing(world: World, date: Date, site: Site, m: Mat3): Vec3 {
  const c = helio(world, date);
  const r = (BODY_RADIUS_KM[world] + site.heightM / 1000) / KM_PER_AU;
  return [c[0] + m[3] * r, c[1] + m[4] * r, c[2] + m[5] * r];
}

/** Body from the place (AU, EQJ), as its light arrives. */
function seen(id: SkyBodyId, from: Vec3, date: Date): Vec3 {
  let v = sub(helio(id, date), from);
  for (let k = 0; k < 2 && id !== 'Sun'; k++) v = sub(helio(id, new Date(date.getTime() - (Math.hypot(...v) / LIGHT_AU_PER_DAY) * 86_400_000)), from);
  return v;
}

/** Magnitude at 1 AU from the Sun and the observer, full (Mallama & Hilton 2018; Saturn without its rings). */
const V10: Record<SkyBodyId, number> = { Sun: -26.74, Moon: 0.21, Mercury: -0.61, Venus: -4.38, Mars: -1.6, Jupiter: -9.4, Saturn: -8.95, Uranus: -7.11, Neptune: -7, Earth: -3.99 };

/** Dimming away from full (magnitudes): the Moon's measured curve (Allen) for bare rock, an evenly scattering ball for the rest. */
export function phaseDimming(id: SkyBodyId, deg: number): number {
  if (id === 'Moon' || id === 'Mercury') return 0.026 * deg + 4e-9 * deg ** 4;
  const a = deg * DEG;
  return -2.5 * Math.log10(Math.max(1e-6, (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI));
}

export function computeWorldSky(world: World, date: Date, site: Site): SkyState {
  const m = worldFrame(world, date, site);
  const from = standing(world, date, site, m);
  const sun = sub([0, 0, 0], from);
  const bodies = {} as Record<SkyBodyId, BodyState>;
  for (const id of SKY_BODIES) {
    if (id === world) {
      bodies[id] = underfoot(id);
      continue;
    }
    const v = seen(id, from, date);
    const dist = Math.hypot(...v);
    const dir = norm(mulMat3Vec(m, v));
    const { alt, az } = altAz(dir);
    const toSun = sub(sun, v);
    const r = Math.hypot(...toSun);
    // Angle Sun – body – observer.
    const angle = id === 'Sun' ? 0 : Math.acos(Math.max(-1, Math.min(1, -(toSun[0] * v[0] + toSun[1] * v[1] + toSun[2] * v[2]) / (r * dist)))) / DEG;
    const ax = id === 'Sun' ? null : axisEqj(A.Body[id], date);
    bodies[id] = {
      id,
      dir,
      geomDir: [...dir],
      alt,
      az,
      ra: ((Math.atan2(v[1], v[0]) / DEG / 15) % 24 + 24) % 24,
      dec: Math.asin(v[2] / dist) / DEG,
      distKm: dist * KM_PER_AU,
      radius: Math.asin(Math.min(1, BODY_RADIUS_KM[id] / (dist * KM_PER_AU))),
      mag: id === 'Sun' ? V10.Sun + 5 * Math.log10(dist) : V10[id] + 5 * Math.log10(r * dist) + phaseDimming(id, angle),
      phase: (1 + Math.cos(angle * DEG)) / 2,
      sunward: id === 'Sun' ? dir : norm(mulMat3Vec(m, toSun)),
      pole: ax ? norm(mulMat3Vec(m, ax.pole)) : [0, 1, 0],
      meridian: ax ? norm(mulMat3Vec(m, ax.meridian)) : [0, 0, -1],
    };
  }
  return { date, site, eqjToView: m, bodies, lst: 0, home: world };
}

/** Altitude (deg) at a moment of a body, or of a J2000 direction. */
export function worldAltitude(world: World, what: SkyBodyId | Vec3, date: Date, site: Site): number {
  const m = worldFrame(world, date, site);
  return altAz(mulMat3Vec(m, typeof what === 'string' ? seen(what, standing(world, date, site, m), date) : what)).alt;
}

export interface Passage {
  rise: Date | null;
  transit: Date | null;
  set: Date | null;
}

/** Next rise, highest point and setting within a day of that world (null: it does not happen). */
export function worldPassage(world: World, what: SkyBodyId | Vec3, date: Date, site: Site): Passage {
  const N = 48;
  const span = WORLD_DAY[world] * 1.06 * 86_400_000;
  const at = (ms: number) => worldAltitude(world, what, new Date(ms), site);
  const t = Array.from({ length: N + 1 }, (_, i) => date.getTime() + (span * i) / N);
  const alt = t.map(at);
  const cross0 = (a: number, b: number): Date => {
    const up = at(a) < 0;
    for (let k = 0; k < 14; k++) {
      const c = (a + b) / 2;
      if (at(c) < 0 === up) a = c;
      else b = c;
    }
    return new Date((a + b) / 2);
  };
  const out: Passage = { rise: null, transit: null, set: null };
  for (let i = 1; i <= N; i++) {
    if (!out.rise && alt[i - 1] < 0 && alt[i] >= 0) out.rise = cross0(t[i - 1], t[i]);
    if (!out.set && alt[i - 1] >= 0 && alt[i] < 0) out.set = cross0(t[i - 1], t[i]);
    if (!out.transit && i < N && alt[i] >= alt[i - 1] && alt[i] > alt[i + 1]) {
      const k = (alt[i - 1] - alt[i + 1]) / (2 * (alt[i - 1] - 2 * alt[i] + alt[i + 1]) || 1);
      out.transit = new Date(t[i] + (k * span) / N);
    }
  }
  return out;
}

/** Next moment the Sun stands at `deg`, climbing or sinking. */
export function sunAt(world: World, deg: number, climbing: boolean, date: Date, site: Site): Date | null {
  const f = (ms: number) => worldAltitude(world, 'Sun', new Date(ms), site) - deg;
  const step = (WORLD_DAY[world] * 86_400_000) / 60;
  let a = date.getTime();
  let fa = f(a);
  for (let i = 0; i < 66; i++) {
    let b = a + step;
    const fb = f(b);
    if (climbing ? fa < 0 && fb >= 0 : fa >= 0 && fb < 0) {
      for (let k = 0; k < 16; k++) {
        const c = (a + b) / 2;
        if (f(c) < 0 === climbing) a = c;
        else b = c;
      }
      return new Date(b);
    }
    a = b;
    fa = fb;
  }
  return null;
}

/** Local solar time (hours): 12 with the Sun on the meridian. */
export function solarHour(sky: SkyState): number {
  const m = sky.eqjToView;
  const { pole } = axisEqj(A.Body[sky.home], sky.date);
  const p = mulMat3Vec(m, pole);
  const s = sky.bodies.Sun.geomDir;
  // Hour angle of the Sun about the pole; the meridian is the plane of the pole and the zenith.
  const west = -s[0];
  const south = s[1] * -p[2] + s[2] * p[1];
  return (12 + Math.atan2(west, south) / DEG / 15 + 24) % 24;
}
