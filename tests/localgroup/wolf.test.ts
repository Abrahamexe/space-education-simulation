import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wolfMass, massToLight } from '../../src/localgroup/physics/wolf.ts';

test('Draco half-light mass is ~1.70e7 Msun', () => {
  const m = wolfMass(9.1, 221);
  assert.ok(Math.abs(m / 1.70e7 - 1) < 0.02, `M ${m}`);
});

test('Segue 1 mass-to-light exceeds 1000', () => {
  assert.ok(massToLight(wolfMass(3.7, 29), -1.5) > 1000);
});

test('zero dispersion gives zero mass', () => {
  assert.equal(wolfMass(0, 100), 0);
});
