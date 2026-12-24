import { parseTle, STATION_MODULE, type TleElements } from './tle.ts';

export { parseTle, tleState, TLE_VALID_DAYS, type TleElements } from './tle.ts';

/** Fetched elements are kept (localStorage) and refreshed after this long (CelesTrak asks for no more than every few hours). */
const CACHE_MS = 6 * 3600 * 1000;
/** CelesTrak does not answer from every network: no longer than this before its copy is asked (ms). */
export const CELESTRAK_WAIT_MS = 6000;

/** One object's element set as three lines (name, line 1, line 2): from CelesTrak, or a public copy of it. */
export async function tleText(norad: number): Promise<string> {
  try {
    const res = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${norad}&FORMAT=TLE`, { signal: AbortSignal.timeout(CELESTRAK_WAIT_MS) });
    if (!res.ok) throw new Error(String(res.status));
    return await res.text();
  } catch {
    // The copy may hold a station's plan for days ahead: its module's set is from tracking.
    const id = STATION_MODULE[norad] ?? norad;
    const res = await fetch(`https://tle.ivanstanojevic.me/api/tle/${id}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(CELESTRAK_WAIT_MS) });
    if (!res.ok) throw new Error(String(res.status));
    const j = (await res.json()) as { name?: unknown; line1?: unknown; line2?: unknown };
    const own = (l: unknown) => String(l).replace(/^(\d) .{5}/, `$1 ${String(norad).padStart(5, '0')}`);
    return [String(j.name), own(j.line1), own(j.line2)].join('\n');
  }
}

/** Current elements for a NORAD catalogue number (cached; null when offline and nothing cached). */
export async function fetchTle(norad: number): Promise<TleElements | null> {
  const key = `space.tle.${norad}`;
  let cached: { t: number; l1: string; l2: string } | null = null;
  try {
    cached = JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    cached = null;
  }
  if (cached && Date.now() - cached.t < CACHE_MS && cached.l1[7] !== 'C') return parseTle(cached.l1, cached.l2);
  try {
    const lines = (await tleText(norad)).split(/\r?\n/).map((s) => s.trimEnd());
    const i = lines.findIndex((s) => s.startsWith('1 '));
    const el = i >= 0 ? parseTle(lines[i], lines[i + 1] ?? '') : null;
    if (!el) throw new Error('no TLE');
    try {
      localStorage.setItem(key, JSON.stringify({ t: Date.now(), l1: lines[i], l2: lines[i + 1] }));
    } catch {
      /* storage full or blocked: fine */
    }
    return el;
  } catch {
    return cached ? parseTle(cached.l1, cached.l2) : null;
  }
}
