import type { Object3D, Vector3 } from 'three';
import type { NebulaDef } from '../../config/deepsky';
import type { ExtraDef } from '../../config/extragalactic';
import { sizeMode } from '../../core/sizeMode';
import type { ExtraObject } from './ExtraObject';
import type { SlicedNebula } from './SlicedNebula';
import type { DeepObject } from './common';
import { sizedDef, trueSize } from './trueSize';

type Pictured = SlicedNebula | ExtraObject;

interface Entry {
  def: NebulaDef | ExtraDef;
  make: (def: never) => Pictured;
  now: Pictured;
  real: boolean;
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
/** The new picture is waited for this long before the old one goes (ms). */
const WAIT = 8000;

/**
 * The objects made from photographs, rebuilt when the size mode changes: everything in them (relief,
 * body, gas around, particles) hangs on the picture's width. One in view stays until its successor is
 * ready. The targets keep their identity: labels, menus and flights hold on to them.
 */
export class PictureSizes {
  private readonly entries: Entry[] = [];
  private run = 0;

  /**
   * `objects`: the list they are drawn from; `eye`: where the camera is (pc).
   * `onSwap`: `now` has taken the place of `before`.
   */
  constructor(
    private readonly objects: DeepObject[],
    private readonly parent: Object3D,
    private readonly eye: () => Vector3 | null,
    private readonly onSwap: (now: Pictured, before: Pictured) => void,
  ) {
    sizeMode.onChange(() => void this.apply());
  }

  add<D extends NebulaDef | ExtraDef>(def: D, make: (def: D) => Pictured): Pictured {
    const now = make(sizedDef(def, sizeMode.real));
    const k = trueSize(def);
    if (k !== undefined && Math.abs(k - 1) > 0.02) this.entries.push({ def, make: make as Entry['make'], now, real: sizeMode.real });
    return now;
  }

  private async apply(): Promise<void> {
    const run = ++this.run;
    // What is on screen first.
    const list = [...this.entries].sort((a, b) => Number(b.now.group.visible) - Number(a.now.group.visible));
    for (const e of list) {
      const real = sizeMode.real;
      if (e.real === real) continue;
      const next = e.make(sizedDef(e.def, real) as never);
      const eye = this.eye();
      if (e.now.group.visible && eye) {
        await next.preload(eye).catch(() => undefined);
        const t = performance.now();
        while (!next.ready && performance.now() - t < WAIT && run === this.run) await nextFrame();
      } else await nextFrame();
      if (run !== this.run) {
        next.dispose();
        return;
      }
      this.swap(e, next, real);
    }
  }

  private swap(e: Entry, next: Pictured, real: boolean): void {
    const before = e.now;
    next.targets.forEach((t, i) => {
      const kept = before.targets[i];
      kept.position.copy(t.position);
      next.targets[i] = Object.assign(kept, t, { position: kept.position });
    });
    this.objects[this.objects.indexOf(before)] = next;
    this.parent.remove(before.group);
    this.parent.add(next.group);
    e.now = next;
    e.real = real;
    this.onSwap(next, before);
    before.dispose();
  }
}
