import { tx } from '../i18n/core.ts';
import type { Gas } from '../physics/skies.ts';

/** Fine matter in the air. `grains`: round ones, by Mie theory (index, size in µm); else haze of clumps by its measured numbers. */
export type Haze = { tau: number; height: number } & (
  | { grains: { n: number; k: readonly number[]; reff: number; veff: number } }
  | { slope: number; albedo: readonly number[]; g: number }
);

export interface Star {
  name: string;
  /** K, Suns, AU. */
  T: number;
  radius: number;
  au: number;
  /** Light against the first star of the same sky. */
  share: number;
  /** Behind the first on its way down, and beside it (degrees). */
  after?: number;
  beside?: number;
}

export interface SunsetWorld {
  id: string;
  name: string;
  place: string;
  /** Dot in the list. */
  swatch: string;
  title: string;
  lead: string;
  text: string;
  source: string;
  words?: string;
  /** What of it is not measured but taken as likely. */
  guess?: string;
  /** Radius (km), height of the air drawn. */
  R: number;
  top: number;
  gas: (Gas & { of: string }) | null;
  haze: Haze | null;
  /** Absorption of the gas itself on the ground (1/km at the eight wavelengths), and its scale height. */
  absorbs?: { k: readonly number[]; height: number };
  ozone?: boolean;
  ground: { kind: 'site' | 'made' | 'sea' | 'deck'; site?: string; made?: 0 | 1; sea?: 0 | 1 | 2; albedo: [number, number, number]; tone?: [number, number, number]; grey?: number; colors?: [number, number, number][]; deck?: { top: number; up: number; cloud: [number, number, number]; cover: number; drift: [number, number] } };
  stars: readonly [Star] | readonly [Star, Star];
  /** Sunlight on top of the air against the Earth's. */
  light: number;
  /** Length of a day (h); null: it keeps one face to its star, and the star stands still. */
  day: number | null;
  dayGuessed?: boolean;
  /** Latitude and the star's height over the equator (degrees). */
  lat: number;
  dec: number;
  /** Spin axis (right ascension, declination); none known: the stars are only a likeness. */
  pole?: [number, number];
  /** First and last height of the star, the height the scene opens at, and where one looks from it (degrees). */
  from: number;
  to: number;
  start: number;
  look: [number, number];
  fov: number;
  /** Brightness the picture is set to, and the height of the hills in front of the star (degrees). */
  key?: number;
  ridge?: number;
  /** Other worlds in this sky: width (degrees), azimuth from the star, height; `map`: its picture. */
  rings?: [number, number];
  siblings?: readonly { name: string; au: number; radius: number; phase: number }[];
  body?: { name: string; wide: number; az: number; alt: number; map: string; back: number; sunward?: [number, number, number] };
}

const SUN = (au: number): readonly [Star] => [{ name: tx('Güneş'), T: 5772, radius: 1, au, share: 1 }];
/** Imaginary index of Martian dust from 420 to 665 nm (after Tomasko et al. 1999, Wolff et al. 2009). */
const DUST_K = [0.0145, 0.0108, 0.0079, 0.0056, 0.0038, 0.0029, 0.0024, 0.0021];
/** Methane's absorption (1 / km of gas at 1 bar and 0 °C), averaged over 35 nm (after Karkoschka 1994). */
const CH4 = [0.0004, 0.0014, 0.005, 0.008, 0.032, 0.048, 0.16, 0.13];
const ch4 = (kmAtBar: number): number[] => CH4.map((k) => k * kmAtBar);
const VILLANUEVA = tx('Karşılaştırma: Villanueva 2020 (NASA Goddard).');

export const SUNSETS: readonly SunsetWorld[] = [
  {
    id: 'earth', name: tx('Dünya'), place: tx('Açık deniz'), swatch: '#6fa8dc',
    title: tx('Dünya'),
    lead: tx('Mavi gök, kızıl günbatımı: hava mavi ışığı yana savurur, alçalan Güneş’ten bize kırmızı kalır.'),
    text: tx('Battıktan sonra tepede kalan mavi, saçılmadan çok ozondan gelir: ozon turuncuyu emer. Doğuda yükselen koyu kuşak Dünya’nın kendi gölgesidir; arkana dönüp bakabilirsin.'),
    source: tx('Hava: ABD standart atmosferi, Bucholtz 1995; deniz tuzu ve ozon için ortalama değerler.'),
    words: 'earth ocean sea deniz okyanus belt of venus',
    R: 6371, top: 80, gas: { of: tx('azot ve oksijen'), bar: 1.01325, g: 9.81, mu: 28.96, T: 270, strength: 1 },
    haze: { tau: 0.09, height: 1.6, grains: { n: 1.42, k: [0, 0, 0, 0, 0, 0, 0, 0].map(() => 0.002), reff: 0.55, veff: 0.5 } }, ozone: true,
    ground: { kind: 'sea', sea: 0, albedo: [0.06, 0.05, 0.04] },
    stars: SUN(1), light: 1, day: 24, lat: 22, dec: -4, pole: [0, 90], from: 16, to: -11, start: 1.6, look: [-9, 4], fov: 52,
  },
  {
    id: 'moon', name: tx('Ay'), place: tx('Apollo 17, Taurus–Littrow Vadisi'), swatch: '#b9b9b9',
    title: tx('Ay'),
    lead: tx('Hava yok: gök gündüz de kapkara, Güneş son ışığına kadar bembeyaz.'),
    text: tx('Güneş bir saatten uzun sürede batar; gölgeler vadi boyunca uzar, sonra ışık bir anda kesilir. Alacakaranlık yoktur. Yüksek tepeler, vadi karardıktan sonra da aydınlık kalır. Göz aydınlık yere alıştığı için yıldızlar ancak karanlıkta görünür.'),
    source: tx('Arazi: LRO NAC ve LOLA yükseklikleri (NASA/GSFC/ASU).'),
    words: 'moon lunar apollo ay airless',
    R: 1737.4, top: 10, gas: null, haze: null,
    ground: { kind: 'site', site: 'apollo17', albedo: [0.12, 0.12, 0.12], tone: [0.62, 0.6, 0.57], grey: 0.4 },
    stars: SUN(1), light: 1, day: 708.7, lat: 20.2, dec: 1, pole: [266.86, 65.64], from: 16, to: -5, start: 6, look: [-28, 3], fov: 62, key: 0.14, ridge: 2.4,
    body: { name: tx('Dünya'), wide: 1.9, az: -36, alt: 47, map: 'textures/earth/2k_earth_daymap.jpg', back: 0.9 },
  },
  {
    id: 'mars', name: tx('Mars'), place: tx('Curiosity, Gale Krateri'), swatch: '#d98a5b',
    title: tx('Mars'),
    lead: tx('Dünya’nın tersi: gündüz gök toprak rengi, günbatımı mavi.'),
    text: tx('Havadaki toz taneleri ışığın dalga boyuna yakın boydadır. Mavi ışığı neredeyse dümdüz ileri saçar, geri kalan gökte ise maviyi emerler. O yüzden mavi yalnız Güneş’in çevresinde kalır. Curiosity bunu 2015’te renkli çekti.'),
    source: tx('Toz: Tomasko ve ark. 1999, Wolff ve ark. 2009; tane boyu 1,5 µm, saçılma Mie kuramıyla hesaplandı. Arazi: HiRISE ve HRSC–MOLA.'),
    words: 'mars blue sunset mavi günbatımı gale curiosity dust toz',
    R: 3389.5, top: 90, gas: { of: tx('karbondioksit'), bar: 0.0075, g: 3.71, mu: 43.3, T: 215, strength: 2.45 },
    haze: { tau: 0.55, height: 11, grains: { n: 1.5, k: DUST_K, reff: 1.5, veff: 0.3 } },
    ground: { kind: 'site', site: 'gale', albedo: [0.08, 0.16, 0.28], tone: [2.9, 1.95, 1.3], grey: 0.7 },
    stars: SUN(1.524), light: 0.43, day: 24.66, lat: -4.6, dec: 6, pole: [317.68, 52.89], from: 18, to: -9, start: 2.6, look: [-12, 5], fov: 50, key: 0.13,
  },
  {
    id: 'titan', name: tx('Titan'), place: tx('Kraken Denizi'), swatch: '#d9a04a',
    title: tx('Titan'),
    lead: tx('Güneş sisin içinde kaybolur: turuncu gök yavaşça koyulaşır.'),
    text: tx('Kalın sis ışığı öyle dağıtır ki Güneş gündüz soluk bir noktadır, alçalınca yeri bile seçilmez; mavi ışık yere hemen hiç inmez. Ayağının altındaki deniz sıvı metandır ve bu durgun havada ayna gibidir. Sisin üstünden bakabilseydin Satürn göğü kaplardı.'),
    source: tx('Sis: Huygens ölçümleri (Tomasko ve ark. 2008); burada tek katlı bir sise sadeleştirildi.'),
    words: 'titan saturn moon huygens methane sea metan sis haze',
    R: 2574.7, top: 420, gas: { of: tx('azot ve metan'), bar: 1.467, g: 1.35, mu: 27.6, T: 92, strength: 1.05 },
    haze: { tau: 4.2, height: 62, slope: 1.6, albedo: [0.56, 0.66, 0.76, 0.84, 0.895, 0.925, 0.94, 0.95], g: 0.66 },
    absorbs: { k: ch4(0.05 * 1.6 * 2.9), height: 20 },
    ground: { kind: 'sea', sea: 1, albedo: [0.02, 0.03, 0.04] },
    stars: SUN(9.55), light: 0.011, day: 382.7, lat: 58, dec: -4, pole: [39.48, 83.43], from: 24, to: -14, start: 5, look: [-6, 6], fov: 58,
  },
  {
    id: 'saturn', name: tx('Satürn'), place: tx('Bulutların üstü, 30° kuzey'), swatch: '#e3cf9d',
    title: tx('Satürn'),
    lead: tx('Halkalar ufuktan göğe bir kemer kurar; Güneş yedi saniyede batar.'),
    text: tx('Bir gün on saat kırk dakika sürer, uzak Güneş de küçücüktür: değmesiyle kaybolması bir olur. Halkalar battıktan sonra da aydınlık kalır; doğuda üzerlerinde yükselen karanlık, Satürn’ün gölgesidir.'),
    source: tx('Halkaların yeri ve genişliği ölçülmüştür (Cassini); renkler Solar System Scope dokusundan. Hava: hidrojen ve helyum, 1 bar.'),
    guess: tx('bulutların biçimi ve üstlerindeki ince sis'),
    words: 'saturn rings halka clouds bulut',
    R: 60268, top: 560, gas: { of: tx('hidrojen ve helyum'), bar: 1, g: 10.4, mu: 2.2, T: 134, strength: 0.19 },
    haze: { tau: 0.13, height: 38, slope: 1.0, albedo: [0.80, 0.86, 0.91, 0.94, 0.965, 0.975, 0.98, 0.985], g: 0.62 },
    absorbs: { k: ch4(0.0047), height: 48 },
    ground: { kind: 'deck', albedo: [0.45, 0.6, 0.68], deck: { top: 26, up: 24, cloud: [1.0, 0.92, 0.76], cover: 0.62, drift: [0.05, 0.02] } },
    stars: SUN(9.55), light: 0.011, day: 10.66, lat: 30, dec: 9, pole: [40.589, 83.537], from: 16, to: -10, start: 1.2, look: [-27, 13], fov: 62,
    rings: [74_500, 136_780],
  },
  {
    id: 'uranus', name: tx('Uranüs'), place: tx('Bulutların üstü'), swatch: '#8fd6da',
    title: tx('Uranüs'),
    lead: tx('Metan kırmızıyı yutar: Dünya’da kızaran ufuk burada sarıya ve yeşile döner.'),
    text: tx('Alçalan ışık havada uzun yol alır. Gaz mavisini yana savurur, metan da kırmızısını emer; geriye ortadaki sarı ile yeşil kalır. Güneş, bizim gördüğümüzün yirmide biri genişliğinde parlak bir noktadır.'),
    source: `${tx('Metan soğurması: Karkoschka 1994; bileşim ve sıcaklık: Voyager 2.')} ${VILLANUEVA}`,
    guess: tx('bulutların biçimi ve üstlerindeki ince sis'),
    words: 'uranus methane metan teal green yeşil',
    R: 25559, top: 330, gas: { of: tx('hidrojen, helyum ve metan'), bar: 1.2, g: 8.87, mu: 2.4, T: 78, strength: 0.21 },
    haze: { tau: 0.06, height: 20, slope: 1.2, albedo: [0.97, 0.98, 0.985, 0.99, 0.99, 0.985, 0.98, 0.98], g: 0.6 },
    absorbs: { k: ch4(0.1), height: 13 },
    ground: { kind: 'deck', albedo: [0.7, 0.68, 0.45], deck: { top: 14, up: 12, cloud: [0.82, 0.97, 1.0], cover: 0.6, drift: [0.03, 0.02] } },
    stars: SUN(19.2), light: 0.0027, day: 17.24, lat: 24, dec: 0, pole: [77.31, 15.175], from: 16, to: -10, start: 2, look: [-10, 5], fov: 52, key: 0.14,
  },
  {
    id: 'pluto', name: tx('Plüton'), place: tx('Charon’a dönük yarı'), swatch: '#c9b6a0',
    title: tx('Plüton'),
    lead: tx('Bir yıldız kadar küçük Güneş, incecik mavi bir sis ve yerinden kıpırdamayan Charon.'),
    text: tx('Güneş ışığı bizdekinin binde birinden azdır, yine de dolunaydan yüzlerce kat parlaktır. Hava yerdekinin yüz binde biri kalınlığında; New Horizons 2015’te sisinin mavi parladığını gördü. Charon hep aynı yerde asılı durur, yalnız evreleri değişir.'),
    source: tx('Sis: Gladstone ve ark. 2016, Cheng ve ark. 2017 (New Horizons).'),
    guess: tx('arazi: üç kilometrelik su buzu dağlarına benzetilerek çizildi, ölçülmüş yer değildir'),
    words: 'pluto charon new horizons haze sis buz ice mountains',
    R: 1188.3, top: 380, gas: { of: tx('azot'), bar: 1.15e-5, g: 0.62, mu: 28, T: 90, strength: 1.1 },
    haze: { tau: 0.016, height: 50, slope: 2.2, albedo: [0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.96], g: 0.72 },
    ground: { kind: 'made', made: 0, albedo: [0.55, 0.62, 0.68], colors: [[0.72, 0.64, 0.55], [0.78, 0.76, 0.74], [0.42, 0.27, 0.18]] },
    stars: SUN(39.5), light: 0.00064, day: 153.3, lat: 25, dec: 18, pole: [132.993, -6.163], from: 14, to: -9, start: 3, look: [-16, 6], fov: 58, key: 0.11,
    body: { name: 'Charon', wide: 3.7, az: -27, alt: 15, map: 'textures/moons/charon_low.webp', back: 0.45 },
  },
  {
    id: 'kepler16', name: 'Kepler-16b', place: tx('Bulutların üstü'), swatch: '#ff9d5c',
    title: 'Kepler-16b',
    lead: tx('İki yıldızın çevresinde dönen bir dünya: önce turuncu, sonra kırmızı Güneş batar.'),
    text: tx('Kepler’in 2011’de bulduğu ilk kesin çift Güneşli gezegen, Satürn boyunda bir gaz devidir. İki yıldız gökte birbirinden en çok 18 derece uzaklaşır; 41 günde bir yer değiştirir, araları kapanınca biri ötekini örter.'),
    source: tx('Yıldızlar ve yörünge: Doyle ve ark. 2011.'),
    guess: tx('hava, bulutlar ve günün uzunluğu; Satürn’e benzer sayıldı'),
    words: 'kepler 16b tatooine binary çift yıldız iki güneş double',
    R: 53_900, top: 520, gas: { of: tx('hidrojen ve helyum (kestirim)'), bar: 1, g: 14.5, mu: 2.3, T: 188, strength: 0.19 },
    haze: { tau: 0.08, height: 30, slope: 1.1, albedo: [0.88, 0.91, 0.94, 0.96, 0.97, 0.98, 0.985, 0.985], g: 0.62 },
    ground: { kind: 'deck', albedo: [0.55, 0.6, 0.64], deck: { top: 24, up: 20, cloud: [1.0, 0.95, 0.88], cover: 0.58, drift: [0.05, 0.02] } },
    stars: [
      { name: 'Kepler-16 A', T: 4450, radius: 0.649, au: 0.705, share: 1 },
      { name: 'Kepler-16 B', T: 3311, radius: 0.226, au: 0.74, share: 0.02, after: -11, beside: 5 },
    ],
    light: 0.3, day: 10.7, dayGuessed: true, lat: 12, dec: 0, from: 16, to: -20, start: 0.8, look: [-2, 6], fov: 44,
  },
  {
    id: 'trappist', name: 'TRAPPIST-1e', place: tx('Alacakaranlık kuşağı'), swatch: '#ff7a4d',
    title: 'TRAPPIST-1e',
    lead: tx('Güneş dört kat geniş ve hiç batmaz: alacakaranlık kuşağında hep ufuktadır.'),
    text: tx('Gezegen yıldızına hep aynı yüzünü döner. Günbatımını izlemek için beklemez, yürürsün: gece yüzüne doğru her 100 kilometrede yıldız bir derece alçalır. Gökteki öteki dünyalar kardeş gezegenlerdir; en yakını bazen Ay’dan büyük görünür.'),
    source: tx('Yıldız ve gezegenler: Agol ve ark. 2021. Kardeş gezegenler gerçek boylarında ve uzaklıklarında, seçilmiş bir andaki yerlerinde.'),
    guess: tx('hava ve arazi: Dünya’daki kadar azot varsayıldı; Webb’in gözlemleri bir havası olup olmadığını henüz kesinleştirmedi'),
    words: 'trappist 1e red dwarf kırmızı cüce tidally locked terminator kardeş gezegen',
    R: 5861, top: 90, gas: { of: tx('azot (varsayım)'), bar: 1, g: 8.0, mu: 28, T: 250, strength: 1.05 },
    haze: { tau: 0.05, height: 2, grains: { n: 1.42, k: [0, 0, 0, 0, 0, 0, 0, 0].map(() => 0.003), reff: 0.5, veff: 0.4 } },
    ground: { kind: 'made', made: 1, albedo: [0.12, 0.15, 0.18], colors: [[0.44, 0.33, 0.25], [0.56, 0.45, 0.36], [0.26, 0.22, 0.2]] },
    stars: [{ name: 'TRAPPIST-1', T: 2566, radius: 0.1192, au: 0.02925, share: 1 }],
    light: 0.65, day: null, lat: 0, dec: 0, from: 14, to: -9, start: 1.7, look: [-13, 7], fov: 50,
    siblings: [
      { name: 'TRAPPIST-1b', au: 0.01154, radius: 1.116, phase: 62 },
      { name: 'TRAPPIST-1c', au: 0.0158, radius: 1.097, phase: 75 },
      { name: 'TRAPPIST-1d', au: 0.02227, radius: 0.788, phase: 30 },
      { name: 'TRAPPIST-1f', au: 0.03849, radius: 1.045, phase: 70 },
    ],
  },
  {
    id: 'cancri', name: '55 Cancri e', place: tx('Lav denizi'), swatch: '#ffb13d',
    title: '55 Cancri e',
    lead: tx('Yıldızı bizim Güneş’ten altmış kat geniş görünür; altında kaya erimiş hâldedir.'),
    text: tx('Bir yılı on sekiz saat sürer. Gündüz yüzü kayayı eritecek kadar sıcaktır (Webb 1.500 derece dolayında ölçtü); yüzeyi büyük olasılıkla lavdır. Yıldız burada da batmaz; tamamını ufkun altına indirmek için gezegenin çevresinde binlerce kilometre yürümek gerekir.'),
    source: tx('Yörünge: Bourrier ve ark. 2018; sıcaklık ve hava: Webb, Hu ve ark. 2024.'),
    guess: tx('lavın görünüşü ve havanın kalınlığı (0,1 bar karbondioksit)'),
    words: '55 cancri e janssen lava lav magma super earth süper dünya',
    R: 11_945, top: 200, gas: { of: tx('karbondioksit (kestirim)'), bar: 0.1, g: 22.3, mu: 44, T: 1800, strength: 2.45 },
    haze: null,
    ground: { kind: 'sea', sea: 2, albedo: [0.04, 0.05, 0.06] },
    stars: [{ name: '55 Cancri A', T: 5172, radius: 0.943, au: 0.01544, share: 1 }],
    light: 2400, day: null, lat: 0, dec: 0, from: 24, to: -26, start: 5, look: [-10, 11], fov: 68,
  },
];
