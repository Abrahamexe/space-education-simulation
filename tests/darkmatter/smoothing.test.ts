import test from 'node:test';
import assert from 'node:assert/strict';
import { columnScale, particleSpacing, spacingOf } from '../../src/ui/darkmatter/render/smoothing.ts';

function cube(n: number, side: number, x0 = 0, seed = 5): number[] {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: 3 * n }, (_, i) => r() * side + (i % 3 === 0 ? x0 : 0));
}

test('spacing of an even cloud is about the cube root of its volume per particle', () => {
  const n = 4096;
  const h = particleSpacing(new Float32Array(cube(n, 10)));
  const want = 10 / Math.cbrt(n);
  const mean = h.reduce((a, b) => a + b, 0) / n;
  assert.ok(mean > want * 0.6 && mean < want * 1.4, `${mean} vs ${want}`);
});

test('crowded particles get smaller clouds than sparse ones', () => {
  const p = new Float32Array([...cube(1000, 1), ...cube(1000, 10, 20)]);
  const h = particleSpacing(p);
  const m = (a: number, b: number) => h.subarray(a, b).reduce((x, y) => x + y, 0) / (b - a);
  const ratio = m(1000, 2000) / m(0, 1000);
  assert.ok(ratio > 7 && ratio < 13, String(ratio));
});

test('particles on one spot and an empty set are safe', () => {
  assert.ok(particleSpacing(new Float32Array(300)).every((v) => v === 0));
  assert.equal(particleSpacing(new Float32Array(0)).length, 0);
  assert.ok(Number.isFinite(columnScale(new Float32Array(300))));
});

test('spacings are remembered per array', () => {
  const p = new Float32Array(cube(100, 1));
  assert.equal(spacingOf(p), spacingOf(p));
  assert.equal(spacingOf(p.subarray(0, 150)).length, 50);
});
