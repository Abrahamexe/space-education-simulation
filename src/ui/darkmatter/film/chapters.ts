import type { Stage } from '../render/Stage';
import type { Caption, CamKey } from './timeline';
import { tx } from '../../../i18n/core.ts';

export interface ChapterRuntime {
  /** t: chapter time (s), dt: frame step (s, 0 while paused). */
  update(t: number, dt: number): void;
  dispose(): void;
}

export interface Chapter {
  id: string;
  title: string;
  /** Seconds; Infinity for a card that stays until the viewer moves on. */
  duration: number;
  captions: Caption[];
  /** Camera path; absent = the viewer orbits freely. */
  camera?: CamKey[];
  /** One line: method and simplifications, always on screen. */
  method: string;
  lab?: { tab: 'interaction' | 'experiments'; anchor: string };
  /** Builds the scene into the stage; `overlay` is a DOM layer over the canvas for labels. */
  build(stage: Stage, overlay: HTMLElement): Promise<ChapterRuntime>;
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'web',
    title: tx('Karanlık ağ'),
    duration: 46,
    captions: [
      { at: 0, until: 9, text: tx("Büyük Patlama'dan hemen sonra: madde neredeyse pürüzsüz. Küçük bir fazlalıkta ses dalgası dışarı yayılıyor.") },
      { at: 9, until: 18, text: tx('Gaz ışıkla birlikte sürüklenip kabuk oluyor. Karanlık madde ışıkla etkileşmez, merkezde kalıp çökmeye başlıyor.') },
      { at: 18, until: 28, text: tx('Karanlık madde ışıkla etkileşmez, bu yüzden ilk çöken o olur. Gaz önce geride kalır.') },
      { at: 28, until: 38, text: tx('Karanlık madde ince iplikler ve düğümlerden bir ağ örüyor; gaz kütleçekimiyle bu kuyulara akıyor.') },
      { at: 38, until: 46.01, text: tx('Galaksiler bu ağın düğümlerinde doğacak. İskeleti görünmeyen madde kuruyor.') },
    ],
    camera: [
      { at: 0, pos: [0, 1, 6] },
      { at: 9, pos: [0, 2, 16] },
      { at: 18, pos: [0, 1.5, 14] },
      { at: 22, pos: [0, 1, 8.5] },
      { at: 34, pos: [1.8, 0.9, 6.2] },
      { at: 46, pos: [0.5, 0.3, 4.4] },
    ],
    method: tx("Ses kabuğu: yarı-analitik model (Eisenstein, Seo & White 2007), simülasyon değil. Ağ: evrenin oluşumu sahnesiyle aynı hesap (Zel'dovich yaklaşımı, BBKS güç tayfı); gaz basınçla yumuşatılmış ve gecikmeli izliyor (basitleştirme)."),
    lab: { tab: 'interaction', anchor: 'bao' },
    build: async (stage, overlay) => (await import('./webChapter')).buildWeb(stage, overlay),
  },
  {
    id: 'galaxy',
    title: tx('Halede bir galaksi'),
    duration: 44,
    captions: [
      { at: 0, until: 7, text: tx('Bir karanlık madde halesi: görünmez, ama içindeki gazı kütleçekimiyle tutuyor.') },
      { at: 7, until: 15, text: tx('Gaz başta sıcak ve seyrek. Işınım yaptıkça enerji kaybediyor ve soğuyor (açık mavi).') },
      { at: 15, until: 24, text: tx('Soğuyan gaz merkeze düşüyor ve dönerek bir diske yassılaşıyor. Karanlık madde soğuyamaz: küre olarak kalıyor.') },
      { at: 24, until: 33, text: tx('Diskte gaz yoğunlaşınca yıldızlar doğuyor. Süpernovalar çevredeki gazı yeniden ısıtıyor (turuncu).') },
      { at: 33, until: 44.01, text: tx("Karanlık maddeyi gizleyince yalnız görünen galaksi kalır. Oysa kütlenin %85'i o görünmeyen halede.") },
    ],
    camera: [
      { at: 0, pos: [0, 8, 27] },
      { at: 10, pos: [0, 5, 17] },
      { at: 22, pos: [7, 4.5, 10] },
      { at: 32, pos: [0, 2.8, 9] },
      { at: 38, pos: [0, 11, 4] },
      { at: 44, pos: [2, 8, 8] },
    ],
    method: tx('Barnes-Hut kütleçekimi + SPH gaz, ışınımla soğuma, yıldız oluşumu ve süpernova geri beslemesi; 12 000 karanlık madde + 10 000 gaz parçacığı. Zaman hızlandırılmış: 3 milyar yıl ≈ 36 s.'),
    lab: { tab: 'interaction', anchor: 'galaxy' },
    build: async (stage, overlay) => (await import('./galaxyChapter')).buildGalaxy(stage, overlay),
  },
  {
    id: 'rotation',
    title: tx('Fazla hızlı dönen yıldızlar'),
    duration: 42,
    captions: [
      { at: 0, until: 6, text: tx('Bir sarmal galaksi (M33) dönüyor. Her yıldız, içinde kalan kütlenin çekimiyle yörüngede.') },
      { at: 6, until: 14, text: tx('Görünen yıldız ve gaza göre dıştaki yıldızlar daha yavaş dönmeli (mavi).') },
      { at: 14, until: 24, text: tx('Ama ölçülen hızlar dışarıda düşmüyor (beyaz). Dış yıldızlar beklenenden çok daha hızlı.') },
      { at: 24, until: 34, text: tx('Bunu açıklayan görünmeyen bir kütle: galaksiyi saran karanlık madde halesi.') },
      { at: 34, until: 42.01, text: tx("Vera Rubin ve diğerleri 1970'lerde bunu yüzlerce galakside ölçtü: düz dönme eğrileri karanlık maddenin ilk güçlü kanıtlarından.") },
    ],
    camera: [
      { at: 0, pos: [0, 5, 9] },
      { at: 14, pos: [0, 7, 6] },
      { at: 24, pos: [6, 3, 8] },
      { at: 34, pos: [0, 2.5, 11] },
      { at: 42, pos: [0, 6, 9] },
    ],
    method: tx('Veri: M33 ölçülen dönme eğrisi ve yalnız yıldız + gazdan beklenen eğri (temsili ±6 km/s). Disk ve hale çizimi temsilî; yıldızlar ölçülen hızla döner. Zaman: 1 s = 10 milyon yıl.'),
    lab: { tab: 'experiments', anchor: 'rotation' },
    build: async (stage, overlay) => (await import('./rotationChapter')).buildRotation(stage, overlay),
  },
  {
    id: 'bullet',
    title: tx('Mermi Kümesi'),
    duration: 40,
    captions: [
      { at: 0, until: 8, text: tx('İki galaksi kümesi saatte milyonlarca kilometre hızla birbirine yaklaşıyor.') },
      { at: 8, until: 18, text: tx('Sıcak gaz bulutları çarpışıyor: birbirine sürtünüp yavaşlıyorlar.') },
      { at: 18, until: 26, text: tx('Karanlık madde ve galaksiler ise neredeyse hiç çarpışmadan birbirinin içinden geçiyor.') },
      { at: 26, until: 33, text: tx('Karanlık madde gerçekte görünmez. Onu, arkadaki galaksilerin ışığını nasıl büktüğünden buluruz.') },
      { at: 33, until: 40.01, text: tx('Kütle ile gaz ayrı yerlerde: kütlenin çoğu görünmeyen maddede.') },
    ],
    camera: [
      { at: 0, pos: [0, 2.4, 8.4] },
      { at: 8, pos: [0, 1.3, 5.8] },
      { at: 18, pos: [1.2, 0.8, 4.2] },
      { at: 22, pos: [0.4, 0.4, 5] },
      { at: 26, pos: [0, 0.4, 5.2] },
      { at: 33, pos: [0, 0, 6.2] },
      { at: 40, pos: [0, 0, 5.9] },
    ],
    method: tx('Parçacık-ağ kütleçekimi + basitleştirilmiş gaz, σ/m = 0. Parlaklık X-ışını (∝ ρ²), sıcaklık değil. Zaman hızlandırılmış: 1,2 milyar yıl ≈ 26 s.'),
    lab: { tab: 'interaction', anchor: 'bullet' },
    build: async (stage, overlay) => (await import('./bulletChapter')).buildBullet(stage, overlay),
  },
  {
    id: 'unknowns',
    title: tx('Bildiklerimiz, bilmediklerimiz'),
    duration: Infinity,
    captions: [],
    method: tx("Kapanış kartı. Arka planda kozmik ağın bugünkü hâli (Zel'dovich yaklaşımı)."),
    build: async (stage, overlay) => (await import('./unknownsChapter')).buildUnknowns(stage, overlay),
  },
];
