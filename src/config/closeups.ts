import { EXTRAGALACTIC, type ExtraDef } from './extragalactic.ts';

/**
 * Things beyond the Milky Way that have a place on the universe map: they are listed and searched
 * there, not in the galaxy view's menu. Their rich card and, for the far ones, their close-up go
 * with them. Map id → id in EXTRAGALACTIC.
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

const MAP_OF = new Map(Object.entries(ON_MAP).map(([map, id]) => [id, map]));

/** The place on the universe map of an extragalactic thing, if it has one. */
export function mapIdOf(extraId: string): string | undefined {
  return MAP_OF.get(extraId);
}

/** The extragalactic entry behind a place on the map. */
export function extraOf(mapId: string): ExtraDef | undefined {
  const id = ON_MAP[mapId];
  return id === undefined ? undefined : EXTRAGALACTIC.find((d) => d.id === id);
}

/** Drawn on the map itself when flown to (CloseUps); the Local Group's members have LocalGroupDeep. */
export function closeUpOf(mapId: string): ExtraDef | undefined {
  return mapId.startsWith('lg-') ? undefined : extraOf(mapId);
}

/** Left out of the galaxy scene: its body stands on the universe map. */
export function movedToMap(d: ExtraDef): boolean {
  const map = mapIdOf(d.id);
  return map !== undefined && !map.startsWith('lg-');
}
