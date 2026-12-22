import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planetFactor, planetPx } from '../../src/galaxy/planetSize.ts';

test('a planet too small to see is drawn at a readable size', () => {
  const f = planetFactor(0.02, 1, 1e6, 5);
  assert.ok(Math.abs(f * 0.02 - planetPx(1)) < 0.1);
});

test('it is at its true size up close, and once it is large on screen', () => {
  assert.equal(planetFactor(300, 1, 1e6, 0.01), 1);
  assert.ok(planetFactor(300, 1, 1e6, 5) < 1.01);
});

test('it never reaches the next orbit', () => {
  assert.ok(planetFactor(0.001, 11, 200, 5) <= 80);
});

test('giants stay larger than rocky worlds', () => {
  assert.ok(planetPx(11) > planetPx(2.5) && planetPx(2.5) > planetPx(0.7));
});
