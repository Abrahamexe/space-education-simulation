import { test } from 'node:test';
import assert from 'node:assert/strict';
import { besideHost, enlargement, wantedPx } from '../../src/universe/enlarge.ts';

test('far galaxies reach the readable size, near ones keep their true size', () => {
  assert.ok(Math.abs(5 * enlargement(5, 100) - 100) < 0.1);
  assert.ok(enlargement(400, 100) < 1.002);
  assert.equal(enlargement(0, 100), 1);
  assert.equal(enlargement(50, 0), 1);
});

test('drawn size never shrinks while approaching', () => {
  let last = 0;
  for (let px = 1; px < 1000; px *= 1.1) {
    const drawn = px * enlargement(px, 100);
    assert.ok(drawn >= last);
    last = drawn;
  }
});

test('brighter galaxies are drawn larger; satellites step aside inside their host', () => {
  assert.ok(wantedPx(-21) > wantedPx(-18.8) && wantedPx(-18.8) > wantedPx(-14));
  assert.equal(besideHost(0.05, 0.2), 0);
  assert.equal(besideHost(0.5, 0.2), 1);
});
