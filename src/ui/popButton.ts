import { icon, type IconName } from './icons';

/** A button with a panel of its own: "Katmanlar", "Görünüm", the main menu. */
export interface PopButton {
  readonly el: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly pop: HTMLElement;
  readonly isOpen: boolean;
  setOpen(open: boolean): void;
}

const all = new Set<PopButton>();

/** Closes every such panel (a change of view). */
export function closePops(): void {
  all.forEach((p) => p.setOpen(false));
}

/**
 * One panel is open at a time; it closes on Escape, a click outside and a change of view.
 * `up`: the button sits in the bottom band and its panel opens above it.
 */
export function popButton(o: { cls: string; ic: IconName; label: string; title?: string; up?: boolean; iconOnly?: boolean }): PopButton {
  const el = document.createElement('div');
  el.className = `pb ${o.cls}${o.up ? ' pb-up' : ''}`;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `pb-btn${o.iconOnly ? ' pb-icon' : ''}`;
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', o.label);
  button.title = o.title ?? o.label;
  button.innerHTML = `${icon(o.ic)}<span class="pb-label"></span>`;
  (button.lastElementChild as HTMLElement).textContent = o.label;
  const pop = document.createElement('div');
  pop.className = 'pb-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', o.label);
  pop.dataset.open = 'false';
  el.append(button, pop);
  const self: PopButton = {
    el,
    button,
    pop,
    get isOpen() {
      return pop.dataset.open === 'true';
    },
    setOpen(open) {
      if (open === self.isOpen) return;
      if (open) all.forEach((p) => p !== self && p.setOpen(false));
      pop.dataset.open = String(open);
      button.setAttribute('aria-expanded', String(open));
    },
  };
  all.add(self);
  button.addEventListener('click', () => self.setOpen(!self.isOpen));
  document.addEventListener('pointerdown', (e) => {
    if (self.isOpen && !el.contains(e.target as Node)) self.setOpen(false);
  });
  // Before the view's own Escape (which would leave it).
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !self.isOpen) return;
      e.stopImmediatePropagation();
      self.setOpen(false);
      button.focus({ preventScroll: true });
    },
    { capture: true },
  );
  return self;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Markup of one switch of a "Katmanlar" panel: name, its key, a square that fills when on. */
export function layerRow(attrs: string, name: string, key: string, o: { title?: string; color?: string } = {}): string {
  return `<button type="button" class="lay-row" ${attrs} aria-pressed="false" aria-keyshortcuts="${key}" title="${esc(o.title ?? name)} (${key})"${o.color ? ` style="--sw:${o.color}"` : ''}><span class="lay-name">${esc(name)}</span><kbd>${key}</kbd><span class="lay-sq" aria-hidden="true"></span></button>`;
}

/** Caption and content of one group inside a panel. */
export function popGroup(title: string, ...content: (Node | string)[]): HTMLElement {
  const g = document.createElement('div');
  g.className = 'pb-group';
  const h = document.createElement('h3');
  h.textContent = title;
  g.append(h, ...content);
  return g;
}

/** A row of choices, one of them on. */
export function segmented(label: string, options: readonly { label: string; title?: string; isOn: () => boolean; pick: () => void }[]): { el: HTMLElement; sync: () => void } {
  const el = document.createElement('div');
  el.className = 'segmented';
  el.setAttribute('role', 'radiogroup');
  el.setAttribute('aria-label', label);
  const buttons = options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.textContent = o.label;
    if (o.title) b.title = o.title;
    b.addEventListener('click', () => {
      o.pick();
      sync();
    });
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      const i = (options.indexOf(o) + step + options.length) % options.length;
      options[i].pick();
      sync();
      buttons[i].focus();
    });
    el.append(b);
    return b;
  });
  const sync = () =>
    buttons.forEach((b, i) => {
      const on = options[i].isOn();
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  sync();
  return { el, sync };
}
