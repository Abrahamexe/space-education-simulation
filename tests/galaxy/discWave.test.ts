import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discWaveKpc, WAVE_PERIOD_S } from '../../src/galaxy/discWave.ts';

test('the inner disc (the Sun at 8.2 kpc and inward) does not move', () => {
  for (const R of [0, 2, 5, 8.2, 8.9]) for (const phi of [0, 1, 2, 3, 4, 5]) for (const t of [0, 13, 77]) {
    assert.equal(discWaveKpc(R, phi, t), 0);
  }
});

test('the outer disc moves, within a realistic warp amplitude (< 2.4 kpc)', () => {
  let max = 0;
  for (let R = 9; R <= 26; R += 0.5) for (let phi = 0; phi < 6.3; phi += 0.2) for (let t = 0; t < 800; t += 7) {
    const z = discWaveKpc(R, phi, t);
    assert.ok(Number.isFinite(z));
    max = Math.max(max, Math.abs(z));
  }
  assert.ok(max > 0.5 && max < 2.4, `max ${max}`);
});

test('the corrugation crest travels: the same point rises and falls over one period', () => {
  const zs = Array.from({ length: 20 }, (_, i) => discWaveKpc(14, 1, (i / 20) * WAVE_PERIOD_S));
  assert.ok(Math.max(...zs) - Math.min(...zs) > 0.2);
});
