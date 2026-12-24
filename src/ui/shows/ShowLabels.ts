import type { Vector3 } from 'three';
import type { GalaxyView } from '../../galaxy/GalaxyView';
import { labelFloor, labelWidth, onMenu } from '../labelFloor';

export interface ShowLabel {
  text: string;
  at: Vector3;
  /** Written first when two names would meet. */
  rank: number;
  /** Second, quieter part (a distance, a date). */
  note?: string;
  run?: () => void;
  when?: () => boolean;
}

const H = 18;

/** The names of what a show has put into the scene, clear of the menus and of each other. */
export class ShowLabels {
  private readonly el = document.createElement('div');
  private items: { l: ShowLabel; el: HTMLButtonElement }[] = [];

  constructor(private readonly view: GalaxyView) {
    this.el.className = 'labels show-labels';
    this.el.setAttribute('aria-hidden', 'true');
    document.body.append(this.el);
  }

  set(list: readonly ShowLabel[]): void {
    this.items = [...list]
      .sort((a, b) => a.rank - b.rank)
      .map((l) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'label';
        el.tabIndex = -1;
        el.textContent = l.text;
        if (l.note) {
          const s = document.createElement('small');
          s.textContent = l.note;
          el.append(s);
        }
        if (l.run) el.addEventListener('click', l.run);
        else el.style.pointerEvents = 'none';
        return { l, el };
      });
    this.el.replaceChildren(...this.items.map((x) => x.el));
  }

  update(): void {
    if (!this.items.length) return;
    const [w, h] = [window.innerWidth, window.innerHeight];
    const floor = labelFloor(h);
    const placed: { x: number; y: number; w: number }[] = [];
    for (const { l, el } of this.items) {
      const p = l.when && !l.when() ? null : this.view.project(l.at, w, h);
      let show = !!p && p.y < floor;
      if (p && show) {
        const lw = labelWidth(el, l.text.length * 8 + 22);
        const x = p.x + 9;
        const y = p.y - H / 2;
        show = !onMenu(x, y, lw, H) && !placed.some((o) => x < o.x + o.w && x + lw > o.x && Math.abs(y - o.y) < H);
        if (show) {
          placed.push({ x, y, w: lw });
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      }
      const v = String(show);
      if (el.dataset.visible !== v) el.dataset.visible = v;
    }
  }
}
