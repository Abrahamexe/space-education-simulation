/**
 * What an object in orbit looks like, from its catalogue name. The catalogue gives neither shape nor size: families
 * whose makers published their dimensions get those (`known`), the rest a typical build of their group.
 */
export type OrbiterBuild = 'fin' | 'twin' | 'box' | 'cube' | 'drum' | 'geo' | 'nav' | 'iss' | 'tiangong' | 'stage' | 'torus' | 'spheres' | 'shard';

export interface OrbiterKind {
  /** One of each is built and shared. */
  key: string;
  build: OrbiterBuild;
  /** Width and length of its body (m). */
  body: readonly [number, number];
  /** Largest dimension, wings included (m). */
  sizeM: number;
  known: boolean;
  /** Skin of a rocket stage. */
  skin?: 'white' | 'silver' | 'foil' | 'gold' | 'dark';
}

type Stage = [RegExp, number, number, OrbiterKind['skin'], ('stage' | 'torus' | 'spheres')?];

/** Upper stages left in orbit: approximate diameter and length (m), rounded from the figures commonly published for them. */
const STAGES: readonly Stage[] = [
  [/^SL-8\b/, 2.4, 6, 'white'],
  [/^SL-16\b/, 3.9, 10.4, 'white'],
  [/^SL-(4|22|26|27)\b/, 2.7, 6.7, 'white'],
  [/^SL-(3|6)\b/, 2.5, 3, 'white'],
  [/^(SL-12|BLOCK DM)/, 3.7, 6.3, 'foil'],
  [/^BREEZE/, 4, 2.6, 'gold', 'torus'],
  [/^FREGAT/, 3.4, 1.5, 'foil', 'spheres'],
  [/^FALCON 9/, 3.7, 13.8, 'white'],
  [/CENTAUR/, 3.1, 11, 'silver'],
  [/AGENA/, 1.5, 6.3, 'silver'],
  [/^DELTA 4/, 4.5, 12.5, 'white'],
  [/^DELTA/, 2.4, 6, 'silver'],
  [/^ARIANE 5/, 5.4, 4.7, 'foil'],
  [/^ARIANE/, 2.6, 11, 'white'],
  [/^TITAN/, 3.1, 4.6, 'silver'],
  [/^IUS/, 2.9, 5.2, 'white'],
  [/^CZ-(3|5|7|8)/, 3, 12, 'white'],
  [/^CZ/, 3.4, 7.5, 'white'],
  [/^H-?2/, 4, 10, 'white'],
];

const kind = (key: string, build: OrbiterBuild, w: number, l: number, sizeM: number, known = false): OrbiterKind => ({ key, build, body: [w, l], sizeM, known });

const FIN = kind('fin', 'fin', 2.8, 1.4, 11, true);
const TWIN = kind('twin', 'twin', 4.1, 2.7, 30, true);
const IRIDIUM = kind('iridium', 'box', 1.5, 3.1, 9.4, true);
const FLEET = kind('fleet', 'box', 1, 1.3, 4.5);
const CUBE = kind('cube', 'cube', 0.1, 0.3, 0.9, true);
const NAV = kind('nav', 'nav', 2, 2.4, 17);
const GEO = kind('geo', 'geo', 2.4, 4.6, 34);
const DRUM = kind('drum', 'drum', 2.2, 3, 5);
const BOX = kind('box', 'box', 1.6, 2.6, 9);
const ISS = kind('iss', 'iss', 4.4, 60, 109, true);
const TIANGONG = kind('tiangong', 'tiangong', 4.2, 30, 55, true);
/** Pieces the radar can follow begin at about 10 cm; how big each one is, nobody has published. */
const SHARDS = [0, 1, 2, 3].map((i) => kind(`shard${i}`, 'shard', 0.3, 0.3, 0.3));
const PLAIN_STAGE: OrbiterKind = { ...kind('stage', 'stage', 2.8, 7, 7), skin: 'white' };
const MOTOR: OrbiterKind = { ...kind('motor', 'stage', 1.2, 1.7, 1.7), skin: 'dark' };

const stages = STAGES.map(([re, w, l, skin, build = 'stage'], i): [RegExp, OrbiterKind] => [re, { key: `stage${i}`, build, body: [w, l], sizeM: Math.max(w, l), known: true, skin }]);

/** Every kind there is, to build them all beforehand. */
export const ORBITER_KINDS: readonly OrbiterKind[] = [FIN, TWIN, IRIDIUM, FLEET, CUBE, NAV, GEO, DRUM, BOX, ISS, TIANGONG, ...SHARDS, PLAIN_STAGE, MOTOR, ...stages.map(([, k]) => k)];

export function orbiterKind(name: string, group: string, year: number, norad: number): OrbiterKind {
  switch (group) {
    case 'starlink':
      // The larger second generation has flown since 2023; the catalogue does not tell them apart.
      return year >= 2023 ? TWIN : FIN;
    case 'station':
      return norad === 25544 ? ISS : TIANGONG;
    case 'navigation':
      return NAV;
    case 'geo':
      // Until the eighties most were drums that spun, their cells all round.
      return year && year < 1984 ? DRUM : GEO;
    case 'debris':
      return SHARDS[norad % SHARDS.length];
    case 'rocket':
      return stages.find(([re]) => re.test(name))?.[1] ?? (/\b(AKM|PKM|MARCOPOLO|GOES|METEOSAT|FENGYUN|HIMAWARI|OPTUS|SMS|ATS|IABS)\b/.test(name) ? MOTOR : PLAIN_STAGE);
    case 'constellation':
      return /^IRIDIUM/.test(name) ? IRIDIUM : /^(FLOCK|LEMUR|KINEIS|TIANQI|HAWK)/.test(name) ? CUBE : FLEET;
    default:
      return year && year < 1975 ? DRUM : /^(NUSAT|BRO|CONNECTA|SITRO|YAM|GRUS|ION)/.test(name) ? CUBE : BOX;
  }
}
