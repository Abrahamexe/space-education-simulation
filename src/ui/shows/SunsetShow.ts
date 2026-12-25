import { MathUtils, type Vector3 } from 'three';
import type { Sun } from '../../bodies/Sun';
import { SUNSETS, type SunsetWorld } from '../../config/sunsets';
import type { Engine } from '../../core/Engine';
import type { Loader } from '../../core/Loader';
import { warm } from '../../core/warm';
import { locale, tx } from '../../i18n/core.ts';
import { settingTime, widthOf } from '../../physics/skies';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';
import { SunsetScene } from './SunsetScene';

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const sig = (x: number, n = 2) => x.toLocaleString(locale, { maximumSignificantDigits: n });
/** From the first height to the last (s). */
const PLAY_S = 46;
/** The Sun's width from the Earth (degrees). */
const OURS = 0.533;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = () => window.innerWidth < 760;

/** "Başka göklerde günbatımı": the Sun, or another star, going down on ten worlds; the colours come out of each one's air. */
export class SunsetShow {
  private space: SunsetScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: SunsetWorld | null = null;
  private token = 0;
  /** The star's height (degrees). */
  private alt = 2;
  private way: { from: number; to: number; at: number; dur: number } | null = null;
  private playing = false;
  private last = 0;
  private yaw = 0;
  private pitch = 5;
  private fov = 55;
  private wasPaused = false;
  private readonly names: { el: HTMLElement; name: string }[] = [];

  constructor(
    private readonly engine: Engine,
    private readonly loader: Loader,
    private readonly sun: Sun,
    private readonly mark: (id: string | null) => void,
    private readonly notice: (text: string) => void,
  ) {}

  readonly section: DrillSection = {
    id: 'sunsets',
    title: tx('Başka göklerde günbatımı'),
    hint: tx('On dünyada günbatımı; göğün rengi o dünyanın havasından hesaplanır (C)'),
    live: true,
    count: SUNSETS.length,
    fill: () => [
      { title: tx('Güneş’in batışı'), rows: SUNSETS.filter((w) => w.stars[0].name === SUNSETS[0].stars[0].name).map((w) => this.row(w)) },
      { title: tx('Başka yıldızların batışı'), rows: SUNSETS.filter((w) => w.stars[0].name !== SUNSETS[0].stars[0].name).map((w) => this.row(w)) },
    ],
    has: (id) => id.startsWith('gb:'),
  };

  private row(w: SunsetWorld) {
    return { id: `gb:${w.id}`, name: w.name, swatch: w.swatch, words: w.words, run: () => void this.start(w) };
  }

  searchItems(): SearchItem[] {
    const group = tx('Başka göklerde günbatımı');
    return SUNSETS.map((w) => ({ id: `gb:${w.id}`, name: tx`${w.name}: günbatımı`, group, words: `sunset sunrise sky atmosphere gün batımı doğumu gök atmosfer ${w.name} ${w.words ?? ''}`, quiet: true, go: () => void this.start(w) }));
  }

  get currentId(): string | null {
    return this.on && `gb-${this.on.id}`;
  }

  get currentTitle(): string | null {
    return this.on && tx`${this.on.name}: günbatımı`;
  }

  open(id: string): boolean {
    const w = SUNSETS.find((o) => `gb-${o.id}` === id);
    if (w) void this.start(w);
    return !!w;
  }

  toggle(): void {
    if (this.on) this.close();
    else void this.start(SUNSETS.find((w) => w.id === 'mars')!);
  }

  // ---- On and off ------------------------------------------------------------------------------

  private async start(w: SunsetWorld): Promise<void> {
    const { engine } = this;
    if (!SunsetScene.able(engine.renderer)) {
      this.notice(tx('Bu ekran kartı göğün ışığını hesaplayamıyor.'));
      return;
    }
    const token = ++this.token;
    const first = !this.on;
    this.on = w;
    if (first) {
      alone(this);
    this.build();
      this.wasPaused = engine.time.paused;
      engine.time.paused = true;
      engine.rig.active = false;
    }
    this.mark(`gb:${w.id}`);
    this.playing = false;
    this.way = null;
    this.card(w);
    this.el!.toggleAttribute('data-loading', true);
    this.space ??= new SunsetScene(engine.renderer, this.loader);
    const { space } = this;
    try {
      await space.enter(w);
    } catch {
      if (token !== this.token) return;
      this.notice(tx('Bu dünyanın yeri yüklenemedi.'));
      if (first) this.close();
      return;
    }
    if (token !== this.token || !this.on) return;
    this.alt = MathUtils.lerp(w.start, w.from, 0.35);
    this.fov = w.fov * (phone() ? 1.18 : 1);
    this.pitch = w.look[1] - space.dip(w);
    this.yaw = (space.west(w) * 180) / Math.PI + w.look[0] * (phone() ? 0.35 : 1);
    space.settle(this.alt);
    if (first) await Promise.race([warm(space.scene), new Promise((r) => setTimeout(r, 2500))]);
    if (token !== this.token || !this.on) return;
    this.el!.toggleAttribute('data-loading', false);
    engine.postfx.dissolve.start(900, 1);
    engine.postfx.setFlareSource(null);
    this.last = performance.now();
    this.paint(0);
    engine.setView(space.scene, space.camera);
    this.off ??= engine.onFrame(() => this.frame());
    this.way = { from: this.alt, to: w.start, at: performance.now(), dur: calm() ? 0.01 : 5 };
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
    this.names.length = 0;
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

  private paint(dt: number): void {
    this.space!.paint(this.alt, this.yaw, this.pitch, this.fov, phone() ? 0.36 : 0.13, dt);
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { space, engine, on: w } = this;
    if (!w || !space?.world) return;
    if (engine.shown !== space.scene) engine.setView(space.scene, space.camera);
    if (space.world === w) {
      if (this.way) {
        const k = Math.min(1, (now - this.way.at) / 1000 / this.way.dur);
        this.alt = MathUtils.lerp(this.way.from, this.way.to, k * k * (3 - 2 * k));
        if (k >= 1) this.way = null;
      } else if (this.playing) {
        // Slower while the light changes fastest, about the horizon.
        const slow = 0.42 + 0.9 * MathUtils.smoothstep(Math.abs(this.alt + 0.8), 1, 9);
        this.alt = Math.max(w.to, this.alt - (dt * (w.from - w.to) * slow) / (PLAY_S * 0.72));
        if (this.alt <= w.to) this.playing = false;
      }
    }
    this.paint(dt);
    this.name();
    this.write(w);
  }

  private name(): void {
    const box = this.el!.querySelector<HTMLElement>('.sl-names')!;
    const { seen } = this.space!;
    if (this.names.length !== seen.length || this.names.some((n, i) => n.name !== seen[i].name)) {
      box.replaceChildren();
      this.names.length = 0;
      for (const s of seen) {
        const el = document.createElement('span');
        el.textContent = s.name;
        box.append(el);
        this.names.push({ el, name: s.name });
      }
    }
    const floor = window.innerHeight - this.el!.querySelector('footer')!.getBoundingClientRect().height - 26;
    const head = this.el!.querySelector('header')!.getBoundingClientRect();
    const hidden = this.on!.id === 'titan';
    const placed: { x: number; y: number }[] = [];
    const dip = this.space!.dip(this.on!);
    seen.forEach((s, i) => {
      const { el } = this.names[i];
      const q = this.space!.project(s.at as Vector3);
      const px = ((s.wide / this.fov) * window.innerHeight) / 2;
      const x = q ? q.x + px * 0.72 + 12 : 0;
      const y = q ? q.y - px * 0.72 - 14 : 0;
      const show = !!q && !hidden && !(i === 0 && this.alt < (this.on!.ridge ?? -90)) && s.at.y > -Math.sin(((s.wide / 2 + dip) * Math.PI) / 180) && y > 20 && y < floor && x > 8 && x + el.offsetWidth + 12 < window.innerWidth && !(y < head.bottom && (x < 480 || phone())) && !placed.some((o) => Math.abs(o.y - y) < 16 && Math.abs(o.x - x) < 110);
      if (show) {
        placed.push({ x, y });
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
      el.toggleAttribute('data-show', show);
    });
  }

  // ---- Its page ------------------------------------------------------------------------------------

  private build(): void {
    const el = document.createElement('div');
    el.className = 'ship sunlife sunsets';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    const field = (k: string, t: string) => `<div><dt>${esc(t)}</dt><dd data-f="${k}"></dd></div>`;
    el.innerHTML = `
      <div class="sl-names" aria-hidden="true"></div>
      <header>
        <div><p class="panel-type"></p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <footer>
        <nav class="gb-worlds" aria-label="${esc(tx('Dünyalar'))}">${SUNSETS.map((w) => `<button type="button" data-world="${w.id}"><i style="background:${w.swatch}"></i>${esc(w.name)}</button>`).join('')}</nav>
        <div class="gb-time"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-alt></b><span data-phase></span></p>
          <div class="gb-line"><i class="gb-horizon"></i><input type="range" min="0" max="1000" step="1" aria-label="${esc(tx('Güneş’in yüksekliği'))}"></div></div>
        <dl>${field('w', tx('Görünen genişlik'))}${field('s', tx('Batış süresi'))}${field('l', tx('Gelen ışık'))}${field('a', tx('Hava'))}${field('p', tx('Yerdeki basınç'))}</dl>
        <p data-src></p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private card(w: SunsetWorld): void {
    const el = this.el!;
    const text = (q: string, t: string) => (el.querySelector(q)!.textContent = t);
    el.setAttribute('aria-label', w.title);
    text('.panel-type', `${tx('Başka göklerde günbatımı')} · ${w.place}`);
    text('h2', w.title);
    text('[data-say]', w.lead);
    text('[data-more]', w.text);
    const s = w.stars[0];
    const wide = widthOf(s.radius, s.au);
    const k = wide / OURS;
    text('[data-f="w"]', Math.abs(k - 1) < 0.02 ? `${num(wide, 2)}°` : k > 1 ? tx`${sig(wide)}°, bizdekinin ${num(k, 1)} katı` : tx`${sig(wide)}°, bizdekinden ${sig(1 / k)} kat dar`);
    const t = w.day && settingTime(wide, w.day, w.lat, w.dec);
    text('[data-f="s"]', !t ? tx('batmaz') : (w.dayGuessed ? '≈ ' : '') + (t < 90 ? tx`${num(t)} saniye` : tx`${num(t / 60, t < 600 ? 1 : 0)} dakika`));
    text('[data-f="l"]', w.light === 1 ? tx('Dünya’daki kadar') : w.light > 1 ? tx`Dünya’dakinin ${num(w.light)} katı` : tx`Dünya’dakinden ${sig(1 / w.light)} kat az`);
    text('[data-f="a"]', w.gas?.of ?? tx('yok'));
    text('[data-f="p"]', !w.gas ? '0' : w.gas.bar >= 0.05 ? tx`${num(w.gas.bar, 1)} bar` : w.gas.bar >= 1e-3 ? tx`${num(w.gas.bar * 1000, 1)} milibar` : tx`${num(w.gas.bar * 1e6)} mikrobar`);
    text('[data-src]', `${tx('Göğün ve ışığın rengi, havanın gazı, tozu ve yıldızın ışığından sekiz dalga boyunda hesaplanır; parlaklık göz alışmış gibi ayarlanır.')} ${w.source}${w.guess ? ` ${tx('Kestirim')}: ${w.guess}.` : ''}`);
    for (const b of el.querySelectorAll<HTMLElement>('[data-world]')) {
      const on = b.dataset.world === w.id;
      b.toggleAttribute('data-on', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    const f = (w.from / (w.from - w.to)) * 100;
    el.querySelector<HTMLElement>('.gb-horizon')!.style.left = `${f.toFixed(2)}%`;
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.hasAttribute('data-play')) this.play();
      else if (b.dataset.world) void this.start(SUNSETS.find((w) => w.id === b.dataset.world)!);
    });
    el.querySelector('input')!.addEventListener('input', (ev) => {
      this.playing = false;
      this.way = null;
      const w = this.on!;
      this.alt = MathUtils.lerp(w.from, w.to, Number((ev.target as HTMLInputElement).value) / 1000);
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
        this.yaw -= (ev.clientX - was.x) * k;
        this.pitch = MathUtils.clamp(this.pitch + (ev.clientY - was.y) * k, -20, 72);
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
    this.fov = MathUtils.clamp(was * k, 8, 82);
    if (!at) return;
    const [W, H] = [window.innerWidth, window.innerHeight];
    const gone = (was - this.fov) / H;
    this.yaw += ((at.clientX - W / 2) * gone) / Math.cos((this.pitch * Math.PI) / 180);
    this.pitch = MathUtils.clamp(this.pitch - (at.clientY - H * (0.5 - (phone() ? 0.36 : 0.13) / 2)) * gone, -20, 72);
  }

  private play(): void {
    const w = this.on;
    if (!w) return;
    this.way = null;
    if (this.playing) this.playing = false;
    else {
      if (this.alt <= w.to + 0.05) this.alt = w.from;
      this.playing = true;
    }
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const slider = (e.target as HTMLElement).matches?.('input');
    e.stopImmediatePropagation();
    if (e.key === 'Escape' || e.code === 'KeyC') this.close();
    else if (!slider && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && this.on) {
      const i = SUNSETS.indexOf(this.on) + (e.key === 'ArrowRight' ? 1 : -1);
      if (SUNSETS[i]) void this.start(SUNSETS[i]);
    } else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button:focus-visible')) {
      e.preventDefault();
      this.play();
    } else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button, input')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };

  private phase(w: SunsetWorld): string {
    const half = widthOf(w.stars[0].radius, w.stars[0].au) / 2;
    const { alt } = this;
    if (w.ridge && alt < w.ridge && alt > -half) return tx('tepelerin ardında');
    if (alt > half) return w.id === 'titan' ? tx('sis içinde gündüz') : tx('gündüz');
    if (alt > -half) return w.day === null ? tx('ufukta') : tx('batıyor');
    if (w.stars[1] && alt > w.stars[1].after!) return tx('ikinci Güneş gökte');
    return !w.gas ? tx('gece') : tx('alacakaranlık');
  }

  private write(w: SunsetWorld): void {
    const { el, alt } = this;
    if (!el) return;
    const text = (q: string, t: string) => {
      const d = el.querySelector(q)!;
      if (d.textContent !== t) d.textContent = t;
    };
    const a = Math.abs(alt) < 0.05 ? 0 : alt;
    text('[data-alt]', a >= 0 ? tx`Ufkun ${num(a, 1)}° üstünde` : tx`Ufkun ${num(-a, 1)}° altında`);
    text('[data-phase]', this.phase(w));
    const input = el.querySelector('input')!;
    const v = Math.round(((w.from - alt) / (w.from - w.to)) * 1000);
    if (document.activeElement !== input || this.playing || this.way) input.value = String(v);
    input.setAttribute('aria-valuetext', el.querySelector('[data-alt]')!.textContent!);
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
  }
}
