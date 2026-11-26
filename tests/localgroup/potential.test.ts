import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nfwMass, nfwPhi, nfwAccel, r200, vEsc, projectedNfw, mwPhi, mwAccel, type Nfw } from '../../src/localgroup/physics/potential.ts';
import { MW } from '../../src/config/localgroup.ts';

const h: Nfw = { m200: 1e12, c: 10 };

test('nfwMass at r200 equals m200', () => {
  assert.ok(Math.abs(nfwMass(h, r200(h)) / h.m200 - 1) < 1e-6);
});

test('r200 of a 1e12 Msun halo is ~200 kpc', () => {
  const r = r200(h);
  assert.ok(r > 190 && r < 225, `r200 ${r}`);
});

test('nfwAccel matches the numerical gradient of nfwPhi', () => {
  const out = new Float64Array(3);
  for (const r of [3, 30, 300]) {
    const e = r * 1e-5;
    const g = -(nfwPhi(h, r + e) - nfwPhi(h, r - e)) / (2 * e);
    nfwAccel(h, r, 0, 0, out);
    assert.ok(Math.abs(out[0] / g - 1) < 1e-4, `r ${r}: ${out[0]} vs ${g}`);
  }
});

test('mwAccel matches the numerical gradient of mwPhi off-plane', () => {
  const out = new Float64Array(3);
  const [x, y, z] = [6, 3, 2];
  const e = 1e-4;
  mwAccel(MW.value, x, y, z, out);
  const gz = -(mwPhi(MW.value, x, y, z + e) - mwPhi(MW.value, x, y, z - e)) / (2 * e);
  const gx = -(mwPhi(MW.value, x + e, y, z) - mwPhi(MW.value, x - e, y, z)) / (2 * e);
  assert.ok(Math.abs(out[2] / gz - 1) < 1e-4);
  assert.ok(Math.abs(out[0] / gx - 1) < 1e-4);
});

test('escape speed at the Sun is 500-600 km/s', () => {
  const v = vEsc(MW.value, 8.2);
  assert.ok(v > 500 && v < 600, `vEsc ${v}`);
});

test('centre values are finite', () => {
  assert.ok(Number.isFinite(nfwPhi(h, 0)));
  assert.ok(Number.isFinite(projectedNfw(h, 0)));
  const out = new Float64Array(3);
  nfwAccel(h, 0, 0, 0, out);
  assert.ok(out.every(Number.isFinite));
});
