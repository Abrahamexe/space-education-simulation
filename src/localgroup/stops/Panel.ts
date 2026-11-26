import gsap from 'gsap';
import { Vector3 } from 'three';
import type { LocalGroupScene, StopId } from '../LocalGroupScene';
import { STOPS } from './index';
import type { Stop } from './types';
import { tx } from '../../i18n/core.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * The evidence panel (right; a bottom sheet on phones): observation → equation → calculate →
 * visible vs required mass → sources, with previous / next. Opening a stop flies the camera to it.
 */
export class Panel {
  private current: Stop | null = null;
  private cleanup: (() => void) | null = null;
  private tween: gsap.core.Tween | null = null;

  constructor(private readonly scene: LocalGroupScene, private readonly el: HTMLElement) {}

  get open(): Stop | null {
    return this.current;
  }

  show(id: StopId): void {
    const stop = STOPS.find((s) => s.id === id);
    if (!stop) return;
    this.close();
    this.current = stop;
    const n = STOPS.indexOf(stop);
    this.el.dataset.open = 'true';
    this.el.innerHTML = tx`
      <header class="lg-ph">
        <p class="lg-kicker">Kanıt ${n + 1}/${STOPS.length} · <span class="lg-tag" data-kind="${stop.label === 'gözlem' ? 'obs' : 'sim'}">${stop.label === 'gözlem' ? tx('Gözlem') : tx('Simülasyon')}</span></p>
        <h3>${esc(stop.title)}</h3>
        <button type="button" class="btn-icon lg-pclose" aria-label="Paneli kapat">×</button>
      </header>
      <section><h4>Gözlem</h4>${stop.obs}</section>
      <section><h4>Denklem</h4>${stop.eq}</section>
      <section class="lg-calc"><h4>Hesapla</h4></section>
      <section class="lg-bar"><h4>${esc(stop.barTitle ?? tx('Görünen / gereken kütle'))}</h4></section>
      <section><h4>Kaynak</h4><ul class="lg-src">${stop.sources.map((s) => `<li>${esc(s.ref)}${s.arxiv ? ` · <a href="https://arxiv.org/abs/${s.arxiv}" target="_blank" rel="noopener">arXiv:${s.arxiv}</a>` : ''}</li>`).join('')}</ul></section>
      <nav class="lg-pnav">
        <button type="button" class="pill" data-step="-1" ${n === 0 ? 'disabled' : ''}>Önceki kanıt</button>
        <button type="button" class="pill" data-step="1" ${n === STOPS.length - 1 ? 'disabled' : ''}>Sonraki kanıt</button>
      </nav>`;
    this.el.querySelector('.lg-pclose')!.addEventListener('click', () => this.close());
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-step]')) b.addEventListener('click', () => this.show(STOPS[n + Number(b.dataset.step)].id));
    this.scene.setLayerLabel(stop.label);
    this.cleanup = stop.mount({ calc: this.el.querySelector('.lg-calc')!, bar: this.el.querySelector('.lg-bar')!, scene: this.scene });
    this.el.scrollTop = 0;
    this.fly(stop);
  }

  /** A plain card (no stop): title and ready markup. */
  showCard(title: string, html: string): void {
    this.close();
    this.el.dataset.open = 'true';
    this.el.innerHTML = tx`<header class="lg-ph"><p class="lg-kicker">Yerel Grup · <span class="lg-tag" data-kind="obs">Gözlem</span></p><h3>${esc(title)}</h3><button type="button" class="btn-icon lg-pclose" aria-label="Paneli kapat">×</button></header>${html}`;
    this.el.querySelector('.lg-pclose')!.addEventListener('click', () => this.close());
    this.el.scrollTop = 0;
  }

  close(): void {
    this.cleanup?.();
    this.cleanup = null;
    this.current = null;
    this.el.dataset.open = 'false';
    this.el.innerHTML = '';
    this.scene.setLayerLabel('gözlem');
  }

  private fly(stop: Stop): void {
    const s = this.scene.stage;
    if (!s) return;
    this.tween?.kill();
    const t0 = s.controls.target.clone();
    const p0 = s.camera.position.clone();
    const t1 = new Vector3(...stop.camera.target);
    const p1 = t1.clone().addScaledVector(new Vector3(...stop.camera.dir).normalize(), stop.camera.distKpc);
    // Simulation stops: the time mode glides in from far out itself while its clouds form.
    if (stop.label === 'simülasyon') {
      s.controls.target.copy(t1);
      s.camera.position.copy(p1);
      return;
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const k = { e: 0 };
    this.tween = gsap.to(k, {
      e: 1,
      duration: reduce ? 0.01 : 1.8,
      ease: 'power2.inOut',
      onUpdate: () => {
        s.controls.target.lerpVectors(t0, t1, k.e);
        s.camera.position.lerpVectors(p0, p1, k.e);
      },
    });
  }

  dispose(): void {
    this.tween?.kill();
    this.close();
  }
}
