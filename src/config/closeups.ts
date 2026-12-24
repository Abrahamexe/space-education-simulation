import { tx } from '../i18n/core.ts';
import { DEEP_SKY, type DeepDef, type Facts, type NebulaDef, type SystemDef } from './deepsky.ts';
import { EXTRAGALACTIC, type ExtraDef } from './extragalactic.ts';
import type { Landmark } from './universe.ts';
import { NOT_LANIAKEA, type PlaceGroup } from './universeMenu.ts';

/**
 * Everything beyond the Milky Way is listed, searched and drawn on the universe map. Here: the things
 * that were already a place of the map under another id (map id → id in EXTRAGALACTIC); their rich
 * card and, for the far ones, their close-up go with them.
 */
export const ON_MAP: Readonly<Record<string, string>> = {
  'lg-Andromeda (M31)': 'm31',
  'lg-Üçgen (M33)': 'm33',
  'lg-Sculptor': 'sculptor',
  virgo: 'virgo',
  '3c273': 'q3c273',
  ton618: 'ton618',
  macs0647jd: 'macs0647jd',
  gnz11: 'gnz11',
  jades14: 'jades14',
};

/** A nebula or a star of another galaxy. */
type OutsideDef = NebulaDef | SystemDef;

/** Farther than this (pc) a thing of DEEP_SKY is in the Magellanic Clouds, not in the Milky Way. */
const GALAXY_PC = 30_000;
const isOutside = (d: DeepDef): d is OutsideDef => d.distPc >= GALAXY_PC && (d.kind === 'nebula' || d.kind === 'system');
const OUTSIDE = DEEP_SKY.filter(isOutside);
const outsideIds: ReadonlySet<string> = new Set(OUTSIDE.map((d) => d.id));

/** The nearest groups of galaxies round the Local Group reach out to here (Mpc). */
const NEIGHBOUR_MPC = 5;

/** Whether a place at Laniakea's distance lies in its basin (undefined: the question does not arise). */
export function inLaniakea(place: Landmark): boolean | undefined {
  const d = place.distMpc ?? 0;
  return PLACES.includes(place) && d >= NEIGHBOUR_MPC && d < 215 ? !NOT_LANIAKEA.has(place.id) : undefined;
}

function groupOfExtra(d: ExtraDef): PlaceGroup {
  if (d.category === 'blackhole') return 'holes';
  if (d.menu === 'cluster') return 'clusters';
  if (d.menu === 'interacting') return 'odd';
  if (d.menu === 'deep') return 'lights';
  if (d.menu === 'virgo') return 'virgoGals';
  return d.distPc < NEIGHBOUR_MPC * 1e6 ? 'near' : 'galaxies';
}

const placeOf = (d: ExtraDef | OutsideDef, kind: Landmark['kind'], group: PlaceGroup, facts: Facts, frameMpc: number, nearMpc: number): Landmark => ({
  id: d.id,
  // "(BMB)" said which galaxy; the heading does that here.
  name: d.short.replace(/ \((BMB|LMC)\)$/, ''),
  kind,
  group,
  ra: d.ra,
  dec: d.dec,
  distMpc: d.distPc / 1e6,
  range: [0, Infinity],
  nearMpc,
  type: facts.type,
  text: facts.text,
  frameMpc,
});

/** The places of the map that come from the catalogues of things to see (LANDMARKS has the rest). */
export const PLACES: readonly Landmark[] = [
  ...OUTSIDE.map((d) => placeOf(d, d.kind === 'nebula' ? 'nebula' : 'star', 'clouds', d.facts, 0.02, 0.02)),
  ...EXTRAGALACTIC.filter((d) => !Object.values(ON_MAP).includes(d.id)).map((d) => {
    const mpc = d.distPc / 1e6;
    const kind = d.category === 'blackhole' ? 'blackhole' : d.menu === 'cluster' ? 'cluster' : 'galaxy';
    return placeOf(d, kind, groupOfExtra(d), d.facts.text ? d.facts : (d.hole?.facts ?? d.facts), Math.max(mpc * 0.4, 1.5), Math.max(mpc * 0.2, 1.2));
  }),
];

const MAP_OF = new Map([...Object.entries(ON_MAP).map(([map, id]) => [id, map] as const), ...PLACES.map((p) => [p.id, p.id] as const)]);

/** The place on the universe map of a thing beyond the Milky Way (undefined: it is in the Milky Way). */
export function mapIdOf(id: string): string | undefined {
  return MAP_OF.get(id);
}

/** Galaxies of the full list that stand on the map just now (UniverseHud.goEntry). */
const GUESTS = new Map<string, ExtraDef>();
export function setGuest(id: string, def: ExtraDef | null): void {
  if (def) GUESTS.set(id, def);
  else GUESTS.delete(id);
}

/** The extragalactic entry behind a place on the map. */
export function extraOf(mapId: string): ExtraDef | undefined {
  const guest = GUESTS.get(mapId);
  if (guest) return guest;
  const id = ON_MAP[mapId] ?? mapId;
  return EXTRAGALACTIC.find((d) => d.id === id);
}

/** The nebula or star of another galaxy behind a place on the map. */
export function outsideOf(mapId: string): OutsideDef | undefined {
  return OUTSIDE.find((d) => d.id === mapId);
}

/**
 * What is drawn on the map itself when flown to (CloseUps). The Local Group's members have
 * LocalGroupDeep: of them only the black hole in the middle is left to draw.
 */
export function closeUpOf(mapId: string): ExtraDef | undefined {
  const d = extraOf(mapId);
  if (!d || !mapId.startsWith('lg-')) return d;
  return d.hole ? { ...d, image: undefined, halo: undefined, stellar: undefined, nebula: undefined } : undefined;
}

/** Left out of the galaxy scene: its body stands on the universe map. (The spirals of the Local Group stay as its backdrop.) */
export function movedToMap(d: { id: string }): boolean {
  if (outsideIds.has(d.id)) return true;
  const map = mapIdOf(d.id);
  return map !== undefined && !map.startsWith('lg-');
}

/** The galaxies whose black hole can be visited: map id and the hole's name. */
export function holeNameOf(mapId: string): string | undefined {
  const d = extraOf(mapId);
  return d?.hole && d.image ? d.hole.short : undefined;
}

/** Says on a card whether a place belongs to our supercluster. */
export function laniakeaFact(place: Landmark): [string, string] | undefined {
  const inside = inLaniakea(place);
  if (inside === undefined) return undefined;
  return ['Laniakea', inside ? tx('İçinde (haritanın akış hesabı)') : tx('Dışında (haritanın akış hesabı)')];
}
