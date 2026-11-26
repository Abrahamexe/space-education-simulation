import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleNfw, accelTree, stepTree } from '../../src/localgroup/bake/nbody.ts';
import { mulberry32 } from '../../src/localgroup/physics/stream.ts';
import { nfwMass, rs, r200 } from '../../src/localgroup/physics/potential.ts';
import { G_KPC, KMS_TO_KPC_PER_GYR } from '../../src/localgroup/physics/units.ts';
import { encodeBake, decodeBake, type BakeHeader } from '../../src/ui/darkmatter/bake/format.ts';

const G = G_KPC * KMS_TO_KPC_PER_GYR ** 2;
const h = { m200: 1e12, c: 10 };

test('sampled NFW halo follows the enclosed-mass profile within 3%', () => {
  const n = 20000;
  const rMax = 2 * r200(h);
  const s = sampleNfw(h, n, mulberry32(1), { rMax });
  const mp = nfwMass(h, rMax) / n;
  for (const f of [0.5, 1, 2]) {
    const r = f * rs(h);
    let c = 0;
    for (let i = 0; i < n; i++) if (Math.hypot(s[6 * i], s[6 * i + 1], s[6 * i + 2]) < r) c++;
    assert.ok(Math.abs((c * mp) / nfwMass(h, r) - 1) < 0.03, `r ${f} rs: ${(c * mp) / nfwMass(h, r)}`);
  }
});

test('sampled halo is close to virial equilibrium (2K/|W| 0.9-1.1)', () => {
  const n = 3000;
  const rMax = 2 * r200(h);
  const s = sampleNfw(h, n, mulberry32(2), { rMax });
  const mp = nfwMass(h, rMax) / n;
  let K = 0;
  let W = 0;
  const eps2 = 0.5 * 0.5;
  for (let i = 0; i < n; i++) {
    K += 0.5 * mp * (s[6 * i + 3] ** 2 + s[6 * i + 4] ** 2 + s[6 * i + 5] ** 2);
    for (let j = i + 1; j < n; j++) {
      const d = Math.sqrt((s[6 * i] - s[6 * j]) ** 2 + (s[6 * i + 1] - s[6 * j + 1]) ** 2 + (s[6 * i + 2] - s[6 * j + 2]) ** 2 + eps2);
      W -= (G * mp * mp) / d;
    }
  }
  const q = (2 * K) / Math.abs(W);
  assert.ok(q > 0.9 && q < 1.1, `2K/|W| ${q}`);
});

test('tree acceleration matches direct summation within 2% (theta 0.5)', () => {
  const n = 2000;
  const s = sampleNfw(h, n, mulberry32(3), { rMax: r200(h) });
  const pos = new Float64Array(3 * n);
  const m = new Float64Array(n).fill(1e9);
  for (let i = 0; i < n; i++) pos.set(s.subarray(6 * i, 6 * i + 3), 3 * i);
  const out = new Float64Array(3 * n);
  accelTree(pos, m, n, 0.5, 1, out);
  let worst = 0;
  for (const i of [0, 100, 999, 1500]) {
    let ax = 0, ay = 0, az = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dx = pos[3 * j] - pos[3 * i], dy = pos[3 * j + 1] - pos[3 * i + 1], dz = pos[3 * j + 2] - pos[3 * i + 2];
      const k = (G * 1e9) / (dx * dx + dy * dy + dz * dz + 1) ** 1.5;
      ax += k * dx; ay += k * dy; az += k * dz;
    }
    const e = Math.hypot(out[3 * i] - ax, out[3 * i + 1] - ay, out[3 * i + 2] - az) / Math.hypot(ax, ay, az);
    worst = Math.max(worst, e);
  }
  assert.ok(worst < 0.02, `worst ${worst}`);
});

test('a small bake round-trips through DMB1 with finite positions', () => {
  const n = 2000;
  const s = sampleNfw(h, n, mulberry32(4), { rMax: r200(h) });
  const state = Float64Array.from(s);
  const m = new Float64Array(n).fill(nfwMass(h, r200(h)) / n);
  const frames: Float32Array[] = [];
  const grab = () => {
    const f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) f.set(state.subarray(6 * i, 6 * i + 3), 3 * i);
    frames.push(f);
  };
  grab();
  for (let k = 0; k < 50; k++) stepTree(state, m, 0.002, 0.7, 1.5);
  grab();
  const header: BakeHeader = { version: 1, times: [0, 0.1], groups: [{ name: 'halo', count: n }], half: 600 };
  const b = decodeBake(encodeBake(header, frames).buffer as ArrayBuffer);
  const p = b.positions(1);
  assert.equal(p.length, 3 * n);
  assert.ok(p.every(Number.isFinite));
  assert.ok(Math.abs(p[0] - frames[1][0]) < 0.05);
});

test('decodeBake rejects a file with the wrong magic word', () => {
  assert.throws(() => decodeBake(new TextEncoder().encode('NOPE0000').buffer as ArrayBuffer));
});
