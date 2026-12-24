export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

/** A thing whose centre was measured on a photograph, and the way to it from the camera (unit vector). */
export interface Sight {
  dir: V3;
  px: V2;
}

export interface FramePose {
  /** The camera's axes in the scene: right, up, and backwards (it looks along the opposite of the last). */
  right: V3;
  up: V3;
  back: V3;
  /** Mean distance (px of the photograph) between where the things are and where they should be. */
  error: number;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V3, ka: number, b: V3, kb: number): V3 => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** What of `a` stands across `n`. */
const across = (a: V3, n: V3): V3 => mix(a, 1, n, -dot(a, n));

/** Where a direction falls on the photograph (px); `focal`: px for a tangent of 1. */
export function project(pose: Pick<FramePose, 'right' | 'up' | 'back'>, dir: V3, focal: number, middle: V2): V2 {
  const z = -dot(dir, pose.back);
  return [middle[0] + (focal * dot(dir, pose.right)) / z, middle[1] - (focal * dot(dir, pose.up)) / z];
}

/**
 * Which way a camera was turned when it took a photograph, from where the things on it stand. The first sight is
 * aimed at, the turn about it is the least-squares fit of the others, and the mean error left is then shared out.
 * With one sight only, `north` says how its pole leans on the photograph (degrees clockwise from straight up).
 */
export function framePose(sights: readonly Sight[], focal: number, middle: V2, north?: { pole: V3; deg: number }): FramePose {
  const seen = (p: V2): V3 => unit([(p[0] - middle[0]) / focal, -(p[1] - middle[1]) / focal, -1]);
  const u = unit(sights[0].dir);
  let aim: V2 = sights[0].px;
  let pose!: FramePose;
  for (let turn = 0; turn < 4; turn++) {
    const v = seen(aim);
    let c = 0;
    let s = 0;
    // One frame across the sight line in the camera, one in the scene, and the angle between them.
    const e1 = unit(across([0, 1, 0], v));
    const e2 = cross(v, e1);
    const f1 = unit(across(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u));
    const f2 = cross(u, f1);
    const add = (cam: V3, scene: V3) => {
      const [cx, cy, sx, sy] = [dot(cam, e1), dot(cam, e2), dot(scene, f1), dot(scene, f2)];
      c += cx * sx + cy * sy;
      s += cx * sy - cy * sx;
    };
    for (const k of sights.slice(1)) add(across(seen(k.px), v), across(unit(k.dir), u));
    if (north && sights.length === 1) {
      const a = (north.deg * Math.PI) / 180;
      add(across([Math.sin(a), Math.cos(a), 0], v), across(north.pole, u));
    }
    const h = Math.hypot(c, s) || 1;
    c /= h;
    s /= h;
    const g1 = mix(f1, c, f2, s);
    const g2 = mix(f1, -s, f2, c);
    // The camera's axis i, seen from the scene: its part along the sight and across it.
    const axis = (a: V3): V3 => {
      const p = mix(g1, dot(a, e1), g2, dot(a, e2));
      return unit(mix(p, 1, u, dot(a, v)));
    };
    pose = { right: axis([1, 0, 0]), up: axis([0, 1, 0]), back: axis([0, 0, 1]), error: 0 };
    let ex = 0;
    let ey = 0;
    let sum = 0;
    for (const k of sights) {
      const p = project(pose, unit(k.dir), focal, middle);
      ex += (k.px[0] - p[0]) / sights.length;
      ey += (k.px[1] - p[1]) / sights.length;
      sum += Math.hypot(k.px[0] - p[0], k.px[1] - p[1]) / sights.length;
    }
    pose.error = sum;
    aim = [aim[0] + ex, aim[1] + ey];
  }
  return pose;
}
