import { crumbs, type Level } from './scalePath';
import { icon } from './icons';
import { tx } from '../i18n/core.ts';

/** The open row closes by itself this long after the pointer leaves it. */
const LEAVE_MS = 1600;

/**
 * The scales, as one button in the bottom band. At rest it shows the scale you are in between its two
 * neighbours (each takes you there); pressed, it opens to both sides over all seven, and closes again on
 * a choice, a click elsewhere, Escape or when the pointer has left.
 */
export class ScalePathBar {
  readonly el: HTMLElement;
  private here: Level | null = null;
  private timer = 0;

  constructor(private readonly onGo: (level: Level) => void) {
    const el = document.createElement('nav');
    el.className = 'sp';
    el.dataset.open = 'false';
    el.setAttribute('aria-label', tx('Ölçek yolu'));
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
      if (!b) return;
      if (b.getAttribute('aria-current') === 'location') return this.setOpen(!this.isOpen);
      this.setOpen(false);
      this.onGo(b.dataset.level as Level);
    });
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || !this.isOpen) return;
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.setOpen(false), LEAVE_MS);
    });
    el.addEventListener('pointerenter', () => window.clearTimeout(this.timer));
    document.addEventListener('pointerdown', (e) => {
      if (this.isOpen && !el.contains(e.target as Node)) this.setOpen(false);
    });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !this.isOpen) return;
        e.stopImmediatePropagation();
        this.setOpen(false);
      },
      { capture: true },
    );
    this.el = el;
  }

  get isOpen(): boolean {
    return this.el.dataset.open === 'true';
  }

  private setOpen(open: boolean): void {
    window.clearTimeout(this.timer);
    this.el.dataset.open = String(open);
    const cur = this.el.querySelector('[aria-current="location"]');
    cur?.setAttribute('aria-expanded', String(open));
    // Hidden steps are out of the tab order.
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-level]')) b.tabIndex = open || b.dataset.near ? 0 : -1;
    if (open) requestAnimationFrame(() => cur?.scrollIntoView({ block: 'nearest', inline: 'center' }));
  }

  set(here: Level): void {
    if (here === this.here) return;
    this.here = here;
    const list = crumbs(here);
    const at = list.findIndex((c) => c.current);
    this.el.innerHTML = list
      .map((c, i) => {
        const near = i === at ? 'here' : i === at - 1 ? 'prev' : i === at + 1 ? 'next' : '';
        const attrs = i === at ? ` aria-current="location" title="${tx('Bütün ölçekleri göster')}"` : '';
        const name = `<span class="sp-name">${c.name}</span>`;
        const inner = near === 'here' ? `<span class="sp-grip">${icon('back')}</span>${name}<span class="sp-grip">${icon('next')}</span>` : name;
        return `<button type="button" class="sp-crumb" data-level="${c.level}"${near ? ` data-near="${near}"` : ''}${attrs}><span class="sp-in">${inner}</span></button>`;
      })
      .join('');
    this.setOpen(false);
  }
}
