import { MathUtils, Vector4 } from 'three';
import { apart, at, isStar, samples, SUN_KM, SUN_S, timeLeft, wave, type Pair, type Wave } from '../../core/inspiral';
import type { Engine } from '../../core/Engine';
import { audio } from '../../core/sound';
import { locale, tx } from '../../i18n/core.ts';
import { H0, OMEGA_M } from '../../config/universe';
import { lookbackGyr } from '../../physics/formulas';
import { MergerScene } from '../../universe/shows/MergerScene';
import type { UniverseView } from '../../universe/UniverseView';
import type { DrillGroup, DrillRow, DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { esc } from './ConstellationShow';

type Range = readonly [number, number, number];
interface Merger {
  name: string;
  full?: string;
  t: string;
  m1: Range;
  m2: Range;
  mf: Range | null;
  d: Range;
  z: number;
  snr: number;
  cat: string;
}

/** What makes the best-known ones known. */
const NOTES: Readonly<Record<string, string>> = {
  GW150914: tx('Doğrudan duyulan ilk kütleçekim dalgası. Einstein onları 1916’da öngörmüştü; ölçülmesi yüz yıl sürdü.'),
  GW170817: tx('İki nötron yıldızı. Çarpışmanın ışığı da görüldü: gökteki yeri kesin bilinen tek dalga bu, NGC 4993 galaksisinde.'),
  GW190521: tx('Kalan kara delik 100 Güneş kütlesini aşıyor: orta kütleli bir kara deliğin doğuşu.'),
  GW190814: tx('Hafif olanın ne olduğu bilinmiyor: en ağır nötron yıldızı ya da en hafif kara delik.'),
  GW230529: tx('Bir nötron yıldızı ile, hafifliğiyle şaşırtan bir kara delik.'),
  GW231123: tx('Ölçülen en ağır çiftlerden: iki kara delik de tek bir yıldızdan doğmak için fazla ağır olabilir.'),
  GW250114: tx('En net duyulan dalga: kalan kara deliğin çınlaması ayrıntısıyla ölçülebildi.'),
};

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const mass = (m: number) => num(m, m < 10 ? 2 : m < 100 ? 1 : 0);
/** What the picture covers: from this far apart (GM/c² of the pair) to so long after the end (its GM/c³). */
const START = 13;
const AFTER = 90;
const PLAY_S = 26;
const REST_S = 5;

/** "Kütleçekim dalgaları": every measured merger of black holes and neutron stars, seen slowed down and heard as it was. */
export class WavesShow {
  private list: Merger[] = [];
  private loading: Promise<void> | null = null;
  private space: MergerScene | null = null;
  private on: Merger | null = null;
  private pair: Pair = { m1: 1, m2: 1, z: 0 };
  private w: Wave = wave(this.pair);
  private el: HTMLElement | null = null;
  private refresh: () => void = () => undefined;
  private mark: (id: string | null) => void = () => undefined;

  /** Seconds from the end of the spiral, in the pair's own time, and the phase of the wave there. */
  private t = 0;
  private lead = 1;
  private phase = 0;
  private hold = 0;
  /** Seconds of the pair's time to one of ours. */
  private rate = 0;
  private playing = true;
  private yaw = 0.7;
  private pitch = 0.34;
  private dist = 30;
  private last = 0;
  private off: (() => void) | null = null;
  private stopSound: (() => void) | null = null;

  constructor(private readonly engine: Engine, private readonly view: UniverseView) {
    view.onActiveChange((on) => {
      if (!on) this.close();
    });
  }

  /** The menu these lists hang in. */
  attach(refresh: () => void, mark: (id: string | null) => void): void {
    this.refresh = refresh;
    this.mark = mark;
  }

  private ready(): Promise<void> {
    return (this.loading ??= fetch(`${import.meta.env.BASE_URL}data/universe/mergers.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} mergers.json`);
        return r.json() as Promise<{ events: Merger[] }>;
      })
      .then((d) => void (this.list = d.events))
      .catch((e) => {
        this.loading = null;
        throw e;
      }));
  }

  readonly section: DrillSection = {
    id: 'waves',
    title: tx('Kütleçekim dalgaları'),
    hint: tx('Çarpışan kara delikler ve nötron yıldızları: gör ve dinle'),
    count: 350,
    empty: tx('Yükleniyor…'),
    fill: () => this.groups(),
    has: (id) => id.startsWith('gw-'),
    onOpen: (open) => {
      if (open && !this.list.length) void this.ready().then(() => this.refresh(), () => undefined);
    },
  };

  private groups(): DrillGroup[] {
    if (!this.list.length) return [];
    const row = (e: Merger): DrillRow => ({
      id: `gw-${e.name}`,
      name: e.name,
      swatch: isStar(e.m1[0]) ? '#a9c8ff' : isStar(e.m2[0]) ? '#ffd98a' : '#c9b6ff',
      meta: `${mass(e.m1[0])} + ${mass(e.m2[0])}`,
      title: tx`${kind(e)}, kütleler Güneş’in katı`,
      run: () => void this.open(e),
    });
    const known = Object.keys(NOTES).map((n) => this.list.find((e) => e.name === n)).filter((e) => !!e);
    return [
      { title: tx('Öne çıkanlar · Güneş kütlesi'), rows: known.map(row) },
      { title: tx('Nötron yıldızlı'), rows: this.list.filter((e) => isStar(e.m2[0]) && !known.includes(e)).map(row) },
      { title: tx('Kara delikler, yeniden eskiye'), rows: this.list.filter((e) => !isStar(e.m2[0]) && !known.includes(e)).map(row) },
    ];
  }

  searchItems(): SearchItem[] {
    if (!this.list.length) void this.ready().catch(() => undefined);
    const group = tx('Kütleçekim dalgaları');
    return this.list.map((e) => ({ id: `gw-${e.name}`, name: e.name, group, meta: `${mass(e.m1[0])} + ${mass(e.m2[0])}`, words: 'gravitational wave merger black hole ligo virgo kütleçekim dalgası kara delik birleşme çarpışma ses', quiet: !(e.name in NOTES), go: () => void this.open(e) }));
  }

  get currentId(): string | null {
    return this.on && `gw-${this.on.name}`;
  }

  async openId(id: string): Promise<boolean> {
    if (!id.startsWith('gw-')) return false;
    await this.ready().catch(() => undefined);
    const e = this.list.find((x) => `gw-${x.name}` === id);
    if (e) this.open(e);
    return !!e;
  }

  // ---- The scene -----------------------------------------------------------------------------

  private open(e: Merger): void {
    const { engine } = this;
    this.quiet();
    this.on = e;
    this.pair = { m1: e.m1[0], m2: e.m2[0], mf: e.mf?.[0], z: e.z };
    this.w = wave(this.pair);
    this.mark(`gw-${e.name}`);
    this.space ??= new MergerScene();
    this.build(e);
    // From where the two are START apart.
    const M = this.pair.m1 + this.pair.m2;
    const f0 = 1 / (Math.PI * M * SUN_S * START ** 1.5);
    this.lead = Math.max(timeLeft(this.w, Math.min(f0, this.w.fEnd * 0.6)) - timeLeft(this.w, this.w.fEnd), 60 * M * SUN_S);
    this.restart();
    // Neutron stars are far larger for their mass than holes.
    this.dist = (window.innerWidth < window.innerHeight ? 60 : 30) * (isStar(this.pair.m1) ? 1.35 : 1);
    if (!this.off) {
      this.last = performance.now();
      this.off = engine.onFrame(() => this.frame());
    }
    engine.setView(this.space.scene, this.space.camera);
    this.plot();
  }

  private restart(): void {
    this.t = -this.lead;
    this.phase = 0;
    this.hold = 0;
    this.playing = true;
  }

  /** The pair's own GM/c³ (s). */
  private get unit(): number {
    return (this.pair.m1 + this.pair.m2) * SUN_S;
  }

  private get tail(): number {
    return AFTER * this.unit;
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.on || !this.space) return;
    // The map takes the picture back when a flight of its own ends.
    if (this.engine.shown !== this.space.scene) this.engine.setView(this.space.scene, this.space.camera);
    // The last turns are the quickest: time runs slower towards them.
    const left = Math.max(0, -this.t) / this.lead;
    this.rate = ((this.lead + this.tail) / PLAY_S) * (0.35 + 1.5 * Math.sqrt(left));
    if (this.playing) {
      const end = this.tail;
      if (this.t >= end) {
        this.hold += dt;
        if (this.hold > REST_S) this.restart();
      } else {
        this.advance(Math.min(this.rate * dt, end - this.t));
      }
    }
    this.draw(dt);
  }

  /** To a share of the time shown. */
  private seek(k: number): void {
    this.restart();
    this.playing = false;
    this.advance(MathUtils.clamp(k, 0, 1) * (this.lead + this.tail));
  }

  private advance(step: number): void {
    // Fine enough that the last turns do not jump.
    const n = Math.max(1, Math.ceil(step / (0.5 * this.unit)));
    for (let i = 0; i < n; i++) {
      this.t += step / n;
      this.phase += 2 * Math.PI * at(this.w, this.t).f * (step / n);
    }
  }

  private draw(dt: number): void {
    const { space, w, pair, t, unit } = this;
    if (!space) return;
    const M = pair.m1 + pair.m2;
    const { f, a } = at(w, t);
    const km = M * SUN_KM;
    const share = [pair.m1 / M, pair.m2 / M] as const;
    // Once the spiral is over the two sink into one within a few GM/c³.
    const gone = t > 0 ? Math.exp(-t / (5 * unit)) : 1;
    const sep = (apart(pair, Math.min(f, w.fEnd)) / km) * gone;
    const orbit = this.phase / 2;
    const left = (2 * w.left) / M;
    const grow = 1 - gone;
    const size = (i: 0 | 1) => (w.radii[i] / km) * (1 - grow) + left * grow;
    const m = share.map((x) => x * (1 - grow) + (w.left / M / 2) * grow) as [number, number];
    const [c, s] = [Math.cos(orbit), Math.sin(orbit)];
    const later = at(w, t + unit).f;
    space.set(
      {
        a: new Vector4(c * sep * share[1], 0, s * sep * share[1], size(0)),
        b: new Vector4(-c * sep * share[0], 0, -s * sep * share[0], size(1)),
        masses: m,
        stars: [isStar(pair.m1) && grow < 0.6, isStar(pair.m2) && grow < 0.6],
        phase: this.phase,
        omega: 2 * Math.PI * f * unit,
        slope: Math.min(2 * Math.PI * (later - f) * unit, 0.004),
        strength: Math.min(1.4, 0.25 + a),
        reach: Math.min(80, (t + this.lead) / unit),
      },
      dt,
    );
    const narrow = window.innerWidth < 760;
    if (this.playing && !this.dragging) this.yaw += dt * 0.02;
    space.look(this.yaw, this.pitch, this.dist, narrow ? 0.07 : 0.06);
    this.write(f, a, sep * km);
  }

  // ---- Its page ------------------------------------------------------------------------------

  private build(e: Merger): void {
    this.el?.remove();
    const el = document.createElement('div');
    el.className = 'ship waves';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', e.name);
    const w = this.w;
    const date = new Date(`${e.t}Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const ago = lookbackGyr(e.z, H0, OMEGA_M);
    const gone = this.pair.m1 + this.pair.m2 - (e.mf?.[0] ?? NaN);
    const span = (r: Range) => `${mass(r[0])} <small>+${mass(r[2])} −${mass(r[1])}</small>`;
    const note = NOTES[e.name];
    el.innerHTML = `
      <header>
        <div><p class="panel-type">${esc(kind(e))}</p><h2>${esc(e.name)}</h2>
        <p data-say>${esc(tx`Dalga ${ago < 1 ? tx`${num(ago * 1000, 0)} milyon` : tx`${num(ago, 1)} milyar`} yıl yol aldı ve ${date} günü Dünya’dan geçti.`)}${note ? ` ${esc(note)}` : ''}</p>
        <p class="ship-end"><button type="button" class="pill" data-sound="1">${esc(tx('Dinle'))}</button><button type="button" class="pill" data-sound="${raise(w, e.z)}">${esc(tx`${raise(w, e.z)} kat tiz dinle`)}</button></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <aside><div><button type="button" class="pill" data-waves aria-pressed="${this.space?.waves ?? true}" title="${esc(tx('Uzayın gerildiği yerler mavi, sıkıştığı yerler turuncu'))}">${esc(tx('Dalgalar'))}</button><button type="button" class="pill" data-step="-1">${esc(tx('Önceki'))}</button><button type="button" class="pill" data-step="1">${esc(tx('Sonraki'))}</button></div></aside>
      <p class="wave-bar" aria-hidden="true"><i></i><span></span></p>
      <footer>
        <dl>
          <div><dt>${esc(tx('Kütleler, Güneş'))}</dt><dd>${span(e.m1)} · ${span(e.m2)}</dd></div>
          <div><dt>${esc(tx('Dalgaya dönüşen'))}</dt><dd>${gone > 0 ? esc(tx`${num(gone, 1)} Güneş kütlesi`) : '—'}</dd></div>
          <div><dt>${esc(tx('Aralarında'))}</dt><dd data-f="gap"></dd></div>
          <div><dt>${esc(tx('Buradaki perdesi'))}</dt><dd data-f="tone"></dd></div>
          <div><dt>${esc(tx('Görüntü'))}</dt><dd data-f="slow"></dd></div>
        </dl>
        <div class="show-dial wave-dial"><button type="button" class="btn-icon" data-play data-icon="pause" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><div class="wave-plot"><canvas aria-label="${esc(tx('Dalganın biçimi'))}" role="img"></canvas><i></i></div></div>
        <p>${esc(tx`Ölçülen uzaklık ${num(e.d[0])} megaparsek (+${num(e.d[2])} −${num(e.d[1])}); yol süresi bundan hesaplandı.`)} ${esc(tx('Kütleler ve uzaklık ölçüldü (LIGO, Virgo, KAGRA; GWOSC). Yörünge, dalga ve ses bu kütlelerden hesaplandı, sadeleştirilmiş bir modeldir; boyutlar ve ışığın bükülmesi gerçek oranda. Arkadaki gök bizim göğümüz, renkli dalgalar temsilî. Dönüş ekseni bilinmiyor.'))}${e.name.startsWith('GW170817') ? '' : ` ${esc(tx('Gökteki yönü ancak kabaca biliniyor, bu yüzden haritada yeri yok.'))}`}</p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private dragging = false;

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.dataset.sound) this.play(Number(b.dataset.sound), b);
      else if (b.hasAttribute('data-play')) this.toggle();
      else if (b.dataset.step) this.go(Number(b.dataset.step));
      else if (b.hasAttribute('data-waves') && this.space) {
        this.space.waves = !this.space.waves;
        b.setAttribute('aria-pressed', String(this.space.waves));
      }
    });
    // The wave is also the way through time.
    const plot = el.querySelector<HTMLElement>('.wave-plot')!;
    const seek = (ev: PointerEvent) => {
      const r = plot.getBoundingClientRect();
      this.seek((ev.clientX - r.left) / r.width);
    };
    plot.addEventListener('pointerdown', (ev) => {
      plot.setPointerCapture(ev.pointerId);
      seek(ev);
    });
    plot.addEventListener('pointermove', (ev) => {
      if (plot.hasPointerCapture(ev.pointerId)) seek(ev);
    });
    const fingers = new Map<number, { x: number; y: number }>();
    el.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button, .wave-plot')) return;
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      this.dragging = true;
      el.setPointerCapture(ev.pointerId);
    });
    el.addEventListener('pointermove', (ev) => {
      const was = fingers.get(ev.pointerId);
      if (!was) return;
      if (fingers.size === 2) {
        const o = [...fingers].find(([k]) => k !== ev.pointerId)![1];
        this.zoom(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        this.yaw += (ev.clientX - was.x) * 0.005;
        this.pitch = MathUtils.clamp(this.pitch + (ev.clientY - was.y) * 0.005, -1.5, 1.5);
      }
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    });
    const up = (ev: PointerEvent) => {
      fingers.delete(ev.pointerId);
      this.dragging = fingers.size > 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      this.zoom(Math.exp(ev.deltaY * 0.001));
    }, { passive: false });
    window.addEventListener('keydown', this.keys, true);
    window.addEventListener('resize', this.replot);
    // The page itself, not a button: the space bar plays.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  private zoom(k: number): void {
    this.dist = MathUtils.clamp(this.dist * k, 12, 90);
  }

  private toggle(): void {
    if (!this.playing && this.t >= this.tail) this.restart();
    else this.playing = !this.playing;
  }

  private go(by: number): void {
    if (!this.on) return;
    const i = this.list.indexOf(this.on);
    // The list runs from new to old: "next" is the one after it in time.
    this.open(this.list[(i - by + this.list.length) % this.list.length]);
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') this.go(e.key === 'ArrowRight' ? 1 : -1);
    else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button:focus-visible')) {
      e.preventDefault();
      this.toggle();
    } else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };

  private write(f: number, a: number, gapKm: number): void {
    const { el, t, lead, tail } = this;
    if (!el || !this.space) return;
    const set = (k: string, s: string) => {
      const d = el.querySelector(`[data-f="${k}"]`)!;
      if (d.textContent !== s) d.textContent = s;
    };
    const one = t > 12 * this.unit;
    set('gap', one ? tx('birleştiler') : tx`${num(Number(gapKm.toPrecision(2)))} km`);
    set('tone', a < 0.02 && t > 0 ? tx('sustu') : tx`${num(f / (1 + this.pair.z))} hertz`);
    set('slow', tx`${num(Number((1 / this.rate).toPrecision(1)))} kat yavaş`);
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const icon2 = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== icon2) pp.dataset.icon = icon2;
    el.querySelector<HTMLElement>('.wave-plot i')!.style.left = `${(((t + lead) / (lead + tail)) * 100).toFixed(2)}%`;
    // The bar: a round number of kilometres at the pair's distance.
    const km = (this.pair.m1 + this.pair.m2) * SUN_KM;
    const px = window.innerHeight / 2 / Math.tan((this.space.camera.fov * Math.PI) / 360) / this.dist / km;
    const want = 130 / px;
    const p = 10 ** Math.floor(Math.log10(want));
    const len = want / p >= 5 ? 5 * p : want / p >= 2 ? 2 * p : p;
    el.querySelector<HTMLElement>('.wave-bar i')!.style.width = `${(len * px).toFixed(1)}px`;
    const s = el.querySelector('.wave-bar span')!;
    const text = tx`${num(len)} km`;
    if (s.textContent !== text) s.textContent = text;
  }

  private readonly replot = () => this.plot();

  /** The wave over the time shown, as it reached the Earth. */
  private plot(): void {
    const cv = this.el?.querySelector('canvas');
    if (!cv) return;
    const dpr = window.devicePixelRatio;
    const [w, h] = [cv.clientWidth, cv.clientHeight];
    if (!w) return;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d')!;
    g.scale(dpr, dpr);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.stroke();
    const n = Math.max(6000, w * 6);
    const span = this.lead + this.tail;
    let ph = 0;
    g.strokeStyle = '#bcd9ff';
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const s = at(this.w, -this.lead + (i / n) * span);
      ph += (2 * Math.PI * s.f * span) / n;
      const y = h / 2 - s.a * Math.cos(ph) * h * 0.44;
      if (i) g.lineTo((i / n) * w, y);
      else g.moveTo(0, y);
    }
    g.stroke();
  }

  // ---- Its sound -----------------------------------------------------------------------------

  private play(pitch: number, b: HTMLElement): void {
    const again = b.hasAttribute('data-on');
    this.quiet();
    if (again) return;
    const { ctx, out } = audio();
    const s = samples(this.pair, ctx.sampleRate, 12, 24, pitch);
    const buffer = ctx.createBuffer(1, s.data.length, ctx.sampleRate);
    buffer.copyToChannel(s.data, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = 0.9;
    src.connect(g).connect(out);
    b.setAttribute('data-on', '');
    b.setAttribute('aria-pressed', 'true');
    src.onended = () => this.quiet(src);
    src.start(ctx.currentTime + 0.04);
    this.source = src;
    this.stopSound = () => {
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      src.stop(ctx.currentTime + 0.1);
    };
  }

  private source: AudioBufferSourceNode | null = null;

  private quiet(ended?: AudioBufferSourceNode): void {
    if (ended && ended !== this.source) return;
    if (!ended) this.stopSound?.();
    this.stopSound = null;
    this.source = null;
    this.el?.querySelectorAll('[data-sound]').forEach((b) => {
      b.removeAttribute('data-on');
      b.setAttribute('aria-pressed', 'false');
    });
  }

  close(): void {
    if (!this.on) return;
    this.quiet();
    this.on = null;
    this.off?.();
    this.off = null;
    window.removeEventListener('keydown', this.keys, true);
    window.removeEventListener('resize', this.replot);
    document.body.classList.remove('ship-on');
    this.el?.remove();
    this.el = null;
    this.mark(null);
    if (this.view.active) this.engine.setView(this.view.scene, this.view.camera);
  }
}

function kind(e: Merger): string {
  const [a, b] = [isStar(e.m1[0]), isStar(e.m2[0])];
  // Up to about three suns nobody can tell the two apart by mass alone.
  return a && b ? tx('İki nötron yıldızı') : b || e.m2[0] < 3 ? tx('Kara delik ve nötron yıldızı ya da hafif bir kara delik') : tx('İki kara delik');
}

/** Times to raise the pitch so that a small loudspeaker carries the end of the wave. */
const raise = (w: Wave, z: number): number => {
  const f = w.fRing / (1 + z);
  return f > 700 ? 2 : f > 300 ? 3 : f > 120 ? 5 : 8;
};
