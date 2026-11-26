import './scene.css';
import { Vector3 } from 'three';
import { icon } from '../ui/icons';
import { Stage } from '../ui/darkmatter/render/Stage';
import { Galaxies } from './render/Galaxies';
import { HaloVolume } from './render/HaloVolume';
import { XRayLens } from './render/XRayLens';
import { mainQuality } from '../ui/darkmatter/gate';

export type StopId = 'timing' | 'dwarfs' | 'leo1' | 'sgr' | 'lmcwake' | 'm31future';
export type LayerLabel = 'gözlem' | 'simülasyon';

/** Per-frame hook of a scene part: dt and time (s). */
export type SceneUpdate = (dt: number, t: number) => void;

/**
 * The Local Group as its own full-screen scene (kpc, Galactocentric, Milky Way centre at the origin)
 * on the dark-matter Stage engine. Entered from the universe map; Esc or "Evrene dön" leaves.
 */
export class LocalGroupScene {
  stage: Stage | null = null;
  galaxies: Galaxies | null = null;
  root: HTMLElement | null = null;
  /** Told after the scene closed (the map stays at the Local Group). */
  onClose: (() => void) | null = null;
  /** Side panel host (evidence stops) and overlay host (labels, lens ring). */
  panel: HTMLElement | null = null;
  overlay: HTMLElement | null = null;
  private labelEls: { el: HTMLElement; pos: Vector3 }[] = [];
  private readonly parts = new Set<{ dispose(): void }>();
  private readonly v = new Vector3();
  halos: HaloVolume | null = null;
  lens: XRayLens | null = null;
  /** Extra keys (KeyboardEvent.code → action) registered by scene parts. */
  readonly keys = new Map<string, () => void>();

  get isOpen(): boolean {
    return this.root !== null;
  }

  async open(_opts: { stop?: StopId; mode?: 'now' | 'time' } = {}): Promise<void> {
    if (!this.root) await this.mount();
  }

  /** Registers something to dispose when the scene closes. */
  own<T extends { dispose(): void }>(part: T): T {
    this.parts.add(part);
    return part;
  }

  setLayerLabel(l: LayerLabel): void {
    const el = this.root?.querySelector<HTMLElement>('[data-lg-layer]');
    if (!el) return;
    el.textContent = l === 'gözlem' ? 'Gözlem' : 'Simülasyon';
    el.dataset.kind = l === 'gözlem' ? 'obs' : 'sim';
  }

  close(): void {
    if (!this.root) return;
    for (const p of this.parts) p.dispose();
    this.parts.clear();
    this.keys.clear();
    this.halos = null;
    this.lens = null;
    this.galaxies?.dispose();
    this.galaxies = null;
    this.stage?.dispose();
    this.stage = null;
    this.root.remove();
    this.root = null;
    this.panel = null;
    this.overlay = null;
    this.labelEls = [];
    document.removeEventListener('keydown', this.onKey, true);
    this.onClose?.();
  }

  private async mount(): Promise<void> {
    const root = document.createElement('section');
    root.className = 'lg-scene';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Yerel Grup: karanlık maddenin dinamik kanıtları');
    root.innerHTML = `
      <div class="lg-stage"></div>
      <div class="lg-overlay" aria-hidden="true"></div>
      <header class="lg-top">
        <p class="lg-title">Yerel Grup</p>
        <span class="lg-layer" data-lg-layer data-kind="obs">Gözlem</span>
        <span class="hud-rule" aria-hidden="true"></span>
        <div class="lg-tools"></div>
        <button type="button" class="pill" data-lg-close>${icon('close')}<span>Evrene dön</span></button>
      </header>
      <aside class="lg-panel" aria-live="polite"></aside>
      <p class="lg-status" hidden></p>`;
    document.body.appendChild(root);
    this.root = root;
    this.panel = root.querySelector('.lg-panel');
    this.overlay = root.querySelector('.lg-overlay');
    root.querySelector('[data-lg-close]')!.addEventListener('click', () => this.close());
    document.addEventListener('keydown', this.onKey, true);

    const stage = new Stage(root.querySelector('.lg-stage')!, { fov: 40 });
    stage.camera.near = 0.1;
    stage.camera.far = 8000;
    stage.camera.updateProjectionMatrix();
    stage.camera.position.set(-180, -260, 140);
    stage.camera.up.set(0, 0, 1);
    stage.controls.target.set(0, 0, 0);
    stage.controls.minDistance = 15;
    stage.controls.maxDistance = 2600;
    this.stage = stage;

    const galaxies = new Galaxies();
    stage.scene.add(galaxies.group);
    this.galaxies = galaxies;
    for (const t of galaxies.labels) {
      const el = document.createElement('span');
      el.className = 'lg-label';
      el.textContent = t.name;
      this.overlay!.appendChild(el);
      this.labelEls.push({ el, pos: t.pos });
    }
    const halos = this.own(new HaloVolume(mainQuality()));
    stage.scene.add(halos.group);
    this.halos = halos;
    const lens = this.own(new XRayLens(stage, this.overlay!, halos, galaxies));
    this.lens = lens;
    const lensBtn = this.tool('Röntgen', 'Röntgen merceği: yalnız karanlık madde (X)', () => lens.toggle());
    lens.onToggle = (on) => lensBtn.setAttribute('aria-pressed', String(on));
    this.keys.set('KeyX', () => lens.toggle());

    stage.onUpdate(() => {
      galaxies.face(stage.camera.quaternion);
      this.placeLabels();
    });
    stage.start();
    try {
      await galaxies.load();
    } catch {
      this.status('Galaksi fotoğrafları yüklenemedi.');
    }
  }

  /** Adds a toggle/action button to the top bar. */
  tool(label: string, title: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill';
    b.title = title;
    b.textContent = label;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', fn);
    this.root!.querySelector('.lg-tools')!.appendChild(b);
    return b;
  }

  /** A line in the middle of the screen (errors, loading); empty hides it. */
  status(text: string): void {
    const el = this.root?.querySelector<HTMLElement>('.lg-status');
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  /** Projects a scene point to CSS pixels; null when behind the camera. */
  toScreen(p: Vector3): [number, number] | null {
    const s = this.stage;
    if (!s || !this.root) return null;
    this.v.copy(p).project(s.camera);
    if (this.v.z > 1) return null;
    const r = this.root.getBoundingClientRect();
    return [((this.v.x + 1) / 2) * r.width, ((1 - this.v.y) / 2) * r.height];
  }

  private placeLabels(): void {
    for (const l of this.labelEls) {
      const p = this.toScreen(l.pos);
      l.el.style.opacity = p ? '1' : '0';
      if (p) l.el.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
    }
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.root) return;
    // The scene covers the map: keys must not reach its shortcuts (Tab still moves focus).
    if (e.key !== 'Tab') e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    const fn = this.keys.get(e.code);
    if (fn && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      fn();
    }
  };
}
