/**
 * The lowest screen y (CSS px) a scene label may sit at: above the bottom band (time, scale path,
 * camera), so names never write over its controls. Reads `--hud-bottom` (set by UiScale) at most
 * twice a second.
 */
let cached = 66;
let readAt = -Infinity;

export function labelFloor(h: number): number {
  const now = performance.now();
  if (now - readAt > 500) {
    readAt = now;
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hud-bottom'));
    if (Number.isFinite(v) && v > 0) cached = v;
  }
  // The band sits this far above the window's bottom edge (safe area and margin included).
  return h - cached - 40;
}

/** The top line (brand, readout, layer switches) ends here (CSS px): no scene label above it. */
const TOP_BAND_PX = 84;

let menus: DOMRect[] = [];
let menusAt = -Infinity;

/**
 * Whether a label box (window px) would sit on the interface: the left menus (Solar System
 * bodies, the galaxy's Explore, the universe menu), an open card or info panel on the right, and
 * the image credits (a name written over them reads as neither).
 * Their boxes are read at most twice a second.
 */
export function onMenu(x: number, y: number, w: number, h: number): boolean {
  const now = performance.now();
  if (now - menusAt > 500) {
    menusAt = now;
    menus = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      '.hud-left, .ux-left, .galaxy-explore, .panel[data-open="true"], .galaxy-card[data-open="true"], .galaxy-credit',
    )) {
      if (!el.offsetParent || getComputedStyle(el).visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) menus.push(r);
    }
  }
  // Above the top line, or running off a side of the window (a name cut by the edge).
  if (y < TOP_BAND_PX || x < 0 || x + w > window.innerWidth) return true;
  return menus.some((r) => x < r.right + 12 && x + w > r.left && y < r.bottom && y + h > r.top);
}

/** Measured label widths (CSS px), per element and text; dropped when the window (and the UI scale) changes. */
let widths = new WeakMap<HTMLElement, { text: string; w: number }>();
window.addEventListener('resize', () => (widths = new WeakMap()));

/**
 * A scene label's real width: measured once it has been laid out (the spaced capitals run 10–14 px a
 * letter and follow the UI scale, so a per-letter guess let names spill over menus and cards), the
 * estimate until then.
 */
export function labelWidth(el: HTMLElement, estimate: number): number {
  const text = el.textContent ?? '';
  const c = widths.get(el);
  if (c && c.text === text) return c.w;
  const w = el.offsetWidth;
  if (w > 0) {
    widths.set(el, { text, w });
    return w;
  }
  return estimate;
}
