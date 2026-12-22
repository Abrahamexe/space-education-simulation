import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWebField, SIM_BOX, toHalf } from '../../src/universe/webField.ts';

const fromHalf = (h: number) => {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 31;
  return e === 0 ? 0 : s * 2 ** (e - 15) * (1 + (h & 1023) / 1024);
};

test('half floats round-trip', () => {
  for (const v of [0, 1, -1, 0.1, -9.37, 27.5, 1.9999]) assert.ok(Math.abs(fromHalf(toHalf(v)) - v) <= Math.abs(v) * 1e-3 + 1e-4, String(v));
});

const N = 32;
const f = buildWebField(7, 1, 0.31, N, 16);
const psi = (x: number, y: number, z: number, c: number) => fromHalf(f.dm[((((z + N) % N) * N + ((y + N) % N)) * N + ((x + N) % N)) * 4 + c]);

test('displacement has the set RMS; gas moves less than dark matter', () => {
  const rms = (d: Uint16Array) => {
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += fromHalf(d[i]) ** 2 + fromHalf(d[i + 1]) ** 2 + fromHalf(d[i + 2]) ** 2;
    return Math.sqrt(s / (d.length / 4));
  };
  assert.ok(Math.abs(rms(f.dm) - 9) < 0.05, String(rms(f.dm)));
  assert.ok(rms(f.gas) < rms(f.dm) && rms(f.gas) > 5, String(rms(f.gas)));
});

test('matter flows into overdense seeds: δ and −∇·ψ go together', () => {
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const div = psi(x + 1, y, z, 0) - psi(x - 1, y, z, 0) + psi(x, y + 1, z, 1) - psi(x, y - 1, z, 1) + psi(x, y, z + 1, 2) - psi(x, y, z - 1, 2);
        const d = psi(x, y, z, 3);
        sxy += -div * d;
        sxx += div * div;
        syy += d * d;
      }
  const r = sxy / Math.sqrt(sxx * syy);
  assert.ok(r > 0.8, String(r));
});

test('galaxies form inside the box, none without fluctuations', () => {
  assert.ok(f.galForm.length > 50, String(f.galForm.length));
  assert.ok(f.galQ.every((v) => Math.abs(v) <= SIM_BOX / 2));
  assert.equal(buildWebField(7, 0.1, 0.31, 16, 8).galForm.length, 0);
});
