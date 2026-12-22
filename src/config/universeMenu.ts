import type { UniverseScale } from '../ui/scalePath';

/**
 * The universe map's left menu, per scale: the places listed one per line (like the planets), near to
 * far. Everything else of that scale sits in the groups below them (`groupOf`).
 */
export const MAIN_PLACES: Readonly<Record<UniverseScale, readonly string[]>> = {
  local: [
    'mw',
    'lg-Büyük Macellan Bulutu',
    'lg-Küçük Macellan Bulutu',
    'lg-NGC 6822',
    'lg-IC 1613',
    'lg-Andromeda (M31)',
    'lg-IC 10',
    'lg-Üçgen (M33)',
    'lg-NGC 55',
    'lg-NGC 300',
  ],
  laniakea: ['mw', 'virgo', 'centaurus', 'hydra', 'ga', 'perseus', 'coma', 'shapley'],
  web: ['mw', 'cfa2wall', 'shapley', 'bootes', 'vela', 'sloanwall', 'giantvoid', '3c273'],
  observable: ['mw', 'saraswati', 'giantarc', 'hugelqg', 'hcbwall', 'ton618', 'gnz11', 'jades14', 'cmb'],
};

export type PlaceGroup = 'mwSats' | 'm31Sats' | 'edge' | 'clusters' | 'walls' | 'voids' | 'lights' | 'evidence';

/** The groups in the order they are listed. */
export const PLACE_GROUPS: readonly PlaceGroup[] = ['mwSats', 'm31Sats', 'edge', 'clusters', 'walls', 'voids', 'lights', 'evidence'];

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

/** The group of a place that has no line of its own. `sub` is the Local Group catalogue's subgroup. */
export function groupOf(kind: string, sub?: string): PlaceGroup | null {
  if (sub !== undefined) return sub === 'MW' ? 'mwSats' : sub === 'M31' ? 'm31Sats' : 'edge';
  if (kind === 'home') return null;
  if (kind === 'wall') return 'walls';
  if (kind === 'void') return 'voids';
  if (kind === 'evidence') return 'evidence';
  if (kind === 'quasar' || kind === 'galaxy' || kind === 'spot' || kind === 'edge') return 'lights';
  return 'clusters';
}
