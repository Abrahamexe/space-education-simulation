import * as A from 'astronomy-engine';
import { observer, type Site, type SkyBodyId } from './astro.ts';

/**
 * Sky events from a date on, for one site: eclipses (solar ones as seen from here, plus the
 * global ones that miss the site with where to watch them), transits of Mercury and Venus,
 * oppositions of the outer planets, greatest elongations of the inner ones, and the seasons.
 * Pure; astronomy-engine does the searching. Tested in node against published dates.
 */

export type SkyEventKind =
  | 'solarLocal'
  | 'solarGlobal'
  | 'lunar'
  | 'transit'
  | 'opposition'
  | 'elongation'
  | 'season';

export interface SkyEvent {
  kind: SkyEventKind;
  /** The moment to show (peak / exact instant), UTC. */
  time: Date;
  /** Where to start watching (a little before the action) and the clock rate (days per second). */
  startTime: Date;
  rate: number;
  /** Body to look at, and a field of view (deg). */
  look: SkyBodyId;
  fov: number;
  /** eclipse kind ('total', 'annular', 'partial', 'penumbral') or the season / planet id. */
  sub: string;
  /** Seen from this site at its peak (body above the horizon). */
  visible: boolean;
  /** Fraction of the disc covered (eclipses), 0…1. */
  obscuration?: number;
  /** Sun's or Moon's altitude at the peak (deg). */
  altitude?: number;
  /** Duration of totality / the whole event (minutes) when known. */
  minutes?: number;
  /** Best place to watch a global solar eclipse (deg). */
  where?: { lat: number; lon: number };
  /** Planet for oppositions / elongations / transits. */
  body?: SkyBodyId;
  /** Elongation (deg) for greatest elongations; 'morning' | 'evening'. */
  elongation?: number;
  visibility?: string;
}

const MIN = 60_000;
const DAY = 86_400_000;
const PER_MIN = 1 / 1440;

function altitudeOf(body: A.Body, date: Date, site: Site): number {
  const obs = observer(site);
  const eq = A.Equator(body, date, obs, true, true);
  return A.Horizon(date, obs, eq.ra, eq.dec, 'normal').altitude;
}

/** Events in [from, from + years), sorted by time. */
export function findEvents(from: Date, years: number, site: Site): SkyEvent[] {
  const to = new Date(from.getTime() + years * 365.25 * DAY);
  const out: SkyEvent[] = [];
  const obs = observer(site);

  // Solar eclipses seen from the site.
  const localPeaks: number[] = [];
  for (let e = A.SearchLocalSolarEclipse(from, obs); e.peak.time.date < to; e = A.NextLocalSolarEclipse(e.peak.time, obs)) {
    const peak = e.peak.time.date;
    // Above the horizon at some point (the search reports even ones that happen below it).
    const visible = Math.max(e.partial_begin.altitude, e.peak.altitude, e.partial_end.altitude) > 0;
    if (!visible) continue;
    localPeaks.push(peak.getTime());
    const total = e.total_begin && e.total_end ? (e.total_end.time.date.getTime() - e.total_begin.time.date.getTime()) / MIN : undefined;
    out.push({
      kind: 'solarLocal',
      time: peak,
      startTime: new Date(peak.getTime() - 25 * MIN),
      rate: total ? PER_MIN / 2 : PER_MIN,
      look: 'Sun',
      fov: 3,
      sub: e.kind,
      visible: e.peak.altitude > 0,
      obscuration: e.obscuration,
      altitude: e.peak.altitude,
      minutes: total,
    });
  }
  // Global solar eclipses that the site misses (or only grazes): where to see them.
  for (let g = A.SearchGlobalSolarEclipse(from); g.peak.date < to; g = A.NextGlobalSolarEclipse(g.peak)) {
    const t = g.peak.date.getTime();
    if (localPeaks.some((p) => Math.abs(p - t) < 0.5 * DAY)) continue;
    out.push({
      kind: 'solarGlobal',
      time: g.peak.date,
      startTime: new Date(t - 25 * MIN),
      rate: PER_MIN,
      look: 'Sun',
      fov: 3,
      sub: g.kind,
      visible: false,
      obscuration: g.obscuration,
      where: g.latitude !== undefined && g.longitude !== undefined ? { lat: g.latitude, lon: g.longitude } : undefined,
    });
  }
  // Lunar eclipses: seen wherever the Moon is up.
  for (let e = A.SearchLunarEclipse(from); e.peak.date < to; e = A.NextLunarEclipse(e.peak)) {
    const peak = e.peak.date;
    const alt = altitudeOf(A.Body.Moon, peak, site);
    out.push({
      kind: 'lunar',
      time: peak,
      startTime: new Date(peak.getTime() - (e.sd_partial > 0 ? e.sd_partial + 15 : e.sd_penum * 0.6) * MIN),
      rate: PER_MIN * 4,
      look: 'Moon',
      fov: 4,
      sub: e.kind,
      visible: alt > 0,
      obscuration: e.obscuration,
      altitude: alt,
      minutes: e.sd_total > 0 ? 2 * e.sd_total : e.sd_partial > 0 ? 2 * e.sd_partial : 2 * e.sd_penum,
    });
  }
  // Transits of Mercury and Venus across the Sun.
  for (const id of ['Mercury', 'Venus'] as const) {
    for (let tr = A.SearchTransit(A.Body[id], from); tr.peak.date < to; tr = A.NextTransit(A.Body[id], tr.finish)) {
      const peak = tr.peak.date;
      const alt = altitudeOf(A.Body.Sun, peak, site);
      out.push({
        kind: 'transit',
        time: peak,
        startTime: new Date(tr.start.date.getTime() - 10 * MIN),
        rate: PER_MIN * 4,
        look: 'Sun',
        fov: 0.75,
        sub: id,
        body: id,
        visible: alt > 0,
        altitude: alt,
        minutes: (tr.finish.date.getTime() - tr.start.date.getTime()) / MIN,
      });
    }
  }
  // Oppositions of the outer planets (best seen: all night, closest, brightest).
  for (const id of ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const) {
    let t: Date = from;
    for (;;) {
      const at = A.SearchRelativeLongitude(A.Body[id], 0, t).date;
      if (at >= to) break;
      out.push({ kind: 'opposition', time: at, startTime: at, rate: PER_MIN * 2, look: id, fov: id === 'Mars' || id === 'Jupiter' || id === 'Saturn' ? 0.5 : 0.3, sub: id, body: id, visible: altitudeOf(A.Body[id], at, site) > 0 });
      t = new Date(at.getTime() + 30 * DAY);
    }
  }
  // Greatest elongations of Mercury and Venus (the best chance to see them).
  for (const id of ['Mercury', 'Venus'] as const) {
    let t: Date = from;
    for (;;) {
      const e = A.SearchMaxElongation(A.Body[id], t);
      const at = e.time.date;
      if (at >= to) break;
      out.push({
        kind: 'elongation',
        time: at,
        startTime: at,
        rate: PER_MIN * 2,
        look: id,
        fov: 40,
        sub: e.visibility,
        body: id,
        visible: true,
        elongation: e.elongation,
        visibility: e.visibility,
      });
      t = new Date(at.getTime() + 20 * DAY);
    }
  }
  // Equinoxes and solstices.
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
    const s = A.Seasons(y);
    for (const [k, t] of [
      ['marEquinox', s.mar_equinox],
      ['junSolstice', s.jun_solstice],
      ['sepEquinox', s.sep_equinox],
      ['decSolstice', s.dec_solstice],
    ] as const) {
      const at = t.date;
      if (at < from || at >= to) continue;
      out.push({ kind: 'season', time: at, startTime: at, rate: PER_MIN * 10, look: 'Sun', fov: 70, sub: k, visible: true });
    }
  }
  return out.sort((a, b) => a.time.getTime() - b.time.getTime());
}

/**
 * Fraction of the Sun's disc (radius rs) covered by the Moon's (radius rm) at a centre separation d,
 * all in the same angular unit: the lens-shaped overlap of two circles over the Sun's area.
 */
export function discOverlap(rs: number, rm: number, d: number): number {
  if (d >= rs + rm) return 0;
  if (d <= Math.abs(rm - rs)) return rm >= rs ? 1 : (rm * rm) / (rs * rs);
  const a = Math.acos(Math.max(-1, Math.min(1, (d * d + rs * rs - rm * rm) / (2 * d * rs))));
  const b = Math.acos(Math.max(-1, Math.min(1, (d * d + rm * rm - rs * rs) / (2 * d * rm))));
  const lens = rs * rs * (a - Math.sin(2 * a) / 2) + rm * rm * (b - Math.sin(2 * b) / 2);
  return Math.min(1, lens / (Math.PI * rs * rs));
}
