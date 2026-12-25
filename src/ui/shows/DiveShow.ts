import { MathUtils } from 'three';
import type { Sun } from '../../bodies/Sun';
import { DIVES, type Dive } from '../../config/dives';
import type { Engine } from '../../core/Engine';
import { warm } from '../../core/warm';
import { locale, tx } from '../../i18n/core.ts';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';
import { DiveScene } from './DiveScene';

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const sig = (x: number, n = 2) => x.toLocaleString(locale, { maximumSignificantDigits: n });
/** Between two stops (s). */
const STEP_S = 13;
/** Sunlight above the Earth's air (lux). */
const LUX = 133_000;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = () => window.innerWidth < 760;

/** "Dalış": the fall of real probes through Jupiter, Venus and Titan, with the Earth beside them. */
export class DiveShow {
  private space: DiveScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: Dive | null = null;
  private stop = -1;
  private token = 0;
  /** How far down, 0 … 1; each stop an even step. */
  private s = 0;
  private way: { from: number; to: number; at: number; dur: number } | null = null;
  private playing = false;
  private last = 0;
  private yaw = 0;
  private pitch = 0;
  private fov = 62;
  /** Turned by hand: the look prescribed by the stops rests. */
  private hand = { yaw: 0, pitch: 0 };
  private wasPaused = false;

  constructor(
    private readonly engine: Engine,
    private readonly sun: Sun,
    private readonly mark: (id: string | null) => void,
    private readonly notice: (text: string) => void,
  ) {}

  readonly section: DrillSection = {
    id: 'dives',
    title: tx('Dalış'),
    count: DIVES.length,
    hint: tx('Gerçek sondaların yolundan Jüpiter’e, Venüs’e ve Titan’a iniş (Q)'),
    fill: () => [
      { title: tx('Sondaların indiği dünyalar'), rows: DIVES.slice(0, 3).map((d) => this.row(d)) },
      { title: tx('Karşılaştırmak için'), rows: DIVES.slice(3).map((d) => this.row(d)) },
    ],
    has: (id) => id.startsWith('dv:'),
  };

  private row(d: Dive) {
    return { id: `dv:${d.id}`, name: d.name, swatch: d.swatch, words: d.words, run: () => void this.start(d) };
  }

  searchItems(): SearchItem[] {
    const group = tx('Dalış');
    return DIVES.map((d) => ({ id: `dv:${d.id}`, name: tx`${d.name}: dalış`, group, words: d.words, quiet: true, go: () => void this.start(d) }));
  }

  get currentId(): string | null {
    return this.on && `dv-${this.on.id}`;
  }

  get currentTitle(): string | null {
    return this.on && tx`${this.on.name}: dalış`;
  }

  open(id: string): boolean {
    const d = DIVES.find((o) => `dv-${o.id}` === id);
    if (d) void this.start(d);
    return !!d;
  }

  toggle(): void {
    if (this.on) this.close();
    else void this.start(DIVES[0]);
  }

  // ---- On and off ------------------------------------------------------------------------------

  private async start(d: Dive): Promise<void> {
    const { engine } = this;
    if (!DiveScene.able(engine.renderer)) {
      this.notice(tx('Bu ekran kartı göğün ışığını hesaplayamıyor.'));
      return;
    }
    const token = ++this.token;
    const first = !this.on;
    this.on = d;
    if (first) {
      alone(this);
    this.build();
      this.wasPaused = engine.time.paused;
      engine.time.paused = true;
      engine.rig.active = false;
    }
    this.mark(`dv:${d.id}`);
    this.playing = false;
    this.way = null;
    this.stop = -1;
    this.space ??= new DiveScene(engine.renderer);
    const { space } = this;
    this.el!.toggleAttribute('data-loading', true);
    await space.enter(d);
    if (token !== this.token) return;
    this.s = 0;
    this.hand = { yaw: 0, pitch: 0 };
    this.yaw = -30;
    this.pitch = d.stops[0].look ?? 0;
    this.fov = phone() ? 70 : 62;
    this.card(d);
    await Promise.race([warm(space.scene), new Promise((r) => setTimeout(r, 8000))]);
    if (token !== this.token) return;
    this.el!.toggleAttribute('data-loading', false);
    engine.postfx.dissolve.start(900, 1);
    engine.postfx.setFlareSource(null);
    this.last = performance.now();
    this.paint(0);
    engine.setView(space.scene, space.camera);
    this.off ??= engine.onFrame(() => this.frame());
    this.playing = !calm();
  }

  close(): void {
    if (!this.on) return;
    this.token++;
    this.on = null;
    this.way = null;
    this.playing = false;
    this.off?.();
    this.off = null;
    window.removeEventListener('keydown', this.keys, true);
    document.body.classList.remove('ship-on');
    this.el?.remove();
    this.el = null;
    this.mark(null);
    const { engine } = this;
    engine.time.paused = this.wasPaused;
    if (engine.shown === this.space?.scene) {
      engine.postfx.dissolve.start(700, 1);
      engine.setView();
      engine.postfx.setFlareSource(this.sun);
    }
    engine.rig.active = true;
    this.space?.rest();
  }

  // ---- Each frame --------------------------------------------------------------------------------

  /** The height at a share of the way; near the ground it closes in on it, never through. */
  private height(s: number): number {
    const { stops } = this.on!;
    const x = MathUtils.clamp(s, 0, 1) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    const k = x - i;
    const [a, b] = [stops[i].h, stops[i + 1].h];
    const land = b < 0.02 && b > 0;
    if (land) return b + (a - b) * (1 - k) ** 3.2;
    // Smooth through the stops: the slope there is the mean of both sides, never turning back.
    const slope = (j: number) => (j <= 0 || j >= stops.length - 1 ? (j <= 0 ? stops[1].h - stops[0].h : stops[j].h - stops[j - 1].h) : -2 / (1 / (stops[j - 1].h - stops[j].h) + 1 / (stops[j].h - stops[j + 1].h)));
    const m1 = i + 1 < stops.length - 1 && stops[i + 2].h > 0 && stops[i + 2].h < 0.02 ? -3.2 * (b - stops[i + 2].h) : slope(i + 1);
    const m0 = slope(i);
    const cap = 3 * (a - b);
    const [p0, p1] = [Math.max(-cap, m0), Math.max(-cap, m1)];
    const [k2, k3] = [k * k, k * k * k];
    return a * (2 * k3 - 3 * k2 + 1) + p0 * (k3 - 2 * k2 + k) + b * (3 * k2 - 2 * k3) + p1 * (k3 - k2);
  }

  private lookAt(s: number): number {
    const { stops } = this.on!;
    const x = MathUtils.clamp(s, 0, 1) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    return MathUtils.lerp(stops[i].look ?? 0, stops[i + 1].look ?? 0, MathUtils.smoothstep(x - i, 0, 1));
  }

  private paint(dt: number): void {
    const d = this.on!;
    const h = this.height(this.s);
    const t = this.space!.time;
    // Hung under a parachute one swings a little; on the ground nothing moves.
    const swing = calm() ? 0 : MathUtils.smoothstep(h, d.ground ? 0.002 : -1e4, d.ground ? 0.6 : -9e3);
    const yaw = this.yaw + this.hand.yaw + swing * (1.6 * Math.sin(t * 0.31) + t * 0.25);
    const pitch = MathUtils.clamp(this.pitch + this.hand.pitch + swing * 0.8 * Math.sin(t * 0.83 + 1), -88, 88);
    this.space!.paint(h, yaw, pitch, swing * 1.5 * Math.sin(t * 0.67), this.fov, phone() ? 0.3 : 0.16, dt, calm());
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { space, engine, on: d } = this;
    if (!d || !space || space.dive !== d) return;
    if (engine.shown !== space.scene) engine.setView(space.scene, space.camera);
    if (this.way) {
      const k = Math.min(1, (now - this.way.at) / 1000 / this.way.dur);
      this.s = MathUtils.lerp(this.way.from, this.way.to, k * k * (3 - 2 * k));
      if (k >= 1) this.way = null;
    } else if (this.playing) {
      this.s = Math.min(1, this.s + dt / (STEP_S * (d.stops.length - 1)));
      if (this.s >= 1) this.playing = false;
    }
    this.pitch = this.lookAt(this.s);
    this.paint(dt);
    this.write(d);
  }

  // ---- Its page ------------------------------------------------------------------------------------

  private build(): void {
    const el = document.createElement('div');
    el.className = 'ship sunlife sunsets dives';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    const field = (k: string, t: string) => `<div><dt>${esc(t)}</dt><dd data-f="${k}"></dd></div>`;
    el.innerHTML = `
      <header>
        <div><p class="panel-type"></p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <footer>
        <nav class="gb-worlds" aria-label="${esc(tx('Dünyalar'))}">${DIVES.map((d) => `<button type="button" data-world="${d.id}"><i style="background:${d.swatch}"></i>${esc(d.name)}</button>`).join('')}</nav>
        <div class="deep-now"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-alt></b><span data-period></span></p></div>
        <div class="deep-chart">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path class="line"/></svg>
          <span class="deep-deg" data-scale></span>
          <div class="deep-marks"></div>
          <i class="deep-head"></i>
          <input type="range" min="0" max="1000" step="1" aria-label="${esc(tx('Yükseklik'))}">
        </div>
        <dl>${field('p', tx('Basınç'))}${field('t', tx('Sıcaklık'))}${field('v', tx('Düşüş hızı'))}${field('l', tx('Gün ışığı'))}${field('c', tx('Paraşütten bu yana'))}</dl>
        <p data-src></p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  /** The page for another world. */
  private card(d: Dive): void {
    const el = this.el!;
    const text = (q: string, t: string) => (el.querySelector(q)!.textContent = t);
    el.setAttribute('aria-label', d.title);
    text('.panel-type', `${tx('Dalış')} · ${d.name} · ${d.probe}`);
    text('[data-src]', `${d.source} ${tx('Hız, ağırlığın havanın direncine denk geldiği hızdır; ışık, sekiz dalga boyunda bulutların ve gazın içinden hesaplanır. Parlaklık göz alışmış gibi ayarlanır.')} ${tx('Kestirim')}: ${d.guess}.`);
    const n = d.stops.length - 1;
    const T = Array.from({ length: 201 }, (_, i) => this.space!.kelvin(this.height(i / 200)) - 273.15);
    const [lo, hi] = [Math.min(...T), Math.max(...T)];
    el.querySelector('.line')!.setAttribute('d', `M${T.map((v, i) => `${i * 5} ${(94 - ((v - lo) / (hi - lo)) * 84).toFixed(1)}`).join('L')}`);
    text('[data-scale]', tx`Sıcaklık, ${num(lo)} ile ${num(hi)} °C arası`);
    // Where the curve begins high, its caption stands under it.
    el.querySelector('[data-scale]')!.toggleAttribute('data-low', T[0] > (lo + hi) / 2);
    el.querySelector('.deep-marks')!.innerHTML = d.stops.map((s, i) => `<button type="button" data-stop="${i}" style="left:${((i / n) * 100).toFixed(2)}%" title="${esc(s.name)}" aria-label="${esc(s.name)}" tabindex="-1"></button>`).join('');
    for (const b of el.querySelectorAll<HTMLElement>('[data-world]')) {
      const on = b.dataset.world === d.id;
      b.toggleAttribute('data-on', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    this.clock = [];
    this.arrive(0);
  }

  private arrive(i: number): void {
    if (this.stop === i) return;
    this.stop = i;
    const el = this.el!;
    const d = this.on!;
    const s = d.stops[i];
    el.querySelector('h2')!.textContent = i ? s.name : d.title;
    el.querySelector('[data-say]')!.textContent = i ? '' : d.lead;
    el.querySelector('[data-more]')!.textContent = s.text;
    for (const b of el.querySelectorAll<HTMLElement>('[data-stop]')) b.toggleAttribute('data-on', Number(b.dataset.stop) === i);
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.hasAttribute('data-play')) this.play();
      else if (b.dataset.world) void this.start(DIVES.find((d) => d.id === b.dataset.world)!);
      else if (b.dataset.stop) this.go(Number(b.dataset.stop));
    });
    el.querySelector('input')!.addEventListener('input', (ev) => {
      this.playing = false;
      this.way = null;
      this.s = Number((ev.target as HTMLInputElement).value) / 1000;
    });
    const fingers = new Map<number, { x: number; y: number }>();
    el.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button, input, footer')) return;
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      el.setPointerCapture(ev.pointerId);
    });
    el.addEventListener('pointermove', (ev) => {
      const was = fingers.get(ev.pointerId);
      if (!was) return;
      if (fingers.size === 2) {
        const o = [...fingers].find(([k]) => k !== ev.pointerId)![1];
        this.scale(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        const k = this.fov / window.innerHeight;
        this.hand.yaw -= (ev.clientX - was.x) * k;
        this.hand.pitch = MathUtils.clamp(this.hand.pitch + (ev.clientY - was.y) * k, -80 - this.pitch, 85 - this.pitch);
      }
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    });
    const up = (ev: PointerEvent) => void fingers.delete(ev.pointerId);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (ev) => {
      if ((ev.target as HTMLElement).closest('footer')) return;
      ev.preventDefault();
      this.scale(Math.exp(ev.deltaY * 0.001), ev);
    }, { passive: false });
    window.addEventListener('keydown', this.keys, true);
    // The page itself, not a button: the space bar plays.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  /** Nearer or farther; what is under the pointer stays under it. */
  private scale(k: number, at?: { clientX: number; clientY: number }): void {
    const was = this.fov;
    this.fov = MathUtils.clamp(was * k, 14, 88);
    if (!at) return;
    const [W, H] = [window.innerWidth, window.innerHeight];
    const gone = (was - this.fov) / H;
    this.hand.yaw += ((at.clientX - W / 2) * gone) / Math.max(0.3, Math.cos(((this.pitch + this.hand.pitch) * Math.PI) / 180));
    this.hand.pitch = MathUtils.clamp(this.hand.pitch - (at.clientY - H * (0.5 - (phone() ? 0.3 : 0.16) / 2)) * gone, -80 - this.pitch, 85 - this.pitch);
  }

  private go(i: number): void {
    const to = i / (this.on!.stops.length - 1);
    this.playing = false;
    this.hand = { yaw: 0, pitch: 0 };
    this.way = { from: this.s, to, at: performance.now(), dur: calm() ? 0.01 : MathUtils.clamp(Math.abs(to - this.s) * 26, 1.6, 9) };
  }

  private play(): void {
    this.way = null;
    if (this.playing) this.playing = false;
    else {
      if (this.s >= 0.999) this.s = 0;
      this.playing = true;
    }
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const slider = (e.target as HTMLElement).matches?.('input');
    e.stopImmediatePropagation();
    if (e.key === 'Escape' || e.code === 'KeyQ') this.close();
    else if (!slider && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && this.on) {
      // Pressed again on the way: on from where that leads.
      const at = this.way ? Math.round(this.way.to * (this.on.stops.length - 1)) : Math.max(0, this.stop);
      const i = at + (e.key === 'ArrowRight' ? 1 : -1);
      if (this.on.stops[i]) this.go(i);
    } else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button:focus-visible')) {
      e.preventDefault();
      this.play();
    } else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]), input')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };

  /** Seconds since the parachute at each hundredth of the way. */
  private clock: number[] = [];
  private since(s: number): number {
    if (!this.clock.length) {
      let t = 0;
      let was = this.height(0);
      const { chute } = this.on!;
      for (let i = 0; i <= 2000; i++) {
        const h = this.height(i / 2000);
        if (was <= chute) t += ((was - h) * 1000) / this.space!.read((was + h) / 2).speed;
        this.clock.push(t);
        was = h;
      }
    }
    return this.clock[Math.round(MathUtils.clamp(s, 0, 1) * 2000)];
  }

  private write(d: Dive): void {
    const { el, s } = this;
    if (!el) return;
    const text = (q: string, t: string) => {
      const o = el.querySelector(q)!;
      if (o.textContent !== t) o.textContent = t;
    };
    const h = this.height(s);
    const n = d.stops.length - 1;
    // The nearer stop's story; one that tells of the ground waits until that is near.
    let near = Math.round(s * n);
    while (near > 0 && d.ground && d.stops[near].h < 2 && h > d.stops[near].h * 4) near--;
    this.arrive(near);
    const landed = d.ground > 0 && s >= 0.9995;
    const a = Math.abs(h);
    const km = a < 0.0015 ? tx('1 metre') : a < 1 ? tx`${num(a * 1000)} metre` : tx`${num(a, a < 10 ? 1 : 0)} kilometre`;
    text('[data-alt]', landed ? (d.ground === 3 ? tx('Deniz yüzeyi') : tx('Yerde')) : d.ground ? (h > 0 ? tx`${km} yukarıda` : km) : h >= 0 ? tx`${km} yukarıda` : tx`${km} aşağıda`);
    text('[data-period]', d.zero === tx('1 bar düzeyi') ? tx('1 bar düzeyine göre') : '');
    const r = this.space!.read(h);
    text('[data-f="p"]', r.bar >= 0.01 ? tx`${sig(r.bar, r.bar >= 10 ? 2 : 2)} bar` : tx`${sig(r.bar * 1000)} milibar`);
    text('[data-f="t"]', `${num(r.kelvin - 273.15)} °C`);
    text('[data-f="v"]', landed ? '0' : h > d.chute ? tx('henüz fren yapıyor') : tx`≈ ${num(r.speed * 3.6)} km/sa`);
    const lux = r.light * LUX;
    text('[data-f="l"]', lux >= 1 ? tx`≈ ${sig(lux)} lüks` : lux >= 0.01 ? tx`≈ ${sig(lux, 1)} lüks` : tx('zifiri karanlık'));
    const m = this.since(s) / 60;
    text('[data-f="c"]', h > d.chute ? '–' : m < 60 ? tx`≈ ${num(m)} dakika` : tx`≈ ${num(Math.floor(m / 60))} saat ${num(Math.round(m % 60))} dakika`);
    el.querySelector<HTMLElement>('.deep-head')!.style.left = `${(s * 100).toFixed(2)}%`;
    const input = el.querySelector('input')!;
    if (document.activeElement !== input || this.playing || this.way) input.value = String(Math.round(s * 1000));
    input.setAttribute('aria-valuetext', el.querySelector('[data-alt]')!.textContent!);
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
  }
}
