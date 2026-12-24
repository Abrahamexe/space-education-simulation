import { tx } from '../../i18n/core.ts';
import { num } from '../format';
import { clip, DIM, frame, INK, NOW, path, range, say, type At, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, measured, type Measured, type Part } from './live';
import { balmer, doppler, fitPlanck, planck, wien } from './physics';
import { fluxAt, NM, rainbow } from './spectrum';

/**
 * Reading starlight: temperature from the colour, hydrogen from its lines, the kind of star from the
 * whole pattern, and speed from the shift. Every spectrum is a measurement (scripts/build-lessons.mjs).
 */

const T_SUN = 5772;
/** Of the Balmer series, in air (nm). */
const SERIES = 364.507;
/** 3C 273 (Schmidt 1963; NED). */
const Z_273 = 0.1583;
const GREEK = ['α', 'β', 'γ', 'δ', 'ε'];
/** Fraunhofer's lines of the Sun with their makers (nm, air). */
const SUN_LINES: readonly (readonly [number, string])[] = [
  [393.4, 'Ca'],
  [430.8, 'Fe'],
  [486.1, 'H'],
  [517.5, 'Mg'],
  [589.3, 'Na'],
  [656.3, 'H'],
  [686.9, 'O₂'],
];

const KINDS = [
  { f: 'lamlep', name: 'λ Leporis', type: 'B0,5', T: '28.000', why: tx('Helyum çizgileri. O kadar sıcak ki hidrojenin çoğu elektronunu yitirmiş, çizgileri zayıf.') },
  { f: 'vega', name: 'Vega', type: 'A0', T: '9.600', why: tx('Hidrojen çizgileri en güçlü bu sıcaklıkta.') },
  { f: 'sun', name: tx('Güneş'), type: 'G2', T: '5.800', why: tx('Kalsiyum, demir, sodyum: metaller öne çıkıyor.') },
  { f: 'vb8', name: 'VB 8', type: 'M7', T: '2.700', why: tx('Moleküller dayanabiliyor: titanyum oksit ışığı geniş bantlar hâlinde yutuyor.') },
] as const;
const kelvin = (s: string) => `${num(Number(s.replace('.', '')), 0)} K`;

const nmText = (t: number) => `${num(t, 0)} nm`;
const axis = { x: NM as Pair, y: [0, 1.08] as Pair, xTicks: [400, 450, 500, 550, 600, 650, 700, 750], yTicks: [0, 0.5, 1], tall: true, xLabel: tx('Dalga boyu (nm)') };
const marks = [{ at: 400, label: tx('mor') }, { at: 530, label: tx('yeşil') }, { at: 700, label: tx('kırmızı') }];

let data: Measured | null = null;
const curveOf = (to: number) => range(NM[0], Math.min(to, NM[1]), 380);

class LightScene extends LiveScene {
  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
  }

  /** A spectrum in its chart, up to the wavelength reached. */
  private chart(c: CanvasRenderingContext2D, w: number, h: number, f: readonly number[], title: string, t: number): At {
    const at = frame(c, w, h, { ...axis, title, xTicks: w < 600 ? [400, 500, 600, 700] : axis.xTicks });
    rainbow(c, at, f, t);
    path(c, curveOf(t).map((nm) => at(nm, fluxAt(f, nm))), INK, 1);
    return at;
  }

  /** Upright marks over a chart, named on top. */
  private lines(c: CanvasRenderingContext2D, at: At, list: readonly (readonly [number, string])[], color: string): void {
    for (const [nm, name] of list) {
      if (nm > NM[1] || nm < NM[0]) continue;
      const [x, y0] = at(nm, 0);
      const [, y1] = at(nm, 1.04);
      path(c, [[x, y0], [x, y1]], color, 1, [3, 3]);
      say(c, [x + 3, y1 + 8], name, color);
    }
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toSolar(on, 'sun'),
      span: NM,
      marks,
      timeText: nmText,
      readout: (t) => [
        [tx('Tayf'), tx('Güneş (Hubble’ın standart tayfı)')],
        [tx('Dalga boyu'), nmText(t)],
        [tx('Buradaki ışık'), `${num(fluxAt(this.d.spectra.sun, t) * 100, 0)} / 100`],
      ],
      draw: (c, w, h, t) => {
        const f = this.d.spectra.sun;
        const at = this.chart(c, w, h, f, tx('Güneş’in ışığı'), t);
        const T = this.value || T_SUN;
        const { scale } = fitPlanck(f, T);
        clip(c, at, axis, () => path(c, range(NM[0], NM[1], 190).map((nm) => at(nm, scale * planck(nm, T))), NOW, 2));
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'vega'),
      span: NM,
      marks,
      timeText: nmText,
      readout: (t) => [
        [tx('Tayf'), 'Vega'],
        [tx('Dalga boyu'), nmText(t)],
        [tx('Hidrojen çizgileri'), range(3, 7, 4).map((n) => num(balmer(n), 0)).join(', ')],
      ],
      draw: (c, w, h, t) => {
        const at = this.chart(c, w, h, this.d.spectra.vega, tx('Vega’nın ışığı'), t);
        const k = (this.value || 345) / SERIES;
        this.lines(c, at, GREEK.map((g, i) => [balmer(i + 3) * k, `H${g}`]), NOW);
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'proxima'),
      span: NM,
      marks,
      timeText: nmText,
      readout: () => {
        const k = this.kind;
        return [
          [tx('Tayf'), k.name],
          [tx('Tayf türü'), k.type.replace(',', num(0.1, 1).charAt(1))],
          [tx('Sıcaklık'), kelvin(k.T)],
        ];
      },
      draw: (c, w, h, t) => {
        const k = this.kind;
        const at = this.chart(c, w, h, this.d.spectra[k.f], `${k.name} · ${kelvin(k.T)}`, t);
        if (k.f === 'sun') this.lines(c, at, SUN_LINES, DIM);
        if (k.f === 'vega') this.lines(c, at, GREEK.map((g, i) => [balmer(i + 3), `H${g}`]), DIM);
        if (k.f === 'vb8') this.lines(c, at, [[616, 'TiO'], [665, 'TiO'], [705, 'TiO'], [759, 'TiO']], DIM);
        if (k.f === 'lamlep') this.lines(c, at, [[402.6, 'He'], [447.1, 'He'], [587.6, 'He']], DIM);
      },
    },
    {
      go: (on) => this.toPlace(on, '3c273'),
      span: NM,
      marks,
      timeText: nmText,
      readout: () => [
        [tx('Tayf'), '3C 273'],
        [tx('Kayma'), `z = ${num(this.value, 3)}`],
        [tx('Uzaklaşma hızı'), `${num(Math.round(doppler(this.value) / 100) * 100, 0)} km/s`],
      ],
      draw: (c, w, h, t) => {
        const at = this.chart(c, w, h, this.d.spectra.q3c273, tx('3C 273’ün ışığı'), t);
        this.lines(c, at, GREEK.slice(0, 4).map((g, i) => [balmer(i + 3) * (1 + this.value), `H${g}`]), NOW);
      },
    },
  ];

  private get kind() {
    return KINDS[Math.min(KINDS.length, Math.max(1, Math.round(this.value))) - 1] ?? KINDS[0];
  }
}

const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;

export const LIGHT: LessonDef = {
  live: true,
  build: async (host) => new LightScene(host, (data = await measured())),
  steps: [
    {
      title: tx('Renk sıcaklığı söyler'),
      text: tx('Güneş’in ışığını bir prizmadan geçirip renklerine ayırdık. Beyaz eğri her renkte ne kadar ışık geldiğini gösterir. Sıcak her cisim kendi sıcaklığına özgü bir eğriyle parlar: soğuksa kırmızıda, sıcaksa mavide daha güçlüdür. Sarı eğriyi ölçülen ışığa oturtun ve Güneş’in yüzey sıcaklığını kendiniz bulun.'),
      play: [NM[0], NM[1]],
      seconds: 8,
      law: { title: tx('Wien yasası'), law: 'λ = 2.898.000 / T'.replace(/\./g, num(1000, 0).charAt(1)), worked: `T = ${num(T_SUN, 0)} K → ${num(wien(T_SUN), 0)} nm`, note: tx('λ en parlak yer (nanometre), T kelvin. Sarı eğri Planck yasasıdır: ideal bir cismin ışığı. 5.772 K, Güneş’in bütün ışığından hesaplanan değerdir. Görünür ışıkta siz biraz daha yükseğini, yaklaşık 5.900 K bulursunuz: eğri tam ideal değildir.') },
      dial: {
        label: tx('Yüzey sıcaklığı (K)'),
        min: 3000,
        max: 12_000,
        value: 3800,
        read: (T) => {
          const miss = data ? fitPlanck(data.spectra.sun, T).miss : null;
          const base = tx`${num(Math.round(T / 10) * 10, 0)} K, en parlak ${num(wien(T), 0)} nm`;
          return miss === null ? base : tx`${base}. Ortalama sapma ${num(miss * 100, 1)}${miss < 0.0412 ? tx(': en iyi uyum bu. Yayımlanan 5.772 K.') : ''}`;
        },
      },
      quiz: { q: tx('Betelgeuse 3.600 kelvin. En çok hangi ışıkta parlar?'), options: [tx('Mavi'), tx('Yeşil'), tx('Kızılötesi')], right: 2, why: tx('2.898.000 / 3.600 = 805 nm. Gözün gördüğü sınırın hemen ötesinde; biz yalnız kırmızı ucunu görürüz.') },
    },
    {
      title: tx('Karanlık çizgiler: atomların parmak izi'),
      text: tx('Vega’nın ışığında karanlık çizgiler var. Yıldızın dış katmanındaki hidrojen, tam belirli renkleri yutar. 1885’te öğretmen Johann Balmer bu çizgilerin tek bir sayıdan çıktığını gördü. O sayıyı değiştirip beş sarı işareti beş karanlık çizginin üstüne aynı anda oturtun.'),
      play: [NM[0], NM[1]],
      seconds: 8,
      law: { title: tx('Balmer formülü'), law: 'λ = B n² / (n² − 4)', worked: `n = 3 → ${num(SERIES, 1)} × 9/5 = ${num(balmer(3), 1)} nm`, note: tx('n = 3, 4, 5… elektronun çıktığı basamaktır; ikinci basamaktan çıkar. Formül önce ölçümden bulundu, 28 yıl sonra Bohr atom modeliyle açıkladı.') },
      dial: { label: tx('Balmer’in sayısı B (nm)'), min: 340, max: 390, step: 0.1, value: 345, read: (v) => tx`B = ${num(v, 1)} nm: ${near(v, SERIES, 0.35) ? tx('beş çizgi birden oturdu. Laboratuvardaki değer 364,5 nm.') : v < SERIES ? tx('işaretler solda kaldı') : tx('işaretler sağda kaldı')}` },
      quiz: { q: tx('Aynı çizgiler neden her hidrojen bulutunda aynı yerdedir?'), options: [tx('Bütün bulutlar aynı sıcaklıkta'), tx('Hidrojen atomunun enerji basamakları her yerde aynı'), tx('Işık yolda değişmez')], right: 1, why: tx('Basamaklar atomun kendisinden gelir. Bu yüzden Dünya’daki laboratuvarla milyarlarca ışık yılı ötesi karşılaştırılabilir.') },
    },
    {
      title: tx('Hangi yıldız, kaç derece?'),
      text: tx('Karşınızdaki Proxima gibi küçük kırmızı cüceler Vega’dan bambaşka görünür. Oysa yıldızların hepsi hemen hemen aynı maddeden yapılmıştır. Farkı yaratan sıcaklıktır: her sıcaklıkta başka atomlar ışık yutar. Dört gerçek yıldızı sırayla açıp bakın.'),
      play: [NM[0], NM[1]],
      seconds: 6,
      law: { title: tx('Tayf dizisi'), law: 'O B A F G K M', worked: tx('sıcak → soğuk: 40.000 K … 2.500 K'), note: tx('Dizinin sıcaklık dizisi olduğunu Annie Cannon’un sınıflarıyla Cecilia Payne gösterdi (1925). Payne yıldızların çoğunlukla hidrojen olduğunu da buldu; önce kimse inanmadı. VB 8, Proxima gibi bir kırmızı cücedir, biraz daha soğuk.') },
      dial: { label: tx('Yıldızın adı'), min: 1, max: KINDS.length, step: 1, value: 4, read: (v) => { const k = KINDS[Math.round(v) - 1]; return `${k.name}, ${kelvin(k.T)}. ${k.why}`; } },
      quiz: { q: tx('Bir yıldızın tayfında güçlü titanyum oksit bantları var. Nasıl bir yıldız?'), options: [tx('Çok sıcak ve mavi'), tx('Güneş gibi'), tx('Soğuk ve kırmızı')], right: 2, why: tx('Moleküller yaklaşık 4.000 kelvinin üstünde parçalanır. Molekül görüyorsanız yıldız soğuktur.') },
    },
    {
      title: tx('Kayan çizgiler: hız'),
      text: tx('1963’te Maarten Schmidt bu “yıldızın” tayfındaki parlak çizgileri tanıyamadı. Sonra anladı: hidrojenin çizgileriydi ama hepsi aynı oranda kırmızıya kaymıştı. 3C 273 bir yıldız değil, uzak bir galaksinin merkezindeki dev kara delikti. Hidrojen işaretlerini tepelerin üstüne kaydırıp kaymayı bulun.'),
      play: [NM[0], NM[1]],
      seconds: 8,
      law: { title: tx('Kırmızıya kayma'), law: tx('1 + z = gözlenen λ / laboratuvardaki λ'), worked: `Hβ: ${num(balmer(4) * (1 + Z_273), 1)} / ${num(balmer(4), 1)} = ${num(1 + Z_273, 3)}`, note: tx('Çizgiler burada parlak, çünkü ışık kara deliğin yakınındaki sıcak gazdan geliyor. Bu uzaklıkta kaymayı evrenin genişlemesi yapar; “hız” onun karşılığıdır.') },
      dial: { label: tx('Kayma z'), min: 0, max: 0.3, step: 0.0005, value: 0.02, read: (z) => tx`z = ${num(z, 3)}: ${near(z, Z_273, 0.0025) ? tx('Hβ, Hγ ve Hδ tepelere oturdu. Yayımlanan 0,158.') : tx('işaretler tepelerde değil')}` },
      quiz: { q: tx('Bir galaksinin Hα çizgisi 656 yerine 722 nm’de görünüyor. z kaçtır?'), options: ['0.01', '0.10', '1.10'].map((x) => num(Number(x), 2)), right: 1, why: tx('722 / 656 = 1,10; z = 0,10. Bütün çizgiler aynı oranda kaydığı için tek çizgi yanıltabilir, iki çizgi yanıltmaz.') },
    },
  ],
  method: tx('Bütün tayflar gerçek ölçüm: Güneş, Vega, λ Leporis ve VB 8 Hubble’ın ölçü yıldızlarından (CALSPEC), 3C 273 Brown ve arkadaşlarının atlasından (2019). Yarım nanometrelik adımlarla ortalandı, en parlak yer 100 sayıldı. Renk şeridi gözün gördüğüne yakın çizildi. Temsilî olan: yıldızların sahnedeki yüzeyleri.'),
  sources: [
    { label: 'CALSPEC (STScI)', url: 'https://www.stsci.edu/hst/instrumentation/reference-data-for-calibration-and-tools/astronomical-catalogs/calspec' },
    { label: 'Brown+ 2019', url: 'https://doi.org/10.17909/t9-3dbt-8734' },
    { label: 'Schmidt 1963', url: 'https://doi.org/10.1038/1971040a0' },
  ],
};
