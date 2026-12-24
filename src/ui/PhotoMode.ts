import { tx } from '../i18n/core.ts';
import type { UiContext } from './context';
import { icon } from './icons';
import { closePops, segmented } from './popButton';
import { isTypingOrChord } from './Toolbar';

/** Width over height; null: the screen's. */
const FRAMES: readonly { id: string; label: string; aspect: number | null }[] = [
  { id: 'screen', label: tx('Ekran'), aspect: null },
  { id: '16:9', label: '16:9', aspect: 16 / 9 },
  { id: '1:1', label: '1:1', aspect: 1 },
  { id: '9:16', label: '9:16', aspect: 9 / 16 },
];
/** Long side of the picture (px). */
const SIZES = [
  { label: '2K', px: 2560 },
  { label: '4K', px: 3840 },
] as const;
/** The whole view is drawn and then cut: no more than this many pixels, or weaker cards give up. */
const MAX_PIXELS = 24e6;

/**
 * The view without the interface, a frame to compose in, and a picture of it drawn anew at a high
 * resolution (not a screenshot): every pixel is computed.
 */
export class PhotoMode {
  private readonly el: HTMLElement;
  private readonly frameEl: HTMLElement;
  private readonly sizeEl: HTMLElement;
  private readonly shoot: HTMLButtonElement;
  private frame = FRAMES[0];
  private size: (typeof SIZES)[number] = SIZES[1];
  private withCaption = false;
  private busy = false;
  private active = false;

  constructor(
    private readonly ctx: UiContext,
    private readonly caption: () => { title: string; date: string },
    copyLink: () => void,
  ) {
    const el = document.createElement('div');
    el.className = 'photo';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', tx('Fotoğraf çek'));
    el.innerHTML = `
      <div class="photo-frame" aria-hidden="true"></div>
      <div class="photo-bar">
        <div class="photo-set" data-frames></div>
        <div class="photo-set" data-sizes></div>
        <label class="pb-check"><input type="checkbox"> ${tx('Künye')}</label>
        <span class="photo-size"></span>
        <button type="button" class="pill photo-shoot" data-shoot>${icon('download')}<span>${tx('Çek ve indir')}</span></button>
        <button type="button" class="btn-icon" data-link aria-label="${tx('Bağlantıyı kopyala')}" title="${tx('Bağlantıyı kopyala')}">${icon('link')}</button>
        <button type="button" class="btn-icon" data-close aria-label="${tx('Kapat')}" title="${tx('Kapat')} (Esc)">${icon('close')}</button>
      </div>`;
    this.el = el;
    this.frameEl = el.querySelector('.photo-frame') as HTMLElement;
    this.sizeEl = el.querySelector('.photo-size') as HTMLElement;
    this.shoot = el.querySelector('[data-shoot]') as HTMLButtonElement;
    const frames = segmented(tx('Çerçeve'), FRAMES.map((f) => ({ label: f.label, isOn: () => f === this.frame, pick: () => { this.frame = f; this.layout(); } })));
    const sizes = segmented(tx('Boyut'), SIZES.map((z) => ({ label: z.label, isOn: () => z === this.size, pick: () => { this.size = z; this.layout(); } })));
    el.querySelector('[data-frames]')!.append(frames.el);
    el.querySelector('[data-sizes]')!.append(sizes.el);
    const check = el.querySelector('input') as HTMLInputElement;
    check.addEventListener('change', () => (this.withCaption = check.checked));
    this.shoot.addEventListener('click', () => void this.take());
    el.querySelector('[data-link]')!.addEventListener('click', copyLink);
    el.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    // A frame later: the engine learns of it first.
    window.addEventListener('resize', () => requestAnimationFrame(() => this.active && this.layout()));
    // Before the views' own keys: Escape would leave them.
    window.addEventListener(
      'keydown',
      (e) => {
        if (this.active && e.key === 'Escape') {
          e.stopImmediatePropagation();
          if (!this.busy) this.close();
        } else if (e.code === 'KeyJ' && !isTypingOrChord(e) && !this.busy) {
          e.stopImmediatePropagation();
          if (this.active) this.close();
          else this.open();
        }
      },
      true,
    );
  }

  open(): void {
    if (this.active) return;
    // The colliding galaxies draw on a canvas of their own.
    if (!this.ctx.engine.isRunning()) return this.ctx.notice?.(tx('Bu ekranın fotoğrafı çekilemiyor.'));
    this.active = true;
    closePops();
    document.body.append(this.el);
    document.body.classList.add('photo-on');
    this.ctx.engine.centred = true;
    this.layout();
    this.shoot.focus({ preventScroll: true });
  }

  close(): void {
    this.active = false;
    document.body.classList.remove('photo-on');
    this.ctx.engine.centred = false;
    this.el.remove();
  }

  /** The frame on the screen (CSS px), and the ratio that gives the picture its size. */
  private plan(): { x: number; y: number; w: number; h: number; ratio: number } {
    const { width, height } = this.ctx.engine.viewSize;
    const aspect = this.frame.aspect ?? width / height;
    const w = Math.min(width, height * aspect);
    const h = w / aspect;
    const max = Math.min(this.ctx.engine.renderer.capabilities.maxTextureSize / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
    return { x: (width - w) / 2, y: (height - h) / 2, w, h, ratio: Math.min(this.size.px / Math.max(w, h), max) };
  }

  private layout(): void {
    const p = this.plan();
    const box = this.frameEl.style;
    box.left = `${p.x}px`;
    box.top = `${p.y}px`;
    box.width = `${p.w}px`;
    box.height = `${p.h}px`;
    this.frameEl.hidden = this.frame.aspect === null;
    this.sizeEl.textContent = `${Math.round(p.w * p.ratio)} × ${Math.round(p.h * p.ratio)}`;
  }

  private async take(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.shoot.disabled = true;
    this.el.dataset.busy = 'true';
    const { engine } = this.ctx;
    const p = this.plan();
    // The view stays on the screen as it is while its picture is drawn.
    const still = await engine.nextFrame(() => copy(engine.canvas));
    still.className = 'photo-still';
    document.body.append(still);
    try {
      const out = await engine.photograph(p.ratio, (c) => {
        const k = c.width / engine.viewSize.width;
        return copy(c, Math.round(p.x * k), Math.round(p.y * k), Math.round(p.w * k), Math.round(p.h * k));
      });
      const { title, date } = this.caption();
      if (this.withCaption) this.write(out, title, date);
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no picture');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const name = `kosmos ${title}`.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/ /g, '-');
      a.download = `${name}-${out.width}x${out.height}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      this.sizeEl.textContent = tx('İndirildi');
    } catch {
      this.sizeEl.textContent = tx('Çekilemedi; daha küçük bir boyut dene.');
    } finally {
      // Not before the view is drawn at its own size again.
      await engine.nextFrame(() => undefined);
      still.remove();
      this.busy = false;
      this.shoot.disabled = false;
      delete this.el.dataset.busy;
    }
  }

  /** Title, date and name along the bottom edge. */
  private write(c: HTMLCanvasElement, title: string, date: string): void {
    const g = c.getContext('2d')!;
    const u = Math.min(c.width, c.height) / 100;
    const css = getComputedStyle(document.documentElement);
    const mono = css.getPropertyValue('--f-num') || 'monospace';
    const ui = css.getPropertyValue('--f-ui') || 'sans-serif';
    g.textBaseline = 'alphabetic';
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = u;
    g.fillStyle = '#eef0f4';
    g.font = `400 ${u * 2.6}px ${ui}`;
    g.fillText(title, u * 4, c.height - u * (date ? 7 : 4));
    g.font = `400 ${u * 1.4}px ${mono}`;
    if (date) g.fillText(date, u * 4, c.height - u * 4);
    g.textAlign = 'right';
    g.fillText('KOSMOS', c.width - u * 4, c.height - u * 4);
  }
}

/** A canvas's pixels (or a part of them) on one of their own. */
function copy(c: HTMLCanvasElement, x = 0, y = 0, w = c.width, h = c.height): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.drawImage(c, x, y, w, h, 0, 0, w, h);
  return out;
}
