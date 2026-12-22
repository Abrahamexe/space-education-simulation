import { Color } from 'three';
import { CelestialBody } from '../bodies/CelestialBody';
import type { FocusEntry } from '../bodies/SolarSystem';
import { SPACECRAFT, type CraftDef } from '../config/spacecraft';
import { MAIN_BODIES } from '../core/Navigator';
import { julianToDate } from '../core/Time';
import { strings } from '../i18n';
import { tx } from '../i18n/core.ts';
import type { Spacecraft } from '../spacecraft/Spacecraft';
import type { UiContext } from './context';
import { DrillMenu, type DrillGroup, type DrillItem, type DrillRow } from './DrillMenu';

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

type CraftGroup = 'telescope' | 'near' | 'planetary' | 'surface' | 'small' | 'outer';
const CRAFT_ORDER: CraftGroup[] = ['telescope', 'near', 'planetary', 'surface', 'small', 'outer'];
const PLANETARY = new Set(['messenger', 'bepicolombo', 'galileo', 'juno', 'cassini', 'clipper', 'juice']);
const SMALL = new Set(['dawn', 'osirisrex', 'rosetta', 'lucy', 'dart', 'hera']);
const OUTER = new Set(['voyager1', 'voyager2', 'pioneer10', 'pioneer11', 'newhorizons']);

function craftGroup(def: CraftDef): CraftGroup {
  if (def.kind === 'telescope') return 'telescope';
  if (def.landed) return 'surface';
  if (PLANETARY.has(def.id)) return 'planetary';
  if (SMALL.has(def.id)) return 'small';
  if (OUTER.has(def.id)) return 'outer';
  return 'near';
}

/**
 * The Solar System's left menu: planets, moons under their planet, the smaller bodies, regions and
 * spacecraft. Choosing a spacecraft switches the spacecraft mode on (they are hidden otherwise).
 */
export class SolarMenu {
  readonly el: HTMLElement;

  constructor(
    private readonly ctx: UiContext,
    private readonly ensureCraftMode: () => void,
  ) {
    const t = strings().nav;
    const kind = (k: FocusEntry['kind']) => ctx.system.focusables.filter((e) => e.kind === k);
    const section = (id: FocusEntry['kind'], title: string, fill: () => readonly DrillGroup[]): DrillItem => ({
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
      section('region', tx('Bölgeler'), () => this.grouped(kind('region'))),
      {
        id: 'craft',
        title: t.craft,
        count: SPACECRAFT.length,
        fill: () => this.craft(),
        live: true,
        has: (x) => SPACECRAFT.some((c) => c.id === x),
      },
    ];
    const pg = ctx.playground;
    if (pg)
      items.push('gap', {
        kind: 'action',
        id: 'playground',
        title: tx('Oyun alanı'),
        meta: 'P',
        hint: tx("Oyun alanı: Güneş Sistemi'ne kara delik, yıldız, gezegen ekle (P)"),
        run: () => pg.toggle(),
      });
    const menu = new DrillMenu(tx('Güneş Sistemi'), items);
    this.el = menu.el;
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
      run: () => void this.ctx.nav.flyTo(e),
    };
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
        run: () => {
          this.ensureCraftMode();
          void this.goInTime(craft).then(() => this.ctx.nav.flyTo(entry));
        },
      };
    };
    return CRAFT_ORDER.map((g) => ({
      title: t.craftGroups[g],
      rows: SPACECRAFT.filter((d) => craftGroup(d) === g)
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
    // Landers stay on the surface after their data: only before launch is there nothing to show.
    if (tr.covers(time.jd) || craft.onSurface(time.jd)) return;
    const { startJd, endJd } = tr.track;
    time.setJd(time.jd > endJd ? endJd - JUMP_MARGIN_D : startJd + JUMP_MARGIN_D);
  }
}
