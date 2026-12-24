import { tx } from '../i18n/core.ts';
import type { Site } from './astro';
import type { World } from './worldSky';

/**
 * Landing sites whose ground is built from measured elevations (scripts/build-worlds.mjs). Coordinates:
 * Wagner et al. 2017 (Apollo, LROC), NASA/JPL (Perseverance, Curiosity). `look`: first view (deg).
 */
export interface WorldSite {
  id: string;
  world: World;
  name: string;
  region: string;
  site: Site;
  landed: string;
  look: { az: number; alt: number; fov: number };
  /** Camera's opening against the other sites (Jezero's floor is dark). */
  exposure?: number;
  text: string;
  source: string;
}

const MOON_SOURCE = tx('Yükseklik: LRO NAC stereo modeli (NASA/GSFC/Arizona State Üniversitesi) ve LOLA lazer altimetresi. Yer dokusu: NAC yörünge fotoğrafları.');
const MARS_SOURCE = tx('Yükseklik: HiRISE stereo modeli (NASA/JPL/Arizona Üniversitesi, USGS) ve HRSC–MOLA (ESA/DLR/FU Berlin). Yer dokusu: HiRISE yörünge fotoğrafları.');

export const WORLD_SITES: WorldSite[] = [
  {
    id: 'apollo11', world: 'Moon', name: 'Apollo 11', region: tx('Sükûnet Denizi'), landed: '1969-07-20',
    site: { latDeg: 0.67416, lonDeg: 23.47314, heightM: 0 }, look: { az: 250, alt: 12, fov: 75 },
    text: tx('İnsanın Ay\'a ilk ayak bastığı yer: eski bir lav ovası. Ufuk yakın ve neredeyse düz.'),
    source: MOON_SOURCE,
  },
  {
    id: 'apollo15', world: 'Moon', name: 'Apollo 15', region: tx('Hadley Vadisi'), landed: '1971-07-30',
    site: { latDeg: 26.13239, lonDeg: 3.6333, heightM: 0 }, look: { az: 160, alt: 12, fov: 75 },
    text: tx('Apennin Dağları\'nın eteği. Güneydeki Hadley Dağı Deltası ovadan yaklaşık 3,5 km yükselir; batıda kıvrılan Hadley Vadisi uzanır.'),
    source: MOON_SOURCE,
  },
  {
    id: 'apollo17', world: 'Moon', name: 'Apollo 17', region: tx('Taurus–Littrow Vadisi'), landed: '1972-12-11',
    site: { latDeg: 20.1911, lonDeg: 30.7723, heightM: 0 }, look: { az: 250, alt: 14, fov: 80 },
    text: tx('İnsanın Ay\'daki son durağı: iki yanında 2 km\'yi aşan dağlar bulunan bir vadi. Güneybatıda Güney Masifi, kuzeyde Kuzey Masifi yükselir.'),
    source: MOON_SOURCE,
  },
  {
    id: 'jezero', world: 'Mars', name: 'Perseverance', region: tx('Jezero Krateri'), landed: '2021-02-18',
    site: { latDeg: 18.4447, lonDeg: 77.4508, heightM: 0 }, look: { az: 290, alt: 8, fov: 75 }, exposure: 1.7,
    text: tx('Eski bir göl yatağı. Kuzeybatıda, kratere dökülen ırmağın bıraktığı delta; arkasında krater kenarı.'),
    source: MARS_SOURCE,
  },
  {
    id: 'gale', world: 'Mars', name: 'Curiosity', region: tx('Gale Krateri'), landed: '2012-08-06',
    site: { latDeg: -4.5895, lonDeg: 137.4417, heightM: 0 }, look: { az: 150, alt: 10, fov: 75 },
    text: tx('Güneyde, krater tabanından yaklaşık 5 km yükselen Aeolis Dağı (Sharp Dağı); kuzeyde krater kenarı.'),
    source: MARS_SOURCE,
  },
];

export const worldSite = (idOrName: string | undefined): WorldSite | undefined => WORLD_SITES.find((w) => w.id === idOrName || w.name === idOrName);
/** Said on every site's card. */
export const WORLD_NOTE = {
  Moon: tx('Kestirim: fotoğrafların gösteremediği küçük taşlar, çukurlar ve ince pürüz, sayım istatistiklerine göre serpiştirildi. İniş aracı çizilmedi. Güneş gökteyken yıldızlar aslında göz kamaşması yüzünden seçilmez; burada gösteriliyor.'),
  Mars: tx('Kestirim: küçük taşlar, çukurlar ve ince pürüz serpiştirildi; toz sisinin yoğunluğu ve göğün rengi yüzey fotoğraflarına bakılarak seçildi. Araç çizilmedi.'),
};
