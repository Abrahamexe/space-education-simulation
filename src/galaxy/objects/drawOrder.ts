import type { Group, Object3D, Vector3 } from 'three';
import type { DeepObject } from './common';

/**
 * Objects draw farthest first (a Group's renderOrder orders its whole subtree), after what is drawn
 * at order 0: a picture then hides what lies behind it (its cover) without dimming what is in front.
 */
export class DrawOrder {
  private readonly order: { o: DeepObject; d: number }[] = [];
  private readonly groupsOf = new WeakMap<DeepObject, Object3D[]>();

  /** `front`: a body drawn at order 1 within group 0 (the Milky Way): what is farther than it goes behind it. */
  apply(objects: readonly DeepObject[], eye: Vector3, front?: { centre: Vector3; backdrop: ReadonlySet<DeepObject> }): void {
    const order = this.order;
    order.length = 0;
    for (const o of objects) {
      if (!o.group.visible) continue;
      const p = (o as { position?: Vector3 }).position;
      order.push({ o, d: p ? eye.distanceToSquared(p) : 0 });
    }
    order.sort((a, b) => b.d - a.d);
    for (let i = 0; i < order.length; i++) {
      // A nested Group starts its own order: give it the object's.
      let groups = this.groupsOf.get(order[i].o);
      if (!groups) {
        groups = [];
        order[i].o.group.traverse((x) => (x as Group).isGroup && groups!.push(x));
        this.groupsOf.set(order[i].o, groups);
      }
      const { o, d } = order[i];
      const behind = !!front?.backdrop.has(o) && d > eye.distanceToSquared(front.centre);
      if (front?.backdrop.has(o)) this.setBehind(o, behind);
      for (const x of groups) x.renderOrder = behind ? 0 : 1 + i;
    }
  }

  private readonly own = new WeakMap<Object3D, number>();

  /** In group 0 the parts themselves are sorted: all of them between the sky and order 1, or each at its own again. */
  private setBehind(o: DeepObject, behind: boolean): void {
    o.group.traverse((x) => {
      if ((x as Group).isGroup) return;
      if (!this.own.has(x)) this.own.set(x, x.renderOrder);
      const own = this.own.get(x)!;
      x.renderOrder = behind ? 0.3 + 0.05 * own : own;
    });
  }
}
