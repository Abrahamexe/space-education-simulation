import { tx } from '../i18n/core.ts';

/**
 * What planets and moons are made of inside. Radii are from the centre, in km; where the measurements leave a
 * range, the drawn boundary is a value within it and `range` says the range. Sources are named on the card.
 */
export type LayerKind = 'rock' | 'liquid' | 'metal' | 'ice' | 'gas';

export interface InteriorLayer {
  name: string;
  /** Outer radius (km). */
  r: number;
  kind: LayerKind;
  color: string;
  /** Glow of its own, 0–1: hotter, brighter. */
  hot?: number;
  /** Runs into the layer above without an edge. */
  soft?: boolean;
  /** Measured or modelled thickness or radius with its range. */
  range: string;
  note: string;
}

export interface Interior {
  id: string;
  moon?: boolean;
  /** From outside in. */
  layers: readonly InteriorLayer[];
  lead: string;
  known: string;
  source: string;
}

const ROCK = '#a8623c';
const CRUST = '#8f7a68';
const LIQUID = '#f08a2c';
const SOLID = '#ffd58a';

export const INTERIORS: readonly Interior[] = [
  {
    id: 'mercury',
    lead: tx('Gezegenin yarıçapının yüzde 80’inden çoğu demir çekirdektir: Güneş Sistemi’ndeki en büyük pay.'),
    known: tx('MESSENGER’ın ölçtüğü kütleçekim alanından ve dönüşünden çıkarıldı; yüzeyinde sismometre çalışmadı.'),
    source: 'Hauck 2013 (JGR); Sori 2018 (EPSL); Genova 2019 (GRL)',
    layers: [
      { name: tx('Kabuk'), r: 2439.7, kind: 'rock', color: '#8d8681', range: tx('26 ± 11 km kalın'), note: tx('Katı kaya') },
      { name: tx('Manto'), r: 2413.7, kind: 'rock', color: '#8a5a43', range: tx('yaklaşık 400 km kalın'), note: tx('Katı kaya; öteki gezegenlerinkinden çok ince') },
      { name: tx('Dış çekirdek'), r: 2020, kind: 'liquid', color: LIQUID, hot: 0.55, range: tx('yarıçapı 2.020 ± 30 km'), note: tx('Sıvı demir; manyetik alanı burada doğar') },
      { name: tx('İç çekirdek'), r: 1000, kind: 'metal', color: SOLID, hot: 0.8, range: tx('çekirdeğin 0,3–0,7’si; 1.000 km çizildi'), note: tx('Katı demir') },
    ],
  },
  {
    id: 'venus',
    lead: tx('Dünya’nın ikizi büyüklüğünde, ama içi hakkında çok az şey biliyoruz: çekirdeğinin sıvı mı katı mı olduğu bile belirsiz.'),
    known: tx('Çekirdeğin boyu, Venüs’ün dönme ekseninin yalpalamasının radarla ölçülmesinden kabaca çıkarıldı. VERITAS ve EnVision bunu daraltacak.'),
    source: 'James 2013 (JGR); Margot 2021 (Nature Astronomy)',
    layers: [
      { name: tx('Kabuk'), r: 6051.8, kind: 'rock', color: '#9a7a58', range: tx('ortalama 8–25 km; 20 km çizildi'), note: tx('Bazalt; levhalara ayrılmamış') },
      { name: tx('Manto'), r: 6031.8, kind: 'rock', color: ROCK, hot: 0.12, range: tx('yaklaşık 2.500 km kalın'), note: tx('Sıcak, çok yavaş akan kaya') },
      { name: tx('Çekirdek'), r: 3500, kind: 'liquid', color: LIQUID, hot: 0.65, range: tx('yarıçapı 3.500 ± 500 km'), note: tx('Demir; sıvı mı, katı mı bilinmiyor') },
    ],
  },
  {
    id: 'earth',
    lead: tx('İçini en iyi bildiğimiz gezegen: deprem dalgaları katmanlardan geçerken hızlanır, yavaşlar ve kırılır.'),
    known: tx('Sınırlar on binlerce deprem kaydından; birkaç kilometre doğrulukla bilinir. Kabuk okyanus altında ~7 km, dağların altında 70 km’ye varır.'),
    source: 'PREM (Dziewonski ve Anderson 1981); Anzellini 2013 (Science)',
    layers: [
      { name: tx('Kabuk'), r: 6371, kind: 'rock', color: CRUST, range: tx('5–70 km; ortalama 24 km çizildi'), note: tx('Katı kaya; üzerinde yaşadığımız ince deri') },
      { name: tx('Üst manto'), r: 6346.6, kind: 'rock', color: '#a9542c', hot: 0.12, range: tx('670 km derine kadar'), note: tx('Katı ama akabilen kaya; levhaları taşır') },
      { name: tx('Alt manto'), r: 5701, kind: 'rock', color: '#c25a24', hot: 0.28, range: tx('2.891 km derine kadar'), note: tx('Basınçla sıkışmış kaya') },
      { name: tx('Dış çekirdek'), r: 3480, kind: 'liquid', color: LIQUID, hot: 0.7, range: tx('2.258 km kalın'), note: tx('Sıvı demir ve nikel; manyetik alanın kaynağı') },
      { name: tx('İç çekirdek'), r: 1221.5, kind: 'metal', color: '#ffe2a6', hot: 1, range: tx('yarıçapı 1.221,5 km'), note: tx('Katı demir; sınırında ~6.000 °C') },
    ],
  },
  {
    id: 'mars',
    lead: tx('InSight’ın dinlediği depremler, çekirdeğin üzerinde erimiş bir kaya katmanı olduğunu gösterdi.'),
    known: tx('Tek sismometrenin 2018–2022 kayıtlarından. Katı iç çekirdek 2025’te bildirildi; henüz tartışmalı.'),
    source: 'Kim 2023 (GRL); Khan 2023, Samuel 2023, Bi 2025 (Nature)',
    layers: [
      { name: tx('Kabuk'), r: 3389.5, kind: 'rock', color: '#a5583a', range: tx('ortalama 42–56 km; 50 km çizildi'), note: tx('Katı kaya') },
      { name: tx('Manto'), r: 3339.5, kind: 'rock', color: '#8d4a30', hot: 0.08, range: tx('yaklaşık 1.500 km kalın'), note: tx('Katı kaya') },
      { name: tx('Erimiş kaya katmanı'), r: 1825, kind: 'liquid', color: '#d8501c', hot: 0.4, range: tx('yaklaşık 150 km kalın'), note: tx('Çekirdeği saran magma') },
      { name: tx('Dış çekirdek'), r: 1675, kind: 'liquid', color: LIQUID, hot: 0.6, range: tx('yarıçapı 1.675 ± 30 km'), note: tx('Sıvı demir; kükürt, oksijen, karbon karışık') },
      { name: tx('İç çekirdek'), r: 613, kind: 'metal', color: SOLID, hot: 0.85, range: tx('yarıçapı 613 ± 67 km'), note: tx('Katı; varlığı tartışmalı') },
    ],
  },
  {
    id: 'jupiter',
    lead: tx('Altında basılacak bir yüzey yok: gaz, derine indikçe sıvıya, sonra elektriği ileten metalik hidrojene dönüşür.'),
    known: tx('Juno’nun kütleçekim ölçümleri, ağır elementlerin küçük bir çekirdekte toplanmadığını, hidrojene karışıp geniş bir alana yayıldığını gösterdi. Yayılmış çekirdeğin boyu modelden modele yarıçapın 0,5–0,75’i arasında değişir.'),
    source: 'Wahl 2017 (GRL); Militzer 2022 (PSJ); French 2012 (ApJS)',
    layers: [
      { name: tx('Moleküler hidrojen'), r: 69911, kind: 'gas', color: '#c9a27c', range: tx('dıştaki yaklaşık %15; sınır kademelidir'), note: tx('Hidrojen ve helyum; gazdan sıvıya yumuşak geçiş') },
      { name: tx('Metalik hidrojen'), r: 59400, kind: 'liquid', color: '#7d88b5', hot: 0.2, soft: true, range: tx('~1 milyon atmosfer basınçtan sonra'), note: tx('Elektriği iletir; dev manyetik alanın kaynağı') },
      { name: tx('Yayılmış çekirdek'), r: 44000, kind: 'liquid', color: '#b7794e', hot: 0.6, soft: true, range: tx('yarıçapın yaklaşık 0,63’ü (model)'), note: tx('Metalik hidrojende çözünmüş kaya ve buz') },
    ],
  },
  {
    id: 'saturn',
    lead: tx('Halkalarındaki dalgalar, gezegenin içindeki titreşimleri ele verdi: çekirdeği bulanık ve devasa.'),
    known: tx('Cassini’nin halkalarda gördüğü dalgalar ve kütleçekim ölçümü birlikte kullanıldı. Zarfın dibinde hidrojen metalikleşir; bunun derinliği iyi bilinmediği için ayrı çizilmedi.'),
    source: 'Mankovich ve Fuller 2021 (Nature Astronomy)',
    layers: [
      { name: tx('Hidrojen ve helyum zarfı'), r: 58232, kind: 'gas', color: '#d3b98a', range: tx('dıştaki yaklaşık %40'), note: tx('Dışta gaz, derinde sıvı ve metalik hidrojen; helyum yağmuru olabilir') },
      { name: tx('Yayılmış çekirdek'), r: 34939, kind: 'liquid', color: '#b57a48', hot: 0.5, soft: true, range: tx('yarıçapın yaklaşık 0,60’ı'), note: tx('Buz, kaya ve metalik hidrojen karışımı; 55 Dünya kütlesi') },
    ],
  },
  {
    id: 'uranus',
    lead: tx('“Buz devi” dense de içi donmuş değildir: su, amonyak ve metan binlerce derecede, yoğun bir akışkan hâlindedir.'),
    known: tx('Yalnızca Voyager 2’nin 1986’daki geçişinden bilinir; sınırlar modele göre çok değişir ve büyük olasılıkla kademelidir. Kaya payı da tartışmalıdır.'),
    source: 'Podolak 1995 (PSS); Nettelmann 2013 (PSS); Helled 2020 (SSR)',
    layers: [
      { name: tx('Hidrojen ve helyum zarfı'), r: 25362, kind: 'gas', color: '#9fd3da', range: tx('dıştaki yaklaşık %20 (model)'), note: tx('Hidrojen, helyum ve metan') },
      { name: tx('Buz manto'), r: 20290, kind: 'liquid', color: '#3f8fb0', hot: 0.12, soft: true, range: tx('yarıçapın yaklaşık %60’ı (model)'), note: tx('Sıcak, yoğun su, amonyak ve metan akışkanı') },
      { name: tx('Kaya çekirdek'), r: 5072, kind: 'rock', color: '#b3683c', hot: 0.45, soft: true, range: tx('yarıçapın yaklaşık %20’si (model)'), note: tx('Kaya ve demir; boyu çok belirsiz') },
    ],
  },
  {
    id: 'neptune',
    lead: tx('Uranüs’e benzer kurulu, ama içinden Güneş’ten aldığının iki katından çok ısı yayar.'),
    known: tx('Yalnızca Voyager 2’nin 1989’daki geçişinden bilinir. Uranüs’ün üç katmanlı modeliyle aynı oranlarda çizildi; gerçek sınırlar belirsiz ve büyük olasılıkla kademelidir.'),
    source: 'Podolak 1995 (PSS); Nettelmann 2013 (PSS); Helled 2020 (SSR)',
    layers: [
      { name: tx('Hidrojen ve helyum zarfı'), r: 24622, kind: 'gas', color: '#6f9fe0', range: tx('dıştaki yaklaşık %20 (model)'), note: tx('Hidrojen, helyum ve metan') },
      { name: tx('Buz manto'), r: 19700, kind: 'liquid', color: '#2f6fb0', hot: 0.14, soft: true, range: tx('yarıçapın yaklaşık %60’ı (model)'), note: tx('Sıcak, yoğun su, amonyak ve metan akışkanı') },
      { name: tx('Kaya çekirdek'), r: 4924, kind: 'rock', color: '#b3683c', hot: 0.45, soft: true, range: tx('yarıçapın yaklaşık %20’si (model)'), note: tx('Kaya ve demir; boyu çok belirsiz') },
    ],
  },
  {
    id: 'moon',
    moon: true,
    lead: tx('Apollo sismometreleri 1969–1977 arasında Ay depremlerini dinledi; bugünkü bilgimiz hâlâ o kayıtlara dayanır.'),
    known: tx('Kabuk GRAIL’in kütleçekim haritasından, çekirdek Apollo kayıtlarının 2011’de yeniden çözümlenmesinden. Başka çalışmalar çekirdeği biraz daha büyük ya da küçük bulur.'),
    source: 'Wieczorek 2013 (Science); Weber 2011 (Science)',
    layers: [
      { name: tx('Kabuk'), r: 1737.4, kind: 'rock', color: '#a5a29c', range: tx('ortalama 34–43 km; 39 km çizildi'), note: tx('Katı kaya') },
      { name: tx('Manto'), r: 1698.4, kind: 'rock', color: '#7a6552', range: tx('yaklaşık 1.220 km kalın'), note: tx('Katı kaya; derin depremler dibinde olur') },
      { name: tx('Kısmen erimiş katman'), r: 480, kind: 'liquid', color: '#b5512a', hot: 0.25, range: tx('yarıçapı 480 ± 15 km'), note: tx('Bir bölümü erimiş kaya') },
      { name: tx('Dış çekirdek'), r: 330, kind: 'liquid', color: LIQUID, hot: 0.55, range: tx('yarıçapı 330 ± 20 km'), note: tx('Sıvı demir') },
      { name: tx('İç çekirdek'), r: 240, kind: 'metal', color: SOLID, hot: 0.75, range: tx('yarıçapı 240 ± 10 km'), note: tx('Katı demir') },
    ],
  },
  {
    id: 'europa',
    moon: true,
    lead: tx('Buz kabuğun altında, Dünya’daki bütün okyanuslardan çok su barındıran tuzlu bir okyanus olduğu düşünülüyor.'),
    known: tx('Su ve buzun toplamı Galileo’nun kütleçekim ölçümünden, buzun kalınlığı Juno’nun 2022 geçişinde baktığı bölgeden. Çekirdeğin boyu bilinmiyor; temsilî çizildi.'),
    source: 'Anderson 1998 (Science); Juno MWR 2025 (Nature Astronomy)',
    layers: [
      { name: tx('Buz kabuk'), r: 1560.8, kind: 'ice', color: '#d8e4ea', range: tx('29 ± 10 km kalın'), note: tx('Su buzu; çatlakları yüzeyde görünür') },
      { name: tx('Okyanus'), r: 1531.8, kind: 'liquid', color: '#1d6fa8', range: tx('buzla birlikte 80–170 km; 100 km çizildi'), note: tx('Tuzlu, sıvı su') },
      { name: tx('Kaya manto'), r: 1460.8, kind: 'rock', color: '#8a6a52', hot: 0.05, range: tx('yaklaşık 860 km kalın (model)'), note: tx('Gelgitlerle ısınan kaya') },
      { name: tx('Çekirdek'), r: 600, kind: 'metal', color: '#e0964a', hot: 0.5, range: tx('en çok yarıçapın yarısı; 600 km çizildi'), note: tx('Demir; büyük olasılıkla kükürtlü') },
    ],
  },
  {
    id: 'ganymede',
    moon: true,
    lead: tx('Kendi manyetik alanı olan tek uydu: içinde sıvı bir demir çekirdek döner.'),
    known: tx('Galileo’nun kütleçekim ve manyetik alan ölçümlerinden. Okyanusun buz katmanları arasındaki yeri ve kalınlığı bilinmediği için derindeki buzla birlikte çizildi. JUICE 2034’te yörüngesine girecek.'),
    source: 'Vance 2014 (PSS); GALA/JUICE (Kimura 2019)',
    layers: [
      { name: tx('Buz kabuk'), r: 2631.2, kind: 'ice', color: '#cfd3d2', range: tx('en çok ~150 km kalın'), note: tx('Su buzu') },
      { name: tx('Okyanus ve derin buz'), r: 2481, kind: 'liquid', color: '#2f6f9e', range: tx('suyun tümü 1.000–1.100 km'), note: tx('Tuzlu su; altında yüksek basınçta sıkışmış buz') },
      { name: tx('Kaya manto'), r: 1581, kind: 'rock', color: '#84614a', hot: 0.06, range: tx('yaklaşık 700 km kalın (model)'), note: tx('Katı kaya') },
      { name: tx('Çekirdek'), r: 850, kind: 'liquid', color: LIQUID, hot: 0.55, range: tx('yarıçapı 600–1.150 km; 850 km çizildi'), note: tx('Sıvı demir ve kükürt; manyetik alanın kaynağı') },
    ],
  },
  {
    id: 'enceladus',
    moon: true,
    lead: tx('Güney kutbundaki çatlaklardan uzaya püsküren su, buzun altındaki okyanustan gelir.'),
    known: tx('Cassini’nin ölçtüğü şekil, kütleçekim ve sallanmadan. Kalınlıklar ortalamadır: buz, güney kutbunda birkaç kilometreye iner. Başka çalışmalar 14–60 km arasında değerler verir.'),
    source: 'Thomas 2016 (Icarus); Beuthe 2016 (GRL)',
    layers: [
      { name: tx('Buz kabuk'), r: 252.1, kind: 'ice', color: '#e6eef2', range: tx('ortalama 23 ± 4 km kalın'), note: tx('Su buzu') },
      { name: tx('Okyanus'), r: 229.1, kind: 'liquid', color: '#1f7fb0', range: tx('ortalama 38 ± 4 km derin'), note: tx('Tuzlu, sıvı su; dibinde sıcak su bacaları olabilir') },
      { name: tx('Kaya çekirdek'), r: 191.1, kind: 'rock', color: '#7d6a5a', hot: 0.05, range: tx('yarıçapı ~190 km'), note: tx('Gözenekli kaya; içinde su dolaşır') },
    ],
  },
];
