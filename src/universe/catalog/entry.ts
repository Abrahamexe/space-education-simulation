/**
 * The named galaxies of Laniakea (public/data/universe/galaxies.json.z, scripts/build-galaxy-list.mjs):
 * one entry of the list, and the body it becomes when flown to. Pure: the tests read it too.
 */
import type { ExtraDef } from '../../config/extragalactic';
import { FRAME, type GalaxyPaint } from './paint.ts';

const DEG = Math.PI / 180;

/** Where a distance comes from: measured (M Cosmicflows-4, N Cosmicflows-3, P PHANGS), its cluster's (C), from its speed (K, Z). */
export type DistanceSource = 'M' | 'N' | 'P' | 'C' | 'K' | 'Z';

export interface GalaxyEntry {
  /** `cat-galaxies-<name>`, or the place of the map that already shows it. */
  id: string;
  /** "NGC 4303". */
  name: string;
  /** "M61 (NGC 4303)". */
  title: string;
  messier: number | null;
  /** Its name in English books: found by it, not shown. */
  common: string;
  ra: number;
  dec: number;
  distMpc: number;
  /** Error of a measured distance (Mpc). */
  err: number | null;
  how: DistanceSource;
  /** Hubble type: "SBbc", "E", "" when it is not known. */
  type: string;
  /** Diameters on the sky (arcmin), and the longer one's position angle (north through east). */
  maj: number;
  min: number;
  pa: number;
  mag: number | null;
  /** Speed away from us (heliocentric, km/s). */
  cz: number | null;
  /** The hand-made place that is this galaxy. */
  twin?: string;
}

type Row = [string, number, number, number, number | null, DistanceSource, string, number, number, number | null, number | null, number | null, number | null, string];

export const PAGE = 'galaxies';
export const isEntryId = (id: string): boolean => id.startsWith(`cat-${PAGE}-`);

export function readList(json: { rows: unknown[] }): GalaxyEntry[] {
  return (json.rows as Row[]).map(([name, ra, dec, distMpc, err, how, type, maj, min, pa, mag, cz, messier, common]) => ({
    id: `cat-${PAGE}-${name}`,
    name,
    title: messier ? `M${messier} (${name})` : name,
    messier,
    common,
    ra,
    dec,
    distMpc,
    err: err || null,
    how,
    type,
    maj,
    min: Math.min(min || maj, maj),
    pa: pa ?? 0,
    mag,
    cz,
  }));
}

/** A place of the map that may be one of the list. */
export interface Known {
  id: string;
  /** Every name it goes by. */
  names: string;
  ra: number;
  dec: number;
}

/** Marks the entries that already stand on the map with a body of their own. */
export function markTwins(list: readonly GalaxyEntry[], places: readonly Known[]): void {
  const byName = new Map<string, string>();
  for (const p of places)
    for (const m of p.names.matchAll(/\b(NGC|IC) ?(\d+)((?:[/–-]\d+)*)/g)) {
      byName.set(`${m[1]} ${m[2]}`, p.id);
      // "NGC 4038/4039", "NGC 4567/8": a pair in one picture.
      for (const x of m[3].match(/\d+/g) ?? []) byName.set(`${m[1]} ${m[2].slice(0, Math.max(0, m[2].length - x.length))}${x}`, p.id);
    }
  for (const e of list) {
    e.twin = byName.get(e.name);
    if (e.twin) continue;
    const c = Math.cos(e.dec * DEG);
    let best = 0.6 / 60;
    for (const p of places) {
      const dRa = Math.abs(((e.ra - p.ra + 540) % 360) - 180) * c;
      const d = Math.hypot(dRa, e.dec - p.dec);
      if (d < best) [best, e.twin] = [d, p.id];
    }
  }
}

export type Shape = 'elliptical' | 'lens' | 'spiral' | 'barred' | 'irregular' | 'unknown';

export function shapeOf(type: string): Shape {
  if (/^E(\?|$)/.test(type)) return 'elliptical';
  if (/^(E-S0|S0$)/.test(type)) return 'lens';
  if (/^SB/.test(type)) return 'barred';
  if (/^I/.test(type)) return 'irregular';
  return /^S[^?]/.test(type) ? 'spiral' : 'unknown';
}

const STAGE: Record<string, number> = { '0-a': 0, a: 1, ab: 2, b: 3, bc: 4, c: 5, cd: 6, d: 7, m: 9 };

/** How it would look: what the painter needs (null: an elliptical, drawn as a body of stars). */
export function paintOf(e: GalaxyEntry): GalaxyPaint | null {
  const shape = shapeOf(e.type);
  if (shape === 'elliptical') return null;
  const q = Math.min(1, Math.max(0.05, e.min / e.maj));
  const m = /^S(A?B)?(0-a|[a-dm]+)/.exec(e.type.replace(/^SA(?!B)/, 'S'));
  const stage = shape === 'irregular' ? 10 : (STAGE[m?.[2] ?? ''] ?? 4);
  // How thin the disc is seen from the side: lens-shaped ones are the thickest.
  const thin = shape === 'lens' ? 0.25 : stage >= 5 ? 0.13 : 0.2;
  const inc = Math.acos(Math.sqrt(Math.max(0, (q * q - thin * thin) / (1 - thin * thin)))) / DEG;
  let seed = 7;
  for (const c of e.name) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  return {
    look: shape === 'lens' ? 'lens' : shape === 'irregular' ? 'irregular' : 'spiral',
    stage,
    bar: /^(SB|IB)/.test(e.type) ? 1 : /^(SAB|IAB)/.test(e.type) ? 0.5 : 0,
    q,
    // Between a tilted disc and one seen from the side the body has no model: to the nearer of the two.
    incDeg: inc > 80 ? 90 : Math.min(inc, 78),
    majorDeg: (((90 + e.pa) % 180) + 180) % 180,
    seed,
  };
}

/** Light years across. */
export const acrossLy = (e: GalaxyEntry): number => e.distMpc * 1e6 * (e.maj / 60) * DEG * 3.26156;

/** The body: a painted picture given depth like a photograph, or an elliptical's stars. */
export function bodyOf(e: GalaxyEntry, facts: ExtraDef['facts']): ExtraDef {
  const distPc = e.distMpc * 1e6;
  const majPc = distPc * (e.maj / 60) * DEG;
  const base = { id: e.id, name: e.title, short: e.messier ? `M${e.messier}` : e.name, category: 'galaxy' as const, menu: 'galaxy' as const, ra: e.ra, dec: e.dec, distPc, facts };
  const p = paintOf(e);
  if (!p) {
    // Half the light falls within a third or so of the catalogue's radius (Virgo's bright ellipticals: 2.9–4).
    const rePc = majPc / 2 / 3.3;
    return { ...base, framePc: rePc * 9, stellar: { rePc, axisRatio: Math.max(0.3, e.min / e.maj), paDeg: e.pa, color: [1, 0.8, 0.56], brightness: 0.3, clusters: Math.min(600, Math.round((majPc / 1000) ** 2 * 0.25)) } };
  }
  const f = 1 / FRAME;
  const depth =
    p.look === 'irregular' ? ({ model: 'ellipsoid', radius: f * 0.5, depth: 0.45, extent: f * 0.72 } as const)
    : p.incDeg > 80 ? ({ model: 'edge', majorDeg: p.majorDeg, length: f * 0.56, bulge: f * 0.12 } as const)
    : ({ model: 'disc', incDeg: p.incDeg, majorDeg: p.majorDeg, bulge: 0.05 * f, thick: 0.006 * f, extent: f * 0.72 } as const);
  return { ...base, framePc: majPc * 1.7, image: { file: `painted/${e.id}`, aspect: 1, widthPc: majPc * FRAME, anchor: [0.5, 0.5], onSky: [0, 1], depth, brightness: 1 } };
}
