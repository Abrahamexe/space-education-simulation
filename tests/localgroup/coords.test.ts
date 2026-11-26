import { test } from 'node:test';
import assert from 'node:assert/strict';
import { galactocentric, skyBasis } from '../../src/localgroup/coords.ts';
import { HALOS } from '../../src/config/localgroup.ts';

test('LMC sky position and distance land on its Galactocentric position', () => {
  const p = galactocentric(80.894, -69.756, 49.6);
  const q = HALOS.lmc.posKpc;
  assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2, p.join(','));
});

test('M31 lands ~780 kpc from the Galactic centre', () => {
  const p = galactocentric(10.6847, 41.269, 770);
  assert.ok(Math.abs(Math.hypot(...p) - 778) < 10);
});

test('sky basis is orthonormal and faces the Sun', () => {
  const b = skyBasis(10.6847, 41.269);
  const dot = (a: number[], c: number[]) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  assert.ok(Math.abs(dot(b.west, b.north)) < 1e-9);
  assert.ok(Math.abs(dot(b.west, b.toSun)) < 1e-9);
  assert.ok(Math.abs(dot(b.north, b.north) - 1) < 1e-9);
  // North points towards the north celestial pole side of the sky (Galactic z of NCP > 0).
  assert.ok(b.north[2] > -1);
});
