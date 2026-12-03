/**
 * Playground ("Oyun alanı"): the Solar System as an N-body sandbox.
 * GM values: JPL DE440 (system masses for planets with moons, since the
 * moons ride along with their planet); dwarf planets from JPL SBDB.
 */
import { KM_PER_AU, SECONDS_PER_DAY } from './astro';
import { tx } from '../i18n/core.ts';

type RGB = readonly [number, number, number];

/** km³/s² → AU³/day². */
export const GM_KM_TO_AU = (SECONDS_PER_DAY * SECONDS_PER_DAY) / (KM_PER_AU * KM_PER_AU * KM_PER_AU);

export const GM_KM3S2: Record<string, number> = {
  sun: 132_712_440_041.279,
  mercury: 22_031.869,
  venus: 324_858.592,
  earth: 403_503.236, // Earth + Moon
  mars: 42_828.376,
  jupiter: 126_712_764.1,
  saturn: 37_940_584.84,
  uranus: 5_794_556.4,
  neptune: 6_836_527.1,
  ceres: 62.63,
  pluto: 975.5, // Pluto + Charon
  haumea: 267.4,
  makemake: 207,
  eris: 1108,
  halley: 0,
};

const M_JUP_IN_SUN = 9.5458e-4;
const M_EARTH_IN_SUN = 3.003e-6;
const R_SUN_KM = 695_700;

export type AddKind =
  | 'bh'
  | 'quasar'
  | 'ns'
  | 'magnetar'
  | 'wd'
  | 'browndwarf'
  | 'rd'
  | 'sunlike'
  | 'bluegiant'
  | 'wolfrayet'
  | 'jupiter'
  | 'earth'
  | 'neptune'
  | 'planet9'
  | 'moonlike'
  | 'interstellar';
export type MassUnit = 'sun' | 'jup' | 'earth';

export interface AddPreset {
  kind: AddKind;
  name: string;
  /** Short description for the palette. */
  hint: string;
  /** Default mass and the unit the form shows. */
  mass: number;
  unit: MassUnit;
  /** Radius, km (black holes: from the mass). */
  radiusKm: number;
  /** Surface temperature, K (stars). */
  tempK?: number;
  /** How it is drawn. */
  look: 'hole' | 'pulsar' | 'star' | 'planet';
  texture?: string;
  color: RGB;
  /** Quick mass choices (value in `unit`, label). */
  masses?: readonly (readonly [number, string])[];
  /** Pulsars: high-energy output relative to a Vela-like pulsar (magnetars ~10x, steady emission only). */
  heScale?: number;
}

/** Eddington luminosity per solar mass, L☉. */
export const L_EDD_PER_SUN = 3.2e4;
/** A quasar shines at ~8 % of Eddington (TON 618: 4·10¹⁰ M☉ → ~10¹⁴ L☉). */
export const QUASAR_EDDINGTON = 0.08;

export const ADD_PRESETS: readonly AddPreset[] = [
  {
    kind: 'bh', name: tx('Kara delik'), hint: tx('Işığı bile yutan çekim'), mass: 10, unit: 'sun', radiusKm: 0, look: 'hole', color: [1, 0.6, 0.3],
    masses: [[1, '1 M☉'], [10, '10 M☉'], [100, '100 M☉'], [4.3e6, 'Sgr A*'], [6.5e9, 'M87*'], [4.07e10, 'TON 618']],
  },
  {
    kind: 'quasar', name: tx('Kuasar (beslenen dev kara delik)'), hint: tx('TON 618 gibi: diskiyle bir galaksiden parlak'), mass: 4.07e10, unit: 'sun', radiusKm: 0, look: 'hole', color: [0.75, 0.82, 1],
    masses: [[1e8, tx('100 milyon M☉')], [2.6e8, '3C 273'], [6.5e9, 'M87*'], [4.07e10, 'TON 618']],
  },
  { kind: 'ns', name: tx('Nötron yıldızı (pulsar)'), hint: tx('1,4 Güneş kütlesi, 24 km çap'), mass: 1.4, unit: 'sun', radiusKm: 12, look: 'pulsar', color: [0.6, 0.78, 1], masses: [[1.2, '1,2 M☉'], [1.4, '1,4 M☉'], [2, '2 M☉']] },
  { kind: 'magnetar', name: tx('Magnetar'), hint: tx('Manyetik alanı en güçlü nötron yıldızı'), mass: 1.4, unit: 'sun', radiusKm: 12, look: 'pulsar', color: [0.85, 0.6, 1], heScale: 10 },
  { kind: 'wd', name: tx('Beyaz cüce'), hint: tx("Dünya boyunda, Güneş'in yarısı kütlede"), mass: 0.6, unit: 'sun', radiusKm: 8700, tempK: 25_000, look: 'star', color: [0.8, 0.88, 1] },
  { kind: 'browndwarf', name: tx('Kahverengi cüce'), hint: tx('Yıldız olamamış dev: 40 Jüpiter kütlesi'), mass: 40, unit: 'jup', radiusKm: 64_000, tempK: 1500, look: 'star', color: [0.75, 0.35, 0.25], masses: [[13, '13 M♃'], [40, '40 M♃'], [75, '75 M♃']] },
  { kind: 'rd', name: tx('Kırmızı cüce'), hint: tx('Galaksideki en yaygın yıldız'), mass: 0.2, unit: 'sun', radiusKm: 0.22 * R_SUN_KM, tempK: 3200, look: 'star', color: [1, 0.5, 0.3] },
  { kind: 'sunlike', name: tx('Güneş benzeri yıldız'), hint: tx("Güneş'in ikizi"), mass: 1, unit: 'sun', radiusKm: R_SUN_KM, tempK: 5772, look: 'star', color: [1, 0.85, 0.6], masses: [[0.5, '0,5 M☉'], [1, '1 M☉'], [2, '2 M☉']] },
  { kind: 'bluegiant', name: tx('Mavi dev'), hint: tx('20 Güneş kütlesi, 36.000 kat parlak'), mass: 20, unit: 'sun', radiusKm: 7 * R_SUN_KM, tempK: 30_000, look: 'star', color: [0.65, 0.78, 1] },
  { kind: 'wolfrayet', name: tx('Wolf-Rayet yıldızı'), hint: tx('Dış katmanlarını savuran, 70.000 K sıcaklıkta dev'), mass: 20, unit: 'sun', radiusKm: 2 * R_SUN_KM, tempK: 70_000, look: 'star', color: [0.7, 0.75, 1] },
  { kind: 'jupiter', name: tx('Jüpiter benzeri gezegen'), hint: tx('Gaz devi'), mass: 1, unit: 'jup', radiusKm: 71_492, look: 'planet', texture: 'textures/jupiter/2k_jupiter.jpg', color: [0.85, 0.7, 0.55], masses: [[0.3, '0,3 M♃'], [1, '1 M♃'], [5, '5 M♃'], [13, '13 M♃']] },
  { kind: 'earth', name: tx('Dünya benzeri gezegen'), hint: tx('İkinci bir Dünya'), mass: 1, unit: 'earth', radiusKm: 6371, look: 'planet', texture: 'textures/earth/2k_earth_daymap.jpg', color: [0.4, 0.55, 0.8], masses: [[0.1, '0,1 M⊕'], [1, '1 M⊕'], [5, '5 M⊕']] },
  { kind: 'neptune', name: tx('Haydut gezegen'), hint: tx('Yıldızsız dolaşan, Neptün kütleli'), mass: 17.1, unit: 'earth', radiusKm: 24_622, look: 'planet', texture: 'textures/neptune/2k_neptune.jpg', color: [0.4, 0.55, 1] },
  { kind: 'planet9', name: tx('Dokuzuncu Gezegen (varsayımsal)'), hint: tx('Henüz bulunamamış, ~6 Dünya kütleli'), mass: 6.2, unit: 'earth', radiusKm: 15_000, look: 'planet', texture: 'textures/neptune/2k_neptune.jpg', color: [0.55, 0.65, 0.85] },
  { kind: 'moonlike', name: tx('Ay büyüklüğünde cisim'), hint: tx('Çarpışma için ideal'), mass: 0.0123, unit: 'earth', radiusKm: 1737, look: 'planet', texture: 'textures/moon/2k_moon.jpg', color: [0.6, 0.6, 0.6] },
  { kind: 'interstellar', name: tx('Yıldızlararası cisim'), hint: tx("'Oumuamua gibi, başka bir yıldızdan gelen kaya"), mass: 1e-14, unit: 'earth', radiusKm: 0.12, look: 'planet', texture: 'textures/moon/2k_moon.jpg', color: [0.85, 0.55, 0.4] },
];

export function massInSun(mass: number, unit: MassUnit): number {
  return unit === 'sun' ? mass : unit === 'jup' ? mass * M_JUP_IN_SUN : mass * M_EARTH_IN_SUN;
}

/** Luminosity (L☉) from radius (km) and temperature (Stefan–Boltzmann, relative to the Sun). */
export function luminosityOf(radiusKm: number, tempK: number): number {
  return (radiusKm / R_SUN_KM) ** 2 * (tempK / 5772) ** 4;
}

/** Simulated days per real second. */
export const PLAYGROUND_RATES: readonly { label: string; days: number }[] = [
  { label: tx('1 gün/s'), days: 1 },
  { label: tx('10 gün/s'), days: 10 },
  { label: tx('1 ay/s'), days: 30.44 },
  { label: tx('1 yıl/s'), days: 365.25 },
  { label: tx('10 yıl/s'), days: 3652.5 },
  { label: tx('100 yıl/s'), days: 36_525 },
];

/**
 * Ready-made "what if" scenarios. Positions: relative to `ref` (a body id),
 * in the ecliptic, AU; `angleDeg` measured from the Sun→ref direction,
 * counter-clockwise seen from the north. Velocity relative to `ref`:
 * km/s along `dirDeg` (same convention), or 'circular' for a circular orbit
 * round `ref`.
 */
export interface Scenario {
  id: string;
  name: string;
  text: string;
  bodies: {
    kind: AddKind;
    mass?: number;
    ref: string;
    distanceAu: number;
    angleDeg: number;
    speedKmS: number | 'circular';
    dirDeg?: number;
    heightAu?: number;
    /** Velocity measured against the Sun instead of `ref`. */
    velFrame?: 'ref' | 'sun';
    name?: string;
  }[];
  /** Remove these real bodies first. */
  remove?: string[];
  rateDays?: number;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'bh-flyby',
    name: tx('Kara delik yakından geçiyor'),
    text: tx('10 Güneş kütleli bir kara delik dış sistemden içeri dalıyor ve Jüpiter yörüngesi yakınından geçiyor.'),
    bodies: [{ kind: 'bh', mass: 10, ref: 'sun', distanceAu: 120, angleDeg: 40, speedKmS: 18, dirDeg: 222, heightAu: 4 }],
    rateDays: 365.25,
  },
  {
    id: 'bh-mars',
    name: tx("Mars'ın yanında 1 Güneş kütleli kara delik"),
    text: tx("Güneş kütlesinde bir kara delik, Güneş'e göre durgun, Mars'ın 0,5 AU ötesinde beliriyor. İç gezegenlerin yörüngeleri ne olur?"),
    bodies: [{ kind: 'bh', mass: 1, ref: 'mars', distanceAu: 0.5, angleDeg: 0, speedKmS: 0, velFrame: 'sun' }],
    rateDays: 30.44,
  },
  {
    id: 'star-flyby',
    name: tx('Bir yıldız sistemin içinden geçiyor'),
    text: tx("Güneş benzeri bir yıldız 30 km/s hızla Neptün'ün yörüngesinin hemen dışından geçiyor."),
    bodies: [{ kind: 'sunlike', ref: 'sun', distanceAu: 400, angleDeg: 100, speedKmS: 30, dirDeg: 284, heightAu: 10 }],
    rateDays: 3652.5,
  },
  {
    id: 'jupiter-earth',
    name: tx('Dünya yakınında ikinci bir Jüpiter'),
    text: tx("Jüpiter kütleli bir gezegen Dünya'nın biraz dışında, 1,3 AU'da dairesel yörüngede dolanıyor."),
    bodies: [{ kind: 'jupiter', ref: 'sun', distanceAu: 1.3, angleDeg: 60, speedKmS: 'circular' }],
    rateDays: 365.25,
  },
  {
    id: 'rogue',
    name: tx('Haydut gezegen iç sistemden geçiyor'),
    text: tx("Neptün kütleli bir haydut gezegen 20 km/s hızla Dünya'nın yörüngesini kesiyor."),
    bodies: [{ kind: 'neptune', ref: 'sun', distanceAu: 30, angleDeg: 25, speedKmS: 20, dirDeg: 200, heightAu: 0.5 }],
    rateDays: 30.44,
  },
  {
    id: 'no-sun',
    name: tx('Güneş yok olsaydı'),
    text: tx('Güneş bir anda yok oluyor. Gezegenler o anki hızlarıyla düz çizgide uzaklaşır.'),
    bodies: [],
    remove: ['sun'],
    rateDays: 365.25,
  },
  {
    id: 'moon-hit',
    name: tx("Dünya'ya Ay büyüklüğünde bir cisim çarpıyor"),
    text: tx("Ay büyüklüğünde bir cisim Dünya'ya doğru 12 km/s hızla geliyor (Ay'ı oluşturan çarpışmaya benzer)."),
    bodies: [{ kind: 'moonlike', ref: 'earth', distanceAu: 0.02, angleDeg: 90, speedKmS: 12, dirDeg: 270 }],
    rateDays: 1,
  },
  {
    id: 'ton618',
    name: tx('TON 618, 4 ışık yılı uzakta'),
    text: tx("Bilinen en büyük kara deliklerden TON 618, Proxima Centauri kadar uzağa konuyor. Işığı ve çekimi ışık hızıyla yol alır: 4 yıl hiçbir şey olmaz, sonra Güneş'ten bin kat güçlü ışık her şeyi kavurur."),
    bodies: [{ kind: 'quasar', name: 'TON 618', ref: 'sun', distanceAu: 268_000, angleDeg: 50, speedKmS: 0, velFrame: 'sun', heightAu: 20_000 }],
    rateDays: 365.25,
  },
  {
    id: 'bh-earth',
    name: tx("Kara delik Dünya'nın dibinden geçiyor"),
    text: tx("10 Güneş kütleli bir kara delik Dünya'nın 2 milyon km yakınından geçiyor: Dünya gelgit kuvvetiyle spagetti gibi uzayıp parçalanır."),
    bodies: [{ kind: 'bh', mass: 10, ref: 'earth', distanceAu: 1.5, angleDeg: 0.5, speedKmS: 40, dirDeg: 180 }],
    rateDays: 1,
  },
  {
    id: 'pulsar',
    name: tx('Pulsar Kuiper Kuşağı’nda'),
    text: tx("Bir pulsar 80 AU uzakta Güneş'le birlikte dolanmaya başlıyor. Kütlesi Güneş'ten büyük olduğu için dış gezegenleri sarsar; peki ışınımı Dünya'nın ozon tabakasına ne yapar?"),
    bodies: [{ kind: 'ns', ref: 'sun', distanceAu: 80, angleDeg: 30, speedKmS: 'circular' }],
    rateDays: 30.44,
  },
  {
    id: 'blue-giant',
    name: tx('Mavi dev 6 AU uzakta'),
    text: tx("36.000 kat parlak bir mavi dev Jüpiter'in yerine yakın konuyor: Dünya ne kadar ısınır?"),
    bodies: [{ kind: 'bluegiant', ref: 'sun', distanceAu: 6, angleDeg: 180, speedKmS: 'circular' }],
    rateDays: 30.44,
  },
  {
    id: 'binary-bh',
    name: tx('İkili kara delik geliyor'),
    text: tx('Birbirinin çevresinde 1 AU arayla dönen iki kara delik (10’ar Güneş kütlesi) 60 AU uzaktan iç sisteme doğru ilerliyor. Kütle çekim dalgalarıyla birleşmeleri burada modellenmez.'),
    bodies: [
      // Centre at 60 AU, moving in at 15 km/s; each hole ±66.6 km/s round it (v_rel = √(G·20 M☉ / 1 AU)).
      { kind: 'bh', mass: 10, ref: 'sun', distanceAu: 60.5, angleDeg: 30, speedKmS: 68.27, dirDeg: 132.7, velFrame: 'sun', name: tx('Kara delik A') },
      { kind: 'bh', mass: 10, ref: 'sun', distanceAu: 59.5, angleDeg: 30, speedKmS: 68.27, dirDeg: 287.3, velFrame: 'sun', name: tx('Kara delik B') },
    ],
    rateDays: 365.25,
  },
  {
    id: 'planet9',
    name: tx('Dokuzuncu Gezegen'),
    text: tx('Kuiper Kuşağı’nın ötesindeki bazı cisimlerin yörüngelerini açıklamak için önerilen, ~6 Dünya kütleli varsayımsal gezegen 380 AU’da dolanıyor. Varlığı henüz kanıtlanmadı.'),
    bodies: [{ kind: 'planet9', ref: 'sun', distanceAu: 380, angleDeg: 60, heightAu: 100, speedKmS: 'circular' }],
    rateDays: 36_525,
  },
  {
    id: 'magnetar',
    name: tx('Magnetar 1 ışık yılı uzakta'),
    text: tx('Manyetik alanı Dünya’nınkinin bin trilyon katı olan bir nötron yıldızı Oort Bulutu’nun içinde. Sürekli X-ışını yayar; burada ani dev patlamaları modellenmez.'),
    bodies: [{ kind: 'magnetar', ref: 'sun', distanceAu: 63_241, angleDeg: 0, speedKmS: 20, dirDeg: 180 }],
    rateDays: 36_525,
  },
];
