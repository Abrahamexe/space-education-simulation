import * as A from 'astronomy-engine';

/**
 * What happens in the sky from a date on: eclipses (with what the observer's place sees of them),
 * transits, oppositions, greatest elongations, planets passing close to each other, the Moon's
 * phases, seasons, the Earth's nearest and farthest points and meteor showers.
 * Pure; astronomy-engine does the searching. Tested in node against published dates.
 */

export type SkyEventKind = 'solar' | 'lunar' | 'transit' | 'opposition' | 'elongation' | 'conjunction' | 'phase' | 'season' | 'apsis' | 'shower';
export type EventBody = 'Sun' | 'Moon' | 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune';

export interface Place {
  latDeg: number;
  lonDeg: number;
  heightM: number;
}

export interface SkyEvent {
  id: string;
  kind: SkyEventKind;
  /** The moment itself (peak, exact instant), UTC. */
  time: Date;
  /** First and last moment of it, where it lasts. */
  from: Date;
  to: Date;
  /** Eclipse kind ('total', 'annular', 'partial', 'penumbral'), season, phase, shower id, 'morning' / 'evening'. */
  sub: string;
  body?: EventBody;
  /** The second planet of a conjunction. */
  other?: EventBody;
  /** Eclipses and transits: above the horizon at the observer's place at some moment of it. */
  here?: boolean;
  /** Share of the disc covered at most: at the observer's place (solar), of the whole Moon (lunar). */
  covered?: number;
  /** Where a solar eclipse is greatest (deg). */
  where?: { lat: number; lon: number };
  /** Minutes: totality of a lunar eclipse, or its partial / penumbral phase; a transit. */
  minutes?: number;
  /** Distance from the Earth (km): opposition, Moon phases; from the Sun: perihelion, aphelion. */
  distKm?: number;
  /** Degrees: elongation from the Sun, or between two planets. */
  angle?: number;
}

/** What the search needs to know of a meteor shower. */
export interface ShowerPeak {
  id: string;
  /** Sun's longitude (J2000) at the peak, degrees. */
  peakLon: number;
}

const MIN = 60_000;
const DAY = 86_400_000;
const KM_PER_AU = 149_597_870.7;
const DEG = Math.PI / 180;

const observer = (p: Place) => new A.Observer(p.latDeg, p.lonDeg, p.heightM);
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * MIN);

function altitude(body: A.Body, date: Date, obs: A.Observer): number {
  const eq = A.Equator(body, date, obs, true, true);
  return A.Horizon(date, obs, eq.ra, eq.dec, 'normal').altitude;
}

type Make = Omit<SkyEvent, 'id' | 'from' | 'to'> & Partial<Pick<SkyEvent, 'from' | 'to'>>;
const event = (o: Make): SkyEvent => ({ from: o.time, to: o.time, ...o, id: `${o.kind}-${o.body ?? o.sub}-${o.time.toISOString().slice(0, 10)}` });

/** Solar eclipses anywhere on the Earth, and how much of the Sun the place loses. */
export function solarEclipses(from: Date, to: Date, place: Place): SkyEvent[] {
  const out: SkyEvent[] = [];
  const obs = observer(place);
  for (let g = A.SearchGlobalSolarEclipse(from); g.peak.date < to; g = A.NextGlobalSolarEclipse(g.peak)) {
    const time = g.peak.date;
    const local = A.SearchLocalSolarEclipse(plus(time, -720), obs);
    const same = Math.abs(local.peak.time.date.getTime() - time.getTime()) < 0.4 * DAY;
    // Seen from the place at some moment (the search also reports ones below its horizon).
    const here = same && Math.max(local.partial_begin.altitude, local.peak.altitude, local.partial_end.altitude) > 0;
    const path = centralPath(time);
    out.push(
      event({
        kind: 'solar',
        time,
        from: path.length ? path[0].time : plus(time, -80),
        to: path.length ? path[path.length - 1].time : plus(time, 80),
        sub: g.kind,
        here,
        covered: here && local.peak.altitude > 0 ? local.obscuration : undefined,
        where: g.latitude !== undefined && g.longitude !== undefined ? { lat: g.latitude, lon: g.longitude } : undefined,
      }),
    );
  }
  return out;
}

export function lunarEclipses(from: Date, to: Date, place: Place): SkyEvent[] {
  const out: SkyEvent[] = [];
  const obs = observer(place);
  for (let e = A.SearchLunarEclipse(from); e.peak.date < to; e = A.NextLunarEclipse(e.peak)) {
    const time = e.peak.date;
    const half = e.sd_partial > 0 ? e.sd_partial : e.sd_penum;
    out.push(
      event({
        kind: 'lunar',
        time,
        from: plus(time, -half),
        to: plus(time, half),
        sub: e.kind,
        here: [-half, 0, half].some((m) => altitude(A.Body.Moon, plus(time, m), obs) > 0),
        covered: e.obscuration,
        minutes: 2 * (e.sd_total > 0 ? e.sd_total : half),
      }),
    );
  }
  return out;
}

/** Transits, oppositions, greatest elongations and close pairs of planets. */
export function planetEvents(from: Date, to: Date, place: Place): SkyEvent[] {
  const out: SkyEvent[] = [];
  const obs = observer(place);
  const dist = (id: EventBody, t: Date) => A.GeoVector(A.Body[id], t, true).Length() * KM_PER_AU;
  for (const id of ['Mercury', 'Venus'] as const) {
    for (let tr = A.SearchTransit(A.Body[id], from); tr.peak.date < to; tr = A.NextTransit(A.Body[id], tr.finish)) {
      const [a, b] = [tr.start.date, tr.finish.date];
      const here = [a, tr.peak.date, b].some((t) => altitude(A.Body.Sun, t, obs) > 0);
      out.push(event({ kind: 'transit', time: tr.peak.date, from: a, to: b, sub: id, body: id, here, minutes: (b.getTime() - a.getTime()) / MIN }));
    }
    for (let t = from; ; ) {
      const e = A.SearchMaxElongation(A.Body[id], t);
      if (e.time.date >= to) break;
      out.push(event({ kind: 'elongation', time: e.time.date, sub: e.visibility, body: id, angle: e.elongation }));
      t = plus(e.time.date, 20 * 1440);
    }
  }
  for (const id of ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const) {
    for (let t = from; ; ) {
      const at = A.SearchRelativeLongitude(A.Body[id], 0, t).date;
      if (at >= to) break;
      out.push(event({ kind: 'opposition', time: at, sub: id, body: id, distKm: dist(id, at) }));
      t = plus(at, 30 * 1440);
    }
  }
  return [...out, ...closePairs(from, to)];
}

const PAIR_BODIES = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
/** Named when closer than this (deg), and far enough from the Sun to be seen. */
const PAIR_MAX = 1.2;
const PAIR_SUN = 14;

/** Two planets passing within about a degree of each other, away from the Sun's glare. */
function closePairs(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  const sep = (a: A.Body, b: A.Body, ms: number) => A.AngleBetween(A.GeoVector(a, new Date(ms), true), A.GeoVector(b, new Date(ms), true));
  // Two steps per loop back: three days in a row show where the distance turned.
  const seen: A.Vector[][] = [];
  for (let ms = from.getTime() - DAY; ms < to.getTime() + DAY; ms += DAY) {
    seen.push(PAIR_BODIES.map((b) => A.GeoVector(A.Body[b], new Date(ms), true)));
    if (seen.length < 3) continue;
    const [p, q, r] = seen.slice(-3);
    for (let i = 0; i < PAIR_BODIES.length; i++) {
      for (let j = i + 1; j < PAIR_BODIES.length; j++) {
        const mid = A.AngleBetween(q[i], q[j]);
        if (mid > PAIR_MAX + 1.5 || mid > A.AngleBetween(p[i], p[j]) || mid > A.AngleBetween(r[i], r[j])) continue;
        const [a, b] = [A.Body[PAIR_BODIES[i]], A.Body[PAIR_BODIES[j]]];
        let lo = ms - 2 * DAY;
        let hi = ms;
        for (let k = 0; k < 24; k++) {
          const m1 = lo + (hi - lo) / 3;
          const m2 = hi - (hi - lo) / 3;
          if (sep(a, b, m1) < sep(a, b, m2)) hi = m2;
          else lo = m1;
        }
        const time = new Date((lo + hi) / 2);
        const angle = sep(a, b, time.getTime());
        if (angle > PAIR_MAX || time < from || time >= to || A.AngleFromSun(a, time) < PAIR_SUN) continue;
        out.push(event({ kind: 'conjunction', time, sub: PAIR_BODIES[j], body: PAIR_BODIES[i], other: PAIR_BODIES[j], angle }));
      }
    }
  }
  return out;
}

const PHASES = ['new', 'first', 'full', 'last'] as const;

export function moonPhases(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  for (let q = A.SearchMoonQuarter(from); q.time.date < to; q = A.NextMoonQuarter(q)) {
    out.push(event({ kind: 'phase', time: q.time.date, sub: PHASES[q.quarter], body: 'Moon', distKm: A.GeoMoon(q.time).Length() * KM_PER_AU }));
  }
  return out;
}

/** Equinoxes and solstices, perihelion and aphelion. */
export function seasons(from: Date, to: Date): SkyEvent[] {
  const out: SkyEvent[] = [];
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
    const s = A.Seasons(y);
    const list = [['mar', s.mar_equinox], ['jun', s.jun_solstice], ['sep', s.sep_equinox], ['dec', s.dec_solstice]] as const;
    for (const [sub, t] of list) if (t.date >= from && t.date < to) out.push(event({ kind: 'season', time: t.date, sub }));
  }
  for (let a = A.SearchPlanetApsis(A.Body.Earth, from); a.time.date < to; a = A.NextPlanetApsis(A.Body.Earth, a)) {
    out.push(event({ kind: 'apsis', time: a.time.date, sub: a.kind === A.ApsisKind.Pericenter ? 'near' : 'far', distKm: a.dist_km }));
  }
  return out.sort(byTime);
}

export function showerPeaks(from: Date, to: Date, showers: readonly ShowerPeak[]): SkyEvent[] {
  const out: SkyEvent[] = [];
  for (const s of showers) {
    for (let t = from; ; ) {
      // The list's longitudes are of J2000; the search wants those of the date (precession).
      const lon = s.peakLon + 0.01397 * (t.getTime() / DAY / 365.25 - 30);
      const at = A.SearchSunLongitude(((lon % 360) + 360) % 360, t, 370)?.date;
      if (!at || at >= to) break;
      out.push(event({ kind: 'shower', time: at, sub: s.id }));
      t = plus(at, 300 * 1440);
    }
  }
  return out.sort(byTime);
}

const byTime = (a: SkyEvent, b: SkyEvent) => a.time.getTime() - b.time.getTime();

/** Everything between two dates, in order. */
export function allEvents(from: Date, to: Date, place: Place, showers: readonly ShowerPeak[]): SkyEvent[] {
  return [...solarEclipses(from, to, place), ...lunarEclipses(from, to, place), ...planetEvents(from, to, place), ...moonPhases(from, to), ...seasons(from, to), ...showerPeaks(from, to, showers)].sort(byTime);
}

// ---- The Moon's shadow on the Earth -------------------------------------------------------

export interface PathPoint {
  time: Date;
  lat: number;
  lon: number;
  /** Direction of the point from the Earth's centre, equatorial J2000 (deg). */
  raDeg: number;
  decDeg: number;
}

const RE = 6378.137;
/** Polar over equatorial radius. */
const POLAR = 1 - 1 / 298.257223563;

/**
 * Where the axis of the Moon's shadow meets the ground at `date` (null: it passes the Earth by);
 * `nearest`: then the point of the ground closest to it instead.
 */
export function shadowPoint(date: Date, nearest = false): PathPoint | null {
  const t = A.MakeTime(date);
  const rot = A.Rotation_EQJ_EQD(t);
  const sun = A.RotateVector(rot, A.GeoVector(A.Body.Sun, t, true));
  const moon = A.RotateVector(rot, A.GeoMoon(t));
  const k = KM_PER_AU / RE;
  // The Earth made round: heights stretched along its axis.
  const m = [moon.x * k, moon.y * k, (moon.z * k) / POLAR];
  const s = [sun.x * k, sun.y * k, (sun.z * k) / POLAR];
  const d = [m[0] - s[0], m[1] - s[1], m[2] - s[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  for (let i = 0; i < 3; i++) d[i] /= len;
  const b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2];
  const h = b * b - (m[0] ** 2 + m[1] ** 2 + m[2] ** 2) + 1;
  if (h < 0 && !nearest) return null;
  const along = -b - Math.sqrt(Math.max(0, h));
  let p = [m[0] + d[0] * along, m[1] + d[1] * along, m[2] + d[2] * along];
  const r = Math.hypot(p[0], p[1], p[2]);
  p = [p[0] / r, p[1] / r, (p[2] / r) * POLAR];
  const v = new A.Vector(p[0] / k, p[1] / k, p[2] / k, t);
  const o = A.VectorObserver(v, true);
  const j = A.RotateVector(A.Rotation_EQD_EQJ(t), v);
  return { time: date, lat: o.latitude, lon: o.longitude, raDeg: Math.atan2(j.y, j.x) / DEG, decDeg: Math.asin(j.z / j.Length()) / DEG };
}

/** The path of the shadow's axis over the ground round an eclipse's peak; empty for a partial one. */
export function centralPath(peak: Date, stepMin = 2): PathPoint[] {
  const out: PathPoint[] = [];
  for (let m = -240; m <= 240; m += stepMin) {
    const p = shadowPoint(plus(peak, m));
    if (p) out.push(p);
  }
  return out;
}

// ---- When to look at it ------------------------------------------------------------------

/**
 * The best moment within a day of `around` to see something from a place: up in a dark sky, as high as
 * it gets. Null when it never is. `alt`: its altitude (deg) at a time.
 */
export function bestMoment(around: Date, place: Place, alt: (t: Date) => number, minAlt = 5, sunBelow = -8, spanH = 18): Date | null {
  const obs = observer(place);
  let best: Date | null = null;
  let score = -Infinity;
  for (let m = -spanH * 60; m <= spanH * 60; m += 15) {
    const t = plus(around, m);
    const h = alt(t);
    // High up, but not a day away for the sake of a degree.
    const s = h - Math.abs(m) / 60;
    if (h < minAlt || s <= score || altitude(A.Body.Sun, t, obs) > sunBelow) continue;
    best = t;
    score = s;
  }
  return best;
}

export const bodyAltitude = (id: EventBody, place: Place) => {
  const obs = observer(place);
  return (t: Date) => altitude(A.Body[id], t, obs);
};

/** Altitude of a fixed J2000 direction (deg). */
export const pointAltitude = (raDeg: number, decDeg: number, place: Place) => {
  const obs = observer(place);
  const c = Math.cos(decDeg * DEG);
  return (t: Date) => {
    const at = A.MakeTime(t);
    const h = A.RotateVector(A.Rotation_EQJ_HOR(at, obs), new A.Vector(c * Math.cos(raDeg * DEG), c * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG), at));
    return Math.asin(h.z) / DEG;
  };
};
