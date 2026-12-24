import { test } from 'node:test';
import assert from 'node:assert/strict';
import data from '../../src/data/generated/ladder.json' with { type: 'json' };

/** The distance ladder lesson: its data and the figures it quotes (src/ui/lessons/ladder.ts). */
const M = (days: number) => -2.43 * (Math.log10(days) - 1) - 4.05;
const pc = (m: number, abs: number) => 10 ** ((m - abs) / 5 + 1);

test('the measured light curves are whole', () => {
  assert.deepEqual([data.cepheid.length, data.m31v1.length, data.sn2011fe.length], [92, 129, 64]);
  assert.ok(data.cepheid.every(([t, m]) => t > 7800 && m > 3.5 && m < 4.6));
  assert.ok(data.m31v1.every(([p, m]) => p >= 0 && p < 1 && m > 17.5 && m < 19.7));
});

test('only the right period folds delta Cephei into one curve', () => {
  const nights = data.cepheid.filter(([t]) => t > 8200 && t < 8480);
  /** Sum of the steps between points next to each other in phase. */
  const rough = (P: number) => {
    const f = nights.map(([t, m]) => [(t / P) % 1, m]).sort((a, b) => a[0] - b[0]);
    return f.reduce((s, [, m], i) => s + Math.abs(m - f[(i + 1) % f.length][1]), 0);
  };
  const tried = Array.from({ length: 176 }, (_, i) => 5.2 + i * 0.002);
  const best = tried.reduce((a, b) => (rough(b) < rough(a) ? b : a));
  assert.ok(Math.abs(best - 5.3661) < 0.02, `best period ${best}`);
});

test('quoted distances and magnitudes', () => {
  assert.ok(Math.abs(M(5.3661) + 3.39) < 0.01);
  assert.ok(Math.abs(pc(19.4, M(31.4)) / 1000 - 854) < 2);
  assert.ok(Math.abs(9.99 - 0.08 - 29.1 + 19.19) < 1e-9);
  assert.ok(Math.abs(10 ** (0.4 * 2.43) - 9.4) < 0.1);
});
