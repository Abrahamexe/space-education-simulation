import { holeNameOf } from '../config/closeups';
import { groupOf, PLACE_GROUPS, scaleOfPlace, type PlaceGroup } from '../config/universeMenu';
import type { UniverseTarget } from '../universe/UniverseView';
import { DrillMenu, type DrillItem, type DrillPage, type DrillRow } from './DrillMenu';
import { crumbs, SCALE_IDS, type UniverseScale } from './scalePath';
import type { SearchItem } from './Search';
import { tx } from '../i18n/core.ts';

export interface MenuPlace {
  t: UniverseTarget;
  /** Local Group members: the catalogue's subgroup (MW, M31, Rest). */
  sub?: string;
}

/** Where `go` to a galaxy's black hole leads: the id of that view of it, and of its row. */
export const holeRow = (id: string) => `${id}-hole`;

const GROUP_NAME: Record<PlaceGroup, string> = {
  big: tx('Büyük galaksiler'),
  mwSats: tx('Samanyolu’nun uyduları'),
  clouds: tx('Macellan Bulutları’nda'),
  m31Sats: tx('Andromeda’nın uyduları'),
  edge: tx('Grubun diğer üyeleri'),
  near: tx('Yakın komşu galaksiler'),
  galaxies: tx('Galaksiler'),
  virgoGals: tx('Başak Kümesi’nin galaksileri'),
  odd: tx('Çarpışmalar ve tuhaf galaksiler'),
  groups: tx('Galaksi grupları'),
  clusters: tx('Kümeler ve üstkümeler'),
  holes: tx('Süper kütleli kara delikler'),
  walls: tx('Duvarlar ve yaylar'),
  voids: tx('Boşluklar'),
  lights: tx('Uzak ışıklar'),
};

/** What a heading holds, where its name does not say it all. */
const GROUP_HINT: Partial<Record<PlaceGroup, string>> = {
  clouds: tx('Uydu galaksilerimizdeki bulutsular ve yıldızlar'),
  near: tx('Yerel Grup’un üyesi değil, hemen ötesindeki gruplarda'),
  galaxies: tx('Yerel Grup’un ötesindeki ünlü galaksiler'),
  virgoGals: tx('En yakın büyük kümenin parlak üyeleri'),
  groups: tx('Birkaç büyük galaksi ve çevrelerindeki cüceler'),
  odd: tx('Birleşen, dağılan ve sıra dışı galaksiler'),
  clusters: tx('Yüzlerce galaksiyi bir arada tutan yapılar'),
  holes: tx('Galaksilerin merkezindeki devler'),
};

/** Swatch per kind of place (the map's own colours). */
export const PLACE_SWATCH: Record<string, string> = {
  home: '#f2b35e',
  galaxy: '#a9c8ff',
  cluster: '#ffd9a0',
  supercluster: '#ffd9a0',
  attractor: '#ffffff',
  wall: '#c7b4ff',
  void: '#6f7f9c',
  quasar: '#8fd0ff',
  evidence: '#8fb8ff',
  spot: '#5d8dff',
  edge: '#ff9d6b',
  blackhole: '#ff8c33',
  nebula: '#ff5c80',
  star: '#ffb27a',
};

/**
 * Left menu of the universe map: the places of the scale on screen, by kind; then, apart from them and
 * the same at every scale, what the map is and the lessons.
 */
export class UniverseMenu {
  readonly el: HTMLElement;
  private readonly menus = new Map<UniverseScale, DrillMenu>();
  private readonly places: SearchItem[] = [];
  private scale: UniverseScale | null = null;

  constructor(
    places: readonly MenuPlace[],
    private readonly learn: readonly DrillItem[],
    distance: (t: UniverseTarget) => string,
    onGo: (t: UniverseTarget, hole?: boolean) => void,
    /** Every named galaxy of Laniakea, one step behind its famous ones. */
    all: { page: DrillPage; onPage: (open: boolean) => void; has: (id: string) => boolean },
  ) {
    this.el = document.createElement('div');
    this.el.className = 'ux-left';
    const nameOf = (p: MenuPlace) => (p.t.def.kind === 'home' ? tx('Samanyolu') : p.t.def.name.replace(/ \(Wolf.*\)$/, ''));
    const row = (p: MenuPlace): DrillRow => ({
      id: p.t.def.id,
      name: nameOf(p),
      meta: p.t.def.kind === 'home' ? tx('biz') : distance(p.t),
      swatch: PLACE_SWATCH[p.t.def.kind] ?? '#fff',
      title: p.t.def.type,
      run: () => onGo(p.t),
    });
    // The black hole in the middle of a galaxy listed under another heading.
    const hole = (p: MenuPlace): DrillRow => ({ ...row(p), id: holeRow(p.t.def.id), name: holeNameOf(p.t.def.id)!, swatch: PLACE_SWATCH.blackhole, title: tx('Süper kütleli kara delik'), run: () => onGo(p.t, true) });
    const home = places.find((p) => p.t.def.kind === 'home');
    for (const scale of SCALE_IDS) {
      const here = places
        .filter((p) => p !== home && scaleOfPlace(p.t.def.id, p.t.distMpc) === scale)
        .sort((a, b) => a.t.distMpc - b.t.distMpc);
      const items: DrillItem[] = [];
      for (const g of PLACE_GROUPS) {
        const list = here.filter((p) => groupOf(p.t.def.kind, p.sub, p.t.def.id, p.t.def.group, p.t.distMpc) === g);
        // The Local Group has one besides our own: right under its galaxy, not under a heading for itself.
        const holes = g === (scale === 'local' ? 'big' : 'holes') ? here.filter((p) => holeNameOf(p.t.def.id) && !(g === 'holes' && list.includes(p))) : []; // a quasar is its hole: one row
        if (!list.length && !holes.length) continue;
        // Home heads the first list of every scale.
        const rows = holes.length && g === 'holes'
          ? [...list, ...holes].sort((a, b) => a.t.distMpc - b.t.distMpc).map((p) => (holes.includes(p) ? hole(p) : row(p)))
          : (items.length || !home ? list : [home, ...list]).flatMap((p) => (holes.includes(p) ? [row(p), hole(p)] : [row(p)]));
        const whole = g === 'galaxies' && scale === 'laniakea';
        items.push({
          id: g,
          title: GROUP_NAME[g],
          hint: GROUP_HINT[g],
          count: rows.length,
          fill: () => [{ rows, page: whole ? all.page : undefined }],
          ...(whole && { onPage: (p: string | null) => all.onPage(p !== null), has: (id: string) => all.has(id) || rows.some((r) => r.id === id) }),
        });
        for (const r of rows)
          if (r.id !== home?.t.def.id || scale === 'local')
            this.places.push({ id: r.id!, name: r.name, group: GROUP_NAME[g], meta: r.meta, words: r.title, go: r.run });
      }
      const menu = new DrillMenu(crumbs(scale).find((c) => c.current)!.name, [...items, 'gap', ...learn]);
      menu.el.hidden = true;
      this.menus.set(scale, menu);
      this.el.append(menu.el);
    }
  }

  /** Every place and lesson, for the search box. */
  searchItems(): SearchItem[] {
    const out = [...this.places];
    for (const it of this.learn) {
      if (it === 'gap') continue;
      if (it.kind === 'action') out.push({ id: it.id, name: it.title, group: tx('Bu harita'), go: it.run });
      else for (const g of it.fill()) for (const r of g.rows) out.push({ id: `${it.id}-${r.name}`, name: r.name, group: it.title, meta: r.meta, words: r.note, go: r.run });
    }
    return out;
  }

  /** Show the menu of a scale. */
  setScale(s: UniverseScale): void {
    if (s === this.scale) return;
    const from = this.scale ? this.menus.get(this.scale)?.section : null;
    this.scale = s;
    for (const [id, m] of this.menus) m.el.hidden = id !== s;
    // The open lessons stay open across scales: they are the same everywhere.
    const shared = from && this.learn.some((i) => i !== 'gap' && i.id === from);
    const m = this.menus.get(s)!;
    if (shared && m.section !== from) m.go(from);
    else if (!shared && m.section) m.back();
  }

  /** Mark the selected place (null: none). */
  refresh(id: string): void {
    for (const m of this.menus.values()) m.refresh(id);
  }

  setCurrent(id: string | null): void {
    for (const m of this.menus.values()) m.setCurrent(id);
  }
}
