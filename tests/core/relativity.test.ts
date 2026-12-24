import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aberrate, moment, ONE_G, speedDigits, trip } from '../../src/core/relativity.ts';

const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

test('textbook journeys at 1 g', () => {
  assert.ok(Math.abs(ONE_G - 1.03227) < 1e-4);
  // Proxima: about 3.5 years aboard, 5.9 at home. Galactic centre: about 20 years aboard.
  const p = trip(4.246);
  assert.ok(Math.abs(p.ship - 3.54) < 0.02 && Math.abs(p.home - 5.87) < 0.02, `${p.ship} ${p.home}`);
  assert.ok(Math.abs(trip(27_000).ship - 19.9) < 0.3);
});

test('starts and ends at rest, half way at the middle', () => {
  const t = trip(1344);
  const [a, m, z] = [moment(t, 0), moment(t, t.ship / 2), moment(t, t.ship)];
  near(a.gone, 0);
  near(a.gamma, 1);
  near(m.gone, 672, 1e-9);
  near(m.gamma, t.topGamma);
  near(z.gone, 1344);
  near(z.home, t.home);
  near(z.beta, 0);
  assert.ok(m.slack > 0 && Math.abs(m.slack - 1 / (2 * m.gamma ** 2)) < 1e-9);
});

test('aberration: 1 + cos form agrees with the usual one', () => {
  const beta = 0.8;
  const m = { beta, slack: 0.2, gamma: 1 / 0.6 };
  for (const c of [-1, -0.5, 0, 0.3, 1]) {
    const r = aberrate(c, m);
    near(r.cos, (c + beta) / (1 + beta * c));
    near(r.shift, m.gamma * (1 + beta * c));
  }
  // Straight ahead and astern: the well-known √((1+β)/(1−β)) = 3 and its inverse.
  near(aberrate(1, m).shift, 3);
  near(aberrate(-1, m).shift, 1 / 3);
});

test('digits for the nines', () => {
  assert.equal(speedDigits(0.5), 1);
  assert.equal(speedDigits(1e-6), 5);
});
