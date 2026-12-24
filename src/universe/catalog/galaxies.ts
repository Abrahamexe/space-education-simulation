import { inflate } from '../../utils/inflate';
import { markTwins, readList, type GalaxyEntry, type Known } from './entry.ts';

let list: GalaxyEntry[] | null = null;
let loading: Promise<GalaxyEntry[]> | null = null;

/** Set by the interface: the places of the map that may be in the list too. */
let places: readonly Known[] = [];
export const setKnown = (p: readonly Known[]): void => void (places = p);

/** The list, near to far; fetched when it is first asked for. */
export function galaxies(): Promise<GalaxyEntry[]> {
  return (loading ??= fetch(`${import.meta.env.BASE_URL}data/universe/galaxies.json.z`)
    .then((r) => {
      if (!r.ok) throw new Error(`galaxies ${r.status}`);
      return r.arrayBuffer();
    })
    .then(inflate)
    .then((b) => {
      const l = readList(JSON.parse(new TextDecoder().decode(b)) as { rows: unknown[] });
      markTwins(l, places);
      return (list = l);
    })
    .catch((e: unknown) => {
      loading = null;
      throw e;
    }));
}

/** The list if it is here. */
export const galaxiesNow = (): GalaxyEntry[] | null => list;

/** Entries in the list (scripts/build-galaxy-list.mjs): shown before it is fetched. */
export const GALAXY_COUNT = 3799;
