import type { Stage } from '../../ui/darkmatter/render/Stage';
import type { Galaxies } from './Galaxies';
import type { HaloVolume } from './HaloVolume';
import { tx } from '../../i18n/core.ts';

/**
 * "X-ray" lens: a circle that follows the mouse (or is dragged with a finger); inside it the
 * ordinary matter fades and the dark-matter halos brighten. X toggles it.
 */
export class XRayLens {
  on = false;
  private x = 0;
  private y = 0;
  private r = 150;
  private readonly ring: HTMLElement;
  private readonly host: HTMLElement;
  private dragging = false;
  onToggle: ((on: boolean) => void) | null = null;

  constructor(
    private readonly stage: Stage,
    overlay: HTMLElement,
    private readonly halos: HaloVolume,
    private readonly galaxies: Galaxies,
  ) {
    this.host = stage.renderer.domElement.parentElement!;
    this.ring = document.createElement('div');
    this.ring.className = 'lg-lens';
    this.ring.hidden = true;
    this.ring.innerHTML = tx('<span>yalnız karanlık madde</span>');
    overlay.appendChild(this.ring);
    this.host.addEventListener('pointermove', this.onMove);
    this.ring.addEventListener('pointerdown', this.onDown);
    this.ring.addEventListener('pointermove', this.onDrag);
    this.ring.addEventListener('pointerup', this.onUp);
    this.ring.addEventListener('pointercancel', this.onUp);
    stage.onUpdate(() => this.sync());
  }

  toggle(on = !this.on): void {
    this.on = on;
    this.ring.hidden = !on;
    if (on && this.x === 0 && this.y === 0) {
      const rect = this.host.getBoundingClientRect();
      this.x = rect.width / 2;
      this.y = rect.height / 2;
    }
    this.onToggle?.(on);
  }

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.on || e.pointerType !== 'mouse') return;
    const rect = this.host.getBoundingClientRect();
    this.x = e.clientX - rect.left;
    this.y = e.clientY - rect.top;
  };

  private readonly onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') return;
    this.dragging = true;
    this.ring.setPointerCapture(e.pointerId);
    e.preventDefault();
  };

  private readonly onDrag = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const rect = this.host.getBoundingClientRect();
    this.x = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
    this.y = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
  };

  private readonly onUp = (): void => {
    this.dragging = false;
  };

  private sync(): void {
    if (!this.on) {
      this.halos.setLens(false);
      this.galaxies.setLens(false);
      return;
    }
    const dpr = this.stage.renderer.getPixelRatio();
    const rect = this.host.getBoundingClientRect();
    const h = rect.height;
    // Size and position follow the window (resize, rotation).
    this.r = Math.min(150, Math.max(70, Math.min(rect.width, rect.height) * 0.2));
    this.x = Math.min(rect.width, Math.max(0, this.x));
    this.y = Math.min(rect.height, Math.max(0, this.y));
    const gx = this.x * dpr;
    const gy = (h - this.y) * dpr;
    this.halos.setLens(true, gx, gy, this.r * dpr);
    this.galaxies.setLens(true, gx, gy, this.r * dpr);
    this.ring.style.transform = `translate(${(this.x - this.r).toFixed(1)}px, ${(this.y - this.r).toFixed(1)}px)`;
    this.ring.style.width = this.ring.style.height = `${2 * this.r}px`;
  }

  dispose(): void {
    this.host.removeEventListener('pointermove', this.onMove);
    this.ring.remove();
  }
}
