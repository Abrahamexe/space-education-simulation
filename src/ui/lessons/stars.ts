import { tx } from '../../i18n/core.ts';
import { num, sig } from '../format';
import { clip, DIM, dots, FAINT, frame, INK, LINE, NOW, path, range, say, type At, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { between, LiveScene, measured, type Measured, type Part } from './live';
import { coverSpeed, lightOf, redshiftOf, starDensity, swing } from './physics';

/**
 * A star's life by its mass, from a cloud to what is left: the app's own nebulae and stars, with the
 * PARSEC tracks moving through the Hertzsprung–Russell diagram.
 */

const MASSES = [1, 2, 5, 9, 20, 40];
/** Joyce et al. 2018; Bond et al. 2017. */
const SIRIUS_B = { M: 1.018, R: 0.008098, v: 80.65 };
/** Crab: mean radius (pc) and the year of the supernova. */
const CRAB = { pc: 1.7, year: 1054 };
/** Cygnus X-1: Miller-Jones et al. 2021. */
const CYG = { star: 40.6, hole: 21.2, days: 5.599_83, incl: 27.51, K: 75.2 };
const ALDEBARAN = { L: 440, T: 3900 };

const lifetime = (d: Measured, m: number) => d.tracks[m][d.tracks[m].length - 1][0];
/** Life (Myr) of a star of any mass between those calculated: straight between them in the logarithms. */
const life = (d: Measured, m: number) => 10 ** between(MASSES.map((x) => [Math.log10(x), Math.log10(lifetime(d, x))]), Math.log10(m));
const years = (myr: number) => (myr >= 1000 ? tx`${sig(myr / 1000, 3)} milyar yıl` : tx`${sig(myr, 3)} milyon yıl`);
/** What a black body of T looks like, for the points of the diagram. */
const tint = (logT: number) => (logT > 4.1 ? '#9fc0ff' : logT > 3.85 ? '#dfe8ff' : logT > 3.72 ? '#ffe9b8' : logT > 3.62 ? '#ffc07a' : '#ff8d5c');

const HR = { x: [4.75, 3.42] as Pair, y: [-1, 6.4] as Pair, xTicks: [4.6, 4.3, 4, 3.7, 3.5], yTicks: [0, 2, 4, 6], tall: true };

let data: Measured | null = null;

class StarsScene extends LiveScene {
  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
  }

  private diagram(c: CanvasRenderingContext2D, w: number, h: number): At {
    return frame(c, w, h, {
      ...HR,
      title: tx('Parlaklık (Güneş = 1)'),
      xLabel: tx('Yüzey sıcaklığı (K)'),
      xText: (v) => num(Math.round(10 ** v / 100) * 100, 0),
      yText: (v) => (v ? `10${['', '', '²', '', '⁴', '', '⁶'][v]}` : '1'),
    });
  }

  /** Where a star of this track stands at an age, or null once it is gone. */
  private at(m: number, myr: number): { L: number; T: number; R: number } | null {
    const t = this.d.tracks[m];
    if (myr > t[t.length - 1][0]) return null;
    return { L: between(t, myr, 1), T: between(t, myr, 2), R: between(t, myr, 3) };
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toGalaxy(on, 'orion'),
      span: [0, 4.05],
      marks: [{ at: 0, label: tx('1 milyon yıl') }, { at: 1, label: tx('10 milyon') }, { at: 2, label: tx('100 milyon') }, { at: 3, label: tx('1 milyar') }, { at: 4, label: tx('10 milyar') }],
      timeText: (t) => years(10 ** t),
      readout: (t) => [
        [tx('Kümenin yaşı'), years(10 ** t)],
        [tx('Yaşayan yıldız'), `${MASSES.filter((m) => this.at(m, 10 ** t)).length} / ${MASSES.length}`],
        [tx('Seçtiğiniz kütle'), `${num(this.value, 1)} M☉`],
      ],
      draw: (c, w, h, t) => {
        const at = this.diagram(c, w, h);
        clip(c, at, HR, () => {
          for (const m of MASSES) {
            const track = this.d.tracks[m];
            path(c, track.map((q) => at(q[2], q[1])), LINE);
            const s = this.at(m, 10 ** t);
            path(c, track.filter((q) => q[0] <= 10 ** t).map((q) => at(q[2], q[1])), 'rgba(255,255,255,0.4)');
            if (s) {
              const p = at(s.T, s.L);
              dots(c, [p], 3 + 1.6 * Math.max(0, s.R), tint(s.T));
            }
            const [x, y] = at(track[0][2], track[0][1]);
            say(c, [x - 8, y + 4], `${m} M☉`, s ? DIM : 'rgba(255,255,255,0.2)', 'right');
          }
        });
      },
    },
    {
      go: (on) => this.toSolar(on, 'sun'),
      span: [90, 11_000],
      marks: [{ at: 4567, label: tx('bugün') }, { at: 10_000, label: tx('10 milyar yıl') }],
      timeText: (t) => years(t),
      readout: (t) => {
        const s = this.at(1, t)!;
        return [
          [tx('Güneş’in yaşı'), years(t)],
          [tx('Parlaklık'), `${num(10 ** s.L, 2)} L☉`],
          [tx('Yarıçap'), `${num(10 ** s.R, 2)} R☉`],
        ];
      },
      draw: (c, w, h, t) => {
        const box = { x: [0, 11_000] as Pair, y: [0.5, 2.6] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Hesaplanan parlaklık (bugünkü = 1)'), xLabel: tx('Yaş (milyar yıl)'), xTicks: [2000, 4000, 6000, 8000, 10_000], yTicks: [1, 1.5, 2, 2.5], xText: (v) => num(v / 1000, 0) });
        const L = (x: number) => 10 ** between(this.d.tracks[1], x, 1);
        clip(c, at, box, () => {
          path(c, range(90, 11_000, 200).map((x) => at(x, L(x))), DIM);
          path(c, range(90, Math.max(100, t), 160).map((x) => at(x, L(x))), INK, 1.5);
          path(c, [at(this.value, 0.5), at(this.value, L(this.value)), at(0, L(this.value))], NOW, 1, [4, 4]);
          dots(c, [at(this.value, L(this.value))], 5, NOW);
        });
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'aldebaran'),
      span: [11_000, lifetime(data!, 1)],
      marks: [{ at: 11_300, label: tx('şişme başlıyor') }, { at: 11_700, label: tx('kırmızı dev') }],
      timeText: (t) => years(t),
      readout: () => [
        [tx('Yıldızın adı'), 'Aldebaran'],
        [tx('Sıcaklık'), `${num(ALDEBARAN.T, 0)} K`],
        [tx('Hesaplanan parlaklık'), `${num(lightOf(this.value, ALDEBARAN.T), 0)} L☉`],
      ],
      draw: (c, w, h, t) => {
        const at = this.diagram(c, w, h);
        clip(c, at, HR, () => {
          const track = this.d.tracks[1];
          path(c, track.map((q) => at(q[2], q[1])), 'rgba(255,255,255,0.3)');
          path(c, track.filter((q) => q[0] <= t).map((q) => at(q[2], q[1])), INK, 1.5);
          const s = this.at(1, t)!;
          dots(c, [at(s.T, s.L)], 3 + 3 * Math.max(0, s.R), tint(s.T));
          say(c, at(3.755, -0.62), tx('Güneş’in yolu'), DIM, 'center');
          // Every star of this radius lies on one slanted line.
          path(c, [3.42, 4.75].map((x) => at(x, Math.log10(lightOf(this.value, 10 ** x)))), NOW, 1, [4, 4]);
          const p = at(Math.log10(ALDEBARAN.T), Math.log10(ALDEBARAN.L));
          c.strokeStyle = NOW;
          c.strokeRect(p[0] - 6, p[1] - 6, 12, 12);
          say(c, [p[0] - 12, p[1] - 8], 'Aldebaran', NOW, 'right');
        });
      },
    },
    {
      go: async (on) => {
        await this.toGalaxy(on, 'helix');
        await this.until(((t0) => () => !on() || performance.now() - t0 > 3500)(performance.now()));
        const b = this.app.galaxy.targets.find((t) => t.id === 'sirius-star-1');
        if (on()) await this.toGalaxy(on, b ?? 'sirius');
      },
      span: [0, 1],
      marks: [],
      timeText: () => 'Sirius B',
      readout: () => [
        [tx('Kütle'), `${num(SIRIUS_B.M, 3)} M☉`],
        [tx('Yoğunluk'), tx`${num(starDensity(SIRIUS_B.M, this.value) / 1000, 1)} ton/cm³`],
        [tx('Ölçülen kayma'), `${num(SIRIUS_B.v, 1)} km/s`],
      ],
      draw: (c, w, h, t) => {
        const box = { x: [-10, 170] as Pair, y: [0, 1.15] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Sirius B’nin hidrojen çizgisi (şema)'), xLabel: tx('Kayma (km/s)'), xTicks: [0, 40, 80, 120, 160], yTicks: [] });
        const line = (v0: number, x: number) => 1 - 0.75 * Math.exp(-(((x - v0) / 9) ** 2));
        const v = redshiftOf(SIRIUS_B.M, this.value) * Math.min(1, t * 1.5);
        clip(c, at, box, () => {
          path(c, [at(SIRIUS_B.v, 0), at(SIRIUS_B.v, 1.15)], FAINT, 1, [3, 4]);
          path(c, range(-10, 170, 240).map((x) => at(x, line(0, x))), DIM);
          path(c, range(-10, 170, 240).map((x) => at(x, line(v, x))), NOW, 2);
        });
        say(c, [at(SIRIUS_B.v, 0)[0] + 6, at(0, 0.08)[1]], tx('Hubble’ın ölçtüğü'), FAINT);
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'crab'),
      span: [CRAB.year, 2026],
      marks: [{ at: CRAB.year, label: tx('1054: süpernova') }, { at: 2000, label: '2000' }],
      timeText: (t) => String(Math.round(t)),
      readout: (t) => [
        [tx('Yıl'), String(Math.round(t))],
        [tx('Yarıçap'), `${num((CRAB.pc * (t - CRAB.year)) / (2026 - CRAB.year), 2)} pc`],
        [tx('Kalan yıldız'), tx('saniyede 30 tur')],
      ],
      draw: (c, w, h, t) => {
        const box = { x: [400, 2060] as Pair, y: [0, 2] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Bulutun yarıçapı (parsek)'), xLabel: tx('Yıl'), xTicks: [600, 1054, 1500, 2000], yTicks: [0, 1, 2], xText: (v) => String(v) });
        const start = crabYear(this.value);
        clip(c, at, box, () => {
          path(c, [at(CRAB.year, 0), at(CRAB.year, 2)], FAINT, 1, [3, 4]);
          path(c, [at(start, 0), at(2026, CRAB.pc)], NOW, 1.5);
          dots(c, [at(t, Math.max(0, (CRAB.pc * (t - start)) / (2026 - start)))], 5, NOW);
          dots(c, [at(2026, CRAB.pc)], 4, INK);
        });
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'cygx1'),
      span: [0, 2 * CYG.days],
      marks: range(0, 2, 2).map((n) => ({ at: n * CYG.days, label: tx`${n}. tur` })),
      timeText: (t) => tx`${num(t, 1)} gün`,
      readout: () => [
        [tx('Yıldızın kütlesi'), `${num(CYG.star, 1)} M☉`],
        [tx('Yörünge süresi'), tx`${num(CYG.days, 2)} gün`],
        [tx('Hesaplanan sallanma'), `${num(this.sway, 0)} km/s`],
      ],
      draw: (c, w, h, t) => {
        const box = { x: [0, 2 * CYG.days] as Pair, y: [-140, 140] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Yıldızın hızı (km/s)'), xLabel: tx('Gün'), xTicks: [0, 2, 4, 6, 8, 10], yTicks: [-100, 0, 100] });
        const v = (K: number, x: number) => K * Math.sin((2 * Math.PI * x) / CYG.days);
        const xs = range(0, 2 * CYG.days, 160);
        path(c, xs.map((x) => at(x, v(CYG.K, x))), FAINT, 1, [4, 4]);
        path(c, xs.filter((x) => x <= t).map((x) => at(x, v(this.sway, x))), NOW, 2);
        dots(c, [at(t, v(this.sway, t))], 5, NOW);
      },
    },
  ];

  private get sway(): number {
    return swing(CYG.star, this.value, CYG.days, CYG.incl);
  }
}

const crabYear = (kms: number) => 2026 - coverSpeed(CRAB.pc, 1) / kms;

export const STARS: LessonDef = {
  live: true,
  build: async (host) => new StarsScene(host, (data = await measured())),
  steps: [
    {
      title: tx('Aynı bulutta doğan yıldızlar'),
      text: tx('Orion Bulutsusu’nda yıldızlar bugün doğuyor. Aynı buluttan çıkanlar yaşıttır ama kütleleri farklıdır. Grafikte altı yıldızın yolu birlikte işliyor: ağır olanlar sol üstte, parlak ve mavi. Yakıtlarını savurganca harcarlar ve birer birer sönerler.'),
      play: [0, 4.05],
      seconds: 22,
      law: { title: tx('Ömür'), law: tx('ömür ∝ kütle / parlaklık'), worked: tx('20 M☉: 9,5 milyon yıl. 1 M☉: 11,7 milyar yıl'), note: tx('Grafik Hertzsprung–Russell diyagramıdır; sıcaklık sola doğru artar. Yollar PARSEC yıldız modelleridir (Bressan ve arkadaşları 2012). Bir kümede henüz sönmemiş en ağır yıldız kümenin yaşını verir.') },
      dial: { label: tx('Yıldızın kütlesi (M☉)'), min: 1, max: 40, value: 9, read: (m) => (data ? tx`${num(m, 1)} M☉ → yaklaşık ${years(life(data, m))} yaşar` : `${num(m, 1)} M☉`) },
      quiz: { q: tx('Bir kümede 5 Güneş kütlesinden ağır yıldız kalmamış. Küme yaklaşık kaç yaşında?'), options: [tx('5 milyon yıl'), tx('100 milyon yıl'), tx('10 milyar yıl')], right: 1, why: tx('5 M☉ yıldız yaklaşık 117 milyon yıl yaşar. Daha ağırlar sönmüş, daha hafifler hâlâ parlıyor.') },
    },
    {
      title: tx('Güneş’in uzun öğle vakti'),
      text: tx('Güneş çekirdeğinde hidrojeni helyuma çevirir. Çekirdek zamanla sıkışır, bu yüzden yıldız yavaşça parlaklaşır. Modeldeki yıldızın parlaklığı tam bugünkü Güneş kadar olduğunda yaşı kaç? Sarı noktayı 1’e getirip Güneş’in yaşını bulun.'),
      play: [90, 11_000],
      seconds: 16,
      law: { title: tx('Kütleden enerji'), law: 'E = m c²', worked: tx('4 hidrojen → 1 helyum: kütlenin %0,7’si ışık olur'), note: tx('Göktaşlarındaki radyoaktif atomlar Güneş Sistemi’nin yaşını 4,57 milyar yıl verir. Buradaki model Güneş’in bileşimine tam ayarlı olmadığı için yaklaşık 4,3 bulursunuz: %6 fark.') },
      dial: { label: tx('Modeldeki yaş (milyar yıl)'), min: 100, max: 10_500, step: 20, value: 1000, read: (t) => { if (!data) return ''; const L = 10 ** between(data.tracks[1], t, 1); return tx`${num(t / 1000, 2)} milyar yıl → ${num(L, 3)} L☉${Math.abs(L - 1) < 0.004 ? tx(': bugünkü Güneş. Göktaşları 4,57 der.') : ''}`; } },
      quiz: { q: tx('Güneş 3,5 milyar yıl önce bugünden nasıldı?'), options: [tx('Daha sönük'), tx('Daha parlak'), tx('Aynı')], right: 0, why: tx('Yaklaşık dörtte bir daha sönüktü. Oysa Dünya’da sıvı su vardı; bunu herhâlde daha kalın bir sera örtüsü sağladı.') },
    },
    {
      title: tx('Çekirdek boşalınca: dev'),
      text: tx('Hidrojen çekirdekte bitince yanma çevredeki kabuğa geçer ve dış katmanlar şişer. Aldebaran bunu şimdi yaşıyor; Güneş yaklaşık 7 milyar yıl sonra yaşayacak. Aldebaran’ın parlaklığı 440 Güneş, sıcaklığı 3.900 kelvin ölçüldü. Sarı çizgi kutudan geçene kadar yarıçapı değiştirin.'),
      play: [11_000, 11_732],
      seconds: 16,
      law: { title: tx('Stefan–Boltzmann yasası'), law: 'L = R² (T / T☉)⁴', worked: `45² × (${num(ALDEBARAN.T, 0)} / ${num(5772, 0)})⁴ = ${num(lightOf(45, ALDEBARAN.T), 0)}`, note: tx('Teleskoplar Aldebaran’ın açısal çapını doğrudan ölçer: 20–21 milisaniye. 20,4 parsek uzaklıkta 44–46 Güneş yarıçapı eder (Heiter ve arkadaşları 2015).') },
      dial: { label: tx('Yarıçap (Güneş = 1)'), min: 1, max: 300, value: 6, read: (R) => { const L = lightOf(R, ALDEBARAN.T); return tx`${sig(R, 3)} R☉ → ${sig(L, 3)} L☉${Math.abs(L / ALDEBARAN.L - 1) < 0.05 ? tx(': ölçülen parlaklık. Doğrudan ölçülen yarıçap 44–46.') : ''}`; } },
      quiz: { q: tx('Bir yıldız Güneş’ten soğuk ama 1.000 kat parlak. Ne olmalı?'), options: [tx('Çok küçük'), tx('Çok büyük'), tx('Çok yakın')], right: 1, why: tx('Soğuk yüzeyin her metrekaresi az ışık verir. Çok ışık için çok yüzey gerekir.') },
    },
    {
      title: tx('Güneş gibilerin sonu: beyaz cüce'),
      text: tx('Dev, dış katmanlarını uzaya bırakır; Sarmal Bulutsu böyle bir kabuktur. Ortada Dünya büyüklüğünde, bir Güneş ağırlığında çekirdek kalır: beyaz cüce. Karşınızda en yakını, Sirius B. Çekimi o kadar güçlü ki ışığı çıkarken enerji yitirir ve kırmızıya kayar. Kaymadan yarıçapı bulun.'),
      play: [0, 1],
      seconds: 5,
      law: { title: tx('Çekimin yaptığı kayma'), law: 'v = G M / (R c)', worked: `M = ${num(SIRIUS_B.M, 3)} M☉, R = ${num(0.0081, 4)} R☉ → ${num(redshiftOf(SIRIUS_B.M, 0.0081), 1)} km/s`, note: tx('Hubble 80,65 ± 0,77 km/s ölçtü (Joyce ve arkadaşları 2018). Yıldızın ışığından bağımsız bulunan yarıçap 0,00810 Güneş, yani 5.630 km (Bond ve arkadaşları 2017). Einstein’ın öngörüsü tutuyor.') },
      dial: { label: tx('Yarıçap (Güneş = 1)'), min: 0.004, max: 0.02, step: 0.00005, value: 0.0125, read: (R) => { const v = redshiftOf(SIRIUS_B.M, R); return tx`${num(R, 5)} R☉ = ${num(Math.round((R * 695_700) / 10) * 10, 0)} km → ${num(v, 1)} km/s${Math.abs(v - SIRIUS_B.v) < 0.8 ? tx(': ölçülen kayma. Yayımlanan yarıçap 0,00810.') : ''}`; } },
      quiz: { q: tx('Beyaz cüce neden daha fazla çökmez?'), options: [tx('Hâlâ hidrojen yakıyor'), tx('Elektronlar birbirine daha fazla yaklaşamaz'), tx('Hızla döndüğü için')], right: 1, why: tx('Kuantum kuralı: iki elektron aynı durumda bulunamaz. Bu basınç 1,4 Güneş kütlesine kadar dayanır (Chandrasekhar sınırı).') },
    },
    {
      title: tx('Ağır yıldızların sonu: süpernova'),
      text: tx('Yaklaşık sekiz Güneş’ten ağır yıldızların çekirdeği demire kadar yanar, sonra bir saniyeden kısa sürede çöker ve yıldız patlar. Yengeç Bulutsusu böyle doğdu. Bulut hâlâ genişliyor. Genişleme hızını değiştirin: hangi hızda başlangıç, Çinli gökbilimcilerin “konuk yıldız” gördüğü 1054’e denk gelir?'),
      play: [CRAB.year, 2026],
      seconds: 12,
      law: { title: tx('Genişlemeden yaş'), law: tx('yaş = yarıçap / hız'), worked: tx`${num(CRAB.pc, 1)} pc / ${num(coverSpeed(CRAB.pc, 2026 - CRAB.year), 0)} km/s = ${2026 - CRAB.year} yıl`, note: tx('Tayfta ölçülen genişleme yaklaşık 1.500 km/s; bulut küre değil, uzun yanı 2 parseği geçer. Yıllar içindeki fotoğraflar geriye sarılınca 1091 ± 34 çıkar (Bietenholz ve Nugent 2015): merkezdeki pulsar bulutu ittiği için bugünkü hız ilk hızdan biraz fazladır.') },
      dial: { label: tx('Ortalama genişleme hızı (km/s)'), min: 1000, max: 3000, step: 10, value: 1200, read: (v) => tx`${num(v, 0)} km/s → başlangıç ${String(Math.round(crabYear(v)))}${Math.abs(crabYear(v) - CRAB.year) < 8 ? tx(': gökyüzünde görüldüğü yıl') : ''}` },
      quiz: { q: tx('Patlamadan geriye ne kaldı?'), options: [tx('Hiçbir şey'), tx('Beyaz cüce'), tx('Hızla dönen bir nötron yıldızı')], right: 2, why: tx('Bulutun ortasındaki pulsar saniyede 30 kez döner. 20 kilometre çapında, Güneş’ten ağırdır.') },
    },
    {
      title: tx('En ağırlar: kara delik'),
      text: tx('Çöken çekirdek yaklaşık iki üç Güneş’ten ağırsa hiçbir basınç onu tutamaz. Cygnus X-1’de mavi dev görünmeyen bir eşin çevresinde 5,6 günde dolanıyor ve bu yüzden bize doğru, bizden öte sallanıyor. Eşin kütlesini değiştirip sarı eğriyi ölçülen kesikli eğriye oturtun.'),
      play: [0, 2 * CYG.days],
      seconds: 12,
      law: { title: tx('Sallanma hızı'), law: 'K³ = (2πG / P) · (m₂ sin i)³ / (m₁ + m₂)²', worked: `m₂ = ${num(CYG.hole, 1)} M☉ → ${num(swing(CYG.star, CYG.hole, CYG.days, CYG.incl), 1)} km/s`, note: tx('Ölçülen: K = 75,2 km/s, yıldız 40,6 M☉, yörünge eğimi 27,5° (Miller-Jones ve arkadaşları 2021). Yayımlanan kütle 21,2 ± 2,2 M☉. Kesikli eğri ölçülen K ile çizildi, yörünge daire sayıldı.') },
      dial: { label: tx('Görünmeyen eşin kütlesi (M☉)'), min: 1, max: 60, step: 0.2, value: 3, read: (m) => { const K = swing(CYG.star, m, CYG.days, CYG.incl); return tx`${num(m, 1)} M☉ → ${num(K, 0)} km/s${Math.abs(m - CYG.hole) < 0.7 ? tx(': eğriler çakıştı. Yayımlanan 21,2 ± 2,2.') : m < 3 ? tx(' (nötron yıldızı olabilirdi)') : ''}`; } },
      quiz: { q: tx('Bu eşin nötron yıldızı olmadığını nereden biliyoruz?'), options: [tx('Işık vermediğinden'), tx('Kütlesi nötron yıldızı sınırının çok üstünde'), tx('Hızlı döndüğünden')], right: 1, why: tx('Nötron yıldızları yaklaşık 2–3 Güneş kütlesinden ağır olamaz. 21 Güneş kütlesinde karanlık bir cisim için bilinen tek açıklama kara delik.') },
    },
  ],
  method: tx('Yıldızların yolları ve ömürleri PARSEC 1.2S modelleri (Güneş’e yakın bileşim, Z = 0,017); 2, 5 ve 9 Güneş kütleli yollar modelin bittiği yerde durur, son birkaç bin yıl yoktur. Aradaki kütlelerin ömrü bu altı modelden kestirildi. Sirius B’nin çizgisi şemadır; yeri formülden gelir. Temsilî olanlar: yıldız yüzeyleri, Yengeç’in küre sayılması.'),
  sources: [
    { label: 'PARSEC, Bressan+ 2012', url: 'https://arxiv.org/abs/1208.4498' },
    { label: 'Heiter+ 2015', url: 'https://arxiv.org/abs/1506.06095' },
    { label: 'Bond+ 2017', url: 'https://arxiv.org/abs/1703.10625' },
    { label: 'Joyce+ 2018', url: 'https://arxiv.org/abs/1809.01240' },
    { label: 'Bietenholz & Nugent 2015', url: 'https://arxiv.org/abs/1509.04687' },
    { label: 'Miller-Jones+ 2021', url: 'https://arxiv.org/abs/2102.09091' },
  ],
};
