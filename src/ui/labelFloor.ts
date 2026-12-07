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

let menus: DOMRect[] = [];
let menusAt = -Infinity;

/**
 * Whether a label box (window px) would sit on the interface: the left menus (Solar System
 * bodies, the galaxy's Explore, the universe menu) and an open card or info panel on the right.
 * Their boxes are read at most twice a second.
 */
export function onMenu(x: number, y: number, w: number, h: number): boolean {
  const now = performance.now();
  if (now - menusAt > 500) {
    menusAt = now;
    menus = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      '.hud-left, .ux-left, .galaxy-explore, .panel[data-open="true"], .galaxy-card[data-open="true"]',
    )) {
      if (!el.offsetParent || getComputedStyle(el).visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) menus.push(r);
    }
  }
  return menus.some((r) => x < r.right + 12 && x + w > r.left && y < r.bottom && y + h > r.top);
}
