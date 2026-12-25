import { MathUtils, Vector3 } from 'three';
import { FIRST_T, LIGHT_STOPS, type LightStop } from '../../config/firstlight';
import type { Engine } from '../../core/Engine';
import { warm } from '../../core/warm';
import { locale, tx } from '../../i18n/core.ts';
import { NOW_GYR, sizeAt, T0 } from '../../physics/earlyUniverse';
import { FirstLightScene } from '../../universe/shows/FirstLightScene';
import type { UniverseView } from '../../universe/UniverseView';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const sig = (x: number, n = 2) => num(Number(x.toPrecision(n)), 3);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => t * t * (3 - 2 * t);
/** The whole line takes this long (s). */
const PLAY_S = 75;
const [L0, L1] = [Math.log10(FIRST_T), Math.log10(NOW_GYR)];
const shareOf = (gyr: number) => (Math.log10(gyr) - L0) / (L1 - L0);
const ageOf = (s: number) => 10 ** (L0 + (L1 - L0) * s);
/** The years marked under the line. */
const TICKS: [number, string][] = [
  [1e-4, tx('100 bin yıl')],
  [1e-3, tx('1 milyon yıl')],
  [1e-2, tx('10 milyon yıl')],
  [0.1, tx('100 milyon yıl')],
  [1, tx('1 milyar yıl')],
];

/** "İlk ışık": from the glowing fog after the Big Bang through the first stars to today's cosmic web. */
export class FirstLightShow {
  private space: FirstLightScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: LightStop | null = null;
  /** The call that opened it last: an older one, still waiting, gives way. */
  private turn = 0;
  private s = 0;
  private way: { from: number; to: number; at: number; dur: number } | null = null;
  private playing = false;
  private last = 0;
  private yaw = 0.4;
  private pitch = 0.22;
  private zoom = 1;
  private dragging = false;
  private mark: (id: string | null) => void = () => undefined;

  constructor(private readonly engine: Engine, private readonly view: UniverseView) {}

  attach(mark: (id: string | null) => void): void {
    this.mark = mark;
  }

  readonly section: DrillSection = {
    id: 'firstlight',
    title: tx('İlk ışık'),
    hint: tx('Parlayan sisten ilk yıldızlara ve bugünkü kozmik ağa'),
    count: LIGHT_STOPS.length,
    fill: () => [{ title: tx('Baştan sona'), rows: LIGHT_STOPS.map((e) => ({ id: `il-${e.id}`, name: e.title, swatch: '#ffb47a', words: e.words, run: () => void this.open(e) })) }],
    has: (id) => id.startsWith('il-'),
  };

  searchItems(): SearchItem[] {
    const group = tx('İlk ışık');
    return LIGHT_STOPS.map((e) => ({ id: `il-${e.id}`, name: e.title, group, words: `ilk ışık first light early universe big bang erken evren ${e.words}`, quiet: true, go: () => void this.open(e) }));
  }

  get currentId(): string | null {
    return this.on && `il-${this.on.id}`;
  }

  openId(id: string): boolean {
    const e = LIGHT_STOPS.find((o) => `il-${o.id}` === id);
    if (e) void this.open(e);
    return !!e;
  }

  // ---- On and off --------------------------------------------------------------------------------

  private async open(e: LightStop): Promise<void> {
    const turn = ++this.turn;
    if (!this.space) {
      const space = (this.space = new FirstLightScene(window.innerWidth < 760));
      await Promise.race([warm(space.scene), new Promise((r) => setTimeout(r, 3000))]);
      if (turn !== this.turn) return;
    }
    const { engine, space } = this;
    const to = shareOf(e.t);
    if (!this.on) {
      this.s = Math.max(0, to - 0.04);
      this.yaw = 0.4;
      this.pitch = 0.22;
      this.zoom = 1;
      alone(this);
      this.build();
      this.last = performance.now();
      this.off = engine.onFrame(() => this.frame());
      engine.rig.active = false;
      this.arrive(e);
      engine.postfx.dissolve.start(900, 1);
      this.frame();
      engine.setView(space.scene, space.camera);
    } else this.arrive(e);
    this.way = { from: this.s, to, at: performance.now(), dur: calm() ? 0.01 : MathUtils.clamp(1.6 + Math.abs(to - this.s) * 9, 1.6, 7) };
    // Opened at its beginning it tells itself.
    this.playing = e === LIGHT_STOPS[0] && !calm();
  }

  private arrive(e: LightStop): void {
    this.on = e;
    this.mark(`il-${e.id}`);
    const { el } = this;
    if (!el) return;
    el.setAttribute('aria-label', e.title);
    el.querySelector('h2')!.textContent = e.title;
    el.querySelector('[data-say]')!.textContent = e.lead;
    el.querySelector('[data-more]')!.textContent = e.text;
    for (const b of el.querySelectorAll<HTMLElement>('[data-stop]')) b.toggleAttribute('data-on', b.dataset.stop === e.id);
  }

  close(): void {
    this.turn++;
    const { engine, space } = this;
    if (this.on) {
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
      if (engine.shown === space?.scene) {
        engine.postfx.dissolve.start(700, 1);
        engine.setView(this.view.scene, this.view.camera);
      }
    }
    // Its memory goes back to the graphics card.
    space?.dispose();
    this.space = null;
  }

  // ---- Each frame --------------------------------------------------------------------------------

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { space, engine } = this;
    if (!this.on || !space) return;
    if (this.off && engine.shown !== space.scene) engine.setView(space.scene, space.camera);
    if (this.way) {
      const k = Math.min(1, (now - this.way.at) / 1000 / this.way.dur);
      this.s = this.way.from + (this.way.to - this.way.from) * ease(k);
      if (k >= 1) this.way = null;
    } else if (this.playing && (space.web.ready || this.s < 0.2)) {
      const was = this.s;
      this.s = Math.min(1, this.s + dt / PLAY_S);
      if (this.s >= 1) this.playing = false;
      const e = LIGHT_STOPS.find((o) => shareOf(o.t) > was && shareOf(o.t) <= this.s);
      if (e) this.arrive(e);
    }
    const gyr = ageOf(this.s);
    if (!this.dragging && !calm()) this.yaw += dt * 0.022;
    // Within the matter while it is young; a step back to see the web whole.
    const far = MathUtils.lerp(62, 92, MathUtils.smoothstep(this.s, 0.55, 1)) * this.zoom;
    const eye = new Vector3(Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw)).multiplyScalar(far);
    space.look(eye, 0.2);
    space.set(gyr, dt, engine.renderer);
    this.write(gyr);
  }

  // ---- Its page ----------------------------------------------------------------------------------

  private build(): void {
    const el = document.createElement('div');
    el.className = 'ship sunlife firstlight';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    const field = (k: string, t: string) => `<div><dt>${esc(t)}</dt><dd data-f="${k}"></dd></div>`;
    // The sky's heat along the line, tenfold steps from 2 K to 10 000 K.
    const curve = Array.from({ length: 101 }, (_, i) => `${i * 10} ${(100 - ((Math.log10(T0 / sizeAt(ageOf(i / 100))) - 0.3) / 3.7) * 100).toFixed(1)}`).join('L');
    const ends = [...TICKS.slice(1).map(([t]) => shareOf(t)), 1];
    el.innerHTML = `
      <header>
        <div><p class="panel-type">${esc(tx('İlk ışık'))}</p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <aside></aside>
      <footer>
        <div class="deep-now"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-age></b><span data-period></span></p></div>
        <div class="deep-chart">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path class="line" d="M${curve}"/></svg>
          <span class="deep-deg" data-low>${esc(tx('Evrenin sıcaklığı; her adım on kat'))}</span>
          <div class="deep-marks">${LIGHT_STOPS.map((e) => `<button type="button" data-stop="${e.id}" style="left:${(shareOf(e.t) * 100).toFixed(2)}%" title="${esc(e.title)}" aria-label="${esc(e.title)}" tabindex="-1"></button>`).join('')}</div>
          <i class="deep-head"></i>
          <input type="range" min="0" max="1000" step="1" aria-label="${esc(tx('Evrenin yaşı'))}">
        </div>
        <div class="deep-periods" aria-hidden="true">${TICKS.map(([t, name], i) => `<span style="flex:${((ends[i] - shareOf(t)) * 100).toFixed(1)}"><i>${esc(name)}</i></span>`).join('')}</div>
        <dl>${field('T', tx('Evrenin sıcaklığı'))}${field('a', tx('Evrenin boyu, bugüne göre'))}${field('z', tx('Kırmızıya kayma'))}${field('w', tx('Görülen parça o zaman'))}</dl>
        <p>${esc(tx('Yaş, boy ve sıcaklık Planck 2018 ölçümlerinden hesaplanır (ΛCDM). Görülen parça genişlemeyle birlikte büyür, burada hep aynı boyda çizilir. Maddenin akışı Zeldoviç yaklaşımıyla hesaplanır, gerçek galaksilerin haritası değildir; ilk milyar yılda yoğunluk farkları büyütülerek gösterilir. Sisin dokusu, ilk yıldızların yeri ve sayısı ile kabarcıklar çizimdir.'))}</p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.hasAttribute('data-play')) this.play();
      else if (b.dataset.stop) this.visit(LIGHT_STOPS.find((e) => e.id === b.dataset.stop)!);
    });
    const input = el.querySelector('input')!;
    input.addEventListener('input', () => {
      this.playing = false;
      this.way = null;
      this.s = Number(input.value) / 1000;
      const near = LIGHT_STOPS.reduce((a, e) => (Math.abs(shareOf(e.t) - this.s) < Math.abs(shareOf(a.t) - this.s) ? e : a));
      if (near !== this.on) this.arrive(near);
    });
    const fingers = new Map<number, { x: number; y: number }>();
    const scale = (k: number) => (this.zoom = MathUtils.clamp(this.zoom * k, 0.25, 2.6));
    el.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button, input, footer')) return;
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      this.dragging = true;
      el.setPointerCapture(ev.pointerId);
    });
    el.addEventListener('pointermove', (ev) => {
      const was = fingers.get(ev.pointerId);
      if (!was) return;
      if (fingers.size === 2) {
        const o = [...fingers].find(([k]) => k !== ev.pointerId)![1];
        scale(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        this.yaw -= (ev.clientX - was.x) * 0.004;
        this.pitch = MathUtils.clamp(this.pitch + (ev.clientY - was.y) * 0.004, -1.5, 1.5);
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
      if ((ev.target as HTMLElement).closest('footer')) return;
      ev.preventDefault();
      scale(Math.exp(ev.deltaY * 0.001));
    }, { passive: false });
    window.addEventListener('keydown', this.keys, true);
    // The page itself, not a button: the space bar plays.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  /** To a stop, and stay there. */
  private visit(e: LightStop): void {
    void this.open(e);
    this.playing = false;
  }

  private play(): void {
    if (!this.playing && this.s >= 0.999) {
      this.s = 0;
      this.way = null;
      this.arrive(LIGHT_STOPS[0]);
    }
    this.playing = !this.playing;
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el || e.ctrlKey || e.metaKey || e.altKey) return;
    const slider = (e.target as HTMLElement).matches?.('input');
    e.stopImmediatePropagation();
    if (e.key === 'Escape') this.close();
    else if (!slider && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && this.on) {
      const next = LIGHT_STOPS[LIGHT_STOPS.indexOf(this.on) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (next) this.visit(next);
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

  private write(gyr: number): void {
    const { el, space } = this;
    if (!el || !space || !this.on) return;
    const text = (q: string, t: string) => {
      const d = el.querySelector(q)!;
      if (d.textContent !== t) d.textContent = t;
    };
    const a = sizeAt(gyr);
    text('[data-age]', gyr >= 1 ? tx`${num(gyr, 1)} milyar yaşında` : gyr >= 1e-3 ? tx`${sig(gyr * 1e3)} milyon yaşında` : tx`${sig(gyr * 1e6)} bin yaşında`);
    text('[data-period]', !space.web.ready && this.s > 0.2 ? tx('hesaplanıyor…') : this.on.title);
    text('[data-f="T"]', `${sig(T0 / a, T0 / a < 100 ? 2 : 3)} K`);
    text('[data-f="a"]', a > 0.95 ? '1' : `1/${sig(1 / a)}`);
    text('[data-f="z"]', `z = ${sig(Math.max(0, 1 / a - 1))}`);
    // 200 Mpc across today.
    const w = 652 * a;
    text('[data-f="w"]', w >= 1 ? tx`${sig(w)} milyon ışık yılı` : tx`${sig(w * 1000)} bin ışık yılı`);
    el.querySelector<HTMLElement>('.deep-head')!.style.left = `${(this.s * 100).toFixed(3)}%`;
    const input = el.querySelector('input')!;
    if (document.activeElement !== input || this.playing || this.way) input.value = String(Math.round(this.s * 1000));
    input.setAttribute('aria-valuetext', el.querySelector('[data-age]')!.textContent!);
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
  }
}
