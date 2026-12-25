import { MathUtils, Quaternion, Vector3 } from 'three';
import type { Earth } from '../bodies/Earth';
import { PaleoEarth } from '../bodies/PaleoEarth';
import { SECONDS_PER_DAY } from '../config/astro';
import { EPOCHS, PERIODS, PLACES, type Epoch } from '../config/paleo';
import { lang, pct, tx } from '../i18n/core.ts';
import type { UiContext } from './context';
import type { DrillRow, DrillSection } from './DrillMenu';
import type { EventCard } from './Events';
import { km, num } from './format';
import type { SearchItem } from './Search';
import { Stage } from './stage';
import { uiScale } from './UiScale';

const REAL = 1 / SECONDS_PER_DAY;
const OLDEST = 540;
/** The whole way takes this long. */
const PLAY_S = 95;
const KEY = 'kosmos.deep.place';
const PIN = '#ffd166';
/** The followed ground lies this far from where the Sun stands overhead, and the camera as far again (deg). */
const FROM_NOON = 26;
/** The curve's scale (°C). */
const [COLD, HOT] = [8, 40];
const YEAR_H = 8765.8;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => t * t * (3 - 2 * t);
const x = (age: number) => ((OLDEST - age) / OLDEST) * 100;

/** "Dünya’nın geçmişi": 540 million years of moving continents on the globe itself, with the climate and the sky of each age. */
export class DeepTime {
  private readonly stage: Stage;
  private readonly el = document.createElement('div');
  private paleo: PaleoEarth | null = null;
  private on: Epoch | null = null;
  private age = 0;
  /** A jump to another age: from, to, begun, seconds. */
  private way: { from: number; to: number; at: number; s: number } | null = null;
  private playing = false;
  private fade = 0;
  private token = 0;
  /** Whether the orbits' lines were drawn before: they would cut the picture. */
  private orbits: boolean | null = null;
  private place = lang === 'tr' ? 'istanbul' : 'london';
  private last = performance.now();
  private readonly v = new Vector3();
  private readonly n = new Vector3();
  private readonly q = new Quaternion();

  constructor(
    private readonly ctx: UiContext,
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    this.stage = new Stage(ctx);
    try {
      const p = localStorage.getItem(KEY);
      if (PLACES.some((o) => o.id === p)) this.place = p!;
    } catch {
      /* Private mode: the default stands. */
    }
    ctx.selection.onSelect((e) => {
      if (this.on && e && e.id !== 'earth') this.drop();
    });
    ctx.engine.onFrame(() => this.frame());
    document.addEventListener('change', (e) => {
      const s = (e.target as HTMLElement).closest?.<HTMLSelectElement>('[data-deep-place]');
      if (!s || !this.on) return;
      this.place = s.value;
      try {
        localStorage.setItem(KEY, s.value);
      } catch {
        /* Holds for this visit. */
      }
      this.follow = null;
      this.pins();
      this.write(true);
    });
    this.build();
  }

  private get earth(): Earth {
    return this.ctx.nav.entry('earth')!.body as Earth;
  }

  readonly section: DrillSection = {
    id: 'deep',
    title: tx('Dünya’nın geçmişi'),
    hint: tx('540 milyon yıl: kıtalar nasıl yürüdü, şehrin neredeydi? (Z)'),
    live: true,
    count: EPOCHS.length,
    fill: () => [{ title: tx('Milyon yıl önce'), rows: EPOCHS.map((e) => this.row(e)) }],
    has: (id) => id.startsWith('ep:'),
    onOpen: (open) => {
      if (!open) this.leave();
    },
  };

  private row(e: Epoch): DrillRow {
    return { id: `ep:${e.id}`, name: e.title, swatch: e.dying ? '#ff7a5c' : '#9fd6a8', meta: num(e.age, 0), words: e.words, run: () => void this.start(e) };
  }

  searchItems(): SearchItem[] {
    const group = tx('Dünya’nın geçmişi');
    return EPOCHS.map((e) => ({
      id: `ep:${e.id}`,
      name: e.title,
      group,
      words: `earth history continents drift plate tectonics geologic time kıta kayması levha jeolojik zaman paleo geçmiş ${e.words ?? ''}`,
      quiet: true,
      go: () => void this.start(e),
    }));
  }

  get currentId(): string | null {
    return this.on && `ep-${this.on.id}`;
  }

  get currentTitle(): string | null {
    return this.on?.title ?? null;
  }

  open(id: string): boolean {
    const e = EPOCHS.find((o) => `ep-${o.id}` === id);
    if (e) void this.start(e);
    return !!e;
  }

  // ---- The scene ------------------------------------------------------------------------------

  private async start(e: Epoch): Promise<void> {
    const { ctx } = this;
    if (ctx.playground?.active) ctx.playground.exit();
    this.openList();
    const first = !this.on;
    const token = ++this.token;
    const { time, rig } = ctx.engine;
    this.stage.enter();
    time.setRate(REAL);
    time.paused = true;
    this.on = e;
    this.playing = false;
    this.follow = e;
    this.orbits ??= ctx.system.showOrbits;
    ctx.system.showOrbits = false;
    ctx.nameOnly?.([]);
    this.paleo ??= new PaleoEarth(this.earth);
    const entry = ctx.nav.entry('earth')!;
    ctx.showEvent?.(this.card(e));
    ctx.selection.select(entry);
    this.mark(`ep:${e.id}`);
    this.dock(true);
    if (first) {
      this.age = 0;
      this.fade = 0;
      this.waiting = !this.paleo.shown;
      this.write(true);
    }
    try {
      await Promise.all([this.paleo.load(e.age), this.paleo.load(this.age), ctx.scaleTransition.settled()]);
    } catch {
      if (token !== this.token) return;
      this.waiting = false;
      if (first) this.leave();
      ctx.notice?.(tx('Eski haritalar yüklenemedi.'));
      return;
    }
    if (token !== this.token) return;
    this.waiting = false;
    this.draw();
    this.pins();
    if (first) {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (token !== this.token) return;
      void rig.flyTo(entry.body, { distance: this.distance(), direction: this.direction(e.age) });
    } else {
      void rig.flyTo(entry.body, { distance: this.distance(), direction: this.direction(e.age), duration: 2.6, arc: 0 });
    }
    const far = Math.abs(e.age - this.age);
    this.way = { from: this.age, to: e.age, at: performance.now(), s: calm() ? 0.01 : MathUtils.clamp(1.6 + far * 0.022, 1.8, 9) };
    this.write(true);
  }

  private distance(): number {
    const { rig, camera } = this.ctx.engine;
    const narrow = camera.aspect < 1 ? Math.min(1 / camera.aspect, 2.2) : 1;
    return (this.earth.getRadius() / Math.tan(MathUtils.degToRad(rig.fov) / 2)) * 1.62 * narrow;
  }

  /** What the globe keeps turned to the light: the stop's own place, or the city followed. */
  private follow: Epoch | null = null;

  private target(age: number): [number, number] | null {
    const at = this.follow?.at;
    if (at) return 'place' in at ? this.paleo!.where(at.place, age) : [at.lat, at.lon];
    return this.paleo!.where(this.place, age);
  }

  private pole(out: Vector3): Vector3 {
    return out.set(0, 1, 0).applyQuaternion(this.earth.atmoBody.getWorldQuaternion(this.q)).normalize();
  }

  /** Towards the ground looked at, beside the Sun: its light falls aslant and lifts the mountains. */
  private direction(age: number): Vector3 {
    const pole = this.pole(new Vector3());
    const sun = this.earth.getAbsolutePosition(new Vector3()).negate().normalize();
    const lat = MathUtils.degToRad(MathUtils.clamp(this.target(age)?.[0] ?? 0, -48, 48) * 0.8);
    const side = sun.addScaledVector(pole, -sun.dot(pole)).normalize().applyAxisAngle(pole, MathUtils.degToRad(FROM_NOON * 1.3));
    return side.multiplyScalar(Math.cos(lat)).addScaledVector(pole, Math.sin(lat));
  }

  /** Turns the hour of the day so that the ground followed stays in the light: the age has no clock of its own. */
  private turn(dt: number): void {
    const at = this.target(this.age);
    if (!at) return;
    const { earth } = this;
    const pole = this.pole(this.n);
    const sun = earth.getAbsolutePosition(new Vector3()).negate();
    const want = sun.addScaledVector(pole, -sun.dot(pole)).normalize().applyAxisAngle(pole, MathUtils.degToRad(FROM_NOON));
    const here = earth.surfaceDirection(0, at[1], this.v);
    const err = Math.atan2(this.q3.crossVectors(here, want).dot(pole), here.dot(want));
    const { time } = this.ctx.engine;
    const step = calm() ? err : MathUtils.clamp(err * (1 - Math.exp(-dt * 2.4)), -1.7 * dt, 1.7 * dt);
    time.setJd(time.jd + (step / (2 * Math.PI)) * 0.99727);
  }

  private readonly q3 = new Vector3();

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const p = this.paleo;
    if (this.on && (this.ctx.views.moving || this.ctx.views.inGalaxy || this.ctx.views.inSurface)) this.leave();
    if (!p) return;
    if (!this.on) {
      // Today's Earth comes back through the old one.
      if (this.fade > 0) {
        p.fade = this.fade = Math.max(0, this.fade - dt * 2);
        this.earth.aurora.off = this.fade > 0.02;
      }
      return;
    }
    this.seat();
    if (!p.shown) return;
    let to = this.age;
    if (this.way) {
      const k = Math.min(1, (now - this.way.at) / 1000 / this.way.s);
      to = this.way.from + (this.way.to - this.way.from) * ease(k);
      if (k >= 1) this.way = null;
    } else if (this.playing) {
      to = Math.max(0, this.age - (OLDEST / PLAY_S) * dt);
      if (to === 0) this.playing = false;
    }
    if (to !== this.age) {
      const was = this.age;
      this.age = to;
      if (!this.draw(Math.sign(to - was))) {
        // The next map is still on its way: time waits for it.
        this.age = was;
        if (this.way) this.way.at += dt * 1000;
      } else if (this.playing) this.pass(was, to);
    } else this.draw();
    this.turn(dt);
    // The last few million years dissolve into the measured Earth.
    const want = MathUtils.smoothstep(this.age, 0.2, 4);
    this.fade += (want - this.fade) * Math.min(1, dt * 6);
    p.fade = this.fade > 0.997 ? 1 : this.fade;
    // Tonight's polar lights are not of that age.
    this.earth.aurora.off = this.fade > 0.02;
    this.write(false);
  }

  private draw(ahead = 0): boolean {
    return this.paleo!.show(this.age, ahead);
  }

  /** Time runs past a stop: the card turns to it, the globe goes on. */
  private pass(was: number, to: number): void {
    const e = EPOCHS.find((o) => o.age < was && o.age >= to);
    if (!e || e === this.on) return;
    this.on = e;
    this.ctx.showEvent?.(this.card(e));
    this.mark(`ep:${e.id}`);
    this.pins();
    this.write(true);
  }

  private far(): number {
    const { camera, origin } = this.ctx.engine;
    return camera.position.distanceTo(origin.toRender(this.earth.getAbsolutePosition(this.v), this.v));
  }

  private pins(): void {
    const { ctx, paleo } = this;
    const pin = (id: string, name: string, color: string, where: () => [number, number] | null) =>
      ctx.pin?.(id, {
        name,
        color,
        at: (out) => {
          const p = where();
          const { earth } = this;
          // From afar the globe is a dot, and the place no longer one on it.
          if (!p || this.far() > earth.getRadius() * 40) return null;
          const d = earth.surfaceDirection(p[0], p[1], out);
          // Behind the globe it has no name.
          const { camera, origin } = ctx.engine;
          const c = origin.toRender(earth.getAbsolutePosition(this.v), this.v);
          const r = earth.getRadius();
          const seen = this.n.copy(camera.position).sub(c).dot(d) > r * 1.02;
          if (!seen) return null;
          return out.multiplyScalar(r * 1.002).add(earth.getAbsolutePosition(this.v));
        },
      });
    const city = PLACES.find((o) => o.id === this.place)!;
    pin('deep', city.name, PIN, () => paleo!.where(this.place, this.age));
    const at = this.on?.at;
    if (at && 'place' in at && at.place !== this.place) pin('deep-at', at.name, this.on!.dying ? '#ff7a5c' : '#ffffff', () => paleo!.where(at.place, this.age));
    else ctx.pin?.('deep-at', null);
  }

  private drop(): void {
    this.token++;
    if (!this.on) return;
    this.on = null;
    this.way = null;
    this.playing = false;
    this.ctx.pin?.('deep', null);
    this.ctx.pin?.('deep-at', null);
    this.ctx.nameOnly?.(null);
    this.dock(false);
    this.ctx.showEvent?.(null);
  }

  private leave(): void {
    const was = this.on;
    this.drop();
    if (this.orbits !== null) this.ctx.system.showOrbits = this.orbits;
    this.orbits = null;
    this.stage.leave(!!was);
  }

  // ---- The band of time --------------------------------------------------------------------------

  private build(): void {
    const { el } = this;
    el.className = 'deep';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', tx('Dünya’nın geçmişi'));
    el.innerHTML = `
      <div class="deep-now"><button type="button" class="btn-icon" data-deep="play" data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-age></b><span data-period></span></p><p data-say aria-live="polite"></p></div>
      <div class="deep-chart">
        <svg viewBox="0 0 540 100" preserveAspectRatio="none" aria-hidden="true"></svg>
        <span class="deep-deg" data-top></span><span class="deep-deg" data-low></span><span class="deep-deg" data-what></span>
        <div class="deep-marks">${EPOCHS.map((e) => `<button type="button" data-ep="${e.id}" ${e.dying ? 'data-dying' : ''} style="left:${x(e.age).toFixed(2)}%" title="${esc(e.title)}" aria-label="${esc(e.title)}" tabindex="-1"></button>`).join('')}</div>
        <i class="deep-head"></i>
        <input type="range" min="0" max="${OLDEST}" step="0.5" aria-label="${esc(tx('Kaç milyon yıl önce'))}">
      </div>
      <div class="deep-periods" aria-hidden="true">${[...PERIODS].reverse().map((p) => `<span style="flex:${(p.from - p.to).toFixed(2)}" title="${esc(p.name)}"><i>${esc(p.name)}</i></span>`).join('')}</div>`;
    const input = el.querySelector('input')!;
    input.addEventListener('input', () => {
      this.playing = false;
      this.way = null;
      this.follow = null;
      const age = OLDEST - Number(input.value);
      // The card is that of the nearest stop.
      const near = EPOCHS.reduce((a, e) => (Math.abs(e.age - age) < Math.abs(a.age - age) ? e : a));
      const p = this.paleo;
      if (!p || !this.on) return;
      // As fast as the maps come: the last place asked for wins.
      const token = this.token;
      this.asked = age;
      void p.load(age).then(() => {
        if (token !== this.token || this.asked !== age || !this.on) return;
        this.age = age;
        this.draw();
        if (near !== this.on) this.pass(near.age + 0.01, near.age);
      }, () => undefined);
    });
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest('button');
      if (b?.dataset.ep) void this.start(EPOCHS.find((e) => e.id === b.dataset.ep)!);
      else if (b) this.toggle();
    });
  }

  private asked = 0;

  private toggle(): void {
    if (!this.on) return;
    // On its way to a stop: it plays on from there.
    if (this.playing) this.way = null;
    if (!this.way && !this.playing && this.age < 0.5) {
      const old = EPOCHS[0];
      void this.start(old).then(() => {
        const { token } = this;
        const go = () => {
          if (token !== this.token || this.on !== old) return;
          if (this.way) window.setTimeout(go, 200);
          else this.run();
        };
        go();
      });
      return;
    }
    if (this.playing) this.playing = false;
    else this.run();
    this.write(true);
  }

  private run(): void {
    this.playing = true;
    // On the way the city stays in view.
    this.follow = null;
  }

  private dock(on: boolean): void {
    const { el } = this;
    document.body.classList.toggle('deep-on', on);
    if (!on) {
      el.remove();
      uiScale.fit();
      this.ctx.viewLift?.(0);
      return;
    }
    this.seat();
    this.curve();
  }

  /** On a phone it lies on the open card's upper edge, else over the bottom band. */
  private seat(): void {
    const { el } = this;
    const panel = document.querySelector<HTMLElement>('.panel')!;
    const phone = document.documentElement.classList.contains('vw-760');
    const home = phone && panel.dataset.open === 'true' ? panel : document.querySelector('.hud-bottom')!;
    if (el.parentElement === home) return;
    home.prepend(el);
    this.ctx.viewLift?.(52);
    uiScale.fit();
  }

  /** The temperature through time, with its likely range. */
  private curve(): void {
    const p = this.paleo;
    const svg = this.el.querySelector('svg')!;
    if (svg.childElementCount || !p) return;
    void p.ready().then(() => {
      const y = (t: number) => (100 - ((MathUtils.clamp(t, COLD, HOT) - COLD) / (HOT - COLD)) * 100).toFixed(1);
      const ages = Array.from({ length: 487 }, (_, i) => 486 - i);
      const c = ages.map((a) => p.climate(a));
      const line = (k: 't' | 'tLow' | 'tHigh') => ages.map((a, i) => (c[i] ? `${OLDEST - a} ${y(c[i]![k])}` : '')).filter(Boolean);
      svg.innerHTML = `<path class="band" d="M${line('tLow').join('L')}L${line('tHigh').reverse().join('L')}Z"/><path class="line" d="M${line('t').join('L')}"/>`;
      this.el.querySelector('[data-top]')!.textContent = `${HOT}°`;
      this.el.querySelector('[data-low]')!.textContent = `${COLD}°`;
      this.el.querySelector('[data-what]')!.textContent = tx('Ortalama sıcaklık');
      this.write(true);
    }, () => undefined);
  }

  private wrote = '';
  private cell: Element | null = null;
  /** The first maps are still on their way: no numbers of today under the name of another age. */
  private waiting = false;
  private write(force: boolean): void {
    const { el, age, on } = this;
    if (!on) return;
    // A card closed and opened again is a new one, still empty.
    const cell = document.querySelector('.panel [data-deep-d]');
    const key = `${age.toFixed(1)} ${this.playing}`;
    if (!force && key === this.wrote && cell === this.cell) return;
    this.cell = cell;
    this.wrote = key;
    const text = (root: ParentNode, k: string, s: string) => {
      const d = root.querySelector(`[data-${k}]`);
      if (d && d.textContent !== s) d.textContent = s;
    };
    if (this.waiting) {
      text(el, 'age', tx`${num(on.age, 0)} milyon yıl geçmişe`);
      text(el, 'period', '');
      text(el, 'say', tx('Eski haritalar yükleniyor…'));
      return;
    }
    text(el, 'age', age < 0.5 ? tx('Bugün') : tx`${num(age, 0)} milyon yıl önce`);
    text(el, 'period', PERIODS.find((p) => age >= p.to && age <= p.from)?.name ?? '');
    const near = Math.abs(on.age - age) < (this.playing ? 14 : 3);
    text(el, 'say', near ? on.lead : '');
    el.querySelector<HTMLElement>('.deep-head')!.style.left = `${x(age).toFixed(3)}%`;
    el.querySelector<HTMLElement>('[data-deep="play"]')!.dataset.icon = this.playing ? 'pause' : 'play';
    for (const b of el.querySelectorAll<HTMLElement>('[data-ep]')) b.toggleAttribute('data-on', near && b.dataset.ep === on.id);
    const input = el.querySelector('input')!;
    if (document.activeElement !== input || this.playing || this.way) input.value = String(OLDEST - age);
    input.setAttribute('aria-valuetext', el.querySelector('[data-age]')!.textContent!);
    const p = this.paleo;
    const card = document.querySelector('.panel');
    if (!p?.data || !card) return;
    const c = p.climate(age);
    text(card, 'deep-t', c ? `${num(c.t, 0)} °C` : '—');
    text(card, 'deep-tr', c ? (num(c.tLow, 0) === num(c.tHigh, 0) ? '' : tx`${num(c.tLow, 0)} ile ${num(c.tHigh, 0)} arası`) : tx('ölçüm yok'));
    text(card, 'deep-c', c ? tx`milyonda ${num(Number(c.co2.toPrecision(2)), 0)}` : '—');
    text(card, 'deep-cr', c ? tx`${num(Number(c.co2Low.toPrecision(2)), 0)} ile ${num(Number(c.co2High.toPrecision(2)), 0)} arası` : tx('ölçüm yok'));
    const s = p.sky(age);
    text(card, 'deep-d', tx`${num(s.day, 1)} saat`);
    text(card, 'deep-dr', tx`yılda ${num(YEAR_H / s.day, 0)} gün`);
    text(card, 'deep-m', km(Math.round(s.moon / 100) * 100));
    text(card, 'deep-mr', age < 5 ? tx('bugünkü yeri') : tx`bugünkünden ${pct(num(100 - (s.moon / p.sky(0).moon) * 100, 1))} yakın`);
    const at = p.where(this.place, age);
    const deg = (v: number, a: string, b: string) => `${num(Math.abs(v), 0)}° ${v >= 0 ? a : b}`;
    text(card, 'deep-at', at ? `${deg(at[0], tx('kuzey'), tx('güney'))}, ${deg(at[1], tx('doğu'), tx('batı'))}` : tx('Kabuğu henüz oluşmamıştı ya da izi yok.'));
  }

  private card(e: Epoch): EventCard {
    const cell = (k: string, title: string) => `<div><dt>${esc(title)}</dt><dd><span data-deep-${k}></span><small data-deep-${k}r></small></dd></div>`;
    return {
      body: 'earth',
      html: `
      <header>
        <p class="panel-type">${esc(e.dying ? tx('Büyük yok oluş') : tx('Dünya’nın geçmişi'))}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(e.title)}</h2>
        <p class="panel-sub">${esc(e.age ? tx`${num(e.age, 0)} milyon yıl önce` : tx('Şimdi'))}</p>
        <p class="ct-lead">${esc(e.lead)}</p>
      </header>
      <dl class="ct-main deep-stats">${cell('t', tx('Ortalama sıcaklık'))}${cell('c', tx('Karbondioksit'))}${cell('d', tx('Bir gün'))}${cell('m', tx('Ay’ın uzaklığı'))}</dl>
      <label class="deep-place"><span>${esc(tx('Şehir neredeydi?'))}</span><select data-deep-place>${PLACES.map((p) => `<option value="${p.id}" ${p.id === this.place ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><b data-deep-at></b></label>
      <div class="prose"><p>${esc(e.text)}</p><p><b>${esc(tx('Neresi ölçüm, neresi çizim?'))}</b> ${esc(tx('Kıtaların yeri, yükseklikler ve buzlar, kayaların mıknatıslanmasından ve fosillerden çıkarılmış haritalardan gelir; eskiye gittikçe belirsizleşir. Haritaların arası levha dönmeleriyle doldurulur. Küçük dağlar, bitki ve çöl renkleri enlem, yükseklik ve sıcaklıktan çizildi. Bulutlar ile geceyle gündüzün yeri o güne ait değil.'))}</p></div>
      <p class="panel-src">${esc(tx('Kaynak: Scotese ve Wright 2018, PALEOMAP (CC BY 4.0); sıcaklık ve karbondioksit Judd ve ark. 2024 (Science); gün ve Ay Farhat ve ark. 2022, AstroGeo22 (A&A); yok oluş oranları Barnosky ve ark. 2011 (Nature); dönemler ICS 2024.'))}</p>`,
      act: () => undefined,
      live: () => '',
    };
  }
}
