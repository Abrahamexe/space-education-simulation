import { BAND_NAMES, BANDS, type BandSet } from '../config/bands';
import { tx } from '../i18n/core.ts';
import { icon } from './icons';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const MAX_ZOOM = 6;

let shown: { el: HTMLElement; done: () => void } | null = null;

export const hasBands = (id: string) => BANDS.some((b) => b.id === id);
export const closeBands = () => shown?.done();

/**
 * The same nebula in visible light, infrared and X-rays, side by side on one frame. Zooming or dragging one
 * moves all three, and the pointer's place is marked in each.
 */
export function openBands(id: string): void {
  const set = BANDS.find((b) => b.id === id);
  if (!set) return;
  closeBands();
  const back = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.className = 'bands';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'bands-title');
  el.style.setProperty('--ar', String(set.aspect));
  el.innerHTML = `
    <header>
      <div><p class="panel-type">${esc(tx('Üç dalga boyu, aynı kare'))}</p><h2 id="bands-title">${esc(set.name)}</h2><p>${esc(set.lead)}</p></div>
      <nav aria-label="${esc(tx('Bulutsular'))}">${BANDS.map((b) => `<button type="button" class="pill" data-set="${b.id}" aria-pressed="${b.id === id}">${esc(b.name)}</button>`).join('')}</nav>
      <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
    </header>
    <div class="bands-row">${BAND_NAMES.map((n, k) => figure(set, n, k)).join('')}</div>
    <footer><p>${esc(tx('Tekerlekle ya da iki parmakla yaklaş, sürükle: üçü birlikte hareket eder. Kızılötesi ve X-ışını gözle görülmez, renkleri temsilîdir.'))}</p><p>${esc(set.credit)}</p></footer>`;
  document.body.append(el);
  document.body.classList.add('bands-on');

  // ---- One view for the three ----------------------------------------------------------------
  const frames = [...el.querySelectorAll<HTMLElement>('.bands-frame')];
  let zoom = 1;
  let [x, y] = [0, 0];
  const place = () => {
    const m = (zoom - 1) / 2;
    x = Math.min(m, Math.max(-m, x));
    y = Math.min(m, Math.max(-m, y));
    el.style.setProperty('--z', zoom.toFixed(4));
    el.style.setProperty('--x', `${(x * 100).toFixed(3)}%`);
    el.style.setProperty('--y', `${(y * 100).toFixed(3)}%`);
  };
  /** Where a point of the window is in its frame, from its middle, in frame sizes. */
  const at = (f: HTMLElement, cx: number, cy: number) => {
    const r = f.getBoundingClientRect();
    return [(cx - r.left) / r.width - 0.5, (cy - r.top) / r.height - 0.5] as const;
  };
  const zoomTo = (z: number, u: number, v: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, z));
    x = u - ((u - x) * next) / zoom;
    y = v - ((v - y) * next) / zoom;
    zoom = next;
    place();
  };
  const fingers = new Map<number, { x: number; y: number }>();
  for (const f of frames) {
    f.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomTo(zoom * Math.exp(-e.deltaY * 0.0016), ...at(f, e.clientX, e.clientY));
    }, { passive: false });
    f.addEventListener('dblclick', (e) => zoomTo(zoom > 1.5 ? 1 : 3, ...at(f, e.clientX, e.clientY)));
    f.addEventListener('pointerdown', (e) => {
      // Not zoomed in, a finger on the picture scrolls the page.
      if (e.pointerType === 'mouse' || zoom > 1) f.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    f.addEventListener('pointermove', (e) => {
      const [u, v] = at(f, e.clientX, e.clientY);
      el.style.setProperty('--px', `${((u + 0.5) * 100).toFixed(2)}%`);
      el.style.setProperty('--py', `${((v + 0.5) * 100).toFixed(2)}%`);
      el.dataset.point = String(e.pointerType === 'mouse');
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const r = f.getBoundingClientRect();
      if (fingers.size === 2) {
        const other = [...fingers].find(([k]) => k !== e.pointerId)![1];
        const [a, b] = [Math.hypot(was.x - other.x, was.y - other.y), Math.hypot(e.clientX - other.x, e.clientY - other.y)];
        zoomTo((zoom * b) / Math.max(a, 1), ...at(f, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2));
      } else {
        x += (e.clientX - was.x) / r.width;
        y += (e.clientY - was.y) / r.height;
        place();
      }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => fingers.delete(e.pointerId);
    f.addEventListener('pointerup', up);
    f.addEventListener('pointercancel', up);
    f.addEventListener('pointerleave', () => (el.dataset.point = 'false'));
  }
  place();

  // ---- Keys and the way out ------------------------------------------------------------------
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
    // The view behind keeps still.
    e.stopImmediatePropagation();
    if (e.key === 'Escape') closeBands();
  };
  window.addEventListener('keydown', keys, true);
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-close]')) return closeBands();
    const next = t.closest<HTMLElement>('[data-set]');
    if (next && next.dataset.set !== id) {
      openBands(next.dataset.set!);
      shown?.el.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    }
  });
  shown = {
    el,
    done: () => {
      shown = null;
      window.removeEventListener('keydown', keys, true);
      document.body.classList.remove('bands-on');
      el.remove();
      back?.focus?.({ preventScroll: true });
    },
  };
  el.querySelector<HTMLElement>('[data-close]')!.focus({ preventScroll: true });
}

function figure(set: BandSet, n: (typeof BAND_NAMES)[number], k: number): string {
  const p = set.shown[k];
  return `<figure style="--swatch:${n.color}">
    <div class="bands-frame"><img src="${import.meta.env.BASE_URL}textures/bands/${set.id}_${n.key}.jpg" alt="${esc(`${set.name}, ${n.name}`)}" draggable="false"><span class="bands-cross" aria-hidden="true"></span></div>
    <figcaption><b>${esc(n.name)}</b><i>${esc(p.telescope)} · ${esc(n.range)}</i><span>${esc(p.text)}</span></figcaption>
  </figure>`;
}
