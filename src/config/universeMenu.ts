import type { UniverseScale } from '../ui/scalePath';

/** The Local Group's three spirals: a list of their own at the head of its menu. */
const BIG: ReadonlySet<string> = new Set(['mw', 'lg-Andromeda (M31)', 'lg-Üçgen (M33)']);

export type PlaceGroup = 'big' | 'mwSats' | 'm31Sats' | 'edge' | 'clusters' | 'walls' | 'voids' | 'lights' | 'evidence';

/** The groups in the order they are listed. */
export const PLACE_GROUPS: readonly PlaceGroup[] = ['big', 'mwSats', 'm31Sats', 'edge', 'clusters', 'walls', 'voids', 'lights', 'evidence'];

/** Farthest distance (Mpc) of each scale's own places. */
const REACH: Readonly<Record<UniverseScale, number>> = { local: 5, laniakea: 215, web: 1300, observable: Infinity };

/** The scale a place belongs to, by its distance. */
export function scaleOfPlace(id: string, distMpc: number): UniverseScale {
  // The void we may sit in is centred on us but is 600 Mpc wide.
  if (id === 'kbc') return 'web';
  if (distMpc < REACH.local) return 'local';
  if (distMpc < REACH.laniakea) return 'laniakea';
  return distMpc < REACH.web ? 'web' : 'observable';
}

/** The heading a place is listed under. `sub` is the Local Group catalogue's subgroup. */
export function groupOf(kind: string, sub?: string, id?: string): PlaceGroup {
  if (kind === 'home' || (id && BIG.has(id))) return 'big';
  if (sub !== undefined) return sub === 'MW' ? 'mwSats' : sub === 'M31' ? 'm31Sats' : 'edge';
  if (kind === 'wall') return 'walls';
  if (kind === 'void') return 'voids';
  if (kind === 'evidence') return 'evidence';
  if (kind === 'quasar' || kind === 'galaxy' || kind === 'spot' || kind === 'edge') return 'lights';
  return 'clusters';
}
