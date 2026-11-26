import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minHaloMassBound } from '../../src/localgroup/physics/escape.ts';
import { vEsc } from '../../src/localgroup/physics/potential.ts';
import { MW } from '../../src/config/localgroup.ts';

const withHalo = (m200: number) => ({ ...MW.value, halo: { ...MW.value.halo, m200 } });

test('Leo I bound needs a halo whose escape speed reaches 200 km/s at 260 kpc', () => {
  const m = minHaloMassBound(260, 200, MW.value);
  assert.ok(m !== null && Number.isFinite(m));
  assert.ok(vEsc(withHalo(m), 260) >= 199.9);
  assert.ok(vEsc(withHalo(m * 0.95), 260) < 200);
});

test('a speed no halo up to 1e13 can hold gives null', () => {
  assert.equal(minHaloMassBound(260, 5000, MW.value), null);
});
