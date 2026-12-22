import { icon } from './icons';
import { locale, tx } from '../i18n/core.ts';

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
  /** Other words the list's own search finds it by. */
  words?: string;
  run: () => void;
}

export interface DrillGroup {
  title?: string;
  rows: readonly DrillRow[];
  /** The whole catalogue these rows are picked from: opened by the last row of the group. */
  page?: DrillPage;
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
  /** Called with the catalogue on screen, and null when it closes. */
  onPage?: (page: string | null) => void;
}

/** A long list one step further in, written when it is first opened; it can be narrowed by typing. */
export interface DrillPage {
  id: string;
  title: string;
  /** Left out while it is not known yet. */
  count?: number;
  /** Where the list comes from, under the last row. */
  source?: string;
  rows: () => Promise<readonly DrillGroup[]>;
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

/** One of a menu's sides, each with its own headings. */
export interface DrillSide {
  place: string;
  items: readonly DrillItem[];
}

/** Rows written at once; the next lot follows as the list is scrolled. */
const LOT = 60;
const fold = (s: string) => s.toLocaleLowerCase(locale).normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');

const holdsId = (items: readonly DrillItem[], id: string, rows: (s: DrillSection) => readonly DrillGroup[]) =>
  items.some((i) => i !== 'gap' && i.kind !== 'action' && (i.has ? i.has(id) : !i.live && rows(i).some((g) => g.rows.some((r) => r.id === id))));

export class DrillMenu {
  readonly el: HTMLElement;
  private readonly head: HTMLElement;
  private readonly list: HTMLElement;
  private readonly foot: HTMLElement;
  private open: DrillSection | null = null;
  private current: string | null = null;
  private readonly filled = new Map<string, readonly DrillGroup[]>();
  private rootScroll = 0;
  private listScroll = 0;
  /** The open section's page (null: its own list), what is typed over it, and how to write more of it. */
  private page: DrillPage | null = null;
  private query = '';
  private more: (() => void) | null = null;

  private readonly sides: readonly DrillSide[];
  private place: string;
  private items: readonly DrillItem[];

  /** Several sides show as tabs in the place of the heading. */
  constructor(place: string, items: readonly DrillItem[], ...more: DrillSide[]) {
    this.place = place;
    this.items = items;
    this.sides = more.length ? [{ place, items }, ...more] : [];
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
    this.list.addEventListener('scroll', () => {
      const l = this.list;
      if (l.scrollTop + l.clientHeight > l.scrollHeight - 400 || (l.scrollWidth > l.clientWidth && l.scrollLeft + l.clientWidth > l.scrollWidth - 600)) this.more?.();
    }, { passive: true });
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
    this.turn(null);
    this.open = (items.find((i) => i !== 'gap' && i.kind !== 'action' && i.id === id) as DrillSection | undefined) ?? null;
    this.render(false);
  }

  /** Writes a section's list again (its data has arrived or changed), keeping the scroll. */
  refresh(id: string): void {
    this.filled.delete(id);
    if (this.open?.id !== id || this.page) return;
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
    // Picked on the map or in the search: the side it is listed on comes forward (not over an open list).
    const at = id && !this.open && !holdsId(this.items, id, (s) => this.groupsOf(s)) ? this.sides.find((s) => holdsId(s.items, id, (x) => this.groupsOf(x))) : undefined;
    if (at) return this.show(at);
    this.mark();
  }

  private show(side: DrillSide): void {
    const forward = this.sides.indexOf(side) > this.sides.findIndex((s) => s.items === this.items);
    this.place = side.place;
    this.items = side.items;
    this.close();
    this.rootScroll = 0;
    this.el.setAttribute('aria-label', side.place);
    this.render(true, forward);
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
    if (this.open && this.page) {
      const id = this.page.id;
      this.turn(null);
      this.open.onPage?.(null);
      this.render(true, false);
      this.list.scrollTop = this.listScroll;
      this.list.querySelector<HTMLElement>(`[data-page="${id}"]`)?.focus({ preventScroll: true });
      return;
    }
    const was = this.open?.id;
    this.close();
    this.render(true);
    this.list.scrollTop = this.rootScroll;
    if (this.el.contains(document.activeElement) || document.activeElement === document.body)
      this.list.querySelector<HTMLElement>(`[data-sec="${was}"]`)?.focus({ preventScroll: true });
  }

  private close(): void {
    if (this.page) this.open?.onPage?.(null);
    this.turn(null);
    this.open = null;
  }

  private turn(page: DrillPage | null): void {
    this.page = page;
    this.query = '';
    this.more = null;
  }

  /** Into the whole catalogue of a group. */
  private enter(p: DrillPage): void {
    this.listScroll = this.list.scrollTop;
    this.turn(p);
    this.open?.onPage?.(p.id);
    this.render(true, true);
  }

  /** The last row of a group: the way to all of its kind. */
  private allRow(p: DrillPage): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dm-row dm-all';
    b.dataset.page = p.id;
    b.innerHTML = `<span class="dm-name"></span><span class="dm-meta"></span><span class="dm-go" aria-hidden="true">${icon('next')}</span>`;
    (b.children[0] as HTMLElement).textContent = tx('Tüm katalog');
    (b.children[1] as HTMLElement).textContent = p.count?.toLocaleString(locale) ?? '';
    b.title = tx`${p.title}: bilinenlerin hepsi`;
    b.addEventListener('click', () => this.enter(p));
    return b;
  }

  /** The field that narrows a long list. */
  private finder(): HTMLElement {
    const box = document.createElement('label');
    box.className = 'dm-find';
    box.innerHTML = `${icon('search')}<input type="text" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search">`;
    const input = box.querySelector('input') as HTMLInputElement;
    input.placeholder = tx('Bu listede ara');
    input.setAttribute('aria-label', input.placeholder);
    input.addEventListener('input', () => {
      this.query = input.value;
      this.fillPage();
    });
    // Letters here are not the view's shortcuts; Escape and the arrows keep their meaning in the menu.
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && input.value) {
        input.value = this.query = '';
        this.fillPage();
      } else if (e.key === 'Escape' || e.key === 'ArrowDown') return;
      e.stopPropagation();
    });
    return box;
  }

  /** Writes the open page's rows, as many as are looked at. */
  private fillPage(): void {
    const p = this.page;
    if (!p) return;
    const note = (text: string, cls = 'dm-empty') => {
      const el = document.createElement('p');
      el.className = cls;
      el.textContent = text;
      return el;
    };
    const wipe = () => {
      this.list.replaceChildren();
      this.list.scrollTop = 0;
    };
    const write = (groups: readonly DrillGroup[]) => {
      if (this.page !== p) return;
      const q = fold(this.query.trim());
      // The name itself first, then what begins with it, then the rest; each near to far.
      const rank = (r: DrillRow) => {
        const name = fold(r.name);
        const words = fold(r.words ?? '');
        if (name === q || words === q) return 0;
        return name.startsWith(q) ? 1 : `${name} ${words}`.includes(q) ? 2 : 3;
      };
      // Rows, and before the first of each part its heading (none while something is typed).
      const all = groups.flatMap((g) => g.rows);
      const rows = q ? [0, 1, 2].flatMap((k) => all.filter((r) => rank(r) === k)) : all;
      const heads = new Map<number, string>();
      if (!q) {
        let at = 0;
        for (const g of groups) {
          if (g.title && g.rows.length) heads.set(at, g.title);
          at += g.rows.length;
        }
      }
      wipe();
      let i = 0;
      const end = p.source ? note(tx`Kaynak: ${p.source}`, 'dm-empty dm-source') : null;
      this.more = () => {
        if (i >= rows.length) return;
        const lot = document.createDocumentFragment();
        for (const stop = Math.min(rows.length, i + LOT); i < stop; i++) {
          const h = heads.get(i);
          if (h) lot.append(this.heading(h));
          lot.append(this.row(rows[i]));
        }
        if (end) end.before(lot);
        else this.list.append(lot);
        this.mark();
      };
      if (!rows.length) this.list.append(note(tx('Bu adla bir cisim yok.')));
      if (end) this.list.append(end);
      this.more();
    };
    if (!this.list.querySelector('.dm-row')) {
      wipe();
      this.list.append(note(tx('Yükleniyor…')));
    }
    p.rows().then(write, () => {
      if (this.page !== p) return;
      wipe();
      this.list.append(note(tx('Liste yüklenemedi. Yeniden açmayı dene.')));
    });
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

  private tabs(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'dm-tabs';
    el.setAttribute('role', 'tablist');
    for (const s of this.sides) {
      const on = s.items === this.items;
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.textContent = s.place;
      const pick = (to: DrillSide, keys = false) => {
        this.show(to);
        this.head.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true, focusVisible: keys } as FocusOptions);
      };
      b.addEventListener('click', () => !on && pick(s));
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        e.stopPropagation();
        const n = this.sides.length;
        pick(this.sides[(this.sides.indexOf(s) + (e.key === 'ArrowRight' ? 1 : n - 1)) % n], true);
      });
      el.append(b);
    }
    return el;
  }

  private render(moved: boolean, forward = !!this.open): void {
    this.head.replaceChildren();
    this.list.replaceChildren();
    this.list.scrollTop = 0;
    this.el.dataset.level = this.open ? 'list' : 'root';
    if (this.open) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dm-back';
      b.innerHTML = `${icon('back')}<span></span>`;
      const from = this.page ? this.open.title : this.place;
      (b.lastElementChild as HTMLElement).textContent = from;
      b.setAttribute('aria-label', tx`Geri: ${from}`);
      b.addEventListener('click', () => this.back());
      this.head.append(b, this.title(this.page?.title ?? this.open.title));
      if (this.page) {
        this.head.append(this.finder());
        this.fillPage();
        if (moved && this.el.contains(document.activeElement)) b.focus({ preventScroll: true });
        this.slide(moved, forward);
        return;
      }
      const groups = this.groupsOf(this.open);
      let n = 0;
      for (const g of groups) {
        if (!g.rows.length && !g.page) continue;
        if (g.title) this.list.append(this.heading(g.title));
        for (const r of g.rows) {
          this.list.append(this.row(r));
          n++;
        }
        if (g.page) this.list.append(this.allRow(g.page));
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
      this.head.append(cap, this.sides.length ? this.tabs() : this.title(this.place));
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
    this.slide(moved, forward);
    this.mark();
  }

  private slide(moved: boolean, forward: boolean): void {
    if (!moved) return;
    this.list.dataset.enter = forward ? 'next' : 'back';
    void this.list.offsetWidth;
    requestAnimationFrame(() => delete this.list.dataset.enter);
  }

  private heading(text: string): HTMLElement {
    const h = document.createElement('h3');
    h.className = 'dm-group';
    h.textContent = text;
    return h;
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
    // Selected, but listed only in a group's whole catalogue: that row carries the mark.
    const listed = !!id && !!this.list.querySelector(`.dm-row[data-id="${CSS.escape(id)}"]`);
    for (const b of this.list.querySelectorAll<HTMLElement>('.dm-row')) b.setAttribute('aria-current', String(!!id && (b.dataset.page ? !listed && id.startsWith(`cat-${b.dataset.page}-`) : b.dataset.id === id)));
    for (const b of this.list.querySelectorAll<HTMLElement>('.dm-sec')) {
      const s = this.items.find((i) => i !== 'gap' && i.id === b.dataset.sec);
      const holds = !!id && !!s && s !== 'gap' && s.kind !== 'action' && (s.has ? s.has(id) : !s.live && this.groupsOf(s).some((g) => g.rows.some((r) => r.id === id)));
      b.setAttribute('aria-current', String(holds));
    }
  }
}
