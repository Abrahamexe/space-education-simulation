import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timingMass, timingOrbit, timingCurve, predictSpeed } from '../../src/localgroup/physics/timing.ts';

test('timing mass for M31 today is 3.5-5.5e12 Msun', () => {
  const m = timingMass(770, -109, 13.8);
  assert.ok(m, 'solution expected');
  assert.ok(m.mSun > 3.5e12 && m.mSun < 5.5e12, `M ${m.mSun}`);
});

test('timingOrbit round-trips the timing mass', () => {
  const m = timingMass(770, -109, 13.8)!;
  const o = timingOrbit(m.mSun, 13.8, m.eta);
  assert.ok(Math.abs(o.rKpc - 770) < 0.5, `r ${o.rKpc}`);
  assert.ok(Math.abs(o.vKms + 109) < 0.1, `v ${o.vKms}`);
});

test('receding or zero-age input has no solution', () => {
  assert.equal(timingMass(770, 20, 13.8), null);
  assert.equal(timingMass(770, -109, 0), null);
  assert.equal(timingMass(0, -109, 13.8), null);
});

test('timingCurve starts at r=0 and is finite', () => {
  const c = timingCurve(4.5e12, 770, 13.8, 64);
  assert.equal(c.length, 128);
  assert.equal(c[1], 0);
  assert.ok(c.every(Number.isFinite));
});

test('predictSpeed at the timing mass returns the observed speed', () => {
  const m = timingMass(770, -109, 13.8)!;
  const p = predictSpeed(m.mSun, 770, 13.8);
  assert.ok(p && Math.abs(p.vKms + 109) < 0.1, String(p?.vKms));
});

test('too small a mass never turns around: no approaching solution', () => {
  assert.equal(predictSpeed(1e11, 770, 13.8), null);
  assert.equal(timingCurve(1e11, 770, 13.8, 64).length, 0);
});
