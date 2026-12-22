import { icon } from './icons';
import { tx } from '../i18n/core.ts';

/**
 * The left menu of every view: where you are, then a handful of headings. A heading replaces the list
 * with its own in the same place; the arrow on top goes back. No boxes beside the column.
 */

export interface DrillRow {
  /** Marks the row while this thing is selected. */
  id?: string;
  name: string;
  /** Short figure or word on the right. */
  meta?: string;
  /** A second line under the name. */
  note?: string;
  /** The thing's colour on the map. */
  swatch?: string;
  title?: string;
  run: () => void;
}

export interface DrillGroup {
  title?: string;
  rows: readonly DrillRow[];
}

export interface DrillSection {
  kind?: 'section';
  id: string;
  title: string;
  /** Shown beside the heading; left out when the list changes by the minute. */
  count?: number | string;
  /** What the heading is about (tooltip). */
  hint?: string;
  /** Written once, or each time it opens (`live`). */
  fill: () => readonly DrillGroup[];
  live?: boolean;
  /** Whether a selected thing belongs under this heading, for lists written anew each time. */
  has?: (id: string) => boolean;
  empty?: string;
}

/** A heading that does something itself instead of opening a list. */
export interface DrillAction {
  kind: 'action';
  id: string;
  title: string;
  meta?: string;
  hint?: string;
  run: () => void;
}

export type DrillItem = DrillSection | DrillAction | 'gap';

export class DrillMenu {
  readonly el: HTMLElement;
  private readonly head: HTMLElement;
  private readonly list: HTMLElement;
  private readonly foot: HTMLElement;
  private open: DrillSection | null = null;
  private current: string | null = null;
  private readonly filled = new Map<string, readonly DrillGroup[]>();
  private rootScroll = 0;

  constructor(
    private readonly place: string,
    private items: readonly DrillItem[],
  ) {
    const el = document.createElement('nav');
    el.className = 'dm';
    el.setAttribute('aria-label', place);
    this.head = document.createElement('div');
    this.head.className = 'dm-head';
    this.list = document.createElement('div');
    this.list.className = 'dm-list';
    this.foot = document.createElement('p');
    this.foot.className = 'dm-foot';
    this.foot.hidden = true;
    el.append(this.head, this.list, this.foot);
    this.el = el;
    el.addEventListener('keydown', (e) => {
      // From inside a list, Escape and ← go back to the headings first.
      if (!this.open || (e.key !== 'Escape' && e.key !== 'ArrowLeft')) return this.arrows(e);
      e.stopPropagation();
      this.back();
    });
    this.render(false);
  }

  get section(): string | null {
    return this.open?.id ?? null;
  }

  /** New headings (another scale, data that has arrived). */
  setItems(items: readonly DrillItem[]): void {
    this.items = items;
    this.filled.clear();
    const id = this.open?.id;
    this.open = (items.find((i) => i !== 'gap' && i.kind !== 'action' && i.id === id) as DrillSection | undefined) ?? null;
    this.render(false);
  }

  /** Writes a section's list again (its data has arrived or changed), keeping the scroll. */
  refresh(id: string): void {
    this.filled.delete(id);
    if (this.open?.id !== id) return;
    const y = this.list.scrollTop;
    this.render(false);
    this.list.scrollTop = y;
  }

  /** A line under the menu (null: none). */
  setFoot(text: string | null): void {
    this.foot.hidden = !text;
    if (this.foot.textContent !== (text ?? '')) this.foot.textContent = text ?? '';
  }

  /** Mark what is selected: its row, and the heading it belongs to. */
  setCurrent(id: string | null): void {
    if (id === this.current) return;
    this.current = id;
    this.mark();
  }

  /** Changes a row on screen in place (figures that move by the second). */
  patch(id: string, o: { meta: string; title: string; dim: boolean }): void {
    const b = this.list.querySelector<HTMLElement>(`.dm-row[data-id="${id}"]`);
    if (!b) return;
    const m = b.querySelector('.dm-meta') as HTMLElement;
    if (m.textContent !== o.meta) m.textContent = o.meta;
    if (b.title !== o.title) b.title = o.title;
    b.dataset.dim = String(o.dim);
  }

  go(id: string): void {
    const s = this.items.find((i) => i !== 'gap' && i.kind !== 'action' && i.id === id) as DrillSection | undefined;
    if (!s) return;
    if (!this.open) this.rootScroll = this.list.scrollTop;
    this.open = s;
    this.render(true);
    (this.list.querySelector('[aria-current="true"]') as HTMLElement | null)?.scrollIntoView({ block: 'center', inline: 'center' });
  }

  back(): void {
    const was = this.open?.id;
    this.open = null;
    this.render(true);
    this.list.scrollTop = this.rootScroll;
    if (this.el.contains(document.activeElement) || document.activeElement === document.body)
      this.list.querySelector<HTMLElement>(`[data-sec="${was}"]`)?.focus({ preventScroll: true });
  }

  private arrows(e: KeyboardEvent): void {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...this.el.querySelectorAll<HTMLElement>('button')];
    const i = rows.indexOf(document.activeElement as HTMLElement);
    const next = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
    if (i < 0 || !next) return;
    e.preventDefault();
    next.focus();
  }

  private groupsOf(s: DrillSection): readonly DrillGroup[] {
    if (s.live) return s.fill();
    let g = this.filled.get(s.id);
    if (!g) this.filled.set(s.id, (g = s.fill()));
    return g;
  }

  private render(moved: boolean): void {
    const forward = !!this.open;
    this.head.replaceChildren();
    this.list.replaceChildren();
    this.list.scrollTop = 0;
    this.el.dataset.level = forward ? 'list' : 'root';
    if (this.open) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dm-back';
      b.innerHTML = `${icon('back')}<span></span>`;
      (b.lastElementChild as HTMLElement).textContent = this.place;
      b.setAttribute('aria-label', tx`Geri: ${this.place}`);
      b.addEventListener('click', () => this.back());
      this.head.append(b, this.title(this.open.title));
      const groups = this.groupsOf(this.open);
      let n = 0;
      for (const g of groups) {
        if (!g.rows.length) continue;
        if (g.title) {
          const h = document.createElement('h3');
          h.className = 'dm-group';
          h.textContent = g.title;
          this.list.append(h);
        }
        for (const r of g.rows) {
          this.list.append(this.row(r));
          n++;
        }
      }
      if (!n && this.open.empty) {
        const p = document.createElement('p');
        p.className = 'dm-empty';
        p.textContent = this.open.empty;
        this.list.append(p);
      }
      if (moved && this.el.contains(document.activeElement)) b.focus({ preventScroll: true });
    } else {
      const cap = document.createElement('p');
      cap.className = 'dm-here';
      cap.textContent = tx('Buradasınız');
      this.head.append(cap, this.title(this.place));
      for (const it of this.items) {
        if (it === 'gap') {
          const s = document.createElement('span');
          s.className = 'dm-gap';
          s.setAttribute('aria-hidden', 'true');
          this.list.append(s);
          continue;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dm-sec';
        b.dataset.sec = it.id;
        b.innerHTML = `<span class="dm-name"></span><span class="dm-meta"></span><span class="dm-go" aria-hidden="true">${it.kind === 'action' ? '' : icon('next')}</span>`;
        (b.children[0] as HTMLElement).textContent = it.title;
        (b.children[1] as HTMLElement).textContent = String((it.kind === 'action' ? it.meta : it.count) ?? '');
        if (it.hint) b.title = it.hint;
        b.addEventListener('click', () => (it.kind === 'action' ? it.run() : this.go(it.id)));
        this.list.append(b);
      }
    }
    if (moved) {
      this.list.dataset.enter = forward ? 'next' : 'back';
      void this.list.offsetWidth;
      requestAnimationFrame(() => delete this.list.dataset.enter);
    }
    this.mark();
  }

  private title(text: string): HTMLElement {
    const h = document.createElement('h2');
    h.className = 'dm-title';
    h.textContent = text;
    return h;
  }

  private row(r: DrillRow): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dm-row';
    if (r.id) b.dataset.id = r.id;
    b.innerHTML = `${r.swatch ? `<span class="dm-dot" aria-hidden="true" style="--swatch:${r.swatch}"></span>` : ''}<span class="dm-name"></span><span class="dm-meta"></span>`;
    const name = b.querySelector('.dm-name') as HTMLElement;
    name.textContent = r.name;
    if (r.note) {
      const s = document.createElement('small');
      s.textContent = r.note;
      name.append(s);
    }
    (b.querySelector('.dm-meta') as HTMLElement).textContent = r.meta ?? '';
    if (r.title) b.title = r.title;
    b.addEventListener('click', () => r.run());
    return b;
  }

  private mark(): void {
    const id = this.current;
    for (const b of this.list.querySelectorAll<HTMLElement>('.dm-row')) b.setAttribute('aria-current', String(!!id && b.dataset.id === id));
    for (const b of this.list.querySelectorAll<HTMLElement>('.dm-sec')) {
      const s = this.items.find((i) => i !== 'gap' && i.id === b.dataset.sec);
      const holds = !!id && !!s && s !== 'gap' && s.kind !== 'action' && (s.has ? s.has(id) : !s.live && this.groupsOf(s).some((g) => g.rows.some((r) => r.id === id)));
      b.setAttribute('aria-current', String(holds));
    }
  }
}
