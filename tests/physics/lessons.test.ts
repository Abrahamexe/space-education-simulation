import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as P from '../../src/ui/lessons/physics.ts';

/** The numbers a student is to find in the lessons, found here by the same means in the same data. */
const D = JSON.parse(readFileSync('public/data/lessons.json', 'utf8'));

const best = (from: number, to: number, step: number, miss: (x: number) => number): number => {
  let [least, at] = [Infinity, from];
  for (let x = from; x <= to; x += step) {
    const m = miss(x);
    if (m < least) [least, at] = [m, x];
  }
  return at;
};
const near = (got: number, want: number, off: number, what = '') => assert.ok(Math.abs(got - want) <= off, `${what} ${got}, expected ${want} ± ${off}`);

test('the light of hydrogen and heat', () => {
  near(P.balmer(3), 656.3, 0.3);
  near(P.balmer(4), 486.1, 0.3);
  near(P.wien(5772), 502, 1);
});

test('the transit of HD 189733 b gives its size', () => {
  near(best(0.14, 0.17, 0.0005, (k) => D.transit.reduce((s: number, [h, f]: number[]) => s + (f - P.hd189(k, h)) ** 2, 0)), 0.155, 0.002);
});

test('dark matter of M33: more than the light, near the published halo', () => {
  const at = (t: number[][], r: number) => {
    const i = Math.max(1, t.findIndex(([x]) => x >= r));
    const [a, b] = [t[i - 1], t[i]];
    return a[1] + ((b[1] - a[1]) * (r - a[0])) / (b[0] - a[0]);
  };
  const M = 10 ** best(11, 12.5, 0.01, (l) => D.m33.v.reduce((s: number, [r, v, e]: number[]) => s + ((v - Math.hypot(at(D.m33.stars, r), at(D.m33.gas, r), P.haloSpeed(10 ** l, 9.5, r))) / Math.max(e, 2)) ** 2, 0));
  assert.ok(M > 3.3e11 && M < 7e11, String(M));
  near(P.massInside(120, 22.7) / 1e10, 7.6, 0.1);
});

test('supernovae: a third of the universe is matter', () => {
  near(best(0.1, 0.9, 0.01, (om) => P.misses(D.sne, om).chi2), 0.334, 0.03);
  near(P.age(67.4, 0.315), 13.8, 0.03);
  near(P.sizeAt(P.age(67.4, 0.315), 67.4, 0.315), 1, 1e-3);
});

test('the frozen sound wave and the ruler', () => {
  near(best(80, 130, 0.5, (s) => P.fitBump(D.bao.near, s).chi2 + P.fitBump(D.bao.far, s).chi2), 104, 3);
  const h0 = best(50, 90, 0.1, (h) => Math.abs((P.lumDist(0.38, 0.31) / 1.38) * (P.C_KMS / h) - 10.27 * 147.78));
  near(h0, 67.6, 1.2);
});

test('structure gathers as fast as the surveys see', () => {
  const eboss = [[0.15, 0.53, 0.16], [0.38, 0.497, 0.045], [0.51, 0.459, 0.038], [0.7, 0.473, 0.041], [0.85, 0.315, 0.095], [1.48, 0.462, 0.045]] as const;
  near(best(0.5, 1.2, 0.005, (s) => P.gatherChi2(eboss, s, 0.31)), 0.85, 0.03);
  near(1 / P.growthAt(1089, 0.31), 855, 10);
  near(P.growthAt(0, 0.31), 1, 1e-12);
});
