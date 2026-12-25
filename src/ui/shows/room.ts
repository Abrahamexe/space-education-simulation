import { Vector3 } from 'three';
import { labelFloor } from '../labelFloor';

/** The part of the window that no menu, card or band covers (CSS px). */
export interface Room {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** What the open list on the left and the card (on the right, or on a phone over the lower part) leave free. */
export function freeRoom(): Room {
  const [w, h] = [window.innerWidth, window.innerHeight];
  const r: Room = { x0: 0, x1: w, y0: 84, y1: labelFloor(h) + 20 };
  for (const el of document.querySelectorAll<HTMLElement>('.hud-left .dm, .ux-left .dm, .galaxy-card[data-open="true"]')) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) continue;
    if (b.width > w * 0.6) {
      if (b.top + b.height / 2 > h / 2) r.y1 = Math.min(r.y1, b.top);
      else r.y0 = Math.max(r.y0, b.bottom);
    } else if (b.left + b.width / 2 < w / 2) r.x0 = Math.max(r.x0, b.right);
    else r.x1 = Math.min(r.x1, b.left);
  }
  // Too little left to show anything in: over the menus after all.
  if (r.x1 - r.x0 < w * 0.25) [r.x0, r.x1] = [0, w];
  if (r.y1 - r.y0 < h * 0.18) [r.y0, r.y1] = [84, h * 0.6];
  return r;
}

/** Half the room's width and height as shares of half the window's height, with space left for the names. */
export function reachOf(r: Room): { x: number; y: number } {
  const h = window.innerHeight;
  const small = window.innerWidth < 760;
  // A name stands to the right of its star; the middle stays the middle, so both sides give way.
  return { x: Math.max(40, r.x1 - r.x0 - (small ? 90 : 210)) / h, y: Math.max(40, r.y1 - r.y0 - (small ? 36 : 70)) / h };
}

/** Middle of a small ball that holds all the points (Ritter's way, then drawn tighter). */
export function middleOf(points: readonly Vector3[]): Vector3 {
  const c = points.reduce((a, p) => a.add(p), new Vector3()).divideScalar(points.length);
  for (let i = 0; i < 400; i++) {
    let far = points[0];
    for (const p of points) if (p.distanceToSquared(c) > far.distanceToSquared(c)) far = p;
    c.lerp(far, 1 / (i + 2));
  }
  return c;
}

/** How far from `at`, looking along −`dir`, the eye must be for all the points to lie in the room. `tan`: of half the field of view. */
export function distanceFor(points: readonly Vector3[], at: Vector3, dir: Vector3, up: Vector3, tan: number, reach: { x: number; y: number }): number {
  const right = new Vector3().crossVectors(up, dir).normalize();
  const top = new Vector3().crossVectors(dir, right);
  const v = new Vector3();
  let d = 0;
  for (const p of points) {
    v.subVectors(p, at);
    d = Math.max(d, v.dot(dir) + Math.max(Math.abs(v.dot(right)) / (tan * reach.x), Math.abs(v.dot(top)) / (tan * reach.y)));
  }
  return d;
}

/** From one place among them: where to look and the field of view (tan of its half) that takes in all these directions. */
export function gaze(dirs: readonly Vector3[], first: Vector3, up: Vector3, reach: { x: number; y: number }): { dir: Vector3; tan: number } {
  const dir = first.clone().normalize();
  let tan = 0;
  for (let i = 0; i < 6; i++) {
    const right = new Vector3().crossVectors(dir, up).normalize();
    const top = new Vector3().crossVectors(right, dir);
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const d of dirs) {
      const z = Math.max(d.dot(dir), 0.05);
      const [x, y] = [d.dot(right) / z, d.dot(top) / z];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    tan = Math.max(-x0 / reach.x, x1 / reach.x, -y0 / reach.y, y1 / reach.y);
    if (i < 5) dir.addScaledVector(right, ((x0 + x1) / 2) * 0.8).addScaledVector(top, ((y0 + y1) / 2) * 0.8).normalize();
  }
  return { dir, tan };
}
