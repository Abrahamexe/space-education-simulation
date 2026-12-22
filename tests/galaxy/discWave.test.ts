import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discOmega, discWaveKpc, MYR_PER_S, PATTERN_OMEGA, WARP_PRECESSION_MYR } from '../../src/galaxy/discWave.ts';

const DEG = Math.PI / 180;

test('the Sun at 8.2 kpc and everything inside 9 kpc stays in the plane', () => {
  for (const R of [0, 4, 8.2, 8.9]) for (const phi of [0, 1, 2, 3, 4, 5]) for (const t of [0, 13, 777]) {
    assert.equal(discWaveKpc(R, phi, t), 0);
  }
});

test('S-shaped warp after Chen et al. 2019: ~2.3 kpc at 20 kpc, opposite signs on opposite sides', () => {
  const up = discWaveKpc(20, (17.5 + 90) * DEG, 0);
  const down = discWaveKpc(20, (17.5 - 90) * DEG, 0);
  assert.ok(up > 1.9 && up < 2.7, `up ${up}`);
  assert.ok(down < -1.9 && down > -2.7, `down ${down}`);
  // Line of nodes: almost no warp along it.
  assert.ok(Math.abs(discWaveKpc(20, 17.5 * DEG, 0)) < 0.3);
});

test('the warp precesses prograde, one turn per ~560 Myr of galaxy time', () => {
  const t = (WARP_PRECESSION_MYR / 4) / MYR_PER_S;
  // A quarter turn later the maximum has moved 90° on.
  const z = discWaveKpc(20, (17.5 + 180) * DEG, t);
  assert.ok(z > 1.9, `z ${z}`);
});

test('the corrugation is small (< 0.3 kpc) and travels outwards', () => {
  // Inside the warp radius only the wave remains.
  let max = 0;
  for (let R = 9; R < 12.2; R += 0.1) for (let t = 0; t < 300; t += 3) max = Math.max(max, Math.abs(discWaveKpc(R, 1, t)));
  assert.ok(max > 0.05 && max < 0.3, `max ${max}`);
  // Crest position at R ~ 11: follow the phase; a little later the same phase sits farther out.
  const crest = (t: number) => {
    let best = -1, at = 0;
    for (let R = 10; R < 12.2; R += 0.005) {
      const z = discWaveKpc(R, 1, t);
      if (z > best) (best = z), (at = R);
    }
    return at;
  };
  const r0 = crest(0);
  const r1 = crest(5);
  assert.ok(r1 > r0 || r0 - r1 > 1.5, `${r0} → ${r1}`);
});

test('seen from a view that turned with the disc, the warp stands as far back as it turned', () => {
  const turn = 0.7;
  assert.ok(Math.abs(discWaveKpc(25, 2, 0, turn) - discWaveKpc(25, 2 + turn, 0)) < 1e-9);
});

test('the disc turns once in ~215 Myr at the Sun; inside matter overtakes the arms, outside it lags', () => {
  const turn = (2 * Math.PI) / PATTERN_OMEGA;
  assert.ok(turn > 205 && turn < 225, `${turn}`);
  assert.ok(discOmega(4) > PATTERN_OMEGA && discOmega(14) < PATTERN_OMEGA);
});
