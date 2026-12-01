import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armLine, armRadius, armWidth, REID_ARMS } from '../../src/galaxy/reidArms.ts';

const arm = (id: string) => REID_ARMS.find((a) => a.id === id)!;

test('every arm passes through its kink radius at the kink azimuth', () => {
  for (const a of REID_ARMS) assert.ok(Math.abs(armRadius(a, a.betaKink) - a.rKink) < 1e-9, a.id);
});

test('arms wind inward the way the Galaxy rotates (positive pitch: R falls with β)', () => {
  for (const id of ['scutum', 'sagittarius', 'local', 'perseus', 'outer']) {
    const a = arm(id);
    const line = armLine(a, 1);
    for (let i = 1; i < line.length; i++) assert.ok(line[i][0] < line[i - 1][0], `${id} @${line[i][1]}°`);
  }
});

test('the Local arm lies within ~0.6 kpc of the Sun (R = 8.15 kpc at β = 0)', () => {
  assert.ok(Math.abs(armRadius(arm('local'), 0) - 8.15) < 0.6);
});

test('Perseus is outside the Sun, Sagittarius-Carina inside it (as seen from the Sun)', () => {
  assert.ok(armRadius(arm('perseus'), 0) > 8.15 + 1);
  assert.ok(armRadius(arm("sagittarius"), 2) < 8.15 - 1.0);
});

test('the line covers the measured azimuths, ends included', () => {
  const a = arm('perseus');
  const line = armLine(a, 1);
  assert.equal(line[0][1], a.betaMin);
  assert.equal(line[line.length - 1][1], a.betaMax);
});

test('arm width grows outward by 42 pc per kpc and stays positive', () => {
  const a = arm('perseus');
  assert.ok(Math.abs(armWidth(a, a.rKink + 1) - (a.width + 0.042)) < 1e-9);
  assert.ok(armWidth(arm('norma'), 0.1) >= 0.05);
});
