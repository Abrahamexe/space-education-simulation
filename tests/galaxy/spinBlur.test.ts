import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spinBlur, MAX_COPIES } from '../../src/galaxy/objects/spinBlur.ts';

test('a slow spin (SGR 1806−20, 7.6 s) is drawn sharp: one copy, full intensity', () => {
  const b = spinBlur(1 / 60, 7.6);
  assert.equal(b.copies, 1);
  assert.equal(b.intensity, 1);
});

test('Vela (11 turns/s) at 60 FPS sweeps ~0.6 rad per frame: smeared over several copies', () => {
  const b = spinBlur(1 / 60, 0.0893);
  assert.ok(Math.abs(b.sweep - (2 * Math.PI * (1 / 60)) / 0.0893) < 1e-9);
  assert.ok(b.copies > 1 && b.copies < MAX_COPIES);
  assert.ok(b.intensity < 1 && b.intensity > 0);
});

test('a millisecond pulsar (174 turns/s) fills the whole circle every frame', () => {
  const b = spinBlur(1 / 60, 0.005757);
  assert.equal(b.copies, MAX_COPIES);
  assert.ok(Math.abs(b.sweep - 2 * Math.PI) < 1e-9);
});

test('paused (dt = 0) is sharp', () => {
  assert.equal(spinBlur(0, 0.005757).copies, 1);
});
