// Tiling noise for the volumetric Milky Way (src/galaxy/DiscVolume.ts): public/data/galaxy/noise.bin.z,
// 64^3 RGBA8 (four smooth fields) followed by 128^3 R8 (ridged, warped: the threads in gas and dust).
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const N = 64;
const M = 128;
let s = 7;
const rnd = () => {
  s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
  return s / 4294967296;
};
const smooth = (t) => t * t * (3 - 2 * t);
/** Tiling trilinear lookup in an n^3 lattice, coordinates in cells. */
const at = (l, n, x, y, z, ease) => {
  const a = Math.floor(x);
  const b = Math.floor(y);
  const c = Math.floor(z);
  const u = ease(x - a);
  const v = ease(y - b);
  const w = ease(z - c);
  let r = 0;
  for (let m = 0; m < 8; m++) {
    const i = (((a + (m & 1)) % n) + n) % n;
    const j = (((b + ((m >> 1) & 1)) % n) + n) % n;
    const k = (((c + (m >> 2)) % n) + n) % n;
    r += (m & 1 ? u : 1 - u) * (m & 2 ? v : 1 - v) * (m & 4 ? w : 1 - w) * l[(k * n + j) * n + i];
  }
  return r;
};
const id = (t) => t;
const fields = [];
const rgba = new Uint8Array(N ** 3 * 4);
for (let ch = 0; ch < 4; ch++) {
  const f = new Float32Array(N ** 3);
  for (let g = 4, amp = 1; g <= 32; g *= 2, amp *= 0.55) {
    const l = new Float32Array(g ** 3).map(rnd);
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) f[o] += amp * at(l, g, (x / N) * g, (y / N) * g, (z / N) * g, smooth);
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of f) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  for (let i = 0; i < f.length; i++) {
    f[i] = (f[i] - lo) / (hi - lo);
    rgba[i * 4 + ch] = Math.round(255 * f[i]);
  }
  fields.push(f);
}
const fil = new Uint8Array(M ** 3);
for (let z = 0, o = 0; z < M; z++)
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++, o++) {
      const p = [x / M, y / M, z / M];
      const w = [1, 2, 3].map((c) => (at(fields[c], N, p[0] * N, p[1] * N, p[2] * N, id) - 0.5) * 0.27);
      let v = 0;
      let a = 0.55;
      for (let i = 0; i < 4; i++) {
        const f = N * 2 ** i;
        // Shifted per octave so that they never line up.
        const n = 1 - Math.abs(2 * at(fields[i % 4], N, (p[0] + w[0] + i * 0.37) * f, (p[1] + w[1] + i * 0.21) * f, (p[2] + w[2] + i * 0.53) * f, id) - 1);
        v += a * n * n;
        a *= 0.56;
      }
      fil[o] = Math.min(255, Math.round((v / 1.15) * 255));
    }
mkdirSync('public/data/galaxy', { recursive: true });
const z = deflateSync(Buffer.concat([rgba, fil]), { level: 9 });
writeFileSync('public/data/galaxy/noise.bin.z', z);
console.log('noise.bin.z', (z.length / 1e6).toFixed(1), 'MB');
