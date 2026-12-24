import { AGE_NOW, ageGyr, growth, scaleAt } from '../../universe/CosmicWebSim';
import { pct, tx } from '../../i18n/core.ts';
import { num, sig } from '../format';
import { bars, clip, DIM, dots, FAINT, frame, INK, LINE, NOW, path, range, say, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, type Part } from './live';
import { gatherChi2, gathering, growthAt } from './physics';

/**
 * The cosmic web: the app's own time-lapse of matter gathering under gravity, with other amounts of
 * lumpiness to try, the real galaxies beside it, and the speed of the gathering as measured.
 */

const OM = 0.31;
const SIGMA8 = 0.811;
/** SDSS: main sample, BOSS and eBOSS (Alam et al. 2021, table 3). [z, f sigma8, error] */
const GROWTH: readonly (readonly [number, number, number])[] = [
  [0.15, 0.53, 0.16],
  [0.38, 0.497, 0.045],
  [0.51, 0.459, 0.038],
  [0.7, 0.473, 0.041],
  [0.85, 0.315, 0.095],
  [1.48, 0.462, 0.045],
];
/** Ripples in the ordinary matter when the light went free: 3 × ΔT/T of a few 1e-5 on the largest maps, to one digit. */
const START_Z = 1089;
/** The time line is even in the logarithm of the time: the early, quick changes get their share. */
const T0 = Math.log10(0.05);
const T1 = Math.log10(AGE_NOW);
const ageText = (gyr: number) => (gyr < 1 ? tx`${num(gyr * 1000, 0)} milyon yıl` : tx`${num(gyr, 1)} milyar yıl`);
const marks = [
  { at: Math.log10(0.5), label: tx('500 milyon yıl') },
  { at: Math.log10(3), label: tx('3 milyar yıl') },
  { at: T1, label: tx('bugün') },
];

class WebScene extends LiveScene {
  /** What the time-lapse on screen was made with. */
  private built = 1;
  private wanted = 0;

  protected override leave(): void {
    super.leave();
    clearTimeout(this.wanted);
  }

  /** Into the time-lapse, made with this lumpiness (1: as measured). */
  private async toSim(on: () => boolean, amp: number): Promise<void> {
    const u = this.app.universe;
    if (!this.app.views.inUniverse) await this.toScale(on, 'web');
    if (!on()) return;
    if (!u.simActive) u.enterSim();
    if (this.built !== amp) this.build(amp);
    u.simRunning = false;
    for (const k of ['darkMatter', 'gas', 'galaxies', 'slab'] as const) u.setSimLayer(k, true);
    await this.until(() => !on() || (!u.simLoading && !u.moving));
  }
  private build(amp: number): void {
    this.built = amp;
    this.app.universe.rebuildSim({ amp, om: OM });
  }

  private readonly film = (t: number) => {
    const u = this.app.universe;
    if (u.simActive && Math.abs(u.simTime - 10 ** t) > 1e-4) u.simTime = 10 ** t;
  };
  override setLayer(id: string, on: boolean): void {
    this.app.universe.setSimLayer(id as 'darkMatter', on);
  }
  private readonly simLayers = [
    { id: 'darkMatter', label: tx('Karanlık madde') },
    { id: 'gas', label: tx('Gaz') },
    { id: 'galaxies', label: tx('Galaksiler') },
  ];

  /** The new universe is worked out once the dial rests. */
  override dial(v: number): void {
    super.dial(v);
    if (this.step !== 1 || !this.there) return;
    clearTimeout(this.wanted);
    this.wanted = window.setTimeout(() => {
      const amp = this.value / SIGMA8;
      if (Math.abs(amp - this.built) > 0.02) this.build(amp);
    }, 350);
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toSim(on, 1),
      span: [T0, T1],
      marks,
      layers: this.simLayers,
      follow: this.film,
      timeText: (t) => ageText(10 ** t),
      readout: (t) => {
        const a = scaleAt(10 ** t);
        return [
          [tx('Evrenin yaşı'), ageText(10 ** t)],
          [tx('Evrenin boyu'), tx`bugünkünün ${num(a, 2)} katı`],
          [tx('Pürüzler'), tx`başlangıcın ${num(Math.round((growth(a) / growthAt(START_Z, OM)) / 10) * 10, 0)} katı`],
        ];
      },
      draw: (c, w, h, t) => {
        const box = { x: [-3.1, 0] as Pair, y: [-5, 1] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Pürüzlerin büyüklüğü'), xLabel: tx('Evrenin boyu (bugün = 1)'), xTicks: [-3, -2, -1, 0], yTicks: [-4, -2, 0], xText: (v) => num(10 ** v, 3), yText: (v) => (v ? `10⁻${['', '', '²', '', '⁴'][-v]}` : '1') });
        const D = (la: number) => Math.log10(growthAt(10 ** -la - 1, OM));
        const xs = range(-3.037, 0, 80);
        clip(c, at, box, () => {
          path(c, [at(-3.1, 0), at(0, 0)], LINE);
          path(c, xs.map((x) => at(x, D(x) + Math.log10(this.value * 1e-5) - D(-3.037))), NOW, 2);
          const now = Math.log10(scaleAt(10 ** t));
          dots(c, [at(now, D(now) + Math.log10(this.value * 1e-5) - D(-3.037))], 5, NOW);
        });
        say(c, at(-3.05, 0.25), tx('buradan yukarısı: madde kendi üstüne çöker'), DIM);
      },
    },
    {
      go: (on) => this.toSim(on, Math.round((this.value / SIGMA8) * 100) / 100 || 1),
      span: [T0, T1],
      marks,
      layers: this.simLayers,
      follow: this.film,
      middle: true,
      timeText: (t) => ageText(10 ** t),
      readout: (t) => [
        [tx('Evrenin yaşı'), ageText(10 ** t)],
        [tx('Pürüzlülük'), `σ₈ = ${num(this.value, 2)}`],
        [tx('Durum'), this.app.universe.simLoading ? tx('hesaplanıyor…') : tx('hazır')],
      ],
      draw: () => undefined,
    },
    {
      go: async (on) => {
        this.app.universe.exitSim();
        await this.toScale(on, 'web');
      },
      span: [0, 1],
      marks: [],
      timeText: () => tx('gerçek galaksiler'),
      readout: () => [
        [tx('Harita'), 'SDSS'],
        [tx('Işığın yolculuğu'), tx`${num(AGE_NOW - ageGyr(1 / (1 + this.value)), 1)} milyar yıl`],
        [tx('O zamanki pürüz'), tx`bugünkünün ${num(growthAt(this.value, OM), 2)} katı`],
      ],
      draw: (c, w, h, t) => {
        const box = { x: [0, 1.7] as Pair, y: [0.1, 0.75] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Toplanma hızı f σ₈'), xLabel: tx('Kırmızıya kayma z'), xTicks: [0, 0.5, 1, 1.5], yTicks: [0.2, 0.4, 0.6], tall: true });
        const seen = GROWTH.filter(([z]) => z <= t * 1.7);
        bars(c, at, seen, FAINT);
        dots(c, seen.map(([z, v]) => at(z, v)), 4, INK);
        clip(c, at, box, () => path(c, range(0, 1.7, 90).map((z) => at(z, gathering(z, this.value, OM))), NOW, 2));
      },
    },
  ];

  override dispose(): void {
    super.dispose();
    // The map as it was, and the measured universe in its time-lapse.
    if (this.built !== 1) this.build(1);
    this.app.universe.exitSim();
  }
}

export const WEB: LessonDef = {
  live: true,
  build: async (host) => new WebScene(host),
  steps: [
    {
      title: tx('Yüz binde birlik pürüzler'),
      text: tx('İlk ışık gökyüzünün her yerinde neredeyse aynıdır; farklar yüz binde birkaç kadar. Kütleçekimi bu pürüzleri büyütür: biraz yoğun yer çevresini çeker, daha yoğun olur. Film, 650 milyon ışık yılı genişliğinde bir kutuda bunun nasıl ağ ördüğünü gösterir. Başlangıçtaki pürüzü değiştirin: bugün 1’e ulaşması için ne kadar gerekirdi?'),
      play: [T0, T1],
      seconds: 22,
      law: { title: tx('Büyüme'), law: 'δ ∝ a / (1 + z)'.replace('a / (1 + z)', '1 / (1 + z)'), worked: tx`z = ${num(START_Z, 0)} → bugün: ${num(Math.round(1 / growthAt(START_Z, OM) / 10) * 10, 0)} kat`, note: tx('Bu en az binde birlik bir başlangıç gerektirir. Oysa ilk ışıktaki gaz yalnız on binde bir kadar pürüzlüydü. Demek ki ışıkla itişmeyen bir madde pürüzlerini daha önce büyütmeye başlamıştı: karanlık madde. Çizgi, pürüzler küçükken geçerli olan doğrusal kuramdır.') },
      dial: { label: tx('İlk ışıktaki pürüz (yüz binde)'), min: 1, max: 1000, value: 10, read: (v) => { const now = (v * 1e-5) / growthAt(START_Z, OM); return tx`${sig(v, 2)} → bugün ${sig(now, 2)}${now < 0.9 ? tx(': galaksi oluşmaz') : now < 1.15 ? tx(': galaksiler için gereken en az değer') : tx(': çöker, galaksi olur')}`; } },
      quiz: { q: tx('Karanlık madde neden daha erken toplanmaya başladı?'), options: [tx('Daha sıcak olduğu için'), tx('Işığın basıncını duymadığı için'), tx('Daha yeni olduğu için')], right: 1, why: tx('Gaz ışıkla birlikte ses dalgası olarak salınıyordu. Karanlık madde ışığa hiç aldırmadı.') },
    },
    {
      title: tx('Başka bir evren kurun'),
      text: tx('σ₈ evrenin bugün ne kadar pürüzlü olduğunu söyleyen sayıdır. Değiştirin; kutu aynı başlangıç deseniyle yeniden hesaplanır. Küçük değerde ağ soluk kalır, büyük değerde madde birkaç dev düğüme yığılır. Hangisi gerçeğe benziyor? Bir sonraki adımda ölçeceğiz.'),
      play: [T0, T1],
      seconds: 14,
      law: { title: tx('Pürüzlülük'), law: tx('σ₈ = 8 Mpc/h yarıçaplı kürelerdeki kütle farkı'), worked: `σ₈ = ${num(SIGMA8, 2)} → ±${pct(81)}`, note: tx('Planck’ın ilk ışıktan hesabı 0,811 ± 0,006. Hesap Zel’dovich yaklaşımıdır: ağın biçimini iyi verir, kümelerin içini vermez.') },
      dial: { label: 'σ₈', min: 0.3, max: 1.4, step: 0.01, value: SIGMA8, read: (v) => tx`σ₈ = ${num(v, 2)}: ${v < 0.65 ? tx('soluk bir ağ, az küme') : v > 1 ? tx('madde düğümlere yığılmış, boşluklar bomboş') : tx('bizim evrenimize yakın')}` },
      quiz: { q: tx('Büyük galaksi kümelerini saymak neden σ₈’i verir?'), options: [tx('Kümeler parlak olduğu için'), tx('En yüksek tepeler pürüzlülüğe çok duyarlı olduğu için'), tx('Kümeler yakın olduğu için')], right: 1, why: tx('Az bir artış nadir, çok yüksek tepelerin sayısını kat kat artırır.') },
    },
    {
      title: tx('Gerçek ağın büyüme hızı'),
      text: tx('Karşınızda gerçek ağ: SDSS’in ölçtüğü galaksiler. Galaksiler ipliklere ve kümelere doğru akar; bu hareket kırmızıya kaymayı bozduğu için haritadaki desen hafifçe ezilir. Ezilme toplanmanın hızını verir. Altı nokta 20 yıllık taramanın sonucu. σ₈’i değiştirip eğriyi noktalardan geçirin.'),
      play: [0, 1],
      seconds: 9,
      law: { title: tx('Toplanma hızı'), law: 'f σ₈ = Ωₘ(z)^0.55 · σ₈ · D(z)'.replace('0.55', num(0.55, 2)), worked: `z = 0,5, σ₈ = 0,81 → ${num(gathering(0.5, SIGMA8, OM), 2)}`.replace(/0,(?=\d)/g, num(0.1, 1).slice(0, 2)), note: tx('SDSS ekibinin (Alam ve arkadaşları 2021) yayımladığı değer 0,85 ± 0,03. İlk ışıktan gelen 0,811 ± 0,006 ile uyumlu: çekim, 13 milyar yıl boyunca genel göreliliğin dediği gibi çalışmış. Eğri Ωₘ = 0,31 ile.') },
      dial: { label: tx('Pürüzlülük σ₈'), min: 0.3, max: 1.4, step: 0.005, value: 0.5, read: (v) => { const x = gatherChi2(GROWTH, v, OM); return tx`σ₈ = ${num(v, 2)}, uyumsuzluk χ² = ${num(x, 1)}${Math.abs(v - 0.835) <= 0.015 ? tx(': en iyi uyum. Yayımlanan 0,85 ± 0,03.') : ''}`; } },
      quiz: { q: tx('Karanlık enerji ağın büyümesini nasıl etkiler?'), options: [tx('Hızlandırır'), tx('Yavaşlatır'), tx('Etkilemez')], right: 1, why: tx('Uzay hızla genişleyince madde bir araya gelemez. Ağın büyük ölçekteki deseni giderek donuyor.') },
    },
  ],
  method: tx('Film gerçek bir evren değil: ölçülen istatistikle kurulmuş rastgele bir kutu, Zel’dovich yaklaşımıyla hesaplanır. Filmdeki galaksiler maddenin yoğun yerlerine konmuştur. Üçüncü adımdaki galaksiler SDSS’in gerçek konumları, noktalar yayımlanmış ölçümlerdir. Ana örneklem, BOSS ve eBOSS ölçümleri burada bağımsız sayıldı.'),
  sources: [
    { label: 'Planck 2018', url: 'https://arxiv.org/abs/1807.06209' },
    { label: 'Alam+ 2021 (eBOSS)', url: 'https://arxiv.org/abs/2007.08991' },
    { label: 'Carroll, Press & Turner 1992', url: 'https://doi.org/10.1146/annurev.aa.30.090192.002435' },
  ],
};
