import { tx } from '../../i18n/core.ts';
import { num } from '../format';
import { clip, DIM, dots, FAINT, frame, INK, LINE, NOW, path, range, say, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, measured, type Measured, type Part } from './live';
import { age, balmer, C_KMS, lumDist, misses, modulus, sizeAt } from './physics';
import { colorOf } from './spectrum';

/**
 * The expanding universe: stretched light, then 1580 supernovae of Pantheon+ from which the reader finds
 * how much matter there is, and what follows for the age and the future.
 */

/** Brout et al. 2022, flat universe, supernovae alone. */
const OM = 0.334;
const H0 = 67.4;
/** Brightness zero of the chart's model: absolute for H₀ 70. */
const Z = [0.01, 2.3] as const;
const lz = Math.log10;

let data: Measured | null = null;

class ExpansionScene extends LiveScene {
  /** Averages in narrow steps of redshift, drawn bold over the single stars. */
  private readonly bins: [number, number, number][];

  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
    const shift = misses(d.sne, OM).shift;
    this.bins = range(lz(Z[0]), lz(Z[1]), 26)
      .map((a) => {
        const use = d.sne.filter(([z]) => lz(z) >= a && lz(z) < a + 0.0908);
        const w = use.reduce((s, q) => s + 1 / q[2] ** 2, 0);
        return [10 ** (a + 0.0454), use.reduce((s, [z, mu, e]) => s + (mu - shift - modulus(z, 70, 0, 0)) / e ** 2, 0) / w, use.length > 2 ? 1 / Math.sqrt(w) : 9] as [number, number, number];
      })
      .filter((q) => q[2] < 0.2);
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toScale(on, 'web'),
      span: [0, 1],
      marks: [{ at: 0, label: tx('yola çıkış') }, { at: 1, label: tx('bugün') }],
      timeText: (t) => (t > 0.995 ? tx('bugün') : tx('ışık yolda')),
      readout: (t) => {
        const a = 1 / (1 + this.value);
        const now = a ** (1 - t);
        return [
          [tx('Evrenin boyu'), tx`bugünkünün ${num(now, 2)} katı`],
          [tx('Dalga boyu'), `${num(balmer(4) * (now / a), 0)} nm`],
          [tx('Yolculuk'), tx`${num(age(H0, 0.315) - this.when(a), 1)} milyar yıl`],
        ];
      },
      middle: true,
      draw: (c, w, h, t) => {
        // A wave of light that stretches with space between two galaxies.
        const a = 1 / (1 + this.value);
        const now = a ** (1 - t);
        const mid = h * 0.5;
        const half = Math.min(w * 0.42, 560) * now;
        const nm = balmer(4) * (now / a);
        const waves = 14;
        const at = (u: number): Pair => [w / 2 - half + 2 * half * u, mid + Math.sin(u * waves * 2 * Math.PI) * Math.min(26, h * 0.05)];
        c.fillStyle = 'rgba(0,0,0,0.55)';
        c.fillRect(0, mid - 62, w, 124);
        const head = Math.min(1, t * 1.02);
        const color = nm > 760 ? '#8a1f12' : colorOf(Math.max(380, nm));
        path(c, range(0, head, 420).map(at), color, 2.5);
        dots(c, [[w / 2 - half, mid], [w / 2 + half, mid]], 5, INK);
        say(c, [w / 2 - half, mid + 50], tx('uzak galaksi'), FAINT, half > 90 ? 'center' : 'right');
        say(c, [w / 2 + half, mid + 50], tx('biz'), FAINT, 'center');
        if (nm > 760) say(c, [w / 2, mid - 44], tx('kızılötesi: gözle görünmez'), DIM, 'center');
      },
    },
    {
      go: (on) => this.toScale(on, 'observable'),
      span: [0, 1],
      marks: [],
      timeText: () => tx`${num(this.d.sne.length, 0)} süpernova`,
      readout: () => [
        [tx('Süpernova'), num(this.d.sne.length, 0)],
        [tx('Madde payı'), `Ωₘ = ${num(this.value, 2)}`],
        [tx('Karanlık enerji'), `${num(1 - this.value, 2)}`],
      ],
      draw: (c, w, h, t) => {
        const x: Pair = [lz(Z[0]), lz(Z[1])];
        const box = { x, y: [-1.1, 0.65] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Boş evrene göre parlaklık farkı (kadir)'), xLabel: tx('Kırmızıya kayma z'), xTicks: [0.01, 0.03, 0.1, 0.3, 1, 2].map(lz), xText: (v) => num(10 ** v, 2), yTicks: [-1, -0.5, 0, 0.5], tall: true });
        clip(c, at, box, () => {
          const shown = x[0] + (x[1] - x[0]) * Math.min(1, t * 1.15);
          const shift = misses(this.d.sne, OM).shift;
          dots(c, this.d.sne.filter(([z]) => lz(z) <= shown).map(([z, mu]) => at(lz(z), mu - shift - modulus(z, 70, 0, 0))), 1.1, 'rgba(255,255,255,0.28)');
          const model = (om: number) => range(x[0], x[1], 90).map((v) => at(v, modulus(10 ** v, 70, om) - modulus(10 ** v, 70, 0, 0)));
          path(c, [at(x[0], 0), at(x[1], 0)], LINE);
          path(c, model(this.value), NOW, 2);
          const use = this.bins.filter(([z]) => lz(z) <= shown);
          c.strokeStyle = INK;
          c.beginPath();
          for (const [z, m, e] of use) {
            c.moveTo(...at(lz(z), m - e));
            c.lineTo(...at(lz(z), m + e));
          }
          c.stroke();
          dots(c, use.map(([z, m]) => at(lz(z), m)), 3, INK);
        });
        say(c, at(x[0] + 0.04, 0.5), tx('daha sönük, daha uzak'), DIM);
        say(c, at(x[0] + 0.04, -0.95), tx('daha parlak, daha yakın'), DIM);
      },
    },
    {
      go: (on) => this.toScale(on, 'observable'),
      span: [0, 25],
      marks: [{ at: 13.8, label: tx('bugün') }],
      timeText: (t) => tx`${num(t, 1)} milyar yıl`,
      readout: (t) => [
        [tx('Evrenin yaşı'), tx`${num(age(H0, this.value), 1)} milyar yıl`],
        [tx('Zaman'), tx`${num(t, 1)} milyar yıl`],
        [tx('Evrenin boyu'), tx`bugünkünün ${num(sizeAt(t, H0, this.value), 2)} katı`],
      ],
      draw: (c, w, h, t) => {
        const box = { x: [0, 25] as Pair, y: [0, 2.2] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Evrenin boyu (bugün = 1)'), xLabel: tx('Büyük Patlama’dan sonra milyar yıl'), xTicks: [0, 5, 10, 15, 20, 25], yTicks: [0.5, 1, 1.5, 2], tall: true });
        clip(c, at, box, () => {
          path(c, [at(0, 1), at(25, 1)], LINE);
          path(c, range(0.02, 25, 220).map((x) => at(x, sizeAt(x, H0, 0.999))), DIM, 1, [4, 4]);
          path(c, range(0.02, 25, 220).map((x) => at(x, sizeAt(x, H0, this.value))), 'rgba(255,210,122,0.4)', 1.5);
          path(c, range(0.02, Math.max(0.05, t), 200).map((x) => at(x, sizeAt(x, H0, this.value))), NOW, 2);
          const now = age(H0, this.value);
          path(c, [at(now, 0), at(now, 1)], FAINT, 1, [3, 4]);
          dots(c, [at(now, 1)], 4, INK);
          dots(c, [at(t, sizeAt(t, H0, this.value))], 5, NOW);
        });
        say(c, at(9, sizeAt(9, H0, 0.999) + 0.12), tx('yalnız madde olsaydı'), DIM, 'right');
      },
    },
  ];

  /** Age (Gyr) when the universe had this size. */
  private when(a: number): number {
    const om = 0.315;
    return (977.792 / H0) * (2 / (3 * Math.sqrt(1 - om))) * Math.asinh(Math.sqrt((1 - om) / om) * a ** 1.5);
  }
}

export const EXPANSION: LessonDef = {
  live: true,
  build: async (host) => new ExpansionScene(host, (data = await measured())),
  steps: [
    {
      title: tx('Yolda uzayan ışık'),
      text: tx('Galaksiler uzayın içinde kaçışmıyor; aralarındaki uzay büyüyor. Yoldaki ışığın dalgaları da onunla birlikte uzar. Çizgilerin kaç kat kaydığı, ışık yola çıktığından beri evrenin kaç kat büyüdüğünü doğrudan söyler. Kaymayı değiştirip hidrojenin mavi-yeşil çizgisine ne olduğuna bakın.'),
      play: [0, 1],
      seconds: 9,
      law: { title: tx('Kayma ve evrenin boyu'), law: '1 + z = a(bugün) / a(o zaman)', worked: tx`z = 1 → evren bugünkünün yarısı; ${num(balmer(4), 0)} nm → ${num(balmer(4) * 2, 0)} nm`, note: tx('Haritadaki galaksilerin z’si 0,1 kadardır. Webb’in bulduğu en uzak galaksilerde 14’ü geçer; ilk ışıkta 1.090. Yolculuk süreleri Planck ölçümlerine göre (H₀ = 67,4, Ωₘ = 0,315).') },
      dial: { label: tx('Kırmızıya kayma z'), min: 0.01, max: 15, value: 0.5, read: (z) => tx`z = ${num(z, 2)}: evren bugünkünün 1/${num(1 + z, 2)} boyundaydı` },
      quiz: { q: tx('z = 3’teki bir galaksinin ışığı yola çıktığında galaksiler arası uzaklıklar bugünkünün ne kadarıydı?'), options: ['1/2', '1/3', '1/4'], right: 2, why: tx('1 + z = 4. Uzunluklar 4 kat, hacimler 64 kat büyüdü.') },
    },
    {
      title: tx('Evrende ne var?'),
      text: tx('Madde genişlemeyi frenler. O hâlde uzak süpernovalar, maddesiz bir evrende olacağından yakın ve parlak görünmeli. 1998’de tersi çıktı: sönüktüler. Genişleme hızlanıyor. İnce noktalar 1.580 gerçek süpernova, kalınlar ortalamaları. Madde payını değiştirip sarı eğriyi noktalara oturtun.'),
      play: [0, 1],
      seconds: 9,
      law: { title: tx('Parlaklık uzaklığı'), law: 'd = (1 + z) (c / H₀) ∫ dz / E(z)', worked: tx`z = 0,5: Ωₘ = 0,33 → ${num((lumDist(0.5, OM) * C_KMS) / 70 / 1000, 2)} milyar parsek; Ωₘ = 1 → ${num((lumDist(0.5, 1) * C_KMS) / 70 / 1000, 2)}`, note: tx('E(z) = √(Ωₘ(1+z)³ + 1 − Ωₘ); evren düz sayıldı. Pantheon+ ekibi bütün belirsizlikleri hesaba katıp 0,334 ± 0,018 buldu (Brout ve arkadaşları 2022). Geriye kalan üçte iki, ne olduğu bilinmeyen karanlık enerjidir. Nobel 2011.') },
      dial: { label: tx('Maddenin payı Ωₘ'), min: 0.02, max: 1, step: 0.01, value: 1, read: (om) => { if (!data) return ''; const { rms, chi2 } = misses(data.sne, om); return tx`Ωₘ = ${num(om, 2)}: ortalama sapma ${num(rms, 3)} kadir${chi2 < 682.9 ? tx('. En iyi uyum; yayımlanan 0,334 ± 0,018.') : om > 0.95 ? tx(': yalnız madde, noktaların altında kalıyor') : ''}`; } },
      quiz: { q: tx('Süpernovalar gerçekte toz yüzünden sönük olabilir miydi?'), options: [tx('Evet, bu dışlanamaz'), tx('Hayır: çok uzaktakiler yeniden parlak tarafa döner'), tx('Hayır: uzayda toz yok')], right: 1, why: tx('Toz uzaklıkla hep artardı. Oysa z = 1’den sonra eğri aşağı döner: o zamanlar madde baskındı ve genişleme yavaşlıyordu.') },
    },
    {
      title: tx('Evrenin yaşı ve geleceği'),
      text: tx('Madde payı bilinince film geriye sarılabilir: evrenin boyu sıfır olana kadar. Bulduğunuz payı girin ve yaşı okuyun. Yalnız madde olsaydı evren en yaşlı yıldızlarından genç çıkardı. İleride ise uzaklıklar giderek daha hızlı büyüyecek.'),
      play: [0, 25],
      seconds: 14,
      law: { title: tx('Yaş'), law: 't₀ = 2 asinh √((1 − Ωₘ)/Ωₘ) / (3 H₀ √(1 − Ωₘ))', worked: tx`H₀ = 67,4, Ωₘ = 0,315 → ${num(age(H0, 0.315), 2)} milyar yıl`, note: tx('Planck uydusunun ölçümü 13,80 ± 0,02 milyar yıl. Bilinen en yaşlı yıldızlar 12–13,5 milyar yaşında. H₀ için 73 kullanırsanız yaş 12,9’a iner: Hubble gerilimi burada da görünür. İlk 50 bin yılın ışınımı burada hesaba katılmadı.') },
      dial: { label: tx('Maddenin payı Ωₘ'), min: 0.05, max: 0.99, step: 0.005, value: 0.9, read: (om) => tx`Ωₘ = ${num(om, 2)} → ${num(age(H0, om), 1)} milyar yıl${Math.abs(om - 0.315) < 0.004 ? tx(': Planck’ın değeri') : age(H0, om) < 12.5 ? tx(' (en yaşlı yıldızlardan genç)') : ''}` },
      quiz: { q: tx('Genişleme ne zaman hızlanmaya başladı?'), options: [tx('Büyük Patlama’da'), tx('Yaklaşık 6 milyar yıl önce'), tx('Daha başlamadı')], right: 1, why: tx('Madde seyreldikçe çekimi zayıfladı, karanlık enerji ise seyrelmedi. Evren bugünkünün 0,6 katı boyundayken üstün geldi.') },
    },
  ],
  method: tx('Süpernovalar Pantheon+ derlemesi (z > 0,01, Sefe galaksileri çıkarıldı). Uydurma burada yalnız tek tek belirsizliklerle yapılır; yayımlanan sonuç ortak belirsizlikleri de içerir. Uzaklıklar ve yaşlar formülden hesaplanır. Temsilî olan: birinci adımdaki dalga, gerçekte dalga boyu galaksiler arası uzaklığın yanında ölçülemeyecek kadar küçüktür.'),
  sources: [
    { label: 'Scolnic+ 2022', url: 'https://arxiv.org/abs/2112.03863' },
    { label: 'Brout+ 2022', url: 'https://arxiv.org/abs/2202.04077' },
    { label: 'Riess+ 1998', url: 'https://arxiv.org/abs/astro-ph/9805201' },
    { label: 'Planck 2018', url: 'https://arxiv.org/abs/1807.06209' },
  ],
};
