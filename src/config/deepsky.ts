import { tx } from '../i18n/core.ts';
/**
 * Deep-sky destinations of the galaxy view: the Milky Way's most famous
 * nebulae, star systems, pulsars, black holes and clusters. Positions are
 * J2000 RA/Dec (deg) + distance (pc). Images are NASA/ESA/CSA Hubble and
 * Webb releases (public domain, Wikimedia Commons; docs/CREDITS.md). No
 * measured 3-D models of these objects exist: nebula depth follows their
 * published structure (see `DepthSpec`), systems use published orbits and
 * stellar parameters.
 */

/**
 * Menu sections and map-marker colours. 'birth' and 'nebula' are both drawn as nebulae: star-forming
 * regions, and the clouds dying stars leave ('nebula'). 'variable', 'dwarf' and 'runaway' stars are
 * star systems (or, with a picture, nebulae round their star).
 */
export type Category =
  | 'blackhole'
  | 'galaxy'
  | 'giant'
  | 'pulsar'
  | 'nebula'
  | 'birth'
  | 'system'
  | 'variable'
  | 'dwarf'
  | 'runaway'
  | 'cluster';

export interface Facts {
  /** Short type line, e.g. "Süpernova kalıntısı". */
  type: string;
  /** Extra numbers for the card (distance is added automatically). */
  stats: readonly (readonly [string, string])[];
  text: string;
  didYouKnow?: string;
}

interface Base {
  id: string;
  name: string;
  /** Short label for menus. */
  short: string;
  category: Category;
  ra: number;
  dec: number;
  distPc: number;
  /** Framing distance when flown to (pc). */
  framePc: number;
  facts: Facts;
  /**
   * A runaway star's way here: where it was flung from (drawn as a fading line from there to the
   * star, J2000 RA/Dec + pc); the card's stats say when and why.
   */
  flight?: { ra: number; dec: number; distPc: number };
}

/**
 * Nebula depth models (image coordinates centred, y up, in image widths;
 * depth towards the Sun in image widths):
 *  - shell: emission on an ellipsoidal shell (supernova remnants, some
 *    planetary nebulae); `interiorBlue` fills it with the bluish synchrotron
 *    glow (Crab);
 *  - bowl: an H II "blister" opening towards us, deepest behind its stars;
 *  - pillars: dark, dusty columns in front of glowing background gas;
 *  - barrel: a thick ring seen nearly pole-on with gas filling a lobe along
 *    the line of sight (Ring, Helix, Southern Ring);
 *  - bipolar: two lobes along an axis in the sky (Butterfly, Homunculus);
 *  - sheet: a cloud edge: dust in front, glowing gas behind.
 *
 * Galaxies (extragalactic.ts), centred on the image anchor:
 *  - disc: a spiral seen at inclination incDeg, its major axis at majorDeg
 *    in the picture (CCW from +x, y up). The picture is sheared back onto
 *    the tilted disc plane (deprojected), so from Earth's side it is the
 *    photograph and from elsewhere a disc; thickness grows in the bulge;
 *  - edge: an edge-on disc: light spread along the line of sight over the
 *    disc's depth at each point of the major axis, plus a round bulge;
 *  - ellipsoid: an elliptical galaxy or a round body of stars;
 *  - flat: a thin sheet (groups, fields, quasar hosts).
 * `extent` (image widths, deprojected) masks out what lies beyond the
 * galaxy: foreground Milky Way stars and sky in the photo.
 */
export type DepthSpec =
  | { model: 'shell'; a: number; b: number; angleDeg: number; depth: number; interiorBlue?: boolean }
  | { model: 'bowl'; cx: number; cy: number; deep: number; curvature: number }
  | { model: 'pillars' }
  | { model: 'barrel'; a: number; b: number; angleDeg: number; lobe: number }
  | { model: 'bipolar'; axisDeg: number; waist: number; flare: number }
  | { model: 'sheet' }
  | { model: 'disc'; incDeg: number; majorDeg: number; bulge: number; thick: number; extent: number }
  | { model: 'edge'; majorDeg: number; length: number; bulge: number }
  | { model: 'ellipsoid'; radius: number; depth: number; extent: number; majorDeg?: number; axisRatio?: number; lumpy?: boolean }
  | { model: 'flat'; depth: number };

export interface PulsarSpin {
  /** Image position (fraction, y down) when inside a nebula. */
  at?: readonly [number, number];
  positionAngleDeg: number;
  inclinationDeg: number;
  magneticDeg: number;
  periodS: number;
  /** Seconds per turn on screen: the real period for pulsars (beams motion-blur when faster than the frame rate). */
  shownPeriodS: number;
  beamLengthPc: number;
}

export interface NebulaDef extends Base {
  kind: 'nebula';
  /** Texture id: public/textures/<folder>/<image>_1k.jpg and _4k.jpg. */
  image: string;
  /** Texture folder (default 'deepsky'). */
  folder?: string;
  /**
   * Image point (fractions, y down) placed at RA/Dec and used as the centre
   * of the galaxy depth models (default: the image centre).
   */
  anchor?: readonly [number, number];
  /** Particle count for the off-axis view (default 32 000). */
  particles?: number;
  /** Particle size (fraction of the width, default 1/90) and brightness (default 0.1). */
  particleSize?: number;
  particleGain?: number;
  /** Drawn within this many picture widths of the camera (default 1500). */
  visibleWidths?: number;
  /**
   * How the picture lies on the sky, matched to its survey cut-out (DSS2): degrees counter-clockwise from
   * north up, the picture's true width, and where its anchor lies from RA/Dec (right, up; both in units of
   * widthPc). Without it: north up, true to size.
   */
  onSky?: readonly [rollDeg: number, width: number, right?: number, up?: number];
  /** The staged width, when `widthPc` is the measured one (sizedDef). */
  stagedWidthPc?: number;
  /** Image aspect (width / height). */
  aspect: number;
  /** Image width on the sky at the object's distance (pc). */
  widthPc: number;
  depth: DepthSpec;
  /** Stars from side to side, no outline of its own: it fades in the round (edgeMask). */
  starField?: boolean;
  brightness: number;
  /** Optional central star (image fraction, y down). */
  core?: { at: readonly [number, number]; color: readonly [number, number, number]; label?: string };
  /**
   * The galaxy's body is drawn from its measured light (StellarBody), not from this picture: 'front', the picture
   * stands for it seen from here; 'light', the picture only adds what the body lacks (a jet).
   */
  bodyApart?: 'front' | 'light';
  /** A pulsar inside (Crab). */
  pulsar?: PulsarSpin;
}

export interface StarDef {
  name: string;
  radiusSun: number;
  tempK: number;
  massSun: number;
  /** Temperature or radius not measured: worked out from other values, or assumed for the drawing. */
  unmeasured?: 'derived' | 'assumed';
  /** Rendered as a black hole (lensing) instead of a star. */
  blackHole?: boolean;
  /** Neutron star (pulsar) with beams. */
  pulsar?: PulsarSpin;
  /**
   * A pulsating variable: radius and light swing by these fractions over the period (shown sped up,
   * one cycle every few seconds).
   */
  pulse?: { periodDays: number; radius: number; light: number };
  /** Spun flat: polar over equatorial radius, and the angle between its pole and the direction of the Sun. */
  squash?: number;
  poleToSunDeg?: number;
}

/** Relative orbit of star 2 around star 1 (visual-binary elements). */
export interface BinaryOrbit {
  aAu: number;
  e: number;
  iDeg: number;
  OmegaDeg: number;
  omegaDeg: number;
  periodYears: number;
  /** Periastron epoch (decimal year). */
  tP: number;
}

export interface PlanetDef {
  name: string;
  aAu: number;
  periodDays: number;
  radiusEarth: number;
  color: readonly [number, number, number];
  note?: string;
  /** Measured mass (or minimum mass from radial velocities), Earth masses. */
  massEarth?: number;
  /** Only when measured (e.g. JWST thermal emission); otherwise left to the size. */
  atmosphere?: 'none' | 'thin' | 'thick';
  /** What has been measured, with source, for the card's "Bilinen" line. */
  measured?: string;  /**
   * A ring system, in planet radii: inner / outer edge, tilt of the ring plane to the orbit plane,
   * and gaps (fractions across the ring).
   */
  rings?: { innerR: number; outerR: number; tiltDeg: number; gaps?: readonly number[] };
}

export interface SystemDef extends Base {
  kind: 'system';
  stars: readonly StarDef[];
  orbit?: BinaryOrbit;
  planets?: readonly PlanetDef[];
  /** Planet orbits' inclination to the sky (deg; ~90 = edge-on). */
  planetInclinationDeg?: number;
  /** Accretion disc + gas stream from star 2 onto star 1 (X-ray binary). */
  accretion?: { outerAu: number };
  /** Boiling, giant-cell surface. */
  supergiant?: boolean;
  /**
   * Twin jets from the first body (SS 433): drawn like pulsar beams, precessing round the axis set
   * by positionAngleDeg / inclinationDeg on the sky (cone half-angle coneDeg, period precessionDays).
   */
  jets?: { positionAngleDeg: number; inclinationDeg: number; coneDeg: number; precessionDays: number; lengthAu: number; speedC: number };
}

export interface PulsarDef extends Base {
  kind: 'pulsar';
  spin: PulsarSpin;
  /** A glowing wind nebula around it (pc). */
  windNebulaPc?: number;
  magnetar?: boolean;
}

export interface ClusterDef extends Base {
  kind: 'cluster';
  /** Plummer scale radius (pc) and particle count. */
  scalePc: number;
  stars: number;
  globular: boolean;
  /** Named members (RA, Dec, colour) for open clusters. */
  members?: readonly { name: string; ra: number; dec: number; color: readonly [number, number, number] }[];
  /** Central black hole mass (suns). */
  blackHoleMassSun?: number;
  reflectionNebula?: boolean;
  /** Its own arrangement of stars, and how it looks when no hand-made look exists (catalogue clusters). */
  seed?: number;
  look?: { pop: 'old' | 'intermediate' | 'young' | 'massive'; bright: number; giants?: number; blueShare?: number; dots?: number };
}

/**
 * A nebula with no picture of its own, known by its measured place and size: ray-marched gas of its kind
 * (gasbody.frag). `form`: that shape's numbers.
 */
export interface GasDef extends Base {
  kind: 'gas';
  model: 'remnant' | 'ionised' | 'planetary';
  radiusPc: number;
  form: readonly [number, number, number, number];
  seed: number;
  gain?: number;
  /** Position angle of its long axis on the sky, and that axis's tilt to it (deg). */
  axisDeg?: number;
  tiltDeg?: number;
  /** Stars that light it: temperature (K) and offset from the middle (radii). */
  stars?: readonly { tempK: number; at: readonly [number, number, number]; size: number }[];
}

export type DeepDef = NebulaDef | SystemDef | PulsarDef | ClusterDef | GasDef;

/** Sgr A*: mass 4.3 million suns (GRAVITY 2019). */
export const SGR_A_MASS_SUN = 4.297e6;
/** 2GM/c² for one solar mass, km. */
export const RS_KM_PER_SUN = 2.953;
export const AU_PER_PC = 206_264.806;
export const SUN_RADIUS_AU = 0.004_650_47;
export const EARTH_RADIUS_AU = 4.263_5e-5;

/**
 * S-stars around Sgr A* (Gillessen et al. 2017, ApJ 837, 30; S2 from
 * GRAVITY 2018). a in arcsec at R0, angles in degrees, tP and P in years.
 */
export interface SStar {
  id: string;
  a: number;
  e: number;
  i: number;
  Omega: number;
  omega: number;
  tP: number;
  P: number;
  /** Observed K-band magnitude (Gillessen et al. 2017, Table 3). */
  kMag: number;
  /**
   * What the star is like up close. Only S2 has a full spectroscopic solution (Habibi et al. 2017,
   * ApJ 847, 120); the others are estimates: early-type (B) stars on the main sequence whose K
   * magnitude at 8.25 kpc behind A_K ≈ 2.46 (Fritz et al. 2011) gives M_K, matched to a B-dwarf
   * table (Pecaut & Mamajek 2013). Shown as 'tahmini' in the cards.
   */
  spec: string;
  tempK: number;
  radiusSun: number;
  massSun: number;
  measured: boolean;
}

export const S_STARS: readonly SStar[] = [
  { id: 'S2', a: 0.1255, e: 0.8839, i: 134.18, Omega: 226.94, omega: 65.51, tP: 2018.38, P: 16.05, kMag: 14.0, spec: 'B0–B2.5 V', tempK: 28_500, radiusSun: 5.5, massSun: 13.6, measured: true },
  { id: 'S1', a: 0.595, e: 0.556, i: 119.14, Omega: 342.04, omega: 122.3, tP: 2001.8, P: 166, kMag: 14.7, spec: 'B2–B3 V', tempK: 19_000, radiusSun: 4.4, massSun: 8, measured: false },
  { id: 'S8', a: 0.404, e: 0.803, i: 74.37, Omega: 315.43, omega: 346.7, tP: 1983.64, P: 92.9, kMag: 14.5, spec: 'B2–B3 V', tempK: 20_000, radiusSun: 4.6, massSun: 9, measured: false },
  { id: 'S12', a: 0.299, e: 0.888, i: 33.56, Omega: 230.1, omega: 317.9, tP: 1995.59, P: 58.9, kMag: 15.5, spec: 'B5 V', tempK: 15_500, radiusSun: 3.3, massSun: 5.5, measured: false },
  { id: 'S13', a: 0.264, e: 0.425, i: 24.7, Omega: 74.5, omega: 245.2, tP: 2004.86, P: 49, kMag: 15.8, spec: 'B6–B7 V', tempK: 14_000, radiusSun: 3.0, massSun: 4.8, measured: false },
  { id: 'S14', a: 0.256, e: 0.976, i: 100.59, Omega: 226.38, omega: 334.59, tP: 2000.12, P: 47.3, kMag: 15.7, spec: 'B6 V', tempK: 14_500, radiusSun: 3.1, massSun: 5, measured: false },
];

/**
 * Orbits in the galaxy view (S-stars, binaries) run sped up by this many
 * days per real second: slow enough to follow S2 through its periapsis.
 * Fast systems (planets, X-ray binaries) use their own slower rates.
 */
export const DEEP_DAYS_PER_SECOND = 5;

const AU = 1 / AU_PER_PC;

export const DEEP_SKY: readonly DeepDef[] = [
  // ---- Black holes ------------------------------------------------------------------------
  {
    kind: 'system',
    id: 'cygx1',
    name: 'Cygnus X-1',
    short: 'Cygnus X-1',
    category: 'blackhole',
    ra: 299.5903,
    dec: 35.2016,
    distPc: 2220,
    framePc: 1.1 * AU,
    stars: [
      { name: tx('Kara delik'), radiusSun: 0, tempK: 0, massSun: 21.2, blackHole: true },
      { name: 'HDE 226868', radiusSun: 22.3, tempK: 31_000, massSun: 40.6 },
    ],
    // Miller-Jones et al. 2021.
    orbit: { aAu: 0.244, e: 0.018, iDeg: 27.5, OmegaDeg: 0, omegaDeg: 0, periodYears: 5.5998 / 365.25, tP: 2026 },
    accretion: { outerAu: 0.05 },
    facts: {
      type: tx('Yıldız kütleli kara delik + mavi süperdev'),
      stats: [
        [tx('Kara delik'), tx('21 Güneş kütlesi')],
        [tx('Eşi'), tx('41 Güneş kütlesi, mavi süperdev')],
        [tx('Yörünge'), tx('5,6 gün')],
      ],
      text: tx('Varlığı kabul edilen ilk kara delik. Dev eşinden kopardığı gaz, kara deliğin çevresinde milyonlarca dereceye ısınıp X ışınıyla parlıyor.'),
      didYouKnow: tx("Stephen Hawking, 1974'te Cygnus X-1'in kara delik olmadığına dair Kip Thorne ile bahse girdi; 1990'da kaybettiğini kabul etti."),
    },
  },
  {
    kind: 'system',
    id: 'gaiabh3',
    name: 'Gaia BH3',
    short: 'Gaia BH3',
    category: 'blackhole',
    ra: 294.828,
    dec: 14.932,
    distPc: 590,
    framePc: 70 * AU,
    stars: [
      { name: tx('Kara delik'), radiusSun: 0, tempK: 0, massSun: 32.7, blackHole: true },
      { name: tx('Dev eş'), radiusSun: 4.9, tempK: 5212, massSun: 0.76 },
    ],
    // Gaia Collaboration 2024.
    orbit: { aAu: 16.17, e: 0.7291, iDeg: 110.6, OmegaDeg: 136.3, omegaDeg: 77.3, periodYears: 11.6, tP: 2018.0 },
    facts: {
      type: tx('Uyuyan kara delik'),
      stats: [
        [tx('Kütle'), tx('33 Güneş kütlesi')],
        [tx('Keşif'), tx('2024, Gaia uydusu')],
        [tx('Yörünge'), tx('11,6 yıl')],
      ],
      text: tx("Samanyolu'nda bilinen en büyük yıldız kütleli kara delik. Çevresinde gaz olmadığı için hiç ışımıyor; yalnızca eşi olan yıldızı salınıma sokmasından bulundu."),
      didYouKnow: tx("Dünya'ya yalnızca 1.900 ışık yılı uzaklıkta."),
    },
  },

  // ---- Pulsars --------------------------------------------------------------------------------
  {
    kind: 'pulsar',
    id: 'vela',
    name: tx('Vela Pulsarı'),
    short: tx('Vela Pulsarı'),
    category: 'pulsar',
    ra: 128.8359,
    dec: -45.1764,
    distPc: 287,
    framePc: 0.05,
    spin: { positionAngleDeg: 130, inclinationDeg: 64, magneticDeg: 45, periodS: 0.0893, shownPeriodS: 0.0893, beamLengthPc: 0.03 },
    windNebulaPc: 0.012,
    facts: {
      type: tx('Pulsar (dönen nötron yıldızı)'),
      stats: [
        [tx('Dönüş'), 'saniyede 11 tur'],
        [tx('Yaş'), tx('~11.000 yıl')],
        [tx('Çap'), '~20 km'],
      ],
      text: tx("Gökyüzünün en parlak radyo pulsarlarından. Arada bir aniden hızlanır ('sıçrama'); bu, nötron yıldızının içindeki süperakışkan maddeyi incelemenin tek yolu.") + ' ' + tx('Çevresindeki gazın ince dokusu temsilîdir.'),
      didYouKnow: tx("Bir çay kaşığı nötron yıldızı maddesi Dünya'da yaklaşık bir milyar ton gelirdi."),
    },
  },
  {
    kind: 'pulsar',
    id: 'psrb1919',
    name: 'PSR B1919+21',
    short: tx('İlk pulsar'),
    category: 'pulsar',
    ra: 290.4366,
    dec: 21.8836,
    distPc: 300,
    framePc: 0.05,
    spin: { positionAngleDeg: 20, inclinationDeg: 70, magneticDeg: 50, periodS: 1.3373, shownPeriodS: 1.3373, beamLengthPc: 0.03 },
    facts: {
      type: tx('Keşfedilen ilk pulsar'),
      stats: [
        [tx('Dönüş'), tx('1,34 saniyede bir tur')],
        [tx('Keşif'), '1967, Jocelyn Bell Burnell'],
      ],
      text: tx('Düzenli radyo atımları o kadar şaşırtıcıydı ki ilk başta yarı şaka "LGM-1" (Küçük Yeşil Adamlar) diye adlandırıldı. Gerçekte dönen bir nötron yıldızıydı.'),
      didYouKnow: tx("Joy Division'ın 'Unknown Pleasures' albüm kapağındaki çizgiler bu pulsarın atımlarıdır."),
    },
  },
  {
    kind: 'system',
    id: 'doublepulsar',
    name: tx('Çift Pulsar (PSR J0737−3039)'),
    short: tx('Çift Pulsar'),
    category: 'pulsar',
    ra: 114.4636,
    dec: -30.6614,
    distPc: 735,
    framePc: 0.03 * AU,
    stars: [
      { name: tx('Pulsar A'), radiusSun: 0, tempK: 0, massSun: 1.338, pulsar: { positionAngleDeg: 0, inclinationDeg: 89, magneticDeg: 60, periodS: 0.0227, shownPeriodS: 0.0227, beamLengthPc: 0.02 * AU } },
      { name: tx('Pulsar B'), radiusSun: 0, tempK: 0, massSun: 1.249, pulsar: { positionAngleDeg: 60, inclinationDeg: 40, magneticDeg: 70, periodS: 2.773, shownPeriodS: 2.773, beamLengthPc: 0.02 * AU } },
    ],
    // Kramer et al. 2021.
    orbit: { aAu: 0.0059, e: 0.0878, iDeg: 89.35, OmegaDeg: 0, omegaDeg: 0, periodYears: 0.1023 / 365.25, tP: 2026 },
    facts: {
      type: tx('İki pulsarlı tek sistem'),
      stats: [
        [tx('Yörünge'), tx('2,45 saat')],
        [tx('Ayrılık'), '~900.000 km'],
        [tx('Birleşme'), tx('~85 milyon yıl sonra')],
      ],
      text: tx("Bilinen tek çift pulsar. Birbirinin etrafında o kadar hızlı dönüyorlar ki kütleçekim dalgalarıyla enerji kaybedip yaklaşıyorlar; Einstein'ın öngörüsü %0,01 hassasiyetle doğrulandı."),
    },
  },
  {
    kind: 'pulsar',
    id: 'sgr1806',
    name: 'SGR 1806−20 (magnetar)',
    short: 'Magnetar',
    category: 'pulsar',
    ra: 272.1638,
    dec: -20.411,
    distPc: 8700,
    framePc: 0.05,
    magnetar: true,
    spin: { positionAngleDeg: 40, inclinationDeg: 50, magneticDeg: 30, periodS: 7.6, shownPeriodS: 7.6, beamLengthPc: 0.02 },
    facts: {
      type: 'Magnetar',
      stats: [
        [tx('Manyetik alan'), tx("Dünya'nınkinin ~10 trilyon katı")],
        [tx('Dönüş'), tx('7,6 saniyede bir tur')],
      ],
      text: tx("Evrendeki en güçlü mıknatıslardan. 27 Aralık 2004'teki dev patlamasında 0,2 saniyede Güneş'in 150.000 yılda yaydığı enerjiyi saldı."),
      didYouKnow: tx("50.000 ışık yılı uzaktan gelen o patlama Dünya'nın üst atmosferini ölçülebilir biçimde etkiledi."),
    },
  },

  // ---- 2026-12-07, second round: nearby suns, young discs, a dark globule, two blazing giants --------
  {
    kind: 'system',
    id: 'tauceti',
    name: 'Tau Ceti',
    short: 'Tau Ceti',
    category: 'system',
    ra: 26.017,
    dec: -15.9375,
    distPc: 3.65,
    framePc: 3 * AU,
    // Star: Teixeira et al. 2009; planets (candidates, minimum masses): Feng et al. 2017 (AJ 154, 135).
    stars: [{ name: 'Tau Ceti', radiusSun: 0.79, tempK: 5344, massSun: 0.78 }],
    planets: [
      { name: 'g', aAu: 0.133, periodDays: 20.0, radiusEarth: 1.2, massEarth: 1.75, measured: tx('Aday; en az 1,75 Dünya kütlesi (Feng ve ark. 2017)'), color: [0.75, 0.6, 0.5] },
      { name: 'h', aAu: 0.243, periodDays: 49.41, radiusEarth: 1.2, massEarth: 1.83, measured: tx('Aday; en az 1,83 Dünya kütlesi'), color: [0.7, 0.62, 0.55] },
      { name: 'e', aAu: 0.538, periodDays: 162.87, radiusEarth: 1.5, massEarth: 3.93, measured: tx('Aday; en az 3,9 Dünya kütlesi; yaşanabilir bölgenin iç kenarı'), color: [0.62, 0.66, 0.7] },
      { name: 'f', aAu: 1.334, periodDays: 636.13, radiusEarth: 1.5, massEarth: 3.93, measured: tx('Aday; en az 3,9 Dünya kütlesi; yaşanabilir bölgenin dış kenarı'), color: [0.7, 0.78, 0.85] },
    ],
    planetInclinationDeg: 35,
    facts: {
      type: tx('Güneş’e benzeyen yakın yıldız · 4 aday gezegen'),
      stats: [
        [tx('Yıldız'), tx('Güneş’ten biraz küçük ve serin, ~9 milyar yaşında')],
      ],
      text: tx('12 ışık yılı uzakta, çıplak gözle görülen ve Güneş’e en çok benzeyen tek başına yıldızlardan. Işığındaki küçük salınımlar dört gezegene işaret ediyor; ikisi yaşanabilir bölgenin kenarlarında. Ölçümler henüz kesin değil, bu yüzden gezegenler “aday”. Boyutları bilinmiyor, burada en küçük kütlelerine göre çizildi.'),
      didYouKnow: tx('1960’ta Frank Drake, dünya dışı sinyal arayan ilk deneyde (Ozma Projesi) radyo teleskobunu Tau Ceti ile Epsilon Eridani’ye çevirdi.'),
    },
  },
  {
    kind: 'system',
    id: 'epseri',
    name: 'Epsilon Eridani',
    short: 'Epsilon Eridani',
    category: 'system',
    ra: 53.2327,
    dec: -9.4583,
    distPc: 3.22,
    framePc: 9 * AU,
    // Planet b: Llop-Sayson et al. 2021 (AJ 162, 181), 0.66 Jupiter masses, P = 7.37 yr.
    stars: [{ name: 'Epsilon Eridani', radiusSun: 0.735, tempK: 5084, massSun: 0.82 }],
    planets: [
      { name: 'b (AEgir)', aAu: 3.48, periodDays: 2692, radiusEarth: 12, massEarth: 210, measured: tx('Kütle ~0,66 Jüpiter (Llop-Sayson ve ark. 2021); boyutu ölçülmedi'), color: [0.8, 0.7, 0.55] },
    ],
    planetInclinationDeg: 78,
    facts: {
      type: tx('Genç, yakın yıldız · dev gezegen + toz kuşakları'),
      stats: [
        [tx('Yaş'), tx('~400-800 milyon yıl')],
      ],
      text: tx('10,5 ışık yılı uzaklıkta, Güneş’in genç hâline benzeyen bir yıldız. Jüpiter’e benzer bir gezegeni ve iki asteroit kuşağıyla bir Kuiper kuşağını andıran toz halkası var: Güneş Sistemi’nin gençliğine bir ayna.'),
      didYouKnow: tx('Bilimkurguda çok sevilir: Star Trek’te Vulkan gezegeninin yıldızı olarak anılır.'),
    },
  },
  {
    kind: 'system',
    id: 'kepler22',
    name: 'Kepler-22',
    short: 'Kepler-22',
    category: 'system',
    ra: 289.2175,
    dec: 47.8844,
    distPc: 194,
    framePc: 2 * AU,
    // Borucki et al. 2012 (ApJ 745, 120); radius revised to ~2.1 Earth (Kepler DR25).
    stars: [{ name: 'Kepler-22', radiusSun: 0.98, tempK: 5518, massSun: 0.97 }],
    planets: [
      { name: 'b', aAu: 0.849, periodDays: 289.86, radiusEarth: 2.1, measured: tx('Yarıçap ~2,1 Dünya (geçiş); kütlesi bilinmiyor'), color: [0.45, 0.6, 0.85] },
    ],
    planetInclinationDeg: 89.8,
    facts: {
      type: tx('Yaşanabilir bölgede ilk doğrulanan gezegen'),
      stats: [
        [tx('Yıl'), tx('290 gün')],
      ],
      text: tx('Kepler uydusunun, Güneş benzeri bir yıldızın yaşanabilir bölgesinde doğruladığı ilk gezegen (2011). Dünya’nın iki katı büyüklüğünde; kayalık mı, yoksa her yanı okyanus bir “su dünyası” mı, henüz bilinmiyor.'),
    },
  },
  {
    kind: 'system',
    id: 'hd189733',
    name: 'HD 189733',
    short: 'HD 189733',
    category: 'system',
    ra: 300.1821,
    dec: 22.7097,
    distPc: 19.8,
    framePc: 0.15 * AU,
    // Bouchy et al. 2005; colour: Evans et al. 2013 (ApJL 772, L16); H2S: Fu et al. 2024 (Nature 632, 752).
    stars: [{ name: 'HD 189733 A', radiusSun: 0.81, tempK: 5050, massSun: 0.85 }],
    planets: [
      { name: 'b', aAu: 0.0313, periodDays: 2.2186, radiusEarth: 12.7, massEarth: 360, atmosphere: 'thick', measured: tx('Rengi koyu mavi (Hubble 2013); atmosferde su, hidrojen sülfür (Webb 2024)'), color: [0.22, 0.38, 0.85] },
    ],
    planetInclinationDeg: 85.7,
    facts: {
      type: tx('Sıcak Jüpiter · rengi ölçülen ilk ötegezegen'),
      stats: [
        [tx('Yıl'), tx('2,2 gün')],
        [tx('Sıcaklık'), tx('~1.000 °C')],
      ],
      text: tx('Rengi ölçülen ilk ötegezegen: Dünya gibi koyu mavi. Ama mavilik okyanustan değil, atmosferdeki cam (silikat) parçacıklarından geliyor. Saatte binlerce kilometrelik rüzgârlarda yatay cam yağmuru yağdığı düşünülüyor; Webb atmosferinde çürük yumurta kokulu hidrojen sülfür buldu.'),
    },
  },
  {
    kind: 'nebula',
    id: 'fomalhaut',
    name: tx('Fomalhaut ve toz kuşakları'),
    short: 'Fomalhaut',
    category: 'system',
    ra: 344.4127,
    dec: -29.6222,
    distPc: 7.7,
    framePc: 0.0028,
    image: 'fomalhaut',
    aspect: 1092 / 977,
    // Webb MIRI 25 µm (weic2312a, Gáspár et al. 2023): outer belt ~ 140 AU in radius.
    widthPc: 0.0019,
    depth: { model: 'barrel', a: 0.33, b: 0.13, angleDeg: 57, lobe: 0.05 },
    brightness: 1,
    core: { at: [0.49, 0.49], color: [0.9, 0.93, 1], label: 'Fomalhaut' },
    facts: {
      type: tx('Genç yıldız · üç toz kuşağı'),
      stats: [
        [tx('Dış kuşak'), tx('~140 AU yarıçap (Neptün’ün yörüngesinin ~5 katı)')],
        [tx('Yaş'), tx('~440 milyon yıl')],
      ],
      text: tx('Güney Balığı’nın en parlak yıldızı. Webb’in kızılötesi gözü, çevresinde iç içe üç toz kuşağı gösterdi: biri asteroit kuşağına, biri Kuiper kuşağına benziyor. Kuşakların keskin kenarları, onları şekillendiren görünmeyen gezegenlere işaret ediyor olabilir.'),
      didYouKnow: tx('2008’de “Fomalhaut b” adıyla fotoğraflanan gezegen, sonradan genişleyen bir toz bulutu çıktı: büyük olasılıkla iki buzlu cismin çarpışmasının enkazı.'),
    },
  },
  {
    kind: 'nebula',
    id: 'hltau',
    name: tx('HL Boğa’nın gezegen doğuran diski'),
    short: 'HL Tau',
    category: 'birth',
    ra: 67.9101,
    dec: 18.2324,
    distPc: 147,
    framePc: 0.0024,
    image: 'hltau',
    aspect: 1,
    // ALMA 2014 (eso1436a): disc ~ 240 AU across.
    widthPc: 0.0016,
    depth: { model: 'barrel', a: 0.38, b: 0.27, angleDeg: 42, lobe: 0.04 },
    brightness: 1,
    core: { at: [0.5, 0.5], color: [1, 0.85, 0.7], label: 'HL Tau' },
    facts: {
      type: tx('Gezegen oluşturan disk · ~1 milyon yaşında yıldız'),
      stats: [
        [tx('Disk'), tx('~240 AU çap')],
        [tx('Görüntü'), tx('ALMA radyo teleskobu, 2014')],
      ],
      text: tx('Bir yıldızın çevresinde gezegenlerin doğduğu diskin ilk keskin fotoğrafı. Koyu boşluklar, büyüyen genç gezegenlerin yörüngelerinde tozu süpürdüğü yerler olabilir. Yıldız yalnızca bir milyon yaşında olduğu için bu, gezegenlerin sanılandan hızlı oluştuğunu düşündürdü.'),
    },
  },
  {
    kind: 'nebula',
    id: 'barnard68',
    name: tx('Barnard 68 (karanlık bulut)'),
    short: 'Barnard 68',
    category: 'birth',
    ra: 260.6658,
    dec: -23.8292,
    distPc: 125,
    framePc: 0.35,
    image: 'barnard68',
    aspect: 2301 / 2286,
    onSky: [0, 0.73, 0.019, -0.03],
    // VLT (eso0102b): B, I and K bands; the cloud ~ 0.15 pc across (Alves et al. 2001).
    widthPc: 0.24,
    depth: { model: 'sheet' },
    starField: true,
    brightness: 1,
    facts: {
      type: tx('Bok küreciği · çökmek üzere olan bulut'),
      stats: [
        [tx('Çap'), tx('~0,5 ışık yılı')],
        [tx('Kütle'), tx('~2 Güneş')],
      ],
      text: tx('Arkasındaki yıldızların ışığını tümüyle kesen soğuk, yoğun bir toz ve gaz küreciği. Bu görüntüde kızılötesi de katıldı: kızılötesi tozu delip geçebildiği için arkadaki yıldızlar kırmızı noktalar olarak görünüyor. İçi -260 °C; birkaç yüz bin yıl içinde çöküp bir yıldız doğurabilir.'),
      didYouKnow: tx('Görünür ışıkta gökyüzünde bir delik gibi durur: Edward Barnard 1919’da onu “yıldızsız boşluk” olarak listeledi.'),
    },
  },
  {
    kind: 'nebula',
    id: 'tarantula',
    name: tx('Tarantula Bulutsusu (30 Doradus)'),
    short: tx('Tarantula Bulutsusu'),
    category: 'birth',
    ra: 84.6767,
    dec: -69.1,
    distPc: 49_590,
    framePc: 150,
    image: 'tarantula',
    aspect: 4096 / 2369,
    onSky: [-13.5, 1.01, -0.066, 0.037],
    // Webb NIRCam mosaic (weic2212a), 340 light years across.
    widthPc: 104,
    depth: { model: 'bowl', cx: 0.57, cy: 0.55, deep: 0.25, curvature: 0.8 },
    brightness: 1,
    facts: {
      type: tx('Yerel Grup’un en büyük yıldız doğum bölgesi'),
      stats: [
        [tx('Yer'), tx('Büyük Macellan Bulutu')],
        [tx('Genişlik'), tx('340 ışık yılı (bu görüntü, Webb)')],
      ],
      text: tx('Komşu galaksimiz Büyük Macellan Bulutu’ndaki dev doğum bölgesi. Ortasındaki R136 kümesinde bilinen en ağır yıldızlar (R136a1) var; onların ışığı ve rüzgârı gazı oyup parlatıyor. Orion Bulutsusu kadar yakın olsaydı gökyüzünde gölge düşürecek kadar parlak olurdu.'),
      didYouKnow: tx('1987’de bu bulutsunun yakınında patlayan SN 1987A, teleskop çağının çıplak gözle görülen tek süpernovası oldu.'),
    },
  },
  {
    kind: 'system',
    id: 'pistol',
    name: tx('Tabanca Yıldızı'),
    short: tx('Tabanca Yıldızı'),
    category: 'giant',
    ra: 266.5635,
    dec: -28.8343,
    distPc: 8000,
    framePc: 9 * AU,
    // Najarro et al. 2009 (ApJ 691, 1816).
    stars: [{ name: tx('Tabanca Yıldızı'), radiusSun: 306, tempK: 11_800, massSun: 27.5 }],
    supergiant: true,
    facts: {
      type: tx('Parlak mavi değişen (LBV) · galaksi merkezi yakınında'),
      stats: [
        [tx('Parlaklık'), tx('Güneş’in ~1,6 milyon katı')],
        [tx('Doğuştaki kütle'), tx('~100 Güneş')],
      ],
      text: tx('Samanyolu’nun en parlak yıldızlarından; ama galaksinin merkezine yakın, kalın toz bulutlarının ardında olduğu için ancak kızılötesinde görülebiliyor. Çevresine savurduğu gaz, tabanca biçiminde bir bulutsu oluşturmuş: adı oradan geliyor.'),
      didYouKnow: tx('Toz olmasaydı çıplak gözle kolayca görülebilirdi; gerçekte ışığının ancak on milyarda biri bize ulaşıyor.'),
    },
  },
  {
    kind: 'system',
    id: 'pcyg',
    name: 'P Cygni',
    short: 'P Cygni',
    category: 'variable',
    ra: 304.4467,
    dec: 38.0329,
    distPc: 1700,
    framePc: 2.5 * AU,
    // Najarro 2001; Lamers & de Groot 1992.
    stars: [{ name: 'P Cygni', radiusSun: 76, tempK: 18_700, massSun: 37 }],
    supergiant: true,
    facts: {
      type: tx('Parlak mavi değişen (LBV) · 1600’de beliren yıldız'),
      stats: [
        [tx('Parlaklık'), tx('Güneş’in ~600 bin katı')],
      ],
      text: tx('1600’de birden parlayıp çıplak gözle görülür hâle geldi, sonra söndü, 1650’lerde yeniden parladı. Şiddetli rüzgârı tayfında öyle belirgin bir iz bırakır ki, böyle genişleyen rüzgârların tayf çizgisine bugün “P Cygni profili” denir.'),
    },
  },

  // ---- Nebulae --------------------------------------------------------------------------------
  {
    kind: 'nebula',
    id: 'crab',
    name: tx('Yengeç Bulutsusu ve Pulsarı'),
    short: tx('Yengeç Bulutsusu'),
    category: 'nebula',
    ra: 83.633,
    dec: 22.0145,
    distPc: 2000,
    framePc: 8,
    image: 'crab',
    aspect: 1,
    onSky: [0, 0.81, -0.017, 0],
    widthPc: 4.6,
    depth: { model: 'shell', a: 0.46, b: 0.33, angleDeg: -20, depth: 0.3, interiorBlue: true },
    brightness: 1,
    pulsar: {
      at: [0.52, 0.51],
      // Ng & Romani 2004: spin axis position angle and inclination.
      positionAngleDeg: 124,
      inclinationDeg: 61,
      magneticDeg: 55,
      periodS: 0.0337,
      shownPeriodS: 0.0337,
      beamLengthPc: 1.3,
    },
    facts: {
      type: tx('Süpernova kalıntısı + pulsar'),
      stats: [
        [tx('Patlama'), tx('1054 yılı')],
        [tx('Boyut'), tx('~11 ışık yılı')],
        [tx('Pulsar'), 'saniyede 30 tur'],
      ],
      text: tx("1054'te Çinli gökbilimcilerin gündüz bile gördüğü süpernovanın kalıntısı. Merkezdeki pulsar, bulutsunun mavi ışıltısını besleyen enerji kaynağı."),
      didYouKnow: tx('Bulutsu hâlâ saniyede 1.500 km hızla genişliyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'orion',
    name: tx('Orion Bulutsusu (M42)'),
    short: tx('Orion Bulutsusu'),
    category: 'birth',
    ra: 83.822,
    dec: -5.391,
    distPc: 412,
    framePc: 13,
    image: 'orion',
    aspect: 1,
    onSky: [0, 0.5, 0.027, -0.026],
    widthPc: 7.3,
    depth: { model: 'bowl', cx: 0.07, cy: 0.02, deep: 0.055, curvature: 0.23 },
    brightness: 1,
    facts: {
      type: tx('Yıldız doğum bölgesi'),
      stats: [
        [tx('Boyut'), tx('~24 ışık yılı')],
        [tx('Yıldız'), tx('~2.000 genç yıldız')],
      ],
      text: tx("Bize en yakın büyük yıldız doğum bölgesi; çıplak gözle Avcı'nın kılıcında bulanık bir leke olarak görünür. Trapez yıldızlarının ışığı arkadaki gaz çanağını oyarak parlatıyor."),
      didYouKnow: tx('Hubble burada oluşmakta olan gezegen sistemlerini (proplidleri) ilk kez fotoğrafladı.'),
    },
  },
  {
    kind: 'nebula',
    id: 'pillars',
    name: tx('Yaratılış Sütunları (M16)'),
    short: tx('Yaratılış Sütunları'),
    category: 'birth',
    ra: 274.7,
    dec: -13.8,
    distPc: 1740,
    framePc: 3.2,
    image: 'pillars',
    aspect: 2365 / 4096,
    widthPc: 1.3,
    depth: { model: 'pillars' },
    brightness: 1,
    facts: {
      type: tx('Gaz ve toz sütunları'),
      stats: [
        [tx('Boy'), tx('~4 ışık yılı')],
        [tx('Görüntü'), 'Webb, 2022'],
      ],
      text: tx("Kartal Bulutsusu'ndaki soğuk gaz ve toz sütunları. İçlerinde yeni yıldızlar doğuyor; yakındaki sıcak yıldızların ışığı onları yavaşça aşındırıyor."),
      didYouKnow: tx('Sütunların uçlarındaki kırmızı lekeler, gazını hâlâ dışarı püskürten bebek yıldızlar.'),
    },
  },
  {
    kind: 'nebula',
    id: 'carina',
    name: tx('Kozmik Uçurumlar (Karina, NGC 3324)'),
    short: tx('Kozmik Uçurumlar'),
    category: 'birth',
    ra: 159.33,
    dec: -58.633,
    distPc: 2350,
    framePc: 9,
    image: 'carina',
    aspect: 3840 / 2224,
    widthPc: 5.5,
    depth: { model: 'sheet' },
    brightness: 1,
    facts: {
      type: tx('Yıldız doğum bölgesinin kenarı'),
      stats: [
        [tx('Uçurum yüksekliği'), tx('~7 ışık yılı')],
        [tx('Görüntü'), tx("Webb'in ilk görüntülerinden, 2022")],
      ],
      text: tx("Karina Bulutsusu'ndaki dev bir gaz boşluğunun kenarı. Yukarıdaki sıcak yıldızların ışığı ve rüzgârı tozu oyup bu 'dağ sırasını' şekillendirdi."),
    },
  },
  {
    kind: 'nebula',
    id: 'lagoon',
    name: tx('Lagün Bulutsusu (M8)'),
    short: tx('Lagün Bulutsusu'),
    category: 'birth',
    ra: 270.904,
    dec: -24.383,
    distPc: 1250,
    framePc: 2.4,
    image: 'lagoon',
    aspect: 3481 / 4097,
    onSky: [45, 1, -0.105, 0.06],
    widthPc: 1.3,
    depth: { model: 'sheet' },
    brightness: 1,
    facts: {
      type: tx('Yıldız doğum bölgesi'),
      stats: [
        [tx('Bulutsu'), tx('~55 × 20 ışık yılı')],
        [tx('Görüntü'), tx("Hubble'ın 28. yaşı, 2018")],
      ],
      text: tx("Görüntünün merkezindeki dev yıldız Herschel 36'nın ışığı ve rüzgârı çevresindeki gazı oyup kıvrımlı kuleler hâline getiriyor."),
    },
  },
  {
    kind: 'nebula',
    id: 'trifid',
    name: tx('Üç Boğumlu Bulutsu (M20)'),
    short: tx('Trifid Bulutsusu'),
    category: 'birth',
    ra: 270.596,
    dec: -23.03,
    distPc: 1260,
    framePc: 2.2,
    image: 'trifid',
    aspect: 3840 / 3717,
    widthPc: 1.2,
    depth: { model: 'pillars' },
    brightness: 1,
    facts: {
      type: tx('Yıldız doğum bölgesi'),
      stats: [[tx('Görüntü'), 'Hubble']],
      text: tx('Kırmızı salma bulutsusu, mavi yansıma bulutsusu ve koyu toz şeritleri bir arada. Görüntüdeki sütunun ucundan genç bir yıldızın jeti fışkırıyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'horsehead',
    name: tx('Atbaşı Bulutsusu'),
    short: tx('Atbaşı Bulutsusu'),
    category: 'birth',
    ra: 85.245,
    dec: -2.458,
    distPc: 420,
    framePc: 1.4,
    image: 'horsehead',
    aspect: 2839 / 2065,
    onSky: [-104, 0.77, 0.079, 0.04],
    widthPc: 0.75,
    depth: { model: 'pillars' },
    brightness: 0.8,
    facts: {
      type: tx('Karanlık bulutsu'),
      stats: [
        [tx('Baş'), tx('~3,5 ışık yılı')],
        [tx('Görüntü'), tx('Hubble kızılötesi, 2013')],
      ],
      text: tx('Arkadaki parlak gazın önünde siluet olarak görünen soğuk toz bulutu. Kızılötesinde içi görünür hâle gelir; yaklaşık 5 milyon yıl içinde dağılıp kaybolacak.'),
    },
  },
  {
    kind: 'nebula',
    id: 'westerlund2',
    name: 'Westerlund 2',
    short: 'Westerlund 2',
    category: 'birth',
    ra: 156.0042,
    dec: -57.7639,
    distPc: 4200,
    framePc: 20,
    image: 'westerlund2',
    aspect: 3840 / 2877,
    onSky: [-8.5, 0.75, -0.073, -0.002],
    widthPc: 12,
    depth: { model: 'bowl', cx: 0.1, cy: 0.08, deep: 0.05, curvature: 0.3 },
    brightness: 1,
    facts: {
      type: tx('Genç dev yıldız kümesi'),
      stats: [
        [tx('Yaş'), tx('~2 milyon yıl')],
        [tx('Yıldız'), '~3.000'],
        [tx('Görüntü'), tx("Hubble'ın 25. yaşı, 2015")],
      ],
      text: tx('Galaksimizin en sıcak ve en ağır yıldızlarından bazılarını barındıran genç küme. Yıldızların ışığı çevrelerindeki gazı oyarak dev bir boşluk açıyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'ring',
    name: tx('Halka Bulutsusu (M57)'),
    short: tx('Halka Bulutsusu'),
    category: 'nebula',
    ra: 283.396,
    dec: 33.029,
    distPc: 790,
    framePc: 1.3,
    image: 'ring',
    aspect: 3840 / 3895,
    onSky: [140, 0.67, 0.014, 0.006],
    widthPc: 0.73,
    depth: { model: 'barrel', a: 0.28, b: 0.22, angleDeg: 30, lobe: 0.5 },
    brightness: 1,
    core: { at: [0.5, 0.5], color: [0.85, 0.9, 1] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Boyut'), tx('~1,3 ışık yılı')],
        [tx('Yaş'), tx('~4.000 yıl')],
        [tx('Görüntü'), 'Webb, 2023'],
      ],
      text: tx('Güneş benzeri bir yıldızın ölürken dışarı attığı gaz. Halka aslında bize ucundan bakan bir fıçı; ortadaki beyaz cüce, yıldızdan geriye kalan sıcak çekirdek.'),
      didYouKnow: tx('Güneş de yaklaşık 5 milyar yıl sonra buna benzer bir bulutsu bırakacak.'),
    },
  },
  {
    kind: 'nebula',
    id: 'southernring',
    name: tx('Güney Halka Bulutsusu (NGC 3132)'),
    short: tx('Güney Halka'),
    category: 'nebula',
    ra: 151.7571,
    dec: -40.4365,
    distPc: 760,
    framePc: 0.5,
    image: 'southernring',
    aspect: 3840 / 3576,
    onSky: [112, 1.96, 0.041, 0.017],
    widthPc: 0.27,
    depth: { model: 'barrel', a: 0.26, b: 0.17, angleDeg: 20, lobe: 0.45 },
    brightness: 1,
    core: { at: [0.47, 0.49], color: [1, 0.92, 0.8] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Boyut'), tx('~0,5 ışık yılı')],
        [tx('Görüntü'), tx("Webb'in ilk görüntülerinden, 2022")],
      ],
      text: tx('Webb, merkezde iki yıldız olduğunu gösterdi: parlak olanın yanında, bulutsuyu asıl yaratan sönük ve tozlu bir beyaz cüce saklanıyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'helix',
    name: tx('Sarmal Bulutsu (NGC 7293)'),
    short: tx('Sarmal Bulutsu'),
    category: 'nebula',
    ra: 337.4108,
    dec: -20.8372,
    distPc: 200,
    framePc: 2.4,
    image: 'helix',
    aspect: 3800 / 4096,
    onSky: [-0.5, 1.12, -0.034, -0.002],
    widthPc: 1.4,
    depth: { model: 'barrel', a: 0.3, b: 0.27, angleDeg: 0, lobe: 0.4 },
    brightness: 1,
    core: { at: [0.5, 0.5], color: [0.85, 0.9, 1] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Boyut'), tx('~2,5 ışık yılı')],
        [tx('Lakabı'), tx("Tanrı'nın Gözü")],
      ],
      text: tx('Bize en yakın gezegenimsi bulutsulardan. Halkanın iç kenarındaki binlerce kuyruklu yıldız benzeri gaz düğümü, sıcak rüzgârın soğuk gazı yontmasıyla oluştu.'),
    },
  },
  {
    kind: 'nebula',
    id: 'catseye',
    name: tx('Kedi Gözü Bulutsusu (NGC 6543)'),
    short: tx('Kedi Gözü'),
    category: 'nebula',
    ra: 269.6391,
    dec: 66.6331,
    distPc: 1000,
    framePc: 0.22,
    image: 'catseye',
    aspect: 1,
    widthPc: 0.12,
    depth: { model: 'shell', a: 0.36, b: 0.42, angleDeg: 0, depth: 0.32 },
    brightness: 1,
    core: { at: [0.5, 0.49], color: [0.85, 0.9, 1] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Yaş'), tx('~1.000 yıl')],
        [tx('Görüntü'), 'Hubble'],
      ],
      text: tx('Bilinen en karmaşık gezegenimsi bulutsulardan: iç içe kabuklar, jetler ve düğümler. Merkezdeki yıldızın bir eşi olabileceği düşünülüyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'butterfly',
    name: tx('Kelebek Bulutsusu (NGC 6302)'),
    short: tx('Kelebek Bulutsusu'),
    category: 'nebula',
    ra: 258.4349,
    dec: -37.1031,
    distPc: 1040,
    framePc: 1.1,
    image: 'butterfly',
    aspect: 3515 / 4096,
    onSky: [128.5, 1.18, 0.069, -0.023],
    widthPc: 0.6,
    depth: { model: 'bipolar', axisDeg: 62, waist: 0.03, flare: 0.45 },
    brightness: 1,
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Kanat açıklığı'), tx('~3 ışık yılı')],
        [tx('Merkez yıldız'), '~250.000 °C'],
      ],
      text: tx('Ölen bir yıldızın gazı, belindeki kalın toz halkası yüzünden iki yana fışkırarak kanatları oluşturdu. Merkezdeki yıldız bilinen en sıcak yıldızlardan.'),
    },
  },
  {
    kind: 'nebula',
    id: 'etacar',
    name: tx('Eta Karina ve Homunculus'),
    short: tx('Eta Karina'),
    category: 'nebula',
    ra: 161.2648,
    dec: -59.6844,
    distPc: 2300,
    framePc: 0.55,
    image: 'etacar',
    aspect: 1,
    widthPc: 0.3,
    depth: { model: 'bipolar', axisDeg: 35, waist: 0.02, flare: 0.5 },
    brightness: 0.9,
    core: { at: [0.53, 0.47], color: [1, 0.95, 0.85] },
    facts: {
      type: tx('Patlamaya hazır dev yıldız çifti'),
      stats: [
        [tx('Kütle'), tx('~100 + 30 Güneş kütlesi')],
        [tx('Büyük Patlama'), '1843'],
      ],
      text: tx("1843'teki 'Büyük Patlama'da Sirius'tan sonra gökyüzünün en parlak ikinci yıldızı oldu ve bu çift loblu Homunculus bulutsusunu saçtı. Bir gün süpernova olarak patlayacak."),
    },
  },
  {
    kind: 'nebula',
    id: 'casa',
    name: 'Cassiopeia A',
    short: 'Cassiopeia A',
    category: 'nebula',
    ra: 350.85,
    dec: 58.815,
    distPc: 3400,
    framePc: 9,
    image: 'casa',
    aspect: 1,
    widthPc: 5.5,
    depth: { model: 'shell', a: 0.34, b: 0.34, angleDeg: 0, depth: 0.32 },
    brightness: 1,
    core: { at: [0.5, 0.5], color: [0.7, 0.8, 1] },
    facts: {
      type: tx('Süpernova kalıntısı'),
      stats: [
        [tx('Patlama'), '~1680'],
        [tx('Boyut'), tx('~10 ışık yılı')],
        [tx('Görüntü'), 'Webb MIRI, 2023'],
      ],
      text: tx("Samanyolu'ndaki en genç süpernova kalıntılarından. Patlayan yıldızın kalıntıları hâlâ saniyede 5.000 km hızla genişliyor; merkezde bir nötron yıldızı kaldı."),
    },
  },
  {
    kind: 'nebula',
    id: 'veil',
    name: tx('Kuğu İlmeği (Peçe Bulutsusu)'),
    short: tx('Peçe Bulutsusu'),
    category: 'nebula',
    ra: 312.75,
    dec: 30.67,
    distPc: 735,
    framePc: 70,
    image: 'veil',
    aspect: 3840 / 3333,
    onSky: [0, 1.41, -0.017, -0.036],
    widthPc: 45,
    depth: { model: 'shell', a: 0.38, b: 0.42, angleDeg: 0, depth: 0.35 },
    brightness: 1,
    facts: {
      type: tx('Süpernova kalıntısı'),
      stats: [
        [tx('Patlama'), tx('~10.000–20.000 yıl önce')],
        [tx('Çap'), tx('~120 ışık yılı')],
        [tx('Görüntü'), tx('GALEX morötesi')],
      ],
      text: tx('Eski bir süpernovanın genişleyen şok dalgası. Gökyüzünde dolunayın altı katı genişliğinde bir çember çiziyor.'),
    },
  },

  // ---- Star systems ---------------------------------------------------------------------------
  {
    kind: 'system',
    id: 'alphacen',
    name: tx('Alfa Centauri A ve B'),
    short: tx('Alfa Centauri'),
    category: 'system',
    ra: 219.9,
    dec: -60.835,
    distPc: 1.347,
    framePc: 80 * AU,
    stars: [
      { name: tx('Alfa Centauri A'), radiusSun: 1.2234, tempK: 5790, massSun: 1.0788 },
      { name: tx('Alfa Centauri B'), radiusSun: 0.8632, tempK: 5260, massSun: 0.9092 },
    ],
    // Pourbaix & Boffin 2016.
    orbit: { aAu: 23.4, e: 0.5179, iDeg: 79.32, OmegaDeg: 205.07, omegaDeg: 232.3, periodYears: 79.91, tP: 1955.66 },
    facts: {
      type: tx('Çift yıldız'),
      stats: [
        [tx('Yörünge'), tx('80 yıl')],
        [tx('Ayrılık'), '11–35 AU'],
      ],
      text: tx("Güneş'e en yakın yıldız sistemi. Biri Güneş'ten biraz büyük, diğeri biraz küçük iki yıldız birbirinin etrafında dönüyor; üçüncü üye Proxima çok uzaktan onlara eşlik ediyor."),
      didYouKnow: tx('Bugünkü en hızlı uzay aracıyla bile oraya varmak binlerce yıl sürer.'),
    },
  },
  {
    kind: 'system',
    id: 'proxima',
    name: 'Proxima Centauri',
    short: 'Proxima Centauri',
    category: 'system',
    ra: 217.4289,
    dec: -62.6795,
    distPc: 1.302,
    framePc: 0.14 * AU,
    stars: [{ name: 'Proxima Centauri', radiusSun: 0.1542, tempK: 3042, massSun: 0.1221 }],
    planets: [
      { name: 'Proxima d', aAu: 0.02885, periodDays: 5.122, radiusEarth: 0.81, massEarth: 0.26, measured: tx('En az kütle 0,26 M⊕ (ESPRESSO, 2022)'), color: [0.55, 0.45, 0.4] },
      { name: 'Proxima b', aAu: 0.04857, periodDays: 11.186, radiusEarth: 1.07, massEarth: 1.07, measured: tx('En az kütle 1,07 M⊕ (ESPRESSO, 2020)'), color: [0.62, 0.48, 0.38], note: tx('yaşanabilir bölgede') },
    ],
    planetInclinationDeg: 60,
    facts: {
      type: tx('Kırmızı cüce + gezegenler'),
      stats: [
        [tx('Konum'), tx("Güneş'e en yakın yıldız")],
        ['Proxima b', tx('yaşanabilir bölgede')],
      ],
      text: tx("Güneş'e en yakın yıldız. Çevresinde Dünya kütlesinde bir gezegen, Proxima b, sıvı suyun var olabileceği sıcaklık bölgesinde dönüyor."),
      didYouKnow: tx('Proxima sık sık güçlü patlamalar yapar; gezegenin atmosferini koruyup koruyamadığı bilinmiyor.'),
    },
  },
  {
    kind: 'system',
    id: 'sirius',
    name: tx('Sirius A ve B'),
    short: 'Sirius',
    category: 'system',
    ra: 101.2872,
    dec: -16.7161,
    distPc: 2.64,
    framePc: 65 * AU,
    stars: [
      { name: 'Sirius A', radiusSun: 1.711, tempK: 9940, massSun: 2.063 },
      { name: tx('Sirius B (beyaz cüce)'), radiusSun: 0.0084, tempK: 25_000, massSun: 1.018 },
    ],
    // Bond et al. 2017.
    orbit: { aAu: 19.8, e: 0.5923, iDeg: 136.3, OmegaDeg: 45.4, omegaDeg: 149.2, periodYears: 50.13, tP: 1994.57 },
    facts: {
      type: tx('Çift yıldız (yıldız + beyaz cüce)'),
      stats: [
        [tx('Parlaklık'), tx('gece gökyüzünün en parlak yıldızı')],
        [tx('Yörünge'), tx('50 yıl')],
      ],
      text: tx("Sirius A'nın küçük eşi Sirius B, Dünya büyüklüğünde ama Güneş kütlesinde bir beyaz cüce: bir yıldızın ölümünden geriye kalan sıcak çekirdek."),
      didYouKnow: tx("Sirius B'nin varlığı 1844'te Sirius'un yalpalamasından tahmin edildi; ancak 1862'de görülebildi."),
    },
  },
  {
    kind: 'system',
    id: 'trappist1',
    name: 'TRAPPIST-1',
    short: 'TRAPPIST-1',
    category: 'system',
    ra: 346.6222,
    dec: -5.0414,
    distPc: 12.43,
    framePc: 0.17 * AU,
    stars: [{ name: 'TRAPPIST-1', radiusSun: 0.1192, tempK: 2566, massSun: 0.0898 }],
    // Agol et al. 2021.
    planets: [
      { name: 'b', aAu: 0.01154, periodDays: 1.511, radiusEarth: 1.116, massEarth: 1.374, atmosphere: 'none', measured: tx('JWST 15 µm (Greene ve ark. 2023): gündüz yüzü ~500 K, ısıyı dağıtacak kalın atmosfer yok'), color: [0.6, 0.45, 0.35] },
      { name: 'c', aAu: 0.0158, periodDays: 2.422, radiusEarth: 1.097, massEarth: 1.308, atmosphere: 'thin', measured: tx('JWST (Zieba ve ark. 2023): kalın CO₂ atmosferi yok; ince ya da hiç atmosfer'), color: [0.65, 0.55, 0.45] },
      { name: 'd', aAu: 0.02227, periodDays: 4.05, radiusEarth: 0.788, massEarth: 0.388, measured: tx('TRAPPIST-1 kütlesi: Agol ve ark. 2021 (geçiş zamanlaması)'), color: [0.55, 0.6, 0.7] },
      { name: 'e', aAu: 0.02925, periodDays: 6.1, radiusEarth: 0.92, massEarth: 0.692, measured: tx('TRAPPIST-1 kütlesi: Agol ve ark. 2021 (geçiş zamanlaması)'), color: [0.4, 0.55, 0.75], note: tx('yaşanabilir bölgede') },
      { name: 'f', aAu: 0.03849, periodDays: 9.207, radiusEarth: 1.045, massEarth: 1.039, measured: tx('TRAPPIST-1 kütlesi: Agol ve ark. 2021 (geçiş zamanlaması)'), color: [0.55, 0.7, 0.8], note: tx('yaşanabilir bölgede') },
      { name: 'g', aAu: 0.04683, periodDays: 12.353, radiusEarth: 1.129, massEarth: 1.321, measured: tx('TRAPPIST-1 kütlesi: Agol ve ark. 2021 (geçiş zamanlaması)'), color: [0.7, 0.75, 0.85], note: tx('yaşanabilir bölgede') },
      { name: 'h', aAu: 0.06189, periodDays: 18.767, radiusEarth: 0.755, massEarth: 0.326, measured: tx('TRAPPIST-1 kütlesi: Agol ve ark. 2021 (geçiş zamanlaması)'), color: [0.8, 0.82, 0.88] },
    ],
    planetInclinationDeg: 80,
    facts: {
      type: tx('Kırmızı cüce + 7 gezegen'),
      stats: [
        [tx('Gezegen'), tx('7 Dünya boyutunda')],
        [tx('Yaşanabilir bölge'), '3 gezegen'],
      ],
      text: tx("Jüpiter'den biraz büyük soğuk bir yıldızın çevresinde yedi kayalık gezegen. Hepsi Merkür'ün Güneş'e uzaklığından çok daha yakın; bir gezegenin yüzeyinden ötekiler Ay'dan büyük görünür."),
      didYouKnow: tx('Gezegenlerin yörünge süreleri neredeyse tam sayı oranlarında; bir müzik akoru gibi uyumlular.'),
    },
  },
  {
    kind: 'system',
    id: 'betelgeuse',
    name: 'Betelgeuse',
    short: 'Betelgeuse',
    category: 'system',
    ra: 88.7929,
    dec: 7.4071,
    distPc: 168,
    framePc: 16 * AU,
    stars: [{ name: 'Betelgeuse', radiusSun: 764, tempK: 3600, massSun: 18 }],
    supergiant: true,
    facts: {
      type: tx('Kırmızı süperdev'),
      stats: [
        [tx('Yarıçap'), tx("Güneş'in ~760 katı")],
        [tx('Yaş'), tx('~10 milyon yıl')],
      ],
      text: tx("Güneş'in yerine konsa Mars'ın yörüngesine kadar her şeyi yutardı. Yüzeyi dev konveksiyon hücreleriyle kaynıyor; ömrünün sonunda süpernova olarak patlayacak."),
      didYouKnow: tx("2019–2020'deki 'Büyük Kararma'da parlaklığı üçte ikisine düştü; yüzeyinden kopan bir toz bulutu yüzündendi."),
    },
  },

  // ---- Giant stars ------------------------------------------------------------------------------
  {
    kind: 'system',
    id: 'uyscuti',
    name: 'UY Scuti',
    short: 'UY Scuti',
    category: 'giant',
    ra: 276.902,
    dec: -12.4664,
    distPc: 2900,
    framePc: 22 * AU,
    stars: [{ name: 'UY Scuti', radiusSun: 909, tempK: 3365, massSun: 8 }],
    supergiant: true,
    facts: {
      type: tx('Kırmızı süperdev'),
      stats: [
        [tx('Yarıçap'), tx("Güneş'in ~900 katı (Gaia DR3)")],
        [tx('Sıcaklık'), '~3.400 K'],
        [tx('Parlaklık'), tx("Güneş'in ~100.000 katı")],
      ],
      text: tx("Bilinen en büyük yıldızlardan. Güneş'in yerinde olsa Jüpiter'in yörüngesine yaklaşırdı; içine yaklaşık 5 milyar Güneş sığardı. Kütlesi ise yalnızca birkaç Güneş kadar: çok seyrek, şişkin bir gaz küresi."),
      didYouKnow: tx("Işığın UY Scuti'nin çevresini bir kez dolanması yaklaşık 7 saat sürer; Güneş'te bu 14,5 saniye."),
    },
  },
  {
    kind: 'system',
    id: 'vycma',
    name: 'VY Canis Majoris',
    short: 'VY CMa',
    category: 'giant',
    ra: 110.743,
    dec: -25.7675,
    distPc: 1170,
    framePc: 34 * AU,
    stars: [{ name: 'VY Canis Majoris', radiusSun: 1420, tempK: 3490, massSun: 17 }],
    supergiant: true,
    facts: {
      type: tx('Kırmızı hiperdev'),
      stats: [
        [tx('Yarıçap'), tx("Güneş'in ~1.400 katı")],
        [tx('Kütle'), tx('~17 Güneş')],
        [tx('Uzaklık'), tx('3.800 ışık yılı')],
      ],
      text: tx("Samanyolu'nun en büyük ve en çok kütle kaybeden yıldızlarından. Yüzeyinden kopan dev gaz yayları ve toz bulutlarıyla sarılı; Güneş'in yerinde olsa Satürn'ün yörüngesine kadar uzanırdı."),
      didYouKnow: tx('Her yıl Dünya kütlesinin yaklaşık 30 katı kadar maddeyi uzaya savuruyor.'),
    },
  },
  {
    kind: 'system',
    id: 'st2-18',
    name: 'Stephenson 2-18',
    short: 'Stephenson 2-18',
    category: 'giant',
    ra: 279.76,
    dec: -6.0863,
    distPc: 5800,
    framePc: 50 * AU,
    stars: [{ name: 'Stephenson 2-18', radiusSun: 2150, tempK: 3200, massSun: 20 }],
    supergiant: true,
    facts: {
      type: tx('Kırmızı süperdev (aday en büyük yıldız)'),
      stats: [
        [tx('Yarıçap'), tx("Güneş'in ~2.150 katı (belirsiz)")],
        [tx('Uzaklık'), tx('~19.000 ışık yılı')],
        [tx('Küme'), 'Stephenson 2'],
      ],
      text: tx("Bazı ölçümlere göre bilinen en büyük yıldız: Güneş'in yerinde olsa Satürn'ün yörüngesini aşardı. Uzaklığı ve sıcaklığı belirsiz olduğu için gerçek boyutu tartışmalı; birkaç kat daha küçük de olabilir."),
      didYouKnow: tx('Hacmine yaklaşık 10 milyar Güneş sığar.'),
    },
  },
  {
    kind: 'system',
    id: 'r136a1',
    name: 'R136a1',
    short: 'R136a1 (BMB)',
    category: 'giant',
    ra: 84.6766,
    dec: -69.1009,
    distPc: 49_590,
    framePc: 1.5 * AU,
    stars: [{ name: 'R136a1', radiusSun: 42.7, tempK: 46_000, massSun: 196 }],
    facts: {
      type: tx('Wolf-Rayet yıldızı · bilinen en ağır yıldız'),
      stats: [
        [tx('Kütle'), tx('~200 Güneş (Kalari ve ark. 2022)')],
        [tx('Parlaklık'), tx("Güneş'in ~5 milyon katı")],
        [tx('Yer'), tx('Büyük Macellan Bulutu, Tarantula Bulutsusu')],
      ],
      text: tx("Bilinen en ağır ve en parlak yıldız, Samanyolu'nun uydusu Büyük Macellan Bulutu'nda. Yüzeyi 46.000 derece; şiddetli rüzgârıyla her yıl Dünya kütlesinin birkaç katını kaybediyor. Birkaç milyon yıl içinde patlayacak."),
      didYouKnow: tx('Güneş ile yer değiştirse Dünya, Güneş ışığının milyonlarca katıyla yanardı.'),
    },
  },
  {
    kind: 'system',
    id: 'wohg64',
    name: 'WOH G64',
    short: 'WOH G64 (BMB)',
    category: 'giant',
    ra: 73.794,
    dec: -68.3417,
    distPc: 49_590,
    framePc: 36 * AU,
    stars: [{ name: 'WOH G64', radiusSun: 1540, tempK: 3400, massSun: 25 }],
    supergiant: true,
    facts: {
      type: tx('Kırmızı süperdev → sarı hiperdev'),
      stats: [
        [tx('Yarıçap'), tx("Güneş'in ~1.500 katı")],
        [tx('Yer'), tx('Büyük Macellan Bulutu')],
        [tx('İlk yakın görüntü'), '2024, VLTI (GRAVITY)'],
      ],
      text: tx("Başka bir galakside yakından görüntülenen ilk yıldız. Çevresinde yumurta biçimli bir toz kozası var. 2014'ten bu yana ısınıp sarı hiperdeve dönüşüyor: büyük olasılıkla patlamadan önceki son evrelerinde."),
      didYouKnow: tx("Görüntüsü, Ay'daki bir insanı Dünya'dan seçmeye yetecek keskinlikte bir teleskop ağıyla çekildi."),
    },
  },

  // ---- Clusters -------------------------------------------------------------------------------
  {
    kind: 'cluster',
    id: 'omegacen',
    name: 'Omega Centauri',
    short: 'Omega Centauri',
    category: 'cluster',
    ra: 201.6968,
    dec: -47.4795,
    distPc: 5430,
    framePc: 45,
    scalePc: 6,
    stars: 160_000,
    globular: true,
    blackHoleMassSun: 8200,
    facts: {
      type: tx('Küresel yıldız kümesi'),
      stats: [
        [tx('Yıldız'), '~10 milyon'],
        [tx('Yaş'), tx('~12 milyar yıl')],
        [tx('Merkez'), tx('≥8.200 M☉ kara delik (2024)')],
      ],
      text: tx("Samanyolu'nun en büyük küresel kümesi; muhtemelen galaksimizin yuttuğu bir cüce gökadanın çekirdeği. Merkezinde ara kütleli bir kara delik bulundu."),
    },
  },
  {
    kind: 'cluster',
    id: 'pleiades',
    name: tx('Ülker (Pleiades, M45)'),
    short: tx('Ülker'),
    category: 'cluster',
    ra: 56.75,
    dec: 24.12,
    distPc: 136,
    framePc: 14,
    scalePc: 1.8,
    stars: 1400,
    globular: false,
    reflectionNebula: true,
    members: [
      { name: 'Alkyone', ra: 56.8711, dec: 24.1051, color: [0.7, 0.8, 1] },
      { name: 'Atlas', ra: 57.2906, dec: 24.0534, color: [0.72, 0.8, 1] },
      { name: 'Elektra', ra: 56.2189, dec: 24.1133, color: [0.7, 0.8, 1] },
      { name: 'Maia', ra: 56.4567, dec: 24.3678, color: [0.72, 0.82, 1] },
      { name: 'Merope', ra: 56.5816, dec: 23.9484, color: [0.72, 0.82, 1] },
      { name: 'Taygeta', ra: 56.3021, dec: 24.4672, color: [0.74, 0.84, 1] },
      { name: 'Pleione', ra: 57.2967, dec: 24.1367, color: [0.75, 0.84, 1] },
      { name: 'Kelaino', ra: 56.2006, dec: 24.2894, color: [0.76, 0.85, 1] },
      { name: 'Sterope', ra: 56.4767, dec: 24.5544, color: [0.78, 0.86, 1] },
    ],
    facts: {
      type: tx('Açık yıldız kümesi'),
      stats: [
        [tx('Yıldız'), '~1.000'],
        [tx('Yaş'), tx('~100 milyon yıl')],
      ],
      text: tx('Çıplak gözle görülen en ünlü yıldız kümesi. Mavi, genç yıldızlar içinden geçtikleri toz bulutunu aydınlatıyor.') + ' ' + tx('Bulutun ince dokusu temsilîdir.'),
      didYouKnow: tx("Subaru otomobillerinin logosu Ülker'in altı yıldızıdır."),
    },
  },
  // ---- Famous stars (2026-11-25) ----------------------------------------------------------------
  {
    kind: 'system',
    id: 'vega',
    name: 'Vega (α Lyrae)',
    short: 'Vega',
    category: 'system',
    ra: 279.2347,
    dec: 38.7837,
    distPc: 7.68,
    framePc: 0.1 * AU,
    stars: [{ name: 'Vega', radiusSun: 2.36, tempK: 9600, massSun: 2.14, squash: 0.89, poleToSunDeg: 6 }],
    facts: {
      type: tx('Beyaz anakol yıldızı (A0 V)'),
      stats: [
        [tx('Parlaklık'), tx('40 Güneş')],
        [tx('Dönme'), tx('~16 saatte bir tur')],
        [tx('Yaş'), tx('~450 milyon yıl')],
      ],
      text: tx('Kuzey gökyüzünün en parlak yıldızlarından; parlaklık ölçeğinin sıfır noktası uzun süre ona göre tanımlandı. Çok hızlı döndüğü için ekvatoru basık, kutupları daha sıcak. Çevresinde toz diski var.'),
      didYouKnow: tx('Yaklaşık 12.000 yıl sonra Dünya ekseninin presesyonuyla Kutup Yıldızı olacak.'),
    },
  },
  {
    kind: 'system',
    id: 'polaris',
    name: tx('Kutup Yıldızı (Polaris, α UMi)'),
    short: tx('Kutup Yıldızı'),
    category: 'variable',
    ra: 37.9545,
    dec: 89.2641,
    distPc: 133,
    framePc: 45 * AU,
    stars: [
      { name: tx('Polaris Aa (sefeid süperdevi)'), radiusSun: 37.5, tempK: 6015, massSun: 5.4 },
      { name: 'Polaris Ab', radiusSun: 1.04, tempK: 6900, massSun: 1.26 },
    ],
    // Evans et al. 2008/2018; node and periastron epoch approximate.
    orbit: { aAu: 18.5, e: 0.608, iDeg: 128.3, OmegaDeg: 220, omegaDeg: 303, periodYears: 29.59, tP: 2005.5 },
    supergiant: true,
    facts: {
      type: tx('Sefeid süperdevi + eş (üçlü sistemin iç çifti)'),
      stats: [
        [tx('Zonklama'), tx('3,97 günde bir')],
        [tx('İç yörünge'), tx('29,6 yıl')],
        [tx('Kuzey kutbuna'), '~0,7°'],
      ],
      text: tx('Gök kuzey kutbuna en yakın parlak yıldız; yönümüzü bulmak için yüzyıllardır kullanılıyor. Kendisi de nabız gibi atan bir sefeid değişkeni; bu yıldızlar galaksilere uzaklık ölçmenin cetvelidir. Yörünge açıları yaklaşıktır.'),
      didYouKnow: tx('Üçüncü üye Polaris B, küçük bir teleskopla bile ayrı görülebilir.'),
    },
  },
  {
    kind: 'system',
    id: 'rigel',
    name: 'Rigel (β Orionis)',
    short: 'Rigel',
    category: 'giant',
    ra: 78.6345,
    dec: -8.2016,
    distPc: 264,
    framePc: 2 * AU,
    stars: [{ name: 'Rigel A', radiusSun: 78.9, tempK: 12_100, massSun: 21 }],
    supergiant: true,
    facts: {
      type: tx('Mavi-beyaz süperdev (B8 Ia)'),
      stats: [
        [tx('Parlaklık'), tx('~120.000 Güneş')],
        [tx('Yarıçap'), tx('79 Güneş')],
      ],
      text: tx("Avcı takımyıldızının mavi ayağı. Kütlesi Güneş'in yirmi katı; birkaç milyon yıl içinde süpernova olarak patlaması bekleniyor. Yüzeyinden güçlü bir yıldız rüzgârı esiyor."),
    },
  },
  {
    kind: 'system',
    id: 'antares',
    name: 'Antares (α Scorpii)',
    short: 'Antares',
    category: 'giant',
    ra: 247.3519,
    dec: -26.432,
    distPc: 170,
    framePc: 1300 * AU,
    stars: [
      { name: tx('Antares A (kırmızı süperdev)'), radiusSun: 680, tempK: 3660, massSun: 12 },
      { name: 'Antares B', radiusSun: 5.2, tempK: 18_500, massSun: 7.2 },
    ],
    // Wide pair: ~530 AU, period ~2.5 thousand years (orientation approximate).
    orbit: { aAu: 529, e: 0, iDeg: 90, OmegaDeg: 277, omegaDeg: 0, periodYears: 2562, tP: 1900 },
    supergiant: true,
    facts: {
      type: tx('Kırmızı süperdev + mavi eş'),
      stats: [
        [tx('Yarıçap'), tx('~680 Güneş')],
        [tx('Eş uzaklığı'), '~530 AU'],
      ],
      text: tx("Akrep'in kalbi. Güneş'in yerine konsa yüzeyi Mars'ın yörüngesinin ötesine taşardı. Sıcak, mavi eşi Antares B, süperdevden kopan gazı aydınlatıyor. Yörünge yönü yaklaşıktır."),
      didYouKnow: tx("Adı 'Mars'ın rakibi' demek; ikisi de gökyüzünde kırmızı görünür."),
    },
  },
  {
    kind: 'system',
    id: 'aldebaran',
    name: 'Aldebaran (α Tauri)',
    short: 'Aldebaran',
    category: 'giant',
    ra: 68.98,
    dec: 16.5093,
    distPc: 20,
    framePc: 1.1 * AU,
    stars: [{ name: 'Aldebaran', radiusSun: 45.1, tempK: 3910, massSun: 1.16 }],
    facts: {
      type: tx('Turuncu dev (K5 III)'),
      stats: [
        [tx('Yarıçap'), tx('45 Güneş')],
        [tx('Parlaklık'), tx('~440 Güneş')],
      ],
      text: tx("Boğa'nın gözü. Güneş'ten pek ağır değil ama çekirdeğindeki hidrojen bitmiş, dış katmanları şişmiş bir dev. Hyades kümesinin önünde görünür ama ona ait değildir: iki kat yakındır."),
      didYouKnow: tx("Pioneer 10 sondası yaklaşık iki milyon yıl sonra Aldebaran'ın yakınından geçecek."),
    },
  },
  {
    kind: 'system',
    id: 'arcturus',
    name: tx('Arktürüs (α Boötis)'),
    short: tx('Arktürüs'),
    category: 'giant',
    ra: 213.9153,
    dec: 19.1824,
    distPc: 11.26,
    framePc: 0.6 * AU,
    stars: [{ name: tx('Arktürüs'), radiusSun: 25.4, tempK: 4286, massSun: 1.08 }],
    facts: {
      type: tx('Turuncu dev (K1.5 III)'),
      stats: [
        [tx('Yarıçap'), tx('25 Güneş')],
        [tx('Yaş'), tx('~7 milyar yıl')],
      ],
      text: tx("Kuzey yarıkürenin en parlak yıldızı. Güneş benzeri bir yıldızın birkaç milyar yıl sonraki hâli: hidrojenini bitirip şişmiş. Galaksinin eski, kalın diskinden geçip giden bir 'akıntıya' ait."),
      didYouKnow: tx("1933 Chicago Fuarı'nın ışıkları, Arktürüs'ün ışığı bir teleskopla toplanıp yakılarak açıldı."),
    },
  },
  {
    kind: 'system',
    id: 'deneb',
    name: 'Deneb (α Cygni)',
    short: 'Deneb',
    category: 'giant',
    ra: 310.358,
    dec: 45.2803,
    distPc: 802,
    framePc: 4.5 * AU,
    stars: [{ name: 'Deneb', radiusSun: 203, tempK: 8525, massSun: 19 }],
    supergiant: true,
    facts: {
      type: tx('Beyaz süperdev (A2 Ia)'),
      stats: [
        [tx('Parlaklık'), tx('~200.000 Güneş')],
        [tx('Uzaklık'), tx('belirsiz (~2.600 ışık yılı)')],
      ],
      text: tx("Kuğu'nun kuyruğu ve Yaz Üçgeni'nin en uzak köşesi. Çıplak gözle görülen en ışıklı yıldızlardan; uzaklığı hâlâ tartışmalı, bu yüzden gerçek parlaklığı da."),
    },
  },
  {
    kind: 'system',
    id: 'barnard',
    name: tx('Barnard Yıldızı'),
    short: tx('Barnard Yıldızı'),
    category: 'system',
    ra: 269.452,
    dec: 4.6934,
    distPc: 1.83,
    framePc: 0.09 * AU,
    stars: [{ name: tx('Barnard Yıldızı'), radiusSun: 0.187, tempK: 3195, massSun: 0.162 }],
    // González Hernández et al. 2024 (b), Basant et al. 2025 (c, d, e); radii estimated from the masses.
    planets: [
      { name: 'd', aAu: 0.0188, periodDays: 2.34, radiusEarth: 0.6, massEarth: 0.26, measured: tx('En az kütle, ESPRESSO + MAROON-X dikine hız (2024–2025)'), color: [0.62, 0.48, 0.38] },
      { name: 'b', aAu: 0.0229, periodDays: 3.154, radiusEarth: 0.7, massEarth: 0.37, measured: tx('En az kütle, ESPRESSO + MAROON-X dikine hız (2024–2025)'), color: [0.66, 0.52, 0.42] },
      { name: 'c', aAu: 0.0274, periodDays: 4.124, radiusEarth: 0.75, massEarth: 0.34, measured: tx('En az kütle, ESPRESSO + MAROON-X dikine hız (2024–2025)'), color: [0.6, 0.5, 0.45] },
      { name: 'e', aAu: 0.0381, periodDays: 6.739, radiusEarth: 0.55, massEarth: 0.19, measured: tx('En az kütle, ESPRESSO + MAROON-X dikine hız (2024–2025)'), color: [0.55, 0.5, 0.48] },
    ],
    planetInclinationDeg: 60,
    facts: {
      type: tx('Kırmızı cüce + 4 küçük gezegen'),
      stats: [
        [tx('Uzaklık'), tx('6 ışık yılı (en yakın 2. sistem)')],
        [tx('Gezegen'), tx('4, Dünya kütlesinin 1/5–1/3’ü')],
      ],
      text: tx("Gökyüzünde en hızlı yer değiştiren yıldız: her yıl Ay'ın çapının yarısı kadar kayar. 2024–2025'te çevresinde dört küçük kayalık gezegen bulundu; hepsi yıldızına Merkür'den çok daha yakın ve sıcak. Gezegen yarıçapları kütlelerinden tahmindir."),
    },
  },
  {
    kind: 'system',
    id: '51peg',
    name: '51 Pegasi',
    short: '51 Pegasi',
    category: 'system',
    ra: 344.3666,
    dec: 20.7688,
    distPc: 15.47,
    framePc: 0.14 * AU,
    stars: [{ name: '51 Pegasi', radiusSun: 1.27, tempK: 5768, massSun: 1.11 }],
    planets: [{ name: 'b (Dimidium)', aAu: 0.0527, periodDays: 4.2308, radiusEarth: 13, massEarth: 146, measured: tx('En az kütle 0,46 Jüpiter (Mayor ve Queloz 1995)'), color: [0.78, 0.62, 0.45], note: tx('sıcak Jüpiter') }],
    planetInclinationDeg: 80,
    facts: {
      type: tx('Güneş benzeri yıldız + sıcak Jüpiter'),
      stats: [
        [tx('Keşif'), tx('1995, Mayor ve Queloz')],
        [tx('Yıl'), tx('4,2 gün')],
      ],
      text: tx("Güneş benzeri bir yıldızın çevresinde bulunan ilk gezegen. Jüpiter kadar büyük bir gazın yıldızına bu kadar yakın dönmesi beklenmiyordu; keşif, gezegen oluşumu kuramlarını değiştirdi. Gezegenin yarıçapı varsayımdır."),
      didYouKnow: tx('Keşfi 2019 Nobel Fizik Ödülü getirdi.'),
    },
  },
  {
    kind: 'system',
    id: 'kepler186',
    name: 'Kepler-186',
    short: 'Kepler-186',
    category: 'system',
    ra: 298.6534,
    dec: 43.9547,
    distPc: 177.6,
    framePc: 1 * AU,
    stars: [{ name: 'Kepler-186', radiusSun: 0.523, tempK: 3755, massSun: 0.544 }],
    planets: [
      { name: 'b', aAu: 0.0378, periodDays: 3.887, radiusEarth: 1.07, color: [0.62, 0.5, 0.4] },
      { name: 'c', aAu: 0.0574, periodDays: 7.267, radiusEarth: 1.25, color: [0.66, 0.56, 0.46] },
      { name: 'd', aAu: 0.0861, periodDays: 13.343, radiusEarth: 1.4, color: [0.6, 0.58, 0.55] },
      { name: 'e', aAu: 0.1216, periodDays: 22.408, radiusEarth: 1.27, color: [0.55, 0.6, 0.62] },
      { name: 'f', aAu: 0.432, periodDays: 129.944, radiusEarth: 1.17, color: [0.42, 0.58, 0.78], note: tx('yaşanabilir bölgede') },
    ],
    planetInclinationDeg: 89.9,
    facts: {
      type: tx('Kırmızı cüce + 5 gezegen'),
      stats: [
        ['Kepler-186f', tx('Dünya boyutunda, yaşanabilir bölgede')],
        [tx('Keşif'), tx('2014, Kepler uydusu')],
      ],
      text: tx("Kepler-186f, başka bir yıldızın yaşanabilir bölgesinde bulunan ilk Dünya boyutlu gezegen. Yıldızı Güneş'ten serin olduğu için öğle vakti orada gökyüzü, bizim gün batımımız kadar loş ve turuncu olurdu."),
    },
  },
  {
    kind: 'system',
    id: 'kepler452',
    name: 'Kepler-452',
    short: 'Kepler-452',
    category: 'system',
    ra: 296.0037,
    dec: 44.2775,
    distPc: 552,
    framePc: 2.4 * AU,
    stars: [{ name: 'Kepler-452', radiusSun: 1.11, tempK: 5757, massSun: 1.04 }],
    planets: [{ name: 'b', aAu: 1.046, periodDays: 384.84, radiusEarth: 1.63, color: [0.45, 0.6, 0.75], note: tx('yaşanabilir bölgede') }],
    planetInclinationDeg: 89.8,
    facts: {
      type: tx('Güneş benzeri yıldız + "Dünya’nın kuzeni"'),
      stats: [
        [tx('Yıl'), tx('385 gün')],
        [tx('Yıldızın yaşı'), tx('~6 milyar yıl')],
      ],
      text: tx("Güneş'e çok benzeyen bir yıldızın yaşanabilir bölgesinde, yılı bizimkinden yalnızca 20 gün uzun bir gezegen. Dünya'dan %60 büyük; kayalık mı yoksa kalın atmosferli mi olduğu bilinmiyor."),
    },
  },
  {
    kind: 'system',
    id: 'toi700',
    name: 'TOI-700',
    short: 'TOI-700',
    category: 'system',
    ra: 97.0968,
    dec: -65.5786,
    distPc: 31.1,
    framePc: 0.4 * AU,
    stars: [{ name: 'TOI-700', radiusSun: 0.42, tempK: 3480, massSun: 0.415 }],
    // Gilbert et al. 2023.
    planets: [
      { name: 'b', aAu: 0.0637, periodDays: 9.977, radiusEarth: 1.04, color: [0.62, 0.52, 0.42] },
      { name: 'c', aAu: 0.0925, periodDays: 16.051, radiusEarth: 2.65, color: [0.6, 0.66, 0.72] },
      { name: 'e', aAu: 0.134, periodDays: 27.81, radiusEarth: 0.95, color: [0.45, 0.6, 0.74], note: tx('yaşanabilir bölgenin iç kenarı') },
      { name: 'd', aAu: 0.163, periodDays: 37.426, radiusEarth: 1.07, color: [0.4, 0.58, 0.78], note: tx('yaşanabilir bölgede') },
    ],
    planetInclinationDeg: 89.7,
    facts: {
      type: tx('Kırmızı cüce + 4 gezegen'),
      stats: [
        [tx('Yaşanabilir bölge'), tx('2 Dünya boyutlu gezegen')],
        [tx('Keşif'), tx('2020–2023, TESS uydusu')],
      ],
      text: tx('TESS uydusunun bulduğu ilk Dünya boyutlu, yaşanabilir bölgedeki gezegen TOI-700 d. Yıldızı sakin bir kırmızı cüce; bu tür yıldızların çoğu atmosferleri soyacak kadar sık patlama yapar, TOI-700 bu açıdan umut verici.'),
    },
  },
  // ---- Nebulae from ESA/Hubble (2026-12-03, CC BY 4.0). Picture widths are approximate. -----------
  {
    kind: 'nebula',
    id: 'boomerang',
    name: tx('Bumerang Bulutsusu'),
    short: tx('Bumerang Bulutsusu'),
    category: 'nebula',
    ra: 191.19,
    dec: -54.5203,
    distPc: 1500,
    framePc: 1.4,
    image: 'boomerang',
    aspect: 1,
    onSky: [-59.5, 0.65, -0.029, -0.003],
    widthPc: 0.9,
    depth: { model: 'bipolar', axisDeg: 140, waist: 0.04, flare: 0.4 },
    brightness: 1,
    facts: {
      type: tx('Gezegenimsi bulutsu öncesi evre'),
      stats: [
        [tx('Sıcaklık'), tx('~1 K (−272 °C)')],
        [tx('Gaz çıkış hızı'), tx('~164 km/s')],
      ],
      text: tx('Evrende bilinen en soğuk doğal yer: gazı, Büyük Patlama’dan kalan arka plan ışınımından (2,7 K) bile soğuk. Ölmekte olan yıldızdan çok hızlı fışkıran gaz genişledikçe soğuyor; tıpkı açılan bir sprey kutusunun soğuması gibi.'),
      didYouKnow: tx('Mutlak sıfırın yalnızca bir derece üzerinde.'),
    },
  },
  {
    kind: 'nebula',
    id: 'redrectangle',
    name: tx('Kırmızı Dikdörtgen (HD 44179)'),
    short: tx('Kırmızı Dikdörtgen'),
    category: 'nebula',
    ra: 94.9925,
    dec: -10.6375,
    distPc: 710,
    framePc: 0.4,
    image: 'redrectangle',
    aspect: 1154 / 817,
    widthPc: 0.25,
    depth: { model: 'bipolar', axisDeg: 90, waist: 0.03, flare: 0.5 },
    brightness: 1.1,
    facts: {
      type: tx('Gezegenimsi bulutsu öncesi evre'),
      stats: [
        [tx('Merkez'), tx('Çift yıldız')],
        [tx('Biçim'), tx('X şeklinde, basamaklı')],
      ],
      text: tx('Merkezdeki çift yıldız, çevresindeki kalın toz halkası yüzünden gazını iki koni hâlinde yukarı ve aşağı püskürtüyor; bu yüzden X biçiminde görünüyor. Koniler boyunca uzanan basamaklar, yüzlerce yılda bir tekrarlanan madde atımlarının izleri.'),
      didYouKnow: tx('Uzayda bulunan karmaşık karbon moleküllerinin (PAH) en güçlü ışımalarından birini yayar.'),
    },
  },
  {
    kind: 'nebula',
    id: 'egg',
    name: tx('Yumurta Bulutsusu (CRL 2688)'),
    short: tx('Yumurta Bulutsusu'),
    category: 'nebula',
    ra: 315.578,
    dec: 36.694,
    distPc: 920,
    framePc: 0.55,
    image: 'egg',
    aspect: 1668 / 1552,
    onSky: [-45.5, 0.84, 0.017, -0.022],
    widthPc: 0.35,
    depth: { model: 'bipolar', axisDeg: 150, waist: 0.04, flare: 0.35 },
    brightness: 1,
    facts: {
      type: tx('Gezegenimsi bulutsu öncesi evre'),
      stats: [
        [tx('Merkez'), tx('tozla gizlenmiş yaşlı bir yıldız')],
        [tx('Görüntü'), tx('Hubble, 2026')],
      ],
      text: tx('Yıldızı kalın bir toz kozasının içinde saklı; ışığı yalnızca kutuplardaki boşluklardan kaçarak iki parlak huzme oluşturuyor. Çevresindeki iç içe halkalar, yıldızın her birkaç yüz yılda bir dış katmanlarını atmasından kalmış.'),
      didYouKnow: tx('Bir yıldızın gezegenimsi bulutsuya dönüşmesinin bu kısa evresi ancak birkaç bin yıl sürer.'),
    },
  },
  {
    kind: 'nebula',
    id: 'sn1987a',
    name: 'SN 1987A',
    short: 'SN 1987A',
    category: 'nebula',
    ra: 83.8667,
    dec: -69.2697,
    distPc: 51_400,
    framePc: 30,
    image: 'sn1987a',
    aspect: 3667 / 4024,
    onSky: [-10.5, 1.45, 0.004, -0.015],
    widthPc: 25,
    depth: { model: 'sheet' },
    starField: true,
    brightness: 1,
    facts: {
      type: tx('Süpernova kalıntısı (Büyük Macellan Bulutu)'),
      stats: [
        [tx('Patlama'), tx('23 Şubat 1987')],
        [tx('Halka çapı'), tx('~1,3 ışık yılı')],
      ],
      text: tx('Kepler’in 1604’te gözlediğinden bu yana çıplak gözle görülen en yakın süpernova. Ortadaki küçük parlak halka, yıldızın ölmeden önce attığı gaza patlamanın çarpmasıyla parlıyor.'),
      didYouKnow: tx('Işıktan birkaç saat önce Dünya’ya ulaşan yaklaşık 25 nötrino yakalandı: bir süpernovadan gelen ilk nötrinolar. JWST 2024’te merkezde bir nötron yıldızının izlerini buldu.'),
    },
  },
  // ---- Extreme worlds (2026-12-03) ---------------------------------------------------------------
  {
    kind: 'system',
    id: '55cnc',
    name: '55 Cancri',
    short: '55 Cancri',
    category: 'system',
    ra: 133.1492,
    dec: 28.3308,
    distPc: 12.59,
    framePc: 1.6 * AU,
    // Star and inner planets: Bourrier et al. 2018 (A&A 619, A1); outer: Nelson et al. 2014.
    stars: [{ name: '55 Cancri A', radiusSun: 0.943, tempK: 5172, massSun: 0.905 }],
    planets: [
      { name: 'e', aAu: 0.01544, periodDays: 0.7365, radiusEarth: 1.875, massEarth: 7.99, atmosphere: 'thick', measured: tx('Yarıçap ve kütle ölçülü; JWST kalın bir atmosfer izi buldu (Hu ve ark. 2024)'), color: [0.95, 0.45, 0.22], note: tx('lav dünyası') },
      { name: 'b', aAu: 0.1134, periodDays: 14.6516, radiusEarth: 11, massEarth: 264, measured: tx('En az kütle 0,83 Jüpiter (radyal hız); boyutu ölçülmedi'), color: [0.78, 0.66, 0.5] },
      { name: 'c', aAu: 0.2373, periodDays: 44.4, radiusEarth: 7, massEarth: 54, measured: tx('En az kütle 54 M⊕ (radyal hız); boyutu ölçülmedi'), color: [0.72, 0.68, 0.6] },
      { name: 'f', aAu: 0.7708, periodDays: 259.88, radiusEarth: 6.5, massEarth: 47, measured: tx('En az kütle 47 M⊕ (radyal hız); boyutu ölçülmedi'), color: [0.62, 0.66, 0.7], note: tx('yaşanabilir bölgede') },
      { name: 'd', aAu: 5.957, periodDays: 4825, radiusEarth: 11, massEarth: 1233, measured: tx('En az kütle 3,9 Jüpiter (radyal hız); boyutu ölçülmedi'), color: [0.74, 0.7, 0.62] },
    ],
    planetInclinationDeg: 83.6,
    facts: {
      type: tx('Turuncu cüce + 5 gezegen'),
      stats: [
        ['55 Cancri e', tx('Yılı 18 saat')],
        [tx('Gündüz yüzü'), tx('~2.000 °C')],
      ],
      text: tx('Yıldızına o kadar yakın dolanan bir süper-Dünya ki bir yılı 18 saat sürer ve gündüz yüzü erimiş kaya, yani lav okyanusudur. JWST, çevresinde kayadan kaynayan gazlarla beslenen kalın bir atmosfer olduğunu gösteren ilk işaretleri buldu.'),
      didYouKnow: tx('Sistemde beş gezegen var; en dıştaki d, Jüpiter benzeri bir dev ve yıldızına bizim Jüpiter kadar uzak.'),
    },
  },
  {
    kind: 'system',
    id: 'kelt9',
    name: 'KELT-9',
    short: 'KELT-9',
    category: 'system',
    ra: 307.8596,
    dec: 39.9389,
    distPc: 206.7,
    framePc: 0.12 * AU,
    // Gaudi et al. 2017 (Nature 546, 514).
    stars: [{ name: 'KELT-9', radiusSun: 2.36, tempK: 10170, massSun: 2.52 }],
    planets: [
      { name: 'b', aAu: 0.03462, periodDays: 1.4811, radiusEarth: 21.2, massEarth: 915, atmosphere: 'thick', measured: tx('Yarıçap ve kütle ölçülü; gündüz yüzü ~4.600 K (Gaudi ve ark. 2017); atmosferinde demir ve titanyum buharı (Hoeijmakers ve ark. 2018)'), color: [1, 0.7, 0.45] },
    ],
    planetInclinationDeg: 86.8,
    facts: {
      type: tx('Sıcak A yıldızı + en sıcak gezegen'),
      stats: [
        [tx('Gündüz yüzü'), tx('~4.300 °C')],
        [tx('Yıl'), tx('1,5 gün')],
      ],
      text: tx('Bilinen en sıcak gezegen: gündüz yüzü birçok yıldızın yüzeyinden sıcak. Bu sıcaklıkta moleküller parçalanır; atmosferinde buharlaşmış demir ve titanyum bulundu. Yıldızının mor ötesi ışığı atmosferini uzaya üfleyip duruyor.'),
      didYouKnow: tx('Yörüngesi yıldızın dönme eksenine neredeyse dik: kutuptan kutba dolanıyor.'),
    },
  },
  {
    kind: 'system',
    id: 'wasp12',
    name: 'WASP-12',
    short: 'WASP-12',
    category: 'system',
    ra: 97.6366,
    dec: 29.6722,
    distPc: 427,
    framePc: 0.08 * AU,
    // Collins et al. 2017 (AJ 153, 78); orbital decay: Yee et al. 2020 (ApJL 888, L5).
    stars: [{ name: 'WASP-12', radiusSun: 1.657, tempK: 6360, massSun: 1.434 }],
    planets: [
      { name: 'b', aAu: 0.0234, periodDays: 1.0914, radiusEarth: 21.7, massEarth: 467, atmosphere: 'thick', measured: tx('Yarıçap ve kütle ölçülü; yörünge dönemi yılda 29 ms kısalıyor (Yee ve ark. 2020)'), color: [0.3, 0.26, 0.24] },
    ],
    planetInclinationDeg: 83.4,
    facts: {
      type: tx('Yıldızına yutulan gezegen'),
      stats: [
        [tx('Yıl'), tx('26 saat')],
        [tx('Kalan ömrü'), tx('~3 milyon yıl')],
      ],
      text: tx('Yıldızına o kadar yakın ki gelgit kuvveti onu yumurta biçimine sokuyor ve yörüngesi her yıl biraz daralıyor. Bu daralma ölçülen ilk gezegen: yaklaşık 3 milyon yıl içinde yıldızına düşecek.'),
      didYouKnow: tx('Bilinen en karanlık gezegenlerden biri: üzerine düşen ışığın yüzde 94’ünden fazlasını yutar.'),
    },
  },
  {
    kind: 'system',
    id: 'kepler16',
    name: 'Kepler-16',
    short: 'Kepler-16',
    category: 'system',
    ra: 289.0757,
    dec: 51.7574,
    distPc: 75.2,
    framePc: 1.6 * AU,
    // Doyle et al. 2011 (Science 333, 1602); the node on the sky is not measured (0 here).
    stars: [
      { name: 'Kepler-16 A', radiusSun: 0.6489, tempK: 4450, massSun: 0.6897 },
      { name: 'Kepler-16 B', radiusSun: 0.2262, tempK: 3311, massSun: 0.2026 },
    ],
    orbit: { aAu: 0.2243, e: 0.1594, iDeg: 90.34, OmegaDeg: 0, omegaDeg: 263.46, periodYears: 0.11247, tP: 2010.04 },
    planets: [
      { name: 'b', aAu: 0.7048, periodDays: 228.78, radiusEarth: 8.45, massEarth: 105.8, measured: tx('Yarıçap ve kütle geçişlerden ölçülü (Doyle ve ark. 2011)'), color: [0.72, 0.66, 0.58] },
    ],
    planetInclinationDeg: 90.03,
    facts: {
      type: tx('Çift yıldız + iki güneşli gezegen'),
      stats: [
        [tx('Çiftin yörüngesi'), tx('41 gün')],
        [tx('Gezegenin yılı'), tx('229 gün')],
      ],
      text: tx('Bir turuncu ve bir kırmızı cüce birbirinin etrafında dönüyor; Satürn boyutundaki gezegen ikisinin birden çevresinde dolanıyor. Gezegenden bakan biri her gün iki güneşin doğup battığını görürdü.'),
      didYouKnow: tx('İki yıldızın çevresinde dolandığı doğrudan gösterilen ilk gezegen; Yıldız Savaşları’ndaki Tatooine’e benzetildi.'),
    },
  },
  {
    kind: 'system',
    id: 'betapic',
    name: 'Beta Pictoris',
    short: 'Beta Pictoris',
    category: 'system',
    ra: 86.8212,
    dec: -51.0665,
    distPc: 19.44,
    framePc: 22 * AU,
    // Star: Wang et al. 2016; planets: Lagrange et al. 2020, GRAVITY 2020 (A&A 642, L2).
    stars: [{ name: 'Beta Pictoris', radiusSun: 1.53, tempK: 8052, massSun: 1.75 }],
    planets: [
      { name: 'c', aAu: 2.68, periodDays: 1221, radiusEarth: 13, massEarth: 2600, measured: tx('Kütle 8,2 Jüpiter; doğrudan görüntülendi (GRAVITY 2020)'), color: [0.85, 0.55, 0.4] },
      { name: 'b', aAu: 10.26, periodDays: 8610, radiusEarth: 16, massEarth: 3720, measured: tx('Kütle ~11,7 Jüpiter; doğrudan görüntülendi (Lagrange ve ark. 2009, 2020)'), color: [0.9, 0.5, 0.35] },
    ],
    planetInclinationDeg: 89,
    facts: {
      type: tx('Genç yıldız + toz diski + 2 dev gezegen'),
      stats: [
        [tx('Yaş'), tx('~20 milyon yıl')],
        [tx('Toz diski'), tx('~1.000 AU')],
      ],
      text: tx('Yalnızca 20 milyon yaşında, çevresindeki toz ve buz diskini neredeyse kenardan gördüğümüz bir yıldız. İki dev gezegeni doğrudan fotoğraflandı; diskteki çarpışmalar ve yıldıza dalan kuyruklu yıldızlar, gezegen oluşumunun sürdüğünü gösteriyor.'),
      didYouKnow: tx('Toz diskiyle 1984’te fotoğraflanan ilk gezegen öncesi disk oldu. Disk burada çizilmez, yalnız gezegenler gösterilir.'),
    },
  },
  {
    kind: 'system',
    id: 'tabby',
    name: tx('Tabby’nin yıldızı (KIC 8462852)'),
    short: tx('Tabby’nin yıldızı'),
    category: 'variable',
    ra: 301.5644,
    dec: 44.4569,
    distPc: 450,
    framePc: 0.1 * AU,
    // Boyajian et al. 2016 (MNRAS 457, 3988).
    stars: [{ name: 'KIC 8462852', radiusSun: 1.58, tempK: 6750, massSun: 1.43 }],
    facts: {
      type: tx('Gizemli biçimde kararan yıldız'),
      stats: [
        [tx('En derin kararma'), tx('%22')],
        [tx('Keşif'), tx('2015, gönüllü "Planet Hunters" ekibi')],
      ],
      text: tx('Kepler uydusunun verisinde, ışığı düzensiz aralıklarla yüzde 22’ye varan oranda düşen bir yıldız bulundu. Hiçbir gezegen bu kadar ışık kesemez. Sonraki gözlemler, kararmanın renge göre değiştiğini, yani büyük olasılıkla ince toz bulutlarından kaynaklandığını gösterdi.'),
      didYouKnow: tx('Bir dönem bunun yıldızın çevresine kurulmuş dev bir yapı olabileceği bile tartışıldı; toz açıklaması bu fikri büyük ölçüde geride bıraktı.'),
    },
  },
  // ---- Compact and exotic -----------------------------------------------------------------------
  {
    kind: 'system',
    id: 'gaiabh1',
    name: 'Gaia BH1',
    short: 'Gaia BH1',
    category: 'blackhole',
    ra: 262.1711,
    dec: -0.5809,
    distPc: 480,
    framePc: 4 * AU,
    stars: [
      { name: tx('Kara delik'), radiusSun: 0, tempK: 0, massSun: 9.62, blackHole: true },
      { name: tx('Güneş benzeri eş'), radiusSun: 0.99, tempK: 5850, massSun: 0.93 },
    ],
    // El-Badry et al. 2023; node and periastron epoch approximate.
    orbit: { aAu: 1.4, e: 0.451, iDeg: 126.6, OmegaDeg: 97.8, omegaDeg: 12.8, periodYears: 185.59 / 365.25, tP: 2022.0 },
    facts: {
      type: tx('Uyuyan kara delik'),
      stats: [
        [tx('Kütle'), tx('9,6 Güneş kütlesi')],
        [tx('Uzaklık'), tx('1.560 ışık yılı (bilinen en yakın)')],
        [tx('Yörünge'), tx('186 gün')],
      ],
      text: tx("Bilinen en yakın kara delik. Güneş benzeri eşi, Dünya'nın Güneş'e uzaklığı kadar bir yörüngede dönüyor ama gaz çalınmıyor; kara delik tamamen karanlık. Gaia'nın yıldızın gökteki salınımını ölçmesiyle bulundu. Yörünge açıları yaklaşıktır."),
    },
  },
  {
    kind: 'system',
    id: 'gaiabh2',
    name: 'Gaia BH2',
    short: 'Gaia BH2',
    category: 'blackhole',
    ra: 207.5694,
    dec: -59.2392,
    distPc: 1160,
    framePc: 14 * AU,
    stars: [
      { name: tx('Kara delik'), radiusSun: 0, tempK: 0, massSun: 8.94, blackHole: true },
      { name: tx('Kırmızı dev eş'), radiusSun: 7.77, tempK: 4600, massSun: 1.07 },
    ],
    // El-Badry et al. 2023b; node and periastron epoch approximate.
    orbit: { aAu: 4.96, e: 0.518, iDeg: 34.9, OmegaDeg: 266, omegaDeg: 130, periodYears: 1276.7 / 365.25, tP: 2021.0 },
    facts: {
      type: tx('Uyuyan kara delik'),
      stats: [
        [tx('Kütle'), tx('8,9 Güneş kütlesi')],
        [tx('Yörünge'), tx('3,5 yıl')],
      ],
      text: tx('Gaia verisinde bulunan ikinci sessiz kara delik. Eşi şişmiş bir kırmızı dev; geniş yörüngesi yüzünden ona hiç gaz kaptırmıyor. Bu tür ikililerin nasıl oluştuğu hâlâ bir bilmece. Yörünge açıları yaklaşıktır.'),
    },
  },
  {
    kind: 'system',
    id: 'v404cyg',
    name: 'V404 Cygni',
    short: 'V404 Cygni',
    category: 'blackhole',
    ra: 306.0159,
    dec: 33.8672,
    distPc: 2390,
    framePc: 0.6 * AU,
    stars: [
      { name: tx('Kara delik'), radiusSun: 0, tempK: 0, massSun: 9, blackHole: true },
      { name: tx('Turuncu altdev'), radiusSun: 6, tempK: 4300, massSun: 0.75 },
    ],
    orbit: { aAu: 0.145, e: 0, iDeg: 67, OmegaDeg: 0, omegaDeg: 0, periodYears: 6.473 / 365.25, tP: 2015.47 },
    accretion: { outerAu: 0.06 },
    facts: {
      type: tx('X-ışını ikilisi (patlamalı)'),
      stats: [
        [tx('Kütle'), tx('~9 Güneş kütlesi')],
        [tx('Son patlama'), tx('Haziran 2015')],
        [tx('Yörünge'), tx('6,5 gün')],
      ],
      text: tx("Kara delik, eşinden çaldığı gazı bir diskte biriktiriyor; disk ara sıra kararsızlaşıp düşüyor ve sistem birkaç gün boyunca gökyüzünün en parlak X-ışını kaynağı oluyor. 2015 patlamasında jetlerinin dakikalar içinde yön değiştirdiği görüldü."),
    },
  },
  {
    kind: 'system',
    id: 'ss433',
    name: 'SS 433',
    short: 'SS 433',
    category: 'blackhole',
    ra: 287.9565,
    dec: 4.9827,
    distPc: 5500,
    framePc: 4 * AU,
    stars: [
      { name: tx('Kompakt cisim (kara delik?)'), radiusSun: 0, tempK: 0, massSun: 4.2, blackHole: true },
      { name: tx('A tipi süperdev eş'), radiusSun: 22, tempK: 8500, massSun: 11 },
    ],
    orbit: { aAu: 0.269, e: 0, iDeg: 78, OmegaDeg: 0, omegaDeg: 0, periodYears: 13.08 / 365.25, tP: 2026 },
    accretion: { outerAu: 0.1 },
    // Margon 1984; jets at 0.26 c precess with 162 days in a 21° cone (shown sped up, length not to scale).
    jets: { positionAngleDeg: 100, inclinationDeg: 78, coneDeg: 21, precessionDays: 162.4, lengthAu: 1.6, speedC: 0.26 },
    facts: {
      type: tx('Jetli X-ışını ikilisi (mikrokuasar)'),
      stats: [
        [tx('Jet hızı'), tx('ışık hızının %26’sı')],
        [tx('Jet presesyonu'), tx('162 gün, 21° koni')],
        [tx('Yörünge'), tx('13,1 gün')],
      ],
      text: tx('Eşinden aşırı hızla gaz çalan bir kompakt cisim, fazlasını iki dar jetle uzaya fırlatıyor. Jetler bir topaç gibi 162 günde bir koni çiziyor; çevresindeki W50 bulutsusunu bu jetler şekillendirdi. Burada presesyon hızlandırılmış, jet boyu ölçeksizdir.'),
      didYouKnow: tx('Jetlerdeki hidrojen çizgileri, ışık hızının dörtte biriyle bize yaklaşıp uzaklaştıkları için periyodik olarak kayar: ilk kez bir jetin hızı böyle ölçüldü.'),
    },
  },
  {
    kind: 'pulsar',
    id: 'psrj0437',
    name: 'PSR J0437−4715',
    short: 'PSR J0437−4715',
    category: 'pulsar',
    ra: 69.3158,
    dec: -47.2525,
    distPc: 156.3,
    framePc: 0.05,
    spin: { positionAngleDeg: 135, inclinationDeg: 42, magneticDeg: 40, periodS: 0.005757, shownPeriodS: 0.005757, beamLengthPc: 0.03 },
    facts: {
      type: tx('Milisaniye pulsarı (beyaz cüce eşli)'),
      stats: [
        [tx('Dönüş'), 'saniyede 174 tur'],
        [tx('Uzaklık'), tx('510 ışık yılı (en yakın milisaniye pulsarı)')],
        [tx('Kütle'), tx('1,42 Güneş kütlesi')],
      ],
      text: tx("Eşinden gaz alarak saniyede 174 tura kadar hızlanmış ('geri dönüştürülmüş') bir nötron yıldızı. Atom saatleriyle yarışan kararlılığı sayesinde kütleçekim dalgası avında kullanılıyor; NICER ile yarıçapı 11,4 km ölçüldü."),
    },
  },
  {
    kind: 'pulsar',
    id: 'swiftj1818',
    name: 'Swift J1818.0−1607 (magnetar)',
    short: 'Swift J1818.0−1607',
    category: 'pulsar',
    ra: 274.5208,
    dec: -16.13,
    distPc: 4800,
    framePc: 0.05,
    magnetar: true,
    spin: { positionAngleDeg: 60, inclinationDeg: 55, magneticDeg: 35, periodS: 1.36, shownPeriodS: 1.36, beamLengthPc: 0.02 },
    facts: {
      type: tx('Magnetar (radyo pulsarı gibi de atan)'),
      stats: [
        [tx('Yaş'), tx('~500 yıl (bilinen en genç)')],
        [tx('Dönüş'), tx('1,36 saniyede bir')],
        [tx('Keşif'), tx('2020, Swift uydusu')],
      ],
      text: tx("Manyetik alanı Dünya'nınkinin katrilyonlarca katı olan bir nötron yıldızı. Bir X-ışını patlamasıyla keşfedildi ve radyo pulsarı gibi de sinyal veriyor: magnetarlarla sıradan pulsarlar arasındaki köprü olabilir."),
    },
  },
  // ---- Nebulae and supernova remnants (2026-11-25) ----------------------------------------------
  {
    kind: 'nebula',
    id: 'rosette',
    name: tx('Rozet Bulutsusu (NGC 2237)'),
    short: tx('Rozet Bulutsusu'),
    category: 'birth',
    ra: 97.98,
    dec: 4.95,
    distPc: 1600,
    framePc: 70,
    image: 'rosette',
    aspect: 3840 / 3267,
    onSky: [0, 1.02, -0.044, -0.02],
    widthPc: 43,
    depth: { model: 'shell', a: 0.33, b: 0.34, angleDeg: 0, depth: 0.32 },
    brightness: 1,
    facts: {
      type: tx('Yıldız doğum bölgesi (H II)'),
      stats: [
        [tx('Çap'), tx('~130 ışık yılı')],
        [tx('Merkez kümesi'), 'NGC 2244'],
      ],
      text: tx('Ortasındaki genç, sıcak NGC 2244 kümesinin rüzgârları ve ışınımı bulutun içini oyarak bir boşluk açtı; gül yaprakları bu boşluğun parlayan duvarları. Kenarlardaki koyu toz damarlarında yeni yıldızlar doğuyor.'),
      didYouKnow: tx("Bulutun kütlesi Güneş'in yaklaşık 10.000 katı."),
    },
  },
  {
    kind: 'nebula',
    id: 'crescent',
    name: tx('Hilal Bulutsusu (NGC 6888)'),
    short: tx('Hilal Bulutsusu'),
    category: 'nebula',
    ra: 303.03,
    dec: 38.355,
    distPc: 1650,
    framePc: 22,
    image: 'crescent',
    anchor: [0.42, 0.56],
    aspect: 3840 / 3673,
    onSky: [90, 0.91, -0.017, -0.018],
    widthPc: 32,
    depth: { model: 'shell', a: 0.14, b: 0.1, angleDeg: -25, depth: 0.12 },
    brightness: 1,
    core: { at: [0.42, 0.56], color: [0.8, 0.88, 1], label: 'WR 136' },
    facts: {
      type: tx('Wolf–Rayet rüzgâr kabarcığı'),
      stats: [
        [tx('Boyut'), tx('~25 × 18 ışık yılı')],
        [tx('Merkez yıldızı'), 'WR 136'],
      ],
      text: tx('Ölümüne birkaç yüz bin yıl kalmış dev bir yıldız (WR 136), saniyede 1.700 km hızla esen rüzgârıyla daha önce saçtığı gazı süpürüp parlayan bir kabuğa sıkıştırdı. Yıldız bir gün süpernova olarak bu kabuğu da parçalayacak.'),
    },
  },
  {
    kind: 'nebula',
    id: 'bubble',
    name: tx('Kabarcık Bulutsusu (NGC 7635)'),
    short: tx('Kabarcık Bulutsusu'),
    category: 'birth',
    ra: 350.2,
    dec: 61.2,
    distPc: 2400,
    framePc: 6,
    image: 'bubble',
    anchor: [0.6, 0.6],
    aspect: 3840 / 3647,
    onSky: [-33.5, 1.07, 0.177, -0.253],
    widthPc: 3.4,
    depth: { model: 'shell', a: 0.3, b: 0.3, angleDeg: 0, depth: 0.3 },
    brightness: 1,
    core: { at: [0.56, 0.5], color: [0.82, 0.88, 1], label: 'BD+60°2522' },
    facts: {
      type: tx('Yıldız rüzgârı kabarcığı'),
      stats: [
        [tx('Çap'), tx('~7 ışık yılı')],
        [tx('Yıldız kütlesi'), tx('~45 Güneş')],
      ],
      text: tx('Tek bir sıcak, dev yıldızın rüzgârının çevresindeki gazı şişirdiği neredeyse kusursuz bir küre. Yıldız kabarcığın tam ortasında değil: bir yanında gaz daha yoğun olduğu için kabarcık o yöne daha yavaş büyüdü.'),
    },
  },
  {
    kind: 'nebula',
    id: 'dumbbell',
    name: tx('Halter Bulutsusu (M27)'),
    short: tx('Halter Bulutsusu'),
    category: 'nebula',
    ra: 299.9016,
    dec: 22.7211,
    distPc: 390,
    framePc: 2.8,
    image: 'dumbbell',
    anchor: [0.5, 0.55],
    aspect: 2995 / 2400,
    onSky: [0, 0.85, 0, -0.03],
    widthPc: 1.65,
    depth: { model: 'bipolar', axisDeg: 130, waist: 0.18, flare: 0.4 },
    brightness: 1,
    core: { at: [0.5, 0.55], color: [0.85, 0.9, 1] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Boyut'), tx('~5 ışık yılı')],
        [tx('Yaş'), tx('~10.000 yıl')],
      ],
      text: tx("1764'te Messier'in bulduğu ilk gezegenimsi bulutsu. Ölmekte olan Güneş benzeri bir yıldızın attığı dış katmanlar iki lob hâlinde genişliyor; merkezdeki sıcak beyaz cüce onları parlatıyor."),
    },
  },
  {
    kind: 'nebula',
    id: 'eskimo',
    name: tx('Eskimo Bulutsusu (NGC 2392)'),
    short: tx('Eskimo Bulutsusu'),
    category: 'nebula',
    ra: 112.2946,
    dec: 20.9117,
    distPc: 1300,
    framePc: 0.8,
    image: 'eskimo',
    aspect: 1,
    widthPc: 0.47,
    depth: { model: 'barrel', a: 0.3, b: 0.3, angleDeg: 0, lobe: 0.35 },
    brightness: 1,
    core: { at: [0.5, 0.5], color: [0.88, 0.92, 1] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Boyut'), tx('~0,7 ışık yılı')],
        [tx('Kenar hızı'), '~115 km/s'],
      ],
      text: tx('Kürk kapüşonlu bir yüze benzediği için bu adı aldı. Aslında bize bir ucundan bakılan iki loblu bir yapı: iç halka loblardan biri, dıştaki turuncu "kürk" ise yıldızın daha önce attığı gazın kuyruklu yıldız benzeri parçaları.'),
    },
  },
  {
    kind: 'nebula',
    id: 'hourglass',
    name: tx('Kum Saati Bulutsusu (MyCn 18)'),
    short: tx('Kum Saati'),
    category: 'nebula',
    ra: 204.896,
    dec: -67.3797,
    distPc: 2500,
    framePc: 0.75,
    image: 'hourglass',
    aspect: 1993 / 2012,
    widthPc: 0.44,
    depth: { model: 'bipolar', axisDeg: 90, waist: 0.1, flare: 0.35 },
    brightness: 1,
    core: { at: [0.5, 0.52], color: [0.7, 0.95, 1] },
    facts: {
      type: tx('Gezegenimsi bulutsu'),
      stats: [
        [tx('Boyut'), tx('~1 ışık yılı')],
        [tx('Görüntü'), 'Hubble, 1996'],
      ],
      text: tx('Ölen yıldızın attığı gaz, ekvatorunda yoğun bir halka bulunduğu için yalnızca kutuplara doğru genişleyebildi: iki halkalı bir kum saati. Ortadaki "göz" de tam merkezde değil; bu, yıldızın görünmeyen bir eşi olabileceğini düşündürüyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'heart',
    name: tx('Kalp Bulutsusu (IC 1805)'),
    short: tx('Kalp Bulutsusu'),
    category: 'birth',
    ra: 38.2,
    dec: 61.45,
    distPc: 2000,
    framePc: 150,
    image: 'heart',
    aspect: 3840 / 2591,
    onSky: [90, 0.99, 0.004, -0.006],
    widthPc: 96,
    depth: { model: 'bowl', cx: 0, cy: 0, deep: 0.22, curvature: 0.8 },
    brightness: 1.15,
    facts: {
      type: tx('Yıldız doğum bölgesi (H II)'),
      stats: [
        [tx('Boyut'), tx('~200 ışık yılı')],
        [tx('Merkez kümesi'), 'Melotte 15'],
      ],
      text: tx("Kraliçe (Kassiopeia) takımyıldızında, yanındaki Ruh Bulutsusu'yla birlikte bir çift oluşturur. Ortadaki Melotte 15 kümesinin Güneş'ten 50 kat ağır yıldızları gazı hem aydınlatıyor hem de dışarı itiyor."),
    },
  },
  {
    kind: 'nebula',
    id: 'northamerica',
    name: tx('Kuzey Amerika ve Pelikan Bulutsuları (NGC 7000, IC 5070)'),
    short: tx('Kuzey Amerika Bulutsusu'),
    category: 'birth',
    ra: 314.75,
    dec: 44.33,
    distPc: 795,
    framePc: 70,
    image: 'northamerica',
    aspect: 2758 / 1890,
    onSky: [4, 1.31, 0.336, 0.039],
    widthPc: 44,
    depth: { model: 'sheet' },
    brightness: 1.1,
    facts: {
      type: tx('Yıldız doğum bölgesi (H II)'),
      stats: [
        [tx('Boyut'), tx('~100 ışık yılı')],
        [tx('Görünür boy'), tx('dolunayın 4 katı')],
      ],
      text: tx("Kıta şeklini, önündeki koyu bir toz bulutu veriyor: 'Meksika Körfezi' ve kıyı şeridi aslında ışığı kesen tozdur. Sağdaki Pelikan Bulutsusu aynı gaz bulutunun öteki parçası; ikisini aynı toz şeridi ayırıyor."),
    },
  },
  {
    kind: 'nebula',
    id: 'tycho',
    name: tx('Tycho Süpernova Kalıntısı (SN 1572)'),
    short: tx('Tycho Kalıntısı'),
    category: 'nebula',
    ra: 6.334,
    dec: 64.136,
    distPc: 2500,
    framePc: 11,
    image: 'tycho',
    aspect: 1,
    widthPc: 6.8,
    depth: { model: 'shell', a: 0.42, b: 0.42, angleDeg: 0, depth: 0.4 },
    brightness: 1,
    facts: {
      type: tx('Süpernova kalıntısı (Tip Ia)'),
      stats: [
        [tx('Patlama'), tx('1572 (Tycho Brahe gözledi)')],
        [tx('Görüntü'), tx('Chandra X-ışını')],
      ],
      text: tx("Bir beyaz cücenin termonükleer patlamasından kalan genişleyen kabuk. Tycho Brahe 1572'de gökyüzünde aniden beliren bu 'yeni yıldızı' gözleyerek gökyüzünün değişmez olmadığını gösterdi. Renkler X-ışınında farklı elementleri gösteriyor."),
    },
  },
  {
    kind: 'nebula',
    id: 'keplersnr',
    name: tx('Kepler Süpernova Kalıntısı (SN 1604)'),
    short: tx('Kepler Kalıntısı'),
    category: 'nebula',
    ra: 262.675,
    dec: -21.4917,
    distPc: 5000,
    framePc: 10.5,
    image: 'kepler',
    aspect: 1,
    widthPc: 6.5,
    depth: { model: 'shell', a: 0.4, b: 0.35, angleDeg: 0, depth: 0.38 },
    brightness: 1,
    facts: {
      type: tx('Süpernova kalıntısı (Tip Ia)'),
      stats: [
        [tx('Patlama'), tx("1604 (Kepler gözledi)")],
        [tx('Görüntü'), 'Chandra, Spitzer, Hubble'],
      ],
      text: tx('Samanyolu içinde çıplak gözle görülen son süpernova. Kalıntının bir yanı, yıldızın patlamadan önce saçtığı gaza çarptığı için daha parlak ve basık.'),
      didYouKnow: tx('Kepler bu süpernovayı Jüpiter, Satürn ve Mars bir aradayken gözledi ve yıllarca kaydını tuttu.'),
    },
  },
  // ---- Star clusters (2026-11-25) ---------------------------------------------------------------
  {
    kind: 'cluster',
    id: 'hyades',
    name: 'Hyades (Melotte 25)',
    short: 'Hyades',
    category: 'cluster',
    ra: 66.75,
    dec: 15.87,
    distPc: 47,
    framePc: 30,
    scalePc: 3.1,
    stars: 700,
    globular: false,
    members: [
      { name: 'γ Tau', ra: 64.948, dec: 15.6276, color: [1, 0.85, 0.65] },
      { name: 'δ¹ Tau', ra: 65.7337, dec: 17.5425, color: [1, 0.86, 0.66] },
      { name: 'ε Tau (Ain)', ra: 67.1542, dec: 19.1804, color: [1, 0.85, 0.64] },
      { name: 'θ¹ Tau', ra: 67.1437, dec: 15.9622, color: [1, 0.86, 0.67] },
      { name: 'θ² Tau', ra: 67.1657, dec: 15.8709, color: [0.92, 0.94, 1] },
    ],
    facts: {
      type: tx('Açık yıldız kümesi'),
      stats: [
        [tx('Uzaklık'), tx('153 ışık yılı (en yakın küme)')],
        [tx('Yaş'), tx('~650 milyon yıl')],
      ],
      text: tx("Bize en yakın açık küme; Boğa'nın başındaki V harfini çizer. Yıldızların uzaklıkları tek tek ölçülebildiği için, evrendeki uzaklık merdiveninin ilk basamaklarından biri oldu. Parlak Aldebaran önünde görünür ama kümeye ait değildir."),
    },
  },
  {
    kind: 'cluster',
    id: 'beehive',
    name: tx('Arı Kovanı (Praesepe, M44)'),
    short: tx('Arı Kovanı'),
    category: 'cluster',
    ra: 130.1,
    dec: 19.67,
    distPc: 187,
    framePc: 25,
    scalePc: 3.5,
    stars: 1000,
    globular: false,
    facts: {
      type: tx('Açık yıldız kümesi'),
      stats: [
        [tx('Yıldız'), '~1.000'],
        [tx('Yaş'), tx('~600 milyon yıl')],
      ],
      text: tx("Yengeç takımyıldızında, karanlık bir gecede çıplak gözle bulanık bir leke olarak görülür. Galileo teleskobunu çevirdiğinde içinde 40'tan fazla yıldız saydı. Hyades ile aynı gaz bulutundan doğmuş olabilir."),
    },
  },
  {
    kind: 'cluster',
    id: 'hpersei',
    name: tx('h Persei (NGC 869, Çift Küme)'),
    short: 'h Persei',
    category: 'cluster',
    ra: 34.75,
    dec: 57.13,
    distPc: 2300,
    framePc: 32,
    scalePc: 2.8,
    stars: 1800,
    globular: false,
    facts: {
      type: tx('Açık yıldız kümesi (Çift Küme’nin batı üyesi)'),
      stats: [
        [tx('Yaş'), tx('~13 milyon yıl')],
        [tx('Eşi'), tx('χ Persei, ~25 parsek ötede')],
      ],
      text: tx("Perseus'taki Çift Küme'nin bir yarısı. Çok genç, mavi-beyaz dev yıldızlarla dolu; aralarında birkaç kırmızı süperdev de var. İki küme aynı dev gaz bulutundan, aynı dönemde doğdu."),
    },
  },
  {
    kind: 'cluster',
    id: 'chipersei',
    name: tx('χ Persei (NGC 884, Çift Küme)'),
    short: 'χ Persei',
    category: 'cluster',
    ra: 35.6,
    dec: 57.15,
    distPc: 2350,
    framePc: 32,
    scalePc: 2.8,
    stars: 1600,
    globular: false,
    facts: {
      type: tx('Açık yıldız kümesi (Çift Küme’nin doğu üyesi)'),
      stats: [
        [tx('Yaş'), tx('~13 milyon yıl')],
        [tx('Eşi'), 'h Persei'],
      ],
      text: tx("Çift Küme'nin öteki yarısı; h Persei'den biraz daha seyrek. İkisi birlikte, gökyüzünde dolunaydan geniş bir alana yayılan çarpıcı bir çift oluşturur."),
    },
  },
  {
    kind: 'cluster',
    id: 'm13',
    name: tx('Herkül Kümesi (M13)'),
    short: 'M13',
    category: 'cluster',
    ra: 250.4235,
    dec: 36.4613,
    // Globular distances: Baumgardt & Vasiliev 2021 (MNRAS 505, 5957).
    distPc: 7420,
    framePc: 40,
    scalePc: 2.7,
    stars: 120_000,
    globular: true,
    facts: {
      type: tx('Küresel yıldız kümesi'),
      stats: [
        [tx('Yıldız'), '~300.000'],
        [tx('Yaş'), tx('~11,6 milyar yıl')],
      ],
      text: tx('Kuzey gökyüzünün en parlak küresel kümesi. Yüz binlerce yaşlı yıldız, çapı yaklaşık 145 ışık yılı olan bir topta toplanmış; merkezde yıldızlar arası uzaklık Güneş çevresindekinin yüzde biri kadar.'),
      didYouKnow: tx("1974'te Arecibo radyo teleskobu insanlığın ilk bilinçli mesajını M13'e gönderdi; mesaj 25.000 yıl sonra varacak."),
    },
  },
  {
    kind: 'cluster',
    id: 'tuc47',
    name: tx('47 Tukan (NGC 104)'),
    short: tx('47 Tukan'),
    category: 'cluster',
    ra: 6.0236,
    dec: -72.0813,
    distPc: 4520,
    framePc: 45,
    scalePc: 3.1,
    stars: 140_000,
    globular: true,
    facts: {
      type: tx('Küresel yıldız kümesi'),
      stats: [
        [tx('Yıldız'), '~1 milyon'],
        [tx('Milisaniye pulsarı'), '>30'],
      ],
      text: tx("Güney gökyüzünde Omega Erboğa'dan sonra en parlak küresel küme. Yoğun çekirdeğinde yıldızlar çarpışıp birleşiyor; içinde otuzdan fazla hızla dönen pulsar ve 'mavi başıboş' denen gençleşmiş yıldızlar var."),
    },
  },
  {
    kind: 'cluster',
    id: 'm4',
    name: 'M4 (NGC 6121)',
    short: 'M4',
    category: 'cluster',
    ra: 245.8967,
    dec: -26.5258,
    distPc: 1850,
    framePc: 28,
    scalePc: 2.1,
    stars: 60_000,
    globular: true,
    facts: {
      type: tx('Küresel yıldız kümesi'),
      stats: [
        [tx('Uzaklık'), tx('6.000 ışık yılı (en yakın küresel küme)')],
        [tx('Yaş'), tx('~12 milyar yıl')],
      ],
      text: tx("Antares'in hemen yanında görünen, bize en yakın küresel küme. Hubble burada evrenin en yaşlı beyaz cücelerini fotoğrafladı; soğumalarından kümenin, dolayısıyla galaksinin yaşı ölçüldü."),
    },
  },
  {
    kind: 'cluster',
    id: 'arches',
    name: tx('Kemer Kümesi (Arches)'),
    short: tx('Kemer Kümesi'),
    category: 'cluster',
    ra: 266.4604,
    dec: -28.8244,
    distPc: 8000,
    framePc: 3,
    scalePc: 0.25,
    stars: 1500,
    globular: false,
    facts: {
      type: tx('Genç, çok yoğun yıldız kümesi'),
      stats: [
        [tx('Yaş'), tx('~2,5 milyon yıl')],
        [tx('Galaksi merkezine'), '~30 parsek'],
      ],
      text: tx("Galaksimizin bilinen en yoğun yıldız kümesi: yüzlerce dev yıldız bir ışık yılı kadar bir bölgeye sıkışmış. Galaksi merkezinin yakınında, Sgr A*'ın güçlü gelgit kuvvetleri altında birkaç milyon yıl içinde dağılacak.") + ' ' + tx('Çevresindeki kemerli gaz temsilîdir.'),
    },
  },
  {
    kind: 'cluster',
    id: 'quintuplet',
    name: tx('Beşli Kümesi (Quintuplet)'),
    short: tx('Beşli Kümesi'),
    category: 'cluster',
    ra: 266.5617,
    dec: -28.8317,
    distPc: 8000,
    framePc: 5,
    scalePc: 0.5,
    stars: 1000,
    globular: false,
    facts: {
      type: tx('Genç, yoğun yıldız kümesi'),
      stats: [
        [tx('Yaş'), tx('~4 milyon yıl')],
        [tx('Ünlü üyesi'), tx('Tabanca Yıldızı')],
      ],
      text: tx("Adını ilk görülen beş parlak kızılötesi yıldızından alır. Bilinen en parlak yıldızlardan Tabanca Yıldızı burada; Güneş'in milyonlarca katı ışık saçar ama galaksi merkezindeki toz yüzünden görünür ışıkta göremeyiz.") + ' ' + tx('Çevresindeki kemerli gaz temsilîdir.'),
    },
  },
  // ---- 2026-12-07: variable stars ------------------------------------------------------------------
  {
    kind: 'system',
    id: 'mira',
    name: tx('Mira (ο Ceti)'),
    short: 'Mira',
    category: 'variable',
    ra: 34.8366,
    dec: -2.9776,
    distPc: 92,
    framePc: 9 * AU,
    // Radius 332 R☉ at mean light, varying ~±10 % (Perrin et al. 2004; Woodruff et al. 2004).
    stars: [{ name: 'Mira A', radiusSun: 332, tempK: 3000, massSun: 1.2, pulse: { periodDays: 332, radius: 0.1, light: 0.6 } }],
    supergiant: true,
    facts: {
      type: tx('Uzun dönemli değişen kırmızı dev (Mira türü)'),
      stats: [
        [tx('Dönem'), tx('332 gün')],
        [tx('Parlaklık'), tx('kadir 2’den 10’a (yaklaşık 1500 kat)')],
        [tx('Yarıçap'), tx('~330 Güneş, ±%10 zonklar')],
      ],
      text: tx('Ömrünün sonuna yaklaşmış, şişip soğumuş bir kırmızı dev. Yaklaşık 11 ayda bir şişip büzülüyor; en parlak anında çıplak gözle kolayca görülür, en sönük anında gözden kaybolur. Bu yüzden adı “harika” demek. Burada zonklama hızlandırılmış gösteriliyor.'),
      didYouKnow: tx('Mira saniyede 130 km hızla ilerlerken arkasında 13 ışık yılı uzunluğunda bir gaz kuyruğu bırakıyor; GALEX morötesi teleskobu 2007’de bu kuyruğu keşfetti.'),
    },
  },
  {
    kind: 'system',
    id: 'algol',
    name: tx('Algol (β Persei)'),
    short: 'Algol',
    category: 'variable',
    ra: 47.0422,
    dec: 40.9556,
    distPc: 28.5,
    framePc: 0.35 * AU,
    stars: [
      { name: 'Algol A', radiusSun: 2.73, tempK: 12_550, massSun: 3.17 },
      { name: 'Algol B', radiusSun: 3.48, tempK: 4500, massSun: 0.7 },
    ],
    // Baron et al. 2012 (CHARA): P = 2.867 d, i = 98.7°, Ω = 47.4°; circular. Phase approximate.
    orbit: { aAu: 0.0626, e: 0, iDeg: 98.7, OmegaDeg: 47.4, omegaDeg: 90, periodYears: 2.867328 / 365.25, tP: 2000 },
    facts: {
      type: tx('Örten çift yıldız'),
      stats: [
        [tx('Dönem'), tx('2 gün 20 saat 49 dakika')],
        [tx('Kararma'), tx('~10 saatte 3,4 kadir azalıp geri döner')],
        [tx('Yörünge'), tx('neredeyse kenardan görülüyor')],
      ],
      text: tx('Biri sıcak ve mavi, öteki daha soğuk ve turuncu iki yıldız birbirinin çevresinde dolanıyor. Yörüngeyi kenardan gördüğümüz için soluk yıldız her turda parlak olanın önünden geçip ışığını kesiyor: Algol birkaç saatliğine üçte birine sönüyor. Dünya’nın yönünden bakınca örtülme görülür.'),
      didYouKnow: tx('Adı Arapça “ra’s al-ghūl”, yani “şeytanın başı” sözünden geliyor; yanıp sönmesi çok eskiden fark edilmiş olabilir.'),
    },
  },
  {
    kind: 'system',
    id: 'deltacep',
    name: tx('Delta Cephei (δ Cep)'),
    short: 'Delta Cephei',
    category: 'variable',
    ra: 337.2928,
    dec: 58.4152,
    distPc: 272,
    framePc: 1.6 * AU,
    // Mean radius 44.5 R☉, ±~8 % over the cycle (Mérand et al. 2005; Anderson et al. 2016).
    stars: [{ name: 'Delta Cephei', radiusSun: 44.5, tempK: 6000, massSun: 4.5, pulse: { periodDays: 5.366, radius: 0.08, light: 0.45 } }],
    facts: {
      type: tx('Sefeid değişeni (sarı süperdev)'),
      stats: [
        [tx('Dönem'), tx('5 gün 8 saat 48 dakika')],
        [tx('Parlaklık'), tx('kadir 3,5 ile 4,4 arasında')],
        [tx('Yarıçap'), tx('~45 Güneş, ±%8 zonklar')],
      ],
      text: tx('Sefeid değişenlerinin adını verdiği yıldız. Dış katmanları düzenli olarak şişip büzülüyor; zonklama süresi yıldızın gerçek parlaklığını ele veriyor. Henrietta Leavitt’in 1912’de bulduğu bu ilişki sayesinde galaksilerin uzaklıkları ölçüldü: Hubble, Andromeda’nın ayrı bir galaksi olduğunu bir sefeidle gösterdi.'),
      didYouKnow: tx('Değişkenliğini 1784’te 19 yaşındaki John Goodricke keşfetti; işitme engelli bu genç astronom Algol’ün örtülme kuramını da ilk o önerdi.'),
    },
  },
  {
    kind: 'nebula',
    id: 'rspup',
    name: tx('RS Puppis ve ışık yankısı'),
    short: 'RS Puppis',
    category: 'variable',
    ra: 123.5713,
    dec: -34.5785,
    distPc: 1910,
    framePc: 2.6,
    image: 'rspup',
    aspect: 3840 / 3585,
    // Hubble ACS, ~3.3′ across (Kervella et al. 2014 distance).
    widthPc: 1.8,
    depth: { model: 'shell', a: 0.42, b: 0.42, angleDeg: 0, depth: 0.4 },
    brightness: 1,
    core: { at: [0.5, 0.48], color: [1, 0.9, 0.72], label: 'RS Puppis' },
    facts: {
      type: tx('Sefeid değişeni + ışık yankısı'),
      stats: [
        [tx('Dönem'), tx('41,5 gün')],
        [tx('Parlaklık'), tx('Güneş’in ~15.000 katı')],
      ],
      text: tx('Güneş’ten on kat ağır bir sefeid değişeni, kendi yaydığı toz bulutunun içinde. Yıldızın her parlayıp sönüşü toz bulutunda dalga dalga yayılan bir ışık yankısı oluşturuyor; yankının gecikmesinden yıldızın uzaklığı çok doğru ölçüldü.'),
      didYouKnow: tx('Işık yankısı, sesin bir vadide yankılanmasına benzer: aynı parlama, tozun farklı uzaklıktaki katmanlarından bize haftalar sonra ulaşır.'),
    },
  },
  // ---- White and brown dwarfs --------------------------------------------------------------------
  {
    kind: 'system',
    id: 'vanmaanen',
    name: tx('Van Maanen’ın Yıldızı'),
    short: tx('Van Maanen’ın Yıldızı'),
    category: 'dwarf',
    ra: 12.2913,
    dec: 5.3886,
    distPc: 4.31,
    framePc: 0.0006 * AU,
    stars: [{ name: tx('Van Maanen’ın Yıldızı (beyaz cüce)'), radiusSun: 0.011, tempK: 6220, massSun: 0.68 }],
    facts: {
      type: tx('Beyaz cüce'),
      stats: [
        [tx('Boyut'), tx('Dünya’dan biraz küçük')],
        [tx('Kütle'), tx('Güneş’in %68’i')],
        [tx('Sıcaklık'), '6.220 K'],
      ],
      text: tx('Tek başına dolanan en yakın beyaz cüce: bir zamanlar Güneş gibi bir yıldızın geriye kalan sıcak, sıkışık çekirdeği. Bir çay kaşığı maddesi tonlarca gelir. Yüzeyinde ağır elementler var: yakın zamanda parçalayıp yuttuğu bir gezegenin ya da asteroidin kalıntıları.'),
      didYouKnow: tx('1917’de Adriaan van Maanen fotoğraflarında bulduğunda, gezegen yutmuş bir beyaz cücenin ilk kanıtı da elinde olduğunu bilmiyordu; bu, 2016’da eski tayf plakalarından anlaşıldı.'),
    },
  },
  {
    kind: 'system',
    id: 'eri40',
    name: tx('40 Eridani B ve C'),
    short: '40 Eridani',
    category: 'dwarf',
    ra: 63.818,
    dec: -7.6529,
    distPc: 5.01,
    framePc: 90 * AU,
    stars: [
      { name: tx('40 Eridani B (beyaz cüce)'), radiusSun: 0.0136, tempK: 16_500, massSun: 0.573 },
      { name: tx('40 Eridani C (kırmızı cüce)'), radiusSun: 0.31, tempK: 3100, massSun: 0.204 },
    ],
    // Mason et al. 2017 (P = 230.1 yr, a = 6.93″, e = 0.430, i = 107.6°, Ω = 151.4°, ω = 318.2°, T = 1847.7).
    orbit: { aAu: 34.7, e: 0.43, iDeg: 107.56, OmegaDeg: 151.44, omegaDeg: 318.2, periodYears: 230.09, tP: 1847.7 },
    facts: {
      type: tx('Beyaz cüce + kırmızı cüce (üçlü sistemin ikilisi)'),
      stats: [
        [tx('Yörünge'), tx('230 yıl')],
        [tx('Beyaz cüce'), tx('Dünya’nın 1,5 katı boyunda, Güneş’in %57’si kütlede')],
      ],
      text: tx('Bir beyaz cüce ile bir kırmızı cüce birbirinin çevresinde dolanıyor; üçüncü üye, turuncu 40 Eridani A, yaklaşık 400 AU uzakta. 40 Eridani B, keşfedilen ilk beyaz cüce: 1910’da bu kadar sönük bir yıldızın bu kadar sıcak olması astronomları şaşırttı.'),
      didYouKnow: tx('Star Trek evreninde Vulkan gezegeni 40 Eridani A’nın çevresine yerleştirilir.'),
    },
  },
  {
    kind: 'system',
    id: 'luhman16',
    name: tx('Luhman 16 A ve B'),
    short: 'Luhman 16',
    category: 'dwarf',
    ra: 162.3285,
    dec: -53.3194,
    distPc: 1.996,
    framePc: 9 * AU,
    stars: [
      { name: 'Luhman 16 A', radiusSun: 0.087, tempK: 1350, massSun: 0.0338 },
      { name: 'Luhman 16 B', radiusSun: 0.087, tempK: 1210, massSun: 0.0281 },
    ],
    // Garcia et al. 2017; Lazorenko & Sahlmann 2018 (P ≈ 27.5 yr, a ≈ 3.5 AU, e ≈ 0.34, i ≈ 79.5°). Angles approximate.
    orbit: { aAu: 3.54, e: 0.343, iDeg: 79.5, OmegaDeg: 130.1, omegaDeg: 128.1, periodYears: 27.5, tP: 2017.8 },
    facts: {
      type: tx('Çift kahverengi cüce'),
      stats: [
        [tx('Kütle'), tx('Jüpiter’in 34 ve 28 katı')],
        [tx('Yörünge'), tx('~27 yıl')],
      ],
      text: tx('Kahverengi cüceler yıldızla gezegen arasında kalır: çekirdeklerinde hidrojen yakacak kadar ağır değiller, doğduklarındaki ısıyı yavaşça kaybederek söner giderler. Luhman 16’nın ikisi de Jüpiter boyunda; atmosferlerinde demir ve kum taneciklerinden bulutlar var, bu bulutlar fırtınalarla dalgalanıyor.'),
      didYouKnow: tx('Ancak 2013’te keşfedildiler: Güneş’e Alfa Centauri ve Barnard Yıldızı’ndan sonra en yakın üçüncü sistem.'),
    },
  },
  {
    kind: 'system',
    id: 'wise0855',
    name: 'WISE 0855−0714',
    short: 'WISE 0855',
    category: 'dwarf',
    ra: 133.7867,
    dec: -7.2444,
    distPc: 2.28,
    framePc: 0.004 * AU,
    stars: [{ name: 'WISE 0855−0714', radiusSun: 0.1, tempK: 285, massSun: 0.005 }],
    facts: {
      type: tx('En soğuk kahverengi cüce'),
      stats: [
        [tx('Sıcaklık'), tx('~285 K (12 °C)')],
        [tx('Kütle'), tx('Jüpiter’in 3–10 katı')],
      ],
      text: tx('Bilinen en soğuk kahverengi cüce: yüzeyi Dünya’daki bir sonbahar günü kadar serin. Görünür ışık neredeyse hiç yaymıyor; yalnızca kızılötesinde parlıyor. Webb, atmosferinde su buharı, metan ve amonyak buldu; su buzundan bulutları olabilir. Burada kızılötesi ışığı temsilî bir renkle gösteriliyor.'),
      didYouKnow: tx('Kütlesi o kadar küçük ki bir yıldız gibi doğmuş “başıboş bir gezegen” de sayılabilir; ikisi arasındaki sınır hâlâ tartışılıyor.'),
    },
  },
  // ---- Runaway and hypervelocity stars -----------------------------------------------------------
  {
    kind: 'nebula',
    id: 'zetaoph',
    name: tx('Zeta Ophiuchi ve yay şoku'),
    short: 'Zeta Ophiuchi',
    category: 'runaway',
    ra: 249.2897,
    dec: -10.5671,
    distPc: 112,
    framePc: 3.6,
    image: 'zetaoph',
    aspect: 3840 / 3478,
    // Spitzer IRAC/MIPS mosaic (NASA/JPL-Caltech, 2012), ~1.3° across.
    widthPc: 2.5,
    depth: { model: 'sheet' },
    brightness: 1,
    core: { at: [0.515, 0.47], color: [0.75, 0.85, 1], label: 'Zeta Ophiuchi' },
    // Ejected from the Upper Centaurus–Lupus / Upper Scorpius region ~1.8 Myr ago (Neuhäuser et al. 2020).
    flight: { ra: 243, dec: -23.5, distPc: 145 },
    facts: {
      type: tx('Kaçak yıldız (O9.5 V) + yay şoku'),
      stats: [
        [tx('Hız'), tx('~30 km/s, çevresindeki gaza göre')],
        [tx('Geldiği yer'), tx('Yukarı Akrep yıldız topluluğu, ~2 milyon yıl önce')],
        [tx('Kütle'), tx('~20 Güneş')],
      ],
      text: tx('Sıcak, ağır bir yıldız, uzayda bir teknenin pruva dalgası gibi önünde kırmızı bir yay şoku iterek ilerliyor: yıldız rüzgârı önündeki tozu sıkıştırıp ısıtıyor. Yaklaşık 2 milyon yıl önce çift yıldız eşi süpernova olarak patlayınca fırlatılmış; o patlamadan kalan pulsar bugün de bulunabiliyor.'),
      didYouKnow: tx('Spitzer’in kızılötesi gözüyle görülen bu yay şoku, gözümüz göremediği için normal ışıkta neredeyse hiç seçilmez.'),
    },
  },
  {
    kind: 'nebula',
    id: 'aeaur',
    name: tx('AE Aurigae ve Alevli Yıldız Bulutsusu'),
    short: 'AE Aurigae',
    category: 'runaway',
    ra: 79.0758,
    dec: 34.3125,
    distPc: 410,
    framePc: 10,
    image: 'aeaur',
    aspect: 3840 / 3141,
    onSky: [117.5, 1.12, -0.016, 0.086],
    // IC 405, ~37′ (amateur mosaic, CC0), drawn ~1.1° across.
    widthPc: 7.5,
    depth: { model: 'sheet' },
    brightness: 0.9,
    core: { at: [0.44, 0.4], color: [0.72, 0.82, 1], label: 'AE Aurigae' },
    // Ejected from the Orion Trapezium with μ Columbae ~2.5 Myr ago (Hoogerwerf et al. 2001).
    flight: { ra: 83.822, dec: -5.391, distPc: 412 },
    facts: {
      type: tx('Kaçak yıldız (O9.5 V) + bulutsu'),
      stats: [
        [tx('Hız'), tx('~100 km/s')],
        [tx('Fırlatılma'), tx('~2,5 milyon yıl önce, Orion’dan')],
      ],
      text: tx('Orion Bulutsusu’ndaki genç yıldız kümesinde iki çift yıldızın yakın karşılaşmasıyla fırlatılan bir yıldız. Eşi μ Columbae ters yöne kaçtı. AE Aurigae bugün rastgele girdiği bir gaz bulutunu, Alevli Yıldız Bulutsusu’nu, ışığıyla aydınlatıp parlatıyor.'),
      didYouKnow: tx('İki yıldızın yörüngeleri geriye doğru izlenince aynı noktada, Orion’daki Trapez kümesinde buluşuyor.'),
    },
  },
  {
    kind: 'system',
    id: 's5hvs1',
    name: 'S5-HVS1',
    short: 'S5-HVS1',
    category: 'runaway',
    ra: 343.6534,
    dec: -51.1903,
    distPc: 8_800,
    framePc: 0.06 * AU,
    stars: [{ name: 'S5-HVS1', radiusSun: 2.4, tempK: 10_000, massSun: 2.35 }],
    // Koposov et al. 2020: 1,755 km/s, back-traced to Sgr A* 4.8 Myr ago.
    flight: { ra: 266.4168, dec: -29.0078, distPc: 8_178 },
    facts: {
      type: tx('Hiperhızlı yıldız'),
      stats: [
        [tx('Hız'), tx('1.755 km/s')],
        [tx('Fırlatılma'), tx('4,8 milyon yıl önce, galaksinin merkezinden')],
      ],
      text: tx('Bilinen en hızlı yıldızlardan biri: Dünya’dan Ay’a 4 dakikada gidecek hızla galaksiden kaçıyor ve bir daha dönmeyecek. Yolu geriye izlenince Samanyolu’nun merkezindeki kara deliğe, Sgr A*’ya varıyor: bir çift yıldız kara deliğe fazla yaklaşınca biri yutulmuş, öteki sapan taşı gibi fırlatılmış.'),
      didYouKnow: tx('Bu, Sgr A*’nın bir yıldızı fırlattığının ilk açık kanıtı; o sırada insanın atalarından ilk taş aletler bile henüz yapılmamıştı.'),
    },
  },
  // ---- Star-forming regions ----------------------------------------------------------------------
  {
    kind: 'nebula',
    id: 'carinaneb',
    name: tx('Karina Bulutsusu (NGC 3372)'),
    short: tx('Karina Bulutsusu'),
    category: 'birth',
    ra: 161.265,
    dec: -59.867,
    distPc: 2350,
    framePc: 140,
    image: 'carinaneb',
    aspect: 3817 / 4096,
    onSky: [0, 0.44, -0.005, -0.002],
    // ESO VST, ~2.3° × 2.5°.
    widthPc: 95,
    depth: { model: 'sheet' },
    brightness: 0.85,
    visibleWidths: 400,
    facts: {
      type: tx('Dev yıldız doğum bölgesi'),
      stats: [
        [tx('Boyut'), tx('~300 ışık yılı')],
        [tx('Yıldız'), tx('çok sayıda O türü dev; Eta Carinae dahil')],
      ],
      text: tx('Galaksimizin en büyük ve en parlak yıldız doğum bölgelerinden biri; Orion Bulutsusu’nun dört katı büyüklükte. İçinde Güneş’ten yüz kat ağır, kısa ömürlü yıldızlar ve patlamaya hazır Eta Carinae var. Webb’in “Kozmik Uçurumlar” görüntüsü bu bulutsunun bir kenarı.'),
      didYouKnow: tx('Güney yarımkürede çıplak gözle görülür; Samanyolu’nun parlak bandında bir bulut parçası gibi seçilir.'),
    },
  },
  {
    kind: 'nebula',
    id: 'eagle',
    name: tx('Kartal Bulutsusu (M16)'),
    short: tx('Kartal Bulutsusu'),
    category: 'birth',
    ra: 274.7,
    dec: -13.8067,
    distPc: 1740,
    framePc: 22,
    image: 'eagle',
    aspect: 1,
    onSky: [0, 1.08, -0.014, 0.084],
    // ESO WFI mosaic, ~0.5° across.
    widthPc: 15,
    depth: { model: 'bowl', cx: 0.04, cy: 0.06, deep: 0.05, curvature: 0.2 },
    brightness: 0.9,
    facts: {
      type: tx('Yıldız doğum bölgesi + genç küme (NGC 6611)'),
      stats: [
        [tx('Boyut'), tx('~70 × 55 ışık yılı')],
        [tx('Küme yaşı'), tx('~2 milyon yıl')],
      ],
      text: tx('Ortasındaki genç, sıcak yıldızların ışığıyla parlayan bir gaz bulutu. Yaratılış Sütunları bu bulutsunun içindeki toz sütunlarıdır; buradan bakınca sol alt bölgede küçük koyu parmaklar olarak görünürler.'),
      didYouKnow: tx('Kümenin en ağır yıldızlarının ışığı sütunları yavaş yavaş aşındırıyor; birkaç yüz bin yıl içinde tamamen dağılacaklar.'),
    },
  },
  {
    kind: 'nebula',
    id: 'rhooph',
    name: tx('Rho Ophiuchi bulut kompleksi'),
    short: 'Rho Ophiuchi',
    category: 'birth',
    ra: 246.6,
    dec: -24.42,
    distPc: 139,
    framePc: 0.24,
    image: 'rhooph',
    aspect: 3840 / 3597,
    // Webb NIRCam (2023), ~0.5 light-year across.
    widthPc: 0.16,
    depth: { model: 'sheet' },
    brightness: 1,
    facts: {
      type: tx('En yakın yıldız doğum bölgesi'),
      stats: [
        [tx('Bu görüntü'), tx('yarım ışık yılı genişliğinde; ~50 genç yıldız')],
      ],
      text: tx('Güneş’e en yakın yıldız doğum bölgesi. Webb’in görüntüsünde Güneş’ten küçük ya da ona benzer yaklaşık 50 yeni doğmuş yıldız var; kutuplarından fışkıran jetler (kırmızı) çevredeki gaza çarpıyor. Burası, Güneş’in de 4,6 milyar yıl önce benzer bir bulutta nasıl doğduğuna bir pencere.'),
      didYouKnow: tx('Webb’in ilk yılını kutlamak için 12 Temmuz 2023’te yayımlandı.'),
    },
  },
  {
    kind: 'nebula',
    id: 'taurus',
    name: tx('Boğa karanlık bulutu (Barnard 211/213)'),
    short: tx('Boğa karanlık bulutu'),
    category: 'birth',
    ra: 64.5,
    dec: 27.5,
    distPc: 140,
    framePc: 4,
    image: 'taurus',
    aspect: 2984 / 3377,
    onSky: [-1, 0.7, -0.256, -0.111],
    // ESO (APEX LABOCA + optical), ~1.2° across.
    widthPc: 2.9,
    depth: { model: 'sheet' },
    brightness: 0.9,
    facts: {
      type: tx('Soğuk moleküler bulut (karanlık bulutsu)'),
      stats: [
        [tx('Sıcaklık'), tx('~10 K (−263 °C)')],
      ],
      text: tx('Boğa takımyıldızındaki moleküler bulutun bir ipliği: yıldızların önünde kara bir yılan gibi uzanıyor. Burası yıldızlar için ham madde deposu; gaz ve toz o kadar soğuk ki görünür ışıkta yalnızca arkadaki yıldızları örttüğü için seçilir. İplik boyunca yoğunlaşan çekirdeklerde Güneş benzeri yıldızlar doğuyor.'),
      didYouKnow: tx('Turuncu ışıltı, APEX teleskobunun milimetre altı dalga boylarında gördüğü soğuk tozun yaydığı ışık; gözle görülmez.'),
    },
  },
  // ---- 2026-12-08 third round: nearby stars and planets, nebulae and clusters --------------------
  {
    kind: 'system',
    id: 'kapteyn',
    name: tx('Kapteyn Yıldızı'),
    short: tx('Kapteyn Yıldızı'),
    category: 'system',
    ra: 77.919,
    dec: -45.0183,
    distPc: 3.93,
    framePc: 0.01 * AU,
    stars: [{ name: tx('Kapteyn Yıldızı'), radiusSun: 0.291, tempK: 3570, massSun: 0.274 }],
    facts: {
      type: tx('Halo yıldızı · kırmızı altcüce'),
      stats: [
        [tx('Yaş'), tx('~11 milyar yıl')],
        [tx('Hız'), tx('Güneş’e göre ~290 km/s')],
      ],
      text: tx('Güneş’e en yakın halo yıldızı: galaksinin diskinde değil, onu saran eski yıldız halesinde dolanıyor ve diskin içinden hızla geçip gidiyor. Ağır elementlerce çok fakir; Güneş’ten iki kat yaşlı. Kendisine yakıştırılan iki gezegenin, yıldızın kendi dönmesinden kaynaklanan bir yanılgı olduğu sonradan gösterildi.'),
      didYouKnow: tx('Galaksimizin yuttuğu bir cüce galaksinin, bugün Omega Centauri olarak gördüğümüz çekirdeğinden kopmuş olabilir.'),
    },
  },
  {
    kind: 'system',
    id: 'teegarden',
    name: tx('Teegarden Yıldızı'),
    short: tx('Teegarden Yıldızı'),
    category: 'system',
    ra: 43.2535,
    dec: 16.8814,
    distPc: 3.832,
    framePc: 0.2 * AU,
    stars: [{ name: tx('Teegarden Yıldızı'), radiusSun: 0.107, tempK: 2904, massSun: 0.097 }],
    // Dreizler et al. 2024 (CARMENES); not transiting: radii estimated from the minimum masses.
    planets: [
      { name: 'b', aAu: 0.0259, periodDays: 4.906, radiusEarth: 1.05, massEarth: 1.16, measured: tx('En az kütle, CARMENES dikine hız (2019–2024)'), color: [0.5, 0.6, 0.72], note: tx('yaşanabilir bölgede') },
      { name: 'c', aAu: 0.0455, periodDays: 11.416, radiusEarth: 1.02, massEarth: 1.05, measured: tx('En az kütle, CARMENES dikine hız (2019–2024)'), color: [0.48, 0.6, 0.76], note: tx('yaşanabilir bölgede') },
      { name: 'd', aAu: 0.0791, periodDays: 26.13, radiusEarth: 0.95, massEarth: 0.82, measured: tx('En az kütle, CARMENES dikine hız (2024)'), color: [0.62, 0.66, 0.72] },
    ],
    planetInclinationDeg: 60,
    facts: {
      type: tx('Kırmızı cüce + 3 Dünya kütleli gezegen'),
      stats: [
        [tx('Yaşanabilir bölge'), tx('2 gezegen (b ve c)')],
        [tx('Yaş'), tx('~8 milyar yıl')],
      ],
      text: tx('Güneş’in onda biri kütlesinde, çok sönük bir kırmızı cüce: 12 ışık yılı uzakta olmasına rağmen ancak 2003’te fark edildi. Üç gezegeninin de kütlesi Dünya’nınkine yakın; b ve c yıldızdan, Dünya’nın Güneş’ten aldığına benzer miktarda ışık alıyor.'),
      didYouKnow: tx('Teegarden b, Dünya’ya benzerlik ölçütlerinde bilinen en yüksek puanı alan gezegenlerden; ama atmosferi olup olmadığı henüz bilinmiyor.'),
    },
  },
  {
    kind: 'system',
    id: 'gj581',
    name: 'Gliese 581',
    short: 'Gliese 581',
    category: 'system',
    ra: 229.8618,
    dec: -7.7223,
    distPc: 6.3,
    framePc: 0.18 * AU,
    stars: [{ name: 'Gliese 581', radiusSun: 0.3, tempK: 3480, massSun: 0.31 }],
    // Trifonov et al. 2018; not transiting: radii estimated from the minimum masses.
    planets: [
      { name: 'e', aAu: 0.0284, periodDays: 3.149, radiusEarth: 1.2, massEarth: 1.7, measured: tx('En az kütle, HARPS dikine hız'), color: [0.66, 0.5, 0.4] },
      { name: 'b', aAu: 0.0406, periodDays: 5.369, radiusEarth: 3.9, massEarth: 15.8, measured: tx('En az kütle, HARPS dikine hız'), color: [0.55, 0.68, 0.8] },
      { name: 'c', aAu: 0.0721, periodDays: 12.919, radiusEarth: 1.7, massEarth: 5.5, measured: tx('En az kütle, HARPS dikine hız'), color: [0.7, 0.58, 0.46] },
    ],
    planetInclinationDeg: 60,
    facts: {
      type: tx('Kırmızı cüce + 3 gezegen'),
      stats: [
        [tx('Gezegen'), tx('3 (d ve g çürütüldü)')],
        [tx('Keşif'), tx('2005–2009, HARPS')],
      ],
      text: tx('Yaşanabilir gezegen arayışının en ünlü yanlış alarmı. 2007 ile 2010 arasında burada yaşanabilir bölgede iki gezegen, d ve g, duyuruldu; sonraki ölçümler ikisinin de yıldızın lekeleri ve dönmesinin yarattığı sinyaller olduğunu gösterdi. Gerçek üç gezegen ise yıldıza çok yakın ve sıcak.'),
      didYouKnow: tx('2009’da Gliese 581 d’ye radyo teleskopla “Hello from Earth” adlı bir mesaj gönderildi. 2029’da varacak, ama orada bir gezegen yok.'),
    },
  },
  {
    kind: 'system',
    id: 'hr8799',
    name: 'HR 8799',
    short: 'HR 8799',
    category: 'system',
    ra: 346.8696,
    dec: 21.1342,
    distPc: 41.3,
    framePc: 170 * AU,
    stars: [{ name: 'HR 8799', radiusSun: 1.44, tempK: 7430, massSun: 1.47 }],
    // Wang et al. 2018 (orbits from direct imaging, nearly face-on); radii ~1.2 Jupiter.
    planets: [
      { name: 'e', aAu: 16.4, periodDays: 54.8 * 365.25, radiusEarth: 13.4, massEarth: 2380, measured: tx('Doğrudan görüntüleme; kütle tahmini (~7,5 Jüpiter)'), color: [0.78, 0.5, 0.36] },
      { name: 'd', aAu: 26.7, periodDays: 115.7 * 365.25, radiusEarth: 13.4, massEarth: 2380, measured: tx('Doğrudan görüntüleme; kütle tahmini (~7,5 Jüpiter)'), color: [0.8, 0.55, 0.38] },
      { name: 'c', aAu: 43, periodDays: 232.6 * 365.25, radiusEarth: 13.4, massEarth: 2380, measured: tx('Doğrudan görüntüleme; kütle tahmini (~7,5 Jüpiter)'), color: [0.82, 0.6, 0.42] },
      { name: 'b', aAu: 68, periodDays: 462 * 365.25, radiusEarth: 13.4, massEarth: 1750, measured: tx('Doğrudan görüntüleme; kütle tahmini (~5,5 Jüpiter)'), color: [0.84, 0.64, 0.46] },
    ],
    planetInclinationDeg: 27,
    facts: {
      type: tx('Doğrudan görüntülenen 4 dev gezegen'),
      stats: [
        [tx('Yaş'), tx('~30 milyon yıl')],
        [tx('Gezegen'), tx('4, Jüpiter’in 5–10 katı')],
        [tx('Görüntü'), tx('Keck ve Gemini, 2008')],
      ],
      text: tx('Birden çok gezegeninin fotoğrafı çekilen ilk yıldız. Yıldızın ışığı maskelenince dört genç dev gezegen, oluşumlarından kalan ısıyla kızılötesinde parlıyor. Yıllar boyunca çekilen görüntüler, yörüngelerinde ilerleyişlerini doğrudan gösteriyor.'),
      didYouKnow: tx('Webb 2025’te gezegenlerin atmosferinde karbondioksit gördü: Jüpiter gibi katı bir çekirdekten büyüyerek oluştuklarının bir işareti.'),
    },
  },
  {
    kind: 'system',
    id: 'kepler90',
    name: 'Kepler-90',
    short: 'Kepler-90',
    category: 'system',
    ra: 284.4335,
    dec: 49.3052,
    distPc: 855,
    framePc: 2.5 * AU,
    stars: [{ name: 'Kepler-90', radiusSun: 1.2, tempK: 6080, massSun: 1.2 }],
    // Cabrera et al. 2014; Shallue & Vanderburg 2018 (i).
    planets: [
      { name: 'b', aAu: 0.074, periodDays: 7.008, radiusEarth: 1.31, color: [0.66, 0.5, 0.4] },
      { name: 'c', aAu: 0.089, periodDays: 8.719, radiusEarth: 1.19, color: [0.62, 0.5, 0.42] },
      { name: 'i', aAu: 0.107, periodDays: 14.449, radiusEarth: 1.32, color: [0.64, 0.54, 0.46], note: tx('yapay zekâyla bulundu') },
      { name: 'd', aAu: 0.32, periodDays: 59.737, radiusEarth: 2.88, color: [0.58, 0.66, 0.76] },
      { name: 'e', aAu: 0.42, periodDays: 91.939, radiusEarth: 2.67, color: [0.56, 0.66, 0.78] },
      { name: 'f', aAu: 0.48, periodDays: 124.914, radiusEarth: 2.89, color: [0.54, 0.64, 0.8] },
      { name: 'g', aAu: 0.71, periodDays: 210.607, radiusEarth: 8.13, color: [0.78, 0.68, 0.52] },
      { name: 'h', aAu: 1.01, periodDays: 331.601, radiusEarth: 11.32, color: [0.8, 0.7, 0.54] },
    ],
    planetInclinationDeg: 89.4,
    facts: {
      type: tx('8 gezegenli sistem'),
      stats: [
        [tx('Gezegen'), tx('8, Güneş Sistemi kadar')],
        [tx('Keşif'), tx('2013–2017, Kepler uydusu')],
      ],
      text: tx('Güneş Sistemi kadar çok gezegeni olan bilinen tek yıldız. Dizilişi de benziyor: içte küçük kayalık gezegenler, dışta iki dev. Ama sekizinin tümü, Dünya’nın Güneş’e uzaklığı kadar bir alana sıkışmış.'),
      didYouKnow: tx('Sekizinci gezegen Kepler-90i’yi, Kepler verilerini tarayan Google’ın bir sinir ağı buldu: yapay zekâyla keşfedilen ilk gezegenlerden.'),
    },
  },
  {
    kind: 'system',
    id: 'psrb1257',
    name: tx('PSR B1257+12 (Lich)'),
    short: 'PSR B1257+12',
    category: 'pulsar',
    ra: 195.0149,
    dec: 12.6824,
    distPc: 710,
    framePc: 1.15 * AU,
    stars: [
      { name: 'Lich', radiusSun: 0, tempK: 0, massSun: 1.4, pulsar: { positionAngleDeg: 20, inclinationDeg: 60, magneticDeg: 45, periodS: 0.006219, shownPeriodS: 0.006219, beamLengthPc: 0.3 * AU } },
    ],
    // Konacki & Wolszczan 2003 (masses from timing; radii estimated).
    planets: [
      { name: 'Draugr', aAu: 0.19, periodDays: 25.262, radiusEarth: 0.35, massEarth: 0.02, measured: tx('Pulsar zamanlaması (1992–2003)'), color: [0.5, 0.48, 0.5] },
      { name: 'Poltergeist', aAu: 0.36, periodDays: 66.54, radiusEarth: 1.5, massEarth: 4.3, measured: tx('Pulsar zamanlaması (1992–2003)'), color: [0.52, 0.5, 0.56] },
      { name: 'Phobetor', aAu: 0.46, periodDays: 98.21, radiusEarth: 1.45, massEarth: 3.9, measured: tx('Pulsar zamanlaması (1992–2003)'), color: [0.5, 0.52, 0.58] },
    ],
    planetInclinationDeg: 50,
    facts: {
      type: tx('Pulsar + 3 gezegen'),
      stats: [
        [tx('Dönme süresi'), tx('6,2 milisaniye')],
        [tx('Keşif'), tx('1992, Arecibo')],
      ],
      text: tx('Güneş Sistemi dışında bulunan ilk gezegenler, beklenmedik bir yerde: bir süpernovanın geride bıraktığı nötron yıldızının çevresinde. Gezegenlerin çekimi, pulsarın saniyede 160 kez gelen sinyallerinin varış anını bir milisaniyeye kadar öne arkaya kaydırıyor; Wolszczan ve Frail gezegenleri bu kaymadan buldu.'),
      didYouKnow: tx('Gezegenler patlamadan sonra, yıldızın etrafında kalan enkaz diskinden yeniden doğmuş olmalı. Böyle sistemler çok nadir: bilinen binlerce pulsardan yalnızca birkaçının gezegeni var.'),
    },
  },
  {
    kind: 'system',
    id: 'j1407',
    name: tx('J1407 ve halkalı J1407b'),
    short: 'J1407b',
    category: 'system',
    ra: 211.9497,
    dec: -39.7619,
    distPc: 139,
    framePc: 12 * AU,
    stars: [{ name: 'J1407 (V1400 Cen)', radiusSun: 0.96, tempK: 4400, massSun: 0.9 }],
    // Mamajek et al. 2012, Kenworthy & Mamajek 2015: one 56-day eclipse (2007) by a ~0.6 AU ring
    // system. The orbit is unknown (the companion may not even be bound): shown on a sample orbit.
    planets: [
      {
        name: 'b',
        aAu: 5,
        periodDays: 4300,
        radiusEarth: 12,
        color: [0.72, 0.6, 0.5],
        note: tx('yörüngesi bilinmiyor, temsilî'),
        rings: { innerR: 30, outerR: 1150, tiltDeg: 70, gaps: [0.4, 0.62] },
      },
    ],
    planetInclinationDeg: 88,
    facts: {
      type: tx('Dev halka sistemli gezegen ya da kahverengi cüce'),
      stats: [
        [tx('Halka çapı'), tx('~180 milyon km')],
        [tx('Örtme'), tx('2007, 56 gün')],
      ],
      text: tx('2007’de genç bir yıldızın ışığı 56 gün boyunca karmaşık bir düzenle sönükleşip parladı. En iyi açıklama: önünden, en az 37 halkadan oluşan dev bir halka sistemi taşıyan bir cisim geçti. Halkaların çapı, Dünya yörüngesinin çapının yarısından fazla. Halkadaki boşluklarda uydular oluşuyor olabilir.'),
      didYouKnow: tx('Halkayı taşıyan cisim hiç görülmedi; yıldıza bağlı bir gezegen mi, yoksa başıboş bir cisim mi olduğu hâlâ tartışılıyor. Burada halka gerçek ölçüsünde, yörünge ise temsilî çizildi.'),
    },
  },
  {
    kind: 'system',
    id: 'tcrb',
    name: tx('T Coronae Borealis (Alaz Yıldızı)'),
    short: 'T CrB',
    category: 'variable',
    ra: 239.8757,
    dec: 25.9202,
    distPc: 890,
    framePc: 2.5 * AU,
    stars: [
      { name: tx('Beyaz cüce'), radiusSun: 0.0045, tempK: 30000, massSun: 1.37 },
      { name: tx('Kırmızı dev'), radiusSun: 75, tempK: 3600, massSun: 1.12 },
    ],
    // Fekel et al. 2000; Kenyon & Garcia 2016 (P = 227.6 d, i ≈ 67°, masses); a from Kepler's law,
    // the giant filling its Roche lobe.
    orbit: { aAu: 0.99, e: 0, iDeg: 67, OmegaDeg: 0, omegaDeg: 0, periodYears: 227.57 / 365.25, tP: 2026 },
    accretion: { outerAu: 0.25 },
    facts: {
      type: tx('Tekrarlayan nova'),
      stats: [
        [tx('Patlamalar'), tx('1866, 1946')],
        [tx('Yörünge'), tx('228 gün')],
        [tx('Sonraki'), tx('Bekleniyor (Aralık 2026’da henüz patlamadı)')],
      ],
      text: tx('Bir kırmızı dev ile ona yapışık bir beyaz cüce. Devden kopan hidrojen beyaz cücenin yüzeyinde birikiyor; yeterince birikince termonükleer bir patlamayla tutuşuyor ve yıldız birkaç saat içinde yaklaşık 1.500 kat parlıyor. Bu yaklaşık 80 yılda bir oluyor.'),
      didYouKnow: tx('Patladığında birkaç gün boyunca Kuzey Yıldızı kadar parlak görünecek; Corona Borealis’te çıplak gözle yeni bir yıldız belirmiş gibi.'),
    },
  },
  {
    kind: 'nebula',
    id: 'ttauri',
    name: tx('T Tauri ve Hind’in Değişen Bulutsusu'),
    short: 'T Tauri',
    category: 'variable',
    ra: 65.4976,
    dec: 19.5351,
    distPc: 144,
    framePc: 0.36,
    image: 'ttauri',
    aspect: 3840 / 3932,
    anchor: [0.617, 0.375],
    // NOIRLab, ~6′ across.
    widthPc: 0.25,
    depth: { model: 'sheet' },
    brightness: 1,
    facts: {
      type: tx('Bebek yıldız + yansıma bulutsusu'),
      stats: [
        [tx('Yaş'), tx('~1 milyon yıl')],
        [tx('Kütle'), tx('~2 Güneş (üçlü sistem)')],
      ],
      text: tx('Henüz çekirdeğinde hidrojen yakmaya başlamamış, hâlâ büzülen genç yıldızların öncüsü; bu tür yıldızlara onun adıyla T Tauri yıldızları denir. Çevresindeki gaz diskinden madde yutarken parlaklığı düzensizce değişiyor. Yanındaki toz bulutu ışığını yansıtıyor.'),
      didYouKnow: tx('Hind 1852’de bulduğu bulutsu, sonraki on yıllarda soldu ve kayboldu, sonra yeniden belirdi: yıldızın ışığı toz bulutlarının gölgesinde kaldıkça bulutsunun parlaklığı değişiyor.'),
    },
  },
  {
    kind: 'nebula',
    id: 'westerlund1',
    name: 'Westerlund 1',
    short: 'Westerlund 1',
    category: 'cluster',
    ra: 251.767,
    dec: -45.8514,
    distPc: 3900,
    framePc: 8,
    image: 'westerlund1',
    aspect: 3840 / 3839,
    onSky: [-75.5, 1.3, 0.004, -0.007],
    // Webb NIRCam (2024), ~4.4′ across.
    widthPc: 5,
    depth: { model: 'ellipsoid', radius: 0.25, depth: 0.25, extent: 0.55 },
    brightness: 1,
    facts: {
      type: tx('Samanyolu’nun en kütleli genç kümesi'),
      stats: [
        [tx('Kütle'), tx('~50.000–100.000 Güneş')],
        [tx('Yaş'), tx('~4 milyon yıl')],
        [tx('Görüntü'), tx('Webb, 2024')],
      ],
      text: tx('Galaksimizde bilinen en büyük süper yıldız kümesi: yüzlerce dev yıldız bir ışık yılı kadar bir alana sıkışmış. İçinde Güneş’ten bin kat büyük kırmızı süperdevler, sarı hiperdevler, Wolf-Rayet yıldızları ve bir magnetar var. Önündeki toz yüzünden görünür ışıkta sönük; Webb kızılötesinde içini açtı.'),
      didYouKnow: tx('Bu kümedeki yıldızların çoğu birkaç milyon yıl içinde süpernova olarak patlayacak; küme o zaman bir nötron yıldızı ve kara delik mezarlığına dönüşecek.'),
    },
  },
  {
    kind: 'nebula',
    id: 'coalsack',
    name: tx('Kömür Çuvalı'),
    short: tx('Kömür Çuvalı'),
    category: 'birth',
    ra: 192.5,
    dec: -62.5,
    distPc: 180,
    framePc: 2.2,
    image: 'coalsack',
    aspect: 3695 / 4096,
    // ESO WFI (eso1539a), ~30′ of a cloud some 7° across.
    widthPc: 1.6,
    depth: { model: 'sheet' },
    starField: true,
    brightness: 0.9,
    facts: {
      type: tx('Karanlık bulutsu'),
      stats: [
        [tx('Genişlik'), tx('~70 ışık yılı (görüntü bir parçası)')],
        [tx('Kütle'), tx('~3.500 Güneş')],
      ],
      text: tx('Güney Haçı’nın yanında, Samanyolu’nun parlak şeridinde çıplak gözle görülen kapkara bir leke. Arkasındaki yıldızların ışığını yutan soğuk toz ve gazdan oluşuyor. Görüntü bulutun yalnızca küçük bir parçası: kenarında yıldızların sayısı azalıyor, kırmızılaşıyor.'),
      didYouKnow: tx('Güney Yarımküre’nin pek çok kültürü onu gökyüzünde bir hayvan olarak gördü: İnkalar için bir kuşun, Aborjinler için bir emunun başıydı.'),
    },
  },
];

/** Sgr A* card. */
export const SGR_A_FACTS: Facts = {
  type: tx('Süper kütleli kara delik'),
  stats: [
    [tx('Kütle'), tx('4,3 milyon Güneş')],
    [tx('Olay ufku çapı'), '~25 milyon km'],
    [tx('İlk görüntü'), tx('2022, Olay Ufku Teleskobu')],
  ],
  text: tx('Galaksimizin merkezindeki kara delik. Çevresindeki S yıldızları onu birkaç on yılda bir dolanıyor; yörüngeleri kütlesini ölçmemizi sağladı (Nobel 2020). Yakından bak: ışığı büküp arkasındakileri halkaya çeviriyor.'),
  didYouKnow: tx('S2 yıldızı kara deliğe en yakın geçişinde ışık hızının %2,5\'iyle hareket eder.'),
};

/** Galaxy facts for the "Samanyolu" card. */
export const MILKY_WAY_FACTS: Facts = {
  type: tx('Çubuklu sarmal gökada'),
  stats: [
    [tx('Çap'), tx('~100.000 ışık yılı')],
    [tx('Yıldız'), tx('100–400 milyar')],
    [tx('Yaş'), tx('~13,6 milyar yıl')],
    [tx('Kütle'), tx('~1,5 trilyon Güneş (karanlık madde dahil)')],
    [tx("Güneş'in turu"), tx('~230 milyon yıl')],
  ],
  text: tx("Güneş, merkezden 26.700 ışık yılı uzakta, küçük Orion Kolu'nda. Merkezde 4 milyon Güneş kütleli Sgr A* kara deliği var. Galaksimiz önümüzdeki on milyar yılda yarı yarıya olasılıkla Andromeda ile birleşecek."),
  didYouKnow: tx('Galaksideki tozun ardında kalan uzak yarısını hiç doğrudan göremiyoruz.'),
};

