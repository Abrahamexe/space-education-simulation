import type { UniverseScale } from '../ui/scalePath';

/** The Local Group's three spirals: a list of their own at the head of its menu. */
const BIG: ReadonlySet<string> = new Set(['mw', 'lg-Andromeda (M31)', 'lg-Üçgen (M33)']);

export type PlaceGroup = 'big' | 'mwSats' | 'clouds' | 'm31Sats' | 'edge' | 'near' | 'galaxies' | 'virgoGals' | 'odd' | 'groups' | 'clusters' | 'holes' | 'walls' | 'voids' | 'lights';

/** The groups in the order they are listed. */
export const PLACE_GROUPS: readonly PlaceGroup[] = ['big', 'mwSats', 'clouds', 'm31Sats', 'edge', 'near', 'galaxies', 'virgoGals', 'odd', 'groups', 'clusters', 'holes', 'walls', 'voids', 'lights'];

/** The Local Group holds together to about here (Mpc); what lies beyond belongs to other small groups. */
export const LOCAL_GROUP_MPC = 1.5;

/**
 * Nearer than 215 Mpc but not of Laniakea: outside the basin the map works out from the galaxy flow
 * (public/data/universe/basin.bin; tests/universe/places.test.ts checks this list against it). They are
 * listed with the cosmic web.
 */
export const NOT_LANIAKEA: ReadonlySet<string> = new Set([
  'ngc7252', 'perseuscl', 'arp220', 'stephan', 'mice', 'df44', 'tadpole', 'cartwheel', 'hoag',
  'perseus', 'coma', 'ophiuchus', 'shapley', 'cfa2wall', 'quipu', 'repeller',
]);

/** Farthest distance (Mpc) of each scale's own places. */
const REACH: Readonly<Record<UniverseScale, number>> = { local: LOCAL_GROUP_MPC, laniakea: 215, web: 1300, observable: Infinity };

/** The scale a place belongs to: by what it is a part of, then by its distance. */
export function scaleOfPlace(id: string, distMpc: number): UniverseScale {
  // The void we may sit in is centred on us but is 600 Mpc wide.
  if (id === 'kbc' || NOT_LANIAKEA.has(id)) return 'web';
  if (distMpc < REACH.local) return 'local';
  if (distMpc < REACH.laniakea) return 'laniakea';
  return distMpc < REACH.web ? 'web' : 'observable';
}

/** The heading a place is listed under. `sub` is the Local Group catalogue's subgroup, `own` the place's own heading. */
export function groupOf(kind: string, sub?: string, id?: string, own?: PlaceGroup, distMpc = 0): PlaceGroup {
  if (own) return own;
  if (kind === 'home' || (id && BIG.has(id))) return 'big';
  if (sub !== undefined) return sub === 'MW' ? 'mwSats' : sub === 'M31' ? 'm31Sats' : distMpc < LOCAL_GROUP_MPC ? 'edge' : 'near';
  if (kind === 'wall') return 'walls';
  if (kind === 'void') return 'voids';
  if (kind === 'quasar' || kind === 'galaxy' || kind === 'spot' || kind === 'edge') return 'lights';
  return 'clusters';
}
