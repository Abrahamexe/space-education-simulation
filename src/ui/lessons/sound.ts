import { Vector3 } from 'three';
import { pct, tx } from '../../i18n/core.ts';
import { ShellView } from '../darkmatter/render/ShellView';
import { cosmicAge, fieldsAt, RADII, soundHorizon, soundSpeed, Z_D } from '../lab/scenes/baoModel';
import { sceneDir } from '../../universe/UniverseView';
import { num, sig } from '../format';
import { bars, clip, DIM, dots, FAINT, frame, INK, NOW, path, range, say, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, measured, type Measured, type Part } from './live';
import { bumpRow, C_KMS, fitBump, lumDist } from './physics';

/**
 * The first sound: a wave round one point in the hot young universe, frozen at a known size, found again
 * in how galaxies stand apart (BOSS, Ross et al. 2017) and used as a ruler (Alam et al. 2017).
 */

/** The scale the survey's separations are given in: its fiducial h and sound horizon (Mpc). */
const H = 0.676;
const RD = 147.78;
/** Comoving distance to z = 0.38 over the sound horizon: Alam et al. 2017 (BOSS consensus). */
const RATIO = { z: 0.38, value: 10.27, err: 0.15 };
/** log10(1 + z) the wave runs over: from deep in the plasma to when the light has long left. */
const S: Pair = [5, 2.6];
const S_FREE = Math.log10(1 + Z_D);

let data: Measured | null = null;
const chi = (at: number) => (data ? fitBump(data.bao.near, at).chi2 + fitBump(data.bao.far, at).chi2 : 0);
let low = 104;

const yearsText = (y: number) => (y < 1e6 ? tx`${sig(y / 1e3, 3)} bin yıl` : tx`${sig(y / 1e6, 3)} milyon yıl`);
const zOf = (s: number) => 10 ** s - 1;
/** Angle (degrees) of a length (Mpc, comoving) at a redshift. */
const angle = (mpc: number, z: number, h0: number) => (mpc / ((lumDist(z, 0.31) / (1 + z)) * (C_KMS / h0))) * (180 / Math.PI);

class SoundScene extends LiveScene {
  /** A place among the mapped galaxies of the Sloan survey. */
  private readonly spot = sceneDir(185, 32).multiplyScalar(430);
  private shells: ShellView | null = null;
  private drawn = NaN;

  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
    let best = Infinity;
    for (let s = 95; s <= 115; s += 0.5) if (chi(s) < best) [best, low] = [chi(s), s];
  }

  protected override leave(): void {
    super.leave();
    const u = this.app.universe;
    if (this.kept) [u.galaxies, u.darkMatter, u.flow, u.gas] = this.kept;
    this.kept = null;
    if (this.shells) this.shells.object.visible = false;
  }
  /** The map's layers as the reader had them. */
  private kept: [boolean, boolean, boolean, boolean] | null = null;

  private async toSpot(on: () => boolean, frameMpc: number, galaxies: boolean): Promise<void> {
    const u = this.app.universe;
    if (!this.app.views.inUniverse) await this.toScale(on, 'web');
    if (!on()) return;
    this.kept = [u.galaxies, u.darkMatter, u.flow, u.gas];
    [u.galaxies, u.darkMatter, u.flow, u.gas] = [galaxies, false, false, false];
    if (!this.shells) {
      this.shells = new ShellView(RADII, 1);
      this.shells.setVisible('neutrino', false);
      this.shells.object.position.copy(this.spot);
      u.scene.add(this.shells.object);
    }
    await this.toPoint(on, 'lesson-sound', this.spot, frameMpc);
  }

  /** The wave at log10(1 + z) = s. */
  private wave(s: number, light: number): void {
    const v = this.shells;
    if (!v) return;
    v.object.visible = light > 0;
    const key = s * 1e4 + light;
    if (Math.abs(key - this.drawn) < 4) return;
    this.drawn = key;
    v.set(fieldsAt(zOf(s)), light);
  }

  /** A circle of r Mpc round the spot, as seen now. */
  private ring(c: CanvasRenderingContext2D, w: number, h: number, r: number, color: string, text: string): void {
    const side = new Vector3(1, 0, 0).applyQuaternion(this.stage.camera.quaternion).multiplyScalar(r);
    const [x, y] = this.screen(this.spot, w, h);
    const [ex, ey] = this.screen(this.spot.clone().add(side), w, h);
    const px = Math.hypot(ex - x, ey - y);
    c.strokeStyle = color;
    c.lineWidth = 1;
    c.setLineDash([4, 5]);
    c.beginPath();
    c.arc(x, y, px, 0, 7);
    c.stroke();
    c.setLineDash([]);
    path(c, [[x, y], [x + px, y]], color);
    say(c, [x + px / 2, y - 8], text, color, 'center');
  }

  /** The way the ruler is held: across the picture as it was on arrival. */
  private readonly across = new Vector3(1, 0, 0);
  private readonly up = new Vector3(0, 1, 0);

  /** To scale: we in the middle, two rays as far apart as measured, the ruler where this H₀ puts z = 0.38. */
  private ruler(c: CanvasRenderingContext2D, w: number, h: number, share: number): void {
    const far = (lumDist(RATIO.z, 0.31) / (1 + RATIO.z)) * (C_KMS / this.value);
    const half = 0.5 / RATIO.value;
    const p = (r: number, off: number) => this.screen(this.across.clone().multiplyScalar(r).addScaledVector(this.up, off), w, h);
    c.fillStyle = 'rgba(0,0,0,0.68)';
    c.fillRect(0, 0, w, h);
    const us = p(0, 0);
    for (const s of [-1, 1]) path(c, [us, p(1950 * share, s * 1950 * share * half)], FAINT, 1);
    dots(c, [us], 4, INK);
    say(c, [us[0], us[1] + 20], tx('biz'), INK, 'center');
    if (share < 1) return;
    const [a, b] = [p(far, -RD / 2), p(far, RD / 2)];
    path(c, [a, b], NOW, 2.5);
    dots(c, [a, b], 3, NOW);
    say(c, [b[0], b[1] - 12], tx`halka: ${num(RD, 1)} Mpc`, NOW, 'center');
    say(c, [a[0], a[1] + 20], tx`${num((far * 3.2616) / 1000, 1)} milyar ışık yılı`, INK, 'center');
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toSpot(on, 520, false),
      span: [0, 1],
      marks: [{ at: (S[0] - S_FREE) / (S[0] - S[1]), label: tx('ışık serbest kaldı') }],
      timeText: (t) => yearsText(cosmicAge(zOf(this.s(t)))),
      readout: (t) => {
        const z = zOf(this.s(t));
        return [
          [tx('Evrenin yaşı'), yearsText(cosmicAge(z))],
          [tx('Dalganın yarıçapı'), `${num(soundHorizon(Math.max(z, Z_D)), 0)} Mpc`],
          [tx('Ses hızı'), z > Z_D ? pct(num((soundSpeed(z) / C_KMS) * 100, 0)) + tx(' c') : tx('basınç bitti')],
        ];
      },
      middle: true,
      follow: (t) => this.wave(this.s(t), 1),
      draw: (c, w, h, t) => this.ring(c, w, h, soundHorizon(Math.max(zOf(this.s(t)), Z_D)), 'rgba(255,255,255,0.7)', `${num(soundHorizon(Math.max(zOf(this.s(t)), Z_D)), 0)} Mpc`),
    },
    {
      go: (on) => this.toSpot(on, 620, true),
      span: [30, 153],
      marks: [{ at: 50, label: '50' }, { at: 100, label: '100' }, { at: 150, label: '150' }],
      timeText: (t) => `${num(t, 0)} Mpc/h`,
      readout: () => [
        [tx('Ölçülen galaksi'), tx('1,2 milyon')],
        [tx('Tepenin yeri'), `${num(this.value, 1)} Mpc/h`],
        [tx('Bugünkü boyu'), `${num(this.value / H, 0)} Mpc`],
      ],
      follow: () => this.wave(S[1], 0.45),
      draw: (c, w, h, t) => {
        this.ring(c, w, h, this.value / H, NOW, `${num(this.value / H, 0)} Mpc`);
        const box = { x: [28, 156] as Pair, y: [-6, 82] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Galaksi çiftlerinin fazlalığı (s² ξ)'), xLabel: tx('Aralarındaki uzaklık (Mpc/h)'), xTicks: [40, 60, 80, 100, 120, 140], yTicks: [0, 20, 40, 60, 80], tall: true });
        clip(c, at, box, () => {
          for (const [set, color] of [[this.d.bao.far, '#7db4ff'], [this.d.bao.near, INK]] as const) {
            const { k } = fitBump(set, this.value);
            path(c, range(51, 151, 120).map((s) => at(s, bumpRow(s, this.value).reduce((q, v, i) => q + v * k[i], 0))), color === INK ? NOW : 'rgba(255,210,122,0.5)', 1.5);
            const seen = set.filter(([s]) => s <= t);
            bars(c, at, seen, 'rgba(255,255,255,0.22)');
            dots(c, seen.map(([s, v]) => at(s, v)), 3, color);
          }
          path(c, [at(this.value, -6), at(this.value, 82)], NOW, 1, [4, 4]);
        });
      },
    },
    {
      go: async (on) => {
        await this.toSpot(on, 430, true);
        if (on()) await this.toPoint(on, 'lesson-ruler', new Vector3(), 2700);
        this.across.set(1, 0, 0).applyQuaternion(this.stage.camera.quaternion);
        this.up.set(0, 1, 0).applyQuaternion(this.stage.camera.quaternion);
      },
      span: [0, 1],
      marks: [],
      timeText: () => `z = ${num(RATIO.z, 2)}`,
      readout: () => [
        [tx('Cetvel'), `${num(RD, 1)} Mpc`],
        [tx('Hesaplanan açı'), `${num(angle(RD, RATIO.z, this.value), 2)}°`],
        [tx('Ölçülen açı'), `${num(180 / Math.PI / RATIO.value, 2)}° ± ${num((180 / Math.PI / RATIO.value) * (RATIO.err / RATIO.value), 2)}`],
      ],
      draw: (c, w, h, t) => {
        this.ruler(c, w, h, Math.min(1, t * 1.6));
        const box = { x: [0.05, 1] as Pair, y: [2, 16] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Halkanın gökyüzündeki açısı (derece)'), xLabel: tx('Kırmızıya kayma z'), xTicks: [0.2, 0.4, 0.6, 0.8, 1], yTicks: [4, 8, 12], tall: true });
        clip(c, at, box, () => {
          path(c, range(0.05, 0.05 + 0.95 * Math.min(1, t * 1.3), 90).map((z) => at(z, angle(RD, z, this.value))), NOW, 2);
        });
        const deg = 180 / Math.PI / RATIO.value;
        bars(c, at, [[RATIO.z, deg, deg * (RATIO.err / RATIO.value)]], INK);
        dots(c, [at(RATIO.z, deg)], 4, INK);
        say(c, [at(RATIO.z, deg)[0] + 10, at(RATIO.z, deg)[1] - 8], 'BOSS', FAINT);
        path(c, [at(RATIO.z, 2), at(RATIO.z, deg - 0.6)], DIM, 1, [3, 4]);
      },
    },
  ];

  private s(t: number): number {
    return S[0] + (S[1] - S[0]) * t;
  }

  override dispose(): void {
    super.dispose();
    if (!this.shells) return;
    this.app.universe.scene.remove(this.shells.object);
    this.shells.dispose();
  }
}

export const SOUND: LessonDef = {
  live: true,
  build: async (host) => new SoundScene(host, (data = await measured())),
  steps: [
    {
      title: tx('Evrenin ilk sesi'),
      text: tx('İlk 380 bin yılda evren sıcak bir plazmaydı. Bir yerde biraz fazla madde varsa ışığın basıncı onu dışarı iter: bir ses dalgası küre biçiminde yayılır. Karanlık madde (mor) ortada kalır, gaz (turuncu) ve ışık (mavi) birlikte gider. Atomlar oluşunca ışık kaçar, basınç biter ve dalga olduğu yerde donar.'),
      play: [0, 1],
      seconds: 18,
      law: { title: tx('Sesin aldığı yol'), law: 'r = ∫ cₛ dt / a', worked: tx`${num(soundHorizon(Z_D), 0)} Mpc = ${num((soundHorizon(Z_D) * 3.2616), 0)} milyon ışık yılı`, note: tx('Uzunluklar bugünkü evrenin ölçeğiyle verilir. Plazmada ses ışığın yaklaşık yarısı hızla gider: c / √3 ve altı. Planck’ın ölçümü 147,1 ± 0,3 Mpc.') },
      quiz: { q: tx('Evren daha erken soğusaydı donan halka nasıl olurdu?'), options: [tx('Daha küçük'), tx('Daha büyük'), tx('Aynı')], right: 0, why: tx('Dalganın yol alacak zamanı daha az olurdu.') },
    },
    {
      title: tx('Halkanın izi galaksilerde'),
      text: tx('Donan halkada biraz fazla gaz kaldı ve orada biraz fazla galaksi doğdu. Tek bir halka görülemez; ama milyonlarca galaksi çiftinin arasındaki uzaklıklar sayılınca bir tepe çıkar. Noktalar BOSS taramasının ölçümü: beyaz yakın, mavi uzak galaksiler. Tepeyi oturtup halkanın boyunu bulun.'),
      play: [30, 153],
      seconds: 12,
      law: { title: tx('Çift sayısı'), law: 'ξ(s) = çift / rastgele çift − 1', worked: tx`tepe ${num(low, 0)} Mpc/h → ${num(low / H, 0)} Mpc`, note: tx('Tepenin kendisi ses ufkundan yüzde birkaç uzakta durur; ekip bütün eğriyi kuramla karşılaştırıp yüzde bir kesinlikle ölçtü ve 147,8 Mpc varsayan ölçekle uyumlu buldu. h = 0,676. Sahnedeki halka tek başına görünmez, yalnız boyunu gösterir.') },
      dial: { label: tx('Tepenin yeri (Mpc/h)'), min: 70, max: 140, step: 0.5, value: 80, read: (s) => (data ? tx`${num(s, 1)} Mpc/h = ${num(s / H, 0)} Mpc, uyumsuzluk χ² = ${num(chi(s), 0)}${Math.abs(s - low) <= 1 ? tx(': en küçük değer. Ses ufku 147,8 Mpc.') : ''}` : '') },
      quiz: { q: tx('Bu ölçüm için neden milyonlarca galaksi gerekir?'), options: [tx('Fazlalık çok küçük, binde birkaç'), tx('Galaksiler hızlı hareket eder'), tx('Halkalar çok renklidir')], right: 0, why: tx('Bu uzaklıkta çift sayısı rastgeleden yalnızca binde birkaç fazladır. Çok çift sayılmadan gürültüde kaybolur.') },
    },
    {
      title: tx('Evrenin cetveli'),
      text: tx('Boyu bilinen bir halka cetveldir: ne kadar küçük görünüyorsa o kadar uzaktadır. BOSS, z = 0,38’de halkayı gökyüzünde 5,6 derece ölçtü: yan yana on bir dolunay. H₀’ı değiştirin; hesaplanan açı ölçülene denk geldiğinde evrenin genişleme hızını süpernovasız, Sefesiz bulmuş olursunuz.'),
      play: [0, 1],
      seconds: 8,
      law: { title: tx('Açıdan uzaklık'), law: 'θ = r / D(z),  D ∝ 1 / H₀', worked: `D / r = ${num(RATIO.value, 2)} → ${num(180 / Math.PI / RATIO.value, 2)}°`, note: tx('Ölçülen oran 10,27 ± 0,15 (Alam ve arkadaşları 2017). Ωₘ = 0,31 ve ses ufku 147,8 Mpc alındı. Yayımlanan ortak sonuç H₀ = 67,6 ± 0,5. Uzaklık merdiveni ise 73 der: Hubble gerilimi bu iki yolun arasındaki farktır.') },
      dial: { label: 'H₀ (km/s/Mpc)', min: 50, max: 90, step: 0.5, value: 85, read: (h0) => { const a = angle(RD, RATIO.z, h0); const deg = 180 / Math.PI / RATIO.value; return tx`H₀ = ${num(h0, 1)} → ${num(a, 2)}°${Math.abs(a / deg - 1) < RATIO.err / RATIO.value ? tx(': ölçüm hatası içinde. Yayımlanan 67,6 ± 0,5.') : a > deg ? tx(': ölçülenden büyük, evren fazla küçük') : tx(': ölçülenden küçük, evren fazla büyük')}`; } },
      quiz: { q: tx('Aynı halka ilk ışıkta (z = 1.090) yaklaşık 0,6° görünür. Neden daha küçük?'), options: [tx('Çok daha uzakta'), tx('Halka o zaman daha küçüktü'), tx('Işık büküldüğü için')], right: 0, why: tx('147 / 13.900 Mpc ≈ 0,6°. Planck’ın haritasındaki lekelerin tipik boyu budur.') },
    },
  ],
  method: tx('Birinci adımdaki dalga gerçek denklemlerle hesaplanan kütle profilinin resmidir; bir benzetim değildir, tek bir noktadan başlatıldı. Üçüncü adımda uzunluklar ve açı ölçeklidir, yönü temsilîdir. Gerçekte her noktadan böyle dalgalar çıkar ve üst üste biner. Sahnedeki galaksiler SDSS’in gerçek konumları. Bağıntı noktaları Ross ve arkadaşlarının (2017) şeklinden okundu; komşu noktalar birbirinden bağımsız olmadığı için χ² yalnız karşılaştırma içindir.'),
  sources: [
    { label: 'Eisenstein+ 2005', url: 'https://arxiv.org/abs/astro-ph/0501171' },
    { label: 'Ross+ 2017', url: 'https://arxiv.org/abs/1607.03145' },
    { label: 'Alam+ 2017', url: 'https://arxiv.org/abs/1607.03155' },
    { label: 'Planck 2018', url: 'https://arxiv.org/abs/1807.06209' },
  ],
};
