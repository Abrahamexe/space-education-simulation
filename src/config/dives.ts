import { tx } from '../i18n/core.ts';
import type { AirProfile, Light } from '../physics/dives.ts';

/** A place on the way down; the fall between two takes the same share of the line. */
export interface DiveStop {
  /** km. */
  h: number;
  name: string;
  text: string;
  /** Where one looks: up or down (degrees). */
  look?: number;
}

export interface Dive {
  id: string;
  name: string;
  title: string;
  /** The probe and its day. */
  probe: string;
  swatch: string;
  lead: string;
  source: string;
  guess: string;
  words: string;
  air: AirProfile;
  light: Light;
  /** Sunlight against the Earth's, the Sun's width (degrees). */
  sun: number;
  wide: number;
  /** 0 none, 1 rock, 2 ice, 3 sea. */
  ground: 0 | 1 | 2 | 3;
  /** Size of the billows of each cloud (km). */
  size: readonly number[];
  /** A speed that is known: km, m/s. */
  speed: readonly [number, number];
  /** Where the parachute opens (km): faster and unknown above. */
  chute: number;
  /** Wind (m/s) that carries the probe along. */
  wind: number;
  /** Lightning between these heights (km). */
  bolts?: readonly [number, number];
  /** Heights count from this name. */
  zero: string;
  stops: readonly DiveStop[];
}

const flat = (v: number): number[] => new Array<number>(8).fill(v);
/** Methane's absorption (1/km of gas at 1 bar and 0 °C), averaged over 35 nm (after Karkoschka 1994). */
const CH4 = [0.0004, 0.0014, 0.005, 0.008, 0.032, 0.048, 0.16, 0.13];
/** Titan's haze from 420 to 665 nm: share scattered (after Tomasko et al. 2008). */
const THOLIN = [0.66, 0.735, 0.80, 0.855, 0.895, 0.925, 0.945, 0.955];

export const DIVES: readonly Dive[] = [
  {
    id: 'jupiter', name: tx('Jüpiter'), swatch: '#e0b48a', title: tx('Jüpiter’e dalış'),
    probe: tx('Galileo sondası · 7 Aralık 1995'),
    lead: tx('Dibi olmayan bir düşüş: üç kat bulut, sonra karanlık, sıcak ve ezici gaz.'),
    source: tx('Basınç ve sıcaklık: Galileo sondası (Seiff ve ark. 1998). Bulutların yükseklikleri: denge modeli (Atreya ve ark. 1999).'),
    guess: tx('bulutların biçimi, kalınlığı ve şimşekler. Gerçek sonda bulutsuz, kuru bir bölgeye denk gelmişti; burada gezegenin olağan bulutlu hâli çizildi'),
    words: 'galileo probe atmosphere jupiter dive plunge entry atmosfer sonda',
    air: { T: [[-150, 461], [-132, 427.7], [-90, 341], [-50, 263], [-25, 215], [0, 166.1], [10, 146], [25, 123], [38, 112], [50, 113], [90, 140], [130, 160], [200, 165]], at: [0, 1], g: 23.1, R: 71_492, mu: 2.31 },
    light: {
      strength: 0.2, mu0: 0.62, ground: [0, 0, 0],
      layers: [{ from: 14, to: 200, ext: 0.022, fall: 13, slope: 0.6, albedo: [0.72, 0.8, 0.88, 0.93, 0.96, 0.98, 0.985, 0.99], g: 0.6 }],
      clouds: [
        { from: 8, to: 23, ext: 0.75, cover: 0.58, albedo: [0.984, 0.989, 0.993, 0.9965, 0.998, 0.999, 0.9993, 0.9995], g: 0.78 },
        { from: -27, to: -11, ext: 0.7, cover: 0.6, albedo: [0.9, 0.922, 0.945, 0.965, 0.98, 0.988, 0.992, 0.994], g: 0.76 },
        { from: -62, to: -36, ext: 0.8, cover: 0.62, albedo: flat(0.9994), g: 0.8 },
      ],
      absorbs: (z, P, T, l) => CH4[l] * 0.0021 * P * (273 / T) + (z < 0 ? 0.0045 * P : 0),
    },
    sun: 0.0369, wide: 0.103, ground: 0, size: [4.2, 5.5, 8], speed: [-132, 27], chute: 24, wind: 170, bolts: [-60, -44],
    zero: tx('1 bar düzeyi'),
    stops: [
      { h: 58, name: tx('Bulutların üstünde'), look: -9, text: tx('Sonda için ilk iki dakika en zoruydu: havaya saniyede 47 kilometreyle girdi. Aşağıdaki açık renkli tepeler amonyak buzudur.') },
      { h: 24, name: tx('Paraşüt açılıyor'), look: -8, text: tx('Basınç yerdekinin üçte biri, sıcaklık eksi 150 derece. Isı kalkanı atılır, ölçümler başlar.') },
      { h: 12, name: tx('Amonyak bulutlarının içinde'), look: -2, text: tx('Buz kristalleri Güneş ışığını dağıtır. Teleskopla gördüğümüz kuşaklar bu bulutların tepesidir.') },
      { h: -6, name: tx('İki bulut arası'), look: -7, text: tx('Basınç bir barı geçti, tıpkı deniz kıyısı. Ama hava hidrojendir ve rüzgâr saatte 600 kilometreyi bulur. Alttaki kahverengi katın amonyum hidrosülfür olduğu düşünülür.') },
      { h: -31, name: tx('Kahverengi katın altı'), look: -6, text: tx('Güneş artık seçilmez, ışık her yandan gelir. Aşağıda su bulutları kabarır; Dünya’dakiler gibi, ama onlarca kilometre boyunda.') },
      { h: -54, name: tx('Su bulutları ve şimşek'), look: -3, text: tx('Sıcaklık sıfır derece dolayında, basınç 5 bar. Galileo aracının gördüğü şimşekler bu su bulutlarında çakıyor olmalı; Juno, çok daha yukarıda da şimşek gördü.') },
      { h: -92, name: tx('Işık bitiyor'), look: -5, text: tx('Basınç 11 bar. Güneş ışığının ancak on binde birkaçı buraya iner; aşağıda sonsuz bir karanlık var.') },
      { h: -132, name: tx('Son sinyal'), look: -5, text: tx('22 bar ve 153 derece. Paraşüt açıldıktan yaklaşık bir saat sonra vericisi sustu. Daha derinde önce eridi, sonra buharlaştı: Galileo sondası bugün Jüpiter’in bir parçasıdır.') },
    ],
  },
  {
    id: 'venus', name: tx('Venüs'), swatch: '#f0cf8a', title: tx('Venüs’e iniş'),
    probe: tx('Venera 13 · 1 Mart 1982'),
    lead: tx('Yirmi kilometre kalınlığında asit bulutları, altında kurşunu eritecek bir yer.'),
    source: tx('Basınç ve sıcaklık: uluslararası Venüs atmosfer modeli VIRA (Seiff ve ark. 1985). Bulutlar: Pioneer Venus ölçümleri (Knollenberg ve Hunten 1980).'),
    guess: tx('morötesi ve maviyi yutan maddenin miktarı, bulutların dokusu ve yerin ayrıntıları'),
    words: 'venera 13 venus landing surface dive soviet sülfürik asit atmosfer',
    air: { T: [[0, 735.3], [10, 658.2], [20, 580.7], [30, 496.9], [40, 417.6], [50, 350.5], [55, 302.3], [60, 262.8], [65, 243.2], [70, 229.8], [80, 197.1], [90, 169.4], [100, 175]], at: [0, 92.1], g: 8.87, R: 6052, mu: 43.44 },
    light: {
      strength: 2.45, mu0: 0.66, ground: [0.13, 0.1, 0.08],
      layers: [
        { from: 69, to: 100, ext: 0.09, fall: 4.2, slope: 0.5, albedo: [0.988, 0.993, 0.997, 0.999, 0.9995, 0.9998, 0.9999, 0.9999], g: 0.72 },
        // The finest droplets fill the clear stretches between the billows too; bare gas there would shine blue.
        { from: 47.6, to: 69, ext: 0.09, albedo: [0.988, 0.993, 0.997, 0.999, 0.9995, 0.9998, 0.9999, 0.9999], g: 0.72 },
        { from: 31, to: 47.6, ext: 0.012, albedo: flat(0.999), g: 0.7 },
      ],
      clouds: [
        { from: 56.5, to: 70, ext: 0.55, cover: 1.02, albedo: [0.968, 0.979, 0.988, 0.9936, 0.9972, 0.9988, 0.9994, 0.9996], g: 0.75 },
        { from: 50.4, to: 57, ext: 1.45, cover: 0.98, albedo: flat(0.99985), g: 0.74 },
        { from: 47.4, to: 50.6, ext: 2.9, cover: 0.86, albedo: flat(0.9998), g: 0.74 },
      ],
      absorbs: (z, _P, _T, l) => (z < 28 ? [0.036, 0.017, 0.008, 0.0032, 0.001, 0.0004, 0.0002, 0.0002][l] * Math.min(1, (28 - z) / 14) : 0),
    },
    sun: 1.911, wide: 0.737, ground: 1, size: [3.4, 1.7, 0.95], speed: [0, 7.5], chute: 62, wind: 60,
    zero: tx('yer'),
    stops: [
      { h: 82, name: tx('Sarı örtü'), look: -9, text: tx('Dünya’dan parlak bir yıldız gibi görünmesi bu örtüdendir: Venüs’e gelen ışığın dörtte üçü geri döner.') },
      { h: 62, name: tx('Paraşüt açılıyor'), look: -5, text: tx('Bulutların içinde. Damlalar su değil, derişik sülfürik asittir. Rüzgâr gezegeni dört günde dolanır; gezegenin kendisi bir dönüşünü 243 günde yapar.') },
      { h: 54, name: tx('Dünya’ya en çok benzeyen yer'), look: 1, text: tx('Basınç Dünya’nın yarısı, sıcaklık 40 derece dolayında: Güneş Sistemi’nde evimize en yakın koşullar buradadır. Yalnız hava karbondioksit, yağmur asittir.') },
      { h: 46.6, name: tx('Bulutların altı, paraşüt atılıyor'), look: 5, text: tx('Hava burada temizlenir. Sonda paraşütünü bırakır; bundan sonra onu yalnız giderek koyulaşan hava yavaşlatır.') },
      { h: 22, name: tx('Koyulaşan hava'), look: -3, text: tx('Yoğun karbondioksit maviyi yana savurur: ışık burada sarı, yerde turuncudur. Altta yer hâlâ görünmez; hava uzağı sis gibi örter.') },
      { h: 0.3, name: tx('Yer beliriyor'), look: -50, text: tx('Basınç Dünya’nınkinin 90 katı. Düşüş artık bir bisiklet hızındadır.') },
      { h: 0.0021, name: tx('Yüzey'), look: -13, text: tx('462 derece, 92 bar: bir kilometre deniz dibindeki basınç. Venera 13 burada 32 dakika dayansın diye yapıldı; 127 dakika çalıştı, yerin ilk renkli fotoğraflarını yolladı.') },
    ],
  },
  {
    id: 'titan', name: tx('Titan'), swatch: '#e09a3c', title: tx('Titan’a iniş'),
    probe: tx('Huygens · 14 Ocak 2005'),
    lead: tx('İki buçuk saatlik yumuşak bir düşüş; insan yapımı bir aracın indiği en uzak yer.'),
    source: tx('Basınç ve sıcaklık: Huygens HASI (Fulchignoni ve ark. 2005). Sis: Huygens DISR (Tomasko ve ark. 2008).'),
    guess: tx('yerin ayrıntıları: Huygens’in fotoğraflarına benzetilerek çizildi'),
    words: 'huygens titan landing esa cassini iniş metan nehir',
    air: { T: [[0, 93.65], [10, 84], [20, 76.3], [30, 72], [44, 70.43], [60, 77], [70, 98], [80, 121], [100, 141], [150, 169], [200, 180], [250, 186]], at: [0, 1.467], g: 1.354, R: 2575, mu: 27.8 },
    light: {
      strength: 1, mu0: 0.6, ground: [0.2, 0.15, 0.1],
      layers: [
        { from: 80, to: 250, ext: 0.0600, fall: 65, slope: 2.34, albedo: THOLIN, g: 0.62 },
        { from: 30, to: 80, ext: 0.0546, slope: 1.41, albedo: THOLIN.map((v) => v + (1 - v) * 0.2), g: 0.66 },
        { from: -1, to: 30, ext: 0.0450, slope: 0.97, albedo: THOLIN.map((v) => v + (1 - v) * 0.35), g: 0.68 },
      ],
      clouds: [],
      absorbs: (z, P, T, l) => CH4[l] * (z < 8 ? 0.049 : 0.016) * P * (273 / T),
    },
    sun: 0.011, wide: 0.0556, ground: 2, size: [], speed: [0, 4.6], chute: 155, wind: 30,
    zero: tx('yer'),
    stops: [
      { h: 158, name: tx('Turuncu sis'), look: -7, text: tx('Paraşüt açıldı. Altta turuncu sisten başka bir şey yok: Güneş ışığının metandan yaptığı, dumana benzer organik taneler.') },
      { h: 85, name: tx('Sisin içinde'), look: 20, text: tx('Yerçekimi Ay’ınkinden bile az, hava ise koyu; bu yüzden düşüş iki buçuk saat sürer.') },
      { h: 44, name: tx('En soğuk yer'), look: -14, text: tx('Eksi 203 derece. Bundan aşağıda hava yeniden ısınır. Huygens yerin ilk izlerini bu yükseklikte seçmeye başladı.') },
      { h: 7.5, name: tx('Nehir yatakları'), look: -56, text: tx('Parlak tepeler ve aralarında dallanan koyu vadiler. Onları oyan su değil, sıvı metan yağmurudur; su burada kaya gibi donmuştur.') },
      { h: 1.1, name: tx('Kıyı ovası'), look: -20, text: tx('Rüzgâr neredeyse durdu, düşüş yürüyüş hızının üç katı.') },
      { h: 0.0009, name: tx('Yüzey'), look: -10, text: tx('Yumuşak, ıslak kum gibi bir yere indi. Çevresindeki yuvarlak taşlar su buzudur; akan bir sıvı onları yontmuştur. Yerden yolladığı sinyal 72 dakika boyunca Cassini’ye ulaştı.') },
    ],
  },
  {
    id: 'earth', name: tx('Dünya'), swatch: '#6fb0f0', title: tx('Karşılaştırma: Dünya'),
    probe: tx('Hava balonunun patladığı yükseklikten'),
    lead: tx('Aynı düşüş bizim gökte: kara gökten maviye üç çeyrek saatte.'),
    source: tx('Basınç ve sıcaklık: ABD standart atmosferi 1976.'),
    guess: tx('bulutların biçimi ve miktarı'),
    words: 'earth stratosphere balloon parachute dünya stratosfer balon paraşüt',
    air: { T: [[0, 288.15], [11, 216.65], [20, 216.65], [32, 228.65], [47, 270.65], [51, 270.65], [71, 214.65], [80, 198.6]], at: [0, 1.01325], g: 9.81, R: 6371, mu: 28.96 },
    light: {
      strength: 1, mu0: 0.5, ground: [0.03, 0.05, 0.07],
      layers: [{ from: -1, to: 80, ext: 0.05, fall: 1.4, slope: 1, albedo: flat(0.97), g: 0.72 }],
      clouds: [
        { from: 0.9, to: 3.1, ext: 26, cover: 0.55, albedo: flat(0.99999), g: 0.85 },
        { from: 8.8, to: 10.2, ext: 0.22, cover: 0.5, albedo: flat(0.99999), g: 0.8 },
      ],
      absorbs: (z, _P, _T, l) => (Math.max(0, 1 - Math.abs(z - 25) / 15) * [0.0, 0.002, 0.0055, 0.0195, 0.0375, 0.047, 0.032, 0.0165][l]) / 15,
    },
    sun: 1, wide: 0.533, ground: 3, size: [0.75, 2.4], speed: [0, 5.5], chute: 40, wind: 14,
    zero: tx('deniz'),
    stops: [
      { h: 37, name: tx('Kara gök'), look: -7, text: tx('Havanın yüzde 99’u altta kaldı; bu yüzden gök öğle vakti bile siyahtır. Ufukta ince mavi bir çizgi: bütün atmosfer.') },
      { h: 22, name: tx('Ozon katmanı'), look: -7, text: tx('Ozon, Güneş’in morötesi ışığını burada tutar. Bütün ozonu yere indirseydik üç milimetre kalınlığında olurdu.') },
      { h: 9.6, name: tx('Uçakların yolu'), look: -8, text: tx('Buz kristallerinden tül bulutlar. Dışarısı eksi 47 derece, basınç yerdekinin dörtte biri.') },
      { h: 2.7, name: tx('Kümülüs bulutları'), look: -4, text: tx('Yükselen havanın nemi bu düzeyde damlalara döner. Orta boy bir kümülüs yüzlerce ton su taşır.') },
      { h: 0.75, name: tx('Bulutların altı'), look: -9, text: tx('Ufkun yakını sütlü görünür: ışık orada kilometrelerce havadan geçer.') },
      { h: 0.003, name: tx('Deniz'), look: -5, text: tx('1 bar ve 15 derece. Bu yolculuktaki dört dünyadan yalnız burada korunmasız soluk alabilirsin.') },
    ],
  },
];
