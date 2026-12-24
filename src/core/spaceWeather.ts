/**
 * Space weather as NOAA's Space Weather Prediction Center publishes it, read straight from its servers:
 * the planetary K index (measured, and expected for three days) and the OVATION map of where the polar
 * lights are likely some half an hour from now. Nothing is kept: without a connection there is nothing to show.
 */

const HOST = 'https://services.swpc.noaa.gov';
const DEG = Math.PI / 180;
/** Geomagnetic north pole (IGRF-14, 2025): as in bodies/Earth.ts. */
const POLE = { lat: 80.8, lon: -72.8 };
export const KP_HOURS = 3;

export interface KpStep {
  /** Start of its three hours. */
  time: Date;
  kp: number;
  /** Measured already (or estimated from the stations so far), not a forecast. */
  known: boolean;
}

export interface OvalMap {
  observed: Date;
  /** What time the map is for. */
  at: Date;
  /** 360 × 181, from 90° S north, from 0° E eastwards: chance of polar lights overhead (0–100 %). */
  chance: Uint8Array;
}

/** A time tag of theirs is UTC, whether it says so or not. */
const utc = (s: string) => new Date(/Z$|[+-]\d\d:\d\d$/.test(s) ? s : `${s.replace(' ', 'T')}Z`);

export function parseKp(rows: unknown): KpStep[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r: { time_tag?: string; kp?: number | string; observed?: string }) => ({ time: utc(r.time_tag ?? ''), kp: Number(r.kp), known: r.observed !== 'predicted' }))
    .filter((r) => Number.isFinite(r.kp) && Number.isFinite(r.time.getTime()));
}

export function parseOval(j: { 'Observation Time'?: string; 'Forecast Time'?: string; coordinates?: [number, number, number][] }): OvalMap | null {
  if (!j?.coordinates || j.coordinates.length < 60000) return null;
  const chance = new Uint8Array(360 * 181);
  for (const [lon, lat, p] of j.coordinates) chance[(Math.round(lat) + 90) * 360 + (((Math.round(lon) % 360) + 360) % 360)] = Math.min(100, Math.max(0, p));
  return { observed: utc(j['Observation Time'] ?? ''), at: utc(j['Forecast Time'] ?? ''), chance };
}

async function json(path: string): Promise<unknown> {
  const r = await fetch(`${HOST}${path}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export const fetchKp = async () => parseKp(await json('/products/noaa-planetary-k-index-forecast.json'));
export const fetchOval = async () => parseOval((await json('/json/ovation_aurora_latest.json')) as Parameters<typeof parseOval>[0]);

/** The step a moment falls in. */
export function kpAt(steps: readonly KpStep[], t: number): KpStep | undefined {
  return steps.find((s) => t >= s.time.getTime() && t < s.time.getTime() + KP_HOURS * 3_600_000);
}

/** The greatest Kp expected on each coming day (by the clock of `offsetMin` from UTC). */
export function kpDays(steps: readonly KpStep[], now: number, offsetMin: (d: Date) => number): { day: Date; kp: number }[] {
  const days = new Map<string, { day: Date; kp: number }>();
  for (const s of steps) {
    if (s.time.getTime() + KP_HOURS * 3_600_000 <= now) continue;
    const day = new Date(s.time.getTime() + offsetMin(s.time) * 60_000);
    const key = day.toISOString().slice(0, 10);
    const d = days.get(key);
    if (!d) days.set(key, { day, kp: s.kp });
    else d.kp = Math.max(d.kp, s.kp);
  }
  return [...days.values()];
}

/** NOAA's storm scale: 0 (none) to 5. */
export const stormLevel = (kp: number) => Math.max(0, Math.min(5, Math.floor(kp + 1 / 3 + 1e-6) - 4));

/** Latitude measured from the geomagnetic equator (deg). */
export function geomagneticLat(latDeg: number, lonDeg: number): number {
  const [a, b] = [latDeg * DEG, POLE.lat * DEG];
  return Math.asin(Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos((lonDeg - POLE.lon) * DEG)) / DEG;
}

/**
 * Kp at which the oval's edge comes overhead near midnight: NOAA's table (66.5° geomagnetic at Kp 0,
 * about 2° nearer the equator for each step). May come out above 9: no storm on the scale does it.
 */
export const kpOverhead = (geomagLat: number) => Math.max(0, (66.5 - Math.abs(geomagLat)) / 2.045);

/** Chance overhead, and the greatest within the `reach` (deg) from which tall lights still stand over the horizon. */
export function chanceAt(map: OvalMap, latDeg: number, lonDeg: number, reach = 9): { over: number; near: number } {
  const at = (la: number, lo: number) => map.chance[(Math.max(-90, Math.min(90, Math.round(la))) + 90) * 360 + (((Math.round(lo) % 360) + 360) % 360)];
  let near = 0;
  for (let la = Math.ceil(latDeg - reach); la <= latDeg + reach; la++) {
    if (Math.abs(la) > 90) continue;
    for (let lo = 0; lo < 360; lo++) {
      const c = Math.sin(la * DEG) * Math.sin(latDeg * DEG) + Math.cos(la * DEG) * Math.cos(latDeg * DEG) * Math.cos((lo - lonDeg) * DEG);
      if (c >= Math.cos(reach * DEG)) near = Math.max(near, at(la, lo));
    }
  }
  return { over: at(latDeg, lonDeg), near };
}
