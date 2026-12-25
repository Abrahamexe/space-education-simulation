/**
 * Famous objects beyond the Milky Way, placed in the galaxy scene (pc) at
 * their true sky positions and distances. Nearby galaxies use measured
 * distances (Cepheids, TRGB, masers); for the far ones (z > 0.05) the
 * position is the comoving distance in flat ΛCDM (Planck 2018: H0 = 67.66,
 * Ωm = 0.311) and the cards also give the light-travel time.
 *
 * Pictures: NASA/ESA/CSA Hubble and Webb (public domain), ESA/Hubble and
 * ESO (CC BY 4.0), two amateur mosaics (CC BY 2.0 / 4.0), all from
 * Wikimedia Commons (scripts/fetch-extragalactic.mjs, docs/CREDITS.md).
 * Sizes on screen follow each galaxy's published diameter; orientation
 * (inclination, major axis) the published values, measured on the picture.
 *
 * Black holes are ray-traced like Sgr A* (the "Interstellar" view), with
 * the jets their galaxies are known for.
 */
import type { DepthSpec, Facts, NebulaDef } from './deepsky';
import { LANIAKEA_GALAXIES } from './laniakea.ts';
import { tx } from '../i18n/core.ts';

type RGB = readonly [number, number, number];

/** A relativistic jet pair along the black hole's spin axis. */
export interface JetDef {
  /** Approaching jet in the picture: angle CCW from +x (y up), degrees. */
  angleDeg: number;
  /** Angle between the jet and our line of sight, degrees. */
  losDeg: number;
  /** True (deprojected) length, pc. */
  lengthPc: number;
  /** Half opening angle far out, degrees. */
  openingDeg: number;
  color: RGB;
  intensity: number;
  /** Counter-jet brightness relative to the approaching one (Doppler dimming). */
  counter: number;
}

export interface HoleDef {
  name: string;
  /** Menu label. */
  short: string;
  massSun: number;
  /** Disc look: 'film' (warm, Interstellar) or 'quasar' (hotter, bluer, brighter). */
  look: 'film' | 'quasar';
  facts: Facts;
  jet?: JetDef;
  /** A quasar outshines its galaxy: a bright point seen from far away. */
  beacon?: { color: RGB; intensity: number };
}

/** Old stars of an elliptical / bulge, and its globular clusters. */
export interface HaloDef {
  scalePc: number;
  stars: number;
  color: RGB;
  /** Axis ratio along the line of sight (1 = round). */
  flatten?: number;
  globulars?: number;
  globularScalePc?: number;
  /** Its stars stand apart: drawn one by one, not as soft light. */
  resolved?: true;
}

/** An elliptical galaxy's measured light (objects/StellarBody.ts). */
export interface StellarDef {
  /** Effective radius: half the light falls within it. */
  rePc: number;
  /** Shape on the sky: minor over major axis, and the major axis' position angle (north through east). */
  axisRatio: number;
  paDeg: number;
  color: RGB;
  brightness: number;
  /** Its brightest globular clusters, as points. */
  clusters: number;
  /** A disc of dust in it: position angle, inclination (90 = edge-on), radius. */
  dust?: { paDeg: number; incDeg: number; radiusPc: number };
}

export interface ExtraDef {
  id: string;
  name: string;
  short: string;
  /** Menu group: a galaxy, or a black hole on its own (no picture). */
  category: 'galaxy' | 'blackhole';
  /** Sub-group in the "Samanyolu dışında" menu (galaxies). */
  menu?: 'galaxy' | 'virgo' | 'interacting' | 'cluster' | 'deep';
  ra: number;
  dec: number;
  distPc: number;
  framePc: number;
  facts: Facts;
  image?: {
    file: string;
    /** The picture for the sky from the ground, where it is another one. */
    skyFile?: string;
    aspect: number;
    widthPc: number;
    anchor: readonly [number, number];
    /** Its turn and true width on the sky (NebulaDef.onSky). */
    onSky?: NebulaDef['onSky'];
    stagedWidthPc?: number;
    depth: DepthSpec;
    brightness: number;
    /** With `stellar`: what the picture is for (NebulaDef.bodyApart). */
    use?: 'front' | 'light';
  };
  /** How it looks from the ground: size (arcmin), position angle, visual magnitude. */
  sky?: { maj: number; min: number; pa: number; mag: number };
  hole?: HoleDef;
  halo?: HaloDef;
  stellar?: StellarDef;
  /** Large faint glow (e.g. the Lyman-alpha nebula round TON 618). */
  nebula?: { color: RGB; radiusPc: number; intensity: number };
}

const WARM: RGB = [1.0, 0.86, 0.66];
const JET_BLUE: RGB = [0.62, 0.78, 1.0];

export const EXTRAGALACTIC: readonly ExtraDef[] = [
  // ---- Local Group ---------------------------------------------------------------------------
  {
    id: 'm31',
    name: tx('Andromeda Galaksisi (M31)'),
    short: 'Andromeda (M31)',
    category: 'galaxy',
    ra: 10.6847,
    dec: 41.269,
    distPc: 765_000,
    framePc: 58_000,
    image: { file: 'm31', aspect: 3000 / 1971, widthPc: 50_000, anchor: [0.51, 0.5], onSky: [160.5, 1.19, -0.006, -0.012], depth: { model: 'disc', incDeg: 77, majorDeg: -36, bulge: 0.035, thick: 0.005, extent: 0.4 }, brightness: 1.1 },
    hole: {
      name: tx('M31* kara deliği'),
      short: 'M31* (Andromeda)',
      massSun: 1.4e8,
      look: 'film',
      facts: {
        type: tx('Süper kütleli kara delik'),
        stats: [
          [tx('Kütle'), tx('~140 milyon Güneş (Bender ve ark. 2005)')],
          [tx("Sgr A*'ya göre"), tx('~35 kat ağır')],
        ],
        text: tx("Andromeda'nın çekirdeğindeki kara delik. Çevresinde çift görünümlü bir yıldız diski dolanıyor: diskteki yıldızların yörüngeleri kara deliğin kütlesini ele veriyor."),
      },
    },
    facts: {
      type: tx('Sarmal galaksi · Yerel Grup'),
      stats: [
        [tx('Çap'), tx('~150.000 ışık yılı')],
        [tx('Yıldız'), '~1 trilyon'],
        [tx('Yaklaşma hızı'), '110 km/s'],
      ],
      text: tx("Çıplak gözle görülebilen en uzak cisim ve en yakın büyük komşumuz. Samanyolu'na saniyede 110 km hızla yaklaşıyor; on milyar yıl içinde birleşip tek bir galaksi olma olasılıkları yarı yarıya. Gördüğün ışık 2,5 milyon yıl önce yola çıktı."),
      didYouKnow: tx("Gökyüzünde dolunayın altı katı genişliğinde; yalnızca çok sönük olduğu için çıplak gözle küçük bir leke gibi görünür."),
    },
  },
  {
    id: 'm33',
    name: tx('Üçgen Galaksisi (M33)'),
    short: tx('Üçgen (M33)'),
    category: 'galaxy',
    ra: 23.4621,
    dec: 30.6599,
    distPc: 840_000,
    framePc: 21_000,
    // ESO/VST (eso1424a): the field is 66.7' wide.
    image: { file: 'm33', aspect: 4096 / 3435, widthPc: 16_300, anchor: [0.51, 0.503], onSky: [-90, 1.01, -0.007, -0.002], depth: { model: 'disc', incDeg: 55, majorDeg: 22, bulge: 0.015, thick: 0.006, extent: 0.43 }, brightness: 1.2 },
    facts: {
      type: tx('Sarmal galaksi · Yerel Grup'),
      stats: [
        [tx('Çap'), tx('~60.000 ışık yılı')],
        [tx('Yıldız'), '~40 milyar'],
        [tx('Uzaklık'), tx('2,7 milyon ışık yılı')],
      ],
      text: tx("Yerel Grup'un üçüncü büyük galaksisi. Merkezinde belirgin bir şişkinlik ve büyük bir kara delik yok; bol miktarda yıldız doğum bölgesi var (en büyüğü NGC 604)."),
      didYouKnow: tx('Çok karanlık bir gökyüzünde çıplak gözle görülebilen en uzak cisim olabilir.'),
    },
  },

  // ---- Famous galaxies -----------------------------------------------------------------------
  {
    id: 'm51',
    name: tx('Girdap Galaksisi (M51)'),
    short: tx('Girdap (M51)'),
    category: 'galaxy',
    ra: 202.4696,
    dec: 47.1952,
    distPc: 8_580_000,
    framePc: 40_000,
    image: { file: 'm51', aspect: 3840 / 2665, widthPc: 35_000, anchor: [0.38, 0.46], onSky: [92, 0.67, -0.013, -0.006], depth: { model: 'disc', incDeg: 22, majorDeg: 0, bulge: 0.03, thick: 0.006, extent: 0.33 }, brightness: 1.0 },
    facts: {
      type: tx('Etkileşen sarmal galaksi'),
      stats: [
        [tx('Çap'), tx('~76.000 ışık yılı')],
        [tx('Uzaklık'), tx('~28 milyon ışık yılı')],
        [tx('Eşi'), 'NGC 5195'],
      ],
      text: tx("Sarmal kollar fikrinin doğduğu galaksi: 1845'te Lord Rosse çizdi. Küçük eşi NGC 5195'in kütle çekimi kolları sıkıştırıp parlak, pembe yıldız doğum bölgeleri yakıyor."),
      didYouKnow: tx('İki galaksi yüz milyonlarca yıldır birbirinin içinden geçiyor.'),
    },
  },
  {
    id: 'm101',
    name: tx('Fırıldak Galaksisi (M101)'),
    short: tx('Fırıldak (M101)'),
    category: 'galaxy',
    ra: 210.8023,
    dec: 54.349,
    distPc: 6_400_000,
    framePc: 58_000,
    image: { file: 'm101', aspect: 3840 / 3002, widthPc: 52_000, anchor: [0.49, 0.5], onSky: [3.5, 0.47, -0.004, 0.002], depth: { model: 'disc', incDeg: 18, majorDeg: 0, bulge: 0.02, thick: 0.005, extent: 0.5 }, brightness: 1.0 },
    facts: {
      type: tx('Büyük tasarım sarmal galaksi'),
      stats: [
        [tx('Çap'), tx('~170.000 ışık yılı')],
        [tx('Uzaklık'), tx('~21 milyon ışık yılı')],
        [tx('Yıldız'), '~1 trilyon'],
      ],
      text: tx("Samanyolu'nun neredeyse iki katı büyüklüğünde, tam yüzden görünen bir sarmal. Hubble'ın birleştirdiği 51 kareden oluşan bu görüntü, bir sarmal galaksinin şimdiye kadarki en ayrıntılı portrelerinden."),
      didYouKnow: tx("2023'te bu galakside patlayan SN 2023ixf son on yılın en yakın süpernovasıydı."),
    },
  },
  {
    id: 'm104',
    name: tx('Sombrero Galaksisi (M104)'),
    short: 'Sombrero (M104)',
    category: 'galaxy',
    ra: 189.9976,
    dec: -11.6231,
    distPc: 9_550_000,
    framePc: 24_000,
    image: { file: 'm104', aspect: 3840 / 2152, widthPc: 21_000, anchor: [0.5, 0.5], onSky: [5, 1.26, 0.002, 0.002], depth: { model: 'edge', majorDeg: -3, length: 0.36, bulge: 0.14 }, brightness: 0.72 },
    halo: { scalePc: 1400, stars: 30_000, color: WARM, flatten: 0.7, globulars: 2000, globularScalePc: 6000 },
    hole: {
      name: tx('Sombrero kara deliği'),
      short: 'Sombrero* (M104)',
      massSun: 6.6e8,
      look: 'film',
      facts: {
        type: tx('Süper kütleli kara delik'),
        stats: [[tx('Kütle'), tx('~660 milyon Güneş (Kormendy ve ark. 1996, 2013)')]],
        text: tx("Sombrero'nun parlak çekirdeğindeki kara delik; yakın galaksilerde bilinen en ağırlarından."),
      },
    },
    facts: {
      type: tx('Sarmal galaksi, kenardan'),
      stats: [
        [tx('Çap'), tx('~50.000 ışık yılı')],
        [tx('Uzaklık'), tx('~31 milyon ışık yılı')],
        [tx('Küresel küme'), '~2.000'],
      ],
      text: tx('Kenardan gördüğümüz için bir şapkaya benziyor: parlak, şişkin bir merkez ve onu çevreleyen koyu toz şeridi. Çevresinde Samanyolu’ndakinin on katı küresel küme var.'),
      didYouKnow: tx("Webb'in kızılötesi görüntüsünde toz halkası pürüzsüz değil, topak topak görünüyor."),
    },
  },
  {
    id: 'm87',
    name: 'M87 (Virgo A)',
    short: 'M87',
    category: 'galaxy',
    menu: 'virgo',
    ra: 187.7059,
    dec: 12.3911,
    distPc: 16_400_000,
    framePc: 12_000,
    // The jet alone: the galaxy's light is taken out of the picture (scripts/build-m87-jet.mjs).
    image: { file: 'm87jet', skyFile: 'm87', aspect: 1222 / 1276, widthPc: 2200, anchor: [0.175, 0.18], depth: { model: 'ellipsoid', radius: 0.55, depth: 0.6, extent: 0.9 }, brightness: 2.2, use: 'light' },
    // Effective radius 81" (Cappellari et al. 2011), flattening and tilt inside 2' (Kormendy et al. 2009).
    stellar: { rePc: 6400, axisRatio: 0.88, paDeg: 155, color: [1, 0.8, 0.56], brightness: 0.3, clusters: 1800 },
    hole: {
      name: tx('M87* kara deliği'),
      short: tx('M87* (ilk fotoğraflanan)'),
      massSun: 6.5e9,
      look: 'film',
      jet: { angleDeg: -43, losDeg: 17, lengthPc: 5100, openingDeg: 2.5, color: JET_BLUE, intensity: 0.7, counter: 0.03 },
      facts: {
        type: tx('Süper kütleli kara delik'),
        stats: [
          [tx('Kütle'), tx('6,5 milyar Güneş')],
          [tx('Olay ufku çapı'), tx('~40 milyar km (Güneş Sistemi kadar)')],
          [tx('İlk görüntü'), tx('2019, Olay Ufku Teleskobu')],
        ],
        text: tx("Fotoğrafı çekilen ilk kara delik. Dönerken çevresindeki manyetik alanları burup ışık hızına yakın bir plazma jeti fırlatıyor: jet 5.000 ışık yılı boyunca galaksiden dışarı uzanıyor."),
        didYouKnow: tx("2019'daki görüntü için Dünya'nın dört bir yanındaki radyo teleskopları birleşip Dünya büyüklüğünde tek bir teleskop gibi çalıştı."),
      },
    },
    facts: {
      type: tx('Dev eliptik galaksi · Başak Kümesi'),
      stats: [
        [tx('Kütle'), tx('~2,4 trilyon Güneş')],
        [tx('Küresel küme'), '~12.000'],
        [tx('Uzaklık'), tx('~53 milyon ışık yılı')],
      ],
      text: tx("Başak Galaksi Kümesi'nin merkezindeki dev eliptik galaksi. Merkezindeki kara delikten çıkan mavi jet Hubble görüntüsünde açıkça seçiliyor.") + ' ' + tx('Galaksinin gövdesi ölçülmüş ışık dağılımından çizildi; bize doğru derinliği ve kümelerin yerleri tahminîdir.'),
    },
  },
  {
    id: 'cena',
    name: tx('Erboğa A (Centaurus A, NGC 5128)'),
    short: tx('Erboğa A'),
    category: 'galaxy',
    ra: 201.3651,
    dec: -43.0191,
    distPc: 3_800_000,
    framePc: 40_000,
    image: { file: 'cena', aspect: 2808 / 2957, widthPc: 36_000, anchor: [0.51, 0.51], onSky: [0, 0.7, 0.003, -0.007], depth: { model: 'ellipsoid', radius: 0.2, depth: 0.8, extent: 0.42 }, brightness: 1.0, use: 'front' },
    // Effective radius 305" and axis ratio (Dufour et al. 1979); warped dust disc (Quillen et al. 2006).
    stellar: { rePc: 5600, axisRatio: 0.93, paDeg: 35, color: [1, 0.86, 0.7], brightness: 0.85, clusters: 900, dust: { paDeg: 122, incDeg: 75, radiusPc: 6500 } },
    hole: {
      name: tx('Erboğa A kara deliği'),
      short: tx('Erboğa A*'),
      massSun: 5.5e7,
      look: 'film',
      jet: { angleDeg: 130, losDeg: 50, lengthPc: 8000, openingDeg: 4, color: [1.0, 0.7, 0.4], intensity: 0.6, counter: 0.35 },
      facts: {
        type: tx('Süper kütleli kara delik'),
        stats: [
          [tx('Kütle'), tx('~55 milyon Güneş')],
          ['Jet', tx('ışık hızının ~%50’si')],
        ],
        text: tx('En yakın etkin galaksi çekirdeği. İki yöne fırlattığı jetler galaksinin çok dışına, milyonlarca ışık yılı uzunluğunda radyo loblarına kadar uzanıyor.'),
      },
    },
    facts: {
      type: tx('Eliptik galaksi + yutulmuş sarmal (radyo galaksisi)'),
      stats: [
        [tx('Uzaklık'), tx('~12 milyon ışık yılı')],
        [tx('Radyo lobları'), tx('~1 milyon ışık yılı')],
      ],
      text: tx('Dev bir eliptik galaksinin ortasında, yuttuğu sarmal galaksinin tozlu kalıntısı. Turuncu: soğuk toz ve jetler (APEX), mavi: X ışınında parlayan sıcak gaz (Chandra).') + ' ' + tx('Yandan görünen gövde ölçülmüş ışık dağılımından ve eğrilmiş toz diskinden çizildi; derinliği ve bulutların yerleri tahminîdir.'),
      didYouKnow: tx('Gökyüzündeki en parlak radyo kaynaklarından; yalnızca radyo loblarının boyu dolunayın 20 katı.'),
    },
  },
  {
    id: 'm82',
    name: tx('Puro Galaksisi (M82)'),
    short: tx('Puro (M82)'),
    category: 'galaxy',
    ra: 148.9696,
    dec: 69.6797,
    distPc: 3_600_000,
    framePc: 16_000,
    image: { file: 'm82', aspect: 3840 / 2991, widthPc: 14_000, anchor: [0.49, 0.5], onSky: [-50, 0.58], depth: { model: 'edge', majorDeg: 21, length: 0.42, bulge: 0.05 }, brightness: 1.0 },
    facts: {
      type: tx('Yıldız patlaması galaksisi'),
      stats: [
        [tx('Uzaklık'), tx('~12 milyon ışık yılı')],
        [tx('Yıldız oluşumu'), tx("Samanyolu'nun ~10 katı")],
      ],
      text: tx("Komşusu M81'in kütle çekimiyle sarsılan galaksi çılgınca yıldız üretiyor. Patlayan yıldızların rüzgârı, kırmızı hidrojen lifleri hâlinde galaksinin iki yanından dışarı fışkırıyor."),
      didYouKnow: tx('2014’te bu galakside patlayan SN 2014J, son on yılların en yakın Ia tipi süpernovasıydı.'),
    },
  },
  {
    id: 'ngc1300',
    name: 'NGC 1300',
    short: tx('NGC 1300 (çubuklu)'),
    category: 'galaxy',
    ra: 49.9208,
    dec: -19.4111,
    distPc: 18_700_000,
    framePc: 40_000,
    image: { file: 'ngc1300', aspect: 3840 / 2191, widthPc: 36_000, anchor: [0.49, 0.48], onSky: [31, 0.85], depth: { model: 'disc', incDeg: 45, majorDeg: -5, bulge: 0.04, thick: 0.006, extent: 0.5 }, brightness: 1.0 },
    facts: {
      type: tx('Çubuklu sarmal galaksi'),
      stats: [
        [tx('Çap'), tx('~110.000 ışık yılı')],
        [tx('Uzaklık'), tx('~61 milyon ışık yılı')],
      ],
      text: tx('Çubuklu sarmalların ders kitabı örneği. Merkezdeki yıldız çubuğu gazı içeriye taşıyor; Samanyolu da buna benzer bir çubuklu sarmal.'),
    },
  },
  {
    id: 'antennae',
    name: tx('Antenler (NGC 4038/4039)'),
    short: tx('Antenler'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 180.4708,
    dec: -18.8722,
    distPc: 22_000_000,
    framePc: 56_000,
    image: { file: 'antennae', aspect: 3915 / 3885, widthPc: 55_000, anchor: [0.5, 0.5], onSky: [52, 0.67, 0.05, -0.119], depth: { model: 'flat', depth: 0.05 }, brightness: 1.0 },
    facts: {
      type: tx('Çarpışan iki galaksi'),
      stats: [
        [tx('Uzaklık'), tx('~72 milyon ışık yılı')],
        [tx('Çarpışma başlangıcı'), tx('~600 milyon yıl önce')],
      ],
      text: tx('İki sarmal galaksi çarpışıyor. Sıkışan gaz bulutlarında milyarlarca yeni yıldız doğuyor (pembe). Galaksilerin arkasından uzanan uzun gelgit kuyrukları onlara adını verdi.'),
      didYouKnow: tx('Samanyolu ile Andromeda da birkaç milyar yıl sonra buna benzeyebilir.'),
    },
  },
  {
    id: 'stephan',
    name: tx('Stephan Beşlisi'),
    short: tx('Stephan Beşlisi'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 339.0142,
    dec: 33.96,
    distPc: 89_000_000,
    framePc: 150_000,
    image: { file: 'stephan', aspect: 3840 / 3682, widthPc: 160_000, anchor: [0.5, 0.5], onSky: [62, 1, 0.131, 0.006], depth: { model: 'flat', depth: 0.08 }, brightness: 1.0 },
    facts: {
      type: tx('Sıkı galaksi grubu'),
      stats: [
        [tx('Uzaklık'), tx('~290 milyon ışık yılı')],
        [tx('Görüntü'), tx('Webb, 2022 (ilk görüntüler)')],
      ],
      text: tx("Dört galaksi birbirinin çevresinde dans ediyor; aralarından geçen galaksinin yarattığı şok dalgası gazı ısıtıyor. Beşinci galaksi (sol üstteki, NGC 7320) aslında çok daha yakında, yalnızca aynı doğrultuda."),
      didYouKnow: tx("Webb'in ilk görüntülerinden; 150 milyon pikselden oluşan bir mozaik."),
    },
  },
  {
    id: 'cartwheel',
    name: tx('Araba Tekerleği Galaksisi'),
    short: tx('Araba Tekerleği'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 9.4213,
    dec: -33.7164,
    // cz / H0 like its neighbours on the map (z = 0.0298, H0 = 70); older texts give 500 million light-years.
    distPc: 128_000_000,
    framePc: 84_000,
    image: { file: 'cartwheel', aspect: 3840 / 3534, widthPc: 79_500, anchor: [0.58, 0.55], onSky: [-27.5, 1.19, 0.04, 0], depth: { model: 'disc', incDeg: 32, majorDeg: 90, bulge: 0.03, thick: 0.008, extent: 0.27 }, brightness: 1.0 },
    facts: {
      type: tx('Halka galaksi'),
      stats: [
        [tx('Çap'), tx('~120.000 ışık yılı')],
        [tx('Uzaklık'), tx('~420 milyon ışık yılı')],
      ],
      text: tx('Küçük bir galaksi bu sarmalın tam ortasından geçti; suya atılan taşın halkaları gibi, yıldız oluşumu dalgası dışarıya doğru yayıldı. Dış halka yeni yıldızlarla, iç halka sıcak tozla parlıyor.'),
      didYouKnow: tx('Yaklaşık 400 milyon yıl önceki çarpışmanın izleri hâlâ genişliyor.'),
    },
  },
  {
    id: 'hoag',
    name: tx('Hoag Nesnesi'),
    short: tx('Hoag Nesnesi'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 229.3167,
    dec: 21.5856,
    distPc: 183_000_000,
    framePc: 48_000,
    image: { file: 'hoag', aspect: 1521 / 1489, widthPc: 44_000, anchor: [0.52, 0.49], depth: { model: 'disc', incDeg: 15, majorDeg: 0, bulge: 0.07, thick: 0.01, extent: 0.38 }, brightness: 1.0 },
    facts: {
      type: tx('Halka galaksi (kökeni bilinmiyor)'),
      stats: [
        [tx('Çap'), tx('~100.000 ışık yılı')],
        [tx('Uzaklık'), tx('~600 milyon ışık yılı')],
      ],
      text: tx('Sarı, yaşlı yıldızlardan bir çekirdek ve onu çevreleyen kusursuz mavi bir halka; aradaki boşlukta neredeyse hiç yıldız yok. Nasıl oluştuğu hâlâ çözülemedi.'),
      didYouKnow: tx('Halkanın arasından, çok daha uzaktaki benzer bir halka galaksi görünüyor.'),
    },
  },

  // ---- Quasars and the largest black holes ----------------------------------------------------
  {
    id: 'q3c273',
    name: tx('3C 273 kuasarı'),
    short: tx('3C 273 (ilk kuasar)'),
    category: 'galaxy',
    menu: 'deep',
    ra: 187.2779,
    dec: 2.0524,
    distPc: 673_600_000,
    framePc: 160_000,
    image: { file: 'q3c273', aspect: 1280 / 1264, widthPc: 180_000, anchor: [0.5, 0.5], depth: { model: 'flat', depth: 0.03 }, brightness: 0.8 },
    hole: {
      name: tx('3C 273 kara deliği'),
      short: tx('3C 273 kuasarı'),
      massSun: 2.6e8,
      look: 'quasar',
      jet: { angleDeg: 149, losDeg: 10, lengthPc: 290_000, openingDeg: 1.2, color: JET_BLUE, intensity: 0.6, counter: 0.01 },
      beacon: { color: [0.8, 0.88, 1.0], intensity: 3 },
      facts: {
        type: tx('Kuasar (beslenen süper kütleli kara delik)'),
        stats: [
          [tx('Kütle'), tx('~260 milyon Güneş (GRAVITY 2018)')],
          [tx('Parlaklık'), tx("Güneş'in ~4 trilyon katı")],
        ],
        text: tx('Tanımlanan ilk kuasar (1963). Kara deliğe düşen gaz öyle ısınıyor ki çekirdek, yüzlerce milyar yıldızlı galaksisinin tamamından yüz kat parlak.'),
      },
    },
    facts: {
      type: tx('Kuasar ve galaksisi'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('2 milyar yıl önce')],
        [tx('Bugünkü uzaklık'), tx('~2,2 milyar ışık yılı')],
        ['Jet', tx('~200.000 ışık yılı')],
      ],
      text: tx('Gökyüzündeki en parlak kuasar; küçük bir teleskopla bile görülebilir. Sol üstteki çizgi, çekirdekten fırlayan dev jet.'),
      didYouKnow: tx("Uzaklığı ölçüldüğünde, bu kadar uzaktan bu kadar parlak görünen bir şeyin ne olabileceği yıllarca tartışıldı."),
    },
  },
  {
    id: 'smacs',
    name: tx("Webb'in İlk Derin Alanı (SMACS 0723)"),
    short: tx('Webb Derin Alanı'),
    category: 'galaxy',
    menu: 'deep',
    ra: 110.8375,
    dec: -73.4547,
    distPc: 1_564_000_000,
    framePc: 820_000,
    image: { file: 'smacs', aspect: 3840 / 3919, widthPc: 790_000, anchor: [0.5, 0.5], onSky: [-35, 1.3, 0.099, 0.029], depth: { model: 'flat', depth: 0.1 }, brightness: 1.0 },
    facts: {
      type: tx('Galaksi kümesi ve kütle çekimsel mercek'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('4,6 milyar yıl önce (küme)')],
        [tx('Bugünkü uzaklık'), tx('~5,1 milyar ışık yılı')],
        [tx('Gökyüzündeki boyutu'), tx('kol boyunda tutulan bir kum tanesi')],
      ],
      text: tx("Webb'in yayımlanan ilk görüntüsü. Önde bir galaksi kümesi; kütlesi arkadaki galaksilerin ışığını büküp büyütüyor. Kavisli kırmızı çizgiler, 13 milyar yıl önceki galaksilerin gerildiği görüntüleri. Sivri ışınlı yıldızlar Samanyolu'ndan."),
      didYouKnow: tx('Bu kadarcık bir alanda binlerce galaksi var; tüm gökyüzünde yüz milyarlarca.'),
    },
  },
  // ---- 2026-12-03 additions (ESA/Hubble, CC BY 4.0). Picture widths are approximate. -------------
  {
    id: 'tadpole',
    name: tx('İribaş Galaksisi (UGC 10214)'),
    short: tx('İribaş Galaksisi'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 241.5486,
    dec: 55.4253,
    distPc: 129_000_000,
    framePc: 150_000,
    image: { file: 'tadpole', aspect: 4096 / 3568, widthPc: 140_000, anchor: [0.5, 0.5], onSky: [-144.5, 0.97, -0.019, 0.088], depth: { model: 'flat', depth: 0.05 }, brightness: 1.0 },
    facts: {
      type: tx('Gelgit kuyruklu sarmal galaksi'),
      stats: [
        [tx('Kuyruk uzunluğu'), tx('~280.000 ışık yılı')],
        [tx('Görüntü'), tx('Hubble ACS, 2002')],
      ],
      text: tx('Yanından geçen küçük bir galaksinin çekimi, yıldızları ve gazı uzun bir kuyruk hâlinde dışarı çekmiş; galaksi iribaşa benzemiş. Kuyruktaki mavi düğümler bu karşılaşmada doğan genç yıldız kümeleri.'),
      didYouKnow: tx('Arkadaki binlerce soluk leke de galaksi; görüntü aynı zamanda bir derin alan.'),
    },
  },
  {
    id: 'mice',
    name: tx('Fareler (NGC 4676)'),
    short: tx('Fareler'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 191.5429,
    dec: 30.7286,
    distPc: 92_000_000,
    framePc: 85_000,
    image: { file: 'mice', aspect: 3857 / 2893, widthPc: 80_000, anchor: [0.5, 0.5], onSky: [65, 1.08, -0.006, -0.019], depth: { model: 'flat', depth: 0.05 }, brightness: 1.0 },
    facts: {
      type: tx('Birleşmekte olan iki galaksi'),
      stats: [
        [tx('Gelecekte'), tx('tek bir eliptik galaksi')],
        [tx('Görüntü'), tx('Hubble ACS, 2002')],
      ],
      text: tx('Birbirine dolanan iki sarmal galaksi; gelgit kuvvetleri arkalarından fare kuyruklarına benzeyen yıldız akıntıları çekiyor. Sonunda tek bir eliptik galaksiye dönüşecekler.'),
      didYouKnow: tx('Hubble’ın ACS kamerasının yayımlanan ilk görüntülerinden biri.'),
    },
  },
  {
    id: 'arp220',
    name: 'Arp 220',
    short: 'Arp 220',
    category: 'galaxy',
    menu: 'interacting',
    ra: 233.7383,
    dec: 23.5032,
    distPc: 77_000_000,
    framePc: 38_000,
    image: { file: 'arp220', aspect: 1, widthPc: 35_000, anchor: [0.5, 0.5], onSky: [-57.5, 1.5, -0.006, -0.038], depth: { model: 'flat', depth: 0.06 }, brightness: 1.0 },
    facts: {
      type: tx('Birleşme sonrası yıldız patlaması galaksisi'),
      stats: [
        [tx('Yıldız oluşumu'), tx('Samanyolu’nun ~100 katı')],
        [tx('Çekirdekler arası'), tx('~1.000 ışık yılı')],
      ],
      text: tx('İki galaksinin çarpışmasıyla oluşmuş, tozla kaplı bir yıldız fabrikası. Görünür ışıkta sönük, kızılötesinde ise yakındaki en parlak galaksilerden biri. Merkezinde birbirine yaklaşık bin ışık yılı uzaklıkta iki çekirdek var.'),
      didYouKnow: tx('Çok parlak kızılötesi galaksilerin bize en yakın örneği.'),
    },
  },
  {
    id: 'abell2744',
    name: tx('Pandora Kümesi (Abell 2744)'),
    short: tx('Pandora Kümesi'),
    category: 'galaxy',
    menu: 'cluster',
    ra: 3.5862,
    dec: -30.4002,
    distPc: 1_240_000_000,
    framePc: 900_000,
    image: { file: 'abell2744', aspect: 3672 / 4096, widthPc: 860_000, anchor: [0.5, 0.5], onSky: [8, 0.82, -0.021, 0.097], depth: { model: 'flat', depth: 0.1 }, brightness: 1.0 },
    facts: {
      type: tx('Birleşen galaksi kümeleri ve kütle çekimsel mercek'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~3,5 milyar yıl önce')],
        [tx('Görüntü'), tx('Hubble Frontier Fields, 2014')],
      ],
      text: tx('En az dört galaksi kümesinin çarpışmasıyla oluşmuş dev bir küme; bu yüzden Pandora’nın kutusu adını aldı. Kütlesinin çoğu karanlık madde; arkasındaki çok uzak galaksilerin ışığını büküp büyütüyor.'),
      didYouKnow: tx('Webb, bu kümenin büyüteci sayesinde Büyük Patlama’dan birkaç yüz milyon yıl sonraki galaksileri buldu.'),
    },
  },
  {
    id: 'abell370',
    name: 'Abell 370',
    short: 'Abell 370',
    category: 'galaxy',
    menu: 'cluster',
    ra: 39.9713,
    dec: -1.5822,
    distPc: 1_480_000_000,
    framePc: 1_080_000,
    image: { file: 'abell370', aspect: 3681 / 4096, widthPc: 1_030_000, anchor: [0.5, 0.5], onSky: [28, 0.87, 0.027, 0.136], depth: { model: 'flat', depth: 0.1 }, brightness: 1.0 },
    facts: {
      type: tx('Galaksi kümesi ve kütle çekimsel mercek'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~4 milyar yıl önce')],
        [tx('Görüntü'), tx('Hubble Frontier Fields, 2017')],
      ],
      text: tx('Yüzlerce galaksiden oluşan bir küme. Arkadaki galaksilerin bükülmüş, kavis gibi uzamış görüntüleri her yerde; en büyüğüne şeklinden ötürü "Ejderha" deniyor.'),
      didYouKnow: tx('Bir kümenin arkasındaki galaksiyi yay biçiminde büktüğü ilk kez 1980’lerde bu kümede fark edildi.'),
    },
  },
  {
    id: 'horseshoe',
    name: tx('Kozmik At Nalı'),
    short: tx('Kozmik At Nalı'),
    category: 'galaxy',
    menu: 'deep',
    ra: 177.1375,
    dec: 19.5011,
    distPc: 1_700_000_000,
    framePc: 260_000,
    image: { file: 'horseshoe', aspect: 3235 / 2572, widthPc: 250_000, anchor: [0.698, 0.571], depth: { model: 'flat', depth: 0.08 }, brightness: 1.0 },
    facts: {
      type: tx('Einstein halkası'),
      stats: [
        [tx('Mercek galaksi'), tx('~4,5 milyar yıl önceki ışık')],
        [tx('Arkadaki galaksi'), tx('~11 milyar yıl önceki ışık')],
      ],
      text: tx('Dev bir kırmızı galaksi ile çok daha uzaktaki mavi bir galaksi neredeyse tam aynı doğrultuda. Öndekinin çekimi arkadakinin ışığını büküp neredeyse tam bir halkaya, at nalına çeviriyor.'),
      didYouKnow: tx('Einstein böyle halkaları 1936’da öngördü ama hiç gözlenemeyeceğini düşünmüştü.'),
    },
  },
  {
    id: 'holm15a',
    name: tx('Holmberg 15A* kara deliği'),
    short: tx('Holm 15A* (40 milyar M☉)'),
    category: 'blackhole',
    ra: 10.4604,
    dec: -9.3031,
    distPc: 242_700_000,
    framePc: 30_000,
    halo: { scalePc: 9000, stars: 60_000, color: WARM, flatten: 0.8, globulars: 6000, globularScalePc: 40_000 },
    hole: {
      name: 'Holmberg 15A*',
      short: tx('Holm 15A* (40 milyar M☉)'),
      massSun: 4.0e10,
      look: 'film',
      facts: {
        type: tx('Ultra kütleli kara delik'),
        stats: [
          [tx('Kütle'), tx('40 milyar Güneş (Mehrgan ve ark. 2019)')],
          [tx('Olay ufku çapı'), tx("~1.600 AU (Güneş–Neptün uzaklığının 50 katı)")],
          [tx('Galaksi'), tx('Holmberg 15A, Abell 85 kümesinin merkezi')],
        ],
        text: tx('Yıldız hareketlerinden doğrudan ölçülmüş en ağır kara delik. Galaksisinin çekirdeği garip biçimde sönük ve geniş: kara delik, birleşmeler sırasında merkezdeki yıldızları dışarı savurmuş.'),
      },
    },
    facts: {
      type: tx('Ultra kütleli kara delik'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~770 milyon yıl önce')],
        [tx('Bugünkü uzaklık'), tx('~790 milyon ışık yılı')],
      ],
      text: tx('Abell 85 galaksi kümesinin merkezindeki dev eliptik galaksinin kara deliği.'),
    },
  },
  {
    id: 'ton618',
    name: 'TON 618',
    short: tx('TON 618 (66 milyar M☉?)'),
    category: 'blackhole',
    ra: 187.1038,
    dec: 31.4772,
    distPc: 5_615_000_000,
    framePc: 0,
    nebula: { color: [0.55, 0.5, 1.0], radiusPc: 90_000, intensity: 0.35 },
    halo: { scalePc: 4000, stars: 20_000, color: [0.8, 0.85, 1.0], flatten: 0.8 },
    hole: {
      name: 'TON 618',
      short: tx('TON 618 (40,7 milyar M☉)'),
      massSun: 4.07e10,
      look: 'quasar',
      jet: { angleDeg: 60, losDeg: 30, lengthPc: 120_000, openingDeg: 1.5, color: JET_BLUE, intensity: 0.7, counter: 0.08 },
      beacon: { color: [0.75, 0.82, 1.0], intensity: 5 },
      facts: {
        type: tx('Kuasar · bilinen en büyük kara deliklerden'),
        stats: [
          [tx('Kütle'), tx('40,7 milyar Güneş (Ge ve ark. 2019; eski tahmin 66 milyar)')],
          [tx('Olay ufku çapı'), tx('~1.600 AU: Güneş Sistemi bunun içinde kaybolur')],
          [tx('Parlaklık'), tx("Güneş'in ~140 trilyon katı")],
          [tx('Işığın yola çıkışı'), tx('10,8 milyar yıl önce')],
          [tx('Bugünkü uzaklık'), tx('~18 milyar ışık yılı')],
        ],
        text: tx("Evrenin en parlak kuasarlarından. Kara deliğe akan gaz, Samanyolu'nun tamamının 140 katı ışık saçıyor. Çevresinde 300.000 ışık yılı genişliğinde, kuasarın ışığıyla parlayan dev bir hidrojen bulutu (mor) var."),
        didYouKnow: tx("Gördüğün ışık Dünya oluşmadan 6 milyar yıl önce yola çıktı. Evren genişlediği için TON 618 bugün 18 milyar ışık yılı ötede."),
      },
    },
    facts: {
      type: tx('Kuasar'),
      stats: [],
      text: '',
    },
  },
  // ---- 2026-12-07: famous neighbours ---------------------------------------------------------------
  {
    id: 'm81',
    name: tx('Bode Galaksisi (M81)'),
    short: tx('Bode (M81)'),
    category: 'galaxy',
    ra: 148.8882,
    dec: 69.0653,
    distPc: 3_630_000,
    framePc: 40_000,
    // Hubble mosaic (heic0710a), ~30′ across.
    image: { file: 'm81', aspect: 4096 / 2753, widthPc: 32_000, anchor: [0.5, 0.5], onSky: [-117, 0.78], depth: { model: 'disc', incDeg: 59, majorDeg: 12, bulge: 0.05, thick: 0.005, extent: 0.42 }, brightness: 1.0 },
    facts: {
      type: tx('Sarmal galaksi · M81 grubu'),
      stats: [
        [tx('Çap'), tx('~90.000 ışık yılı')],
      ],
      text: tx('Büyük Ayı yönünde, dürbünle bile görülebilen parlak ve düzgün bir sarmal. Yakın komşusu Puro Galaksisi (M82) ile yüz milyonlarca yıl önce yakın geçtiler; bu karşılaşma M82’de yıldız oluşumunu ateşledi, M81’in kollarını belirginleştirdi.'),
      didYouKnow: tx('Adını 1774’te onu bulan Johann Elert Bode’dan alıyor; aynı gece komşusu M82’yi de keşfetti.'),
    },
  },
  {
    id: 'ngc1365',
    name: tx('Büyük Çubuklu Sarmal (NGC 1365)'),
    short: 'NGC 1365',
    category: 'galaxy',
    ra: 53.4016,
    dec: -36.1404,
    distPc: 17_200_000,
    framePc: 34_000,
    // Webb MIRI + NIRCam (PHANGS, weic2403f): the inner galaxy.
    image: { file: 'ngc1365', aspect: 2617 / 2085, widthPc: 30_000, anchor: [0.5, 0.48], depth: { model: 'disc', incDeg: 55, majorDeg: 40, bulge: 0.03, thick: 0.006, extent: 0.5 }, brightness: 1.0 },
    facts: {
      type: tx('Çubuklu sarmal galaksi · Fırın kümesi'),
      stats: [
        [tx('Çap'), tx('~200.000 ışık yılı (Samanyolu’nun iki katı)')],
      ],
      text: tx('Ortasından geçen dev yıldız çubuğuyla bilinen en büyük çubuklu sarmallardan biri. Webb’in kızılötesi gözüyle tozlu kollar turuncu, yaşlı yıldızlar mavi görünüyor; çubuk gazı merkeze taşıyor ve orada yoğun yıldız oluşumunu besliyor.'),
      didYouKnow: tx('Merkezindeki kara delik ışık hızının yaklaşık %84’üyle dönüyor; bu, bir kara deliğin dönüş hızının ölçüldüğü ilk örneklerden.'),
    },
  },
  {
    id: 'malin1',
    name: tx('Malin 1'),
    short: 'Malin 1',
    category: 'galaxy',
    ra: 189.2471,
    dec: 14.3303,
    distPc: 366_000_000,
    framePc: 1_300_000,
    // DESI Legacy Survey DR10 (D. Lang), ~11′ across.
    image: { file: 'malin1', aspect: 1, widthPc: 1_150_000, anchor: [0.5, 0.5], depth: { model: 'disc', incDeg: 38, majorDeg: 0, bulge: 0.02, thick: 0.003, extent: 0.48 }, brightness: 1.3 },
    facts: {
      type: tx('Dev düşük yüzey parlaklıklı sarmal'),
      stats: [
        [tx('Çap'), tx('~650.000 ışık yılı (Samanyolu’nun 6 katından fazla)')],
      ],
      text: tx('Bilinen en büyük disk galaksilerinden biri, ama neredeyse görünmez: dev diski gökyüzünden bile sönük, bu yüzden yalnızca ortadaki parlak çekirdeği kolayca seçilir. Çevresindeki soluk mavi kolları ancak çok derin görüntüler ortaya çıkardı.'),
      didYouKnow: tx('1986’da David Malin, fotoğraf plakalarındaki sönük ayrıntıları güçlendirmek için geliştirdiği bir yöntemle rastlantı sonucu buldu.'),
    },
  },
  {
    id: 'sculptor',
    name: tx('Heykeltıraş Cüce Galaksisi'),
    short: tx('Heykeltıraş Cücesi'),
    category: 'galaxy',
    ra: 15.0392,
    dec: -33.7092,
    distPc: 86_000,
    framePc: 1_200,
    // ESO WFI (eso1007b), ~34′ across.
    image: { file: 'sculptor', aspect: 1, widthPc: 900, anchor: [0.5, 0.52], depth: { model: 'ellipsoid', radius: 0.3, depth: 0.8, extent: 0.48, lumpy: true }, brightness: 1.2 },
    facts: {
      type: tx('Cüce küresel galaksi · Samanyolu’nun uydusu'),
      stats: [
        [tx('Yıldız'), tx('birkaç milyon, çoğu çok yaşlı')],
      ],
      text: tx('Samanyolu’nun çevresinde dolanan, gaz ve tozdan yoksun sönük bir yıldız topluluğu. Yıldızlarının hareketleri, görünür kütlesinin onlarca katı karanlık madde içerdiğini gösteriyor: karanlık maddenin en çok baskın olduğu yerlerden biri.'),
      didYouKnow: tx('1937’de Harlow Shapley’in bulduğu ilk cüce küresel galaksi; o zaman yıldızların bu kadar seyrek dağıldığı bir galaksi şaşırtıcıydı.'),
    },
  },
  // ---- Galaxy clusters -------------------------------------------------------------------------
  {
    id: 'virgo',
    name: tx('Başak Kümesi (Markarian Zinciri)'),
    short: tx('Başak Kümesi'),
    category: 'galaxy',
    menu: 'cluster',
    ra: 186.9,
    dec: 13.1,
    distPc: 16_500_000,
    framePc: 520_000,
    // NOIRLab plate (noao-02346): the core with Markarian's Chain, ~1.4° across.
    image: { file: 'virgo', aspect: 2000 / 2500, widthPc: 400_000, anchor: [0.5, 0.5], onSky: [91, 0.5, 0.18, -0.18], depth: { model: 'flat', depth: 0.12 }, brightness: 1.1 },
    facts: {
      type: tx('Galaksi kümesi · Yerel Üstküme’nin merkezi'),
      stats: [
        [tx('Galaksi'), tx('~1.300–2.000')],
        [tx('Yerel Grup’un ona doğru hızı'), tx('~250 km/s')],
      ],
      text: tx('Bize en yakın büyük galaksi kümesi; Yerel Grup da onun çekimiyle ona doğru çekiliyor. Burada görünen, kümenin kalbindeki Markarian Zinciri: kavis çizen bir galaksi sırası. Kümenin en büyük üyesi, ilk fotoğraflanan kara deliğe ev sahipliği yapan dev eliptik M87.'),
      didYouKnow: tx('Küme gökyüzünde dolunayın 16 katı genişliğe yayılır; buradaki görüntü yalnızca merkezini gösteriyor.'),
    },
  },
  {
    id: 'perseuscl',
    name: tx('Perseus Kümesi (Abell 426)'),
    short: tx('Perseus Kümesi'),
    category: 'galaxy',
    menu: 'cluster',
    ra: 49.9504,
    dec: 41.5117,
    // The same place as the cluster on the map (cz / H0).
    distPc: 76_700_000,
    framePc: 1_200_000,
    // Euclid VIS + NISP (ESA, 2023), ~0.7° across.
    image: { file: 'perseus', aspect: 1, widthPc: 945_000, anchor: [0.5, 0.5], onSky: [-31, 1.04, 0.283, 0.143], depth: { model: 'flat', depth: 0.12 }, brightness: 1.0 },
    facts: {
      type: tx('Galaksi kümesi'),
      stats: [
        [tx('Galaksi'), tx('binlerce; Euclid bu karede 1.000’den fazlasını gördü')],
      ],
      text: tx('Evrendeki en ağır yapılardan biri. Euclid’in tek karesinde kümenin 1.000’den fazla galaksisi ve arkada 100.000’den fazla uzak galaksi seçiliyor. Galaksilerin arasını milyonlarca derecelik, X-ışınında parlayan sıcak gaz dolduruyor.'),
      didYouKnow: tx('Merkezindeki kara delik sıcak gazda ses dalgaları yaratıyor; bu dalgalar orta do notasından 57 oktav pes bir “sese” karşılık geliyor.'),
    },
  },
  {
    id: 'elgordo',
    name: tx('El Gordo (ACT-CL J0102−4915)'),
    short: 'El Gordo',
    category: 'galaxy',
    menu: 'cluster',
    ra: 15.7405,
    dec: -49.2719,
    distPc: 3_060_000_000,
    framePc: 1_800_000,
    // Webb NIRCam (elgordo1), ~3′ across.
    image: { file: 'elgordo', aspect: 1, widthPc: 1_400_000, anchor: [0.5, 0.5], depth: { model: 'flat', depth: 0.1 }, brightness: 1.0 },
    facts: {
      type: tx('Çarpışan dev galaksi kümesi'),
      stats: [
        [tx('Kütle'), tx('~2 milyon milyar Güneş')],
        [tx('Işığın yola çıkışı'), tx('~7,4 milyar yıl önce')],
      ],
      text: tx('“Şişko” anlamına gelen El Gordo, evren henüz yarı yaşındayken bilinen en ağır galaksi kümesi. Aslında çarpışan iki kümeden oluşuyor. Webb görüntüsünde arkadaki galaksilerin ışığı kümenin kütlesiyle bükülüp yaylara dönüşüyor.'),
      didYouKnow: tx('Bu kadar erken bir çağda bu kadar ağır bir kümenin bulunması, yapıların ne hızla büyüdüğünü sınayan bir testtir.'),
    },
  },
  // ---- A collision of neutron stars ---------------------------------------------------------------
  {
    id: 'gw170817',
    name: tx('GW170817 ve NGC 4993'),
    short: 'GW170817',
    category: 'galaxy',
    menu: 'interacting',
    ra: 197.4487,
    dec: -23.3839,
    distPc: 40_000_000,
    framePc: 42_000,
    // Hubble (heic1717c), ~3′ across; the kilonova sat ~10″ north-east of the centre.
    image: { file: 'gw170817', aspect: 1365 / 1458, widthPc: 35_000, anchor: [0.5, 0.5], depth: { model: 'ellipsoid', radius: 0.22, depth: 0.25, extent: 0.48 }, brightness: 1.0, use: 'front' },
    // Effective radius ~16", axis ratio and tilt of NGC 4993 (Palmese et al. 2017; Im et al. 2017), rounded.
    stellar: { rePc: 3200, axisRatio: 0.85, paDeg: 173, color: [1, 0.86, 0.7], brightness: 0.8, clusters: 250 },
    facts: {
      type: tx('Çarpışan nötron yıldızları · kütleçekim dalgası + kilonova'),
      stats: [
        [tx('Tarih'), tx('17 Ağustos 2017')],
        [tx('Gözlem'), tx('LIGO–Virgo ve 70 teleskop')],
      ],
      text: tx('İki nötron yıldızının çarpışması, hem kütleçekim dalgaları hem ışıkla görülen ilk kozmik olay. LIGO ve Virgo uzay-zamandaki titreşimi yakaladı; 1,7 saniye sonra bir gama ışını patlaması geldi ve saatler içinde teleskoplar NGC 4993 galaksisinde yeni bir ışık noktası, bir kilonova buldu.') + ' ' + tx('Galaksinin gövdesi ölçülmüş ışık dağılımından çizildi; bize doğru derinliği ve kümelerin yerleri tahminîdir.'),
      didYouKnow: tx('Kilonovanın ışığı, çarpışmada altın ve platin gibi ağır elementlerin oluştuğunu gösterdi: tahminen Dünya kütlesinin birkaç katı kadar altın.'),
    },
  },
  // ---- Record-breakers ------------------------------------------------------------------------
  {
    id: 'earendel',
    name: tx('Earendel ve Gündoğumu Yayı'),
    short: 'Earendel',
    category: 'galaxy',
    menu: 'deep',
    ra: 24.3549,
    dec: -8.4572,
    distPc: 8_512_000_000,
    framePc: 7_000_000,
    // Hubble (heic2203a): the lensing cluster WHL0137−08 (z = 0.57) with the Sunrise Arc (z = 6.2) along
    // the bottom; placed at the star's own distance, the picture spans its angle there (~2.3′).
    image: { file: 'earendel', aspect: 3286 / 4096, widthPc: 5_700_000, anchor: [0.48, 0.83], depth: { model: 'flat', depth: 0.05 }, brightness: 1.0 },
    facts: {
      type: tx('Tek tek görülebilen en uzak yıldız'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~12,9 milyar yıl önce (z = 6,2)')],
        [tx('Büyütme'), tx('önündeki kümenin merceğiyle binlerce kat')],
      ],
      text: tx('Evren 900 milyon yaşındayken parlayan tek bir yıldız. Normalde bu uzaklıktan bir yıldız asla seçilemez; ama önündeki galaksi kümesi bir mercek gibi davranıp galaksinin ışığını uzun bir yaya (Gündoğumu Yayı) çekiyor ve yıldızın ışığını binlerce kat büyütüyor.'),
      didYouKnow: tx('Adı Eski İngilizcede “sabah yıldızı” anlamına geliyor; Webb sonradan onun çok sıcak, Güneş’in en az iki katı sıcaklıkta bir yıldız olduğunu gösterdi.'),
    },
  },
  {
    id: 'momz14',
    name: tx('MoM-z14'),
    short: 'MoM-z14',
    category: 'galaxy',
    menu: 'deep',
    ra: 150.0933,
    dec: 2.2735,
    distPc: 10_388_000_000,
    framePc: 22_000_000,
    // Webb NIRCam COSMOS field (weic2603c), ~5′ wide; the galaxy is a speck in it (position approximate).
    image: { file: 'momz14', aspect: 4096 / 1707, widthPc: 15_000_000, anchor: [0.5, 0.5], depth: { model: 'flat', depth: 0.04 }, brightness: 1.0 },
    nebula: { color: [1.0, 0.55, 0.4], radiusPc: 120_000, intensity: 0.5 },
    facts: {
      type: tx('Bilinen en uzak galaksi (2025)'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~13,5 milyar yıl önce (z = 14,44)')],
        [tx('Evrenin yaşı o zaman'), tx('~280 milyon yıl')],
      ],
      text: tx('Webb’in tayfla uzaklığını doğruladığı en uzak galaksi: Büyük Patlama’dan yalnızca 280 milyon yıl sonraki hâliyle görüyoruz. Samanyolu’ndan yüz kat küçük ama şaşırtıcı derecede parlak; evrenin ilk galaksilerinin beklenenden hızlı büyüdüğünü gösteren örneklerden.'),
      didYouKnow: tx('Görüntüde yalnızca bir nokta: Webb’in en keskin gözüyle bile birkaç piksel genişliğinde.'),
    },
  },
  {
    id: 'macs0647jd',
    name: 'MACS0647-JD',
    short: 'MACS0647-JD',
    category: 'galaxy',
    menu: 'deep',
    ra: 101.9822,
    dec: 70.2433,
    // z ≈ 10.17 (Hsiao et al. 2023, Webb NIRSpec): comoving distance.
    distPc: 9_670_000_000,
    framePc: 12_000,
    // Smaller than 600 light years: a faint glow, no picture.
    nebula: { color: [1.0, 0.6, 0.45], radiusPc: 1500, intensity: 0.45 },
    facts: {
      type: tx('Mercekle büyütülmüş çok erken galaksi'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~13,3 milyar yıl önce (z ≈ 10,2)')],
        [tx('Evrenin yaşı o zaman'), tx('~430 milyon yıl')],
        [tx('Boyut'), tx('600 ışık yılından küçük')],
      ],
      text: tx('Önündeki MACS J0647+7015 kümesinin kütleçekim merceği, bu küçük galaksinin ışığını büyütüp gökyüzünde üç ayrı görüntüsünü oluşturuyor. Hubble 2012’de bulduğunda bilinen en uzak galaksiydi. Webb 2022’de onun aslında iki parçadan oluştuğunu gördü: birbirine yaklaşan iki küçük galaksi olabilir.'),
      didYouKnow: tx('Samanyolu’ndan yüzlerce kat hafif; bugünkü büyük galaksilerin, böyle küçük yapı taşlarının birleşmesiyle büyüdüğü düşünülüyor.'),
    },
  },
  {
    id: 'gnz11',
    name: 'GN-z11',
    short: 'GN-z11',
    category: 'galaxy',
    menu: 'deep',
    ra: 189.106,
    dec: 62.242,
    // z = 10.60 (Bunker et al. 2023, Webb NIRSpec): comoving distance.
    distPc: 9_790_000_000,
    framePc: 12_000,
    // A few hundred light years across: a faint glow, no picture.
    nebula: { color: [1.0, 0.66, 0.5], radiusPc: 1500, intensity: 0.45 },
    facts: {
      type: tx('Çok erken bir galaksi'),
      stats: [
        [tx('Evrenin yaşı o zaman'), tx('~430 milyon yıl')],
        [tx('Kırmızıya kayma'), 'z = 10,6 (Bunker 2023)'],
      ],
      text: tx('Büyük Patlama’dan yalnızca 430 milyon yıl sonraki hâliyle görüyoruz. Hubble 2016’da uzaklığını ölçtü; altı yıl boyunca bilinen en uzak galaksi oydu. Webb 2023’te uzaklığı kesinleştirdi. Burada görünen ışık temsilîdir: galaksi, Webb için bile neredeyse bir nokta.'),
      didYouKnow: tx('Webb’in tayfı, merkezinde beslenen bir kara delik olabileceğini gösteriyor (Maiolino ve ark. 2024).'),
    },
  },
  {
    id: 'jades14',
    name: 'JADES-GS-z14-0',
    short: 'JADES-GS-z14-0',
    category: 'galaxy',
    menu: 'deep',
    ra: 53.083,
    dec: -27.856,
    // z = 14.32 (Carniani et al. 2024, Webb NIRSpec): comoving distance.
    distPc: 10_370_000_000,
    framePc: 12_000,
    nebula: { color: [1.0, 0.55, 0.4], radiusPc: 1500, intensity: 0.45 },
    facts: {
      type: tx('Bilinen en uzak galaksilerden biri (Webb)'),
      stats: [
        [tx('Evrenin yaşı o zaman'), tx('~290 milyon yıl')],
        [tx('Kırmızıya kayma'), 'z = 14,32 (Carniani 2024)'],
        [tx('Boyut'), tx('~1.700 ışık yılı')],
      ],
      text: tx('James Webb’in bulduğu, Büyük Patlama’dan yaklaşık 290 milyon yıl sonraki galaksi. Bu kadar erken bir dönem için şaşırtıcı ölçüde büyük ve parlak. Burada görünen ışık temsilîdir.'),
      didYouKnow: tx('ALMA teleskobu 2025’te onda oksijen buldu: ilk yıldızlar o zamana kadar yaşayıp ölmüş, çevreye ağır elementler saçmıştı.'),
    },
  },
  {
    id: 'uhz1',
    name: 'UHZ1',
    short: tx('UHZ1 (en eski kara delik)'),
    category: 'blackhole',
    ra: 3.567,
    dec: -30.3772,
    distPc: 9_657_000_000,
    framePc: 0,
    nebula: { color: [0.85, 0.6, 1.0], radiusPc: 40_000, intensity: 0.3 },
    hole: {
      name: 'UHZ1',
      short: tx('UHZ1 (en eski kara delik)'),
      massSun: 4e7,
      look: 'quasar',
      beacon: { color: [0.9, 0.8, 1.0], intensity: 1.6 },
      facts: {
        type: tx('Bilinen en eski kara deliklerden'),
        stats: [
          [tx('Kütle'), tx('~40 milyon Güneş')],
          [tx('Işığın yola çıkışı'), tx('~13,2 milyar yıl önce (z = 10,1)')],
          [tx('Bulunuşu'), tx('Chandra (X-ışını) + Webb, Pandora Kümesi’nin merceğiyle')],
        ],
        text: tx('Evren 470 milyon yaşındayken var olan, Chandra’nın X-ışınında yakaladığı bir kara delik. Bu kadar erken bu kadar ağır olması, bir yıldızın çöküşüyle değil, dev bir gaz bulutunun doğrudan çökmesiyle “ağır tohum” olarak doğduğunu düşündürüyor.'),
        didYouKnow: tx('Önündeki Pandora Kümesi (Abell 2744) mercek görevi görüp ışığını büyütmeseydi görülemezdi.'),
      },
    },
    facts: {
      type: tx('Kara delikli erken galaksi'),
      stats: [],
      text: '',
    },
  },
  // ---- 2026-12-07, second round: dark-matter puzzles, record holders, oddities ----------------------
  {
    id: 'ngc253',
    name: tx('Heykeltıraş Galaksisi (NGC 253)'),
    short: tx('Heykeltıraş (NGC 253)'),
    category: 'galaxy',
    ra: 11.888,
    dec: -25.2884,
    // TRGB: Radburn-Smith et al. 2011 (3.5 Mpc).
    distPc: 3_500_000,
    framePc: 40_000,
    // VLT Survey Telescope (eso1152a), ~ 30′ wide.
    image: { file: 'ngc253', aspect: 4096 / 3239, widthPc: 42_000, anchor: [0.5, 0.485], onSky: [0, 0.98, 0.009, -0.006], depth: { model: 'disc', incDeg: 78, majorDeg: -37, bulge: 0.02, thick: 0.006, extent: 0.36 }, brightness: 1.0 },
    facts: {
      type: tx('Yıldız patlaması geçiren sarmal galaksi'),
      stats: [
        [tx('Çap'), tx('~90.000 ışık yılı')],
        [tx('Yıldız oluşumu'), tx('Yılda ~5 Güneş kütlesi (Samanyolu’nun ~3 katı)')],
      ],
      text: tx('Güney gökyüzünün en parlak galaksilerinden; neredeyse yandan görüyoruz. Merkezinde yıldızlar o kadar hızlı doğuyor ki süpernovaların itişiyle gaz galaksiden dışarı püskürüyor (ALMA bu rüzgârı haritaladı).'),
      didYouKnow: tx('Caroline Herschel 1783’te buldu: bir kadın gökbilimcinin keşfettiği ilk galaksilerden.'),
    },
  },
  {
    id: 'm64',
    name: tx('Kara Göz Galaksisi (M64)'),
    short: tx('Kara Göz (M64)'),
    category: 'galaxy',
    ra: 194.1821,
    dec: 21.6829,
    distPc: 5_300_000,
    framePc: 22_000,
    // Hubble (opo0404a): the central ~ 4′.
    image: { file: 'm64', aspect: 897 / 1065, widthPc: 9000, anchor: [0.53, 0.46], onSky: [150, 1], depth: { model: 'disc', incDeg: 60, majorDeg: 51, bulge: 0.06, thick: 0.006, extent: 0.75 }, brightness: 1.0 },
    facts: {
      type: tx('Sarmal galaksi · ters dönen iki disk'),
      stats: [
        [tx('Çap'), tx('~54.000 ışık yılı')],
      ],
      text: tx('Çekirdeğinin önündeki koyu toz şeridi ona “kara göz” görünümü veriyor. Asıl tuhaflığı dönüşünde: iç diskteki yıldızlar ve gaz bir yöne, dış diskteki gaz ters yöne dönüyor. Büyük olasılıkla bir milyar yıldan uzun süre önce yuttuğu küçük bir galaksinin gazı, ters yönde dönmeye devam ediyor.'),
      didYouKnow: tx('İki diskin sınırında gaz birbirine sürtünüyor; orada yeni yıldızlar doğuyor (resimdeki pembe bölgeler).'),
    },
  },
  {
    id: 'df2',
    name: 'NGC 1052-DF2',
    short: tx('DF2 (karanlık maddesiz?)'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 40.4455,
    dec: -8.4031,
    // TRGB: Danieli et al. 2020 (ApJL 895, L4), 22.1 Mpc.
    distPc: 22_100_000,
    framePc: 22_000,
    image: { file: 'df2', aspect: 3000 / 2000, widthPc: 21_000, anchor: [0.475, 0.46], onSky: [21.5, 0.77, -0.004, 0.025], depth: { model: 'ellipsoid', radius: 0.22, depth: 0.5, extent: 0.4 }, brightness: 1.2 },
    facts: {
      type: tx('Çok sönük cüce galaksi · karanlık madde bulmacası'),
      stats: [
        [tx('Büyüklük'), tx('Samanyolu kadar geniş, 200 kat az yıldız')],
        [tx('Karanlık madde'), tx('Ölçülemeyecek kadar az')],
      ],
      text: tx('Küresel kümelerinin hızları ölçüldüğünde, galaksinin içindeki yıldızların ağırlığından fazlasını gerektirmediği görüldü: karanlık maddesi yok gibi. Bu ters yönden bir kanıt: karanlık madde, yer çekimi yasasının bir hatası olsaydı her galakside görünmeliydi; ayrı bir madde olduğu için bazı galaksilerden sökülüp gidebiliyor.'),
      didYouKnow: tx('Komşusu DF4 de karanlık maddesiz çıktı. Bir öneri: ikisi, iki galaksinin çarpışmasında karanlık maddeden ayrılan gazdan doğdu (van Dokkum ve ark. 2022).'),
    },
  },
  {
    id: 'df44',
    name: 'Dragonfly 44',
    short: tx('Dragonfly 44 (karanlık madde galaksisi)'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 195.2417,
    dec: 26.9761,
    // Coma cluster member (~100 Mpc); van Dokkum et al. 2016 (ApJL 828, L6), 2019.
    distPc: 100_000_000,
    framePc: 30_000,
    halo: { scalePc: 4300, stars: 9000, color: [0.85, 0.85, 0.95], resolved: true, globulars: 74, globularScalePc: 7000 },
    // Its faint, smooth light (no picture): a soft glow the size of its stars.
    nebula: { color: [0.75, 0.78, 0.92], radiusPc: 9000, intensity: 0.035 },
    facts: {
      type: tx('Aşırı yaygın galaksi · Saç Kümesi'),
      stats: [
        [tx('Yıldız'), tx('Samanyolu’nun ~%1’i')],
        [tx('Karanlık madde'), tx('Kütlenin ~%99’u')],
      ],
      text: tx('Samanyolu kadar geniş ama yıldızları o kadar az ki çıplak bir sis gibi görünüyor. Yıldızlarının hızları, görünen kütlenin taşıyamayacağı kadar yüksek: kütlesinin neredeyse tamamı karanlık madde. DF2’nin tam tersi.') + ' ' + tx('Tek tek yıldızların yeri burada temsilîdir.'),
      didYouKnow: tx('Adını bulan teleskoptan alıyor: Dragonfly, sönük ışığı yakalamak için yan yana dizilmiş 48 fotoğraf objektifinden oluşuyor.'),
    },
  },
  {
    id: 'ic1101',
    name: 'IC 1101',
    short: 'IC 1101',
    category: 'galaxy',
    ra: 227.7334,
    dec: 5.7445,
    distPc: 338_000_000,
    framePc: 400_000,
    halo: { scalePc: 30_000, stars: 70_000, color: WARM, flatten: 0.75, globulars: 6000, globularScalePc: 120_000 },
    nebula: { color: [1.0, 0.85, 0.62], radiusPc: 110_000, intensity: 0.3 },
    facts: {
      type: tx('Dev eliptik galaksi · Abell 2029 kümesinin merkezi'),
      stats: [
        [tx('Yıldız'), tx('~100 trilyon (tahmini)')],
        [tx('Işığın yola çıkışı'), tx('~1,1 milyar yıl önce')],
      ],
      text: tx('Bilinen en büyük galaksilerden: sönük yıldız zarfı yüz binlerce ışık yılı uzanıyor. Kümenin merkezinde oturup yüzlerce galaksiyi yutarak büyüdü; yaşlı, sarı yıldızlarla dolu, yeni yıldız neredeyse hiç doğmuyor.'),
      didYouKnow: tx('Sık duyulan “6 milyon ışık yılı çapında” ölçüsü, kümenin ortak ışığını da sayan eski bir tahmin; galaksinin kendisi bundan küçük.'),
    },
  },
  {
    id: 'voorwerp',
    name: tx('Hanny’nin Voorwerp’i (IC 2497)'),
    short: tx('Hanny’nin Voorwerp’i'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 145.2667,
    dec: 34.73,
    distPc: 220_000_000,
    framePc: 120_000,
    // Hubble (heic1102a): IC 2497 at the top, the green cloud below.
    image: { file: 'voorwerp', aspect: 1194 / 1674, widthPc: 80_000, anchor: [0.535, 0.25], depth: { model: 'flat', depth: 0.1 }, brightness: 1.1 },
    facts: {
      type: tx('Sönmüş bir kuasarın “yankısı”'),
      stats: [
        [tx('Keşif'), tx('2007, Hollandalı öğretmen Hanny van Arkel')],
        [tx('Işığın yola çıkışı'), tx('~700 milyon yıl önce')],
      ],
      text: tx('Galaksi IC 2497’nin altındaki yeşil bulut, kendi ışığıyla değil, galaksinin merkezindeki kuasarın ışığıyla parlıyor. Ama kuasar bugün sönük: bulut, ışığın ona varması için geçen on binlerce yıl önceki parlamanın yankısını taşıyor.'),
      didYouKnow: tx('Gönüllülerin galaksi sınıflandırdığı Galaxy Zoo projesinde bulundu; “voorwerp” Felemenkçe “nesne” demek.'),
    },
  },
  {
    id: 'herculesa',
    name: tx('Herkül A (3C 348)'),
    short: tx('Herkül A'),
    category: 'galaxy',
    menu: 'interacting',
    ra: 252.7838,
    dec: 4.9926,
    distPc: 661_000_000,
    framePc: 700_000,
    // Hubble + VLA (opo1247a): the radio lobes in pink.
    image: { file: 'herculesa', aspect: 4096 / 2910, widthPc: 560_000, anchor: [0.51, 0.49], onSky: [36, 1.15, -0.004, 0.002], depth: { model: 'flat', depth: 0.15 }, brightness: 1.1 },
    hole: {
      name: tx('Herkül A kara deliği'),
      short: tx('Herkül A*'),
      massSun: 2.5e9,
      look: 'film',
      jet: { angleDeg: 155, losDeg: 50, lengthPc: 230_000, openingDeg: 3, color: [1.0, 0.6, 0.75], intensity: 0.6, counter: 0.5 },
      facts: {
        type: tx('Süper kütleli kara delik · radyo jetleri'),
        stats: [
          [tx('Kütle'), tx('~2,5 milyar Güneş')],
          [tx('Jet boyu'), tx('~1,5 milyon ışık yılı (uçtan uca)')],
        ],
        text: tx('Samanyolu’nun on beş katı uzunlukta iki jet fırlatıyor. Jetler görünür ışıkta değil, radyo dalgalarında parlıyor: hızlı elektronlar manyetik alanda dönerken ışıyor (resimde pembe).'),
      },
    },
    facts: {
      type: tx('Dev eliptik radyo galaksisi'),
      stats: [
        [tx('Işığın yola çıkışı'), tx('~2 milyar yıl önce')],
      ],
      text: tx('Görünür ışıkta sıradan bir eliptik galaksi; radyo teleskoplarında ise iki yanından fışkıran dev jetler ve halkalı loblar. Halkalar, kara deliğin aralıklarla yeniden canlanıp yeni patlamalar yaptığını gösteriyor.'),
    },
  },
  {
    id: 'alcyoneus',
    name: 'Alcyoneus',
    short: 'Alcyoneus',
    category: 'galaxy',
    menu: 'interacting',
    ra: 123.5904,
    dec: 52.4028,
    // Oei et al. 2022 (A&A 660, A2): z = 0.2467, lobes 4.99 Mpc end to end. No picture: the galaxy's
    // card is its black hole's (as UHZ1's), with the jets drawn to scale.
    distPc: 1_028_000_000,
    framePc: 4_000_000,
    halo: { scalePc: 6000, stars: 30_000, color: WARM, flatten: 0.85 },
    nebula: { color: [1.0, 0.85, 0.62], radiusPc: 25_000, intensity: 0.4 },
    hole: {
      name: tx('Alcyoneus radyo galaksisi'),
      short: 'Alcyoneus',
      massSun: 3.9e8,
      look: 'film',
      jet: { angleDeg: 30, losDeg: 85, lengthPc: 2_500_000, openingDeg: 2, color: [0.75, 0.6, 1.0], intensity: 0.5, counter: 0.9 },
      facts: {
        type: tx('Bilinen en büyük radyo galaksisi'),
        stats: [
          [tx('Loblar uçtan uca'), tx('~16 milyon ışık yılı')],
          [tx('Kara delik'), tx('~400 milyon Güneş')],
          [tx('Keşif'), tx('2022, LOFAR radyo teleskobu')],
          [tx('Işığın yola çıkışı'), tx('~3 milyar yıl önce')],
        ],
        text: tx('Kendisi sıradan bir eliptik galaksi; ama merkezindeki, çok da ağır olmayan kara deliğin fırlattığı iki radyo lobu birlikte 16 milyon ışık yılı uzunluğunda: Samanyolu ile Andromeda arasındaki uzaklığın altı katı. Loblar yalnızca radyo dalgalarında görülür. Jetlerin neden bu kadar uzadığı açık değil; seyrek bir çevrede, önlerine çıkan gaz az olduğu için durmadan ilerleyebildikleri düşünülüyor.'),
      },
    },
    facts: {
      type: tx('Bilinen en büyük radyo galaksisi'),
      stats: [],
      text: '',
    },
  },
  {
    id: 'phoenix',
    name: tx('Anka Kümesi (SPT-CLJ2344-4243)'),
    short: tx('Anka Kümesi'),
    category: 'galaxy',
    menu: 'cluster',
    ra: 356.1829,
    dec: -42.7203,
    distPc: 2_263_000_000,
    framePc: 1_400_000,
    // Hubble + Chandra (opo1944a): hot gas in purple, the central galaxy's filaments.
    image: { file: 'phoenix', aspect: 1, widthPc: 800_000, anchor: [0.41, 0.49], depth: { model: 'flat', depth: 0.2 }, brightness: 1.1 },
    facts: {
      type: tx('Galaksi kümesi · rekor yıldız oluşumu'),
      stats: [
        [tx('Merkez galaksi'), tx('Yılda ~500-800 Güneş kütlesi yıldız')],
        [tx('Işığın yola çıkışı'), tx('~5,9 milyar yıl önce')],
      ],
      text: tx('Kümelerin merkezindeki dev galaksiler genelde yıldız üretmez: kara delikleri gazı ısıtıp soğumasını engeller. Anka Kümesi’nde bu fren zayıflamış; soğuyan gaz merkez galaksiye yağıyor ve orada Samanyolu’ndan yüzlerce kat hızlı yıldız doğuyor.'),
      didYouKnow: tx('Adını içinde bulunduğu Anka Kuşu takımyıldızından, bir de küllerinden yeniden doğan mitolojik kuştan alıyor.'),
    },
  },
  ...LANIAKEA_GALAXIES,
];
