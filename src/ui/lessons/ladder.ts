import { Vector3 } from 'three';
import measured from '../../data/generated/ladder.json';
import map from '../../data/generated/universe.json';
import type { GalaxyTarget } from '../../galaxy/GalaxyView';
import { PULSE } from '../../galaxy/objects/StarSystem';
import { pct, tx } from '../../i18n/core.ts';
import { sceneDir } from '../../universe/UniverseView';
import { num, sig } from '../format';
import { DIM, dots, FAINT, font, frame, INK, LINE, NOW, type Pair, path, range } from './chart';
import type { LessonDef } from './LessonView';
import { LiveScene, type Part } from './live';

/**
 * The distance ladder, played in the app's own views: the parallax of the real stars round the Sun, a
 * pulsating star, Hubble's Cepheid in Andromeda, a supernova in M101 and the galaxies' recession. Light
 * curves are the published measurements (scripts/build-ladder.mjs), the stars and galaxies the app's own.
 */

// ---- Numbers ------------------------------------------------------------------------------------
const LY_PER_PC = 3.261_56;
const AU_PC = 1 / 206_264.8;
/** Gaia DR3: 768.067 ± 0.050 mas. */
const PROXIMA = { ra: 217.4289, dec: -62.6795, mas: 768.067 };
const PROXIMA_PC = 1000 / PROXIMA.mas;
const ALPHA = { ra: 219.9009, dec: -60.8356, pc: 1.332 };
/** The Earth's orbit as the lesson draws it: this many times wider, so that the shift shows. */
const WIDER = 10_000;
/** δ Cephei's period (days) and a moment of maximum light, Hipparcos catalogue (JD − 2440000). */
const P_DELTA = 5.3661;
const MAX_DELTA = 8504.024;
/** Hubble's V1 in Andromeda: Templeton et al. 2011, V from Massey et al. 2006 as quoted there. */
const V1 = { ra: 10.3638, dec: 41.1696, days: 31.4, V: 19.4 };
/** SN 2011fe: Richmond & Smith 2012. */
const SN = { ra: 210.7738, dec: 54.2737, V: 9.99, dust: 0.08, modulus: 29.1, M: -19.19 };
const MPC_FAR = 200;

/** Mean absolute V magnitude of a Cepheid (Benedict et al. 2007, ten parallaxes with Hubble). */
export const cepheidM = (days: number): number => -2.43 * (Math.log10(days) - 1) - 4.05;
/** Distance (pc) at which a thing of absolute magnitude M shows as m. */
export const distanceOf = (m: number, M: number): number => 10 ** ((m - M) / 5 + 1);

const frac = (v: number): number => v - Math.floor(v);

/**
 * A smooth periodic curve through measured (phase, magnitude) points: a Fourier series fitted by least
 * squares, its higher terms held down so that it does not swing where no night was measured.
 */
export function curve(points: readonly Pair[], order: number): (phase: number) => number {
  const terms = (p: number) => [1, ...Array.from({ length: order }, (_, k) => [Math.cos(2 * Math.PI * (k + 1) * p), Math.sin(2 * Math.PI * (k + 1) * p)]).flat()];
  const n = 2 * order + 1;
  const a = Array.from({ length: n }, (_, r) => Array.from({ length: n + 1 }, (_, c) => (r === c && r ? 0.004 * points.length * Math.ceil(r / 2) ** 2 * 0.1 : 0)));
  for (const [p, m] of points) {
    const t = terms(p);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) a[r][c] += t[r] * t[c];
      a[r][n] += t[r] * m;
    }
  }
  // The matrix is positive definite: plain elimination is enough.
  for (let r = 0; r < n; r++) {
    for (let q = 0; q < n; q++) {
      if (q === r) continue;
      const f = a[q][r] / a[r][r];
      for (let c = r; c <= n; c++) a[q][c] -= f * a[r][c];
    }
  }
  const k = a.map((row, r) => row[n] / row[r]);
  return (phase) => terms(phase).reduce((sum, t, r) => sum + t * k[r], 0);
}

const DELTA = measured.cepheid as unknown as readonly Pair[];
const deltaCurve = curve(DELTA.map(([t, m]) => [frac((t - MAX_DELTA) / P_DELTA), m]), 6);
const PLATES = measured.m31v1 as unknown as readonly Pair[];
const plateCurve = curve(PLATES, 2);
const NOVA = measured.sn2011fe as unknown as readonly Pair[];
/** The measured nights of about 250 days: over longer spans a tiny error in the period already smears the curve. */
const NIGHTS = DELTA.filter(([t]) => t > 8200 && t < 8480);

/** V of the supernova on a day, between the measured nights; still rising unseen before the first. */
function novaV(day: number): number {
  if (day <= NOVA[0][0]) return NOVA[0][1] + (NOVA[0][0] - day) * 2.2;
  const i = NOVA.findIndex(([t]) => t >= day);
  if (i < 0) return NOVA[NOVA.length - 1][1];
  const [[a, m], [b, n]] = [NOVA[i - 1], NOVA[i]];
  return b === a ? n : m + ((n - m) * (day - a)) / (b - a);
}

// ---- Scene --------------------------------------------------------------------------------------------
const day = (t: number) => tx`${num(t, 1)} gün`;

class LadderScene extends LiveScene {
  private galaxies: Pair[] = [];
  /** Where the star of steps 3 and 4 is on the map. */
  private star: Vector3 | null = null;
  private readonly tmp = new Vector3();

  // The Earth's orbit, scene frame: towards the equinox, and 90° on along the ecliptic.
  private readonly ex = sceneDir(0, 0);
  private readonly ey = sceneDir(90, 23.4393);
  private readonly toProxima = sceneDir(PROXIMA.ra, PROXIMA.dec);
  private readonly proxima = this.toProxima.clone().multiplyScalar(PROXIMA_PC);
  private readonly alpha = sceneDir(ALPHA.ra, ALPHA.dec).multiplyScalar(ALPHA.pc);

  constructor(host: HTMLElement) {
    super(host);
    void fetch(`${import.meta.env.BASE_URL}data/charts.json`)
      .then((r) => r.json())
      .then((d: { galaxies: [string, number, number][] }) => (this.galaxies = d.galaxies.map(([, x, y]) => [x, y] as const).filter(([x]) => x <= MPC_FAR)))
      .catch(() => undefined);
  }

  /** Where the Earth is: the view towards Proxima. */
  private home(): GalaxyTarget {
    return { id: 'lesson-home', name: '', fact: '', kind: 'star', position: this.proxima, framePc: PROXIMA_PC, minPc: 0.01, viewDir: this.toProxima.clone().negate(), up: sceneDir(270, 66.5607), range: [0, 0], priority: 0 } as unknown as GalaxyTarget;
  }

  protected override leave(): void {
    super.leave();
    PULSE.now = null;
    this.star = null;
  }

  private earth(year: number): Vector3 {
    // Seen from the Sun the Earth stands at ecliptic longitude 100° on 1 January.
    const a = ((100 + 360 * year) * Math.PI) / 180;
    return this.tmp.copy(this.ex).multiplyScalar(Math.cos(a)).addScaledVector(this.ey, Math.sin(a)).multiplyScalar(WIDER * AU_PC);
  }

  /** Round the Sun with the Earth. */
  private round(t: number): void {
    const { galaxy } = this.app;
    this.host.dataset.locked = 'true';
    const cam = galaxy.camera;
    const wide = cam.aspect < 1 ? 40 : 26;
    if (Math.abs(cam.fov - wide) > 0.02) {
      cam.fov += (wide - cam.fov) * 0.06;
      cam.updateProjectionMatrix();
    }
    // Out onto the orbit gently, then round it; always the same way on the sky.
    this.onOrbit = Math.min(1, this.onOrbit + 0.02);
    cam.position.copy(this.earth(t)).multiplyScalar(this.onOrbit * this.onOrbit * (3 - 2 * this.onOrbit));
    galaxy.controls.target.copy(cam.position).add(this.proxima);
  }
  private onOrbit = 0;

  /** The star of this step as a telescope shows a point of light: core, halo, spikes. `r`: the halo (px). */
  private glow(c: CanvasRenderingContext2D, w: number, h: number, r: number, light: number, rgb: string): void {
    if (!this.star || light < 0.01) return;
    const [x, y] = this.screen(this.star, w, h);
    c.save();
    c.translate(x, y);
    c.globalAlpha = Math.min(1, light);
    c.globalCompositeOperation = 'lighter';
    const disc = c.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [at, a] of [[0, 1], [0.05, 0.95], [0.1, 0.5], [0.22, 0.2], [0.5, 0.05], [1, 0]]) disc.addColorStop(at, at < 0.08 ? `rgba(255,255,255,${a})` : `rgba(${rgb},${a})`);
    c.fillStyle = disc;
    c.fillRect(-r, -r, 2 * r, 2 * r);
    const long = r * 1.5;
    for (let k = 0; k < 4; k++) {
      c.rotate(Math.PI / 2);
      const ray = c.createLinearGradient(0, 0, long, 0);
      ray.addColorStop(0, 'rgba(255,255,255,0.9)');
      ray.addColorStop(0.3, `rgba(${rgb},0.3)`);
      ray.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = ray;
      c.beginPath();
      c.moveTo(0, -1.6);
      c.lineTo(long, 0);
      c.lineTo(0, 1.6);
      c.fill();
    }
    c.restore();
  }

  /** Path of a star on the sky over the year so far, as the moving Earth sees it. */
  private trail(c: CanvasRenderingContext2D, w: number, h: number, star: Vector3, t: number, color: string): void {
    const cam = this.stage.camera;
    const here = cam.position.clone();
    const see = (year: number) => this.screen(star.clone().sub(this.earth(year)).add(here), w, h);
    path(c, range(0, 1, 90).map(see), LINE);
    if (t > 0) path(c, range(0, t, 90).map(see), color, 1.5);
    const [x, y] = this.screen(star, w, h);
    c.strokeStyle = color;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y, 11, 0, 7);
    c.stroke();
  }

  /** To a galaxy of the map, and the place in it where the star is. */
  private async toStar(on: () => boolean, id: string, star: { ra: number; dec: number }, distMpc: number): Promise<void> {
    await this.toPlace(on, id);
    if (on()) this.star = sceneDir(star.ra, star.dec).multiplyScalar(distMpc);
  }

  protected readonly parts: Part[] = [
    {
      go: (on) => {
        this.onOrbit = 0;
        return this.toGalaxy(on, this.home());
      },
      follow: (t) => this.round(t),
      middle: true,
      span: [0, 1],
      marks: [{ at: 0, label: tx('ocak') }, { at: 0.5, label: tx('temmuz') }, { at: 1, label: tx('ocak') }],
      timeText: (t) => tx`${num(t * 12, 0)}. ay`,
      readout: () => [
        [tx('Yıldızın adı'), 'Proxima'],
        [tx('Paralaks'), `${num(PROXIMA.mas / 1000, 3)}″`],
        [tx('Uzaklık'), `${num(PROXIMA_PC, 3)} pc`],
      ],
      tags: () => [
        { label: 'Proxima', at: this.proxima.clone(), below: true },
        { label: 'Alfa Centauri', at: this.alpha.clone() },
      ],
      draw: (c, w, h, t) => {
        this.trail(c, w, h, this.alpha, t, 'rgba(255,255,255,0.7)');
        this.trail(c, w, h, this.proxima, t, '#ff8a5c');
        this.orbit(c, w, h, t);
      },
    },
    {
      go: (on) => this.toGalaxy(on, 'deltacep'),
      follow: (t) => {
        const mean = 4.1;
        PULSE.now = { phase: frac(t / P_DELTA), light: 10 ** (-0.4 * (deltaCurve(t / P_DELTA) - mean)) };
      },
      span: [0, 3 * P_DELTA],
      marks: range(0, 3, 3).map((n) => ({ at: n * P_DELTA, label: n ? tx`${n}. parlama` : tx('en parlak') })),
      timeText: day,
      readout: (t) => [
        [tx('Yıldızın adı'), 'δ Cephei'],
        [tx('Parlaklık'), tx`${num(deltaCurve(t / P_DELTA), 2)} kadir`],
        [tx('Yarıçap'), tx('45 R☉, ±%8')],
      ],
      draw: (c, w, h, t) => {
        const P = this.value || P_DELTA;
        const at = frame(c, w, h, { x: [0, 2], y: [4.6, 3.55], title: tx('Parlaklık (kadir)'), xLabel: tx`Evre, P = ${num(P, 3)} gün ile katlanmış`, xTicks: [0, 0.5, 1, 1.5, 2], yTicks: [3.6, 4, 4.4] });
        const folded = NIGHTS.flatMap(([d, m]) => {
          const p = frac((d - NIGHTS[0][0]) / P + PHASE0);
          return [at(p, m), at(p + 1, m)];
        });
        dots(c, folded, 2.2, found(P) ? INK : 'rgba(255,255,255,0.7)');
        if (!found(P)) return;
        path(c, range(0, 2, 160).map((p) => at(p, deltaCurve(p))), NOW, 1.5);
        dots(c, [at(frac(t / P_DELTA), deltaCurve(t / P_DELTA))], 5, NOW);
      },
    },
    {
      go: async (on) => {
        const name = 'Andromeda (M31)';
        // The Local Group's galaxies are not among the map's landmarks.
        await this.toStar(on, `lg-${name}`, V1, map.localGroup.find((g) => g.name === name)!.dMpc);
        // Andromeda first, then in to where the star is.
        if (this.star) await this.toPoint(on, 'lesson-v1', this.star, 0.036);
      },
      span: [0, 2 * V1.days],
      marks: range(0, 2, 2).map((n) => ({ at: n * V1.days, label: n ? tx`${n}. parlama` : tx('en parlak') })),
      timeText: day,
      readout: (t) => [
        [tx('Yıldızın adı'), tx('V1, Andromeda')],
        [tx('Fotoğraftaki parlaklık'), tx`${num(plateCurve(t / V1.days), 1)} kadir`],
        [tx('Dönem'), day(V1.days)],
      ],
      tags: () => [{ label: tx('Hubble’ın yıldızı V1'), at: this.star?.clone() ?? null }],
      draw: (c, w, h, t) => {
        const f = 10 ** (-0.4 * (plateCurve(t / V1.days) - 18.2));
        this.glow(c, w, h, 22 + 34 * f, 0.35 + 0.65 * f, '255,214,150');
        const at = frame(c, w, h, { x: [0, 2], y: [19.6, 17.9], title: tx('Hubble’ın plakaları, 1909–1927'), xLabel: tx('Evre'), xTicks: [0, 0.5, 1, 1.5, 2], yTicks: [18, 18.5, 19, 19.5] });
        dots(c, PLATES.flatMap(([p, m]) => [at(p, m), at(p + 1, m)]), 2, 'rgba(255,255,255,0.75)');
        path(c, range(0, 2, 120).map((p) => at(p, plateCurve(p))), NOW, 1.5);
        dots(c, [at(Math.min(2, t / V1.days), plateCurve(t / V1.days))], 5, NOW);
      },
    },
    {
      go: (on) => this.toStar(on, 'm101', SN, this.app.universe.targets.find((t) => t.def.id === 'm101')!.distMpc),
      span: [-20, 61],
      marks: [{ at: 0, label: tx('en parlak') }, { at: 30, label: tx('30 gün sonra') }],
      timeText: (t) => (Math.abs(t) < 0.5 ? tx('en parlak') : t < 0 ? tx`${num(-t, 0)} gün önce` : tx`${num(t, 0)} gün sonra`),
      readout: (t) => [
        [tx('Süpernova'), 'SN 2011fe'],
        [tx('Parlaklık'), tx`${num(novaV(t), 1)} kadir`],
        [tx('Güneş’in kaç katı'), tx`${num((10 ** (-0.4 * (novaV(t) - SN.dust - SN.modulus - 4.81))) / 1e9, 1)} milyar`],
      ],
      tags: () => [{ label: 'SN 2011fe', at: this.star?.clone() ?? null }],
      draw: (c, w, h, t) => {
        const f = 10 ** (-0.4 * (novaV(t) - SN.V));
        this.glow(c, w, h, 20 + 130 * f ** 0.5, f ** 0.3, '170,200,255');
        const at = frame(c, w, h, { x: [-20, 61], y: [14.6, 9.4], title: tx('Parlaklık (kadir)'), xLabel: tx('En parlak andan sonra gün'), xTicks: [-15, 0, 15, 30, 45, 60], yTicks: [10, 12, 14] });
        dots(c, NOVA.filter(([d]) => d <= 61).map(([d, m]) => at(d, m)), 2.4, 'rgba(255,255,255,0.4)');
        dots(c, NOVA.filter(([d]) => d <= Math.min(t, 61)).map(([d, m]) => at(d, m)), 2.4, INK);
        if (t >= NOVA[0][0]) dots(c, [at(t, novaV(t))], 5, '#a9c8ff');
      },
    },
    {
      go: (on) => this.toScale(on, 'laniakea'),
      span: [1, MPC_FAR],
      marks: [50, 100, 150].map((d) => ({ at: d, label: `${d} Mpc` })),
      timeText: (t) => `${num(t, 0)} Mpc`,
      readout: (t) => [
        [tx('Ölçülen galaksi'), num(this.galaxies.filter(([d]) => d <= t).length, 0)],
        [tx('Çizginin hızı'), `${num(Math.round((this.value * t) / 10) * 10, 0)} km/s`],
        [tx('Uzaklık'), ly(t * 1e6)],
      ],
      draw: (c, w, h, t) => {
        this.shell(c, w, h, t);
        const at = frame(c, w, h, { x: [0, MPC_FAR], y: [0, 18_000], title: tx('Uzaklaşma hızı (km/s)'), xLabel: tx('Uzaklık (Mpc)'), xTicks: [50, 100, 150, 200], yTicks: [5000, 10_000, 15_000], tall: true });
        dots(c, this.galaxies.filter(([d, v]) => d <= t && v < 18_000 && v > 0).map(([d, v]) => at(d, v)), 1.6, FAINT);
        const end = Math.min(MPC_FAR, 18_000 / this.value);
        path(c, [at(0, 0), at(end, end * this.value)], NOW, 1.5);
      },
    },
  ];

  /** Share of the measured galaxies beyond 30 Mpc that lie above the line of this H₀. */
  above(h0: number): number | null {
    const far = this.galaxies.filter(([d]) => d > 30);
    return far.length ? (100 * far.filter(([d, v]) => v > h0 * d).length) / far.length : null;
  }

  /** The Earth on its orbit, from above, in the corner. */
  private orbit(c: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const r = w < 600 ? 26 : 52;
    const [x, y] = [r + 28, h - r - 34];
    c.strokeStyle = DIM;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
    dots(c, [[x, y]], 4, NOW);
    const a = ((100 + 360 * t) * Math.PI) / 180;
    dots(c, [[x + r * Math.cos(a), y - r * Math.sin(a)]], 4, '#7db4ff');
    c.fillStyle = DIM;
    c.textAlign = 'left';
    font(c);
    c.fillText(tx('Dünya’nın yörüngesi'), x - r, y + r + 18);
  }

  /** The distance reached, as a sphere round the Milky Way. */
  private shell(c: CanvasRenderingContext2D, w: number, h: number, mpc: number): void {
    const cam = this.stage.camera;
    const side = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(mpc);
    const [x, y] = this.screen(new Vector3(), w, h);
    const [ex, ey] = this.screen(side, w, h);
    c.strokeStyle = 'rgba(255,210,122,0.8)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y, Math.hypot(ex - x, ey - y), 0, 7);
    c.stroke();
    dots(c, [[x, y]], 3, NOW);
  }
}

/** Phase of the first night used, so that the folded curve starts at its brightest. */
const PHASE0 = frac((NIGHTS[0][0] - MAX_DELTA) / P_DELTA);
const found = (P: number): boolean => Math.abs(P - P_DELTA) < 0.008;

// ---- Lesson ---------------------------------------------------------------------------------------
let scene: LadderScene | null = null;
const ly = (pc: number) => (pc < 1e6 / LY_PER_PC ? tx`${sig(pc * LY_PER_PC, 3)} ışık yılı` : tx`${sig((pc * LY_PER_PC) / 1e6, 3)} milyon ışık yılı`);
const v1M = cepheidM(V1.days);

export const LADDER: LessonDef = {
  live: true,
  build: async (host) => (scene = new LadderScene(host)),
  steps: [
    {
      title: tx('Birinci basamak: paralaks'),
      text: tx('Parmağınızı uzatıp önce bir gözünüzle, sonra öbürüyle bakın: parmak arka plana göre kayar. Dünya da bir yılda Güneş’in çevresini dolaşır ve yakın yıldızlar uzaktakilerin önünde küçük bir elips çizer. Elips ne kadar büyükse yıldız o kadar yakındır.'),
      play: [0, 1],
      seconds: 14,
      law: { title: tx('Paralakstan uzaklık'), law: 'd (pc) = 1 / p (″)', worked: `1 / ${num(PROXIMA.mas / 1000, 3)} = ${num(PROXIMA_PC, 3)} pc = ${ly(PROXIMA_PC)}`, note: tx('p, elipsin yarı genişliğidir. Gaia uydusu Proxima için 768,07 ± 0,05 milisaniye ölçtü. Sahnede Dünya’nın yörüngesi 10.000 kat büyütüldü; yoksa kayma görülmezdi.') },
      dial: { label: tx('Ölçülen paralaks'), min: 0.05, max: 1000, value: PROXIMA.mas, read: (v) => tx`${sig(v, 3)} milisaniye → ${ly(1000 / v)}` },
      quiz: { q: tx('Bir yıldızın paralaksı Proxima’nınkinin onda biri. Yıldız ne kadar uzakta?'), options: [tx('10 kat yakın'), tx('10 kat uzak'), tx('100 kat uzak')], right: 1, why: tx('d = 1/p: açı 10 kat küçülürse uzaklık 10 kat artar. Çok uzakta açı ölçülemeyecek kadar küçülür; bu yüzden yeni bir basamak gerekir.') },
    },
    {
      title: tx('İkinci basamak: zonklayan yıldızlar'),
      text: tx('Delta Cephei beş günde bir şişip büzülür, parlaklığı da onunla değişir. Bu tür yıldızlara Sefe denir. Henrietta Leavitt 1912’de gösterdi: yavaş zonklayan Sefe daha parlaktır. Dönemi ölçerseniz yıldızın gerçek parlaklığını bilirsiniz. Aşağıdaki dönemi, noktalar tek bir eğriye oturana kadar değiştirin.'),
      play: [0, 3 * P_DELTA],
      seconds: 18,
      law: { title: tx('Dönem–parlaklık bağıntısı'), law: 'M = −2,43 (log P − 1) − 4,05'.replace(/,/g, num(0.1, 1).charAt(1)), worked: tx`P = ${num(P_DELTA, 3)} gün → M = ${num(cepheidM(P_DELTA), 2)}`, note: tx('Benedict ve arkadaşları (2007) bağıntıyı paralaksı bilinen on Sefe ile kurdu: ikinci basamak birincinin üstünde durur. Delta Cephei’nin doğrudan ölçülen değeri −3,47 ± 0,10.') },
      dial: { label: tx('Denenen dönem (gün)'), min: 5.2, max: 5.55, step: 0.002, value: 5.25, read: (v) => (found(v) ? tx`${num(v, 3)} gün: noktalar tek eğride. Katalogdaki değer ${num(P_DELTA, 3)}.` : tx`${num(v, 3)} gün: noktalar dağınık`) },
      quiz: { q: tx('İki Sefe gökyüzünde aynı parlaklıkta görünüyor. Biri 5, öteki 50 günde zonkluyor. Hangisi daha uzak?'), options: [tx('5 günlük olan'), tx('50 günlük olan'), tx('İkisi aynı uzaklıkta')], right: 1, why: tx('50 günlük olan gerçekte 2,4 kadir, yani yaklaşık 9 kat daha parlaktır. Aynı görünüyorsa daha uzaktadır.') },
    },
    {
      title: tx('Başka bir galaksi'),
      text: tx('1923’te Edwin Hubble, Andromeda “bulutsusunda” zonklayan bir yıldız buldu: V1. Dönemi 31,4 gündü. Gerçek parlaklığı bilinince uzaklığı da çıktı ve Samanyolu’nun çok dışındaydı. Andromeda bir bulut değil, başka bir galaksiydi. Grafikteki noktalar Hubble ve arkadaşlarının kendi ölçümleri.'),
      play: [0, 2 * V1.days],
      seconds: 16,
      law: { title: tx('Parlaklıktan uzaklık'), law: 'd = 10^((m − M + 5) / 5) pc', worked: `m = ${num(V1.V, 1)}, M = ${num(v1M, 2)} → ${num(distanceOf(V1.V, v1M) / 1000, 0)} kpc`, note: tx('Bugünkü en iyi değer 761 ± 11 kpc (Li ve arkadaşları 2021, 55 Sefe). Bizim sonuç daha büyük, çünkü aradaki toz yıldızı sönük gösterir ve tek yıldız kullandık.') },
      dial: { label: tx('Yolda tozun kestiği ışık (kadir)'), min: 0, max: 1, step: 0.01, value: 0, read: (v) => tx`${num(v, 2)} kadir → ${num(distanceOf(V1.V - v, v1M) / 1000, 0)} kpc = ${ly(distanceOf(V1.V - v, v1M))}` },
      quiz: { q: tx('Tozu hesaba katmazsak uzaklığı nasıl buluruz?'), options: [tx('Olduğundan büyük'), tx('Olduğundan küçük'), tx('Doğru')], right: 0, why: tx('Toz yıldızı sönükleştirir; sönük yıldızı uzak sanırız. Gökbilimciler bu yüzden tozun az etkilediği kızılötesi ışıkta ölçer.') },
    },
    {
      title: tx('Üçüncü basamak: süpernovalar'),
      text: tx('Sefeler yaklaşık 100 milyon ışık yılından sonra zor seçilir. Tip Ia süpernovalar milyarlarca kat Güneş parlaklığındadır ve hepsi hemen hemen aynı parlaklığa ulaşır. 2011’de M101’de biri patladı. M101’in uzaklığı Sefelerle bilindiği için süpernovanın gerçek parlaklığı da ölçülmüş oldu.'),
      play: [-20, 61],
      seconds: 16,
      law: { title: tx('Süpernovanın gerçek parlaklığı'), law: 'M = m − A − μ', worked: `${num(SN.V, 2)} − ${num(SN.dust, 2)} − ${num(SN.modulus, 2)} = ${num(SN.V - SN.dust - SN.modulus, 2)}`, note: tx('m: en parlak anı, A: toz, μ = 29,10 ± 0,15: M101’in uzaklık modülü (Richmond ve Smith 2012). Yavaş sönenler biraz daha parlaktır; gökbilimciler bunu da düzeltir.') },
      dial: { label: tx('Başka bir süpernovanın en parlak anı (kadir)'), min: 10, max: 24, step: 0.1, value: 16, read: (v) => tx`${num(v, 1)} kadir → ${ly(distanceOf(v, SN.M))}${v > 19 ? tx(' (bu kadar uzakta genişleme de hesaba katılır)') : ''}` },
      quiz: { q: tx('Uzak bir süpernova M101’dekinden 5 kadir sönük görünüyor. Kaç kat uzakta?'), options: ['5', '10', '100'], right: 1, why: tx('5 kadir, 100 kat az ışık demektir. Işık uzaklığın karesiyle azalır: √100 = 10.') },
    },
    {
      title: tx('Son basamak: genişleyen evren'),
      text: tx('Uzaklığı bilinen galaksilerin hızına bakınca bir düzen çıkar: iki kat uzaktaki iki kat hızlı uzaklaşır. Çizginin eğimi Hubble sabitidir, H₀. Grafikteki her nokta uzaklığı kırmızıya kaymadan bağımsız ölçülmüş gerçek bir galaksi. Çizgiyi noktaların ortasından geçirin ve H₀’ı kendiniz bulun.'),
      play: [1, MPC_FAR],
      seconds: 14,
      law: { title: tx('Hubble–Lemaître yasası'), law: 'v = H₀ d', worked: `H₀ = 73 → 100 Mpc: ${num(7300, 0)} km/s`, note: tx('Sefe ve süpernova merdiveni 73,0 ± 1,0 verir (SH0ES, Riess ve arkadaşları 2022). Planck uydusunun ilk ışıktan hesabı 67,4 ± 0,5. Farkın nedeni bilinmiyor: buna Hubble gerilimi denir. Grafikteki uzaklıklar da bu merdivenle ölçüldüğü için sonucunuz 73’e yakın çıkar.') },
      dial: {
        label: tx('Çizginin eğimi H₀ (km/s/Mpc)'),
        min: 50,
        max: 100,
        step: 0.5,
        value: 55,
        read: (v) => {
          const up = scene?.above(v);
          if (up === null || up === undefined) return `H₀ = ${num(v, 1)}`;
          return tx`H₀ = ${num(v, 1)}: galaksilerin ${pct(num(up, 0))} kadarı çizginin üstünde${Math.abs(up - 50) <= 3 ? tx('. Tam ortada: sonucunuz bu.') : ''}`;
        },
      },
      quiz: { q: tx('H₀ daha büyük olsaydı, aynı hızla uzaklaşan bir galaksi nerede olurdu?'), options: [tx('Daha yakında'), tx('Daha uzakta'), tx('Aynı yerde')], right: 0, why: tx('d = v / H₀. Merdivenin her basamağındaki hata H₀’a taşınır; bu yüzden paralaks ne kadar iyi ölçülürse evrenin ölçeği de o kadar iyi bilinir.') },
    },
  ],
  method: tx('Yıldızların ve galaksilerin yerleri gerçek: Hipparcos, Gaia, Cosmicflows-4. Işık eğrileri yayımlanmış ölçümlerdir; Delta Cephei’nin sahnedeki parlaklığı Hipparcos eğrisini izler. Temsilî olanlar: 10.000 kat büyütülmüş yörünge, Delta Cephei’nin yüzeyi ve şişmesinin biçimi, V1 ile süpernovanın sahnedeki parıltısı (galaksiye göre çok daha parlak çizildi).'),
  sources: [
    { label: 'Gaia DR3', url: 'https://gea.esac.esa.int/archive/' },
    { label: 'Hipparcos, HIP 110991', url: 'https://hipparcos-tools.cosmos.esa.int/cgi-bin/HIPcatalogueSearch.pl?hipepId=110991' },
    { label: 'Benedict+ 2002', url: 'https://arxiv.org/abs/astro-ph/0206214' },
    { label: 'Benedict+ 2007', url: 'https://arxiv.org/abs/astro-ph/0612465' },
    { label: 'Templeton+ 2011', url: 'https://arxiv.org/abs/1111.0262' },
    { label: 'Li+ 2021', url: 'https://arxiv.org/abs/2107.08029' },
    { label: 'Richmond & Smith 2012', url: 'https://arxiv.org/abs/1203.4013' },
    { label: 'Riess+ 2022', url: 'https://arxiv.org/abs/2112.04510' },
  ],
};
