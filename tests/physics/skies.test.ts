import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grains, mie, rayleigh, scaleHeight, settingTime, weights, widthOf } from '../../src/physics/skies.ts';

test('Mie theory gives the textbook numbers', () => {
  // Bohren & Huffman 1983, appendix A: x = 3, m = 1.33 + 0.00001i (Wiscombe 1980: 1.7534), and the limit of large spheres.
  const a = mie(3, 1.33, 1e-5, [1]);
  assert.ok(Math.abs(a.ext - 1.7534) < 2e-3, `${a.ext}`);
  const b = mie(10, 1.5, 0, [1]);
  assert.ok(Math.abs(b.ext - 2.8820) < 2e-3 && Math.abs(b.ext - b.sca) < 1e-9, `${b.ext}`);
  const c = mie(100, 1.5, 0.1, [1]);
  assert.ok(Math.abs(c.ext - 2.0898) < 3e-3 && Math.abs(c.sca - 1.1321) < 3e-3, `${c.ext} ${c.sca}`);
});

test('the dust of Mars throws blue light forward and keeps it from the rest of the sky', () => {
  const d = grains(1.5, [0.0113, 0.0085, 0.0062, 0.0048, 0.0035, 0.0028, 0.0024, 0.0022], 1.5, 0.3);
  const share = (l: number, i: number) => d.phase[l][i] * d.albedo[l];
  assert.ok(share(0, 4) > share(6, 4) * 1.2, 'near the Sun blue');
  assert.ok(d.albedo[0] < 0.85 && d.albedo[7] > 0.93, `${d.albedo}`);
  assert.ok(share(6, 60) > share(0, 60), 'away from it red');
});

test('air, sunlight and sunsets', () => {
  const earth = { bar: 1.01325, g: 9.81, mu: 28.96, T: 288, strength: 1 };
  assert.ok(Math.abs(scaleHeight(earth) - 8.43) < 0.05);
  assert.ok(Math.abs(rayleigh(earth)[4] * scaleHeight(earth) - 0.0905) < 0.002);
  const sum = (T: number) => [0, 1, 2].map((c) => weights(T).reduce((s, w) => s + w[c], 0));
  assert.ok(sum(5772).every((v) => Math.abs(v - 1) < 1e-9));
  assert.ok(sum(2566)[0] > 2.5 * Math.max(0.01, sum(2566)[2]));
  assert.ok(Math.abs(widthOf(1, 1) - 0.533) < 0.002);
  assert.ok(Math.abs(settingTime(0.533, 24) - 128) < 1);
  // In London at the equinox: about three minutes and a half.
  assert.ok(Math.abs(settingTime(0.533, 24, 51.5, 0) - 205) < 3);
});
