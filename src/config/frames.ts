import { tx } from '../i18n/core.ts';

export interface FrameSight {
  body: string;
  /** Its centre on the photograph (px of `size`), measured by fitting a circle to its lit limb. */
  px: readonly [number, number];
}

/** A photograph taken from a known place: which way it looked follows from the things on it. */
export interface Frame {
  id: string;
  /** NASA's number of it. */
  source: string;
  title: string;
  craft: string;
  /** Date and time (UTC). */
  t: string;
  /** The hour is not published: it is when the things stood as they do on the photograph. */
  fitted?: true;
  /** What the camera of the scene is set about, whose card it is. */
  body: string;
  /** Picture the measurements were made on (px); the file may be larger. */
  size: readonly [number, number];
  /** Focal length in px of `size`: from the things' true sizes, or the camera's own figure. */
  focal: number;
  sights: readonly FrameSight[];
  /** With one sight only: how far its north pole leans on the picture (deg, clockwise). */
  north?: number;
  /** Exposure of the glow round the hidden Sun, for a photograph taken long enough to catch it. */
  glow?: number;
  /** The turn or the scale of the picture is not known well: it is laid roughly. */
  rough?: true;
  lead: string;
  text: string;
  /** What is not as on the photograph, and why. */
  differs: string;
  credit: string;
}

/** Newest first. */
export const FRAMES: readonly Frame[] = [
  {
    id: 'eclipse26',
    source: 'art002e009301',
    title: tx('Ay’ın arkasından tutulma'),
    craft: 'artemis2',
    t: '2026-04-07T01:06:19Z',
    body: 'moon',
    size: [1920, 1280],
    focal: 1890,
    glow: 0.3,
    sights: [
      { body: 'moon', px: [782.1, 645.9] },
      { body: 'saturn', px: [1055, 899] },
      { body: 'mars', px: [1343, 950] },
      { body: 'mercury', px: [1614, 1079] },
    ],
    lead: tx('Artemis II’nin dört yolcusu, Ay’ın Güneş’i 54 dakika boyunca örtmesini izledi: Dünya’dan görülen en uzun tutulmanın yedi katı.'),
    text: tx('Sağ alta dizilen üç parlak nokta yıldız değil: Ay’dan uzaklaşarak Satürn, Mars ve Merkür. Ay’ın sol kenarını Dünya’nın ışığı hafifçe aydınlatır.'),
    differs: tx('Fotoğraf uzun pozla çekildi; bu yüzden Ay’ın çevresindeki ışık ve yıldızlar gözün göreceğinden parlaktır. Canlı görüntüdeki hâle, Güneş çevresindeki tozun ölçülmüş parlaklık eğrisiyle çizilir.'),
    credit: 'NASA / Artemis II',
  },
  {
    id: 'earthset26',
    source: 'art002e009287',
    title: tx('Dünya batarken'),
    craft: 'artemis2',
    t: '2026-04-06T22:41:37Z',
    body: 'moon',
    size: [1920, 1280],
    focal: 4389,
    sights: [
      { body: 'moon', px: [962.5, 1143.1] },
      { body: 'earth', px: [550.9, 306.8] },
    ],
    lead: tx('1972’den sonra Ay’ın arkasına geçen ilk insanlar, Dünya’nın Ay’ın ufkunda batışını gördü.'),
    text: tx('Orion, Ay’ın yüzeyinden yaklaşık 6.700 kilometre uzaktaydı. Dünya ise 413 bin kilometre ötede, ince bir hilaldi. Az sonra bağlantı kesildi ve dört yolcu kırk dakika Dünya’dan ayrı kaldı.'),
    differs: tx('Dünya’nın bulutları o güne ait değildir.'),
    credit: 'NASA / Artemis II',
  },
  {
    id: 'epic15',
    source: 'GSFC_20171208_Archive_e000670',
    title: tx('Ay, Dünya’nın önünden geçiyor'),
    craft: 'dscovr',
    t: '2015-07-16T21:35:00Z',
    fitted: true,
    body: 'earth',
    size: [2048, 2048],
    focal: 187500,
    sights: [
      { body: 'earth', px: [980, 1093] },
      { body: 'moon', px: [618, 1280] },
    ],
    lead: tx('1,5 milyon kilometreden, Güneş yönünden bakış: Ay’ın Dünya’dan hiç görünmeyen yüzü, dolunay hâlinde.'),
    text: tx('DSCOVR, Güneş ile Dünya arasındaki denge noktasının çevresinde durur; oradan Dünya da Ay da hep tam aydınlıktır. Ay’ın bu yüzünde, bizim gördüğümüz büyük koyu düzlükler neredeyse yoktur.'),
    differs: tx('Bulutlar o güne ait değildir. Fotoğraf yarım dakika arayla alınan üç renkten birleştirildi; Ay’ın sağ kenarındaki yeşil çizgi bundandır.'),
    credit: 'NASA / NOAA, DSCOVR EPIC',
  },
  {
    id: 'pluto15',
    source: 'PIA19952',
    title: tx('Plüton’un kalbi'),
    craft: 'newhorizons',
    t: '2015-07-14T11:11:00Z',
    body: 'pluto',
    size: [1920, 1920],
    focal: 23787,
    sights: [{ body: 'pluto', px: [968, 957] }],
    north: 0,
    lead: tx('Dokuz buçuk yıllık yolculuğun sonunda, geçişe 39 dakika kala: 85 yıl boyunca bir ışık noktası olan Plüton’un ilk ayrıntılı renkli yüzü.'),
    text: tx('Açık renkli “kalp”in batı yarısı Sputnik Planitia’dır: içinde azot buzunun ağır ağır döndüğü bir havza. New Horizons durmadı; saniyede 14 kilometreyle geçip gitti.'),
    differs: tx('Fotoğrafın renkleri güçlendirilmiştir; canlı görüntüde Plüton gözün göreceğine yakın renktedir.'),
    credit: 'NASA / JHUAPL / SwRI',
  },
  {
    id: 'saturn13',
    source: 'PIA17172',
    title: tx('Dünya’nın gülümsediği gün'),
    craft: 'cassini',
    t: '2013-07-19T22:20:00Z',
    fitted: true,
    body: 'saturn',
    size: [1920, 746],
    focal: 3570,
    sights: [
      { body: 'saturn', px: [960, 400] },
      { body: 'earth', px: [1177, 539] },
    ],
    lead: tx('Cassini Satürn’ün gölgesine girdi, geri döndü ve halkaların altındaki soluk noktayı çekti: Dünya.'),
    text: tx('Güneş Satürn’ün arkasındadır; halkalar içlerinden geçen ışıkla parlar. İnsanlar ilk kez uzaktan fotoğraflarının çekileceğini önceden biliyordu ve o dakikalarda gökyüzüne el salladı.'),
    differs: tx('Fotoğraf, dört saatte çekilen 141 karenin birleşimidir; saat, Dünya’nın yerine en iyi uyan andır. Dıştaki mavi E halkası uygulamada çizilmez.'),
    credit: 'NASA / JPL-Caltech / SSI',
  },
  {
    id: 'mars07',
    source: 'PIA10244',
    title: tx('Mars’tan bakınca'),
    craft: 'mro',
    t: '2007-10-03T22:00:00Z',
    fitted: true,
    body: 'earth',
    size: [800, 800],
    focal: 1_000_000,
    sights: [
      { body: 'earth', px: [155.4, 544.5] },
      { body: 'moon', px: [744.9, 182.8] },
    ],
    lead: tx('Mars’ın yüzeyini inceleyen kamera bir kez geriye çevrildi: 142 milyon kilometre ötede yarım bir Dünya ile yarım bir Ay.'),
    text: tx('Kamera, 300 kilometreden bir masa boyundaki şeyi seçebilen HiRISE’dır. Dünya’nın iç gezegenlerden biri olduğu buradan belli olur: Mars’tan bakınca o da Venüs gibi evre gösterir.'),
    differs: tx('Ay gerçekte Dünya’dan çok daha koyudur; iki cisim fotoğrafta ayrı ayrı parlatılmıştır.'),
    credit: 'NASA / JPL-Caltech / University of Arizona',
  },
  {
    id: 'dot90',
    source: 'PIA23645',
    title: tx('Soluk mavi nokta'),
    craft: 'voyager1',
    t: '1990-02-14T04:48:00Z',
    rough: true,
    body: 'earth',
    size: [1920, 1900],
    focal: 259500,
    sights: [{ body: 'earth', px: [1141.9, 987] }],
    north: 0,
    lead: tx('6 milyar kilometreden Dünya: bir pikselden küçük. Voyager 1, kamerası sonsuza dek kapatılmadan 34 dakika önce geriye baktı.'),
    text: tx('Bakışı Carl Sagan istedi. “O noktaya yeniden bakın,” diye yazdı sonra, “orası burası, orası evimiz, o biziz.” Noktanın üzerinden geçen ışık huzmesi, Güneş’e çok yakın bakıldığı için kameranın içinde saçılan güneş ışığıdır.'),
    differs: tx('Işık huzmeleri kameranın içinde oluştu, uzayda yoktur. Fotoğrafın ölçeği ve dönüklüğü yaklaşık yerleştirildi; Dünya’nın yeri doğrudur.'),
    credit: 'NASA / JPL-Caltech',
  },
  {
    id: 'triton89',
    source: 'PIA02215',
    title: tx('İki hilal: Neptün ve Triton'),
    craft: 'voyager2',
    t: '1989-08-28T10:57:00Z',
    fitted: true,
    body: 'triton',
    size: [800, 600],
    focal: 125600,
    sights: [
      { body: 'triton', px: [404.3, 372.9] },
      { body: 'neptune', px: [510.6, -356.6] },
    ],
    lead: tx('Voyager 2’nin son gezegenine veda bakışı: en yakın geçişten üç gün sonra, arkadan.'),
    text: tx('Güneş, Neptün’ün öte yanındadır; o yüzden ikisi de hilaldir. O günden beri Neptün’e hiçbir araç gitmedi.'),
    differs: tx('Siyah gökyüzündeki hafif kızıllık, karanlıkta parlatılmış fotoğrafın gürültüsüdür.'),
    credit: 'NASA / JPL',
  },
  {
    id: 'neptune89',
    source: 'PIA01492',
    title: tx('Neptün, yaklaşırken'),
    craft: 'voyager2',
    t: '1989-08-20T07:56:00Z',
    body: 'neptune',
    size: [2188, 2185],
    focal: 274000,
    sights: [{ body: 'neptune', px: [1080.7, 1121.4] }],
    north: 16,
    lead: tx('En yakın geçişe 4 gün 20 saat kala, 7 milyon kilometreden: Neptün’ün tek parça çekilen son görüntülerinden biri.'),
    text: tx('Ortadaki Büyük Koyu Leke, Dünya boyunda bir fırtınaydı. Hubble 1994’te baktığında yerinde yoktu.'),
    differs: tx('Fotoğrafın mavisi, bulutlar seçilsin diye güçlendirilmişti; Neptün’ün gerçek rengi canlı görüntüdeki gibi soluktur. Lekenin yeri uygulamada günü gününe izlenmez.'),
    credit: 'NASA / JPL',
  },
  {
    id: 'jupiter79',
    source: 'PIA00144',
    title: tx('Jüpiter’in önünde Io ve Europa'),
    craft: 'voyager1',
    t: '1979-02-13T05:57:00Z',
    fitted: true,
    body: 'jupiter',
    size: [820, 540],
    focal: 126000,
    sights: [
      { body: 'jupiter', px: [289, 44.2] },
      { body: 'io', px: [140.1, 237.3] },
      { body: 'europa', px: [433, 251.2] },
    ],
    lead: tx('Voyager 1, Jüpiter’e üç hafta uzaktayken: solda Büyük Kırmızı Leke’nin önünde Io, sağda Europa.'),
    text: tx('Bu kareden yaklaşık üç hafta sonra aynı araç Io’da patlayan yanardağları buldu: Dünya dışında görülen ilk etkin yanardağlar.'),
    differs: tx('Uydular hesaplanan yerlerindedir. Jüpiter’in lekeleri yıllar içinde kayar; uygulamadaki harita o güne ait değildir.'),
    credit: 'NASA / JPL',
  },
  {
    id: 'crescents77',
    source: 'PIA00013',
    title: tx('Dünya ile Ay, ilk kez aynı karede'),
    craft: 'voyager1',
    t: '1977-09-18T22:20:00Z',
    fitted: true,
    body: 'earth',
    size: [565, 790],
    focal: 128000,
    sights: [
      { body: 'earth', px: [253.8, 679.7] },
      { body: 'moon', px: [139.5, 134.9] },
    ],
    lead: tx('Fırlatılışından 13 gün sonra Voyager 1 geriye döndü ve ikisini birden çeken ilk araç oldu.'),
    text: tx('Araç, geceyi yaşayan Everest’in tam üzerindeydi. Ay, Dünya’nın arkasında, ondan yaklaşık 365 bin kilometre daha uzaktadır.'),
    differs: tx('Ay fotoğrafta üç kat parlatılmıştır, yoksa seçilmezdi. Bulutlar o güne ait değildir.'),
    credit: 'NASA / JPL',
  },
];
