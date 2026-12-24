import assert from 'node:assert/strict';
import { test } from 'node:test';
import { framePose, project, type V2, type V3 } from '../../src/core/framePose.ts';

const unit = (a: number[]): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const back = unit([0.3, -0.5, 0.8]);
const right = unit([...cross([0.2, 1, 0.1], back)]);
const cam = { back, right, up: cross(back, right) };
const middle: V2 = [960, 540];
const towards = (x: number, y: number, f: number): V3 =>
  unit([0, 1, 2].map((i) => (cam.right[i] * (x - middle[0])) / f - (cam.up[i] * (y - middle[1])) / f - cam.back[i]));

for (const [name, f, pts] of [
  ['a narrow telescope', 125000, [[290, 45], [140, 237], [433, 251]]],
  ['a wide lens', 1900, [[782, 646], [1055, 899], [1614, 1079]]],
  ['something far off the picture', 21000, [[885, 870], [1640, 5300]]],
] as [string, number, V2[]][])
  test(`finds the camera again: ${name}`, () => {
    const p = framePose(pts.map((px) => ({ px, dir: towards(px[0], px[1], f) })), f, middle);
    assert.ok(p.error < 1e-3, String(p.error));
    for (const k of ['right', 'up', 'back'] as const) assert.ok(cam[k].every((v, i) => Math.abs(v - p[k][i]) < 1e-6), k);
  });

test('one sight and a leaning pole', () => {
  const f = 20000;
  const pole = unit([0, 1, 2].map((i) => cam.up[i] * Math.cos(0.4) + cam.right[i] * Math.sin(0.4) + cam.back[i] * 0.3));
  const p = framePose([{ px: middle, dir: towards(...middle, f) }], f, middle, { pole, deg: (0.4 * 180) / Math.PI });
  assert.ok(cam.up.every((v, i) => Math.abs(v - p.up[i]) < 1e-6));
});

test('a measuring error is shared out between the sights', () => {
  const f = 50000;
  const pts: V2[] = [[500, 400], [1400, 700]];
  const p = framePose([{ px: [500, 400], dir: towards(...pts[0], f) }, { px: [1410, 703.4], dir: towards(...pts[1], f) }], f, middle);
  const a = project(p, towards(...pts[0], f), f, middle);
  assert.ok(Math.abs(Math.hypot(a[0] - 500, a[1] - 400) - p.error) < 0.05);
  assert.ok(p.error > 4 && p.error < 6);
});
