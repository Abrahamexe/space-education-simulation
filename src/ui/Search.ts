import { lessonSearch } from './lessons/lessons';
import { strings } from '../i18n';
import type { FocusEntry } from '../bodies/SolarSystem';
import { icon } from './icons';
import { isTypingOrChord } from './Toolbar';
import type { UiContext } from './context';
import { locale } from '../i18n/core.ts';

const GROUP_ORDER: FocusEntry['kind'][] = ['star', 'planet', 'dwarf', 'asteroid', 'comet', 'moon', 'region', 'craft'];

/** One thing that can be found. */
export interface SearchItem {
  id: string;
  name: string;
  /** Heading it is listed under. */
  group: string;
  /** Short words on the right. */
  meta?: string;
  /** Other words it answers to (its kind, its catalogue name). */
  words?: string;
  /** Name of the body it belongs to: found by that name too, after the rest. */
  parent?: string;
  /** One of thousands: listed only when something is typed. */
  quiet?: boolean;
  go: () => void;
}

/** The things of one view; the first source that is on answers. */
export interface SearchSource {
  on: () => boolean;
  items: () => SearchItem[];
  /** Things still being fetched (null: none): the list is written again when they are here. */
  more?: () => Promise<unknown> | null;
}

const MOST = 300;

/** Match quality, lower is better; moons of a matching planet come last. */
const enum Rank {
  Prefix,
  WordPrefix,
  Substring,
  Words,
  ParentMatch,
}

const FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** Turkish-aware folding: case and diacritics ("jupiter" finds Jüpiter, "gunes" Güneş). */
function fold(s: string): string {
  return s.toLocaleLowerCase(locale).replace(/[çğıöşüâîû]/g, (c) => FOLD[c]);
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/**
 * Find anything in the view on screen by typing a few letters: bodies and
 * spacecraft in the Solar System, stars and nebulae in the galaxy, places on
 * the universe map, everything in the sky. Combobox + listbox semantics; ↑/↓ move, Enter flies, Esc
 * closes. Opens with "/" or Ctrl+K. No open/close animation: it is a
 * keyboard-driven tool and must feel instant.
 */
export class Search {
  readonly el: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly dialog: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly list: HTMLElement;
  private results: SearchItem[] = [];
  private pool: SearchItem[] = [];
  private readonly sources: SearchSource[] = [];
  private active = 0;
  private readonly folded = new WeakMap<SearchItem, { name: string; words: string }>();

  constructor(private readonly ctx: UiContext) {
    const t = strings().search;
    const el = document.createElement('div');
    el.className = 'search';
    el.dataset.reveal = '';
    el.style.setProperty('--i', '1');
    el.innerHTML = `
      <button type="button" class="search-trigger" aria-haspopup="dialog" aria-expanded="false" aria-keyshortcuts="/ Control+K" title="${t.open} (/)">
        ${icon('search')}<span class="layer-label">${t.open}</span>
      </button>
      <div class="search-dialog" role="dialog" aria-label="${t.label}" data-open="false">
        <div class="search-field">
          ${icon('search')}
          <input type="text" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="search-list"
            placeholder="${t.placeholder}" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go">
        </div>
        <div class="search-list" id="search-list" role="listbox" aria-label="${t.label}"></div>
      </div>`;
    this.button = el.querySelector('.search-trigger') as HTMLButtonElement;
    this.dialog = el.querySelector('.search-dialog') as HTMLElement;
    this.input = el.querySelector('input') as HTMLInputElement;
    this.list = el.querySelector('.search-list') as HTMLElement;
    this.el = el;

    this.button.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    this.input.addEventListener('input', () => this.update(true));
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.list.addEventListener('click', (e) => {
      const opt = (e.target as HTMLElement).closest('[role="option"]') as HTMLElement | null;
      if (opt) this.choose(Number(opt.dataset.index));
    });
    this.list.addEventListener('pointermove', (e) => {
      const opt = (e.target as HTMLElement).closest('[role="option"]') as HTMLElement | null;
      if (opt) this.setActive(Number(opt.dataset.index), false);
    });
    document.addEventListener('pointerdown', (e) => {
      if (this.isOpen && !el.contains(e.target as Node)) this.close(false);
    });
    window.addEventListener('keydown', (e) => {
      if (this.isOpen) return;
      const slash = e.key === '/' && !isTypingOrChord(e);
      const ctrlK = (e.ctrlKey || e.metaKey) && e.code === 'KeyK';
      if (slash || ctrlK) {
        e.preventDefault();
        this.open();
      }
    });
  }

  /** Another view's things. */
  add(source: SearchSource): void {
    this.sources.push(source);
  }

  get isOpen(): boolean {
    return this.dialog.dataset.open === 'true';
  }

  open(): void {
    this.dialog.dataset.open = 'true';
    this.button.setAttribute('aria-expanded', 'true');
    this.input.value = '';
    const source = this.sources.find((x) => x.on());
    this.pool = source ? once([...source.items(), ...lessonSearch()]) : [...this.bodies(), ...(this.ctx.staged ?? []).flatMap((l) => l.searchItems()), ...lessonSearch()];
    void source?.more?.()?.then(() => {
      if (!this.isOpen || !source.on()) return;
      this.pool = once([...source.items(), ...lessonSearch()]);
      if (this.input.value.trim()) this.update(false);
    });
    this.update(true);
    this.input.focus();
  }

  close(returnFocus = true): void {
    this.dialog.dataset.open = 'false';
    this.button.setAttribute('aria-expanded', 'false');
    if (returnFocus) this.button.focus();
  }

  private onKey(e: KeyboardEvent): void {
    // Keep app shortcuts (Space, digits, letters) out of the text field.
    e.stopPropagation();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = this.results.length;
      if (n) this.setActive((this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n, true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.results.length) this.choose(this.active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }

  private choose(i: number): void {
    const entry = this.results[i];
    if (!entry) return;
    this.close(false);
    this.input.blur();
    entry.go();
  }

  /** The Solar System's own: bodies by kind, then spacecraft. */
  private bodies(): SearchItem[] {
    const t = strings().search;
    const all = this.ctx.system.focusables;
    const names = new Map(all.map((e) => [e.id, e.name]));
    return all
      // Spacecraft are always found: choosing one opens their mode, on a date it has. Other bodies not there yet are left out.
      .filter((e) => e.kind === 'craft' || !(e.body as { hidden?: boolean }).hidden)
      .sort((a, b) => GROUP_ORDER.indexOf(a.kind) - GROUP_ORDER.indexOf(b.kind))
      .map((e) => {
        const parent = e.parent ? (names.get(e.parent) ?? '') : undefined;
        return { id: e.id, name: e.name, words: e.id, group: t.groups[e.kind], meta: parent, parent, go: () => (e.kind === 'craft' && this.ctx.openCraft ? this.ctx.openCraft(e.id) : e.kind === 'region' && this.ctx.openRegion ? this.ctx.openRegion(e.id) : void this.ctx.nav.flyTo(e)) };
      });
  }

  /** "Messier 87", "M 87" and "M87" are one name. */
  private static squash(s: string): string {
    return s.replace(/\bmessier\s*(?=\d)/g, 'm').replace(/\b(m|ngc|ic|hd|hip|sh2|gj|psr)\s+(?=[\dbj])/g, '$1');
  }

  /** Rank everything against the query; an empty query lists it all by group. */
  private match(query: string): SearchItem[] {
    const q = Search.squash(fold(query.trim()));
    if (!q) return this.pool.filter((e) => !e.quiet);
    const ranked: { e: SearchItem; rank: Rank; i: number }[] = [];
    this.pool.forEach((e, i) => {
      let f = this.folded.get(e);
      if (!f) this.folded.set(e, (f = { name: Search.squash(fold(e.name)), words: Search.squash(fold(e.words ?? '')) }));
      const { name } = f;
      let rank: Rank | null = null;
      if (name.startsWith(q)) rank = Rank.Prefix;
      else if (name.split(/[\s'’-]+/).some((w) => w.startsWith(q))) rank = Rank.WordPrefix;
      else if (name.includes(q)) rank = Rank.Substring;
      else if (f.words.includes(q)) rank = Rank.Words;
      else if (e.parent && fold(e.parent).startsWith(q)) rank = Rank.ParentMatch;
      if (rank !== null) ranked.push({ e, rank, i });
    });
    // Each heading once: the group of the best match first, its best matches first.
    ranked.sort((a, b) => a.rank - b.rank || a.i - b.i);
    const groups = [...new Set(ranked.map((r) => r.e.group))];
    ranked.sort((a, b) => groups.indexOf(a.e.group) - groups.indexOf(b.e.group) || a.rank - b.rank || a.i - b.i);
    // More than anyone scrolls through; a longer word narrows it.
    return ranked.slice(0, MOST).map((r) => r.e);
  }

  private update(resetActive: boolean): void {
    const t = strings().search;
    this.results = this.match(this.input.value);
    if (resetActive) this.active = 0;
    if (!this.results.length) {
      this.list.innerHTML = `<p class="search-empty">${t.empty}</p>`;
      this.input.removeAttribute('aria-activedescendant');
      return;
    }
    let html = '';
    let last: string | null = null;
    this.results.forEach((e, i) => {
      if (e.group !== last) {
        html += `<p class="search-group" role="presentation">${esc(e.group)}</p>`;
        last = e.group;
      }
      const meta = e.meta ? `<span class="search-meta">${esc(e.meta)}</span>` : '';
      html += `<div class="search-option" role="option" id="search-opt-${i}" data-index="${i}" aria-selected="false"><span>${esc(e.name)}</span>${meta}</div>`;
    });
    this.list.innerHTML = html;
    this.setActive(this.active, true);
  }

  private setActive(i: number, scroll: boolean): void {
    this.list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    this.active = i;
    const opt = this.list.querySelector(`[data-index="${i}"]`) as HTMLElement | null;
    if (!opt) return;
    opt.setAttribute('aria-selected', 'true');
    this.input.setAttribute('aria-activedescendant', opt.id);
    if (scroll) opt.scrollIntoView({ block: 'nearest' });
  }
}

/** A thing listed by the menu and by its own show is one thing: it answers to the words of both. */
function once(items: SearchItem[]): SearchItem[] {
  const seen = new Map<string, SearchItem>();
  for (const e of items) {
    const key = `${e.id}|${e.name}`;
    const was = seen.get(key);
    seen.set(key, was ? { ...was, words: `${was.words ?? ''} ${e.words ?? ''}` } : e);
  }
  return [...seen.values()];
}
