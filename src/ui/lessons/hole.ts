import { Vector3 } from 'three';
import { S_STARS } from '../../config/deepsky';
import { R0_PC } from '../../config/galaxy';
import { S_YEAR } from '../../galaxy/objects/SgrA';
import type { GalaxyTarget } from '../../galaxy/GalaxyView';
import { tx } from '../../i18n/core.ts';
import { sceneDir } from '../../universe/UniverseView';
import { num, sig } from '../format';
import { clip, DIM, dots, FAINT, frame, INK, NOW, path, range, say, type Pair } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, measured, type Measured, type Part } from './live';
import { holeAu, keplerMass, periSpeed, shadowMuas } from './physics';

/**
 * Weighing Sagittarius A*: the star S2 in the app's own view of the galactic centre, on its measured orbit,
 * with the positions the VLT measured laid over it (Gillessen et al. 2017).
 */

const S2 = S_STARS.find((s) => s.id === 'S2')!;
/** GRAVITY 2019: distance (kpc) and mass of the black hole. */
const KPC = 8.178;
const A_AU = S2.a * KPC * 1000;
const PERI = A_AU * (1 - S2.e);
const M_HOLE = 4.15e6;
/** EHT 2022: the ring's width (µas). */
const RING = 51.8;
const SGR = { ra: 266.4168, dec: -29.0078 };
const mil = (m: number, d = 2) => tx`${num(m / 1e6, d)} milyon M☉`;
const period = (M: number) => Math.sqrt((S2.a * KPC * 1000) ** 3 / M);

/** The orbits are seen from here (pc): far enough for the sky's own picture of them. */
const FAR_PC = 0.16;

class HoleScene extends LiveScene {
  /** One arcsecond to the east and to the north at the black hole (pc, scene frame). */
  private readonly east: Vector3;
  private readonly north: Vector3;

  constructor(
    host: HTMLElement,
    private readonly d: Measured,
  ) {
    super(host);
    const at = sceneDir(SGR.ra, SGR.dec);
    this.north = sceneDir(SGR.ra, SGR.dec + 0.01).sub(at).normalize();
    this.east = sceneDir(SGR.ra + 0.01, SGR.dec).sub(at).normalize();
    for (const v of [this.north, this.east]) v.multiplyScalar(R0_PC / 206_264.8);
  }

  protected override leave(): void {
    super.leave();
    S_YEAR.now = null;
  }

  private get centre(): Vector3 {
    return this.app.galaxy.targets.find((t) => t.id === 'sstars')!.position;
  }
  /** The stars round the hole as they stand on our sky, north up. */
  private sky(): GalaxyTarget {
    const t = this.app.galaxy.targets.find((x) => x.id === 'sstars')!;
    return { ...t, aim: this.centre.clone().addScaledVector(this.north, 0.07), viewDir: this.centre.clone().negate().normalize(), up: this.north.clone().normalize(), framePc: FAR_PC };
  }
  private place(east: number, north: number): Vector3 {
    return this.centre.clone().addScaledVector(this.east, east).addScaledVector(this.north, north);
  }

  /** The measured positions, where they stand on the sky. */
  private seen(c: CanvasRenderingContext2D, w: number, h: number, color: string): void {
    dots(c, this.d.s2.map(([e, n]) => this.screen(this.place(e, n), w, h)), 2.4, color);
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => this.toGalaxy(on, this.sky()),
      span: [1992, 2026],
      marks: [{ at: 2002.33, label: tx('2002: en yakın geçiş') }, { at: S2.tP, label: '2018' }],
      timeText: (t) => String(Math.floor(t)),
      readout: () => [
        [tx('Yıldızın adı'), 'S2'],
        [tx('Ölçülen konum'), String(this.d.s2.length)],
        [tx('Kara deliğe uzaklık'), `${num(Math.round(this.gap / 10) * 10, 0)} AU`],
      ],
      middle: true,
      follow: (t) => {
        S_YEAR.now = t;
        this.narrow(0.0125 / FAR_PC);
      },
      tags: () => [
        { label: 'S2', at: this.star?.clone() ?? null },
        { label: 'Sgr A*', at: this.centre.clone(), below: true },
      ],
      draw: (c, w, h) => this.seen(c, w, h, 'rgba(255,210,122,0.9)'),
    },
    {
      go: (on) => this.toGalaxy(on, this.sky()),
      span: [0, 34],
      marks: [{ at: S2.P, label: tx`${num(S2.P, 1)} yıl` }],
      timeText: (t) => tx`${num(t, 1)} yıl`,
      readout: () => [
        [tx('Yarı büyük eksen'), `${num(S2.a, 4)}″ = ${num(Math.round(A_AU), 0)} AU`],
        [tx('Hesaplanan tur'), tx`${num(period(this.value), 1)} yıl`],
        [tx('Ölçülen tur'), tx`${num(S2.P, 2)} yıl`],
      ],
      follow: (t) => {
        S_YEAR.now = S2.tP - S2.P + (((t * S2.P) / period(this.value)) % S2.P);
        this.narrow(0.0165 / FAR_PC);
      },
      tags: () => [{ label: 'S2', at: this.star?.clone() ?? null }],
      draw: (c, w, h, t) => {
        this.seen(c, w, h, 'rgba(255,255,255,0.35)');
        const box = { x: [0, 34] as Pair, y: [0, 0.2] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Gökyüzünde kara deliğe uzaklık (″)'), xLabel: tx('Yıl'), xTicks: [0, 8, 16, 24, 32], yTicks: [0.05, 0.1, 0.15], yText: (v) => num(v, 2) });
        const curve = (P: number) => range(0, 34, 260).map((x) => at(x, this.far(x / P)));
        clip(c, at, box, () => {
          path(c, curve(S2.P), FAINT, 1, [4, 4]);
          path(c, curve(period(this.value)), NOW, 2);
          dots(c, [at(t, this.far(t / period(this.value)))], 5, NOW);
        });
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'sstar-S2'),
      span: [2017.6, 2019.2],
      marks: [{ at: S2.tP, label: tx('19 Mayıs 2018') }],
      timeText: (t) => num(t, 1).replace(/[.,\s](?=\d{3})/g, ''),
      readout: () => [
        [tx('En yakın geçiş'), `${num(PERI, 0)} AU`],
        [tx('Hız'), `${num(Math.round(periSpeed(M_HOLE, A_AU, S2.e) / 100) * 100, 0)} km/s`],
        [tx('Cismin yarıçapı'), `< ${sig(this.value, 2)} AU`],
      ],
      follow: (t) => (S_YEAR.now = t),
      draw: (c, w, h) => {
        const box = { x: [-1.4, 3] as Pair, y: [0, 1] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Yarıçap (AU)'), xLabel: '', xTicks: [-1, 0, 1, 2, 3], yTicks: [], xText: (v) => num(10 ** v, 2) });
        const mark = (au: number, y: number, name: string, color: string = FAINT) => {
          const p = at(Math.log10(au), y);
          path(c, [[p[0], at(0, 0)[1]], p], color);
          say(c, [p[0] + 5, p[1] + 4], name, color);
        };
        mark(holeAu(M_HOLE), 0.95, tx('olay ufku'));
        mark(0.39, 0.62, tx('Merkür’ün yörüngesi'));
        mark(30, 0.95, tx('Neptün’ün yörüngesi'));
        mark(PERI, 0.62, tx('S2’nin geçişi'), INK);
        const x = Math.log10(this.value);
        c.fillStyle = 'rgba(255,210,122,0.18)';
        const [l, b] = at(-1.4, 0);
        const [r, t0] = at(Math.min(3, x), 1);
        c.fillRect(l, t0, r - l, b - t0);
        path(c, [at(x, 0), at(x, 1)], NOW, 2);
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'sgr-a'),
      span: [0, 1],
      marks: [],
      timeText: () => 'Sgr A*',
      readout: () => [
        [tx('Olay ufkunun yarıçapı'), tx`${num(holeAu(this.value) * 149.6, 0)} milyon km`],
        [tx('Hesaplanan gölge'), `${num(shadowMuas(this.value, KPC), 1)} µas`],
        [tx('EHT’nin ölçtüğü halka'), `${num(RING, 1)} ± ${num(2.3, 1)} µas`],
      ],
      draw: (c, w, h, t) => {
        const box = { x: [-60, 60] as Pair, y: [0, 1.1] as Pair };
        const at = frame(c, w, h, { ...box, title: tx('Halkanın kesiti (şema)'), xLabel: tx('Mikro açı saniyesi'), xTicks: [-50, -25, 0, 25, 50], yTicks: [] });
        const ring = (d: number, s: number) => range(-60, 60, 240).map((x) => at(x, Math.exp(-(((Math.abs(x) - d / 2) / s) ** 2))));
        clip(c, at, box, () => {
          path(c, ring(RING, 8), FAINT, 1.5, [4, 4]);
          path(c, ring(shadowMuas(this.value, KPC) * Math.min(1, t * 1.6), 5), NOW, 2);
        });
        say(c, [at(0, 0.1)[0], at(0, 0.1)[1]], tx('gölge'), DIM, 'center');
      },
    },
  ];

  private get star(): Vector3 | undefined {
    return this.app.galaxy.targets.find((t) => t.id === 'sstar-S2')?.position;
  }
  private get gap(): number {
    return (this.star?.distanceTo(this.centre) ?? 0) * 206_264.8;
  }

  /** S2's distance from the hole on the sky (arcsec), some turns after a closest approach. */
  private far(turns: number): number {
    const M = 2 * Math.PI * (turns - Math.floor(turns));
    let E = M + S2.e * Math.sin(M);
    for (let i = 0; i < 30; i++) E -= (E - S2.e * Math.sin(E) - M) / (1 - S2.e * Math.cos(E));
    const nu = 2 * Math.atan2(Math.sqrt(1 + S2.e) * Math.sin(E / 2), Math.sqrt(1 - S2.e) * Math.cos(E / 2));
    const u = nu + (S2.omega * Math.PI) / 180;
    return S2.a * (1 - S2.e * Math.cos(E)) * Math.hypot(Math.cos(u), Math.sin(u) * Math.cos((S2.i * Math.PI) / 180));
  }
}

export const HOLE: LessonDef = {
  live: true,
  build: async (host) => new HoleScene(host, await measured()),
  steps: [
    {
      title: tx('Karanlığın çevresinde dönen yıldızlar'),
      text: tx('Samanyolu’nun merkezinde ışık saçmayan bir şey var ve yıldızlar onun çevresinde dönüyor. En ünlüsü S2. Sarı noktalar, Şili’deki NTT ve VLT teleskoplarının 1992’den beri ölçtüğü konumlar; yıldız onların üstünden geçiyor. Yörüngenin odağında hiçbir şey görünmediğine dikkat edin.'),
      play: [1992, 2026],
      seconds: 20,
      law: { title: tx('Kepler’in birinci yasası'), law: 'r = a (1 − e²) / (1 + e cos ν)', worked: tx`a = ${num(Math.round(A_AU), 0)} AU, e = ${num(S2.e, 3)} → en yakın ${num(PERI, 0)} AU`, note: tx('Yörüngeyi eğik gördüğümüz için kara delik elipsin gökyüzündeki izinin odağında durmaz. Çalışmayı yapanlar Reinhard Genzel ve Andrea Ghez’di: Nobel 2020.') },
      quiz: { q: tx('S2 en hızlı nerede gider?'), options: [tx('Kara deliğe en uzakta'), tx('Kara deliğe en yakında'), tx('Her yerde aynı')], right: 1, why: tx('Kepler’in ikinci yasası. En yakın geçişte yaklaşık 7.650 km/s: ışık hızının yüzde 2,6’sı.') },
    },
    {
      title: tx('Kepler ile tartmak'),
      text: tx('Yörüngenin boyu ve bir turun süresi belliyse ortadaki kütle de bellidir. Kütleyi değiştirin: ağırsa S2 hızlanır, hafifse yavaşlar. Sarı eğriyi ölçülen kesikli eğriye oturtun. Bulduğunuz sayı, görünmeyen cismin kütlesidir.'),
      play: [0, 34],
      seconds: 18,
      law: { title: tx('Kepler’in üçüncü yasası'), law: 'M = a³ / P²', worked: `${num(Math.round(A_AU), 0)}³ / ${num(S2.P, 2)}² = ${mil(keplerMass(A_AU, S2.P))}`, note: tx('a AU, P yıl, M Güneş kütlesi. GRAVITY ekibi (2019) bütün ölçümleri birlikte kullanıp 4,15 ± 0,01 milyon buldu (uzaklık 8.178 parsek). Uzaklıktaki küçük bir hata küpüyle büyür.') },
      dial: { label: tx('Ortadaki kütle'), min: 5e5, max: 2e7, value: 1.2e6, read: (M) => tx`${mil(M)} → S2’nin turu ${num(period(M), 1)} yıl${Math.abs(period(M) - S2.P) < 0.25 ? tx(': ölçülen süre. Yayımlanan 4,15 milyon.') : ''}` },
      quiz: { q: tx('Bir yıldız iki kat uzakta dönseydi turu kaç kat uzardı?'), options: ['2', num(2.8, 1), '4'], right: 1, why: tx('P² = a³ / M: 2³ = 8, √8 ≈ 2,8.') },
    },
    {
      title: tx('Neden kara delik olmalı?'),
      text: tx('19 Mayıs 2018’de S2 merkeze 120 AU’ya kadar yaklaştı ve hiçbir şeye çarpmadan geçti. Demek ki dört milyon Güneş bu uzaklığın içine sığıyor. Cismin yarıçapı için bir üst sınır seçin: yıldızın yolunu kapatmayan en büyük değer ne?'),
      play: [2017.6, 2019.2],
      seconds: 12,
      law: { title: tx('Olay ufku'), law: 'R = 2 G M / c²', worked: `${mil(M_HOLE)} → ${num(holeAu(M_HOLE), 3)} AU = ${tx`${num(holeAu(M_HOLE) * 149.6, 0)} milyon km`}`, note: tx('Geçişte ışığın hem hızdan hem çekimden ek olarak kırmızıya kaydığı ölçüldü: 200 km/s, genel göreliliğin beklediği kadar (GRAVITY 2018).') },
      dial: { label: tx('Cismin yarıçapı en fazla (AU)'), min: 0.05, max: 1000, value: 600, read: (R) => tx`${sig(R, 2)} AU: ${R > PERI ? tx('olamaz, S2 içinden geçmek zorunda kalırdı') : R > PERI * 0.8 ? tx('sınır tam burada, S2’nin geçişi') : R > holeAu(M_HOLE) ? tx('S2 buna izin veriyor; radyo görüntüsü daha da daraltır') : tx('olay ufkunun içinde: artık kesinlikle kara delik')}` },
      quiz: { q: tx('Bu kütle yoğun bir yıldız kümesi olabilir mi?'), options: [tx('Evet, her zaman'), tx('Hayır, çabucak dağılır ya da çökerdi'), tx('Evet ama görünmezdi')], right: 1, why: tx('Bu kadar küçük yerde milyonlarca cisim birbirine çarpar. Dağılmadan kalabilen tek bilinen şey kara deliktir.') },
    },
    {
      title: tx('Aynı kütle, başka bir terazi'),
      text: tx('2022’de Olay Ufku Teleskobu karanlık merkezin çevresindeki parlak halkayı görüntüledi. Halkanın genişliği yalnız kütleye ve uzaklığa bağlıdır. Sarı eğriyi ölçülen halkaya oturtun: yıldızlardan bulduğunuz kütleyle aynı mı çıkıyor?'),
      play: [0, 1],
      seconds: 6,
      law: { title: tx('Gölgenin genişliği'), law: 'θ = √27 · 2 G M / (c² D)', worked: `${mil(M_HOLE)}, ${num(KPC, 2)} kpc → ${num(shadowMuas(M_HOLE, KPC), 1)} µas`, note: tx('Ölçülen halka 51,8 ± 2,3 mikro açı saniyesi: Ay’da duran bir simidin Dünya’dan görünen boyu. Halka gölgeden biraz geniştir; ekip bunu benzetimlerle düzeltip 4,0 milyon Güneş buldu. Dönmeyen kara delik için formül; dönen için en fazla %7 değişir.') },
      dial: { label: tx('Kara deliğin kütlesi'), min: 5e5, max: 2e7, value: 1.5e6, read: (M) => tx`${mil(M)} → ${num(shadowMuas(M, KPC), 1)} µas${Math.abs(shadowMuas(M, KPC) - RING) < 1.2 ? tx(': ölçülen halka. S2’nin söylediğiyle aynı.') : ''}` },
      quiz: { q: tx('M87’nin kara deliği 1.500 kat ağır ama 2.000 kat uzakta. Halkası nasıl görünür?'), options: [tx('Benzer boyda'), tx('1.500 kat büyük'), tx('2.000 kat küçük')], right: 0, why: tx('1.500 / 2.000 ≈ 0,8. İlk görüntüsü alınan iki kara delik bu yüzden bu ikisi: gökyüzünde en büyük görünenler.') },
    },
  ],
  method: tx('S2 ve öteki S yıldızlarının yörüngeleri ölçülmüş değerlerle dönüyor. Konum noktaları Gillessen ve arkadaşlarının (2017) VLT ölçümleri, makaledeki şekilden okundu; birkaçı başka yıldızla karıştığı için yörüngenin dışında kalır. Temsilî olanlar: yıldızların yüzeyleri ve kara deliğin çevresindeki disk; Sgr A*’nın gerçek diski çok daha sönüktür. Son adımdaki kesit şemadır.'),
  sources: [
    { label: 'Gillessen+ 2017', url: 'https://arxiv.org/abs/1611.09144' },
    { label: 'GRAVITY 2018', url: 'https://arxiv.org/abs/1807.09409' },
    { label: 'GRAVITY 2019', url: 'https://arxiv.org/abs/1904.05721' },
    { label: 'EHT 2022', url: 'https://arxiv.org/abs/2311.08680' },
  ],
};
