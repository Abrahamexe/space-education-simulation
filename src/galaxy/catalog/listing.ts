import { tx } from '../../i18n/core.ts';
import { entryNote } from './entryDef';
import type { CatalogEntry, CatalogKind } from './catalogs';

/** How a catalogue is laid out in the menu: which names people know, and who holds its records. */

/** Catalogue names of the well-known members of a kind (Messier, NGC, the first planet surveys). */
const KNOWN: Record<CatalogKind, (e: CatalogEntry) => boolean> = {
  holes: (e) => !!e.get('alt'),
  globulars: (e) => /^(M \d|NGC|IC|47|Omega)/.test(e.title),
  remnants: (e) => !!e.get('alt'),
  planetaries: (e) => /^(NGC|IC) /.test(e.name),
  hii: (e) => /^(Sh2|NGC|M )/.test(e.name),
  pulsars: (e) => (e.get('year') ?? 9999) <= 1975,
  open: (e) => /^(NGC|IC|Melotte|Collinder|Trumpler|Messier)/.test(e.name),
  systems: (e) => /^((Kepler|WASP|KELT|CoRoT|XO|TrES|TRAPPIST|HATS?-P)-\d{1,2}|(GJ|Gl|LHS|Wolf|Ross|HR) ?\d+)( |$)/.test(e.name) || / [A-Z][a-z]{2}( [A-C])?$/.test(e.name) || e.name.includes("'s "),
};
export const isKnown = (e: CatalogEntry): boolean => !!e.twin || KNOWN[e.kind](e);

/** Headings of the two parts of a catalogue's list. */
export const partTitles = (kind: CatalogKind): [string, string] => (kind === 'pulsars' ? [tx('İlk keşfedilenler (1967–1975)'), tx('Sonra keşfedilenler')] : [tx('Bilinen adlar'), tx('Yalnız katalog kodu olanlar')]);

/** The entry with the highest score (entries without one are left out). */
function top(list: readonly CatalogEntry[], score: (e: CatalogEntry) => number | null): CatalogEntry | null {
  let best: CatalogEntry | null = null;
  let bs = -Infinity;
  for (const e of list) {
    const s = score(e);
    if (s === null || !(s > bs)) continue;
    best = e;
    bs = s;
  }
  return best;
}

const minus = (x: number | null) => (x === null ? null : -x);
const width = (e: CatalogEntry) => e.distPc * (e.kind === 'remnants' ? e.get('majMin')! * 30 : e.get('radSec')!);
const nearest = (e: CatalogEntry) => -e.distPc;

const RECORDS: Record<CatalogKind, () => [string, (e: CatalogEntry) => number | null][]> = {
  // The nearest and the heaviest known (Gaia BH1, BH3) are not in this catalogue of X-ray binaries.
  holes: () => [[tx('en kısa yörüngeli'), (e) => minus(e.get('porbH'))]],
  globulars: () => [
    [tx('en yakın'), nearest],
    [tx('en parlak'), (e) => minus(e.get('mv'))],
    [tx('en uzak'), (e) => e.distPc],
  ],
  remnants: () => [
    [tx('en yakın'), nearest],
    [tx('en geniş'), width],
    [tx('radyoda en parlak'), (e) => e.get('flux')],
  ],
  planetaries: () => [
    [tx('en yakın'), nearest],
    [tx('en geniş'), width],
  ],
  // Most distances here come from the gas's speed: too rough to call a winner.
  hii: () => [],
  pulsars: () => [
    // Distances from the signal's delay can be off by half: only the measured ones compete.
    [tx('en yakın'), (e) => (e.get<string>('how') === 'D' ? null : -e.distPc)],
    [tx('en hızlı dönen'), (e) => minus(e.get('p'))],
    [tx('en yavaş dönen'), (e) => e.get('p')],
    [tx('en güçlü manyetik alan'), (e) => ((e.get('p1') ?? 0) > 0 ? e.get('p')! * e.get('p1')! : null)],
  ],
  open: () => [
    [tx('en yakın'), nearest],
    [tx('en kalabalık'), (e) => e.get('n')],
    // The age of a handful of stars is a guess.
    [tx('en yaşlı'), (e) => (e.get('n')! >= 100 ? e.get('logAge') : null)],
    [tx('en genç'), (e) => (e.get('n')! >= 100 ? minus(e.get('logAge')) : null)],
  ],
  systems: () => [
    [tx('en yakın'), nearest],
    [tx('en çok gezegenli'), (e) => e.get<readonly unknown[]>('planets').length],
    [tx('en uzak'), (e) => e.distPc],
  ],
};

/** The record holders of a catalogue, each once, with what for. */
export function records(kind: CatalogKind, list: readonly CatalogEntry[]): { e: CatalogEntry; note: string }[] {
  const out = new Map<CatalogEntry, string[]>();
  for (const [label, score] of RECORDS[kind]()) {
    const e = top(list, score);
    if (e) out.set(e, [...(out.get(e) ?? []), label]);
  }
  return [...out].map(([e, labels]) => ({ e, note: `${tx`Rekor: ${labels.join(', ')}`}${e.twin ? '' : ` · ${entryNote(e)}`}` }));
}
