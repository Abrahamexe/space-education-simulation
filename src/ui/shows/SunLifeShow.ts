import { MathUtils, Vector3 } from 'three';
import { SUN_PARTS, SUN_STOPS, type SunStop, type SunView } from '../../config/sunlife';
import type { Sun } from '../../bodies/Sun';
import type { Engine } from '../../core/Engine';
import { warm } from '../../core/warm';
import { locale, tx } from '../../i18n/core.ts';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';
import { EARTH_AU, SUN_AU, SunLifeScene, type SunState } from './SunLifeScene';

interface Data {
  now: number;
  parts: [string, number][];
  /** Age (yr), mass, log light, log temperature, log radius (Suns). */
  rows: [number, number, number, number, number][];
}

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const sig = (x: number, n = 2) => num(Number(x.toPrecision(n)), 3);
/** The whole life takes this long (s). */
const PLAY_S = 100;
const VIEWS: [SunView, string][] = [
  ['orbits', tx('Yörüngeler')],
  ['sun', tx('Güneş')],
  ['earth', tx('Dünya’dan')],
  ['nebula', tx('Savrulan gaz')],
];
/** The curve's scale: log of the radius in Suns. */
const [LOW, HIGH] = [-2, 2.8];
const TAKES = ['mercury', 'venus', 'earth'];
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => t * t * (3 - 2 * t);

/** "Güneş'in ömrü": twelve billion years of the Sun, from a shrinking ball of gas to a white dwarf, with the worlds round it. */
export class SunLifeShow {
  private data: Data | null = null;
  private loading: Promise<void> | null = null;
  private space: SunLifeScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: SunStop | null = null;
  /** Where each world is taken (share of the line). */
  private readonly takenAt = new Map<string, number>();
  private s = 0;
  private way: { from: number; to: number; at: number; dur: number } | null = null;
  private playing = false;
  private last = 0;
  /** What was asked for, and what can be shown of it at this age. */
  private chosen: SunView = 'orbits';
  private view: SunView = 'orbits';
  private half = 1.9;
  /** The camera round what is looked at: turned, raised, and by how much nearer than the view's own distance. */
  private yaw = 0.6;
  private pitch = 0.62;
  private zoom = 1;
  private dist = 5;
  private dragging = false;
  private readonly labels: { el: HTMLElement; at: () => Vector3 | null }[] = [];
  private wasPaused = false;

  constructor(
    private readonly engine: Engine,
    /** The lens flare's source outside this scene. */
    private readonly sun: Sun,
    private readonly mark: (id: string | null) => void,
    private readonly notice: (text: string) => void,
  ) {}

  readonly section: DrillSection = {
    id: 'sunlife',
    title: tx('Güneş’in ömrü'),
    hint: tx('Doğumundan beyaz cüceye 11,5 milyar yıl (X)'),
    live: true,
    count: SUN_STOPS.length,
    fill: () => [
      {
        title: tx('Baştan sona'),
        rows: SUN_STOPS.map((e) => ({ id: `sl:${e.id}`, name: e.title, swatch: '#ffc27a', words: e.words, run: () => void this.start(e) })),
      },
    ],
    has: (id) => id.startsWith('sl:'),
  };

  searchItems(): SearchItem[] {
    const group = tx('Güneş’in ömrü');
    return SUN_STOPS.map((e) => ({ id: `sl:${e.id}`, name: e.title, group, words: `sun life death future red giant evolution güneş gelecek ölüm yaşam yıldız evrimi ${e.words ?? ''}`, quiet: true, go: () => void this.start(e) }));
  }

  get currentId(): string | null {
    return this.on && `sl-${this.on.id}`;
  }

  get currentTitle(): string | null {
    return this.on?.title ?? null;
  }

  open(id: string): boolean {
    const e = SUN_STOPS.find((o) => `sl-${o.id}` === id);
    if (e) void this.start(e);
    return !!e;
  }

  toggle(): void {
    if (this.on) this.close();
    else void this.start(SUN_STOPS[2]);
  }

  private ready(): Promise<void> {
    return (this.loading ??= fetch(`${import.meta.env.BASE_URL}data/sunlife.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} sunlife.json`);
        return r.json() as Promise<Data>;
      })
      .then((d) => {
        this.data = d;
        const n = d.rows.length - 1;
        for (const [id, a] of [['mercury', 0.3871], ['venus', 0.7233], ['earth', 1]] as const) this.takenAt.set(id, d.rows.findIndex((r) => 10 ** r[4] * SUN_AU >= a / r[1]) / n);
      })
      .catch((e) => {
        this.loading = null;
        throw e;
      }));
  }

  private shareOf(e: SunStop): number {
    if (e.at !== undefined) return e.at;
    const { rows } = this.data!;
    const i = Math.max(1, rows.findIndex((r) => r[0] >= e.age!));
    return (i - 1 + (e.age! - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0])) / (rows.length - 1);
  }

  private state(s: number): SunState {
    const { rows } = this.data!;
    const x = MathUtils.clamp(s, 0, 1) * (rows.length - 1);
    const i = Math.min(rows.length - 2, Math.floor(x));
    const v = rows[i].map((q, k) => q + (rows[i + 1][k] - q) * (x - i));
    return { age: v[0], mass: v[1], light: 10 ** v[2], temp: 10 ** v[3], radius: 10 ** v[4] * SUN_AU };
  }

  // ---- On and off ------------------------------------------------------------------------------

  private async start(e: SunStop): Promise<void> {
    try {
      await this.ready();
    } catch {
      this.notice(tx('Yıldız modeli yüklenemedi.'));
      return;
    }
    if (!this.space) {
      // Every surface compiled before the first picture, so that none holds a frame up later; no longer than this.
      this.space = new SunLifeScene();
      await Promise.race([warm(this.space.scene), new Promise((r) => setTimeout(r, 3000))]);
    }
    const { space } = this;
    const first = !this.on;
    const to = this.shareOf(e);
    if (first) {
      this.s = Math.max(0, to - 0.025);
      alone(this);
    this.build();
      this.wasPaused = this.engine.time.paused;
      this.engine.time.paused = true;
      this.engine.rig.active = false;
      this.last = performance.now();
      this.off = this.engine.onFrame(() => this.frame());
    }
    this.playing = false;
    this.arrive(e);
    this.look(e.view);
    if (e.half) this.half = e.half;
    this.way = { from: this.s, to, at: performance.now(), dur: calm() ? 0.01 : MathUtils.clamp(1.8 + Math.abs(to - this.s) * 9, 1.8, 7) };
    if (first) {
      this.dist = this.wantDist(this.state(this.s)) * 1.6;
      this.engine.postfx.dissolve.start(900, 1);
      this.engine.postfx.setFlareSource(null);
      this.engine.setView(space.scene, space.camera);
    }
  }

  private arrive(e: SunStop): void {
    this.on = e;
    this.mark(`sl:${e.id}`);
    const { el } = this;
    if (!el) return;
    el.setAttribute('aria-label', e.title);
    el.querySelector('h2')!.textContent = e.title;
    el.querySelector('[data-say]')!.textContent = e.lead;
    el.querySelector('[data-more]')!.textContent = e.text;
    for (const b of el.querySelectorAll<HTMLElement>('[data-stop]')) b.toggleAttribute('data-on', b.dataset.stop === e.id);
  }

  private look(v: SunView): void {
    this.chosen = v;
    this.zoom = 1;
  }

  /** Another view takes over: the camera starts from its own place. */
  private turnTo(v: SunView): void {
    if (this.settled) this.engine.postfx.dissolve.start(700, 1);
    this.view = v;
    this.zoom = 1;
    this.jump = true;
    [this.yaw, this.pitch] = v === 'earth' ? [0, 0] : v === 'sun' ? [this.yaw, 0.12] : v === 'nebula' ? [0.5, 0.2] : [this.yaw, 0.62];
  }

  /** A picture of this show has been drawn: another view melts into it. */
  private settled = false;
  /** The next frame starts from the new view's own distance. */
  private jump = false;

  close(): void {
    if (!this.on) return;
    this.on = null;
    this.settled = false;
    this.way = null;
    this.playing = false;
    this.off?.();
    this.off = null;
    window.removeEventListener('keydown', this.keys, true);
    document.body.classList.remove('ship-on');
    this.el?.remove();
    this.el = null;
    this.labels.length = 0;
    this.mark(null);
    const { engine } = this;
    engine.time.paused = this.wasPaused;
    if (engine.shown === this.space?.scene) {
      engine.postfx.dissolve.start(700, 1);
      engine.setView();
      engine.postfx.setFlareSource(this.sun);
      engine.rig.active = true;
    }
  }

  // ---- Each frame --------------------------------------------------------------------------------

  private wantDist(st: SunState): number {
    const narrow = Math.max(1, window.innerHeight / window.innerWidth);
    const t = Math.tan(MathUtils.degToRad(19));
    if (this.view === 'orbits') return (this.half / t) * 1.05 * (narrow > 1 ? Math.min(narrow, 2) * 0.86 : 1);
    if (this.view === 'nebula') return (Math.max(SunLifeScene.shell(this.blown(st)), 60) / t) * 1.5 * (narrow > 1 ? 1.5 : 1);
    return (st.radius / t) * 2.05 * (narrow > 1 ? (st.radius < SUN_AU / 12 ? 2.3 : 1.45) : 1);
  }

  private taken: ReadonlySet<string> = new Set();

  /** How strongly gas is being shed, 0..1: the model's loss of mass along the line. */
  private shedAt(s: number): number {
    const w = 0.012;
    return Math.min(1, Math.max(0, (this.state(s - w).mass - this.state(s + w).mass) / (2 * w) / 3)) ** 0.6 * (1 - MathUtils.smoothstep(s, 0.885, 0.9));
  }

  /** Years since the last great loss of gas. */
  private blown(st: SunState): number {
    const d = this.data!;
    return st.age - d.rows[Math.round(d.parts[5][1] * (d.rows.length - 1))][0];
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { space, engine } = this;
    if (!this.on || !space) return;
    if (engine.shown !== space.scene) engine.setView(space.scene, space.camera);
    if (this.way) {
      const k = Math.min(1, (now - this.way.at) / 1000 / this.way.dur);
      this.s = this.way.from + (this.way.to - this.way.from) * ease(k);
      if (k >= 1) this.way = null;
    } else if (this.playing) {
      const was = this.s;
      this.s = Math.min(1, this.s + dt / PLAY_S);
      if (this.s >= 1) this.playing = false;
      const e = SUN_STOPS.find((o) => this.shareOf(o) > was && this.shareOf(o) <= this.s);
      if (e) {
        this.arrive(e);
        this.look(e.view);
        if (e.half) this.half = e.half;
      }
    }
    const st = this.state(this.s);
    // What the Sun has swallowed cannot be stood on; nor is there gas to see before it is shed.
    const gone = new Set(TAKES.filter((w) => this.s >= this.takenAt.get(w)! - 1e-6));
    const blown = this.blown(st);
    const can = (this.chosen === 'earth' && gone.has('earth')) || (this.chosen === 'nebula' && blown < 400) ? 'orbits' : this.chosen;
    if (can !== this.view) {
      if (can === 'orbits' && this.chosen !== 'orbits') this.half = 2.6;
      this.turnTo(can);
    }
    this.place(st, dt);
    this.settled = true;
    // The gas reaches a world: seen going under, unless the line of time was dragged far past it.
    for (const w of gone) if (!this.taken.has(w) && this.s - this.takenAt.get(w)! < 0.03 && !calm()) space.sink(w, st.radius);
    this.taken = gone;
    space.set(st, gone, this.view, blown, this.shedAt(this.s), dt);
    this.name(st, gone);
    this.write(st, gone);
  }

  private place(st: SunState, dt: number): void {
    const space = this.space!;
    const phone = window.innerWidth < 760;
    if (!this.dragging && !calm()) this.yaw += dt * (this.view === 'earth' ? 0 : 0.018);
    // Round to the side where a world is going under.
    const to = this.dragging || this.view === 'earth' ? null : space.sinkYaw;
    if (to !== null) this.yaw += MathUtils.euclideanModulo(to - this.yaw + Math.PI, 2 * Math.PI) * dt * 1.5 - Math.PI * dt * 1.5;
    const eye = new Vector3();
    const up = new Vector3(0, 1, 0);
    if (this.view === 'earth') {
      // Low over the globe, near the line where day begins: the ground fills one side, the Sun hangs over its edge.
      const at = space.earthAt(st.mass);
      const sun = at.clone().negate().normalize();
      const side = new Vector3().crossVectors(up, sun).normalize();
      const size = Math.asin(Math.min(0.97, st.radius * st.mass));
      const turn = MathUtils.degToRad(phone ? 121 : 100) + this.yaw;
      const from = sun.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn));
      from.applyAxisAngle(sun, this.pitch + (phone ? 0 : 0.42));
      this.dist = 1.62 / this.zoom;
      eye.copy(at).addScaledVector(from, Math.max(this.dist, 1.12) * EARTH_AU);
      // Between the Sun and the globe's edge.
      const down = from.clone().negate();
      const edge = Math.asin(Math.min(1, 1 / this.dist));
      const gap = Math.max(down.angleTo(sun) - edge, 0.05);
      const axis = new Vector3().crossVectors(sun, down).normalize();
      const target = sun.clone().applyAxisAngle(axis, gap * 0.5 + 0.16 - Math.min(0.12, size * 0.2));
      const roll = sun.clone().addScaledVector(target, -sun.dot(target)).normalize();
      // The Sun up and, where there is room, to the right.
      const u = roll.applyAxisAngle(target, phone ? 0 : -0.8);
      void side;
      space.camera.fov += ((phone ? 74 : 56) - space.camera.fov) * (this.jump ? 1 : 1 - Math.exp(-dt * 3));
      this.jump = false;
      space.look(eye, eye.clone().add(target), u, phone ? 0.3 : 0.14);
      return;
    }
    const want = this.wantDist(st) * this.zoom;
    space.camera.fov = 38;
    if (this.jump) this.dist = want * 1.25;
    this.jump = false;
    // In logarithms: from a star's width to an orbit's in one breath.
    this.dist = Math.exp(MathUtils.lerp(Math.log(this.dist), Math.log(want), 1 - Math.exp(-dt * 2.6)));
    const d = Math.max(this.dist, st.radius * 1.25);
    eye.set(Math.cos(this.pitch) * Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.cos(this.yaw)).multiplyScalar(d);
    space.look(eye, new Vector3(), up, phone ? 0.12 : 0.2);
  }

  // ---- Names ---------------------------------------------------------------------------------------

  private name(st: SunState, gone: ReadonlySet<string>): void {
    const space = this.space!;
    const box = this.el!.querySelector<HTMLElement>('.sl-names')!;
    if (!this.labels.length) {
      const add = (text: string, cls: string, at: () => Vector3 | null) => {
        const el = document.createElement('span');
        el.textContent = text;
        el.className = cls;
        box.append(el);
        this.labels.push({ el, at });
      };
      const v = new Vector3();
      // Hidden by the Sun, which stands in the middle.
      const behind = (p: Vector3) => {
        const eye = space.camera.position;
        const way = p.clone().sub(eye);
        const far = way.length();
        const along = -eye.dot(way) / far;
        return along > 0 && along < far && Math.sqrt(Math.max(0, eye.lengthSq() - along * along)) < this.size;
      };
      for (const w of space.worlds) add(w.name, 'sl-world', () => (w.group.visible && w.line.material.opacity > 0.12 && !behind(w.at) ? w.at : null));
      add(tx('Su sıvı kalabilir'), 'sl-zone', () => {
        const o = this.zoneAt;
        return o && this.view === 'orbits' ? v.set(o * Math.sin(this.yaw + 0.5), 0, o * Math.cos(this.yaw + 0.5)) : null;
      });
      for (const w of space.worlds.slice(0, 3)) add(w.name, 'sl-world', () => { const p = space.sinkingId === w.id && this.view !== 'earth' ? space.sinkPlace(v) : null; return p && p.dot(space.camera.position) > 0 ? p : null; });
      add(tx('Bugünkü Güneş'), '', () => (space.ruler === 'sun' && SUN_AU / this.dist > 0.004 ? space.rulerEdge(v) : null));
      add(tx('Dünya'), '', () => (space.ruler === 'earth' ? space.rulerEdge(v) : null));
    }
    const h = Math.sqrt(st.light);
    this.size = st.radius;
    this.zoneAt = st.temp < 9000 && st.age > 8e6 && !gone.has('mars') ? 1.18 * h : 0;
    if (this.zoneAt > this.half * 1.3 || this.zoneAt < st.radius) this.zoneAt = 0;
    const floor = window.innerHeight - this.el!.querySelector('footer')!.getBoundingClientRect().height - 26;
    const top = this.el!.querySelector('header')!.getBoundingClientRect().bottom;
    const placed: { x: number; y: number; w: number }[] = [];
    for (const { el, at } of this.labels) {
      const p = at();
      const q = p && space.project(p);
      const w = el.offsetWidth;
      let show = !!q && q.y > 20 && q.y < floor && q.x > 8 && q.x + w + 12 < window.innerWidth && !(q.y < top && (q.x < window.innerWidth * 0.45 || window.innerWidth < 760));
      if (q && show) {
        show = !placed.some((o) => Math.abs(q.y - o.y) < 17 && q.x < o.x + o.w + 8 && q.x + w + 8 > o.x);
        if (show) {
          placed.push({ x: q.x, y: q.y, w });
          el.style.transform = `translate3d(${(q.x + 10).toFixed(1)}px, ${(q.y - 8).toFixed(1)}px, 0)`;
        }
      }
      el.toggleAttribute('data-show', show);
    }
  }

  private zoneAt = 0;
  /** The Sun's radius now, in the scene's measure. */
  private size = 0;

  // ---- Its page ------------------------------------------------------------------------------------

  private build(): void {
    const d = this.data!;
    const el = document.createElement('div');
    el.className = 'ship sunlife';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    const y = (r: number) => (100 - ((MathUtils.clamp(r, LOW, HIGH) - LOW) / (HIGH - LOW)) * 100).toFixed(1);
    const n = d.rows.length - 1;
    const curve = d.rows.map((r, i) => `${((i / n) * 1000).toFixed(1)} ${y(r[4])}`).join('L');
    const ends = [...d.parts.slice(1).map((p) => p[1]), 1];
    const field = (k: string, t: string) => `<div><dt>${esc(t)}</dt><dd data-f="${k}"></dd></div>`;
    el.innerHTML = `
      <div class="sl-names" aria-hidden="true"></div>
      <header>
        <div><p class="panel-type">${esc(tx('Güneş’in ömrü'))}</p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <aside><div role="group" aria-label="${esc(tx('Bakış'))}">${VIEWS.map(([v, t]) => `<button type="button" class="pill" data-view="${v}">${esc(t)}</button>`).join('')}</div></aside>
      <footer>
        <div class="deep-now"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-age></b><span data-period></span></p></div>
        <div class="deep-chart">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path class="line" d="M${curve}"/></svg>
          <span class="deep-deg">${esc(tx('Güneş’in yarıçapı, 0,01’den 600 kata'))}</span>
          <div class="deep-marks">${SUN_STOPS.map((e) => `<button type="button" data-stop="${e.id}" style="left:${(this.shareOf(e) * 100).toFixed(2)}%" title="${esc(e.title)}" aria-label="${esc(e.title)}" tabindex="-1"></button>`).join('')}</div>
          <i class="deep-head"></i>
          <input type="range" min="0" max="1000" step="1" aria-label="${esc(tx('Güneş’in yaşı'))}">
        </div>
        <div class="deep-periods" aria-hidden="true">${d.parts.map(([id, a], i) => `<span style="flex:${((ends[i] - a) * 100).toFixed(1)}" title="${esc(SUN_PARTS[id])}"><i>${esc(SUN_PARTS[id])}</i></span>`).join('')}</div>
        <dl>${field('r', tx('Yarıçap'))}${field('l', tx('Parlaklık'))}${field('t', tx('Yüzey sıcaklığı'))}${field('m', tx('Kütle'))}${field('e', tx('Dünya’nın uzaklığı'))}</dl>
        <p>${esc(tx('Zaman çizgisi eşit aralıklı değil: son yüz milyon yıla yer açıldı. Yıldız modeli MIST (Choi ve ark. 2016), bugünkü Güneş’e oranlandı; başka modeller devliği bir milyar yıla kadar geç bulur. Boylar ve uzaklıklar gerçek oranda; yörüngeler Güneş hafifledikçe genişler, gelgit hesaba katılmadı. Gezegenlerin o günkü yerleri, yüzeyin dokusu, doğum diski, savrulan kabuklar ve kuru Dünya’nın renkleri çizimdir; yutulan gezegenlerin izi görünsün diye çok büyütüldü.'))}</p>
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
      else if (b.dataset.stop) void this.start(SUN_STOPS.find((e) => e.id === b.dataset.stop)!);
      else if (b.dataset.view) this.look(b.dataset.view as SunView);
    });
    const input = el.querySelector('input')!;
    input.addEventListener('input', () => {
      this.playing = false;
      this.way = null;
      this.s = Number(input.value) / 1000;
      const near = SUN_STOPS.reduce((a, e) => (Math.abs(this.shareOf(e) - this.s) < Math.abs(this.shareOf(a) - this.s) ? e : a));
      if (near !== this.on) {
        this.arrive(near);
        // The width of the last stop that set one: the same picture from either side.
        const wide = SUN_STOPS.filter((e) => e.half && this.shareOf(e) <= this.shareOf(near)).pop();
        if (wide) this.half = wide.half!;
      }
    });
    const fingers = new Map<number, { x: number; y: number }>();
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
        this.scale(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        const k = this.view === 'earth' ? 0.0022 : 0.005;
        this.yaw -= (ev.clientX - was.x) * k;
        this.pitch += (ev.clientY - was.y) * k;
        if (this.view === 'earth') {
          this.yaw = MathUtils.clamp(this.yaw, -0.7, 0.7);
          this.pitch = MathUtils.clamp(this.pitch, -1.2, 1.2);
        } else this.pitch = MathUtils.clamp(this.pitch, -1.5, 1.5);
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
      this.scale(Math.exp(ev.deltaY * 0.001));
    }, { passive: false });
    window.addEventListener('keydown', this.keys, true);
    // The page itself, not a button: the space bar plays.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  private scale(k: number): void {
    this.zoom = this.view === 'earth' ? MathUtils.clamp(this.zoom / k, 0.5, 1.35) : MathUtils.clamp(this.zoom * k, 0.12, 30);
  }

  private play(): void {
    if (this.playing) this.playing = false;
    else {
      if (this.s >= 0.999) {
        this.s = 0;
        this.way = null;
        this.arrive(SUN_STOPS[0]);
        this.look(SUN_STOPS[0].view);
      }
      this.playing = true;
    }
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const slider = (e.target as HTMLElement).matches?.('input');
    e.stopImmediatePropagation();
    if (e.key === 'Escape' || e.code === 'KeyX') this.close();
    else if (!slider && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && this.on) {
      const i = SUN_STOPS.indexOf(this.on) + (e.key === 'ArrowRight' ? 1 : -1);
      if (SUN_STOPS[i]) void this.start(SUN_STOPS[i]);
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

  private when(age: number): string {
    const d = age - this.data!.now;
    const a = Math.abs(d);
    if (a < 2e6) return tx('Bugün');
    const t = a >= 1e9 ? tx`${num(a / 1e9, 2)} milyar yıl` : tx`${num(a / 1e6)} milyon yıl`;
    return d < 0 ? tx`${t} önce` : tx`${t} sonra`;
  }

  private write(st: SunState, gone: ReadonlySet<string>): void {
    const { el, s } = this;
    if (!el) return;
    const text = (q: string, t: string) => {
      const d = el.querySelector(q)!;
      if (d.textContent !== t) d.textContent = t;
    };
    const r = st.radius / SUN_AU;
    text('[data-age]', this.when(st.age));
    text('[data-period]', SUN_PARTS[[...this.data!.parts].reverse().find((p) => s >= p[1])![0]]);
    text('[data-f="r"]', r < 0.1 ? tx`Dünya’nın ${num((st.radius / EARTH_AU), 1)} katı` : tx`${sig(r, r < 10 ? 3 : 2)} kat`);
    text('[data-f="l"]', tx`${sig(st.light, st.light < 10 ? 3 : 2)} kat`);
    text('[data-f="t"]', `${num(Math.round((st.temp - 273) / 50) * 50)} °C`);
    text('[data-f="m"]', tx`${num(st.mass, 2)} kat`);
    text('[data-f="e"]', gone.has('earth') ? tx('yutuldu') : tx`${num(1 / st.mass, 2)} AB`);
    el.querySelector<HTMLElement>('.deep-head')!.style.left = `${(s * 100).toFixed(3)}%`;
    const input = el.querySelector('input')!;
    if (document.activeElement !== input || this.playing || this.way) input.value = String(Math.round(s * 1000));
    input.setAttribute('aria-valuetext', this.when(st.age));
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
    for (const b of el.querySelectorAll<HTMLButtonElement>('[data-view]')) {
      const v = b.dataset.view as SunView;
      b.setAttribute('aria-pressed', String(v === this.view));
      b.disabled = (v === 'earth' && gone.has('earth')) || (v === 'nebula' && this.blown(st) < 400);
    }
  }
}
