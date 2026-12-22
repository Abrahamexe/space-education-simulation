import { groupOf, MAIN_PLACES, PLACE_GROUPS, scaleOfPlace, type PlaceGroup } from '../config/universeMenu';
import type { UniverseTarget } from '../universe/UniverseView';
import type { IconName } from './icons';
import { navFlyout, navRow, navSep, swatch } from './navFlyout';
import { SCALE_IDS, type UniverseScale } from './scalePath';
import { tx } from '../i18n/core.ts';

export interface MenuPlace {
  t: UniverseTarget;
  /** Local Group members: the catalogue's subgroup (MW, M31, Rest). */
  sub?: string;
}

/** A row of the "Öğren" list. */
export interface LearnRow {
  name: string;
  meta?: string;
  run: () => void;
}
export interface LearnGroup {
  title: string;
  rows: readonly LearnRow[];
}

const GROUP_LOOK: Record<PlaceGroup, readonly [string, IconName]> = {
  mwSats: [tx('Samanyolu’nun uyduları'), 'moon'],
  m31Sats: [tx('Andromeda’nın uyduları'), 'moon'],
  edge: [tx('Grubun kenarındakiler'), 'galaxy'],
  clusters: [tx('Kümeler ve üstkümeler'), 'region'],
  walls: [tx('Duvarlar ve yaylar'), 'path'],
  voids: [tx('Boşluklar'), 'orbits'],
  lights: [tx('Uzak ışıklar'), 'sparkle'],
  evidence: [tx('Karanlık madde kümeleri'), 'atom'],
};

/** Swatch per kind of place (the map's own colours). */
const SWATCH: Record<string, string> = {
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
};

/**
 * Left column of the universe map, built like the Solar System's: the places of the current scale one
 * per line, then icon groups that open a list beside the column, then "Öğren" (every lesson, film and
 * experiment in one list). Each scale has its own column; the camera's scale decides which one shows.
 */
export class UniverseMenu {
  readonly el: HTMLElement;
  private readonly navs = new Map<UniverseScale, HTMLElement>();
  private readonly rows: { id: string; el: HTMLButtonElement }[] = [];
  private readonly closers: (() => void)[] = [];
  private scale: UniverseScale | null = null;

  constructor(
    places: readonly MenuPlace[],
    learn: readonly LearnGroup[],
    distance: (t: UniverseTarget) => string,
    onGo: (t: UniverseTarget) => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'ux-left';
    const byId = new Map(places.map((p) => [p.t.def.id, p]));
    const nameOf = (p: MenuPlace) => (p.t.def.kind === 'home' ? tx('Samanyolu') : p.t.def.name.replace(/ \(Wolf.*\)$/, ''));

    for (const scale of SCALE_IDS) {
      const nav = document.createElement('nav');
      nav.className = 'nav';
      nav.setAttribute('aria-label', tx('Bu ölçekteki yerler'));
      const main = MAIN_PLACES[scale];
      for (const id of main) {
        const p = byId.get(id);
        if (!p) continue;
        const b = navRow(nameOf(p), swatch(SWATCH[p.t.def.kind] ?? '#fff'));
        b.title = p.t.def.type;
        b.addEventListener('click', () => onGo(p.t));
        this.rows.push({ id, el: b });
        nav.append(b);
      }
      nav.append(navSep());

      const rest = places
        .filter((p) => scaleOfPlace(p.t.def.id, p.t.distMpc) === scale && !main.includes(p.t.def.id))
        .sort((a, b) => a.t.distMpc - b.t.distMpc);
      for (const g of PLACE_GROUPS) {
        const list = rest.filter((p) => groupOf(p.t.def.kind, p.sub) === g);
        if (!list.length) continue;
        const [title, ic] = GROUP_LOOK[g];
        nav.append(
          this.flyout(title, ic, (pop, close) => {
            for (const p of list) {
              const o = this.option(nameOf(p), distance(p.t), SWATCH[p.t.def.kind]);
              o.title = p.t.def.type;
              o.addEventListener('click', () => {
                close();
                onGo(p.t);
              });
              this.rows.push({ id: p.t.def.id, el: o });
              pop.append(o);
            }
          }),
        );
      }
      nav.append(
        this.flyout(tx('Öğren'), 'learn', (pop, close) => {
          for (const g of learn) {
            const h = document.createElement('h3');
            h.textContent = g.title;
            pop.append(h);
            for (const r of g.rows) {
              const o = this.option(r.name, r.meta ?? '', undefined);
              o.addEventListener('click', () => {
                close();
                r.run();
              });
              pop.append(o);
            }
          }
        }),
      );
      nav.hidden = true;
      this.navs.set(scale, nav);
      this.el.append(nav);
    }
  }

  private option(name: string, meta: string, dot: string | undefined): HTMLButtonElement {
    const o = document.createElement('button');
    o.type = 'button';
    o.className = 'craft-option';
    o.innerHTML = `${dot ? `<span class="craft-dot" aria-hidden="true" style="--swatch:${dot}"></span>` : ''}<span class="craft-name"></span><span class="craft-year"></span>`;
    (o.querySelector('.craft-name') as HTMLElement).textContent = name;
    (o.querySelector('.craft-year') as HTMLElement).textContent = meta;
    return o;
  }

  private flyout(title: string, ic: IconName, fill: (pop: HTMLElement, close: () => void) => void): HTMLButtonElement {
    const f = navFlyout(title, ic, fill, { others: () => this.closeLists() });
    this.closers.push(f.close);
    return f.button;
  }

  closeLists(): void {
    this.closers.forEach((c) => c());
  }

  /** Show the column of a scale. */
  setScale(s: UniverseScale): void {
    if (s === this.scale) return;
    this.scale = s;
    this.closeLists();
    for (const [id, nav] of this.navs) nav.hidden = id !== s;
  }

  /** Mark the selected place (null: none). */
  setCurrent(id: string | null): void {
    for (const r of this.rows) r.el.setAttribute('aria-current', String(r.id === id));
  }
}
