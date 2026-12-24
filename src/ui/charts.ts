import { DEEP_SKY } from '../config/deepsky';
import { EXTRAGALACTIC } from '../config/extragalactic';
import { H0 } from '../config/universe';
import measured from '../data/generated/science.json';
import { luminositySun } from '../physics/formulas';
import { blackbodyLinear } from '../utils/color';
import { tx } from '../i18n/core.ts';
import { num, sci, sig } from './format';

/**
 * "Grafikte göster" in the card's Bilimsel tab: where this star, galaxy or planet stands among the
 * measured ones. The clouds come from scripts/build-charts.mjs, the lines from the formula on them.
 */
export type ChartKind = 'hr' | 'hubble' | 'mr';

export interface ChartRef {
  kind: ChartKind;
  name: string;
  /** hr: temperature (K), luminosity (L☉) · hubble: distance (Mpc), velocity (km/s) · mr: mass, radius (Earth = 1). */
  x: number;
  y: number;
}

interface Point {
  name: string;
  x: number;
  y: number;
  /** One of the app's own objects: drawn brighter, stepped through with the arrow keys. */
  own?: boolean;
}

interface Axis {
  min: number;
  max: number;
  ticks: readonly number[];
  label: string;
  /** Runs right to left, as astronomers draw temperature. */
  back?: boolean;
  tick: (v: number) => string;
}

interface Chart {
  title: string;
  x: Axis;
  y: Axis;
  note: string;
  points(d: Data): Point[];
  /** `under`: named below the line, this far along it. */
  lines: { label: string; at: (x: number) => number; under?: number }[];
  read(p: Point): string;
  color?: (p: Point) => string;
}

interface Data {
  planets: [string, number, number][];
  stars: [string, number, number][];
  galaxies: [string, number, number][];
}

const EARTH_DENSITY = 5514;
const power = (v: number) => (v >= 0.01 && v < 10_000 ? sig(v, 2) : sci(v, 1).replace(/^1 × /, ''));
const JUPITER = { m: 317.83, r: 10.97 };
/** Mass and mean radius against the Earth's (NASA GSFC planetary fact sheets). */
const SOLAR: [string, number, number][] = [
  [tx('Merkür'), 0.0553, 0.383], [tx('Venüs'), 0.815, 0.95], [tx('Dünya'), 1, 1], [tx('Mars'), 0.107, 0.532],
  [tx('Jüpiter'), JUPITER.m, JUPITER.r], [tx('Satürn'), 95.16, 9.14], [tx('Uranüs'), 14.54, 3.981], [tx('Neptün'), 17.15, 3.865],
];

const CHARTS: Record<ChartKind, Chart> = {
  hr: {
    title: tx('Hertzsprung–Russell diyagramı'),
    x: { min: 2000, max: 50_000, ticks: [40_000, 20_000, 10_000, 5000, 2500], label: tx('Yüzey sıcaklığı (K)'), back: true, tick: (v) => num(v, 0) },
    y: { min: 1e-5, max: 3e6, ticks: [1e-4, 1e-2, 1, 1e2, 1e4, 1e6], label: tx('Işıma gücü (Güneş = 1)'), tick: power },
    note: tx('Parlak noktalar bu uygulamadaki yıldızlar, soluklar gezegeni bulunmuş yıldızlar (NASA Ötegezegen Arşivi). Gezegen daha çok Güneş benzeri yıldızlarda arandığı için dev ve sıcak yıldızlar burada az. Çizgiler eşit yarıçap: L = R² T⁴.'),
    points: (d) => [
      ...d.stars.map(([name, T, R]) => ({ name, x: T, y: luminositySun(R, T) })),
      { name: tx('Güneş'), x: 5772, y: 1, own: true },
      ...DEEP_SKY.flatMap((s) => (s.kind === 'system' ? s.stars : []).filter((x) => x.radiusSun > 0 && x.tempK > 0 && !x.blackHole && !x.pulsar).map((x) => ({ name: x.name, x: x.tempK, y: luminositySun(x.radiusSun, x.tempK), own: true }))),
    ],
    lines: [0.01, 1, 100].map((R) => ({ label: `${num(R, 2)} R☉`, at: (T) => luminositySun(R, T) })),
    read: (p) => `${num(p.x, 0)} K · ${power(p.y)} L☉`,
    color: (p) => `#${blackbodyLinear(p.x).getHexString()}`,
  },
  hubble: {
    title: tx('Hubble diyagramı'),
    x: { min: 1, max: 1000, ticks: [1, 10, 100, 1000], label: tx('Uzaklık (Mpc)'), tick: (v) => num(v, 0) },
    y: { min: 50, max: 80_000, ticks: [100, 1000, 10_000], label: tx('Uzaklaşma hızı (km/s)'), tick: (v) => num(v, 0) },
    note: tx`Uzaklıklar kırmızıya kaymadan bağımsız ölçüldü: süpernova, Sefe, kırmızı dev ucu, maser, yüzey parlaklığı (Cosmicflows-4, Tully+ 2023). Çizgi v = H₀ d, H₀ = ${H0} km/s/Mpc. Yakındakiler komşularının çekimi yüzünden çizgiden sapar; bize yaklaşanlar bu grafiğe sığmaz.`,
    points: (d) => [
      ...d.galaxies.map(([name, x, y]) => ({ name, x, y })),
      ...EXTRAGALACTIC.flatMap((g) => {
        const m = (measured.objects as unknown as Record<string, { dist?: [number]; vcmb?: [number] }>)[g.id];
        return m?.dist && m.vcmb && m.vcmb[0] > 0 ? [{ name: g.short, x: m.dist[0] / 1e6, y: m.vcmb[0], own: true }] : [];
      }),
    ],
    lines: [{ label: 'v = H₀ d', at: (d) => H0 * d }],
    read: (p) => `${sig(p.x, 3)} Mpc · ${num(p.y, 0)} km/s`,
  },
  mr: {
    title: tx('Kütle–yarıçap diyagramı'),
    x: { min: 0.01, max: 10_000, ticks: [0.01, 1, 100, 10_000], label: tx('Kütle (Dünya = 1)'), tick: power },
    y: { min: 0.2, max: 30, ticks: [0.3, 1, 3, 10, 30], label: tx('Yarıçap (Dünya = 1)'), tick: (v) => num(v, 1) },
    note: tx('Yalnızca kütlesi de yarıçapı da %30’dan iyi ölçülmüş gezegenler (NASA Ötegezegen Arşivi); parlak noktalar Güneş Sistemi. Çizgiler eşit ortalama yoğunluk: Dünya çizgisine yakın küçük gezegenler kayalıktır; su çizgisinin üstündekiler sudan hafiftir.'),
    points: (d) => [...d.planets.map(([name, x, y]) => ({ name, x, y })), ...SOLAR.map(([name, x, y]) => ({ name, x, y, own: true }))],
    lines: [
      { label: tx`Su, ${num(1000, 0)} kg/m³`, at: (m) => Math.cbrt((m * EARTH_DENSITY) / 1000) },
      { label: tx`Dünya, ${num(EARTH_DENSITY, 0)} kg/m³`, at: (m) => Math.cbrt(m), under: 0.4 },
    ],
    read: (p) => tx`${sig(p.x, 3)} Dünya kütlesi · ${sig(p.y, 3)} Dünya yarıçapı`,
  },
};

/** Whether a value has a place on its chart. */
export function fits(c: ChartRef): boolean {
  const { x, y } = CHARTS[c.kind];
  return c.x >= x.min && c.x <= x.max && c.y >= y.min && c.y <= y.max;
}

let data: Promise<Data> | null = null;
function load(): Promise<Data> {
  data ??= fetch(`${import.meta.env.BASE_URL}data/charts.json`).then((r) => {
    if (!r.ok) throw new Error(`${r.status} charts.json`);
    return r.json() as Promise<Data>;
  });
  // A failed download may be tried again.
  data.catch(() => (data = null));
  return data;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function chartHtml(c: ChartRef | undefined): string {
  if (!c || !fits(c)) return '';
  return `<div class="sci-chart" data-chart="${esc(JSON.stringify(c))}"><button type="button" class="sci-btn" data-chart-open aria-expanded="false">${tx('Grafikte göster')}</button></div>`;
}

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-chart-open]');
  const box = b?.closest<HTMLElement>('[data-chart]');
  if (!b || !box) return;
  const open = box.querySelector('figure');
  open?.remove();
  b.setAttribute('aria-expanded', String(!open));
  b.textContent = open ? tx('Grafikte göster') : tx('Grafiği kapat');
  if (!open) draw(box, JSON.parse(box.dataset.chart!) as ChartRef);
});

const HEIGHT = 300;
const PAD = { l: 46, r: 10, t: 10, b: 38 };

function draw(box: HTMLElement, me: ChartRef): void {
  const c = CHARTS[me.kind];
  const fig = document.createElement('figure');
  const title = document.createElement('figcaption');
  title.textContent = c.title;
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${c.title}. ${me.name}: ${c.read(me)}. ${tx('Ok tuşlarıyla noktalar arasında gezilir.')}`);
  const out = document.createElement('p');
  out.className = 'sci-chart-read';
  out.setAttribute('role', 'status');
  const note = document.createElement('p');
  note.className = 'sci-note';
  note.textContent = c.note;
  fig.append(title, canvas, out, note);
  box.append(fig);

  const say = (p: Point | ChartRef) => {
    const b = document.createElement('b');
    b.textContent = p.name;
    out.replaceChildren(b, ` ${c.read(p)}`);
  };
  say(me);
  let points: Point[] = [];
  let over: Point | null = null;
  let w = 0;
  const on = (a: Axis, v: number) => {
    const k = Math.log(v / a.min) / Math.log(a.max / a.min);
    return a.back ? 1 - k : k;
  };
  const px = (x: number) => PAD.l + on(c.x, x) * (w - PAD.l - PAD.r);
  const py = (y: number) => HEIGHT - PAD.b - on(c.y, y) * (HEIGHT - PAD.t - PAD.b);

  const paint = () => {
    w = canvas.clientWidth;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = HEIGHT * dpr;
    const g = canvas.getContext('2d')!;
    const css = getComputedStyle(canvas);
    const mono = css.fontFamily;
    g.scale(dpr, dpr);
    g.font = `10px ${mono}`;
    g.lineWidth = 1;
    const [ink, dim] = ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.12)'];
    // Grid and figures.
    g.textBaseline = 'middle';
    g.textAlign = 'right';
    for (const v of c.y.ticks) {
      g.strokeStyle = dim;
      g.beginPath();
      g.moveTo(PAD.l, Math.round(py(v)) + 0.5);
      g.lineTo(w - PAD.r, Math.round(py(v)) + 0.5);
      g.stroke();
      g.fillStyle = ink;
      g.fillText(c.y.tick(v), PAD.l - 6, py(v));
    }
    g.textBaseline = 'top';
    for (const v of c.x.ticks) {
      const s = c.x.tick(v);
      const half = g.measureText(s).width / 2;
      g.textAlign = 'center';
      g.fillText(s, Math.min(w - half, Math.max(half, px(v))), HEIGHT - PAD.b + 6);
    }
    g.textAlign = 'right';
    g.fillText(c.x.label, w - PAD.r, HEIGHT - 13);
    g.save();
    g.beginPath();
    g.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, HEIGHT - PAD.t - PAD.b);
    g.clip();
    // The cloud, then the app's own things over it.
    for (const own of [false, true])
      for (const p of points) {
        if (!!p.own !== own) continue;
        g.globalAlpha = own ? 1 : points.length > 2500 ? 0.35 : 0.45;
        g.fillStyle = c.color?.(p) ?? (own ? '#fff' : '#9fb0cc');
        g.beginPath();
        g.arc(px(p.x), py(p.y), own ? 2.6 : 1.3, 0, 7);
        g.fill();
      }
    g.globalAlpha = 1;
    // What the formula says.
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.setLineDash([4, 4]);
    for (const l of c.lines) {
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const x = c.x.min * (c.x.max / c.x.min) ** (i / 60);
        g.lineTo(px(x), py(l.at(x)));
      }
      g.stroke();
    }
    g.setLineDash([]);
    g.textBaseline = 'bottom';
    g.textAlign = 'left';
    c.lines.forEach((l, i) => {
      // Named where the line is well inside the frame.
      for (let k = l.under ?? (i % 2 ? 0.12 : 0.04); k < 0.9; k += 0.02) {
        const x = c.x.min * (c.x.max / c.x.min) ** (c.x.back ? 1 - k : k);
        const y = py(l.at(x)) + (l.under ? 22 : 0);
        if (y < PAD.t + 16 || y > HEIGHT - PAD.b - 4) continue;
        const width = g.measureText(l.label).width;
        g.fillStyle = 'rgba(4,6,10,0.8)';
        g.fillRect(px(x) + 2, y - 15, width + 6, 13);
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fillText(l.label, px(x) + 5, y - 3);
        break;
      }
    });
    g.restore();
    const ring = (p: { x: number; y: number }, r: number) => {
      g.beginPath();
      g.arc(px(p.x), py(p.y), r, 0, 7);
      g.stroke();
    };
    g.lineWidth = 3.5;
    g.strokeStyle = '#04060a';
    ring(me, 7);
    g.lineWidth = 1.5;
    g.strokeStyle = '#fff';
    ring(me, 7);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(px(me.x), py(me.y), 2.6, 0, 7);
    g.fill();
    if (over) ring(over, 5);
  };

  const pick = (p: Point | null) => {
    if (p === over) return;
    over = p;
    say(p ?? me);
    paint();
  };
  const near = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    const [x, y] = [e.clientX - b.left, e.clientY - b.top];
    let best: Point | null = null;
    let d = 16;
    for (const p of points) {
      // The app's own things are easier to hit than the cloud round them.
      const r = Math.hypot(px(p.x) - x, py(p.y) - y) - (p.own ? 4 : 0);
      if (r < d) [best, d] = [p, r];
    }
    pick(best);
  };
  canvas.addEventListener('pointermove', near);
  canvas.addEventListener('pointerdown', near);
  canvas.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && pick(null));
  canvas.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const own = points.filter((p) => p.own).sort((a, b) => px(a.x) - px(b.x));
    if (!own.length) return;
    const i = over ? own.indexOf(over) : -1;
    pick(own[i < 0 ? (step > 0 ? 0 : own.length - 1) : (i + step + own.length) % own.length]);
  });
  const size = new ResizeObserver(() => (fig.isConnected ? paint() : size.disconnect()));
  size.observe(canvas);
  paint();
  load().then(
    (d) => {
      if (!fig.isConnected) return size.disconnect();
      points = c.points(d).filter((p) => p.x >= c.x.min && p.x <= c.x.max && p.y >= c.y.min && p.y <= c.y.max);
      paint();
    },
    () => (out.textContent = tx('Grafik verisi yüklenemedi; bağlantıyı denetleyip yeniden açın.')),
  );
}
