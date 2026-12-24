import { pct, tx } from '../../i18n/core.ts';
import { num, sig } from '../format';
import { bars, clip, DIM, dots, FAINT, frame, INK, NOW, path, range, say, type At, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { between, LiveScene, measured, type Measured, type Part } from './live';
import { haloSpeed, massInside } from './physics';

/**
 * How fast the Triangulum galaxy turns, and what must be there for it to: the measured curve of Corbelli
 * et al. (2014) against its stars, its gas and a dark halo, over the app's own M33.
 */

const C_HALO = 9.5;
/** Corbelli et al. 2014: stars, and the outermost point measured. */
const STARS = 4.8e9;
const EDGE = 22.7;
const billion = (m: number, d = 3) => tx`${sig(m / 1e9, d)} milyar M☉`;
const BOX = { x: [0, 24] as Pair, y: [0, 160] as Pair };

let data: Measured | null = null;
const visible = (d: Measured, r: number, stars: number) => Math.hypot(Math.sqrt(stars) * between(d.m33.stars, r), between(d.m33.gas, r));
const total = (d: Measured, r: number, M: number) => Math.hypot(visible(d, r, 1), haloSpeed(M, C_HALO, r));
/** Mean miss (km/s) of a model against the measured points, beyond `from` kpc. */
const missOf = (d: Measured, f: (r: number) => number, from = 0, to = 99) => {
  const use = d.m33.v.filter(([r]) => r >= from && r <= to);
  return use.reduce((s, [r, v]) => s + (v - f(r)), 0) / use.length;
};
const BEST = (d: Measured) => {
  let best = [Infinity, 0];
  for (let l = 11; l < 12.5; l += 0.01) {
    const s = d.m33.v.reduce((q, [r, v, e]) => q + ((v - total(d, r, 10 ** l)) / Math.max(e, 2)) ** 2, 0);
    if (s < best[0]) best = [s, l];
  }
  return 10 ** best[1];
};
let best = 6e11;
/** A mean miss in words: the curve lies above or below the points. */
const miss = (x: number) => (Math.round(x) === 0 ? tx('tam üstünde') : x < 0 ? tx`${num(-x, 0)} km/s yukarıda` : tx`${num(x, 0)} km/s aşağıda`);

class HaloScene extends LiveScene {
  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
    best = BEST(d);
  }

  private chart(c: CanvasRenderingContext2D, w: number, h: number, to: number): At {
    const at = frame(c, w, h, { ...BOX, title: tx('Dönüş hızı (km/s)'), xLabel: tx('Merkeze uzaklık (bin parsek)'), xTicks: [0, 5, 10, 15, 20], yTicks: [50, 100, 150], tall: true });
    const v = this.d.m33.v.filter(([r]) => r <= to);
    bars(c, at, v, 'rgba(255,255,255,0.3)');
    dots(c, v.map(([r, s]) => at(r, s)), 2.6, INK);
    return at;
  }
  private curve(c: CanvasRenderingContext2D, at: At, f: (r: number) => number, color: string, name: string, width = 1.5, dash: number[] = []): void {
    const xs = range(0.3, EDGE, 120);
    clip(c, at, BOX, () => path(c, xs.map((r) => at(r, f(r))), color, width, dash));
    say(c, [at(EDGE, 0)[0], at(EDGE, f(EDGE))[1] - 6], name, color, 'right');
  }

  private stop() {
    return {
      go: (on: () => boolean) => this.toPlace(on, 'lg-Üçgen (M33)'),
      span: [0.3, EDGE] as Pair,
      marks: [{ at: 8, label: tx('parlak diskin kenarı') }, { at: 22, label: tx('son gaz') }],
      timeText: (t: number) => tx`${num(t, 1)} bin parsek`,
    };
  }

  protected readonly parts: Part[] = [
    {
      ...this.stop(),
      readout: (t) => [
        [tx('Galaksi'), 'M33'],
        [tx('Dönüş hızı'), `${num(this.speed(t), 0)} km/s`],
        [tx('Bir tur'), tx`${num((2 * Math.PI * t * 977.8) / this.speed(t), 0)} milyon yıl`],
      ],
      draw: (c, w, h, t) => {
        const at = this.chart(c, w, h, t);
        this.curve(c, at, (r) => this.value * (r / 8) ** -0.5, NOW, tx('Güneş Sistemi gibi dönseydi'));
      },
    },
    {
      ...this.stop(),
      readout: (t) => [
        [tx('Yıldızlar'), billion(STARS * this.value)],
        [tx('Beklenen hız'), `${num(visible(this.d, t, this.value), 0)} km/s`],
        [tx('Ölçülen'), `${num(this.speed(t), 0)} km/s`],
      ],
      draw: (c, w, h, t) => {
        const at = this.chart(c, w, h, EDGE);
        this.curve(c, at, (r) => between(this.d.m33.gas, r), '#7db4ff', tx('gaz'), 1);
        this.curve(c, at, (r) => visible(this.d, r, this.value), NOW, tx('yıldızlar + gaz'), 2);
        dots(c, [at(t, visible(this.d, t, this.value))], 5, NOW);
      },
    },
    {
      ...this.stop(),
      readout: (t) => [
        [tx('Karanlık hale'), billion(this.value)],
        [tx('Beklenen hız'), `${num(total(this.d, t, this.value), 0)} km/s`],
        [tx('Ölçülen'), `${num(this.speed(t), 0)} km/s`],
      ],
      draw: (c, w, h, t) => {
        const at = this.chart(c, w, h, EDGE);
        this.curve(c, at, (r) => visible(this.d, r, 1), DIM, tx('yıldızlar + gaz'), 1);
        this.curve(c, at, (r) => haloSpeed(this.value, C_HALO, r), '#a78bfa', tx('karanlık madde'), 1, [5, 4]);
        this.curve(c, at, (r) => total(this.d, r, this.value), NOW, tx('hepsi'), 2);
        dots(c, [at(t, total(this.d, t, this.value))], 5, NOW);
      },
    },
    {
      ...this.stop(),
      readout: () => {
        const seen = massInside(visible(this.d, this.value, 1), this.value);
        const all = massInside(this.speed(this.value), this.value);
        return [
          [tx('Toplam'), billion(all, 2)],
          [tx('Yıldız ve gaz'), billion(seen, 2)],
          [tx('Karanlık payı'), pct(num((1 - seen / all) * 100, 0))],
        ];
      },
      draw: (c, w, h, t) => {
        const box = { x: [0, 24] as Pair, y: [0, 85] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('İçerideki kütle (milyar Güneş)'), xLabel: tx('Merkeze uzaklık (bin parsek)'), xTicks: [0, 5, 10, 15, 20], yTicks: [20, 40, 60, 80], tall: true });
        const all = this.d.m33.v.filter(([r]) => r <= t).map(([r, v]) => at(r, massInside(v, r) / 1e9));
        dots(c, all, 2.6, INK);
        const seen = range(0.3, EDGE, 100).map((r) => at(r, massInside(visible(this.d, r, 1), r) / 1e9));
        path(c, seen, NOW, 2);
        say(c, [seen[100][0], seen[100][1] - 8], tx('yıldızlar + gaz'), NOW, 'right');
        clip(c, at, box, () => path(c, [at(this.value, 0), at(this.value, 85)], FAINT, 1, [4, 4]));
      },
    },
  ];

  /** Measured rotation (km/s) between the points. */
  private speed(r: number): number {
    return between(this.d.m33.v, r);
  }
}

export const HALO: LessonDef = {
  live: true,
  build: async (host) => new HaloScene(host, (data = await measured())),
  steps: [
    {
      title: tx('Yavaşlaması gereken galaksi'),
      text: tx('Güneş Sistemi’nde uzak gezegenler yavaş döner: Neptün Dünya’dan beş buçuk kat yavaştır. Çünkü kütlenin neredeyse hepsi ortadadır. Üçgen Galaksisi’nin gazını radyo teleskoplar dışarı doğru adım adım ölçtü. Sarı eğri, kütlesi ortada toplanmış bir galaksinin dönüşü. Bir yere oturtabiliyor musunuz?'),
      play: [0.3, EDGE],
      seconds: 14,
      law: { title: tx('Merkezde toplanmış kütle'), law: 'v = √(G M / r)', worked: tx('uzaklık 4 kat → hız yarıya'), note: tx('Noktalar 21 santimetrelik hidrojen ışığından: VLA ve Green Bank (Corbelli ve arkadaşları 2014). Dik çubuklar ölçümün belirsizliğidir.') },
      dial: { label: tx('Eğrinin 8 bin parsekteki hızı (km/s)'), min: 30, max: 160, step: 1, value: 110, read: (v) => { if (!data) return ''; const inner = missOf(data, (r) => v * (r / 8) ** -0.5, 0.3, 5); const outer = missOf(data, (r) => v * (r / 8) ** -0.5, 15); return tx`Eğri noktaların içeride ${miss(inner)}, dışarıda ${miss(outer)}`; } },
      quiz: { q: tx('Dış bölgede hız düşmüyorsa ne demektir?'), options: [tx('Kütle dışarı doğru artmaya devam ediyor'), tx('Kütle ortada toplanmış'), tx('Galaksi dağılıyor')], right: 0, why: tx('v sabitse M = v² r / G uzaklıkla birlikte büyür. Işık bitse bile kütle bitmez.') },
    },
    {
      title: tx('Görünen madde yeter mi?'),
      text: tx('Şimdi görebildiğimiz her şeyi koyalım: yıldızlar ve gaz. Yıldızların toplam kütlesi renklerinden 4,8 milyar Güneş olarak hesaplandı. Belki yanlış hesaplanmıştır; yıldızların kütlesini istediğiniz kadar artırın ve eğriyi noktalara ulaştırmayı deneyin.'),
      play: [0.3, EDGE],
      seconds: 14,
      law: { title: tx('Hızlar nasıl toplanır'), law: 'v² = v²(yıldız) + v²(gaz)', worked: tx`22 bin parsek: √(33² + 25²) = 41 km/s, ölçülen 120`, note: tx('Çekimler toplanır, hızların kareleri toplanır. İçeride tutan bir değer dışarıda yetmez; dışarıda yeten bir değer içeride noktaların çok üstüne çıkar.') },
      dial: { label: tx('Yıldızların kütlesi (hesaplananın katı)'), min: 0.3, max: 30, value: 1, read: (k) => { if (!data) return ''; const d = data; return tx`${sig(k, 2)} kat: eğri noktaların içeride ${miss(missOf(d, (r) => visible(d, r, k), 0.3, 5))}, dışarıda ${miss(missOf(d, (r) => visible(d, r, k), 15))}`; } },
      quiz: { q: tx('Eksik kütle nerede olmalı?'), options: [tx('Galaksinin tam ortasında'), tx('Diskin çok ötesine yayılmış'), tx('Yalnız sarmal kollarda')], right: 1, why: tx('Fark dışarı doğru büyüyor. Kütle, parlak diskin dışına uzanan büyük bir küre olmalı: hale.') },
    },
    {
      title: tx('Karanlık haleyi tartmak'),
      text: tx('Galaksinin çevresine karanlık bir hale koyalım. Biçimi kozmik benzetimlerden geliyor; siz kütlesini bulacaksınız. Haleyi ağırlaştırdıkça mor eğri yükselir. Toplamı gösteren sarı eğri bütün noktaların ortasından geçtiğinde M33’ün karanlık maddesini tartmış olursunuz.'),
      play: [0.3, EDGE],
      seconds: 14,
      law: { title: tx('NFW halesi'), law: 'M(r) ∝ ln(1 + x) − x / (1 + x)', worked: tx`x = r / r_s, yoğunlaşma c = ${num(C_HALO, 1)}`.replace('r_s', 'rₛ'), note: tx('Navarro, Frenk ve White (1997). Yayımlanan hale 430 ± 100 milyar Güneş (Corbelli ve arkadaşları 2014). Siz biraz fazlasını bulursunuz: ekip yıldızların kütlesini de oynatarak uydurdu, biz sabit tuttuk.') },
      dial: { label: tx('Karanlık halenin kütlesi'), min: 1e10, max: 5e12, value: 5e10, read: (M) => { if (!data) return ''; const d = data; const m = missOf(d, (r) => total(d, r, M)); return tx`${billion(M, 2)}: eğri noktaların ortalama ${miss(m)}${Math.abs(M / best - 1) < 0.15 ? tx('. En iyi uyum; yayımlanan 430 ± 100 milyar.') : ''}`; } },
      quiz: { q: tx('Halenin kütlesi yıldızlarınkinin yaklaşık kaç katı?'), options: ['1', '10', '100'], right: 2, why: tx('430 milyar / 4,8 milyar ≈ 90. Bütün evrende karanlık madde normal maddenin beş katıdır; küçük galaksiler gazlarının çoğunu yitirmiştir.') },
    },
    {
      title: tx('Işığın bittiği yerde'),
      text: tx('Beyaz noktalar dönüşten hesaplanan toplam kütle, sarı eğri yıldızlarla gazın payı. Çizgiyi içeriden dışarıya sürükleyin. Merkeze yakın yerde görünen madde önemlidir; kenarda ise galaksinin neredeyse tamamı görünmez.'),
      play: [0.3, EDGE],
      seconds: 12,
      law: { title: tx('Dönüşten kütle'), law: 'M = v² r / G', worked: `(120 km/s)² × ${num(EDGE, 1)} kpc / G = ${billion(massInside(120, EDGE), 2)}`, note: tx('Küre sayılırsa. Bu yalnız ölçülen son noktaya kadar olan kütle; hale daha uzağa gider. Karanlık maddenin ne olduğu bilinmiyor. Bazı gökbilimciler onun yerine çekim yasasını değiştirmeyi dener; Mermi Kümesi dersi bunun neden zor olduğunu gösterir.') },
      dial: { label: tx('Merkeze uzaklık (bin parsek)'), min: 0.5, max: EDGE, step: 0.1, value: 2, read: (r) => { if (!data) return ''; const d = data; const all = massInside(between(d.m33.v, r), r); const seen = massInside(visible(d, r, 1), r); return tx`${num(r, 1)} bin parsek: kütlenin ${pct(num((1 - seen / all) * 100, 0))} kadarı karanlık`; } },
      quiz: { q: tx('Samanyolu’nun 220 km/s ile dönen Güneş’i merkeze 8.200 parsek. İçerideki kütle?'), options: [tx('90 milyon Güneş'), tx('90 milyar Güneş'), tx('90 trilyon Güneş')], right: 1, why: tx('220² × 8,2 / (4,3 × 10⁻⁶) ≈ 9 × 10¹⁰.') },
    },
  ],
  method: tx('Hızlar, yıldızların ve gazın payları Corbelli ve arkadaşlarının (2014) makalesindeki şekilden okundu. Halenin eğrisi NFW formülünden burada hesaplanır; yoğunlaşma yayımlanan 9,5’te sabit. Sahnedeki M33 gerçek fotoğraftır (ESO, VST), derinliği temsilîdir; dönüşü gösterilmez.'),
  sources: [
    { label: 'Corbelli+ 2014', url: 'https://arxiv.org/abs/1409.2665' },
    { label: 'Navarro, Frenk & White 1997', url: 'https://arxiv.org/abs/astro-ph/9611107' },
  ],
};
