import { MathUtils } from 'three';
import { HOLES, STOPS, type Hole } from '../../config/falls';
import type { Engine } from '../../core/Engine';
import { warm } from '../../core/warm';
import type { GalaxyView } from '../../galaxy/GalaxyView';
import { locale, tx } from '../../i18n/core.ts';
import { radiusWith, shadowShare, shiftOut, speedAt, SUN_KM, SUN_S, tide, timeLeft } from '../../physics/blackfall';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';
import { FallScene } from './FallScene';

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const sig = (x: number, n = 2) => x.toLocaleString(locale, { maximumSignificantDigits: n });
/** When each stop is reached (s of the picture), and the whole. */
const AT = STOPS.reduce<number[]>((a, q) => [...a, (a[a.length - 1] ?? 0) + q.s], []);
const ALL_S = AT[AT.length - 1];
/** From the horizon on one's clock runs evenly: for Sgr A* as fast as the picture. */
const HORIZON = STOPS.findIndex((q) => q.r === 2);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = () => window.innerWidth < 760;

/** Own time left (GM/c³) `s` seconds into the picture: smooth through the stops, even within the horizon. */
function leftAt(s: number): number {
  const T = STOPS.map((q) => timeLeft(q.r));
  let i = 0;
  while (i < AT.length - 2 && s >= AT[i + 1]) i++;
  const w = AT[i + 1] - AT[i];
  const k = MathUtils.clamp((s - AT[i]) / w, 0, 1);
  if (i >= HORIZON) return MathUtils.lerp(T[i], T[i + 1], k);
  const y = T.map(Math.log);
  const run = (j: number) => (y[j + 1] - y[j]) / (AT[j + 1] - AT[j]);
  const slope = (j: number) => (j === 0 ? run(0) : j === HORIZON ? (T[j + 1] - T[j]) / (AT[j + 1] - AT[j]) / T[j] : 2 / (1 / run(j - 1) + 1 / run(j)));
  const [m0, m1] = [slope(i) * w, slope(i + 1) * w];
  const [k2, k3] = [k * k, k * k * k];
  return Math.exp(y[i] * (2 * k3 - 3 * k2 + 1) + m0 * (k3 - 2 * k2 + k) + y[i + 1] * (3 * k2 - 2 * k3) + m1 * (k3 - k2));
}

/** A span of time in words. */
function span(s: number): string {
  if (s < 1e-3) return tx`${sig(s * 1e6)} mikrosaniye`;
  if (s < 1) return tx`${sig(s * 1000)} milisaniye`;
  if (s < 99.5) return tx`${num(s, s < 10 ? 1 : 0)} saniye`;
  if (s < 5970) return tx`${num(s / 60, s < 600 ? 1 : 0)} dakika`;
  if (s < 356_000) return tx`${num(s / 3600, s < 36_000 ? 1 : 0)} saat`;
  return tx`${num(s / 86_400)} gün`;
}

/** "Kara deliğe düşüş": what one falling sees, outside and inside the horizon, by Schwarzschild's equations. */
export class FallShow {
  private space: FallScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: Hole | null = null;
  private stop = -1;
  private token = 0;
  /** Seconds into the picture. */
  private s = 0;
  private way: { from: number; to: number; at: number; dur: number } | null = null;
  private playing = false;
  private last = 0;
  private pitch = 0;
  private fov = 60;
  /** Opened wider or closer by hand. */
  private near = 1;
  private hand = { yaw: 0, pitch: 0 };
  private was = 0;
  private mark: (id: string | null) => void = () => undefined;

  constructor(private readonly engine: Engine, private readonly view: GalaxyView, private readonly notice: (text: string) => void) {
    view.onActiveChange((on) => {
      if (!on) this.close();
    });
  }

  attach(mark: (id: string | null) => void): void {
    this.mark = mark;
  }

  readonly section: DrillSection = {
    id: 'falls',
    title: tx('Kara deliğe düşüş'),
    count: HOLES.length,
    hint: tx('Ufkun içine kadar düş: gökyüzü bükülür, sıkışır, maviye kayar (Q)'),
    fill: () => [{ rows: HOLES.map((h) => ({ id: `fall-${h.id}`, name: h.name, swatch: h.swatch, words: h.words, run: () => void this.start(h) })) }],
    has: (id) => id.startsWith('fall-'),
  };

  searchItems(): SearchItem[] {
    const group = tx('Kara deliğe düşüş');
    return HOLES.map((h, i) => ({ id: `fall-${h.id}`, name: tx`${h.name}: içine düşüş`, group, words: `${h.words} fall horizon olay ufku kara deliğe düşüş`, quiet: i > 0, go: () => void this.start(h) }));
  }

  get currentId(): string | null {
    return this.on && `fall-${this.on.id}`;
  }

  openId(id: string): boolean {
    const h = HOLES.find((o) => `fall-${o.id}` === id);
    if (h) void this.start(h);
    return !!h;
  }

  toggle(): void {
    if (this.on) this.close();
    else void this.start(HOLES[0]);
  }

  // ---- On and off ------------------------------------------------------------------------------

  private async start(h: Hole): Promise<void> {
    const { engine } = this;
    if (!engine.renderer.extensions.get('EXT_color_buffer_float')) {
      this.notice(tx('Bu ekran kartı bükülen ışığı hesaplayamıyor.'));
      return;
    }
    const token = ++this.token;
    if (!this.on) (alone(this), this.build());
    this.on = h;
    engine.rig.active = false;
    this.mark(`fall-${h.id}`);
    this.playing = false;
    this.way = null;
    this.stop = -1;
    this.space ??= new FallScene(engine.renderer);
    const { space } = this;
    this.el!.toggleAttribute('data-loading', true);
    try {
      await space.enter(h);
    } catch {
      if (token !== this.token) return;
      this.close();
      this.notice(tx('Gökyüzü yüklenemedi.'));
      return;
    }
    if (token !== this.token) return;
    this.s = 0;
    this.near = 1;
    this.hand = { yaw: 0, pitch: 0 };
    this.card(h);
    await Promise.race([warm(space.scene), new Promise((r) => setTimeout(r, 8000))]);
    if (token !== this.token) return;
    this.el!.toggleAttribute('data-loading', false);
    engine.postfx.dissolve.start(900, 1);
    this.last = performance.now();
    this.paint();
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
    if (engine.shown === this.space?.scene) {
      engine.postfx.dissolve.start(700, 1);
      engine.setView(this.view.scene, this.view.camera);
    }
    this.space?.dispose();
    this.space = null;
  }

  // ---- Each frame --------------------------------------------------------------------------------

  private width(): number {
    return MathUtils.clamp(this.fov * this.near, 14, 110);
  }
  /** The hole stands right of the words, above the figures. */
  private aside(): number {
    return phone() ? 0 : 0.14;
  }
  private lift(): number {
    return phone() ? 0.28 : 0.17;
  }

  private paint(): void {
    const { s } = this;
    let i = 0;
    while (i < AT.length - 2 && s >= AT[i + 1]) i++;
    const k = MathUtils.smoothstep((s - AT[i]) / (AT[i + 1] - AT[i]), 0, 1);
    this.pitch = MathUtils.lerp(STOPS[i].look, STOPS[i + 1].look, k);
    this.fov = MathUtils.lerp(STOPS[i].fov, STOPS[i + 1].fov, k) * (phone() ? 1 + 0.75 * (1 - Math.min(1, s / 40)) : 1);
    const left = leftAt(s);
    this.space!.paint(radiusWith(left), timeLeft(STOPS[0].r) - left, this.hand.yaw, this.pitch + this.hand.pitch, this.width(), this.lift(), this.aside(), 1);
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { space, engine, on: h } = this;
    if (!h || !space || space.hole !== h) return;
    if (engine.shown !== space.scene) engine.setView(space.scene, space.camera);
    const from = this.s;
    if (this.way) {
      const k = Math.min(1, (now - this.way.at) / 1000 / this.way.dur);
      this.s = MathUtils.lerp(this.way.from, this.way.to, k * k * (3 - 2 * k));
      if (k >= 1) this.way = null;
    } else if (this.playing) {
      this.s = Math.min(ALL_S, this.s + dt);
      if (this.s >= ALL_S) this.playing = false;
    }
    // How much faster than one's own clock the picture runs.
    const gone = (leftAt(Math.max(0, this.s - 0.05)) - leftAt(Math.min(ALL_S, this.s + 0.05))) * h.suns * SUN_S;
    this.was = this.s === from && !this.playing ? 0 : gone / (Math.min(ALL_S, this.s + 0.05) - Math.max(0, this.s - 0.05));
    this.paint();
    this.write(h);
  }

  // ---- Its page ------------------------------------------------------------------------------------

  private build(): void {
    const el = document.createElement('div');
    el.className = 'ship sunlife sunsets dives falls';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', tx('Kara deliğe düşüş'));
    const field = (k: string, t: string) => `<div><dt>${esc(t)}</dt><dd data-f="${k}"></dd></div>`;
    const share = Array.from({ length: 201 }, (_, i) => shadowShare(radiusWith(leftAt((i / 200) * ALL_S))));
    el.innerHTML = `
      <header>
        <div><p class="panel-type"></p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <footer>
        <nav class="gb-worlds" aria-label="${esc(tx('Kara delikler'))}">${HOLES.map((h) => `<button type="button" data-world="${h.id}"><i style="background:${h.swatch}"></i>${esc(h.name)}</button>`).join('')}</nav>
        <div class="deep-now"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-alt></b><span data-period></span></p></div>
        <div class="deep-chart">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path class="line" d="M${share.map((v, i) => `${i * 5} ${(96 - v * 172).toFixed(1)}`).join('L')}"/></svg>
          <span class="deep-deg">${esc(tx('Gölgenin göğü kaplayan payı: en çok yarısı'))}</span>
          <div class="deep-marks">${STOPS.map((q, i) => `<button type="button" data-stop="${i}" style="left:${((AT[i] / ALL_S) * 100).toFixed(2)}%" title="${esc(q.name || tx('Uzaktan'))}" aria-label="${esc(q.name || tx('Uzaktan'))}" tabindex="-1"></button>`).join('')}</div>
          <i class="deep-head"></i>
          <input type="range" min="0" max="1000" step="1" aria-label="${esc(tx('Düşüşün neresinde'))}">
        </div>
        <dl>${field('t', tx('Sona kalan süre'))}${field('v', tx('Düşüş hızı'))}${field('g', tx('Baş ile ayak arasındaki çekim farkı'))}${field('s', tx('Gölgenin kapladığı gök'))}${field('o', tx('Dışarıdan bakan seni'))}</dl>
        <p data-src></p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private card(h: Hole): void {
    const el = this.el!;
    const mass = h.suns >= 1e9 ? tx`${num(h.suns / 1e9, 1)} milyar Güneş` : h.suns >= 1e6 ? tx`${num(h.suns / 1e6, 1)} milyon Güneş` : tx`${num(h.suns)} Güneş`;
    el.querySelector('.panel-type')!.textContent = `${tx('Kara deliğe düşüş')} · ${h.name} · ${mass}`;
    el.querySelector('[data-src]')!.textContent = `${h.source} ${tx('Işık, dönmeyen bir kara deliğin denklemiyle (Schwarzschild) her yöne geriye izlenir; bükülme, sapma ve renk kayması gerçektir, parlaklık göze göre ayarlanır.')} ${tx('Kestirim')}: ${h.guess}.`;
    for (const b of el.querySelectorAll<HTMLElement>('[data-world]')) {
      const on = b.dataset.world === h.id;
      b.toggleAttribute('data-on', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    this.arrive(0);
  }

  private arrive(i: number): void {
    if (this.stop === i) return;
    this.stop = i;
    const el = this.el!;
    const h = this.on!;
    const q = STOPS[i];
    el.querySelector('h2')!.textContent = i ? q.name : h.name;
    el.querySelector('[data-say]')!.textContent = i ? '' : h.lead;
    el.querySelector('[data-more]')!.textContent = q.text || (i === HORIZON ? h.horizon : h.end);
    for (const b of el.querySelectorAll<HTMLElement>('[data-stop]')) b.toggleAttribute('data-on', Number(b.dataset.stop) === i);
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.hasAttribute('data-play')) this.play();
      else if (b.dataset.world) void this.start(HOLES.find((d) => d.id === b.dataset.world)!);
      else if (b.dataset.stop) this.go(Number(b.dataset.stop));
    });
    el.querySelector('input')!.addEventListener('input', (ev) => {
      this.playing = false;
      this.way = null;
      this.s = (Number((ev.target as HTMLInputElement).value) / 1000) * ALL_S;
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
        const k = this.width() / window.innerHeight;
        this.hand.yaw -= (ev.clientX - was.x) * k;
        this.hand.pitch = MathUtils.clamp(this.hand.pitch + (ev.clientY - was.y) * k, -85 - this.pitch, 175 - this.pitch);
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
    const was = this.width();
    this.near = MathUtils.clamp(this.near * k, 14 / this.fov, 110 / this.fov);
    if (!at) return;
    const [W, H] = [window.innerWidth, window.innerHeight];
    const gone = (was - this.width()) / H;
    this.hand.yaw += (at.clientX - W * (0.5 + this.aside() / 2)) * gone;
    this.hand.pitch = MathUtils.clamp(this.hand.pitch - (at.clientY - H * (0.5 - this.lift() / 2)) * gone, -85 - this.pitch, 175 - this.pitch);
  }

  private go(i: number): void {
    const to = AT[i];
    this.playing = false;
    this.hand = { yaw: 0, pitch: 0 };
    this.way = { from: this.s, to, at: performance.now(), dur: calm() ? 0.01 : MathUtils.clamp(Math.abs(to - this.s) * 0.4, 1.6, 8) };
  }

  private play(): void {
    this.way = null;
    if (this.playing) this.playing = false;
    else {
      if (this.s >= ALL_S - 0.05) this.s = 0;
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
      const at = this.way ? AT.indexOf(this.way.to) : Math.max(0, this.stop);
      const i = at + (e.key === 'ArrowRight' ? 1 : -1);
      if (STOPS[i]) this.go(i);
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

  private write(h: Hole): void {
    const { el, s } = this;
    if (!el) return;
    const text = (q: string, t: string) => {
      const o = el.querySelector(q)!;
      if (o.textContent !== t) o.textContent = t;
    };
    let i = 0;
    while (i < AT.length - 1 && s >= AT[i + 1] - 0.6) i++;
    this.arrive(i);
    const left = leftAt(s);
    const r = radiusWith(left);
    const km = r * h.suns * SUN_KM;
    const far = km >= 1e9 ? tx`${num(km / 1e9, 1)} milyar km` : km >= 1e6 ? tx`${num(km / 1e6, km < 1e7 ? 1 : 0)} milyon km` : tx`${sig(km)} km`;
    text('[data-alt]', tx`Merkeze ${far}`);
    const pace = this.was;
    const how = pace === 0 ? '' : pace > 1.15 ? tx` · görüntü ${sig(pace)} kat hızlı` : pace < 0.87 ? tx` · görüntü ${sig(1 / pace)} kat yavaş` : tx(' · gerçek hızında');
    text('[data-period]', `${r > 2.02 ? tx`ufkun ${num(r / 2, 1)} katı` : r > 1.98 ? tx('tam ufukta') : tx('ufkun içinde')}${how}`);
    text('[data-f="t"]', span(left * h.suns * SUN_S));
    const v = speedAt(r);
    text('[data-f="v"]', v > 0.985 && v < 1.03 ? tx('ışık hızında, uzayla birlikte') : v < 1 ? tx`ışık hızının ${num(v, 2)} katı` : tx`ışığın ${num(v, 1)} katı, uzayla birlikte`);
    const g = tide(r, h.suns);
    text('[data-f="g"]', g < 1e-6 ? tx('yok denecek kadar az') : g < 0.01 ? tx`ağırlığının ${sig(g, 1)} katı` : g < 5 ? tx`ağırlığının ${sig(g)} katı` : tx`ağırlığının ${g < 1e6 ? sig(g) : g < 1e9 ? tx`${sig(g / 1e6)} milyon` : tx`${sig(g / 1e9)} milyar`} katı: dayanılmaz`);
    text('[data-f="s"]', locale.startsWith('tr') ? `%${num(shadowShare(r) * 100, 1)}` : `${num(shadowShare(r) * 100, 1)}%`);
    const o = shiftOut(r);
    text('[data-f="o"]', o <= 0.003 ? tx('göremez: ışığın çıkamıyor') : o > 0.62 ? tx('biraz kızarmış görür') : o > 0.25 ? tx('kıpkızıl ve yavaşlamış görür') : tx('sönerken, donmuş gibi görür'));
    el.querySelector<HTMLElement>('.deep-head')!.style.left = `${((s / ALL_S) * 100).toFixed(2)}%`;
    const input = el.querySelector('input')!;
    if (document.activeElement !== input || this.playing || this.way) input.value = String(Math.round((s / ALL_S) * 1000));
    input.setAttribute('aria-valuetext', el.querySelector('[data-alt]')!.textContent!);
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
  }
}
