import { MathUtils, Quaternion, Vector3 } from 'three';
import { CelestialBody } from '../bodies/CelestialBody';
import { EventGuides } from '../bodies/EventGuides';
import { KM_PER_AU, SECONDS_PER_DAY } from '../config/astro';
import type { ScaleMode } from '../core/scale';
import {
  allEvents,
  bestMoment,
  bodyAltitude,
  centralPath,
  lunarEclipses,
  moonPhases,
  planetEvents,
  pointAltitude,
  seasons,
  shadowPoint,
  showerPeaks,
  solarEclipses,
  type EventBody,
  type SkyEvent,
} from '../core/skyEvents';
import { dateToJulian, julianToDate } from '../core/Time';
import { locale, pct, tx } from '../i18n/core.ts';
import { equatorialToScene } from '../physics/frames';
import { SHOWERS } from '../surface/Meteors';
import type { SurfaceTarget } from '../surface/SurfaceView';
import type { UiContext } from './context';
import type { DrillGroup, DrillPage, DrillRow, DrillSection } from './DrillMenu';
import { km, num } from './format';
import type { SearchItem } from './Search';

const DAY = 86_400_000;
const REAL = 1 / SECONDS_PER_DAY;
const MINUTE = 1 / 1440;
/** The clock runs four minutes a second through an eclipse: an hour and a half takes some twenty seconds. */
const ECLIPSE_RATE = 4 * MINUTE;
/** The Sun's disc fills this field of view (deg) when a planet crosses it. */
const TRANSIT_FOV = 0.85;

const NAME: Record<EventBody, string> = {
  Sun: tx('Güneş'), Moon: tx('Ay'), Mercury: tx('Merkür'), Venus: tx('Venüs'), Mars: tx('Mars'),
  Jupiter: tx('Jüpiter'), Saturn: tx('Satürn'), Uranus: tx('Uranüs'), Neptune: tx('Neptün'),
};
const COLOR: Record<SkyEvent['kind'], string> = {
  solar: '#f2b35e', lunar: '#c8693f', transit: '#f2b35e', opposition: '#e07a5f', elongation: '#e8d9a8',
  conjunction: '#9fc3ff', phase: '#cfd3da', season: '#8fc98a', apsis: '#8fc98a', shower: '#8ff0e0',
};
const SOLAR: Record<string, string> = { total: tx('Tam Güneş tutulması'), annular: tx('Halkalı Güneş tutulması'), partial: tx('Parçalı Güneş tutulması') };
const LUNAR: Record<string, string> = { total: tx('Tam Ay tutulması'), partial: tx('Parçalı Ay tutulması'), penumbral: tx('Yarı gölgeli Ay tutulması') };
const SHORT_ECLIPSE: Record<string, string> = { total: tx('Tam'), annular: tx('Halkalı'), partial: tx('Parçalı'), penumbral: tx('Yarı gölgeli') };
const PHASE: Record<string, string> = { new: tx('Yeni Ay'), first: tx('İlk dördün'), full: tx('Dolunay'), last: tx('Son dördün') };
const SEASON: Record<string, string> = { mar: tx('Mart ekinoksu'), jun: tx('Haziran gündönümü'), sep: tx('Eylül ekinoksu'), dec: tx('Aralık gündönümü') };

/** Moments of the past worth going back to; the search finds the event itself. */
const HISTORY: readonly { from: string; kind: SkyEvent['kind']; name: string }[] = [
  { from: '1919-05-20', kind: 'solar', name: tx('Einstein tutulması') },
  { from: '1999-08-01', kind: 'solar', name: tx('Türkiye tutulması') },
  { from: '2006-03-20', kind: 'solar', name: tx('Antalya tutulması') },
  { from: '2012-06-01', kind: 'transit', name: tx('Son Venüs geçişi') },
  { from: '2020-12-15', kind: 'conjunction', name: tx('Büyük kavuşum') },
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dayFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
const fullFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function duration(minutes: number): string {
  const m = Math.round(minutes);
  return m < 60 ? tx`${m} dk` : tx`${Math.floor(m / 60)} sa ${m % 60} dk`;
}

/** A card on the right that stands for what is happening instead of the body's own. */
export interface EventCard {
  /** The body whose place it takes. */
  body: string;
  html: string;
  /** Buttons (`data-event-act`). */
  act: (what: string) => void;
  /** The line that changes by the second. */
  live: () => string;
}

/**
 * "Gök olayları": eclipses, phases, planets and showers from the clock's date on. Choosing one takes
 * the clock and the camera there and lets it play; leaving the list brings back what was before.
 */
export class Events {
  private readonly guides: EventGuides;
  private on: SkyEvent | null = null;
  private before: { jd: number | null; rate: number; paused: boolean; scale: ScaleMode; galaxy: boolean; belts: boolean } | null = null;
  private token = 0;
  private narrowed = false;

  constructor(
    private readonly ctx: UiContext,
    /** Opens the list in the left menu. */
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    const earth = this.body('Earth');
    this.guides = new EventGuides(earth, ctx.engine.world);
    ctx.engine.addLate(this.guides, 1, true);
    ctx.selection.onSelect((e) => {
      if (this.on && e && e.id !== this.cardBody(this.on)) this.drop();
    });
    ctx.engine.onFrame(() => {
      const ev = this.on;
      const time = ctx.engine.time;
      // Over: the clock goes on as a real one does.
      if (ev && time.rate !== REAL && time.jd >= this.endJd(ev)) time.setRate(REAL);
      if (ev?.kind === 'transit') this.rideAlong();
    });
  }

  private body(id: EventBody | 'Earth'): CelestialBody {
    return this.ctx.nav.entry(id.toLowerCase())!.body as CelestialBody;
  }

  // ---- The list ------------------------------------------------------------------------------

  readonly section: DrillSection = {
    id: 'events',
    title: tx('Gök olayları'),
    hint: tx('Tutulmalar, Ay evreleri, gezegenler, meteor yağmurları: seçince o ana gidilir (O)'),
    live: true,
    fill: () => this.groups(),
    has: (id) => id.startsWith('ev:'),
    onOpen: (open) => {
      if (!open) this.leave();
    },
  };

  /** The date the list starts from: today, or where the user has taken the clock. */
  private get from(): Date {
    const now = Date.now();
    const clock = julianToDate(this.before ? (this.before.jd ?? dateToJulian(new Date())) : this.ctx.engine.time.jd);
    return Math.abs(clock.getTime() - now) < DAY ? new Date(now) : clock;
  }

  private groups(): DrillGroup[] {
    const from = this.from;
    const at = (days: number) => new Date(from.getTime() + days * DAY);
    const place = this.ctx.place().site;
    const row = (short: boolean) => (e: SkyEvent) => this.row(e, short);
    const page = (id: string, title: string, find: () => SkyEvent[]): DrillPage => ({
      id,
      title,
      source: 'astronomy-engine (VSOP87, ELP)',
      rows: async () => {
        // A frame first, so that the list opens before the search takes its moment.
        await new Promise((r) => requestAnimationFrame(r));
        const years = new Map<number, DrillRow[]>();
        for (const e of find()) years.set(e.time.getFullYear(), [...(years.get(e.time.getFullYear()) ?? []), this.row(e, false)]);
        return [...years].map(([y, rows]) => ({ title: String(y), rows }));
      },
    });
    const sorted = (l: SkyEvent[]) => l.sort((a, b) => a.time.getTime() - b.time.getTime());
    return [
      { title: tx('Önümüzdeki 30 gün'), rows: allEvents(from, at(30), place, SHOWERS).map(row(true)) },
      { title: tx('Güneş tutulmaları'), rows: solarEclipses(from, at(900), place).slice(0, 4).map(row(false)), page: page('solar', tx('Güneş tutulmaları'), () => solarEclipses(from, at(365.25 * 40), place)) },
      { title: tx('Ay tutulmaları'), rows: lunarEclipses(from, at(900), place).slice(0, 4).map(row(false)), page: page('lunar', tx('Ay tutulmaları'), () => lunarEclipses(from, at(365.25 * 40), place)) },
      { title: tx('Gezegenler'), rows: sorted(planetEvents(from, at(420), place)).slice(0, 7).map(row(false)), page: page('planets', tx('Gezegenler'), () => sorted(planetEvents(from, at(365.25 * 8), place))) },
      { title: tx('Meteor yağmurları'), rows: showerPeaks(from, at(365), SHOWERS).map(row(false)) },
      { title: tx('Mevsimler ve Dünya’nın yörüngesi'), rows: seasons(from, at(365)).map(row(false)) },
      { title: tx('Geçmişten'), rows: HISTORY.map((h) => ({ id: `ev:h${h.from}`, name: h.name, swatch: COLOR[h.kind], meta: h.from.slice(0, 4), run: () => this.goHistory(h) })) },
    ];
  }

  private goHistory(h: (typeof HISTORY)[number]): void {
    const from = new Date(`${h.from}T00:00Z`);
    const to = new Date(from.getTime() + 30 * DAY);
    const place = this.ctx.place().site;
    const ev = (h.kind === 'solar' ? solarEclipses(from, to, place) : planetEvents(from, to, place)).find((e) => e.kind === h.kind);
    if (ev) void this.start(ev, `ev:h${h.from}`);
  }

  private row(e: SkyEvent, short: boolean): DrillRow {
    return {
      id: `ev:${e.id}`,
      name: this.rowName(e, short),
      swatch: COLOR[e.kind],
      meta: (short ? shortFmt : dayFmt).format(e.time),
      tag: this.hereWord(e),
      title: fullFmt.format(e.time),
      run: () => void this.start(e),
    };
  }

  /** A name for one line of the list; the group's title says the rest (`mixed`: there is none). */
  private rowName(e: SkyEvent, mixed: boolean): string {
    const b = e.body ? NAME[e.body] : '';
    if ((e.kind === 'solar' || e.kind === 'lunar') && !mixed) return SHORT_ECLIPSE[e.sub];
    if (e.kind === 'transit') return tx`${b} geçişi`;
    if (e.kind === 'elongation') return e.sub === 'morning' ? tx`${b}, sabah göğü` : tx`${b}, akşam göğü`;
    if (e.kind === 'conjunction') return `${b} – ${NAME[e.other!]}`;
    if (e.kind === 'apsis') return e.sub === 'near' ? tx('Günberi') : tx('Günöte');
    return this.title(e);
  }

  /** What the observer's place sees of an eclipse or a transit. */
  private hereWord(e: SkyEvent): string | undefined {
    if (!e.here) return undefined;
    const name = this.ctx.place().name;
    return e.kind === 'solar' && e.covered ? tx`${name}: ${pct(Math.round(e.covered * 100))}` : tx`${name}: görünür`;
  }

  title(e: SkyEvent): string {
    const b = e.body ? NAME[e.body] : '';
    switch (e.kind) {
      case 'solar': return SOLAR[e.sub];
      case 'lunar': return LUNAR[e.sub];
      case 'phase': return PHASE[e.sub];
      case 'season': return SEASON[e.sub];
      case 'apsis': return e.sub === 'near' ? tx('Dünya Güneş’e en yakın') : tx('Dünya Güneş’e en uzak');
      case 'shower': return SHOWERS.find((s) => s.id === e.sub)?.name ?? '';
      case 'transit': return tx`${b} Güneş’in önünden geçiyor`;
      case 'opposition': return tx`${b} karşı konumda`;
      case 'elongation': return e.sub === 'morning' ? tx`${b} sabah göğünde en yüksekte` : tx`${b} akşam göğünde en yüksekte`;
      case 'conjunction': return tx`${b} – ${NAME[e.other!]} yakınlaşması`;
    }
  }

  /** Search: the coming year. */
  searchItems(): SearchItem[] {
    const from = this.from;
    const place = this.ctx.place().site;
    return allEvents(from, new Date(from.getTime() + 365 * DAY), place, SHOWERS).map((e) => ({
      id: `ev:${e.id}`,
      name: this.title(e),
      group: tx('Gök olayları'),
      meta: dayFmt.format(e.time),
      quiet: true,
      go: () => void this.start(e),
    }));
  }

  /** The event being shown, for a link to it. */
  get currentId(): string | null {
    return this.on?.id ?? null;
  }

  get currentTitle(): string | null {
    return this.on && this.title(this.on);
  }

  /** An event by its id (a shared link): its date is at the id's end. */
  open(id: string): boolean {
    const day = Date.parse(`${id.slice(-10)}T00:00Z`);
    if (!Number.isFinite(day)) return false;
    const e = allEvents(new Date(day - DAY), new Date(day + 2 * DAY), this.ctx.place().site, SHOWERS).find((x) => x.id === id);
    if (e) void this.start(e);
    return !!e;
  }

  /** The next of a kind (the date panel's shortcuts). */
  next(what: 'new' | 'full' | 'solar' | 'lunar'): void {
    const from = this.ctx.engine.time.date;
    // A little later than now, so that pressing again goes on to the one after.
    const a = new Date(from.getTime() + DAY);
    const b = new Date(from.getTime() + 900 * DAY);
    const place = this.ctx.place().site;
    const ev = what === 'solar' ? solarEclipses(a, b, place)[0] : what === 'lunar' ? lunarEclipses(a, b, place)[0] : moonPhases(a, new Date(a.getTime() + 60 * DAY)).find((e) => e.sub === what);
    if (ev) void this.start(ev);
  }

  // ---- Playing one ---------------------------------------------------------------------------

  /** The body whose card gives way to the event's. */
  private cardBody(e: SkyEvent): string {
    if (e.kind === 'lunar' || e.kind === 'phase') return 'moon';
    return e.kind === 'solar' || e.kind === 'season' || e.kind === 'apsis' || e.kind === 'shower' ? 'earth' : e.body!.toLowerCase();
  }

  private startJd(e: SkyEvent): number {
    const t = dateToJulian(e.time);
    switch (e.kind) {
      case 'solar': return dateToJulian(e.from) - 6 * MINUTE;
      case 'lunar': return dateToJulian(e.from) - 12 * MINUTE;
      case 'transit': return dateToJulian(e.from) - 8 * MINUTE;
      case 'opposition': case 'elongation': return t - 45;
      case 'conjunction': return t - 30;
      case 'apsis': return t - 60;
      case 'season': return t - 1;
      default: return t;
    }
  }

  private endJd(e: SkyEvent): number {
    return dateToJulian(e.kind === 'solar' || e.kind === 'lunar' || e.kind === 'transit' ? e.to : e.time);
  }

  private rateOf(e: SkyEvent): number {
    switch (e.kind) {
      case 'solar': case 'lunar': case 'transit': return ECLIPSE_RATE;
      case 'opposition': case 'elongation': case 'conjunction': case 'apsis': return 4;
      case 'season': return 1 / 12;
      default: return REAL;
    }
  }

  private play(e: SkyEvent, atPeak = false): void {
    const time = this.ctx.engine.time;
    time.setJd(atPeak ? dateToJulian(e.time) : this.startJd(e));
    time.setRate(atPeak ? REAL : this.rateOf(e));
    if (time.paused) time.togglePause();
  }

  async start(e: SkyEvent, row = `ev:${e.id}`): Promise<void> {
    const { ctx } = this;
    if (e.kind === 'shower') return this.toSky(e);
    if (ctx.playground?.active) ctx.playground.exit();
    this.openList();
    const token = ++this.token;
    const time = ctx.engine.time;
    if (!this.before) {
      const now = Math.abs(time.jd - dateToJulian(new Date())) < 1e-3;
      this.before = { jd: now ? null : time.jd, rate: time.rate, paused: time.paused, scale: ctx.scaleTransition.mode, galaxy: ctx.galactic.enabled, belts: ctx.system.showBelts };
    }
    this.on = null;
    this.guides.clear();
    this.widen();
    ctx.engine.rig.keepFocus = true;
    // The trails of the way through the galaxy would cross the picture.
    ctx.galactic.enabled = false;
    // Shadows and discs in line need true sizes and distances; the planets' places seen from above do not.
    const near = e.kind === 'solar' || e.kind === 'lunar' || e.kind === 'phase' || e.kind === 'transit' || e.kind === 'season';
    // The belts' bodies and their short trails would drift through the picture.
    ctx.system.showBelts = false;
    ctx.scaleTransition.set(near ? 'real' : 'cinematic');
    this.play(e);
    const entry = ctx.nav.entry(this.cardBody(e))!;
    this.on = e;
    ctx.showEvent?.(this.card(e));
    ctx.selection.select(entry);
    this.mark(row);
    if (e.kind === 'solar') this.guides.showPath(centralPath(e.time), e.where);
    else if (e.kind === 'conjunction') this.guides.showSights(this.body('Earth'), [this.body(e.body!), this.body(e.other!)]);
    else if (e.kind === 'elongation') this.guides.showSights(this.body('Earth'), [this.body(e.body!), this.body('Sun')]);
    else if (e.kind === 'opposition') this.guides.showSights(this.body('Sun'), [this.body(e.body!)]);
    await ctx.scaleTransition.settled();
    // A frame for the bodies to stand in their places of that date.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (token !== this.token) return;
    // The flight is not part of the show: it starts once the camera is there.
    const rate = time.rate;
    time.setRate(REAL);
    await this.fly(e);
    if (token === this.token && this.on === e && time.rate === REAL) time.setRate(rate);
  }

  private fly(e: SkyEvent): Promise<void> {
    const { rig } = this.ctx.engine;
    const aspect = this.ctx.engine.camera.aspect;
    const narrow = aspect < 1 ? Math.min(1 / aspect, 2.2) * 0.9 : 1;
    const at = (b: EventBody | 'Earth') => this.body(b).getAbsolutePosition(new Vector3());
    if (e.kind === 'solar') {
      // Over the ground where the shadow passes at its greatest.
      const p = shadowPoint(e.time, true)!;
      const earth = this.body('Earth');
      return rig.flyTo(earth, { distance: earth.getRadius() * 3.7 * narrow, direction: equatorialToScene(p.raDeg, p.decDeg) });
    }
    if (e.kind === 'lunar' || e.kind === 'phase') {
      const moon = this.body('Moon');
      return rig.flyTo(moon, { distance: moon.getRadius() * 4.4 * narrow, direction: at('Earth').sub(at('Moon')) });
    }
    if (e.kind === 'season') {
      // Side on to the sunlight: the terminator shows how the axis leans.
      const earth = this.body('Earth');
      const sun = at('Sun').sub(at('Earth')).normalize();
      return rig.flyTo(earth, { distance: earth.getRadius() * 4.6 * narrow, direction: new Vector3(0, 1, 0).cross(sun).addScaledVector(sun, 0.35).add(new Vector3(0, 0.12, 0)) });
    }
    if (e.kind === 'transit') {
      const sun = this.body('Sun');
      const line = at('Earth').sub(at('Sun'));
      const distance = line.length() - this.body('Earth').getRadius() * 1.5;
      this.narrowed = true;
      return rig.flyTo(sun, { distance, direction: line }).then(() => {
        if (this.on === e) rig.setFov(TRANSIT_FOV * narrow);
      });
    }
    // From above the orbits, wide enough for the farther one.
    const reach = Math.max(...[e.body, e.other, 'Earth' as const].filter((b): b is EventBody | 'Earth' => !!b).map((b) => at(b).length()));
    const half = Math.tan(MathUtils.degToRad(rig.fov) / 2);
    return rig.flyTo(this.body('Sun'), { distance: ((reach * 1.25) / half) * narrow, direction: new Vector3(0, 1, 0.22) });
  }

  private readonly line = new Vector3();
  private readonly turn = new Quaternion();

  /** A transit is seen from the Earth: the camera goes along with it, or the planet would leave the disc. */
  private rideAlong(): void {
    const sun = this.body('Sun').getAbsolutePosition(new Vector3());
    const now = this.body('Earth').getAbsolutePosition(new Vector3()).sub(sun).normalize();
    if (this.line.lengthSq() > 0) this.ctx.engine.rig.swing(this.turn.setFromUnitVectors(this.line, now));
    this.line.copy(now);
  }

  private widen(): void {
    this.line.set(0, 0, 0);
    if (!this.narrowed) return;
    this.narrowed = false;
    this.ctx.engine.rig.resetFov();
  }

  /** Another body was chosen: its card and lines go, the date stays. */
  private drop(): void {
    this.token++;
    this.on = null;
    this.guides.clear();
    this.widen();
    this.ctx.engine.rig.keepFocus = false;
    this.ctx.showEvent?.(null);
  }

  /** Out of the list: clock, scale and view as they were. */
  private leave(): void {
    const b = this.before;
    const was = this.on;
    this.drop();
    this.before = null;
    if (!b) return;
    const { ctx } = this;
    const time = ctx.engine.time;
    if (b.jd === null) time.setNow();
    else time.setJd(b.jd);
    time.setRate(b.rate);
    time.paused = b.paused;
    ctx.scaleTransition.set(b.scale);
    if (b.galaxy) ctx.galactic.enabled = true;
    ctx.system.showBelts = b.belts;
    if (was && !ctx.views.moving) void ctx.nav.home();
  }

  // ---- From the ground -----------------------------------------------------------------------

  /** When and at what to look from the observer's place; null when it cannot be seen from there. */
  private skyPlan(e: SkyEvent): { jd: number; target: SurfaceTarget; fov: number } | null {
    const { site } = this.ctx.place();
    if (e.kind === 'shower') {
      const s = SHOWERS.find((x) => x.id === e.sub)!;
      const t = bestMoment(e.time, site, pointAltitude(s.raDeg, s.decDeg, site), 10, -12);
      return t && { jd: dateToJulian(t), target: { kind: 'shower', id: s.id }, fov: 100 };
    }
    if (e.kind === 'lunar') {
      const up = bodyAltitude('Moon', site);
      const t = [e.time, e.from, e.to].find((x) => up(x) > 2);
      return t ? { jd: dateToJulian(t), target: { kind: 'body', id: 'Moon' }, fov: 5 } : null;
    }
    if (!e.body || e.kind === 'transit' || (e.kind === 'phase' && e.sub === 'new')) return null;
    const t = bestMoment(e.time, site, bodyAltitude(e.body, site), 4, e.kind === 'elongation' ? -6 : -9);
    return t && { jd: dateToJulian(t), target: { kind: 'body', id: e.body }, fov: e.kind === 'conjunction' ? 8 : e.kind === 'phase' ? 6 : 50 };
  }

  private toSky(e: SkyEvent): void {
    const plan = this.skyPlan(e);
    if (plan) this.ctx.views.goToSurface(plan);
    else this.ctx.notice?.(tx`${this.ctx.place().name} göğünden görünmüyor. Gökyüzü görünümünde başka bir yer seçebilirsin.`);
  }

  // ---- The card ------------------------------------------------------------------------------

  private card(e: SkyEvent): EventCard {
    const place = this.ctx.place();
    const sky = this.skyPlan(e);
    const stats: [string, string][] = [];
    const add = (a: string, b: string | undefined | false) => b && stats.push([a, b]);
    const b = e.body ? NAME[e.body] : '';
    let lead = '';
    let more = '';
    add(e.kind === 'solar' || e.kind === 'lunar' || e.kind === 'transit' ? tx('En büyük an') : tx('Zamanı'), fullFmt.format(e.time));
    if (e.kind === 'solar') {
      const w = e.where;
      lead = e.sub === 'partial' ? tx('Ay’ın tam gölgesi Dünya’yı ıskalar; yalnızca yarı gölgesi yere düşer.') : e.sub === 'annular' ? tx('Ay uzakta olduğu için Güneş’i bütünüyle örtemez; çevresinde parlak bir halka kalır.') : tx('Ay’ın tam gölgesi yere düşer ve Dünya’nın üzerinden hızla geçer; gölgenin içinde gündüz geceye döner.');
      more = e.sub === 'partial' ? tx('Dışa doğru açılan soluk kararma yarı gölgedir: oradan Güneş’in bir parçası örtülü görünür.') : tx('Çizgi, gölgenin ortasının yerde izlediği yoldur; halka, tutulmanın en büyük olduğu yeri gösterir. Koyu benek tam gölge, çevresindeki soluk kararma yarı gölgedir.');
      add(tx('Yeri'), w && `${num(Math.abs(w.lat), 1)}° ${w.lat >= 0 ? tx('K') : tx('G')} ${num(Math.abs(w.lon), 1)}° ${w.lon >= 0 ? tx('D') : tx('B')}`);
      add(e.sub === 'partial' ? '' : tx('Gölge yerde'), e.sub !== 'partial' && duration((e.to.getTime() - e.from.getTime()) / 60000));
      add(place.name, e.covered ? tx`Güneş’in ${pct(Math.round(e.covered * 100))} kadarı örtülür` : tx('görünmez'));
    } else if (e.kind === 'lunar') {
      lead = e.sub === 'penumbral' ? tx('Ay, Dünya’nın yalnızca yarı gölgesinden geçer; hafifçe solar.') : e.sub === 'partial' ? tx('Ay’ın bir bölümü Dünya’nın tam gölgesine girer.') : tx('Ay bütünüyle Dünya’nın gölgesine girer ve bakır rengine döner.');
      more = e.sub === 'total' ? tx('Kızıllık, Dünya’nın atmosferinde bükülüp gölgenin içine sızan ışıktır: o anda dünyadaki bütün gün doğumları ve batımları. Gerçekte dolunaydan on binlerce kat sönüktür; gözün göreceği gibi, aydınlatılarak çizildi.') : '';
      add(e.sub === 'total' ? tx('Tam tutulma') : tx('Süresi'), duration(e.minutes!));
      add(tx('Gölgeye giren'), e.sub !== 'penumbral' && pct(Math.round(e.covered! * 100)));
      add(place.name, e.here ? tx('görünür') : tx('görünmez'));
    } else if (e.kind === 'transit') {
      lead = tx`${b}, Güneş ile Dünya’nın tam arasından geçer; Güneş’in önünde küçük, kara bir nokta olarak görünür.`;
      more = tx('Görüntü, Dünya’nın yakınından dar açılı bir teleskopla bakar gibidir. Güneş’e asla filtresiz bakmayın.');
      add(tx('Süresi'), duration(e.minutes!));
      add(place.name, e.here ? tx('görünür') : tx('görünmez'));
    } else if (e.kind === 'opposition') {
      lead = tx`Dünya, Güneş ile ${b} arasına girer; gezegen gece boyunca gökte kalır, en yakın ve en parlak zamanındadır.`;
      add(tx('Dünya’ya uzaklık'), km(e.distKm!));
    } else if (e.kind === 'elongation') {
      lead = tx`${b} gökte Güneş’ten en çok uzaklaştığı yerdedir: onu görmek için en iyi günler.`;
      add(tx('Güneş’ten uzaklığı'), `${num(e.angle!, 1)}°`);
      add(tx('Ne zaman bakmalı'), e.sub === 'morning' ? tx('gün doğmadan önce, doğuda') : tx('gün battıktan sonra, batıda'));
    } else if (e.kind === 'conjunction') {
      lead = tx`${b} ve ${NAME[e.other!]} Dünya’dan bakınca neredeyse aynı yönde görünür; aralarında yüz milyonlarca kilometre olsa da.`;
      add(tx('Aralarındaki açı'), e.angle! < 1 ? `${num(e.angle! * 60, 0)}′` : `${num(e.angle!, 1)}°`);
      add(tx('Kıyas'), tx('Dolunay 31′ genişliğindedir'));
    } else if (e.kind === 'phase') {
      lead = e.sub === 'full' ? tx('Dünya, Ay ile Güneş’in arasındadır; bize bakan yüzün tamamı aydınlanır.') : e.sub === 'new' ? tx('Ay, Güneş ile Dünya’nın arasındadır; bize bakan yüzü karanlıkta kalır.') : tx('Güneş ışığı yandan gelir; bize bakan yüzün yarısı aydınlanır.');
      add(tx('Dünya’ya uzaklık'), km(e.distKm!));
    } else if (e.kind === 'season') {
      lead = e.sub === 'mar' || e.sub === 'sep' ? tx('Dünya’nın ekseni ne Güneş’e doğru ne de ondan öteye eğiktir; gece ile gündüz her yerde yaklaşık eşittir.') : e.sub === 'jun' ? tx('Kuzey yarım küre Güneş’e en çok eğildiği yerdedir: kuzeyde yılın en uzun günü, güneyde en kısası.') : tx('Güney yarım küre Güneş’e en çok eğildiği yerdedir: kuzeyde yılın en uzun gecesi, güneyde en kısası.');
      more = tx('Aydınlık ile karanlığın sınırına bak: eksenin eğikliği (23,4°) kutupları ışığa ya da karanlığa taşır.');
    } else if (e.kind === 'apsis') {
      lead = tx('Dünya’nın yörüngesi hafifçe basıktır; Güneş’e uzaklığı yıl içinde yaklaşık 5 milyon km değişir. Mevsimler bundan değil, eksen eğikliğinden doğar.');
      add(tx('Güneş’e uzaklık'), `${km(e.distKm!)} (${num(e.distKm! / KM_PER_AU, 4)} AU)`);
    }
    const act = (id: string, text: string) => `<button type="button" class="pill" data-event-act="${id}">${esc(text)}</button>`;
    const plays = this.rateOf(e) !== REAL;
    const html = `
      <header>
        <p class="panel-type">${tx('Gök olayı')}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(this.title(e))}</h2>
        <p class="panel-sub" data-event-live></p>
        <p class="ct-lead">${esc(lead)}</p>
        <div class="panel-actions">${plays ? act('replay', tx('Baştan oynat')) + act('peak', tx('En büyük an')) : ''}${sky ? act('sky', tx`Gökyüzünden bak`) : ''}</div>
      </header>
      <dl class="ct-main ev-stats">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${more ? `<div class="prose"><p>${esc(more)}</p></div>` : ''}
      <p class="panel-src">${esc(tx`Zamanlar bilgisayarının saatiyledir. Hesap: astronomy-engine (VSOP87, ELP). Yer: ${place.name}; Gökyüzü görünümünden değiştirilir.`)}</p>`;
    return {
      body: this.cardBody(e),
      html,
      act: (what) => {
        if (what === 'sky') return this.toSky(e);
        this.play(e, what === 'peak');
      },
      live: () => this.countdown(e),
    };
  }

  /** "En büyük ana 23 dk" by the simulated clock. */
  private countdown(e: SkyEvent): string {
    const d = (dateToJulian(e.time) - this.ctx.engine.time.jd) * 1440;
    const a = Math.abs(d);
    if (a < 1) return tx('Tam şu an');
    const span = a >= 2880 ? tx`${Math.round(a / 1440)} gün` : duration(a);
    return d > 0 ? tx`${span} kaldı` : tx`${span} önce`;
  }
}

