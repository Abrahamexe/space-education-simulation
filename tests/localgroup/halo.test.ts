import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineIntegralNfw } from '../../src/localgroup/render/haloMath.ts';
import { projectedNfw, r200, rs } from '../../src/localgroup/physics/potential.ts';

const h = { m200: 1e12, c: 10 };

test('line integral through an (effectively) infinite halo matches the analytic projection within 2%', () => {
  for (const f of [0.1, 1, 2]) {
    const R = f * rs(h);
    const num = lineIntegralNfw(h, R, 400, 1000 * r200(h));
    const ana = projectedNfw(h, R);
    assert.ok(Math.abs(num / ana - 1) < 0.02, `R ${f} rs: ${num / ana}`);
  }
});

test('the shader step count (40) stays within 5% of 400 steps', () => {
  for (const f of [0.05, 0.5, 3]) {
    const R = f * rs(h);
    const a = lineIntegralNfw(h, R, 40, r200(h));
    const b = lineIntegralNfw(h, R, 400, r200(h));
    assert.ok(Math.abs(a / b - 1) < 0.05, `R ${f} rs: ${a / b}`);
  }
});

test('centre and edge are finite', () => {
  assert.ok(Number.isFinite(lineIntegralNfw(h, 0, 40, r200(h))));
  assert.ok(Number.isFinite(lineIntegralNfw(h, r200(h), 40, r200(h))));
  assert.ok(lineIntegralNfw(h, 2 * r200(h), 40, r200(h)) === 0);
});
