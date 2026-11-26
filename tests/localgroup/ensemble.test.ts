import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runEnsemble } from '../../src/localgroup/physics/ensemble.ts';

test('same seed gives the same merger fraction', () => {
  const a = runEnsemble({ seed: 1, n: 64, tEndGyr: 10 });
  const b = runEnsemble({ seed: 1, n: 64, tEndGyr: 10 });
  assert.equal(a.mergedFrac, b.mergedFrac);
  assert.equal(a.tracks.length, 64 * a.steps * 3);
});

test('a head-on orbit with no errors merges', () => {
  const r = runEnsemble({ seed: 1, n: 4, tEndGyr: 10, overrides: { noErrors: true, vTanKms: 0 } });
  assert.equal(r.mergedFrac, 1);
});

test('default ensemble merges in 20-80% of samples within 10 Gyr (Sawala+2025 ~50%)', () => {
  const t0 = performance.now();
  const r = runEnsemble({ seed: 3, n: 200, tEndGyr: 10 });
  const ms = performance.now() - t0;
  assert.ok(r.mergedFrac > 0.2 && r.mergedFrac < 0.8, `frac ${r.mergedFrac}`);
  assert.ok(r.tracks.every(Number.isFinite));
  // Loose: npm test runs files in parallel; this catches an order-of-magnitude slowdown, not jitter.
  assert.ok(ms < 3000, `took ${ms} ms`);
});
