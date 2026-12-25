import { MathUtils, Vector3 } from 'three';
import type { CelestialBody } from '../bodies/CelestialBody';
import { FLYBY_COLOR, FlybyPath } from '../bodies/FlybyPath';
import { SECONDS_PER_DAY } from '../config/astro';
import { flybyAt, flybyId, flybyJd, flybySize, LUNAR_KM, type Flyby, type FlybyList } from '../core/flybys';
import { dateToJulian, julianToDate } from '../core/Time';
import { locale, tx } from '../i18n/core.ts';
import type { UiContext } from './context';
import type { DrillGroup, DrillPage, DrillRow, DrillSection } from './DrillMenu';
import type { EventCard } from './Events';
import { km, num } from './format';
import type { SearchItem } from './Search';
import { Stage } from './stage';

const REAL = 1 / SECONDS_PER_DAY;
/** Seconds it takes to cross the picture. */
const CROSSING_S = 24;
const SHOWN = 8;
/** The asteroid's dot takes a click this near (CSS px). */
const TOUCH_PX = 16;
/** An uncertainty of the date worth a word (minutes). */
const LOOSE = 24 * 60;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dayFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const fullFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const listFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const moons = (v: number) => num(v, v < 1 ? 2 : 1);

/** Metres in words of two figures. */
function metres(m: number): string {
  if (m >= 1000) return `${num(m / 1000, 1)} km`;
  return `${num(Number(m.toPrecision(m < 10 ? 1 : 2)), 0)} m`;
}

function about(f: Flyby): string {
  const s = flybySize(f);
  return s.measured ? metres(s.low) : `${metres(s.low)} – ${metres(s.high)}`;
}

/** Something to picture its size by. */
function likeness(m: number): string {
  if (m < 6) return tx('bir otomobil kadar');
  if (m < 18) return tx('bir otobüs kadar');
  if (m < 40) return tx('bir apartman kadar');
  if (m < 120) return tx('bir futbol sahası kadar');
  if (m < 350) return tx('bir gökdelen kadar');
  if (m < 900) return tx('birkaç yüz metrelik bir tepe kadar');
  return tx('bir dağ kadar');
}

/**
 * "Asteroit yaklaşmaları": those that pass near the Earth, from JPL's table. Choosing one brings the true scale and
 * shows its way past the Earth, with the Moon's distance to measure by.
 */
export class Flybys {
  private readonly path: FlybyPath;
  private readonly stage: Stage;
  private list: FlybyList | null = null;
  private loading: Promise<FlybyList | null> | null = null;
  private on: Flyby | null = null;
  private token = 0;

  constructor(
    private readonly ctx: UiContext,
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    this.stage = new Stage(ctx);
    this.path = new FlybyPath(this.earth, ctx.engine.world, ctx.engine.origin, ctx.loader);
    // After the Earth has moved, before the camera follows.
    ctx.engine.add({ update: (f) => this.path.move(f) }, 3, true);
    ctx.nav.interceptors.push((x, y) => this.over(x, y) && (void this.look(), true));
    ctx.nav.clickable.push((x, y) => this.over(x, y));
    ctx.engine.addLate(this.path, 1, true);
    ctx.selection.onSelect((e) => {
      if (this.on && e && e.id !== 'earth') this.drop();
      // The card closed while the camera is at the asteroid: back over its way.
      else if (this.on && !e && this.close) this.rejoin(this.on);
    });
    ctx.engine.onFrame(() => {
      const time = ctx.engine.time;
      if (this.on && time.rate !== REAL && time.jd > flybyJd(this.on) + this.half(this.on)) time.setRate(REAL);
    });
  }

  private get earth(): CelestialBody {
    return this.ctx.nav.entry('earth')!.body as CelestialBody;
  }

  /** Writes the open list again (the menu sets it). */
  refresh: () => void = () => undefined;

  readonly section: DrillSection = {
    id: 'flybys',
    title: tx('Asteroit yaklaşmaları'),
    hint: tx('Dünya’nın yakınından geçen asteroitler, gerçek yolları ve uzaklıklarıyla (N)'),
    live: true,
    fill: () => this.groups(),
    has: (id) => id.startsWith('as:'),
    empty: tx('Liste yükleniyor…'),
    onOpen: (open) => {
      if (open) void this.load();
      else this.leave();
    },
  };

  private load(): Promise<FlybyList | null> {
    this.loading ??= fetch(`${import.meta.env.BASE_URL}data/asteroids.json`)
      .then((r) => (r.ok ? (r.json() as Promise<FlybyList>) : Promise.reject(new Error(String(r.status)))))
      .then((l) => {
        this.list = l;
        this.refresh();
        return l;
      })
      .catch(() => {
        this.loading = null;
        this.ctx.notice?.(tx('Asteroit listesi yüklenemedi.'));
        return null;
      });
    return this.loading;
  }

  private groups(): DrillGroup[] {
    if (!this.list) return [];
    const now = dateToJulian(new Date());
    const between = (a: number, b: number) => this.list!.items.filter((f) => flybyJd(f) >= now + a && flybyJd(f) < now + b);
    const rows = (l: Flyby[]) => l.map((f) => this.row(f));
    const page = (id: string, title: string, l: Flyby[]): DrillPage => ({
      id, title, count: l.length, source: tx`JPL yakın geçiş çizelgesi, ${this.dated}`,
      rows: async () => {
        const years = new Map<number, DrillRow[]>();
        for (const f of l) {
          const y = julianToDate(flybyJd(f)).getFullYear();
          years.set(y, [...(years.get(y) ?? []), this.row(f)]);
        }
        return [...years].map(([y, r]) => ({ title: String(y), rows: r }));
      },
    });
    const group = (id: string, title: string, l: Flyby[], first = l.slice(0, SHOWN)): DrillGroup[] =>
      l.length ? [{ title, rows: rows(first), page: l.length > first.length ? page(id, title, l) : undefined }] : [];
    const soon = between(0, 30);
    const past = between(-60, 0);
    const big = this.list.items.filter((f) => flybyJd(f) >= now && f.h <= 21.5);
    const nearest = (l: Flyby[]) => [...l].sort((a, b) => a.km - b.km).slice(0, SHOWN).sort((a, b) => a.jd - b.jd);
    return [
      ...group('as-soon', tx('Önümüzdeki 30 gün'), soon),
      ...group('as-year', tx('Bir yıl içinde'), between(30, 366)),
      ...group('as-big', tx('Büyükler, 2040’a kadar'), big, nearest(big)),
      ...group('as-past', tx('Geçenler'), past, nearest(past)),
    ];
  }

  private get dated(): string {
    return listFmt.format(new Date(`${this.list!.date}T00:00Z`));
  }

  private row(f: Flyby): DrillRow {
    const when = julianToDate(flybyJd(f));
    return {
      id: `as:${flybyId(f)}`,
      name: f.name,
      swatch: FLYBY_COLOR,
      meta: tx`${moons(f.km / LUNAR_KM)} Ay uzaklığı`,
      tag: (f.sigma ?? 0) > LOOSE ? `≈ ${dayFmt.format(when)}` : dayFmt.format(when),
      title: `${km(f.km)} · ${about(f)}`,
      run: () => void this.start(f),
    };
  }

  searchItems(): SearchItem[] {
    const group = tx('Asteroit yaklaşmaları');
    void this.load();
    const now = dateToJulian(new Date());
    return [
      { id: 'as:list', name: tx('Dünya’ya yaklaşan asteroitler'), group, words: 'asteroid near earth neo yakın geçiş', quiet: true, go: () => this.openList() },
      ...(this.list?.items ?? [])
        .filter((f) => flybyJd(f) > now)
        .map((f) => ({ id: `as:${flybyId(f)}`, name: f.name, group, meta: dayFmt.format(julianToDate(flybyJd(f))), quiet: true, go: () => void this.start(f) })),
    ];
  }

  get currentId(): string | null {
    return this.on && flybyId(this.on);
  }

  get currentTitle(): string | null {
    return this.on && tx`${this.on.name} Dünya’nın yakınında`;
  }

  open(id: string): boolean {
    if (!id.startsWith('as-')) return false;
    void this.load().then((l) => {
      const f = l?.items.find((x) => flybyId(x) === id);
      if (f) void this.start(f);
      else this.openList();
    });
    return true;
  }

  /** The pointer is on the asteroid's dot, and it has no body of the system to click instead. */
  private over(x: number, y: number): boolean {
    if (!this.on || this.close || this.bodyOf(this.on)) return false;
    const at = this.path.at(this.v);
    if (!at) return false;
    const { engine } = this.ctx;
    engine.origin.toRender(at, this.v).project(engine.camera);
    const { width, height } = engine.viewSize;
    return this.v.z < 1 && Math.hypot(((this.v.x + 1) / 2) * width - x, ((1 - this.v.y) / 2) * height - y) < TOUCH_PX;
  }

  private readonly v = new Vector3();
  /** The camera is at the asteroid, not over the whole way. */
  private close = false;

  /** Apophis has a body and a name of its own here. */
  private bodyOf(f: Flyby) {
    return this.ctx.nav.entry(f.name.toLowerCase());
  }

  /** To the asteroid itself, in real time: sunlit, the Earth's side behind it. */
  private async look(): Promise<void> {
    const f = this.on;
    if (!f) return;
    const own = this.bodyOf(f);
    if (own) return void this.ctx.nav.flyTo(own);
    const { engine, scaleTransition } = this.ctx;
    const { time, rig, camera } = engine;
    // Out of its table there is nothing to see: at its closest it surely is.
    if (!this.path.at(this.v)) time.setJd(flybyJd(f));
    time.setRate(REAL);
    const token = ++this.token;
    this.setClose(true);
    await scaleTransition.settled();
    await engine.nextFrame(() => undefined);
    if (token !== this.token || !this.path.at(this.v)) return;
    const sun = this.v.clone().negate().normalize();
    const away = this.v.clone().sub(this.earth.getAbsolutePosition(new Vector3())).normalize();
    const side = new Vector3().crossVectors(sun, new Vector3(0, 1, 0)).normalize();
    const direction = sun.multiplyScalar(0.8).addScaledVector(away, 0.35).addScaledVector(side, 0.55).add(new Vector3(0, 0.25, 0)).normalize();
    const narrow = camera.aspect < 1 ? Math.min(1 / camera.aspect, 2.2) * 0.9 : 1;
    await rig.flyTo(this.path.rock, { distance: this.path.rock.getRadius() * 4.6 * narrow, direction });
  }

  private setClose(v: boolean): void {
    this.close = v;
    const b = document.querySelector('[data-event-act="look"]');
    if (b) b.textContent = v ? tx('Yoluna dön') : tx('Yakından bak');
  }

  /** Over its whole way past the Earth. */
  private async overview(f: Flyby): Promise<void> {
    const { rig, camera } = this.ctx.engine;
    this.setClose(false);
    const narrow = camera.aspect < 1 ? Math.min(1 / camera.aspect, 2.2) : 1;
    const units = this.earth.getRadius() / this.earth.radiusKm;
    const distance = ((this.reach(f) * units) / Math.tan(MathUtils.degToRad(rig.fov) / 2)) * 1.12 * narrow;
    await rig.flyTo(this.earth, { distance, direction: this.path.facing(new Vector3()) });
  }

  /** From the asteroid back over its way, which plays on. */
  private rejoin(f: Flyby): void {
    const { time } = this.ctx.engine;
    this.token++;
    void this.overview(f);
    if (time.rate === REAL && time.jd < flybyJd(f) + this.half(f)) time.setRate((2 * this.half(f)) / CROSSING_S);
  }

  // ---- One of them ---------------------------------------------------------------------------

  /** Radius of the picture round the Earth (km): its way at the closest, and the Moon's distance. */
  private reach(f: Flyby): number {
    return Math.max(f.km * 1.35, LUNAR_KM * 1.25);
  }

  /** Days from the picture's edge to the closest point. */
  private half(f: Flyby): number {
    return Math.min(3.9, (this.reach(f) * 1.35) / f.v / SECONDS_PER_DAY);
  }

  private async start(f: Flyby): Promise<void> {
    const { ctx } = this;
    if (ctx.playground?.active) ctx.playground.exit();
    this.openList();
    const token = ++this.token;
    const time = ctx.engine.time;
    this.on = null;
    this.close = false;
    this.path.show(null);
    ctx.pin?.('flyby', null);
    this.stage.enter();
    time.setJd(flybyJd(f) - this.half(f));
    time.setRate(REAL);
    if (time.paused) time.togglePause();
    this.on = f;
    ctx.showEvent?.(this.card(f));
    ctx.selection.select(ctx.nav.entry('earth')!);
    this.mark(`as:${flybyId(f)}`);
    await ctx.scaleTransition.settled();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (token !== this.token) return;
    const own = !!this.bodyOf(f);
    this.path.show(f, own);
    if (!own) ctx.pin?.('flyby', { name: f.name, color: FLYBY_COLOR, at: (o) => this.path.labelAt(o), go: () => void this.look() });
    await this.overview(f);
    if (token === this.token && this.on === f && time.rate === REAL) time.setRate((2 * this.half(f)) / CROSSING_S);
  }

  private drop(): void {
    this.token++;
    if (!this.on) return;
    this.ctx.engine.time.setRate(REAL);
    this.on = null;
    this.close = false;
    this.path.show(null);
    this.ctx.pin?.('flyby', null);
    this.ctx.engine.rig.keepFocus = false;
    this.ctx.showEvent?.(null);
  }

  private leave(): void {
    const was = this.on;
    this.drop();
    this.stage.leave(!!was);
  }

  private card(f: Flyby): EventCard {
    const when = julianToDate(flybyJd(f));
    const size = flybySize(f);
    const ld = f.km / LUNAR_KM;
    const lead = ld < 1 ? tx('Ay’dan da yakından geçer; Dünya’ya çarpmaz.') : tx`Ay’dan ${moons(ld)} kat uzaktan geçer; Dünya’ya çarpmaz.`;
    const loose = f.sigma === null ? '' : f.sigma < 60 ? tx`± ${num(Math.max(1, f.sigma), 0)} dk` : f.sigma < 2880 ? tx`± ${num(f.sigma / 60, 0)} saat` : tx`± ${num(f.sigma / 1440, 1)} gün`;
    const stats: [string, string][] = [
      [tx('En yakın uzaklığı'), km(Number(f.km.toPrecision(3)))],
      [tx('Yanımızdan geçiş hızı'), tx`${num(f.v, 1)} km/sn`],
      [size.measured ? tx('Çapı') : tx('Çapı (kestirim)'), about(f)],
      [tx('Tarihin belirsizliği'), loose || '—'],
    ];
    const o = { x: 0, y: 0, z: 0 };
    return {
      body: 'earth',
      html: `
      <header>
        <p class="panel-type">${esc(tx('Asteroit yaklaşması'))}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(f.name)}</h2>
        <p class="panel-sub">${esc(fullFmt.format(when))}</p>
        <p class="ct-lead">${esc(lead)}</p>
        <p class="panel-sub" data-event-live></p>
        <div class="panel-actions"><button type="button" class="pill" data-event-act="again">${esc(tx('Baştan oynat'))}</button><button type="button" class="pill" data-event-act="closest">${esc(tx('En yakın an'))}</button><button type="button" class="pill" data-event-act="look">${esc(tx('Yakından bak'))}</button></div>
      </header>
      <dl class="ct-main ev-stats">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="prose"><p>${esc(size.measured ? tx`Çapı ölçülmüş: ${likeness(size.low)}.` : tx`Çapı ölçülmedi; parlaklığından kestirildi: ${likeness(Math.sqrt(size.low * size.high))}. Yüzeyi koyuysa büyük, açıksa küçük değer doğrudur.`)} ${esc(tx('Halka, Ay’ın ortalama uzaklığıdır (384.400 km); kesik çizgi en kısa uzaklığı gösterir. Uzaktan görünen nokta gerçek boyda değildir. Yaklaşınca asteroit kestirilen boyundadır; biçimi ve yüzeyi temsilidir, çünkü çoğunun yakından çekilmiş görüntüsü yoktur.'))}</p></div>
      <p class="panel-src">${esc(tx`Yol: JPL Horizons; geçiş ve parlaklık: JPL/CNEOS yakın geçiş çizelgesi, ${this.dated}. Her gece yeni asteroitler bulunur; bu tarihten sonrakiler listede yoktur.`)}</p>`,
      act: (what) => {
        const time = this.ctx.engine.time;
        if (what === 'look') {
          if (this.close) {
            this.rejoin(f);
          } else void this.look();
          return;
        }
        if (what === 'again') {
          if (this.close) void this.overview(f);
          time.setJd(flybyJd(f) - this.half(f));
          time.setRate((2 * this.half(f)) / CROSSING_S);
        } else if (what === 'closest') {
          time.setJd(flybyJd(f));
          time.setRate(REAL);
        }
        if (time.paused) time.togglePause();
      },
      live: () => (flybyAt(f, this.ctx.engine.time.jd, o) ? tx`Şu an ${km(Number(Math.hypot(o.x, o.y, o.z).toPrecision(3)))} uzakta` : ''),
    };
  }
}
