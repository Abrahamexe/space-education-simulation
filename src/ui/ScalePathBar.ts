import { crumbs, type Level } from './scalePath';
import { tx } from '../i18n/core.ts';

/**
 * The bottom band's scale path: "Evren / … / Samanyolu / Güneş Sistemi / Mars". Each level is a
 * button that takes you there; the current level is framed; `leaf` (the focused body) is plain text.
 */
export class ScalePathBar {
  readonly el: HTMLElement;
  private here: Level | null = null;
  private leaf = '';

  constructor(private readonly onGo: (level: Level) => void) {
    const el = document.createElement('nav');
    el.className = 'scale-path';
    el.setAttribute('aria-label', tx('Ölçek yolu'));
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
      if (b && b.getAttribute('aria-current') !== 'location') this.onGo(b.dataset.level as Level);
    });
    this.el = el;
    // When the band is narrow, whole crumbs give way from the wide end (never half a word).
    new ResizeObserver(() => this.fit()).observe(el);
  }

  set(here: Level, leaf = ''): void {
    if (here === this.here && leaf === this.leaf) return;
    this.here = here;
    this.leaf = leaf;
    const parts = crumbs(here).map(
      (c) =>
        `<button type="button" class="sp-crumb" data-level="${c.level}"${c.current ? ' aria-current="location"' : ''}>${c.name}</button>`,
    );
    if (leaf) parts.push(`<span class="sp-leaf">${leaf.replace(/[<>&]/g, '')}</span>`);
    this.el.innerHTML =
      `<span class="sp-more" aria-hidden="true" hidden>…</span>` + parts.join('<span class="sp-sep" aria-hidden="true">/</span>');
    this.fit();
  }

  /** Hides the widest-scale crumbs (and their separators) until the rest fits; an ellipsis marks the cut. */
  private fit(): void {
    const el = this.el;
    const kids = [...el.children] as HTMLElement[];
    for (const k of kids) k.hidden = false;
    const more = kids[0];
    more.hidden = true;
    // The path is end-aligned, so it overflows on the left, where scrollWidth does not see it:
    // compare the first and last visible children with the box.
    const overflows = () => {
      const box = el.getBoundingClientRect();
      const shown = kids.filter((k) => !k.hidden);
      if (!box.width || !shown.length) return false;
      return shown[0].getBoundingClientRect().left < box.left - 0.5 || shown[shown.length - 1].getBoundingClientRect().right > box.right + 0.5;
    };
    if (!overflows()) return;
    more.hidden = false;
    // Crumb, separator, crumb, ...: drop pairs from the front.
    for (let i = 1; i + 1 < kids.length && overflows(); i += 2) {
      // Keep the current level and the one above it: the way up must stay one click away. If even
      // that does not fit, the overflow stays and UiScale stacks the bottom band instead.
      if (kids[i].getAttribute('aria-current') === 'location' || kids[i + 2]?.getAttribute('aria-current') === 'location') break;
      kids[i].hidden = true;
      kids[i + 1].hidden = true;
    }
    // Still too wide: drop from the narrow end (the focused body, then levels below the current one).
    for (let i = kids.length - 1; i > 1 && overflows(); i -= 2) {
      if (kids[i].getAttribute('aria-current') === 'location') break;
      kids[i].hidden = true;
      kids[i - 1].hidden = true;
    }
  }
}
