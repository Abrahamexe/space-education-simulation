import assert from 'node:assert/strict';
import test from 'node:test';
import { dirOf, DIRS, IMAGES, newLight, radiusWith, shadowEdge, shadowShare, shiftOf, speedAt, SUN_KM, SUN_S, SWEEP_MAX, tide, timeLeft, trace } from '../../src/physics/blackfall.ts';

const DEG = 180 / Math.PI;
const near = (a: number, b: number, e: number, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} ≠ ${b}`);

test('Sgr A*: size and the last seconds', () => {
  near(2 * SUN_KM * 4.3e6, 12.7e6, 0.1e6);
  near(timeLeft(2) * SUN_S * 4.3e6, 28.2, 0.2);
  near(radiusWith(timeLeft(1.3)), 1.3, 1e-9);
  assert.equal(speedAt(2), 1);
  assert.ok(tide(2, 4.3e6) < 1e-3 && tide(40, 21.2) > 100);
});

test('the shadow: 42° at the horizon, half the sky at the end, never more', () => {
  near(180 - shadowEdge(2) * DEG, 42.07, 0.05);
  near(180 - shadowEdge(3) * DEG, 35.26, 0.05);
  // Far away √27 M across, a little less for the speed.
  const r = 1e5;
  near((Math.PI - shadowEdge(r)) * r, Math.sqrt(27), 0.03);
  for (const x of [50, 10, 4, 3.001, 2.999, 2, 1, 0.1, 0.001]) assert.ok(shadowShare(x) < 0.5);
  near(shadowShare(1e-5), 0.5, 0.01);
});

test('light bends by 4M/b far from the hole', () => {
  const r = 400;
  const t = trace(r, newLight());
  for (let i = 40; i < 120; i += 20) {
    const a = dirOf(i, t.edge);
    const b = r * Math.sin(a) * shiftOf(r, a);
    // Unbent, a ray sweeps the angle it is seen at in the frame at rest (aberration taken out).
    const v = speedAt(r);
    const cos = (Math.cos(a) + v) / (1 + v * Math.cos(a));
    const rest = Math.acos(cos);
    // Weak field, from r out: (2M/b)(1 − cos) .
    near(t.swept[i] - rest, (2 / b) * (1 - cos), 0.004, `row ${i}`);
  }
});

test('outside and inside: sky up to the edge, images in order', () => {
  for (const r of [40, 6, 3, 2, 1, 0.3, 0.06]) {
    const t = trace(r, newLight());
    for (let i = 1; i < DIRS / 2 && t.swept[i - 1] < SWEEP_MAX; i++) assert.ok(t.swept[i] > t.swept[i - 1], `r ${r} row ${i}: ${t.swept[i - 1]} ${t.swept[i]}`);
    // The light that all but circles goes round for ever.
    assert.ok(t.swept[DIRS / 2 - 1] > 2.4 * Math.PI, `r ${r}: ${t.swept[DIRS / 2 - 1]}`);
    const k = Math.round((IMAGES - 1) / 3);
    assert.ok(t.back[k] < t.edge && (k * SWEEP_MAX) / (IMAGES - 1) > 3.13);
  }
});
