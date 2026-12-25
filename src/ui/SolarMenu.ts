import { Color } from 'three';
import { CelestialBody } from '../bodies/CelestialBody';
import type { Sun } from '../bodies/Sun';
import type { FocusEntry } from '../bodies/SolarSystem';
import { SPACECRAFT, type CraftDef, type CraftGroup } from '../config/spacecraft';
import { MAIN_BODIES } from '../core/Navigator';
import { julianToDate } from '../core/Time';
import { strings } from '../i18n';
import { Stage } from './stage';
import { tx } from '../i18n/core.ts';
import type { Spacecraft } from '../spacecraft/Spacecraft';
import type { UiContext } from './context';
import { DrillMenu, type DrillGroup, type DrillItem, type DrillRow, type DrillSection } from './DrillMenu';
import { Events } from './Events';
import { Flybys } from './Flybys';
import { DeepTime } from './DeepTime';
import { DiveShow } from './shows/DiveShow';
import { SunLifeShow } from './shows/SunLifeShow';
import { SunsetShow } from './shows/SunsetShow';
import { Frames } from './Frames';
import { Interiors } from './Interiors';
import { Orbiters } from './Orbiters';
import { SpaceWeather } from './SpaceWeather';
import { lessonsItem } from './lessons/lessons';

const SUN_SWATCH = '#f2b35e';
/** Days inside the data a time jump lands (ended missions: their last days). */
const JUMP_MARGIN_D = 2;

/** Interstellar visitors: marked in the comet list. */
const INTERSTELLAR = new Set(['oumuamua', 'borisov', 'atlas3i']);

/** A word beside a name in the lists: which Trojan camp, what is special. */
const TAGS: Record<string, string> = {
  hektor: 'L4',
  eurybates: 'L4',
  leucus: 'L4',
  patroclus: tx('L5 · ikili'),
  didymos: tx('ikili · DART'),
  chariklo: tx('halkalı'),
  chiron: tx('kuyruklu yıldız gibi'),
  leleakuhonua: tx('sednoid'),
  farfarout: tx('en uzak gözlenen'),
};

/** Sub-groups of the small bodies (the data's `group`), in the order met going out from the Sun. */
const GROUPS: readonly (readonly [string, string])[] = [
  ['nea', tx('Dünya’ya yakın')],
  ['main', tx('Ana kuşak')],
  ['trojan', tx('Jüpiter Truva asteroitleri')],
  ['centaur', tx('Kentaurlar (Satürn–Uranüs arası)')],
  ['kuiper', tx('Kuiper kuşağı')],
  ['detached', tx('Kuiper kuşağının ötesi')],
  ['interstellar', tx('Yıldızlararası ziyaretçi')],
];

/** Near to far. */
const CRAFT_ORDER: CraftGroup[] = ['earth', 'moon', 'sun', 'telescope', 'planetary', 'mars', 'small', 'outer'];


/**
 * The Solar System's left menu: planets, moons under their planet, the smaller bodies, regions and
 * apart from them, spacecraft: their list is a mode of its own, on while the list is open.
 */
export class SolarMenu {
  readonly el: HTMLElement;
  private readonly menu: DrillMenu;
  readonly events: Events;
  readonly orbiters: Orbiters;
  readonly flybys: Flybys;
  readonly weather: SpaceWeather;
  readonly interiors: Interiors;
  readonly frames: Frames;
  readonly deep: DeepTime;
  readonly sunLife: SunLifeShow;
  readonly sunsets: SunsetShow;
  readonly dives: DiveShow;

  constructor(
    private readonly ctx: UiContext,
    private readonly craftMode: (on: boolean) => void,
  ) {
    this.events = new Events(ctx, () => this.menu.go('events'), (id) => this.menu.setCurrent(id));
    this.orbiters = new Orbiters(ctx, () => this.menu.go('orbiters'), (id) => this.menu.setCurrent(id));
    this.orbiters.refresh = () => this.menu.refresh('orbiters');
    this.flybys = new Flybys(ctx, () => this.menu.go('flybys'), (id) => this.menu.setCurrent(id));
    this.flybys.refresh = () => this.menu.refresh('flybys');
    this.interiors = new Interiors(ctx, () => this.menu.go('interiors'), (id) => this.menu.setCurrent(id));
    this.frames = new Frames(ctx, () => this.menu.go('frames'), (id) => this.menu.setCurrent(id));
    this.deep = new DeepTime(ctx, () => this.menu.go('deep'), (id) => this.menu.setCurrent(id));
    this.sunLife = new SunLifeShow(ctx.engine, ctx.nav.entry('sun')!.body as Sun, (id) => this.menu.setCurrent(id), (text) => ctx.notice?.(text));
    this.sunsets = new SunsetShow(ctx.engine, ctx.loader, ctx.nav.entry('sun')!.body as Sun, (id) => this.menu.setCurrent(id), (text) => ctx.notice?.(text));
    this.dives = new DiveShow(ctx.engine, ctx.nav.entry('sun')!.body as Sun, (id) => this.menu.setCurrent(id), (text) => ctx.notice?.(text));
    // Another view takes over: their pages go with this one.
    ctx.engine.onFrame(() => {
      if (!ctx.views.moving && !ctx.views.inGalaxy && !ctx.views.inSurface) return;
      if (this.sunLife.currentId) this.sunLife.close();
      if (this.sunsets.currentId) this.sunsets.close();
      if (this.dives.currentId) this.dives.close();
    });
    this.weather = new SpaceWeather(ctx, () => this.menu.go('weather'), (id) => this.menu.setCurrent(id));
    this.weather.refresh = () => this.menu.refresh('weather');
    const t = strings().nav;
    const kind = (k: FocusEntry['kind']) => ctx.system.focusables.filter((e) => e.kind === k);
    const section = (id: FocusEntry['kind'], title: string, fill: () => readonly DrillGroup[]): DrillSection => ({
      id,
      title,
      count: kind(id).length,
      fill,
      // Bodies not yet discovered or launched at the clock's date are left out: written again each time.
      live: true,
      has: (x) => kind(id).some((e) => e.id === x),
    });
    const items: DrillItem[] = [
      {
        id: 'planet',
        title: tx('Gezegenler'),
        count: MAIN_BODIES.length,
        hint: tx('Güneş, sekiz gezegen ve Plüton'),
        fill: () => [{ rows: MAIN_BODIES.map((id) => ctx.nav.entry(id)).filter((e): e is FocusEntry => !!e).map((e) => this.body(e)) }],
      },
      section('moon', tx('Uydular'), () => this.grouped(kind('moon'))),
      section('dwarf', tx('Cüce gezegenler'), () => this.grouped(kind('dwarf'))),
      section('asteroid', tx('Asteroitler'), () => this.grouped(kind('asteroid'))),
      section('comet', tx('Kuyruklu yıldızlar'), () => this.grouped(kind('comet'))),
      {
        ...section('region', tx('Bölgeler'), () => this.grouped(kind('region'))),
        hint: tx('Gerçek ölçekte ve gerçek yerlerinde'),
        onOpen: (open) => {
          if (open) void ctx.trueScale?.hold('region');
          else if (ctx.trueScale?.release('region') && !ctx.views.moving) void ctx.scaleTransition.settled().then(() => ctx.nav.home());
        },
      },
      'gap',
      {
        id: 'craft',
        title: t.craft,
        count: SPACECRAFT.length,
        fill: () => this.craft(),
        live: true,
        hint: tx('Gerçek ölçekte, gerçek yerlerinde ve yollarıyla (U)'),
        onOpen: (open) => {
          if (!open) this.restoreDate();
          this.craftMode(open);
        },
        has: (x) => SPACECRAFT.some((c) => c.id === x),
      },
      this.orbiters.section,
      this.flybys.section,
      this.weather.section,
      this.interiors.section,
      this.frames.section,
      this.deep.section,
      this.sunLife.section,
      this.sunsets.section,
      this.dives.section,
    ];
    const pg = ctx.playground;
    items.push('gap', this.events.section, lessonsItem());
    if (pg)
      items.push({
        kind: 'action',
        id: 'playground',
        title: tx('Oyun alanı'),
        meta: 'P',
        hint: tx("Oyun alanı: Güneş Sistemi'ne kara delik, yıldız, gezegen ekle (P)"),
        run: () => pg.toggle(),
      });
    const menu = new DrillMenu(tx('Güneş Sistemi'), items);
    this.el = menu.el;
    this.menu = menu;
    ctx.selection.onSelect((e) => menu.setCurrent(e?.id ?? null));
  }

  private body(e: FocusEntry): DrillRow {
    const swatch =
      e.body instanceof CelestialBody ? `#${new Color(...e.body.desc.render.orbitColor).getHexString()}` : e.kind === 'star' ? SUN_SWATCH : '#9aa4b2';
    return {
      id: e.id,
      name: e.name,
      swatch,
      meta: INTERSTELLAR.has(e.id) && e.kind === 'comet' ? tx('yıldızlararası') : (TAGS[e.id] ?? ''),
      run: () => (e.kind === 'region' ? void this.openRegion(e.id) : void this.ctx.nav.flyTo(e)),
    };
  }

  /** To a region, in its list, once the scale has settled. */
  async openRegion(id: string): Promise<void> {
    const entry = this.ctx.nav.entry(id);
    if (!entry) return;
    this.menu.go('region');
    await this.ctx.scaleTransition.settled();
    await this.ctx.nav.flyTo(entry);
  }

  /** Moons under their planet; small bodies under their group (the data's `group`), in GROUPS order. */
  private grouped(list: FocusEntry[]): DrillGroup[] {
    const names = new Map(this.ctx.system.focusables.map((e) => [e.id, e.name]));
    const groups = new Map<string, FocusEntry[]>();
    for (const e of list) {
      if ((e.body as { hidden?: boolean }).hidden) continue;
      const g = e.kind === 'moon' ? (e.parent ?? '') : ((e.body instanceof CelestialBody ? (e.body.desc as { group?: string }).group : undefined) ?? '');
      groups.set(g, [...(groups.get(g) ?? []), e]);
    }
    const rank = (g: string) => GROUPS.findIndex(([k]) => k === g);
    const order = [...groups];
    if (list[0]?.kind !== 'moon') order.sort((a, b) => rank(a[0]) - rank(b[0]));
    return order.map(([g, rows]) => ({
      title: g ? (GROUPS.find(([k]) => k === g)?.[1] ?? names.get(g) ?? g) : undefined,
      rows: rows.map((e) => this.body(e)),
    }));
  }

  /** Out of whichever list is open. */
  close(): void {
    if (this.menu.section) this.menu.back();
  }

  /** Closes a list that has set the view up for itself; false if none has. */
  leaveScene(): boolean {
    if (!Stage.now) return false;
    this.close();
    return true;
  }

  /** Into the spacecraft mode, or back out of it (U). */
  toggleCraft(): void {
    if (this.menu.section === 'craft') this.menu.back();
    else this.menu.go('craft');
  }

  /** Leaves the spacecraft mode if it is on. */
  closeCraft(): void {
    if (this.menu.section === 'craft') this.menu.back();
  }

  /** The sky events' list, open or shut (O). */
  toggleEvents(): void {
    if (this.menu.section === 'events') this.menu.back();
    else this.menu.go('events');
  }

  /** What circles the Earth (I), asteroids passing (N), space weather (V), the inside of planets (L), famous photographs (T), the Earth's past (Z): open or shut. */
  toggle(id: 'orbiters' | 'flybys' | 'weather' | 'interiors' | 'frames' | 'deep'): void {
    if (this.menu.section === id) this.menu.back();
    else this.menu.go(id);
  }

  /** To a craft, on a date it has, once the scale has settled. */
  async openCraft(id: string): Promise<void> {
    const entry = this.ctx.nav.entry(id);
    if (!entry) return;
    this.menu.go('craft');
    await Promise.all([this.goInTime(entry.body as Spacecraft), this.ctx.scaleTransition.settled()]);
    // A frame to stand in its place on that date.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await this.ctx.nav.flyTo(entry);
  }

  /** Spacecraft with their mission span; ended ones say so (choosing them moves the date). */
  private craft(): DrillGroup[] {
    const t = strings().nav;
    const jd = this.ctx.engine.time.jd;
    const year = (j: number) => julianToDate(j).getUTCFullYear();
    const row = (def: CraftDef): DrillRow | null => {
      const entry = this.ctx.nav.entry(def.id);
      if (!entry) return null;
      const craft = entry.body as Spacecraft;
      const tr = craft.trajectory;
      const launch = def.launch.slice(0, 4);
      const ended = !tr.covers(jd) && jd > tr.track.endJd && !def.norad && !def.landed;
      const end = String(year(tr.track.endJd));
      return {
        id: def.id,
        name: def.name,
        swatch: `rgb(${def.color.map((c) => Math.round(c * 255)).join(',')})`,
        // A mission that began and ended within one year (Artemis I) shows that year once.
        meta: ended && end !== launch ? `${launch}–${end}` : launch,
        title: ended ? t.craftEnded(year(tr.track.endJd)) : undefined,
        run: () => void this.openCraft(def.id),
      };
    };
    return CRAFT_ORDER.map((g) => ({
      title: t.craftGroups[g],
      rows: SPACECRAFT.filter((d) => d.group === g)
        .map(row)
        .filter((r): r is DrillRow => !!r),
    }));
  }

  /**
   * A craft only exists within its data: a mission that has ended (Cassini) or a date past the
   * ephemeris moves the clock to the nearest day it has, instead of flying to an empty spot.
   */
  private async goInTime(craft: Spacecraft): Promise<void> {
    const tr = craft.trajectory;
    await tr.ready();
    const time = this.ctx.engine.time;
    // A date set for the last craft does not hold for this one: back to the user's own first.
    this.restoreDate();
    // Landers stay on the surface after their data: only before launch is there nothing to show.
    if (tr.covers(time.jd) || craft.onSurface(time.jd)) return;
    const { startJd, endJd } = tr.track;
    const jd = time.jd > endJd ? endJd - JUMP_MARGIN_D : startJd + JUMP_MARGIN_D;
    const now = Math.abs(time.jd - Date.now() / 86400000 - 2440587.5) < 1e-3;
    this.jumped = { from: now ? null : time.jd, to: jd, at: performance.now() };
    time.setJd(jd);
  }

  /** The date a past mission was shown on, and the one before it (null: now). */
  private jumped: { from: number | null; to: number; at: number } | null = null;

  /** Back to the date before the jump, unless the user has moved the clock since. */
  private restoreDate(): void {
    const j = this.jumped;
    this.jumped = null;
    const time = this.ctx.engine.time;
    if (!j || Math.abs(time.jd - j.to) > (performance.now() - j.at) / 86400000 + 1e-3) return;
    if (j.from === null) time.setNow();
    else time.setJd(j.from);
  }
}
