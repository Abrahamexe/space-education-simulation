import { placeMenu } from './CraftMenu';
import { icon, type IconName } from './icons';

/**
 * Rows of a left column (`.ux-left .nav`) and the lists that open beside them, as in the Solar System's
 * menu (moons, comets, ...). Shared by the universe map and the sky view.
 */

export function navRow(name: string, mark: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'nav-item';
  b.innerHTML = `${mark}<span class="nav-label"></span>`;
  (b.lastElementChild as HTMLElement).textContent = name;
  return b;
}

export const swatch = (color: string): string => `<span class="nav-swatch" aria-hidden="true" style="--swatch:${color}"></span>`;

export function navSep(): HTMLElement {
  const sep = document.createElement('span');
  sep.className = 'nav-sep';
  sep.setAttribute('aria-hidden', 'true');
  return sep;
}

export interface NavFlyout {
  button: HTMLButtonElement;
  close: () => void;
}

/**
 * A group row whose list opens beside the column. `fill` writes the list: once, or (`live`) again each
 * time it opens. `others` closes the column's other lists.
 */
export function navFlyout(
  title: string,
  ic: IconName,
  fill: (pop: HTMLElement, close: () => void) => void,
  opts: { live?: boolean; others: () => void; className?: string },
): NavFlyout {
  const b = navRow(title, icon(ic));
  b.classList.add('nav-craft', 'nav-group');
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-expanded', 'false');
  const pop = document.createElement('div');
  pop.className = `craft-menu ${opts.className ?? ''}`.trim();
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', title);
  pop.dataset.open = 'false';
  document.body.append(pop);
  const isOpen = () => pop.dataset.open === 'true';
  const close = (refocus = false) => {
    if (!isOpen()) return;
    pop.dataset.open = 'false';
    b.setAttribute('aria-expanded', 'false');
    if (refocus) b.focus({ preventScroll: true });
  };
  if (!opts.live) fill(pop, close);
  b.addEventListener('click', () => {
    if (isOpen()) return close();
    opts.others();
    if (opts.live) {
      pop.replaceChildren();
      fill(pop, close);
    }
    pop.dataset.open = 'true';
    b.setAttribute('aria-expanded', 'true');
    placeMenu(pop, b);
    (pop.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', (e) => {
    const n = e.target as Node;
    if (isOpen() && !pop.contains(n) && !b.contains(n)) close();
  });
  // A change of view (keyboard, search) takes the column away: its list goes too.
  new MutationObserver(() => {
    if (isOpen() && !b.offsetParent) close();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // Before the view's own Escape (which would leave it).
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !isOpen()) return;
      e.stopImmediatePropagation();
      close(true);
    },
    { capture: true },
  );
  return { button: b, close: () => close() };
}
