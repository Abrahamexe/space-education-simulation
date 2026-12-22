import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnProjector } from '../../src/ui/darkmatter/shells.ts';

const radii = Float64Array.from({ length: 441 }, (_, i) => i * 0.5);

test('a uniform ball is as deep as its chord', () => {
  const project = columnProjector(radii, 221, 0);
  const ball = Float64Array.from(radii, (r) => (r <= 100 ? r * r : 0));
  const col = new Float32Array(221);
  project(ball, col);
  for (const b of [0, 40, 80]) assert.ok(Math.abs(col[b] - 2 * Math.sqrt(100 ** 2 - b ** 2)) < 2.5, `b = ${b}: ${col[b]}`);
  assert.equal(col[150], 0);
});

test('a thin shell is brightest at its rim', () => {
  const project = columnProjector(radii, 221, 0);
  const shell = Float64Array.from(radii, (r) => Math.exp(-0.5 * ((r - 150) / 5) ** 2) * r * r);
  const col = new Float32Array(221);
  project(shell, col);
  const peak = col.indexOf(Math.max(...col));
  assert.ok(peak > 135 && peak < 150, String(peak));
  assert.ok(col[peak] > 3 * col[0]);
});

test('negative parts count as empty; stride and offset are honoured', () => {
  const project = columnProjector(radii, 8, 1);
  const col = new Float32Array(16).fill(7);
  project(Float64Array.from(radii, () => -1), col, 2, 1);
  assert.deepEqual([...col], Array.from({ length: 16 }, (_, i) => (i % 2 ? 0 : 7)));
});
