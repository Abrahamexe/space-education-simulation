import { tx } from '../i18n/core.ts';

/** One nebula through three telescopes, on one frame (public/textures/bands, scripts/build-bands.mjs). */
export interface BandSet {
  id: string;
  name: string;
  /** Width over height. */
  aspect: number;
  /** What the comparison teaches. */
  lead: string;
  /** Visible, infrared, X-ray. */
  shown: readonly [BandPicture, BandPicture, BandPicture];
  credit: string;
}

export interface BandPicture {
  telescope: string;
  text: string;
}

export const BAND_NAMES = [
  { key: 'v', name: tx('Görünür ışık'), range: tx('0,4–0,7 µm'), color: '#8fe3a0' },
  { key: 'i', name: tx('Kızılötesi'), range: tx('0,7 µm’den uzun'), color: '#ff9a6b' },
  { key: 'x', name: tx('X-ışını'), range: tx('0,0001–0,01 µm'), color: '#a9a4ff' },
] as const;

export const BANDS: readonly BandSet[] = [
  {
    id: 'crab',
    name: tx('Yengeç Bulutsusu'),
    aspect: 1,
    lead: tx('1054’te patlayan yıldızın kalıntısı. Işığın enerjisi arttıkça bulutsu küçülür ve ortadaki pulsar ortaya çıkar.'),
    shown: [
      { telescope: 'Hubble', text: tx('Patlamada savrulan gazın ipliksi kabuğu.') },
      { telescope: 'Spitzer', text: tx('Pulsarın manyetik alanında dönen elektronların ışığı ve ılık toz.') },
      { telescope: 'Chandra', text: tx('Pulsarın çevresindeki halkalar ve iki yana fışkıran jetler: en enerjik parçacıklar.') },
    ],
    credit: 'X: NASA/CXC/SAO · Optical: NASA/STScI · IR: NASA/JPL-Caltech',
  },
  {
    id: 'casa',
    name: tx('Kassiopeia A'),
    aspect: 1800 / 1455,
    lead: tx('Yaklaşık 350 yıl önce patlayan bir yıldızın kalıntısı. Görünür ışıkta neredeyse hiçbir şey yok; öteki ikisinde bütün bir kabuk var.'),
    shown: [
      { telescope: 'Hubble', text: tx('Aradaki toz görünür ışığı keser: yıldızlar ve seçilmesi güç birkaç iplik.') },
      { telescope: 'Webb', text: tx('Patlamada oluşan toz ve yıldızın dağılan katmanları.') },
      { telescope: 'Chandra', text: tx('Şok dalgasının on milyonlarca dereceye ısıttığı gaz.') },
    ],
    credit: 'X: NASA/CXC/SAO · Optical: NASA/ESA/STScI · IR: NASA/ESA/CSA/STScI/Milisavljevic et al., NASA/JPL-Caltech · Processing: NASA/CXC/SAO/J. Schmidt, K. Arcand',
  },
  {
    id: 'tarantula',
    name: tx('Tarantula Bulutsusu'),
    aspect: 1800 / 1440,
    lead: tx('Komşu galaksimizdeki dev yıldız doğum bölgesi. Gaz ve tozdaki boşluklar, X-ışınında sıcak gazla doludur.'),
    shown: [
      { telescope: 'Hubble', text: tx('Genç yıldızların ışığıyla parlayan gaz ve gazın oyuk kenarları.') },
      { telescope: 'Spitzer', text: tx('Yıldızların ısıttığı toz bulutları.') },
      { telescope: 'Chandra', text: tx('Yıldız rüzgârları ve süpernovaların şişirdiği milyonlarca derecelik kabarcıklar.') },
    ],
    credit: 'X: NASA/CXC/PSU/L. Townsley et al. · Optical: NASA/STScI · IR: NASA/JPL/PSU/L. Townsley et al.',
  },
  {
    id: 'pillars',
    name: tx('Yaratılış Sütunları'),
    aspect: 1794 / 1800,
    lead: tx('Soğuk gaz ve toz sütunları. Görünür ışığı durdururlar; X-ışınında ise hiç görünmezler, yalnızca genç yıldızlar kalır.'),
    shown: [
      { telescope: 'Hubble', text: tx('Işığı geçirmeyen koyu toz ve parlayan kenarlar.') },
      { telescope: 'Webb', text: tx('Toz yarı saydamlaşır; uçlarındaki yeni doğan yıldızlar kızarır.') },
      { telescope: 'Chandra', text: tx('Sütunlar X-ışını yaymaz. Noktalar, taçları çok sıcak genç yıldızlardır.') },
    ],
    credit: 'X: NASA/CXC/SAO · IR: NASA/ESA/CSA/STScI · Optical: NASA, ESA/Hubble and the Hubble Heritage Team',
  },
];
