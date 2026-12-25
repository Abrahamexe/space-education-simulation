import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageAt, NOW_GYR, sizeAt, T0 } from '../../src/physics/earlyUniverse.ts';

test('the first light, the first galaxies and today stand at their known ages', () => {
  assert.ok(Math.abs(ageAt(1 / 1090) - 3.72e-4) < 1e-5, `${ageAt(1 / 1090)}`);
  assert.ok(Math.abs(ageAt(1 / 11) - 0.47) < 0.02, `${ageAt(1 / 11)}`);
  assert.ok(Math.abs(NOW_GYR - 13.79) < 0.06, `${NOW_GYR}`);
});

test('size and age undo each other, and the first light was near 3000 K', () => {
  for (const t of [1e-4, 3.8e-4, 0.02, 0.5, 3, 13]) assert.ok(Math.abs(ageAt(sizeAt(t)) / t - 1) < 1e-5);
  const T = T0 / sizeAt(3.8e-4);
  assert.ok(T > 2850 && T < 3050, `${T}`);
});
