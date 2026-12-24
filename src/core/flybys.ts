/** Asteroids passing near the Earth: public/data/asteroids.json, made by scripts/fetch-asteroids.mjs (JPL). */

export const LUNAR_KM = 384_400;
/** Barycentric time runs this much ahead of UTC (days). */
const TDB_UTC = 69.2 / 86_400;

export interface Flyby {
  id: string;
  name: string;
  /** Closest: date (JD, TDB), distance from the Earth's centre (km), speed past it (km/s). */
  jd: number;
  km: number;
  v: number;
  /** Absolute magnitude; diameter (m) where it has been measured. */
  h: number;
  d?: number;
  /** Uncertainty of the date (minutes). */
  sigma: number | null;
  /** Hours from the closest point, and the places then (km, ecliptic J2000, from the Earth's centre). */
  t: number[];
  p: number[];
}

export interface FlybyList {
  /** When the list was made, and how far it goes. */
  date: string;
  until: string;
  items: Flyby[];
}

/** Closest approach, JD UTC. */
export const flybyJd = (f: Flyby) => f.jd - TDB_UTC;
/** An id for a link: name and day. */
export const flybyId = (f: Flyby) => `as-${f.id.replace(/\W/g, '_')}-${Math.floor(f.jd)}`;

/** Where it is at a date (JD, UTC); false outside its table. */
export function flybyAt(f: Flyby, jdUtc: number, out: { x: number; y: number; z: number }): boolean {
  const h = (jdUtc - flybyJd(f)) * 24;
  const { t, p } = f;
  const n = t.length;
  if (h < t[0] || h > t[n - 1]) return false;
  let i = 0;
  while (i < n - 2 && h > t[i + 1]) i++;
  const k = (h - t[i]) / (t[i + 1] - t[i]);
  const at = (c: number) => p[i * 3 + c] + (p[i * 3 + 3 + c] - p[i * 3 + c]) * k;
  out.x = at(0);
  out.y = at(1);
  out.z = at(2);
  return true;
}

/** Diameter (m): measured, or the range its brightness allows (a surface reflecting 25 % … 5 % of the light). */
export function flybySize(f: Flyby): { low: number; high: number; measured: boolean } {
  if (f.d) return { low: f.d, high: f.d, measured: true };
  const at = (albedo: number) => (1_329_000 / Math.sqrt(albedo)) * 10 ** (-f.h / 5);
  return { low: at(0.25), high: at(0.05), measured: false };
}
