// The cosmic web on the Laniakea map: public/data/universe/web.bin.z.
// The measured matter density (density.bin.z, 3 Mpc smoothing, scripts/build-universe.mjs) sets where
// matter piles up; the thin threads between are not resolved by any survey, so they are filled in with
// random fine modes of the right strength (BBKS spectrum) and moved by the Zel'dovich approximation.
// Large structures are therefore measured, single threads representative (the map says so).
// Output: 256^3 u8 over the same box, sqrt-log density of the moved mass elements.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { FFT3 } from '../src/ui/darkmatter/fft.ts';

const DIR = 'public/data/universe';
const N = 128;
const M = 256;
const L = 400;
const measured = inflateSync(readFileSync(`${DIR}/density.bin.z`));

let seed = 5;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const n3 = N ** 3;
const re = new Float64Array(n3);
const im = new Float64Array(n3);
const wr = new Float64Array(n3);
const wi = new Float64Array(n3);
for (let z = 0, p = 0; z < N; z++)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++, p++) {
      let a = 0;
      for (let k = 0; k < 8; k++) a += measured[((2 * z + (k >> 2)) * M + 2 * y + ((k >> 1) & 1)) * M + 2 * x + (k & 1)];
      // ln(1+delta): close to the linear field (Coles & Jones 1991).
      re[p] = ((a / 8 / 255) * 2 - 1) * Math.LN10;
      wr[p] = Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    }
const fft = new FFT3(N);
fft.transform(re, im, false);
fft.transform(wr, wi, false);

const transfer = (k) => {
  const q = k / (0.31 * 0.677 * 0.677);
  return (Math.log(1 + 2.34 * q) / (2.34 * q)) * (1 + 3.89 * q + (16.1 * q) ** 2 + (5.46 * q) ** 3 + (6.71 * q) ** 4) ** -0.25;
};
const kf = (i) => ((i <= N / 2 ? i : i - N) * 2 * Math.PI) / L;
const each = (fn) => {
  for (let z = 0, p = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, p++) fn(p, x, y, z);
};
// The measured field's own spectrum sets the level of the added modes.
let P1 = 0;
let P2 = 0;
each((p, x, y, z) => {
  const k = Math.hypot(kf(x), kf(y), kf(z));
  if (k > 0.12 && k < 0.2) {
    P1 += re[p] ** 2 + im[p] ** 2;
    P2 += (wr[p] ** 2 + wi[p] ** 2) * k * transfer(k) ** 2;
  }
});
const A = Math.sqrt(P1 / P2) * 1.7;
const XY = [new Float64Array(n3), new Float64Array(n3)];
const Z = [new Float64Array(n3), new Float64Array(n3)];
each((p, x, y, z) => {
  if (!p || x === N / 2 || y === N / 2 || z === N / 2) return;
  const kx = kf(x);
  const ky = kf(y);
  const kz = kf(z);
  const k2 = kx * kx + ky * ky + kz * kz;
  const k = Math.sqrt(k2);
  const b = A * Math.sqrt(k) * transfer(k) * (1 - Math.exp(-k2 * 18)) * Math.exp(-0.5 * k2 * 1.69);
  const lo = Math.exp(-k2 * 3);
  const a = (re[p] * lo + wr[p] * b) / k2;
  const c = (im[p] * lo + wi[p] * b) / k2;
  // Displacement i k delta / k^2; two real fields share one transform.
  XY[0][p] = -c * kx - a * ky;
  XY[1][p] = a * kx - c * ky;
  Z[0][p] = -c * kz;
  Z[1][p] = a * kz;
});
fft.transform(XY[0], XY[1], true);
fft.transform(Z[0], Z[1], true);
const psi = [XY[0], XY[1], Z[0]];
let q2 = 0;
for (let i = 0; i < n3; i++) q2 += psi[0][i] ** 2 + psi[1][i] ** 2 + psi[2][i] ** 2;
const nm = 8.2 / Math.sqrt(q2 / n3);

// Two mass elements per cell and axis (512^3): smooth threads, no shot noise.
const P = 512;
const D = new Float32Array(M ** 3);
const g = [0, 0, 0];
const d = [0, 0, 0];
for (let k = 0; k < P; k++)
  for (let j = 0; j < P; j++)
    for (let i = 0; i < P; i++) {
      g[0] = ((i + 0.5) * N) / P - 0.5;
      g[1] = ((j + 0.5) * N) / P - 0.5;
      g[2] = ((k + 0.5) * N) / P - 0.5;
      const x0 = Math.floor(g[0]);
      const y0 = Math.floor(g[1]);
      const z0 = Math.floor(g[2]);
      const u = g[0] - x0;
      const v = g[1] - y0;
      const w = g[2] - z0;
      d[0] = d[1] = d[2] = 0;
      for (let m = 0; m < 8; m++) {
        const q = ((((z0 + (m >> 2)) & (N - 1)) * N + ((y0 + ((m >> 1) & 1)) & (N - 1))) * N + ((x0 + (m & 1)) & (N - 1)));
        const wt = (m & 1 ? u : 1 - u) * (m & 2 ? v : 1 - v) * (m & 4 ? w : 1 - w);
        d[0] += wt * psi[0][q];
        d[1] += wt * psi[1][q];
        d[2] += wt * psi[2][q];
      }
      const c = [0, 1, 2].map((a) => ((g[a] + 0.5) / N + (d[a] * nm) / L) * M - 0.5);
      const cx = Math.floor(c[0]);
      const cy = Math.floor(c[1]);
      const cz = Math.floor(c[2]);
      const fx = c[0] - cx;
      const fy = c[1] - cy;
      const fz = c[2] - cz;
      for (let m = 0; m < 8; m++) {
        const o = (((cz + (m >> 2)) & 255) * M + ((cy + ((m >> 1) & 1)) & 255)) * M + ((cx + (m & 1)) & 255);
        D[o] += (m & 1 ? fx : 1 - fx) * (m & 2 ? fy : 1 - fy) * (m & 4 ? fz : 1 - fz);
      }
    }
// Mean density: 8 elements per cell. log2(1 + rho) / 8.
const out = new Uint8Array(M ** 3);
for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.round((Math.log2(1 + D[i] / 8) / 6) * 255));
const z = deflateSync(out, { level: 9 });
writeFileSync(`${DIR}/web.bin.z`, z);
const s = [...out.filter((_, i) => i % 997 === 0)].sort((a, b) => a - b);
console.log('web.bin.z', (z.length / 1e6).toFixed(1), 'MB; percentiles', [0.1, 0.5, 0.9, 0.99, 0.999].map((q) => s[Math.floor(q * s.length)]));
