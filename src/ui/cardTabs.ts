import { icon } from './icons';
import { tx } from '../i18n/core.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export type TabId = 'summary' | 'numbers' | 'moons' | 'compare' | 'story' | 'science';
const NAMES: Record<TabId, string> = {
  summary: tx('Özet'),
  numbers: tx('Sayılar'),
  moons: tx('Uydular'),
  compare: tx('Kıyas'),
  story: tx('Hikâye'),
  science: tx('Bilimsel'),
};

/** The tab last chosen: the next card opens on it when it has one. */
let last: TabId = 'summary';

/** First sentence of a text (abbreviations and decimals do not end one), and the rest. */
export function firstSentence(text: string): [string, string] {
  const re = /[.!?…]["”’)]*\s+(?=["“‘(]?[A-ZÇĞİÖŞÜ0-9])/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const head = text.slice(0, m.index + m[0].trimEnd().length);
    // "2MASS J1808 vb. " or "St. " or "10. yüzyıl": carry on.
    if (head.length < 28 || /(^|[\s(])(\p{L}{1,3}|\d+)\.$/u.test(head)) continue;
    return [head, text.slice(m.index + m[0].length)];
  }
  return [text, ''];
}

/** Tab strip and panes; a card with one pane has no strip. Wire it with `wireTabs`. */
export function tabsHtml(panes: readonly (readonly [TabId, string])[]): string {
  const live = panes.filter(([, html]) => html.trim());
  const on = live.some(([id]) => id === last) ? last : (live[0]?.[0] ?? 'summary');
  const strip =
    live.length > 1
      ? `<div class="ct-tabs" role="tablist">${live.map(([id]) => `<button type="button" role="tab" data-ct="${id}" aria-selected="${id === on}" tabindex="${id === on ? 0 : -1}">${NAMES[id]}</button>`).join('')}</div>`
      : '';
  return strip + live.map(([id, html]) => `<div class="ct-pane" role="tabpanel" data-pane="${id}" aria-label="${NAMES[id]}"${id === on ? '' : ' hidden'}>${html}</div>`).join('');
}

/** Shows a tab (no change when the card has none by that name). */
export function showTab(root: HTMLElement, id: TabId): void {
  const tabs = [...root.querySelectorAll<HTMLElement>('[data-ct]')];
  if (!tabs.some((b) => b.dataset.ct === id)) return;
  for (const b of tabs) {
    const on = b.dataset.ct === id;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  for (const p of root.querySelectorAll<HTMLElement>('.ct-pane')) p.hidden = p.dataset.pane !== id;
}

/** Click and ← → on the strip. Call once per card element. */
export function wireTabs(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ct]');
    if (!b) return;
    last = b.dataset.ct as TabId;
    showTab(root, last);
  });
  root.addEventListener('keydown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ct]');
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!b || !step) return;
    e.preventDefault();
    e.stopPropagation();
    const tabs = [...root.querySelectorAll<HTMLElement>('[data-ct]')];
    const next = tabs[(tabs.indexOf(b) + step + tabs.length) % tabs.length];
    next.click();
    next.focus();
  });
}

export function statsHtml(stats: readonly (readonly [string, string])[], main = false): string {
  return stats.length ? `<dl class="${main ? 'ct-main' : 'stats'}">${stats.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : '';
}

export interface FactsCard {
  type?: string;
  name: string;
  text: string;
  stats: readonly (readonly [string, string])[];
  dyk?: readonly [string, string];
  note?: string;
  /** Buttons under the first sentence (ways to look at the thing). */
  views?: HTMLElement;
  /** The "Bilimsel" tab (science.ts). */
  science?: string;
  close: readonly [string, () => void];
}

const wired = new WeakSet<HTMLElement>();

/** Card of a thing on the galaxy or universe map: name, one sentence, four numbers, the rest in tabs. */
export function factsCard(card: HTMLElement, c: FactsCard): void {
  const [lead, rest] = firstSentence(c.text);
  const note = c.note ? `<p class="galaxy-card-note">${esc(c.note)}</p>` : '';
  const dyk = c.dyk ? `<p class="galaxy-card-dyk"><b>${esc(c.dyk[0])}</b> ${esc(c.dyk[1])}</p>` : '';
  const story = rest ? `<p class="galaxy-card-text">${esc(rest)}</p>` : '';
  const summary = statsHtml(c.stats.slice(0, 4), true) + dyk;
  card.innerHTML = `
    <div class="galaxy-card-head">
      <div>${c.type ? `<p class="galaxy-card-type">${esc(c.type)}</p>` : ''}<h3>${esc(c.name)}</h3></div>
      <button type="button" class="btn-icon" data-card-close aria-label="${esc(c.close[0])}">${icon('close')}</button>
    </div>
    <p class="ct-lead">${esc(lead)}</p>
    ${summary || c.science ? tabsHtml([['summary', summary + (story ? '' : note)], ['numbers', c.stats.length > 4 ? statsHtml(c.stats) : ''], ['story', story ? story + note : ''], ['science', c.science ?? '']]) : story + note}`;
  if (c.views) card.querySelector('.ct-lead')!.after(c.views);
  (card.querySelector('[data-card-close]') as HTMLElement).addEventListener('click', c.close[1]);
  if (!wired.has(card)) {
    wired.add(card);
    wireTabs(card);
  }
  card.scrollTop = 0;
}
