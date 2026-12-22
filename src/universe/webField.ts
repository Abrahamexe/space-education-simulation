import { FFT3 } from '../ui/darkmatter/fft.ts';

/**
 * The matter field of the formation time-lapse (CosmicWebSim), worked out once per run in a worker:
 * the Zel'dovich displacement ψ(q) of dark matter and of gas on grids (drawn as 3-D textures, so any
 * number of points can be moved by them), the seed density, and the places where galaxies form.
 */

/** Box side (comoving Mpc). */
export const SIM_BOX = 200;
/** Grid cells per side: dark matter, gas (smoother, so coarser). */
export const N_DM = 128;
export const N_GAS = 64;
/** Smoothing of the dark-matter field (Mpc): delays shell crossing (truncated Zel'dovich). */
const R_DM = 1.7;
/** Extra smoothing for gas (Mpc): pressure keeps it off the smallest clumps. */
const R_GAS = 2.6;
/** RMS displacement today (Mpc), ~ the observed value (≈ 9 Mpc). */
const PSI_RMS = 9;
const OM_DEFAULT = 0.31;
/** Most galaxies drawn. */
const MAX_GALAXIES = 7_000;

export interface WebField {
  /** ψ (Mpc, D = 1) and the seed density (in σ) as half-float RGBA, x fastest. */
  dm: Uint16Array;
  gas: Uint16Array;
  /** Galaxies: start point q, displacement ψ, formation scale factor and brightness. */
  galQ: Float32Array;
  galPsi: Float32Array;
  galForm: Float32Array;
  galLum: Float32Array;
}

/** Seeded uniform numbers (mulberry32). */
function uniform(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** BBKS transfer function, Γ = Ωm h. */
export function transfer(kMpc: number, om = OM_DEFAULT): number {
  const q = kMpc / (om * 0.677 * 0.677);
  if (q <= 0) return 1;
  return Math.log(1 + 2.34 * q) / (2.34 * q) / (1 + 3.89 * q + (16.1 * q) ** 2 + (5.46 * q) ** 3 + (6.71 * q) ** 4) ** 0.25;
}

/** Float → half float (values here are small and finite). */
export function toHalf(v: number): number {
  const s = v < 0 ? 0x8000 : 0;
  const a = Math.abs(v);
  if (!(a >= 6.2e-5)) return s;
  if (a >= 65504) return s | 0x7bff;
  const e = Math.floor(Math.log2(a));
  const m = Math.round((a / 2 ** e - 1) * 1024);
  return s | (((e + 15) << 10) + m);
}

/** Two real fields for the price of one transform: a in the real part, b in the imaginary part. */
function pair(fft: FFT3, n: number, fill: (p: number, kx: number, ky: number, kz: number, out: Float64Array) => void): [Float64Array, Float64Array] {
  const re = new Float64Array(n ** 3);
  const im = new Float64Array(n ** 3);
  const o = new Float64Array(4); // a.re, a.im, b.re, b.im
  const kf = (i: number) => ((i <= n / 2 ? i : i - n) * 2 * Math.PI) / SIM_BOX;
  for (let z = 0, p = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, p++) {
        // The Nyquist planes have no partner of opposite sign: leave them out.
        if (x === n / 2 || y === n / 2 || z === n / 2 || p === 0) continue;
        fill(p, kf(x), kf(y), kf(z), o);
        re[p] = o[0] - o[3];
        im[p] = o[1] + o[2];
      }
  fft.transform(re, im, true);
  return [re, im];
}

/**
 * `amp` scales the fluctuations (σ8 / 0.81), `om` the matter density; `n` / `nGas` the grids (tests use
 * small ones). Same seed: same initial phases, so runs can be compared side by side.
 */
export function buildWebField(seed: number, amp: number, om: number, n = N_DM, nGas = N_GAS): WebField {
  const n3 = n ** 3;
  const rnd = uniform(seed);
  // White noise → δ(k) = noise · √P(k), P ∝ k T(k)² (n_s = 1).
  const wr = new Float64Array(n3);
  const wi = new Float64Array(n3);
  for (let i = 0; i < n3; i += 2) {
    const r = Math.sqrt(-2 * Math.log(rnd() + 1e-12));
    const a = 2 * Math.PI * rnd();
    wr[i] = r * Math.cos(a);
    wr[i + 1] = r * Math.sin(a);
  }
  const fft = new FFT3(n);
  fft.transform(wr, wi, false);

  /** ψ(k) = i k δ(k) / k² for components (x, y), then (z, δ); `src` maps a cell to the noise grid's. */
  const field = (f: FFT3, m: number, smooth: number, src: (p: number, x: number, y: number, z: number) => number) => {
    const amps = (k2: number) => Math.sqrt(Math.sqrt(k2)) * transfer(Math.sqrt(k2), om) * Math.exp(-0.5 * k2 * smooth * smooth);
    const kIdx = (k: number) => Math.round((k * SIM_BOX) / (2 * Math.PI));
    const at = (p: number, kx: number, ky: number, kz: number) => src(p, kIdx(kx), kIdx(ky), kIdx(kz));
    const [px, py] = pair(f, m, (p, kx, ky, kz, o) => {
      const k2 = kx * kx + ky * ky + kz * kz;
      const s = at(p, kx, ky, kz);
      const w = amps(k2) / k2;
      const dr = wr[s] * w;
      const di = wi[s] * w;
      o[0] = -di * kx;
      o[1] = dr * kx;
      o[2] = -di * ky;
      o[3] = dr * ky;
    });
    const [pz, de] = pair(f, m, (p, kx, ky, kz, o) => {
      const k2 = kx * kx + ky * ky + kz * kz;
      const s = at(p, kx, ky, kz);
      const w = amps(k2);
      o[0] = (-wi[s] * w * kz) / k2;
      o[1] = (wr[s] * w * kz) / k2;
      o[2] = wr[s] * w;
      o[3] = wi[s] * w;
    });
    return [px, py, pz, de] as const;
  };
  const dm = field(fft, n, R_DM, (p) => p);
  const wrapN = (i: number) => (i < 0 ? i + n : i);
  const gas = field(nGas === n ? fft : new FFT3(nGas), nGas, Math.hypot(R_DM, R_GAS), (_p, x, y, z) => (wrapN(z) * n + wrapN(y)) * n + wrapN(x));

  // Normalise: RMS dark-matter displacement today = PSI_RMS (gas by the same factor).
  let s2 = 0;
  let d2 = 0;
  for (let i = 0; i < n3; i++) {
    s2 += dm[0][i] ** 2 + dm[1][i] ** 2 + dm[2][i] ** 2;
    d2 += dm[3][i] ** 2;
  }
  const norm = (PSI_RMS * amp) / Math.sqrt(s2 / n3);
  const dNorm = 1 / Math.sqrt(d2 / n3);
  const pack = (f: readonly [Float64Array, Float64Array, Float64Array, Float64Array]) => {
    const out = new Uint16Array(f[0].length * 4);
    for (let i = 0; i < f[0].length; i++) {
      out[i * 4] = toHalf(f[0][i] * norm);
      out[i * 4 + 1] = toHalf(f[1][i] * norm);
      out[i * 4 + 2] = toHalf(f[2][i] * norm);
      out[i * 4 + 3] = toHalf(f[3][i] * dNorm);
    }
    return out;
  };

  return { dm: pack(dm), gas: pack(gas), ...galaxies(dm, norm, n, amp, rnd) };
}

/** Where matter ends up densest, galaxies form: the denser, the earlier and the brighter. */
function galaxies(
  psi: readonly [Float64Array, Float64Array, Float64Array, Float64Array],
  norm: number,
  n: number,
  amp: number,
  rnd: () => number,
): Pick<WebField, 'galQ' | 'galPsi' | 'galForm' | 'galLum'> {
  const none = { galQ: new Float32Array(0), galPsi: new Float32Array(0), galForm: new Float32Array(0), galLum: new Float32Array(0) };
  // Weak fluctuations: nothing collapses by today.
  if (amp < 0.25) return none;
  const n3 = n ** 3;
  const g = n / 2;
  const cell = SIM_BOX / n;
  const wrap = (v: number) => ((v % g) + g) % g;
  const home = new Uint32Array(n3);
  const rho = new Float32Array(g ** 3);
  for (let z = 0, i = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++) {
        const ax = wrap(Math.floor((x + 0.5 + (psi[0][i] * norm) / cell) / 2));
        const ay = wrap(Math.floor((y + 0.5 + (psi[1][i] * norm) / cell) / 2));
        const az = wrap(Math.floor((z + 0.5 + (psi[2][i] * norm) / cell) / 2));
        const h = (az * g + ay) * g + ax;
        home[i] = h;
        rho[h] += 1 / 8;
      }
  // Overdensity where galaxies start to form; the chance grows with it.
  const cut = 5.5;
  let total = 0;
  for (let i = 0; i < n3; i++) if (rho[home[i]] > cut) total++;
  if (!total) return none;
  const keep = Math.min(1, MAX_GALAXIES / total);
  const q: number[] = [];
  const d: number[] = [];
  const form: number[] = [];
  const lum: number[] = [];
  for (let i = 0; i < n3; i++) {
    const r = rho[home[i]];
    if (r <= cut || rnd() > keep) continue;
    const x = i % n;
    const y = Math.floor(i / n) % n;
    const z = Math.floor(i / (n * n));
    q.push((x + rnd()) * cell - SIM_BOX / 2, (y + rnd()) * cell - SIM_BOX / 2, (z + rnd()) * cell - SIM_BOX / 2);
    d.push(psi[0][i] * norm, psi[1][i] * norm, psi[2][i] * norm);
    const dens = Math.min(1, Math.log(r / cut) / Math.log(12));
    // Weaker fluctuations collapse later (δ ∝ D ∝ a in the matter era).
    form.push((0.52 - 0.42 * dens + 0.1 * (rnd() - 0.5)) / amp);
    // A few bright galaxies among many faint ones, the brightest in the clusters.
    lum.push(0.35 + (0.5 + 1.6 * dens) * rnd() ** 6 * 2.2 + 0.35 * dens);
  }
  return { galQ: Float32Array.from(q), galPsi: Float32Array.from(d), galForm: Float32Array.from(form), galLum: Float32Array.from(lum) };
}
