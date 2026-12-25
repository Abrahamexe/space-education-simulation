import { sizeMode, type SizeMode } from '../../core/sizeMode';
import type { Engine } from '../../core/Engine';
import type { GalaxyView } from '../../galaxy/GalaxyView';
import type { DrillSection } from '../DrillMenu';
import type { SearchItem } from '../Search';
import type { Vector3 } from 'three';
import { freeRoom } from './room';

/** One of the Milky Way's own scenes ("Takımyıldızlar", "Işık küren"…): a heading of the menu with what it stages. */
export interface Show {
  readonly section: DrillSection;
  searchItems(): SearchItem[];
  /** For links; null while nothing of it is on. */
  readonly currentId: string | null;
  /** Its middle stands in the middle of what the menus leave free, not of the window. */
  readonly roomy?: boolean;
  open(id: string): boolean;
  /** Each frame while it is on. */
  update(dt: number): void;
  /** Takes its things out of the scene. */
  stop(): void;
}

/** What a show may ask of the galaxy view's interface. */
export interface ShowHost {
  readonly view: GalaxyView;
  readonly engine: Engine;
  readonly stage: ShowStage;
  /** Fills the card beside the scene; `act` hears its [data-act] buttons and inputs. */
  card(html: string, act: (what: string, el: HTMLElement) => void): HTMLElement;
  mark(id: string | null): void;
  openList(id: string): void;
  /** Out of the scene that is on, its card with it. */
  leave(): void;
  refresh(id: string): void;
  /** To a thing of this view, by its id. */
  go(id: string): void;
  /** Out of the scene and to a star of it, as listed under "Yıldızlar" or "Gezegen sistemleri". */
  visitStar(at: Vector3, vmag: number, planets?: number): void;
  /** The same for a pulsar of the ATNF catalogue. */
  visitPulsar(name: string): void;
}

/**
 * The view set up for a show, and put back after it: the true sizes (what is shown is real), the names of the
 * other things out of the way, the camera and its field of view as they were.
 */
export class ShowStage {
  private before: { size: SizeMode; fov: number; pose: { offset: Vector3; up: Vector3; at: Vector3 } } | null = null;
  private back: typeof this.before = null;
  private show: Show | null = null;
  private wanted = 0;

  constructor(private readonly view: GalaxyView) {}

  get current(): Show | null {
    return this.show;
  }

  begin(show: Show): void {
    if (this.show && this.show !== show) this.show.stop();
    this.show = show;
    this.paths(false);
    // Opened while the camera was still on its way back from another: that way's end is where to return to.
    this.before ??= this.back ?? { size: sizeMode.mode, fov: this.view.camera.fov, pose: this.view.pose };
    this.back = null;
    this.closing = 0;
    if (!this.wanted) this.wanted = this.view.camera.fov;
    sizeMode.set('real');
    // The Local Bubble and its like would lie over the figures.
    this.view.structures.group.visible = !show.roomy;
    if (this.view.sunPath) this.view.setSunPath(false);
    this.view.holdDive = true;
    document.body.classList.add('galaxy-show');
  }

  /** The runaway pulsars' paths would read as lines of the show. */
  private paths(on: boolean): void {
    this.view.scene.traverse((o) => {
      if (o.name.startsWith('flight-')) o.visible = on;
    });
  }

  /** `back`: the camera goes where it was too. */
  end(back: boolean): void {
    this.show?.stop();
    this.show = null;
    const b = this.before;
    this.before = null;
    this.paths(true);
    this.view.structures.group.visible = true;
    this.view.holdDive = false;
    document.body.classList.remove('galaxy-show');
    this.view.controls.autoRotate = false;
    if (!b) return;
    sizeMode.set(b.size);
    this.wanted = 0;
    if (back && this.view.active && !this.view.leaving) {
      this.wanted = b.fov;
      this.back = b;
      void this.view.flyToPose(b.pose.offset, b.pose.up, b.pose.at).then(() => {
        if (this.back !== b) return;
        this.back = null;
        this.wanted = 0;
      });
      this.closing = b.fov;
    } else this.setFov(b.fov);
  }

  private closing = 0;

  /** The field of view the scene is best seen in; the camera opens or narrows to it on its way. */
  set fov(deg: number) {
    this.wanted = deg;
  }

  private setFov(v: number): void {
    this.view.camera.fov = v;
    this.view.camera.updateProjectionMatrix();
  }

  /** A slow turn round the scene shows its depth, until the viewer takes over. */
  drift(on: boolean): void {
    this.view.controls.autoRotate = on && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.view.controls.autoRotateSpeed = 0.22;
  }

  private readonly shift = { x: 0, y: 0, tx: 0, ty: 0 };
  private readAt = 0;

  /** The scene's middle moves clear of the menus (on a phone: up, off the card), and back once the show is over. */
  private clear(dt: number): void {
    const s = this.shift;
    const now = performance.now();
    if (!this.show) s.tx = s.ty = 0;
    else if (!this.show.roomy) {
      s.tx = 0;
      s.ty = window.innerWidth < 760 ? 0.2 : 0;
    } else if (now - this.readAt > 300) {
      this.readAt = now;
      const r = freeRoom();
      s.tx = 0.5 - (r.x0 + r.x1) / 2 / window.innerWidth;
      s.ty = 0.5 - (r.y0 + r.y1) / 2 / window.innerHeight;
    }
    if (s.x === s.tx && s.y === s.ty) return;
    const k = 1 - Math.exp(-dt * 4);
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    if (Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) < 2e-4) [s.x, s.y] = [s.tx, s.ty];
    if (s.x || s.y) this.view.camera.setViewOffset(1, 1, s.x, s.y, 1, 1);
    else this.view.camera.clearViewOffset();
  }

  update(dt: number): void {
    this.clear(dt);
    const to = this.wanted || this.closing;
    if (to) {
      const f = this.view.camera.fov;
      if (Math.abs(to - f) > 0.02) this.setFov(f + (to - f) * (1 - Math.exp(-dt * 2.2)));
      else if (!this.wanted && this.closing) {
        this.setFov(this.closing);
        this.closing = 0;
      }
    }
    this.show?.update(dt);
  }
}
