import { test } from 'node:test';
import assert from 'node:assert/strict';
import { massBar } from '../../src/localgroup/stops/massBar.ts';

test('ratio of required to visible mass is spelled out', () => {
  const h = massBar(1e11, 4.5e12);
  assert.match(h, /45/);
  assert.doesNotMatch(h, /NaN|Infinity/);
});

test('no solution is said in words, never as NaN', () => {
  const h = massBar(1e11, null);
  assert.match(h, /çözüm yok/);
  assert.doesNotMatch(h, /NaN|Infinity|undefined/);
});

test('required below visible says no extra mass is needed', () => {
  const h = massBar(1e11, 5e10);
  assert.match(h, /gerek yok/);
});

test('bar widths stay within 0-100%', () => {
  const h = massBar(1, 1e30);
  for (const m of h.matchAll(/width:\s*([\d.]+)%/g)) assert.ok(Number(m[1]) >= 0 && Number(m[1]) <= 100, m[1]);
});

import { armsOnly, streamMismatch } from '../../src/localgroup/physics/streamFit.ts';

test('stream misfit: identical arms score ~0, a shifted model scores its shift', () => {
  const core = [0, 0, 0];
  const pts = new Float32Array(Array.from({ length: 300 }, (_, i) => [20 + i * 0.2, 0, 0]).flat());
  const arms = armsOnly(pts, core);
  assert.ok(streamMismatch(arms, arms) < 1e-6);
  const shifted = arms.map((v, i) => (i % 3 === 1 ? v + 5 : v));
  const d = streamMismatch(shifted, arms);
  assert.ok(Math.abs(d - 1.25 * 5) < 0.01, String(d));
  assert.equal(streamMismatch(new Float32Array(0), arms), Infinity);
});
