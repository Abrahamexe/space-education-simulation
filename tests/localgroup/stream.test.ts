import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leapfrog } from '../../src/localgroup/physics/integrate.ts';
import { sprayStream } from '../../src/localgroup/physics/stream.ts';
import { mwAccel, mwPhi, vEsc } from '../../src/localgroup/physics/potential.ts';
import { KMS_TO_KPC_PER_GYR } from '../../src/localgroup/physics/units.ts';
import { MW, SGR } from '../../src/config/localgroup.ts';

const K2 = KMS_TO_KPC_PER_GYR ** 2;
const acc = (x: number, y: number, z: number, o: Float64Array) => {
  mwAccel(MW.value, x, y, z, o);
  o[0] *= K2; o[1] *= K2; o[2] *= K2;
};
const energy = (s: Float64Array) => 0.5 * (s[3] ** 2 + s[4] ** 2 + s[5] ** 2) + mwPhi(MW.value, s[0], s[1], s[2]) * K2;

test('leapfrog conserves energy to 1e-4 over 2 Gyr', () => {
  const r = 20;
  const v = 0.6 * vEsc(MW.value, r) * KMS_TO_KPC_PER_GYR;
  const s = new Float64Array([r, 0, 1, 0, v, 0.3 * v]);
  const e0 = energy(s);
  leapfrog(s, acc, 1e-3, 2000);
  assert.ok(Math.abs(energy(s) / e0 - 1) < 1e-4, `${energy(s)} vs ${e0}`);
});

test('Sagittarius spray makes long, finite arms quickly', () => {
  const t0 = performance.now();
  const { stars, prog } = sprayStream({ mw: MW.value, progenitor: SGR.value.state, progM: SGR.value.massSun, tBackGyr: 3, nPerStep: 2 });
  const ms = performance.now() - t0;
  assert.ok(stars.length > 0 && stars.length % 3 === 0);
  assert.ok(stars.every(Number.isFinite) && prog.every(Number.isFinite));
  const p = SGR.value.state;
  const pn = Math.hypot(p[0], p[1], p[2]);
  const ang: number[] = [];
  for (let i = 0; i < stars.length; i += 3) {
    const n = Math.hypot(stars[i], stars[i + 1], stars[i + 2]);
    const c = (stars[i] * p[0] + stars[i + 1] * p[1] + stars[i + 2] * p[2]) / (n * pn);
    ang.push((Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI);
  }
  ang.sort((a, b) => a - b);
  assert.ok(ang[ang.length >> 1] > 20, `median ${ang[ang.length >> 1]}`);
  // Loose: npm test runs files in parallel; this catches an order-of-magnitude slowdown, not jitter.
  assert.ok(ms < 600, `took ${ms} ms`);
});
