import { tx } from '../i18n/core.ts';
import type { PlaceGroup } from './universeMenu.ts';
/**
 * Universe map (src/universe): scale presets and landmarks. Positions are
 * RA/Dec (J2000, degrees) with a distance: Mpc for the nearby universe
 * (cz / H0, H0 = 70), or a redshift for the far one (comoving distance,
 * flat ΛCDM, Ωm = 0.3), as in scripts/build-universe.mjs.
 */

export const H0 = 70;
export const OMEGA_M = 0.3;
const C_KMS = 299_792.458;

/** Comoving distance (Mpc) for a redshift. */
export function comovingMpc(z: number): number {
  const n = Math.max(64, Math.ceil(z * 40));
  let s = 0;
  for (let i = 0; i < n; i++) {
    const zi = ((i + 0.5) / n) * z;
    s += 1 / Math.sqrt(OMEGA_M * (1 + zi) ** 3 + (1 - OMEGA_M) + 8.4e-5 * (1 + zi) ** 4);
  }
  return ((C_KMS / H0) * s * z) / n;
}

/** Light years per megaparsec. */
export const LY_PER_MPC = 3.2616e6;

/** Radius of the last-scattering surface (the CMB), comoving Mpc. */
export const CMB_RADIUS_MPC = comovingMpc(1090);

export const UNIVERSE_VIEW = {
  /** Camera distance where the hand-over from the galaxy view happens (Mpc). */
  entryMpc: 4,
  /** Closest zoom and farthest (Mpc). */
  minMpc: 0.05,
  maxMpc: 60_000,
  /** Layers fade with the camera distance from the Milky Way (Mpc): [in from, full at] or [full until, gone at]. */
  localGroupFade: [12, 40] as const,
  twoMrsFade: [2, 8] as const,
  sdssFade: [120, 400] as const,
  cmbFade: [1500, 6000] as const,
  flowFade: [6, 20] as const,
};

export interface Scale {
  id: string;
  name: string;
  /** Pivot (Mpc, equatorial RA/Dec/dist), framing distance and view side. */
  ra: number;
  dec: number;
  distMpc: number;
  frameMpc: number;
  /** Look from this sky direction (RA/Dec of the camera side); default: above the supergalactic plane. */
  view?: readonly [number, number];
  text: string;
}

export const SCALES: readonly Scale[] = [
  {
    id: 'local',
    name: tx('Yerel Grup'),
    ra: 10.68,
    dec: 41.27,
    distMpc: 0.38,
    frameMpc: 3.4,
    // From here the galaxies stand clear of each other (the Milky Way and Andromeda side by side).
    view: [330, -25],
    text: tx('Samanyolu, Andromeda ve Üçgen ile çevrelerindeki yüzü aşkın cüce galaksi. Yaklaşık 10 milyon ışık yılı genişliğinde.'),
  },
  {
    id: 'laniakea',
    name: 'Laniakea',
    ra: 220,
    dec: -45,
    distMpc: 40,
    frameMpc: 330,
    text: tx('Bizim üstkümemiz: yaklaşık 100 bin galaksi, 520 milyon ışık yılı çapında. Çizgiler galaksilerin aktığı yolları gösterir: turuncular bizim havzamızdaki Büyük Çekici’ye, yeşiller Perseus–Balıklar’a, pembeler Saç Kümesi’ne gider. Beyaz yol Samanyolu’nunkidir. Bir çizgiye tıklayınca hızı ve gittiği yer açılır.'),
  },
  {
    id: 'web',
    name: tx('Kozmik ağ'),
    ra: 185,
    dec: 30,
    distMpc: 380,
    frameMpc: 1100,
    // From the north celestial pole: the SDSS wedge seen face-on, as in its famous maps.
    view: [180, 90],
    text: tx('Galaksiler duvarlar ve ipliklerden oluşan bir ağ üzerinde dizilir; aralarında devasa boşluklar vardır. Noktalar SDSS’in ölçtüğü gerçek galaksilerdir.'),
  },
  {
    id: 'observable',
    name: tx('Gözlenebilir evren'),
    ra: 0,
    dec: 30,
    distMpc: 0,
    frameMpc: 52_000,
    text: tx('Işığının bize ulaşabildiği her şey: 93 milyar ışık yılı çapında bir küre. Kenarında Büyük Patlama’dan 380 bin yıl sonra salınan ışık, kozmik mikrodalga arka plan var.'),
  },
];

export interface Landmark {
  id: string;
  name: string;
  kind: 'cluster' | 'supercluster' | 'attractor' | 'void' | 'wall' | 'quasar' | 'galaxy' | 'home' | 'edge' | 'evidence' | 'spot' | 'blackhole' | 'nebula' | 'star';
  /** Heading of the menu, where the kind alone does not say (universeMenu.ts). */
  group?: PlaceGroup;
  ra: number;
  dec: number;
  /** Distance (Mpc), or a redshift (comoving distance). */
  distMpc?: number;
  z?: number;
  /** Shown while the camera is within [min, max] Mpc of the Milky Way. */
  range: readonly [number, number];
  /** Named only while the camera is within this distance of it (Mpc): one of many. */
  nearMpc?: number;
  type: string;
  text: string;
  /** Framing distance when flown to (Mpc). */
  frameMpc: number;
  /** Voids: radius of the sphere drawn in the "Boşluklar" layer (comoving Mpc). */
  radiusMpc?: number;
}

export const LANDMARKS: readonly Landmark[] = [
  {
    id: 'mw',
    name: tx('Samanyolu · buradasınız'),
    kind: 'home',
    ra: 266.4,
    dec: -28.9,
    distMpc: 0,
    range: [0, 400],
    type: tx('Bizim galaksimiz'),
    text: tx('Güneş, Samanyolu’nun bir sarmal kolunda, merkezden 26 bin ışık yılı uzakta. Disk yaklaşık 100 bin ışık yılı genişliğinde; uzaklaştıkça Yerel Grup’taki komşularıyla birlikte tek bir noktaya dönüşür.'),
    frameMpc: 0.09,
  },
  {
    id: 'virgo',
    name: tx('Başak Kümesi'),
    kind: 'cluster',
    ra: 187.7,
    dec: 12.4,
    distMpc: 16.5,
    range: [6, 700],
    type: tx('Galaksi kümesi · ~1500 galaksi'),
    text: tx('En yakın büyük küme. Yerel Grup ona doğru saniyede yaklaşık 250 km hızla düşüyor; M87 bu kümenin merkezinde.'),
    frameMpc: 18,
  },
  {
    id: 'localvoid',
    name: tx('Yerel Boşluk'),
    kind: 'void',
    // Centre nudged to where 2MRS is emptiest (inside: ~11% of the galaxies of neighbouring spheres).
    ra: 292,
    dec: 5,
    distMpc: 24,
    radiusMpc: 18,
    range: [10, 300],
    type: tx('Kozmik boşluk · Tully ve Fisher 1987 · ~120 milyon ışık yılı çapında'),
    text: tx('Yerel Grup’un hemen yanındaki neredeyse boş bölge: içinde, yanındaki aynı büyüklükteki bölgelerin onda biri kadar galaksi var. Boşluklar genişler; Samanyolu da ondan saniyede ~260 km hızla uzaklaşıyor, Büyük Çekici’ye doğru itilmemizin bir kısmı aslında bu boşluğun “itmesi”.'),
    frameMpc: 70,
  },
  {
    id: 'm81grp',
    name: tx('M81 Grubu'),
    kind: 'cluster',
    group: 'groups',
    ra: 148.89,
    dec: 69.07,
    distMpc: 3.6,
    range: [2, 60],
    type: tx('Galaksi grubu · komşumuz'),
    text: tx('M81, M82 ve NGC 2403 ile onlarca cüce galaksi. Büyükler birbirinin yakınından geçtiği için aralarında hidrojen gazından köprüler uzanıyor.'),
    frameMpc: 2.4,
  },
  {
    id: 'sculptorgrp',
    name: tx('Heykeltıraş Grubu'),
    kind: 'cluster',
    group: 'groups',
    ra: 11.9,
    dec: -25.3,
    distMpc: 3.7,
    range: [2, 60],
    type: tx('Galaksi grubu · komşumuz'),
    text: tx('Yerel Grup’un en yakın komşularından: NGC 253, NGC 247 ve NGC 7793. Birbirine sıkı bağlı bir gruptan çok, bize doğru uzanan gevşek bir galaksi dizisi.'),
    frameMpc: 2.4,
  },
  {
    id: 'cengrp',
    name: tx('Erboğa A Grubu'),
    kind: 'cluster',
    group: 'groups',
    ra: 201.4,
    dec: -43.0,
    distMpc: 3.8,
    range: [2, 60],
    type: tx('Galaksi grubu · komşumuz'),
    text: tx('Erboğa A’nın çevresinde toplanan galaksiler; biraz ötesinde M83’ün kendi küçük grubu var. NGC 4945 de bu grupta.'),
    frameMpc: 2.4,
  },
  {
    id: 'm101grp',
    name: tx('M101 Grubu'),
    kind: 'cluster',
    group: 'groups',
    ra: 210.8,
    dec: 54.35,
    distMpc: 6.7,
    range: [2, 60],
    type: tx('Galaksi grubu'),
    text: tx('Fırıldak Galaksisi M101 ile küçük arkadaşları. M101’in bir yana kaymış kolları bu komşuların çekiminden.'),
    frameMpc: 2.4,
  },
  {
    id: 'm51grp',
    name: tx('M51 Grubu'),
    kind: 'cluster',
    group: 'groups',
    ra: 201.5,
    dec: 45.0,
    distMpc: 8.7,
    range: [2, 60],
    type: tx('Galaksi grubu'),
    text: tx('Girdap Galaksisi M51 ile Ayçiçeği Galaksisi M63’ün başını çektiği küçük grup.'),
    frameMpc: 2.4,
  },
  {
    id: 'leotriplet',
    name: tx('Aslan Üçlüsü'),
    kind: 'cluster',
    group: 'groups',
    ra: 170.06,
    dec: 13.2,
    distMpc: 10.6,
    range: [2, 60],
    type: tx('Galaksi grubu'),
    text: tx('M65, M66 ve NGC 3628: gökyüzünde tek bir teleskop karesine sığan üç sarmal. M66 ile NGC 3628 geçmişte birbirine çok yaklaşmış.'),
    frameMpc: 2.4,
  },
  {
    id: 'leo1grp',
    name: tx('Aslan I Grubu'),
    kind: 'cluster',
    group: 'groups',
    ra: 161.7,
    dec: 12.2,
    distMpc: 10.6,
    range: [2, 60],
    type: tx('Galaksi grubu'),
    text: tx('M95, M96 ve eliptik M105’in bulunduğu grup. Yakın evrende hem parlak sarmal hem parlak eliptik barındıran en yakın gruplardan.'),
    frameMpc: 2.4,
  },
  {
    id: 'umacl',
    name: tx('Büyük Ayı Kümesi'),
    kind: 'cluster',
    ra: 178.0,
    dec: 49.0,
    distMpc: 18.6,
    range: [6, 500],
    type: tx('Galaksi kümesi · gevşek'),
    text: tx('Hemen hepsi sarmal olan onlarca galaksinin gevşek topluluğu; M109 en parlaklarından. Başak Kümesi kadar kalabalık değil, ortasında sıcak gaz da yok.'),
    frameMpc: 8,
  },
  {
    id: 'fornaxcl',
    name: tx('Fırın Kümesi'),
    kind: 'cluster',
    ra: 54.62,
    dec: -35.45,
    distMpc: 20,
    range: [6, 500],
    type: tx('Galaksi kümesi · en az 50 büyük galaksi'),
    text: tx('Başak’tan sonra bize en yakın zengin küme: daha küçük ama daha sıkı. Ortasında dev eliptik NGC 1399, kenarında Fırın A var.'),
    frameMpc: 8,
  },
  {
    id: 'antlia',
    name: tx('Pompa Kümesi'),
    kind: 'cluster',
    ra: 157.5,
    dec: -35.32,
    distMpc: 35.2,
    range: [6, 500],
    type: tx('Galaksi kümesi'),
    text: tx('Bize en yakın üçüncü zengin küme. Ortasında birbirine yaklaşan iki dev eliptik var: NGC 3258 ve NGC 3268.'),
    frameMpc: 8,
  },
  {
    id: 'centaurus',
    name: tx('Erboğa Kümesi'),
    kind: 'cluster',
    ra: 192.2,
    dec: -41.3,
    distMpc: 48.8,
    range: [15, 900],
    type: tx('Galaksi kümesi (Abell 3526)'),
    text: tx('Büyük Çekici’ye giden akış hattı üzerinde, Laniakea’nın yoğun bölgelerinden biri.'),
    frameMpc: 30,
  },
  {
    id: 'hydra',
    name: tx('Su Yılanı Kümesi'),
    kind: 'cluster',
    ra: 159.2,
    dec: -27.5,
    distMpc: 54,
    range: [15, 900],
    type: tx('Galaksi kümesi (Abell 1060)'),
    text: tx('Erboğa ile birlikte Hydra–Centaurus üstkümesini oluşturur.'),
    frameMpc: 30,
  },
  {
    id: 'ga',
    name: tx('Büyük Çekici'),
    kind: 'attractor',
    ra: 243.6,
    dec: -60.9,
    distMpc: 66,
    range: [15, 1500],
    type: tx('Laniakea’nın çekim merkezi · Norma Kümesi'),
    text: tx('Laniakea’daki galaksilerin akışının yöneldiği bölge. Samanyolu diskinin arkasında kaldığı için optik olarak zor görülür; varlığı galaksilerin hızlarından anlaşıldı. Merkezinde Norma Kümesi (Abell 3627) var.'),
    frameMpc: 60,
  },
  {
    id: 'perseus',
    name: tx('Perseus–Balıklar Üstkümesi'),
    kind: 'supercluster',
    ra: 49.95,
    dec: 41.5,
    distMpc: 76.7,
    range: [20, 1500],
    type: tx('Üstküme · Laniakea’nın komşusu'),
    text: tx('Laniakea’nın sınırının öte yanındaki uzun galaksi zinciri. Oradaki galaksiler bizim çekim havzamıza değil, kendi merkezlerine akar.'),
    frameMpc: 80,
  },
  {
    id: 'coma',
    name: tx('Saç Kümesi'),
    kind: 'cluster',
    ra: 194.95,
    dec: 27.98,
    distMpc: 99,
    range: [25, 1500],
    type: tx('Zengin galaksi kümesi · 1000+ galaksi'),
    text: tx('Fritz Zwicky 1933’te bu kümedeki galaksilerin çok hızlı hareket ettiğini görüp ilk kez “karanlık madde” fikrini ortaya attı.'),
    frameMpc: 40,
  },
  {
    id: 'cfa2wall',
    name: tx('CfA2 Büyük Duvarı'),
    kind: 'wall',
    ra: 180,
    dec: 30,
    distMpc: 95,
    range: [40, 2000],
    type: tx('Galaksi duvarı · ~500 milyon ışık yılı'),
    text: tx('1989’da keşfedilen ilk büyük “duvar”: Saç Kümesi’nden geçen ince, uzun bir galaksi tabakası.'),
    frameMpc: 160,
  },
  {
    id: 'shapley',
    name: tx('Shapley Üstkümesi'),
    kind: 'supercluster',
    ra: 202,
    dec: -31.5,
    distMpc: 206,
    range: [60, 3000],
    type: tx('Yakın evrenin en büyük kütle yoğunlaşması'),
    text: tx('Büyük Çekici’nin de ötesinde, Yerel Grup’un hareketinin bir kısmını da açıklayan dev bir küme topluluğu.'),
    frameMpc: 150,
  },
  {
    id: 'bootes',
    name: tx('Çoban Boşluğu (Boötes)'),
    kind: 'void',
    // Centre nudged to where SDSS is emptiest (inside: ~39% of neighbouring spheres in our sample).
    ra: 222,
    dec: 46,
    z: 0.052,
    radiusMpc: 50,
    range: [80, 3000],
    type: tx('Dev boşluk · Kirshner ve ark. 1981 · ~330 milyon ışık yılı çapında'),
    text: tx('“Büyük Hiçlik”: bu büyüklükte bir bölgede ~2000 galaksi beklenirken ilk taramalarda yalnızca birkaç düzine bulundu (bugün ~60). Yaklaşık 700 milyon ışık yılı uzakta. Bilinen en büyük boşluklardan; muhtemelen küçük boşlukların birleşmesiyle büyüdü.'),
    frameMpc: 260,
  },
  {
    id: 'giantvoid',
    name: tx('Dev Boşluk (Av Köpekleri)'),
    kind: 'void',
    // Approximate (AR-Lp 36, Kopylov & Kopylova 1988); SDSS is ~40% emptier slightly further out.
    ra: 200,
    dec: 39,
    z: 0.12,
    radiusMpc: 150,
    range: [200, 6000],
    type: tx('Süper boşluk (yaklaşık konum) · ~1 milyar ışık yılı çapında'),
    text: tx('Av Köpekleri takımyıldızı yönünde, zengin galaksi kümelerinin neredeyse hiç olmadığı dev bir bölge. Tam bir “boşluk” değil: galaksi yoğunluğu ortalamanın altında, ama büyük kümeler yok denecek kadar az.'),
    frameMpc: 800,
  },
  {
    id: 'eridanus',
    name: tx('Eridanus Süper Boşluğu'),
    kind: 'void',
    ra: 48.8,
    dec: -19.6,
    z: 0.22,
    radiusMpc: 300,
    range: [300, 9000],
    type: tx('Süper boşluk (tartışmalı) · Szapudi ve ark. 2015'),
    text: tx('Kozmik mikrodalga arka ışımadaki “Soğuk Nokta”nın tam önünde bulunan, ~2 milyar ışık yılı çapında seyrek bir bölge. Işık genişleyen boşluktan geçerken enerji kaybeder; ama bu etki Soğuk Nokta’nın ancak küçük bir kısmını açıklıyor ve sonraki taramalar tek bir dev boşluk yerine birkaç küçük boşluk buldu: tartışma sürüyor.'),
    frameMpc: 1500,
  },
  {
    id: 'kbc',
    name: tx('KBC Boşluğu (içindeyiz?)'),
    kind: 'void',
    ra: 0,
    dec: 0,
    distMpc: 0.001,
    radiusMpc: 300,
    range: [700, 9000],
    type: tx('Yerel seyrek bölge (tartışmalı) · Keenan, Barger ve Cowie 2013'),
    text: tx('Galaksi sayımları, Samanyolu’nu çevreleyen ~600 Mpc çaplı bölgenin ortalamadan %20–30 seyrek olabileceğini gösterdi. Doğruysa yerel genişleme biraz hızlı ölçülür: Hubble gerilimini açıklamaya aday. Ama bu kadar büyük bir boşluk standart kozmolojide çok nadir olmalı; birçok çalışma onu görmüyor.'),
    frameMpc: 1800,
  },
  {
    id: 'sloanwall',
    name: tx('Sloan Büyük Duvarı'),
    kind: 'wall',
    ra: 195,
    dec: 0,
    z: 0.073,
    range: [120, 4000],
    type: tx('Galaksi duvarı · ~1,4 milyar ışık yılı'),
    text: tx('SDSS haritasında görülen dev galaksi tabakası; bilinen en büyük yapılardan biri.'),
    frameMpc: 450,
  },
  {
    id: '3c273',
    name: '3C 273',
    kind: 'quasar',
    group: 'holes',
    ra: 187.28,
    dec: 2.05,
    z: 0.158,
    range: [300, 30_000],
    type: tx('İlk tanımlanan kuasar'),
    text: tx('Bir galaksinin merkezindeki kara deliğin beslenirken saçtığı ışık; Güneş’in 4 trilyon katı parlak.'),
    frameMpc: 300,
  },
  {
    id: 'bullet',
    name: tx('Mermi Kümesi'),
    kind: 'evidence',
    ra: 104.63,
    dec: -55.95,
    z: 0.296,
    range: [150, 60_000],
    type: tx('Çarpışan iki galaksi kümesi · karanlık madde kanıtı'),
    text: tx('Gazı (pembe) ile kütlesi (mavi) birbirinden ayrılmış küme: karanlık maddenin en doğrudan kanıtı.'),
    frameMpc: 7,
  },
  {
    id: 'a1689',
    name: 'Abell 1689',
    kind: 'evidence',
    ra: 197.873,
    dec: -1.341,
    z: 0.183,
    range: [150, 60_000],
    type: tx('Kütleçekimsel mercek · karanlık madde kanıtı'),
    text: tx('Arkasındaki galaksilerin ışığını büken dev küme; bükülme, görünenden çok daha fazla kütle olduğunu gösterir.'),
    frameMpc: 1.8,
  },
  {
    id: 'hcbwall',
    name: tx('Herkül–Kuzey Taç Büyük Duvarı'),
    kind: 'wall',
    ra: 245,
    dec: 30,
    z: 2,
    range: [1500, 60_000],
    type: tx('Bilinen en büyük yapı adayı · ~10 milyar ışık yılı'),
    text: tx('Gama ışını patlamalarının yoğunlaştığı dev bölge. Gerçek bir yapı mı, istatistik bir tesadüf mü hâlâ tartışılıyor.'),
    frameMpc: 6000,
  },
  {
    id: 'ton618',
    name: 'TON 618',
    kind: 'quasar',
    group: 'holes',
    ra: 187.104,
    dec: 31.47,
    z: 2.219,
    range: [1500, 60_000],
    type: tx('Kuasar · en ağır kara deliklerden biri'),
    text: tx('66 milyar Güneş kütleli kara deliğin beslendiği kuasar. Işığı bize 10,8 milyar yılda ulaştı.'),
    frameMpc: 3000,
  },
  {
    id: 'gnz11',
    name: 'GN-z11',
    kind: 'galaxy',
    ra: 189.106,
    dec: 62.242,
    z: 10.6,
    range: [3000, 60_000],
    type: tx('Çok erken bir galaksi'),
    text: tx('Büyük Patlama’dan yalnızca 430 milyon yıl sonraki hâliyle görüyoruz.'),
    frameMpc: 4000,
  },
  {
    id: 'macs0647jd',
    name: 'MACS0647-JD',
    kind: 'galaxy',
    ra: 101.982,
    dec: 70.243,
    z: 10.17,
    range: [3000, 60_000],
    type: tx('Mercekle büyütülmüş çok erken galaksi'),
    text: tx('Evren 430 milyon yaşındayken: önündeki galaksi kümesinin merceği onu üç kez gösteriyor; Webb iki parçadan oluştuğunu gördü.'),
    frameMpc: 4000,
  },
  {
    id: 'jades14',
    name: 'JADES-GS-z14-0',
    kind: 'galaxy',
    ra: 53.083,
    dec: -27.856,
    z: 14.32,
    range: [3000, 60_000],
    type: tx('Bilinen en uzak galaksilerden biri (Webb)'),
    text: tx('James Webb’in bulduğu, Büyük Patlama’dan yaklaşık 290 milyon yıl sonraki galaksi.'),
    frameMpc: 4000,
  },
  // ---- 2026-12-07: superclusters and the largest structures --------------------------------------
  {
    // Ophiuchus cluster (z = 0.028): a radio fossil and a cavity edge 1.5 Mpc out, carved by the
    // biggest AGN outburst known (Giacintucci et al. 2020, ApJ 891, 1).
    id: 'ophiuchus',
    name: tx('Yılancı Kümesi patlaması'),
    kind: 'cluster',
    ra: 258.11,
    dec: -23.37,
    z: 0.028,
    range: [25, 1500],
    type: tx('Galaksi kümesi · bilinen en büyük kara delik patlamasının izi'),
    text: tx('Kümenin merkezindeki kara delik, sıcak gazın içinde 15 Samanyolu sığacak büyüklükte bir oyuk açmış. X-ışını (Chandra, XMM) ve radyo (MWA, GMRT) gözlemleri, bunun için gereken enerjinin bilinen her kara delik patlamasının beş katı olduğunu gösterdi.'),
    frameMpc: 12,
  },
  {
    // Dipole Repeller: Hoffman et al. 2017 (Nature Astronomy 1, 0036): sgl ~ 334°, sgb ~ 39°,
    // cz ~ 14 000-16 000 km/s, opposite the Shapley attractor (converted to RA/Dec here).
    id: 'repeller',
    name: tx('Dipol İtici'),
    kind: 'void',
    ra: 336.0,
    dec: 38.8,
    distMpc: 200,
    range: [40, 3000],
    type: tx('Bizi iten boşluk · Hoffman ve ark. 2017'),
    text: tx('Yerel Grup saniyede 630 km hızla hareket ediyor. Bu hızın bir kısmını Shapley Üstkümesi’nin çekimi veriyor; geri kalanını ise tam ters yönde, çevresinden seyrek bir bölge. Boşluk kendisi itmez; ama içinde madde az olduğu için çevresindeki madde onu bırakıp yoğun yerlere çekilir. Galaksi akışlarının haritası bu “itici”yi ortaya çıkardı.'),
    frameMpc: 400,
  },
  {
    // Vela supercluster: Kraan-Korteweg et al. 2017 (MNRAS 466, L29): l ≈ 272.5°, b ≈ 0°, cz ≈ 18 000 km/s.
    id: 'vela',
    name: tx('Yelken Üstkümesi'),
    kind: 'supercluster',
    ra: 140.7,
    dec: -50.1,
    z: 0.06,
    range: [60, 3000],
    type: tx('Üstküme · Samanyolu’nun tozunun ardında · 2016’da bulundu'),
    text: tx('Samanyolu’nun diski, gökyüzünün bir şeridini tozuyla örter: “kaçınma bölgesi”. Yelken Üstkümesi bu şeridin tam arkasında saklanıyordu; tayf ölçümleri ve kızılötesi taramalar onu ancak 2016’da ortaya çıkardı. Kütlesi Shapley Üstkümesi’ne yakın olabilir.'),
    frameMpc: 450,
  },
  {
    // Pisces–Cetus Supercluster Complex: Tully 1987 (ApJ 323, 1); centre approximate.
    id: 'piscescetus',
    name: tx('Balıklar–Balina Üstküme Kompleksi'),
    kind: 'supercluster',
    ra: 15,
    dec: -10,
    z: 0.06,
    range: [120, 4000],
    type: tx('Üstküme ağı · ~1 milyar ışık yılı · yaklaşık konum'),
    text: tx('Laniakea’yı da içine alan, birkaç üstkümeden oluşan dev bir iplik. Brent Tully 1987’de, üstkümelerin bile tek başına durmayıp daha büyük zincirlere dizildiğini bu yapıyla gösterdi.'),
    frameMpc: 900,
  },
  {
    // Quipu: Böhringer et al. 2025 (A&A 695, A59): z 0.03-0.06 (130-250 Mpc), > 400 Mpc long, 68
    // clusters, ~2e17 suns; runs from Pictor and Carina north through Eridanus to Perseus. The
    // label sits near its middle (approximate).
    id: 'quipu',
    name: 'Quipu',
    kind: 'wall',
    ra: 70,
    dec: -15,
    distMpc: 190,
    range: [80, 3000],
    type: tx('Yakın evrendeki en büyük yapı · 2025 · yaklaşık konum'),
    text: tx('68 galaksi kümesinden oluşan, 1,3 milyar ışık yılından uzun bir zincir; kütlesi 200.000 trilyon Güneş kadar. Adını İnkaların düğümlü ip kayıtlarından alıyor. Güney gökyüzünde Ressam ve Karina takımyıldızlarından başlayıp Irmak, Boğa ve Perseus boyunca kuzeye uzanıyor.'),
    frameMpc: 700,
  },
  {
    // Saraswati: Bagchi et al. 2017 (ApJ 844, 25), SDSS Stripe 82, z ≈ 0.28.
    id: 'saraswati',
    name: tx('Saraswati Üstkümesi'),
    kind: 'supercluster',
    ra: 354.5,
    dec: 0.4,
    z: 0.28,
    range: [300, 9000],
    type: tx('Uzak dev üstküme · ~650 milyon ışık yılı · 2017'),
    text: tx('Işığı bize yaklaşık 3 milyar yılda ulaşan, en az 43 galaksi kümesinden oluşan bir üstküme. Karanlık enerjinin yapıların büyümesini frenlemeye başlamasından önce bu kadar büyüyebilmiş olması, bulunduğunda şaşırttı.'),
    frameMpc: 1100,
  },
  {
    // Giant Arc and Big Ring: Lopez et al. 2022 (MNRAS 516, 1557), 2024 (JCAP 07, 055); MgII
    // absorbers at z ≈ 0.8 in Boötes, 12° apart on the sky. Centres approximate.
    id: 'giantarc',
    name: tx('Dev Yay'),
    kind: 'wall',
    ra: 208,
    dec: 23,
    z: 0.8,
    range: [1000, 30_000],
    type: tx('3,3 milyar ışık yılı uzunluğunda bir yay · 2021 · yaklaşık konum'),
    text: tx('Arkadaki kuasarların ışığında beliren magnezyum soğurma çizgileri, ışığın yolundaki galaksileri ele verir. Alexia Lopez bu izlerle, gökyüzünde 20 dolunay genişliğinde bir yay çizen galaksi dizisi buldu. Bu kadar büyük bir yapı, evrenin büyük ölçekte düzgün olduğu varsayımını zorluyor.'),
    frameMpc: 3500,
  },
  {
    id: 'bigring',
    name: tx('Büyük Halka'),
    kind: 'wall',
    ra: 220,
    dec: 27,
    z: 0.8,
    range: [1000, 30_000],
    type: tx('1,3 milyar ışık yılı çapında bir halka · 2024 · yaklaşık konum'),
    text: tx('Dev Yay’ı bulan ekip, aynı uzaklıkta ve gökyüzünde yalnızca 12° ötede neredeyse kusursuz bir galaksi halkası buldu. Halka gibi bir biçimi neyin oluşturduğu bilinmiyor; bir öneri, erken evrende ses dalgalarının bıraktığı izlerin (baryon akustik salınımları) büyütülmüş hâli olabileceği.'),
    frameMpc: 3000,
  },
  {
    // Huge-LQG: Clowes et al. 2013 (MNRAS 429, 2910), 73 quasars, mean z = 1.27; centre approximate.
    id: 'hugelqg',
    name: 'Huge-LQG',
    kind: 'quasar',
    ra: 162,
    dec: 15,
    z: 1.27,
    range: [1500, 60_000],
    type: tx('73 kuasarlık grup · ~4 milyar ışık yılı · yaklaşık konum'),
    text: tx('Bir arada duran 73 kuasar: bulunduğu 2013’te bilinen en büyük yapıydı. Kuasarlar en yoğun bölgelerde yanar; bu grup, ışığı bize 9 milyar yılda gelen bir dev yapının iskeletini gösteriyor olabilir. Bazı istatistikçiler bunun rastlantı olabileceğini savunuyor.'),
    frameMpc: 4000,
  },
  {
    // CMB Cold Spot: Cruz et al. 2005; l = 209°, b = −57° (RA 03h15m, Dec −19.5°), ~10° across.
    id: 'coldspot',
    name: tx('CMB Soğuk Noktası'),
    kind: 'spot',
    ra: 48.75,
    dec: -19.5,
    z: 1090,
    range: [3000, 60_000],
    type: tx('Kozmik mikrodalga arka planda soğuk bir leke · WMAP 2004'),
    text: tx('Evrenin ilk ışığında, 10° genişliğinde, beklenenden soğuk ve geniş bir leke. Önündeki Eridanus Süper Boşluğu ancak küçük bir kısmını açıklıyor. Rastlantı mı, yoksa yeni bir fizik mi, henüz bilinmiyor.'),
    frameMpc: 9000,
  },
  {
    id: 'cmb',
    name: tx('Kozmik mikrodalga arka plan'),
    kind: 'edge',
    ra: 0,
    dec: 0,
    z: 1090,
    range: [3000, 60_000],
    type: tx('Evrenin ilk ışığı · 380 bin yaşında'),
    text: tx('Evren soğuyup saydamlaştığında salınan ışık; bugün her yönden 2,7 K sıcaklıkta mikrodalga olarak geliyor. Renkler yüz binde birlik sıcaklık farklarını gösterir: galaksilerin tohumları.'),
    frameMpc: 40_000,
  },
];

/** A stop on the "how do we know dark matter exists?" tour. */
export interface Evidence {
  id: string;
  name: string;
  /** Landmark (or Local Group label) the camera flies to. */
  target: string;
  type: string;
  year: string;
  see: string;
  means: string;
  /** Card picture (public/textures/evidence) or a chart drawn in the card. */
  image?: { file: string; credit: string };
  chart?: 'rotation';
  /** Picture placed in the map: centre (RA/Dec, distance or redshift) and width (comoving Mpc). */
  space?: { ra: number; dec: number; z?: number; distMpc?: number; widthMpc: number; aspect: number };
}

/** Dark-matter evidence in the order it was found. */
export const EVIDENCE: readonly Evidence[] = [
  {
    id: 'coma',
    name: tx('Fazla hızlı galaksiler'),
    target: 'coma',
    type: tx('Saç Kümesi'),
    year: 'Fritz Zwicky, 1933',
    see: tx('Saç Kümesi’ndeki galaksiler birbirlerine göre saniyede yaklaşık 1000 km hızla hareket ediyor.'),
    means:
      tx('Bu hızda galaksiler kümeden çoktan dağılmış olmalıydı. Onları bir arada tutacak çekim için, görünen yıldızlar ve gazın toplamının 5–10 katı kütle gerekiyor. Zwicky bu görünmez kütleye “dunkle Materie”, yani karanlık madde dedi.'),
    image: { file: 'coma.webp', credit: 'CTIO/NOIRLab/DOE/NSF/AURA (CC BY 4.0)' },
    space: { ra: 194.95, dec: 27.98, distMpc: 99, widthMpc: 2.6, aspect: 1024 / 650 },
  },
  {
    id: 'rotation',
    name: tx('Galaksilerin dönüşü'),
    target: 'lg-Üçgen (M33)',
    type: tx('Dönme eğrisi · Üçgen Galaksisi (M33)'),
    year: tx('Vera Rubin ve Kent Ford, 1970’ler'),
    see: tx('Galaksinin kenarındaki yıldızlar ve gaz, merkeze yakın olanlar kadar hızlı dönüyor (beyaz çizgi, ölçülen).'),
    means:
      tx('Görünen madde merkezde toplandığı için kenardaki hızların, Güneş’ten uzak gezegenler gibi azalması gerekirdi (turuncu çizgi, yalnızca yıldız ve gazın çekimi). Hız düşmüyor: galaksiyi, görünenin birkaç katı kütlede görünmez bir hale sarıyor.'),
    chart: 'rotation',
  },
  {
    id: 'lensing',
    name: tx('Işığı büken kütle'),
    target: 'a1689',
    type: tx('Kütleçekimsel mercek · Abell 1689'),
    year: tx('Hubble, 2000’ler'),
    see: tx('Kümenin arkasındaki uzak galaksilerin ışığı bükülmüş: yüzden fazla yay ve çift görüntü var.'),
    means:
      tx('Işığın ne kadar büküldüğü, aradaki toplam kütleyi ışığına bakmadan verir. Abell 1689’da ölçülen kütle, yıldızların ve gazın birkaç katı; fazlası karanlık madde, mercek haritası da onun nasıl dağıldığını gösterir.'),
    image: { file: 'a1689.webp', credit: 'NASA, ESA, E. Jullo, P. Natarajan, J.-P. Kneib' },
    space: { ra: 197.873, dec: -1.341, z: 0.183, widthMpc: 0.72, aspect: 986 / 1024 },
  },
  {
    id: 'bullet',
    name: tx('Ayrılan gaz ve kütle'),
    target: 'bullet',
    type: tx('Mermi Kümesi (1E 0657-56)'),
    year: tx('Clowe ve arkadaşları, 2006 · Webb ve Chandra, 2025'),
    see: tx('İki galaksi kümesi saniyede ~4500 km hızla birbirinin içinden geçti. Pembe: Chandra’nın gördüğü sıcak gaz (normal maddenin çoğu). Mavi: mercek etkisiyle ölçülen kütle.'),
    means:
      tx('Çarpışmada gazlar birbirine sürtünüp yavaşladı ve ortada kaldı; ama kütlenin çoğu (mavi) galaksilerle birlikte yoluna devam etti. Kütle, normal maddenin olduğu yerde değil: çarpışmada birbirine değmeden geçen görünmez bir madde var. Karanlık maddenin en doğrudan kanıtı sayılır.'),
    image: { file: 'bullet.webp', credit: 'NASA, ESA, CSA, STScI, CXC; J. Jee, S. Cha, K. Finner' },
    space: { ra: 104.63, dec: -55.95, z: 0.296, widthMpc: 3.1, aspect: 1024 / 429 },
  },
];

/** Approximate M33 rotation curve (Corbelli & Salucci 2000; Corbelli+ 2014): radius (kpc), speed (km/s). */
export const M33_ROTATION = {
  observed: [[0.5, 38], [1, 55], [2, 75], [3, 88], [4, 96], [5, 102], [6, 107], [8, 112], [10, 117], [12, 121], [14, 124], [16, 126]] as const,
  visible: [[0.5, 35], [1, 50], [2, 62], [3, 66], [4, 66], [5, 64], [6, 61], [8, 56], [10, 52], [12, 49], [14, 46], [16, 44]] as const,
};

/** Dark matter card (the density layer). */
export const DARK_MATTER_TEXT =
  tx('Evrendeki maddenin yaklaşık %85’i görünmez karanlık maddedir. Işık saçmaz, ama çekimiyle galaksileri bir arada tutar ve kozmik ağın iskeletini oluşturur. Bu harita, 2MRS’teki 44 bin galaksinin dağılımından hesaplanan madde yoğunluğudur: galaksiler karanlık maddenin yoğun olduğu yerlerde toplanır. Büyük yapılar ölçümden gelir; aralarındaki ince iplikler hiçbir ölçümde bu kadar ayrıntılı görülmediği için kurama uygun biçimde tamamlandı, yani temsilidir. Bilimsel görünüm yalnız ölçülen yoğunluğu gösterir.');
export const FLOW_TEXT =
  tx('Çizgiler galaksilerin akışıdır: her galaksi çevresindeki fazla kütleye doğru çekilir. Kayan ışık akışın yönünü, renk gittiği merkezi gösterir (turuncu Büyük Çekici, yeşil Perseus–Balıklar, pembe Saç Kümesi, gri daha küçük merkezler); akışların birleştiği kollar daha parlaktır. Beyaz yol Samanyolu’nunkidir. Bir çizgiye tıklayınca hızı ve gittiği yer açılır. Akışın yönü 2MRS yoğunluğundan doğrusal kuramla hesaplandı; hızının ölçeği (β) Cosmicflows-4’teki yakın 2869 grubun ölçülmüş hızlarına uyduruldu. Ayrıca bütün bölge, 200 Mpc’nin ötesindeki kütlelerin çekimiyle Shapley yönüne toplu olarak sürükleniyor (~230 km/s). Ayrıntılar ve kendi uydurman için: Laboratuvar → Deneyler.');
export const GAS_TEXT =
  tx('Pembe ışıltı, galaksi kümelerini dolduran 10–100 milyon derecelik gazdır (ROSAT X-ışını gözlemleri, MCXC kataloğu: 1743 küme). Bir kümedeki normal maddenin çoğu yıldızlarda değil bu gazdadır; ama gazın ve yıldızların toplamı bile kümeyi bir arada tutmaya yetmez. Gerisi karanlık maddedir.');
export const GALAXIES_TEXT =
  tx('Her nokta gerçek yerinde duran bir galaksi. Yaklaştıkça biçimleri görünür: sarmal mı eliptik mi olduğu katalogdan gelir, tek tek görünüşleri ve eğimleri temsilidir ve yaklaşık altı kat büyük çizilirler. Evrendeki normal maddenin yalnızca küçük bir kısmı yıldızlarda; çoğu galaksiler arasındaki seyrek, sıcak gazda.');

/** Cosmic inventory (Planck 2018) and where ordinary matter is today (Shull+ 2012, rounded). */
export const COMPOSITION = {
  today: [
    { label: tx('Karanlık enerji'), pct: 68.5, color: '#5b5f7a' },
    { label: tx('Karanlık madde'), pct: 26.6, color: '#3d7bff' },
    { label: tx('Normal madde'), pct: 4.9, color: '#f2b35e' },
  ],
  early: [
    { label: tx('Karanlık madde'), pct: 63, color: '#3d7bff' },
    { label: tx('Fotonlar'), pct: 15, color: '#ffe27a' },
    { label: tx('Nötrinolar'), pct: 10, color: '#9ad9c4' },
    { label: tx('Atomlar'), pct: 12, color: '#f2b35e' },
  ],
  baryons: [
    { label: tx('Galaksiler arası sıcak gaz (WHIM)'), pct: 40, color: '#ff6fc8' },
    { label: tx('Soğuk galaksiler arası gaz'), pct: 28, color: '#c77dff' },
    { label: tx('Galaksi halelerindeki gaz'), pct: 18, color: '#ff9ad8' },
    { label: tx('Yıldızlar ve galaksiler'), pct: 7, color: '#ffffff' },
    { label: tx('Küme gazı (X-ışını)'), pct: 4, color: '#ff4fa8' },
    { label: tx('Diğer'), pct: 3, color: '#777' },
  ],
} as const;

export const VOIDS_TEXT =
  tx('Kozmik ağın büyük boşlukları: evrenin hacminin çoğu, içinde çok az galaksi olan bu kabarcıklardan oluşur. Yoğun bölgeler kütleçekimle madde topladıkça boşluklar daha da boşalır ve genişler. Çizilenler: Yerel Boşluk, Çoban (Boötes) Boşluğu, Av Köpekleri’ndeki Dev Boşluk, Eridanus Süper Boşluğu ve tartışmalı KBC Boşluğu. Etikete tıklayınca kartı açılır. Yerel Boşluk ile Çoban Boşluğu’nun merkezleri bu haritanın kendi galaksi verisinde (2MRS, SDSS) en boş noktaya göre ayarlandı.');

export const BASIN_TEXT =
  tx('Altın kabuk, Samanyolu’nun aktığı noktaya akan her yeri çevreler: Laniakea’nın sınırı. Bu tanım (Tully ve arkadaşları, 2014) galaksilerin nereye gittiğine bakar, ne kadar yakın olduklarına değil. Sınırın öte yanındaki galaksiler başka çekim merkezlerine (Perseus–Balıklar, Herkül, Shapley) akar. Bu veriyle hesaplanan havza yaklaşık 5,6 milyon Mpc³.');
