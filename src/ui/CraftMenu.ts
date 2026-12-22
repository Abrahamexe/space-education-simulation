import { strings } from '../i18n';
import { SPACECRAFT, type CraftDef } from '../config/spacecraft';
import { julianToDate } from '../core/Time';
import type { Spacecraft } from '../spacecraft/Spacecraft';
import { icon } from './icons';
import { uiScale } from './UiScale';
import type { UiContext } from './context';

/** Window pixels (at zoom 1) the top bar takes. */
const TOP_CLEAR_PX = 72;
/** Window pixels (at zoom 1) the bottom band takes. */
const BOTTOM_CLEAR_PX = 100;
/** Days inside the data a time jump lands (ended missions: their last days). */
const JUMP_MARGIN_D = 2;

type Group = 'telescope' | 'near' | 'planetary' | 'surface' | 'small' | 'outer';

const GROUP_ORDER: Group[] = ['telescope', 'near', 'planetary', 'surface', 'small', 'outer'];
const PLANETARY = new Set(['messenger', 'bepicolombo', 'galileo', 'juno', 'cassini', 'clipper', 'juice']);
const SMALL = new Set(['dawn', 'osirisrex', 'rosetta', 'lucy', 'dart', 'hera']);
const OUTER = new Set(['voyager1', 'voyager2', 'pioneer10', 'pioneer11', 'newhorizons']);

function groupOf(def: CraftDef): Group {
  if (def.kind === 'telescope') return 'telescope';
  if (def.landed) return 'surface';
  if (PLANETARY.has(def.id)) return 'planetary';
  if (SMALL.has(def.id)) return 'small';
  if (OUTER.has(def.id)) return 'outer';
  return 'near';
}

/**
 * Puts a list next to its button: beside it when the button sits in the left
 * column (one body per line), centred above it in a bottom bar. Kept inside the
 * viewport (window pixels in, zoomed interface pixels out).
 */
export function placeMenu(pop: HTMLElement, button: HTMLElement): void {
  const z = uiScale.zoom;
  const r = button.getBoundingClientRect();
  const w = pop.getBoundingClientRect().width;
  if (button.closest('.hud-left, .ux-left') && getComputedStyle(button.parentElement as HTMLElement).flexDirection === 'column') {
    // Between the top bar and the bottom band.
    const lo = window.innerHeight - BOTTOM_CLEAR_PX * z;
    const maxH = Math.min(lo - TOP_CLEAR_PX * z, 560 * z);
    const top = Math.min(Math.max(r.top - 12 * z, TOP_CLEAR_PX * z), lo - maxH);
    pop.style.left = `${(r.right + 16 * z) / z}px`;
    pop.style.top = `${top / z}px`;
    pop.style.bottom = '';
    pop.style.maxHeight = `${maxH / z}px`;
    pop.style.transformOrigin = 'left center';
    return;
  }
  const x = Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), window.innerWidth - w - 8);
  pop.style.left = `${x / z}px`;
  pop.style.top = '';
  pop.style.bottom = `${(window.innerHeight - r.top + 10) / z}px`;
  pop.style.transformOrigin = '';
  // Not up into the top bar when the window is short.
  pop.style.maxHeight = `${Math.min(Math.max(r.top - 10 - TOP_CLEAR_PX * z, 120) / z, 520)}px`;
}

/**
 * "Uzay araçları" button at the end of the bottom navigation: opens a list of
 * the telescopes and probes above it. Choosing one switches the spacecraft
 * mode on (the craft are hidden otherwise) and flies there. Closes on Escape,
 * an outside click or a choice.
 */
export class CraftMenu {
  readonly button: HTMLButtonElement;
  private readonly pop: HTMLElement;

  constructor(
    private readonly ctx: UiContext,
    private readonly ensureMode: () => void,
  ) {
    const t = strings().nav;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav-item nav-craft';
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = `${icon('craft')}<span class="nav-label"></span>`;
    (b.lastElementChild as HTMLElement).textContent = t.craft;
    this.button = b;

    const pop = document.createElement('div');
    pop.className = 'craft-menu';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', t.craftMenu);
    pop.dataset.open = 'false';
    const groups = new Map<Group, CraftDef[]>();
    for (const def of SPACECRAFT) {
      const g = groupOf(def);
      groups.set(g, [...(groups.get(g) ?? []), def]);
    }
    for (const g of GROUP_ORDER) {
      const list = groups.get(g);
      if (!list) continue;
      const h = document.createElement('h3');
      h.textContent = t.craftGroups[g];
      pop.appendChild(h);
      for (const def of list) {
        const o = document.createElement('button');
        o.type = 'button';
        o.className = 'craft-option';
        o.dataset.id = def.id;
        o.innerHTML = '<span class="craft-dot" aria-hidden="true"></span><span class="craft-name"></span><span class="craft-year"></span>';
        (o.children[0] as HTMLElement).style.setProperty('--swatch', `rgb(${def.color.map((c) => Math.round(c * 255)).join(',')})`);
        (o.children[1] as HTMLElement).textContent = def.name;
        (o.children[2] as HTMLElement).textContent = def.launch.slice(0, 4);
        pop.appendChild(o);
      }
    }
    document.body.appendChild(pop);
    this.pop = pop;

    b.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    pop.addEventListener('click', (e) => {
      const o = (e.target as HTMLElement).closest('.craft-option') as HTMLElement | null;
      if (!o) return;
      const entry = this.ctx.nav.entry(o.dataset.id as string);
      this.close(false);
      if (!entry) return;
      this.ensureMode();
      void this.go(entry.body as Spacecraft).then(() => this.ctx.nav.flyTo(entry));
    });
    document.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      const n = e.target as Node;
      if (!pop.contains(n) && !b.contains(n)) this.close(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
    uiScale.onLayout(() => this.isOpen && this.place());
  }

  /**
   * A craft only exists within its data: a mission that has ended (Cassini)
   * or a date past the ephemeris moves the clock to the nearest day it has,
   * instead of flying to an empty spot.
   */
  private async go(craft: Spacecraft): Promise<void> {
    const tr = craft.trajectory;
    await tr.ready();
    const time = this.ctx.engine.time;
    // Landers stay on the surface after their data: only before launch is there nothing to show.
    if (tr.covers(time.jd) || craft.onSurface(time.jd)) return;
    const { startJd, endJd } = tr.track;
    time.setJd(time.jd > endJd ? endJd - JUMP_MARGIN_D : startJd + JUMP_MARGIN_D);
  }

  /** Mission span on each row; ended ones say so (choosing them moves the date). */
  private refresh(): void {
    const jd = this.ctx.engine.time.jd;
    const year = (j: number) => julianToDate(j).getUTCFullYear();
    for (const o of this.pop.querySelectorAll<HTMLElement>('.craft-option')) {
      const craft = this.ctx.nav.entry(o.dataset.id as string)?.body as Spacecraft | undefined;
      if (!craft) continue;
      const tr = craft.trajectory;
      const label = o.children[2] as HTMLElement;
      const launch = craft.def.launch.slice(0, 4);
      const ended = !tr.covers(jd) && jd > tr.track.endJd && !craft.def.norad && !craft.def.landed;
      o.dataset.ended = String(ended);
      const end = String(year(tr.track.endJd));
      // A mission that began and ended within one year (Artemis I) shows that year once.
      label.textContent = ended && end !== launch ? `${launch}–${end}` : launch;
      o.title = ended ? strings().nav.craftEnded(year(tr.track.endJd)) : '';
    }
  }

  private get isOpen(): boolean {
    return this.pop.dataset.open === 'true';
  }

  private place(): void {
    placeMenu(this.pop, this.button);
  }

  private open(): void {
    this.refresh();
    this.pop.dataset.open = 'true';
    this.button.setAttribute('aria-expanded', 'true');
    this.place();
    (this.pop.querySelector('.craft-option') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  private close(refocus = true): void {
    this.pop.dataset.open = 'false';
    this.button.setAttribute('aria-expanded', 'false');
    if (refocus) this.button.focus({ preventScroll: true });
  }
}
