import { Color } from 'three';
import type { FocusEntry } from '../bodies/SolarSystem';
import { CelestialBody } from '../bodies/CelestialBody';
import { icon, type IconName } from './icons';
import { placeMenu } from './CraftMenu';
import type { UiContext } from './context';
import { tx } from '../i18n/core.ts';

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

/**
 * Sub-groups of the small-body list (the data's `group`), in the order met going out from the Sun.
 * Each is headed like a planet's moons.
 */
const GROUPS: readonly (readonly [string, string])[] = [
  ['nea', tx('Dünya’ya yakın')],
  ['main', tx('Ana kuşak')],
  ['trojan', tx('Jüpiter Truva asteroitleri')],
  ['centaur', tx('Kentaurlar (Satürn–Uranüs arası)')],
  ['kuiper', tx('Kuiper kuşağı')],
  ['detached', tx('Kuiper kuşağının ötesi')],
  ['interstellar', tx('Yıldızlararası ziyaretçi')],
];

export interface BodyMenuDef {
  /** Selection kinds that light this button up. */
  kinds: FocusEntry['kind'][];
  label: string;
  icon: IconName;
}

/**
 * One section of the left column (moons, dwarf planets, asteroids, comets): a
 * button that opens a list beside it, like the spacecraft list. Moons come
 * grouped under their planet. Choosing a row flies there; Escape, an outside
 * click or a choice closes it.
 */
export class BodyMenu {
  readonly button: HTMLButtonElement;
  private readonly pop: HTMLElement;

  constructor(
    private readonly ctx: UiContext,
    readonly def: BodyMenuDef,
  ) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav-item nav-craft nav-group';
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = `${icon(def.icon)}<span class="nav-label"></span>`;
    (b.lastElementChild as HTMLElement).textContent = def.label;
    this.button = b;

    const pop = document.createElement('div');
    pop.className = 'craft-menu';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', def.label);
    pop.dataset.open = 'false';
    document.body.appendChild(pop);
    this.pop = pop;
    this.build();

    b.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    pop.addEventListener('click', (e) => {
      const o = (e.target as HTMLElement).closest('.craft-option') as HTMLElement | null;
      if (!o) return;
      const entry = this.ctx.nav.entry(o.dataset.id as string);
      this.close(false);
      if (entry) void this.ctx.nav.flyTo(entry);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      const n = e.target as Node;
      if (!pop.contains(n) && !b.contains(n)) this.close(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
  }

  private build(): void {
    const all = this.ctx.system.focusables.filter((e) => this.def.kinds.includes(e.kind));
    const names = new Map(this.ctx.system.focusables.map((e) => [e.id, e.name]));
    // Moons under their planet; small bodies under their group (data `group`), in GROUPS order.
    const groupOf = (e: FocusEntry): string => {
      if (e.kind === 'moon') return e.parent ?? '';
      const g = e.body instanceof CelestialBody ? (e.body.desc as { group?: string }).group : undefined;
      return g ? `group:${g}` : '';
    };
    const groups = new Map<string, FocusEntry[]>();
    for (const e of all) {
      const g = groupOf(e);
      groups.set(g, [...(groups.get(g) ?? []), e]);
    }
    const rank = (g: string) => {
      const i = GROUPS.findIndex(([k]) => `group:${k}` === g);
      return i < 0 ? -1 : i;
    };
    const ordered = [...groups].sort((a, b) => (a[0].startsWith('group:') && b[0].startsWith('group:') ? rank(a[0]) - rank(b[0]) : 0));
    for (const [g, list] of ordered) {
      if (g) {
        const h = document.createElement('h3');
        h.textContent = g.startsWith('group:') ? (GROUPS.find(([k]) => `group:${k}` === g)?.[1] ?? '') : (names.get(g) ?? g);
        this.pop.appendChild(h);
      }
      for (const e of list) {
        const o = document.createElement('button');
        o.type = 'button';
        o.className = 'craft-option';
        o.dataset.id = e.id;
        o.innerHTML = '<span class="craft-dot" aria-hidden="true"></span><span class="craft-name"></span><span class="craft-year"></span>';
        const color = e.body instanceof CelestialBody ? `#${new Color(...e.body.desc.render.orbitColor).getHexString()}` : '#9aa4b2';
        (o.children[0] as HTMLElement).style.setProperty('--swatch', color);
        (o.children[1] as HTMLElement).textContent = e.name;
        (o.children[2] as HTMLElement).textContent = INTERSTELLAR.has(e.id) && e.kind === 'comet' ? tx('yıldızlararası') : (TAGS[e.id] ?? '');
        this.pop.appendChild(o);
      }
    }
  }

  get isOpen(): boolean {
    return this.pop.dataset.open === 'true';
  }

  private open(): void {
    // Hidden bodies (not yet discovered, past their data) are not listed.
    for (const o of this.pop.querySelectorAll<HTMLElement>('.craft-option')) {
      const body = this.ctx.nav.entry(o.dataset.id as string)?.body as { hidden?: boolean } | undefined;
      o.hidden = !!body?.hidden;
    }
    this.pop.dataset.open = 'true';
    this.button.setAttribute('aria-expanded', 'true');
    placeMenu(this.pop, this.button);
    (this.pop.querySelector('.craft-option:not([hidden])') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  close(refocus = true): void {
    if (!this.isOpen) return;
    this.pop.dataset.open = 'false';
    this.button.setAttribute('aria-expanded', 'false');
    if (refocus) this.button.focus({ preventScroll: true });
  }
}
