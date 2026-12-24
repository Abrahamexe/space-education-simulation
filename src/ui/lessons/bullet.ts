import { Vector3 } from 'three';
import { KM_PER_PC, schwarzschildKm } from '../../physics/formulas';
import { pct, tx } from '../../i18n/core.ts';
import { CollisionView, loadCollision, type CollisionData } from '../collision/CollisionView';
import { num, sci, sig } from '../format';
import type { LessonDef, LessonScene } from './LessonView';

/**
 * The Bullet Cluster, 1E 0657-56: what gas does in a collision, and dark matter does not. The scene is
 * the gas-dynamics calculation of scripts/bake-bullet.ts; every number below comes from it, from the
 * formula beside it, or from the paper named.
 */

// ---- Numbers ------------------------------------------------------------------------------------
/** Mpc³ / Gyr² / 1e14 M☉, and km/s in a Mpc/Gyr (as in bake-bullet.ts). */
const G = 0.44985;
const KMS = 977.8;
const MAIN = { m: 15, rs: 1.181, c: 2 };
const SUB = 1.5;
/** Gyr after the closest approach when the two are 0.72 Mpc apart, as they are seen. */
const TODAY = 0.18;

/** Speed after falling from rest, far away, to d (Mpc). */
const fall = (d: number) => Math.sqrt((2 * G * (MAIN.m + SUB)) / d) * KMS;
/** Speed of sound (km/s) in fully ionised gas of kT keV: mu = 0.6, gamma = 5/3. */
const sound = (keV: number) => Math.sqrt(((5 / 3) * keV) / (0.6 * 938_272)) * 299_792;
/** Behind a shock of Mach number M: temperature and density against those ahead (gamma = 5/3). */
export const jumpT = (M: number) => ((5 * M * M - 1) * (M * M + 3)) / (16 * M * M);
export const jumpRho = (M: number) => (4 * M * M) / (M * M + 3);
/** Bending by a point mass (arcseconds): 1e14 M☉, impact parameter in Mpc. */
const bend = (m14: number, b: number) => ((2 * schwarzschildKm(m14 * 1e14)) / (b * 1e6 * KM_PER_PC)) * 206_265;
/** Mean surface density (g/cm²) of the main halo inside b (Mpc) of its centre: NFW, Łokas & Mamon 2001. */
export function surface(b: number): number {
  const x = b / MAIN.rs;
  const m = Math.log(1 + MAIN.c) - MAIN.c / (1 + MAIN.c);
  const inside = (MAIN.m / m) * (Math.log(x / 2) + Math.acosh(1 / x) / Math.sqrt(1 - x * x));
  return (inside * 1e14 * 1.98841e33) / (Math.PI * (b * 3.085_678e24) ** 2);
}
const NEAR = 0.25;
const SIGMA = surface(NEAR);
const hit = (perMass: number) => 1 - Math.exp(-SIGMA * perMass);

// ---- Scene ----------------------------------------------------------------------------------------
class BulletScene implements LessonScene {
  readonly stage;
  readonly span;
  readonly marks = [
    { at: 0, label: tx('en yakın geçiş') },
    { at: TODAY, label: tx('bugün') },
  ];
  readonly layers = [
    { id: 'gas', label: tx('Sıcak gaz') },
    { id: 'dark', label: tx('Karanlık madde') },
    { id: 'galaxies', label: tx('Galaksiler') },
    { id: 'lens', label: tx('Mercek etkisi'), title: tx('Arkadaki galaksilerin ışığındaki bükülme; görülsün diye yaklaşık 60 kat büyütüldü') },
  ];
  readonly key = { label: tx('Gazın sıcaklığı'), css: 'linear-gradient(90deg, #1a6bff, #8c248c, #ff3d0a, #ffb347)', from: '6 keV', to: '45 keV' };

  constructor(
    private readonly view: CollisionView,
    private readonly data: CollisionData,
  ) {
    this.stage = view.stage;
    this.span = view.span;
    const { camera, controls } = this.stage;
    // Framed for a wide window; a narrow one steps back.
    const k = Math.max(1, (1.5 / camera.aspect) ** 0.8);
    camera.position.set(0, 0.35 * k, 3.6 * k);
    controls.maxDistance = Math.max(9, 4 * k);
  }

  get time(): number {
    return this.view.time;
  }
  set time(t: number) {
    this.view.setTime(t);
  }

  timeText(t: number): string {
    const myr = Math.round((t * 1000) / 5) * 5;
    return myr === 0 ? tx('en yakın geçiş') : myr < 0 ? tx`${num(-myr, 0)} milyon yıl önce` : tx`${num(myr, 0)} milyon yıl sonra`;
  }

  setLayer(id: string, on: boolean): void {
    const v = on ? 1 : 0;
    this.view.setLight(id === 'gas' ? { gas: v } : id === 'dark' ? { dark: v } : id === 'lens' ? { lens: v } : { galaxies: v });
  }

  /** The track at the moment on screen (Mpc), and the speed there (km/s). */
  private now() {
    const T = this.data.track;
    const [a, b] = this.span;
    const f = ((this.time - a) / (b - a)) * (T.length - 1);
    const i = Math.min(T.length - 2, Math.floor(f));
    const mix = (q: number) => (T[i][q] as number) * (1 - f + i) + (T[i + 1][q] as number) * (f - i);
    const lo = Math.max(0, i - 2);
    const hi = Math.min(T.length - 1, i + 3);
    const gap = (j: number) => (T[j][2] as number) - (T[j][1] as number);
    return { sub: mix(2), gas: mix(3), gap: Math.abs(mix(2) - mix(1)), speed: (Math.abs(gap(hi) - gap(lo)) / (T[hi][0] - T[lo][0])) * KMS };
  }

  readout(): readonly (readonly [string, string])[] {
    const n = this.now();
    const lag = n.gas - n.sub;
    return [
      [tx('Kümeler arası'), `${num(n.gap, 2)} Mpc`],
      [tx('Birbirine göre hız'), `${num(Math.round(n.speed / 50) * 50, 0)} km/s`],
      [tx('Gaz geride'), lag > 0.02 ? `${num(Math.round(lag * 100) * 10, 0)} kpc` : '–'],
    ];
  }

  tags() {
    const n = this.now();
    const apart = n.gas - n.sub > 0.07;
    // Mirrored, as the shader draws it: the bullet travels to the right.
    return [
      { label: tx('Kütlenin tepesi'), at: apart ? new Vector3(-n.sub, 0, 0) : null },
      { label: tx('Gazın tepesi'), at: apart ? new Vector3(-n.gas, 0, 0) : null, below: true },
    ];
  }

  dispose(): void {
    this.view.dispose();
  }
}

// ---- Lesson ---------------------------------------------------------------------------------------
const T_AHEAD = 7;
const PASS = 3970;
const MACH = 3;

export const BULLET: LessonDef = {
  async build(host) {
    const base = import.meta.env.BASE_URL;
    const data = await loadCollision(`${base}data/universe/bullet.bin.gz`);
    return new BulletScene(new CollisionView(host, data, base), data);
  },
  steps: [
    {
      title: tx('İki küme birbirine düşüyor'),
      text: tx('Soldaki küçük küme 1,5 × 10¹⁴, ortadaki büyük küme 1,5 × 10¹⁵ Güneş kütlesinde. Kütlelerinin çoğu karanlık maddedir (mor); bu hesapta %12’si, aralarını dolduran milyonlarca derecelik gazdır (mavi ve pembe). Onları birbirine çeken yalnızca kütleçekimidir.'),
      play: [-0.3, -0.16],
      law: { title: tx('Düşme hızı'), law: 'v = √(2 G (M₁ + M₂) / d)', worked: `d = ${num(1.15, 2)} Mpc → ${num(fall(1.147), 0)} km/s`, note: tx('Çok uzakta durgunken bırakılmış iki nokta kütle için. Hesaptaki kümeler yayılmış olduğundan biraz daha yavaş: 3.430 km/s.') },
      quiz: { q: tx('Büyük kümenin kütlesi 4 katına çıksaydı düşme hızı yaklaşık kaç katına çıkardı?'), options: ['2', '4', '16'], right: 0, why: tx('Hız kütlenin karekökü ile artar. Küçük kümenin kütlesi toplamda az yer tuttuğu için sonuç 2’ye çok yakındır.') },
    },
    {
      title: tx('Birbirinin içinden geçiş'),
      text: tx('Galaksiler birbirinden çok uzak olduğu için çarpışmadan geçer. Karanlık madde de geçer. Gaz geçemez: parçacıkları elektrik yüklüdür, sürekli birbirine çarpar. Geçiş sesten hızlı olduğu için gaz önünden kaçamaz ve sıkışır.'),
      play: [-0.16, 0.03],
      law: { title: tx('Ses hızı ve Mach sayısı'), law: 'c = √(γ k T / μ mₚ),  M = v / c', worked: `${T_AHEAD} keV → c = ${num(sound(T_AHEAD), 0)} km/s,  M = ${num(PASS, 0)} / ${num(sound(T_AHEAD), 0)} = ${num(PASS / sound(T_AHEAD), 1)}`, note: tx('1 keV yaklaşık 11,6 milyon kelvindir. γ = 5/3, μ = 0,6 (iyonlaşmış hidrojen ve helyum).') },
      quiz: { q: tx('X-ışını parlaklığı yoğunluğun karesiyle artar. Gaz 3 kat sıkışırsa aynı hacim kaç kat parlar?'), options: ['3', '6', '9'], right: 2, why: tx('3² = 9. Bu yüzden teleskopta önce sıkışmış gaz görünür.') },
    },
    {
      title: tx('Şok dalgası'),
      text: tx('Küçük kümenin gazı, büyük kümenin gazını mermi gibi yarar. Önünde yay biçiminde bir şok oluşur: arkasındaki gaz bir anda ısınır (pembe, turuncu). Sahnede şokun önündeki gaz yaklaşık 6 keV, arkasındaki 29 keV. Chandra, şokta yoğunluğun 3,0 kat sıçradığını ölçtü. Mach sayısını değiştirip bu sıçramayı bulun: merminin hızını ölçmüş olursunuz.'),
      play: [0.03, 0.12],
      law: { title: tx('Şokun iki yanı (Rankine–Hugoniot, γ = 5/3)'), law: 'T₂/T₁ = (5M² − 1)(M² + 3) / 16M²', worked: `M = ${MACH} → T₂/T₁ = ${num(jumpT(MACH), 1)},  ρ₂/ρ₁ = 4M² / (M² + 3) = ${num(jumpRho(MACH), 1)}`, note: tx('Chandra’nın ölçtüğü Mach sayısı 3,0 ± 0,4 (Markevitch 2006). Astronomlar da böyle yapar: hızı görmeden, yoğunluk sıçramasından bulur.') },
      dial: { label: tx('Şokun Mach sayısı'), min: 1.1, max: 8, step: 0.05, value: 1.5, read: (M) => tx`M = ${num(M, 2)} → yoğunluk ${num(jumpRho(M), 1)} kat, sıcaklık ${num(jumpT(M), 1)} kat${Math.abs(jumpRho(M) - 3) < 0.05 ? tx(': ölçülen sıçrama. Yayımlanan 3,0 ± 0,4.') : ''}` },
      quiz: { q: tx('Şok çok güçlenirse (M → ∞) yoğunluk en fazla kaç kat artar?'), options: ['4', '10', tx('sınırsız')], right: 0, why: tx('4M² / (M² + 3) büyük M için 4’e yaklaşır. Sıcaklığın ise sınırı yoktur.') },
    },
    {
      title: tx('Bugün gördüğümüz an'),
      text: tx('Geçişten yaklaşık 180 milyon yıl sonra: küçük kümenin gazı geride kaldı, kütlesi galaksilerle birlikte öne geçti. Kütlenin yerini, arkadaki galaksilerin bükülen ışığı gösterir. Clowe ve arkadaşları 2006’da kütlenin merkezi ile normal maddenin merkezini 8σ kesinlikle ayrı buldu.'),
      play: [0.12, TODAY],
      law: { title: tx('Işığın bükülmesi'), law: 'α = 4 G M / (c² b)', worked: `${sci(1.5e14, 2)} M☉, b = 250 kpc → ${num(bend(1.5, 0.25), 0)}″`, note: tx('Nokta kütle için; yayılmış bir küme daha az büker. Sahnede bükülme yaklaşık 60 kat büyütüldü.') },
      quiz: { q: tx('Karanlık madde olmasaydı kütlenin tepesi nerede bulunurdu?'), options: [tx('Galaksilerin yanında'), tx('Gazın yanında'), tx('İkisinin tam ortasında')], right: 1, why: tx('Normal maddenin çoğu yıldızlarda değil gazdadır. Kütle gazın yanında değilse, görünmeyen bir madde vardır.') },
    },
    {
      title: tx('Karanlık madde kendine çarpıyor mu?'),
      text: tx('Küçük kümenin karanlık maddesi büyük kümenin içinden geçti ve dağılmadı. Demek ki parçacıkları birbirine çok seyrek çarpıyor. Ne kadar seyrek olduğu, geçilen yolun kalınlığından bulunur. Aşağıda çarpışma olasılığını değiştirip deneyin.'),
      play: [TODAY, 0.4],
      law: { title: tx('Çarpan parçacıkların payı'), law: 'f = 1 − e^(−Σ σ/m)', worked: `Σ = ${num(SIGMA, 2)} g/cm², σ/m = 1 cm²/g → ${pct(num(100 * hit(1), 0))}`, note: tx('Σ: bu hesaptaki büyük kümenin, merkezine 250 kpc’den yakın geçen bir yoldaki ortalama kalınlığı. Randall ve arkadaşları (2008) σ/m < 1,25 cm²/g buldu; iki kümenin kütle-ışık oranı başta aynıysa < 0,7.') },
      dial: { label: tx('Kesit alanı σ/m'), min: 0.01, max: 100, value: 1, read: (v) => tx`${sig(v, 2)} cm²/g → çarpışan pay ${pct(sig(100 * hit(v), 2))}${v > 1.25 ? tx(' (gözlem dışlıyor)') : ''}` },
      quiz: { q: tx('Kümenin karanlık maddesi gaz gibi davransaydı ne görürdük?'), options: [tx('Kütle gazla birlikte geride kalırdı'), tx('Kütle galaksilerin önüne geçerdi'), tx('Hiçbir fark olmazdı')], right: 0, why: tx('Çarpışan parçacıklar yavaşlar. Kütlenin galaksilerle aynı yerde olması, karanlık maddenin neredeyse çarpışmasız olduğunu gösterir.') },
    },
  ],
  method: tx('Gaz, tam karşıdan bir çarpışma için gaz dinamiği denklemleriyle hesaplandı (kurulum Springel ve Farrar 2007’ye yakın: 1,5 × 10¹⁵ ve 1,5 × 10¹⁴ Güneş kütlesi). Karanlık madde haleleri hesapta biçimini korur. Temsilî olanlar: galaksilerin tek tek yerleri, gazdaki ince pürüzler, renkler ve arka plan (Hubble Ultra Derin Alanı). Gerçek kümeler tam küre, çarpışma da tam karşıdan olmadığı için gerçek görüntü bu kadar bakışımlı değildir.'),
  sources: [
    { label: 'Clowe+ 2006', url: 'https://arxiv.org/abs/astro-ph/0608407' },
    { label: 'Markevitch 2006', url: 'https://arxiv.org/abs/astro-ph/0511345' },
    { label: 'Springel & Farrar 2007', url: 'https://arxiv.org/abs/astro-ph/0703232' },
    { label: 'Randall+ 2008', url: 'https://arxiv.org/abs/0704.0261' },
  ],
};
