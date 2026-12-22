import { strings } from '../i18n';
import { icon } from './icons';
import { layerRow, popButton, popGroup, segmented, type PopButton } from './popButton';
import type { UiContext } from './context';
import { tx } from '../i18n/core.ts';

/** View toggles a component can expose (labels live in their own module). */
export interface ToggleTarget {
  get: () => boolean;
  set: (v: boolean) => void;
}

/** Keyboard shortcuts for the layer toggles (Turkish mnemonics: Yörünge, Etiket, Kuşak, Galaksi, Uzay araçları). */
const LAYER_KEYS = { orbits: 'KeyY', labels: 'KeyE', belts: 'KeyK', galaxy: 'KeyG', habitable: 'KeyB', craft: 'KeyU' } as const;
const LAYER_KEY_LABEL = { orbits: 'Y', labels: 'E', belts: 'K', galaxy: 'G', habitable: 'B', craft: 'U' } as const;
type LayerName = keyof typeof LAYER_KEYS;

/** Typing in a field, or a modifier chord: not a shortcut. */
export function isTypingOrChord(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  return typing || e.metaKey || e.ctrlKey || e.altKey;
}

/**
 * "Katmanlar": what the map shows, in one panel on the top line. `rows` is the switches' markup
 * (layerRow); each view fills its own and puts it in the same place.
 */
export function layersPop(cls: string, rows: string): PopButton {
  const pb = popButton({ cls: `layers-pop ${cls}`, ic: 'layers', label: strings().tools.layers });
  const g = popGroup(tx('Haritada göster'));
  g.insertAdjacentHTML('beforeend', rows);
  pb.pop.append(g);
  pb.el.dataset.reveal = '';
  pb.el.style.setProperty('--i', '1');
  return pb;
}

/** The Solar System's layers: galactic motion, orbits, labels, belts, habitable zone, spacecraft. */
export class Layers {
  readonly el: HTMLElement;

  private readonly syncFns: (() => void)[] = [];

  constructor(toggles: Record<LayerName, ToggleTarget>) {
    const t = strings().tools;
    const names: Record<LayerName, string> = { ...t, galaxy: tx('Galaktik hareket') };
    const order = ['orbits', 'labels', 'belts', 'habitable', 'craft', 'galaxy'] as const;
    this.el = layersPop('lay-solar', order.map((n) => layerRow(`data-layer="${n}"`, names[n], LAYER_KEY_LABEL[n])).join('')).el;
    for (const name of order) {
      const target = toggles[name];
      const b = this.el.querySelector(`[data-layer="${name}"]`) as HTMLButtonElement;
      const sync = () => b.setAttribute('aria-pressed', String(target.get()));
      const flip = () => {
        target.set(!target.get());
        sync();
      };
      b.addEventListener('click', flip);
      window.addEventListener('keydown', (e) => {
        // The other views have their own keys.
        if (e.code !== LAYER_KEYS[name] || isTypingOrChord(e) || document.body.classList.contains('mode-galaxy') || document.body.classList.contains('mode-surface')) return;
        flip();
      });
      sync();
      this.syncFns.push(sync);
    }
  }

  /** Re-read every toggle (one layer can change another, e.g. galaxy → orbits). */
  sync(): void {
    this.syncFns.forEach((fn) => fn());
  }
}

/** Orbit a body, or roam freely like a map: the camera choice every view's "Görünüm" ends with. */
export function cameraChoice(rig: { mapMode: boolean; onMapModeChange(fn: (on: boolean) => void): () => void }): HTMLElement {
  const t = strings().tools;
  const seg = segmented(t.camera, [
    { label: t.cameraOrbit, isOn: () => !rig.mapMode, pick: () => (rig.mapMode = false) },
    { label: t.cameraFree, title: `${t.cameraFree} (M)`, isOn: () => rig.mapMode, pick: () => (rig.mapMode = true) },
  ]);
  rig.onMapModeChange(seg.sync);
  return popGroup(t.camera, seg.el);
}

/** "Görünüm": how the map is drawn and how the camera moves. Opens above the bottom band. */
export function viewPop(...groups: HTMLElement[]): HTMLElement {
  const pb = popButton({ cls: 'view-pop', ic: 'view', label: strings().tools.group, up: true });
  pb.pop.append(...groups);
  return pb.el;
}

/** The last button of every bottom band: back to the whole view. */
export function homeButton(label: string, run: () => void, key = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn-icon';
  b.setAttribute('aria-label', label);
  b.title = key ? `${label} (${key})` : label;
  if (key) b.setAttribute('aria-keyshortcuts', key === 'Esc' ? 'Escape' : key);
  b.innerHTML = icon('home');
  b.addEventListener('click', run);
  return b;
}

/** Right end of the Solar System's bottom band: "Görünüm" and home. */
export class Toolbar {
  readonly el: HTMLElement;

  constructor(ctx: UiContext) {
    const t = strings().tools;
    const el = document.createElement('div');
    el.className = 'tools cluster';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', t.group);
    el.dataset.reveal = '';
    el.style.setProperty('--i', '4');
    const st = ctx.scaleTransition;
    const seg = segmented(t.scale, [
      { label: t.cinematic, title: tx('Uzaklıklar sıkıştırılır, cisimler büyütülür: hepsi bir arada görünür'), isOn: () => st.mode === 'cinematic', pick: () => st.set('cinematic') },
      { label: t.real, title: tx('Boyutlar ve uzaklıklar gerçek oranlarında'), isOn: () => st.mode === 'real', pick: () => st.set('real') },
    ]);
    st.onChange(seg.sync);
    const home = homeButton(t.home, () => void ctx.nav.home(), 'H');
    el.append(viewPop(popGroup(t.scale, seg.el), cameraChoice(ctx.engine.rig)), home);
    this.el = el;
  }
}
