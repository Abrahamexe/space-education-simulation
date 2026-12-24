import { Vector3 } from 'three';
import { DEEP_SKY, type Category } from '../../config/deepsky';
import { equatorialToScene } from '../../physics/frames';
import made from '../../data/generated/catalogs.json';
import { tx } from '../../i18n/core.ts';
import { inflate } from '../../utils/inflate.ts';

/**
 * The Milky Way's full catalogues (scripts/build-catalogs.mjs): some 15 000 objects with a measured
 * distance. A kind's file is read the first time it is asked for.
 */
export type CatalogKind = 'holes' | 'globulars' | 'remnants' | 'planetaries' | 'hii' | 'pulsars' | 'open' | 'systems';

export interface CatalogInfo {
  /** Heading of its list. */
  title: string;
  /** Tab over the list. */
  /** Whose work it is. */
  source: string;
  count: number;
  color: readonly [number, number, number];
}

const n = made.counts as Record<CatalogKind, number>;
export const CATALOGS: Record<CatalogKind, CatalogInfo> = {
  holes: { title: tx('Kara delikler'), source: 'BlackCAT (Corral-Santana 2016)', count: n.holes, color: [1, 0.55, 0.2] },
  globulars: { title: tx('Küresel kümeler'), source: 'Harris 2010', count: n.globulars, color: [1, 0.8, 0.45] },
  remnants: { title: tx('Süpernova kalıntıları'), source: 'Green 2025, Ranasinghe & Leahy 2022', count: n.remnants, color: [0.45, 0.85, 1] },
  planetaries: { title: tx('Gezegenimsi bulutsular'), source: 'Chornay & Walton 2021 (Gaia)', count: n.planetaries, color: [0.35, 0.95, 0.8] },
  hii: { title: tx('Yıldız doğum bölgeleri'), source: 'WISE (Anderson 2014), Foster & Brunt 2015', count: n.hii, color: [1, 0.36, 0.5] },
  pulsars: { title: tx('Pulsarlar'), source: 'ATNF 2.9', count: n.pulsars, color: [0.55, 0.7, 1] },
  open: { title: tx('Açık kümeler'), source: 'Hunt & Reffert 2024 (Gaia)', count: n.open, color: [0.78, 0.88, 1] },
  systems: { title: tx('Gezegen sistemleri'), source: tx`NASA Ötegezegen Arşivi, ${made.made}`, count: n.systems, color: [1, 0.9, 0.55] },
};
export const CATALOG_KINDS = Object.keys(CATALOGS) as CatalogKind[];

export type Cell = string | number | null | readonly unknown[];

export interface CatalogEntry {
  kind: CatalogKind;
  id: string;
  /** Catalogue name, and the one shown (its common name first, where it has one). */
  name: string;
  title: string;
  ra: number;
  dec: number;
  distPc: number;
  position: Vector3;
  /** The hand-made destination this is, if any: shown and visited instead. */
  twin: string | null;
  /** The other columns, by name. */
  get: <T extends Cell = number | null>(col: string) => T;
}

/** Hand-made destinations each catalogue may hold too, and how far apart (deg) the two positions may lie. */
const TWINS: Record<CatalogKind, { cats: readonly Category[]; deg: number }> = {
  holes: { cats: ['blackhole'], deg: 0.03 },
  globulars: { cats: ['cluster'], deg: 0.1 },
  remnants: { cats: ['nebula', 'pulsar'], deg: 0.25 },
  planetaries: { cats: ['nebula'], deg: 0.03 },
  hii: { cats: ['birth', 'nebula'], deg: 0.12 },
  pulsars: { cats: ['pulsar', 'nebula'], deg: 0.015 },
  open: { cats: ['cluster'], deg: 0.35 },
  systems: { cats: ['system', 'pulsar', 'dwarf', 'variable', 'giant'], deg: 0.06 },
};

const titleOf = (kind: CatalogKind, name: string, alt: string): string => {
  // "_P" marks a pulsar whose name is still provisional.
  if (kind === 'pulsars') return `PSR ${name.replace(/_P$/, '')}`;
  // "N. Mon 1975=V616 Mon": the lasting name of the two.
  if (kind === 'holes') alt = alt.replace(/^.*=/, '');
  if (!alt || kind === 'open' || kind === 'hii') return name;
  // Harris' second names: only Messier's numbers and two famous ones are better known than the first.
  if (kind === 'globulars' && !/^(M \d|47 Tuc|omega)/.test(alt)) return `${name} (${alt})`;
  return `${alt.replace(/^\((.*)\)$/, '$1').replace(/^omega Cen$/, 'Omega Centauri')} (${name})`;
};

const loaded = new Map<CatalogKind, readonly CatalogEntry[]>();
const loading = new Map<CatalogKind, Promise<readonly CatalogEntry[]>>();

/** A kind's entries if they are here already. */
export const catalogNow = (kind: CatalogKind): readonly CatalogEntry[] | undefined => loaded.get(kind);

/** A kind's entries, near to far. */
export function catalog(kind: CatalogKind): Promise<readonly CatalogEntry[]> {
  let p = loading.get(kind);
  if (!p) {
    p = read(kind);
    // A failed download may be tried again.
    p.catch(() => loading.delete(kind));
    loading.set(kind, p);
  }
  return p;
}

async function read(kind: CatalogKind): Promise<readonly CatalogEntry[]> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/catalog/${kind}.json.z`);
  if (!r.ok) throw new Error(`${r.status} ${kind}.json.z`);
  const { cols, rows } = JSON.parse(new TextDecoder().decode(await inflate(await r.arrayBuffer()))) as { cols: string[]; rows: Cell[][] };
  const at = new Map(cols.map((c, i) => [c, i]));
  const alt = at.get('alt');
  const { cats, deg } = TWINS[kind];
  const cos = Math.cos((deg * Math.PI) / 180);
  const known = DEEP_SKY.filter((d) => cats.includes(d.category)).map((d) => ({ d, dir: equatorialToScene(d.ra, d.dec) }));
  const out = rows.map((row, i): CatalogEntry => {
    const [name, ra, dec, distPc] = row as [string, number, number, number];
    const dir = equatorialToScene(ra, dec);
    // Two sources' distances differ: a third either way is the same object (remnants': more).
    const twin = known.find((k) => k.dir.dot(dir) > cos && Math.abs(Math.log(k.d.distPc / distPc)) < (kind === 'remnants' ? 0.6 : 0.45));
    return {
      kind,
      id: `cat-${kind}-${i}`,
      name,
      title: twin && kind !== 'hii' ? twin.d.short : titleOf(kind, name, alt === undefined ? '' : String(row[alt] ?? '')),
      ra,
      dec,
      distPc,
      position: dir.multiplyScalar(distPc),
      twin: twin?.d.id ?? null,
      get: <T extends Cell>(c: string) => (at.has(c) ? row[at.get(c)!] : null) as T,
    };
  });
  loaded.set(kind, out);
  return out;
}
