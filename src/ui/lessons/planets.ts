import { ORBIT } from '../../galaxy/objects/StarSystem';
import type { GalaxyTarget } from '../../galaxy/GalaxyView';
import { AU_PER_PC, SUN_RADIUS_AU } from '../../config/deepsky';
import { tx } from '../../i18n/core.ts';
import { num } from '../format';
import { bars, clip, DIM, dots, FAINT, frame, INK, NOW, path, range, say, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, measured, type Measured, type Part } from './live';
import { density, EARTHS_PER_JUP, fitSine, HD189, hd189, jupiters, planetMass } from './physics';

/**
 * Two ways to find a planet nobody sees: the swing of 51 Pegasi (Lick, Butler et al. 2006) and the dimming
 * of HD 189733 (TESS), and what the two together say about what the planet is made of.
 */

/** Butler et al. 2006. */
const PEG = { days: 4.230_78, K: 55.94, star: 1.09 };
/** The first season: over years a tiny error in the period smears the curve. */
const season = (d: Measured) => d.rv.filter(([t]) => t < 300);
const frac = (v: number) => v - Math.floor(v);
const foundP = (P: number) => Math.abs(P - 4.231) < 0.0016;
const AU_PC = 1 / AU_PER_PC;
/** From here the planet on its orbit is no larger than it would be from the Earth. */
const FAR_AU = 1;

let data: Measured | null = null;
/** Mean miss of the transit against a planet of k star radii, in millionths. */
const missOf = (d: Measured, k: number) => Math.sqrt(d.transit.reduce((s, [h, f]) => s + (f - hd189(k, h)) ** 2, 0) / d.transit.length) * 1e6;

class PlanetsScene extends LiveScene {
  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
  }

  protected override leave(): void {
    super.leave();
    ORBIT.now = null;
  }

  /** A system seen from where we are, its star filling the middle. */
  private fromUs(id: string, frameAu: number): GalaxyTarget {
    const t = this.app.galaxy.targets.find((x) => x.id === id)!;
    return { ...t, id, aim: undefined, position: t.position, viewDir: t.position.clone().negate().normalize(), framePc: frameAu * AU_PC, minPc: frameAu * AU_PC * 0.2 };
  }

  /** The star's line sliding between blue and red, enlarged, in the upper left. */
  private line(c: CanvasRenderingContext2D, w: number, v: number, K: number): void {
    const W = Math.min(300, w - 32);
    const [x, y] = [w < 600 ? 16 : 24, w < 600 ? 16 : 24];
    const g = c.createLinearGradient(x, 0, x + W, 0);
    g.addColorStop(0, '#2b5cff');
    g.addColorStop(0.5, '#d8d8e8');
    g.addColorStop(1, '#ff4326');
    c.fillStyle = g;
    c.globalAlpha = 0.85;
    c.fillRect(x, y, W, 22);
    c.globalAlpha = 1;
    c.fillStyle = '#000';
    c.fillRect(x + W / 2 + (v / K) * W * 0.32 - 3, y, 6, 22);
    path(c, [[x + W / 2, y - 4], [x + W / 2, y + 26]], INK, 1, [2, 3]);
    say(c, [x, y + 40], tx('Yıldızın bir çizgisi, kayması çok büyütülmüş'), DIM);
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toGalaxy(on, '51peg'),
      span: [0, 3 * PEG.days],
      marks: range(0, 3, 3).map((n) => ({ at: n * PEG.days, label: tx`${n}. tur` })),
      timeText: (t) => tx`${num(t, 1)} gün`,
      readout: (t) => [
        [tx('Yıldızın adı'), '51 Pegasi'],
        [tx('Yıldızın hızı'), `${num(this.speed(t), 0)} m/s`],
        [tx('Ölçüm sayısı'), String(season(this.d).length)],
      ],
      follow: (t) => (ORBIT.now = { id: '51peg', turn: t / PEG.days }),
      draw: (c, w, h, t) => {
        this.line(c, w, this.speed(t), PEG.K);
        const P = this.value || 4.1;
        const pts = season(this.d);
        const fit = fitSine(pts, P);
        const at = frame(c, w, h, { x: [0, 2], y: [-95, 95], title: tx('Yıldızın hızı (m/s)'), xLabel: tx`Evre, P = ${num(P, 3)} gün ile katlanmış`, xTicks: [0, 0.5, 1, 1.5, 2], yTicks: [-50, 0, 50] });
        const folded = pts.flatMap(([d, v, e]) => {
          const p = frac((d - fit.t0) / P);
          return [[p, v - fit.mean, e], [p + 1, v - fit.mean, e]] as [number, number, number][];
        });
        bars(c, at, folded, 'rgba(255,255,255,0.18)');
        dots(c, folded.map(([p, v]) => at(p, v)), 2.2, foundP(P) ? INK : FAINT);
        if (!foundP(P)) return;
        path(c, range(0, 2, 120).map((p) => at(p, fit.K * Math.sin(2 * Math.PI * p))), NOW, 2);
      },
    },
    {
      go: (on) => this.toGalaxy(on, '51peg-planet-b (Dimidium)'),
      span: [0, 2 * PEG.days],
      marks: range(0, 2, 2).map((n) => ({ at: n * PEG.days, label: tx`${n}. tur` })),
      timeText: (t) => tx`${num(t, 1)} gün`,
      readout: () => [
        [tx('Dönem'), tx`${num(PEG.days, 3)} gün`],
        [tx('Yıldızın kütlesi'), `${num(PEG.star, 2)} M☉`],
        [tx('Gezegenin kütlesi'), tx`en az ${num(planetMass(this.value, PEG.days, PEG.star), 2)} Jüpiter`],
      ],
      draw: (c, w, h, t) => {
        const pts = season(this.d);
        const fit = fitSine(pts, 4.2312);
        const box = { x: [0, 2] as Pair, y: [-95, 95] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Yıldızın hızı (m/s)'), xLabel: tx('Evre'), xTicks: [0, 0.5, 1, 1.5, 2], yTicks: [-50, 0, 50] });
        dots(c, pts.flatMap(([d, v]) => { const p = frac((d - fit.t0) / 4.2312); return [at(p, v - fit.mean), at(p + 1, v - fit.mean)]; }), 2, FAINT);
        clip(c, at, box, () => {
          path(c, range(0, 2, 120).map((p) => at(p, this.value * Math.sin(2 * Math.PI * p))), NOW, 2);
          dots(c, [at(t / PEG.days, this.value * Math.sin((2 * Math.PI * t) / PEG.days))], 5, NOW);
        });
      },
    },
    {
      go: (on) => this.toGalaxy(on, this.fromUs('hd189733', FAR_AU)),
      span: [-2, 2],
      marks: [{ at: -0.9, label: tx('giriş') }, { at: 0, label: tx('tam önünde') }, { at: 0.9, label: tx('çıkış') }],
      timeText: (t) => tx`${num(t, 1)} saat`,
      readout: (t) => [
        [tx('Yıldızın adı'), 'HD 189733'],
        [tx('Yıldızın ışığı'), `${num(hd189(this.value, t) * 100, 2)} / 100`],
        [tx('Gezegenin yarıçapı'), tx`${num(jupiters(this.value, HD189.star), 2)} Jüpiter`],
      ],
      follow: (t) => {
        ORBIT.now = { id: 'hd189733', turn: t / 24 / HD189.days, real: true };
        // The star's disc fills a little over half the height.
        this.narrow((2 * HD189.star * SUN_RADIUS_AU) / FAR_AU / 0.55);
      },
      draw: (c, w, h, t) => {
        const box = { x: [-2, 2] as Pair, y: [0.966, 1.003] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('TESS’in ölçtüğü ışık'), xLabel: tx('Geçişin ortasından saat'), xTicks: [-2, -1, 0, 1, 2], yTicks: [0.97, 0.98, 0.99, 1], yText: (v) => num(v, 2) });
        clip(c, at, box, () => {
          const pts = this.d.transit.filter(([x]) => Math.abs(x) <= 2);
          dots(c, pts.map((p) => at(...p)), 2, 'rgba(255,255,255,0.35)');
          dots(c, pts.filter(([x]) => x <= t).map((p) => at(...p)), 2.2, INK);
          path(c, range(-2, 2, 160).map((x) => at(x, hd189(this.value, x))), NOW, 2);
          dots(c, [at(t, hd189(this.value, t))], 5, NOW);
        });
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'hd189733-planet-b'),
      span: [0, 1],
      marks: [],
      timeText: () => 'HD 189733 b',
      readout: () => {
        const m = planetMass(this.value, HD189.days, HD189.mass);
        return [
          [tx('Kütle'), tx`${num(m, 2)} Jüpiter = ${num(Math.round(m * EARTHS_PER_JUP), 0)} Dünya`],
          [tx('Yarıçap'), tx`${num(jupiters(HD189.ratio, HD189.star), 2)} Jüpiter`],
          [tx('Yoğunluk'), `${num(density(m, jupiters(HD189.ratio, HD189.star)), 2)} g/cm³`],
        ];
      },
      draw: (c, w, h, t) => {
        const box = { x: [-0.7, 1] as Pair, y: [0, 1] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Yoğunluk (g/cm³)'), xLabel: '', xTicks: [-0.301, 0, 0.301, 0.699, 1], yTicks: [], xText: (v) => num(10 ** v, 1) });
        const known: [string, number, number][] = [[tx('Satürn'), 0.69, 0.2], [tx('su'), 1, 0.62], [tx('Jüpiter'), 1.33, 0.2], [tx('Neptün'), 1.64, 0.62], [tx('Mars'), 3.93, 0.2], [tx('Dünya'), 5.51, 0.62]];
        for (const [name, rho, y] of known) {
          const p = at(Math.log10(rho), y);
          dots(c, [p], 4, FAINT);
          say(c, [p[0], p[1] - 9], name, FAINT, 'center');
        }
        const rho = density(planetMass(this.value, HD189.days, HD189.mass), jupiters(HD189.ratio, HD189.star));
        const x = Math.max(-0.7, Math.min(1, Math.log10(rho)));
        path(c, [at(x, 0), at(x, Math.min(1, t * 1.6))], NOW, 2);
      },
    },
  ];

  /** 51 Pegasi's speed along our line of sight (m/s): away from us while its planet comes towards us. */
  private speed(t: number): number {
    return PEG.K * Math.sin((2 * Math.PI * t) / PEG.days) * -1;
  }
}

export const PLANETS: LessonDef = {
  live: true,
  build: async (host) => new PlanetsScene(host, (data = await measured())),
  steps: [
    {
      title: tx('Sallanan yıldız'),
      text: tx('Gezegen yıldızı çeker; yıldız da küçük bir daire çizer. Bize yaklaşırken çizgileri maviye, uzaklaşırken kırmızıya kayar. 1995’te Michel Mayor ve Didier Queloz 51 Pegasi’nin saniyede yaklaşık 56 metre sallandığını buldu: bir yarış otomobilinin hızı. Noktalar tek bir dalgaya oturana kadar dönemi değiştirin.'),
      play: [0, 3 * PEG.days],
      seconds: 14,
      law: { title: tx('Doppler kayması'), law: 'Δλ / λ = v / c', worked: `56 m/s → ${num(56 / 299.792, 2)} × 10⁻⁶`, note: tx('Bir çizgi beş milyonda bir oynar. Noktalar Lick Gözlemevi’nin ilk mevsim ölçümleri (Butler ve arkadaşları 2006). Bütün yıllar birlikte 4,23078 gün verir.') },
      dial: { label: tx('Denenen dönem (gün)'), min: 4, max: 4.5, step: 0.001, value: 4.1, read: (P) => (data ? tx`${num(P, 3)} gün: dalgadan ortalama sapma ${num(fitSine(season(data), P).rms, 0)} m/s${foundP(P) ? tx('. Oturdu; yayımlanan 4,231 gün.') : ''}` : num(P, 3)) },
      quiz: { q: tx('Bir gezegen yıldızından ne zaman en çok sallanma yaratır?'), options: [tx('Ağır ve yakınken'), tx('Hafif ve uzakken'), tx('Yalnızca parlakken')], right: 0, why: tx('Ağır gezegen çok çeker, yakın gezegen hızlı döner. Bu yüzden ilk bulunanlar “sıcak Jüpiterler” oldu.') },
    },
    {
      title: tx('Sallanmadan kütle'),
      text: tx('Dalganın yüksekliği gezegenin ne kadar güçlü çektiğini söyler. Sarı dalgayı noktaların tepelerine oturtun: gezegenin kütlesi çıkar. Yörüngeyi ne kadar eğik gördüğümüzü bilmediğimiz için bu en küçük değerdir. Karşınızdaki dünya yıldızına Merkür’den yedi kat yakın.'),
      play: [0, 2 * PEG.days],
      seconds: 12,
      law: { title: tx('Sallanma hızı'), law: '(m sin i)³ = K³ M² P / 2πG', worked: tx`K = ${num(PEG.K, 1)} m/s → ${num(planetMass(PEG.K, PEG.days, PEG.star), 2)} Jüpiter`, note: tx('Yayımlanan: K = 55,9 ± 0,7 m/s ve en az 0,47 Jüpiter kütlesi (Butler ve arkadaşları 2006). Aynı hesap Güneş–Jüpiter için 12,5 m/s, Güneş–Dünya için yalnızca 9 cm/s verir.') },
      dial: { label: tx('Dalganın yüksekliği K (m/s)'), min: 5, max: 90, step: 0.5, value: 20, read: (K) => tx`K = ${num(K, 1)} m/s → en az ${num(planetMass(K, PEG.days, PEG.star), 2)} Jüpiter${Math.abs(K - 56) <= 1.5 ? tx('. Dalga noktalara oturdu; yayımlanan 0,47.') : ''}` },
      quiz: { q: tx('Yörüngeye tam yandan değil 30° ile bakıyorsak gerçek kütle ne olur?'), options: [tx('Yarısı'), tx('Aynı'), tx('İki katı')], right: 2, why: tx('sin 30° = 0,5. Ölçülen m sin i, gerçek kütlenin yarısıdır.') },
    },
    {
      title: tx('Kararan yıldız'),
      text: tx('Yörünge tam bizim bakış doğrultumuzdaysa gezegen her turda yıldızın önünden geçer ve ışığının bir kısmını keser. TESS uydusu HD 189733’ü iki dakikada bir ölçtü; noktalar birkaç geçişin ortalaması. Gezegenin boyunu değiştirip eğriyi noktalara oturtun.'),
      play: [-2, 2],
      seconds: 12,
      law: { title: tx('Geçişin derinliği'), law: tx('karartma ≈ (gezegenin yarıçapı / yıldızınki)²'), worked: `${num(HD189.ratio, 3)}² = ${num(HD189.ratio ** 2, 4)}`, note: tx('Yıldızın ortası kenarından parlak olduğu için geçiş ortada biraz derinleşir; eğri bunu hesaba katar. Yayımlanan oran 0,155 (Agol ve arkadaşları 2010, kızılötesinde). Yıldızdaki lekeler TESS’in ışığında sonucu yüzde bir kadar oynatır.') },
      dial: { label: tx('Yarıçapların oranı'), min: 0.05, max: 0.25, step: 0.001, value: 0.09, read: (k) => tx`${num(k, 3)} → ${num(jupiters(k, HD189.star), 2)} Jüpiter yarıçapı${data ? tx`. Sapma milyonda ${num(missOf(data, k), 0)}` : ''}${Math.abs(k - 0.156) <= 0.0015 ? tx(': en iyi uyum. Yayımlanan 0,155.') : ''}` },
      quiz: { q: tx('Dünya Güneş’in önünden geçse Güneş ne kadar kararır? (Yarıçapı 1/109)'), options: [tx('Yüzde bir'), tx('On binde bir'), tx('Yarısı')], right: 1, why: tx('(1/109)² ≈ 0,00008. Yeri bulmak zor değil, bu kadar küçük bir kararmayı ölçmek zor: Kepler bunun için uzaya gitti.') },
    },
    {
      title: tx('İkisi birlikte: neden yapılmış?'),
      text: tx('Geçiş boyu, sallanma kütleyi verir. İkisi bir aradaysa yoğunluk çıkar ve dünyanın neden yapıldığı anlaşılır. HD 189733 b’nin boyu 1,13 Jüpiter. Yıldızının sallanması 205 m/s ölçüldü. Sallanmayı ayarlayıp gezegenin hangi dünyalara benzediğine bakın.'),
      play: [0, 1],
      seconds: 5,
      law: { title: tx('Yoğunluk'), law: 'ρ = 3m / 4πR³', worked: tx`${num(planetMass(HD189.K, HD189.days, HD189.mass), 2)} Jüpiter, ${num(jupiters(HD189.ratio, HD189.star), 2)} Jüpiter yarıçapı → ${num(density(planetMass(HD189.K, HD189.days, HD189.mass), jupiters(HD189.ratio, HD189.star)), 2)} g/cm³`, note: tx('Yayımlanan kütle 1,14 Jüpiter (Torres ve arkadaşları 2008). Yoğunluğu su kadar: gaz devi. Mavi rengini Hubble ölçtü; buradaki bulut desenleri temsilîdir.') },
      dial: { label: tx('Yıldızın sallanması K (m/s)'), min: 1, max: 1500, value: 20, read: (K) => { const m = planetMass(K, HD189.days, HD189.mass); const rho = density(m, jupiters(HD189.ratio, HD189.star)); return tx`${num(K, 0)} m/s → ${num(m, 2)} Jüpiter, ${num(rho, 2)} g/cm³${Math.abs(K - HD189.K) < 8 ? tx(': ölçülen değer. Bir gaz devi.') : rho > 3 ? tx(': kaya kadar yoğun') : ''}`; } },
      quiz: { q: tx('Bir gezegen Dünya’nın 2 katı yarıçapta ve 8 katı kütlede. Yoğunluğu Dünya’nınkine göre?'), options: [tx('Aynı'), tx('4 katı'), tx('Dörtte biri')], right: 0, why: tx('8 / 2³ = 1. Böyle bir dünya büyük olasılıkla kayadır.') },
    },
  ],
  method: tx('Hızlar Lick Gözlemevi’nin (Butler ve arkadaşları 2006, NASA Ötegezegen Arşivi), ışık TESS’in yayımlanmış ölçümü (41. bölge). Geçişte gezegen gerçek boyunda ve gerçek yolunda çizildi. Temsilî olanlar: gezegenlerin görünüşü, 51 Pegasi b’nin yarıçapı, yıldız çizgisinin büyütülmüş kayması; öteki sahnelerde gezegenler görünsün diye büyütülmüştür.'),
  sources: [
    { label: 'Butler+ 2006', url: 'https://arxiv.org/abs/astro-ph/0607493' },
    { label: 'NASA Exoplanet Archive', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
    { label: 'TESS, MAST', url: 'https://archive.stsci.edu/missions-and-data/tess' },
    { label: 'Agol+ 2010', url: 'https://arxiv.org/abs/1007.4378' },
    { label: 'Torres+ 2008', url: 'https://arxiv.org/abs/0801.1841' },
  ],
};
