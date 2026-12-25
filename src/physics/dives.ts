/**
 * Falling through an air: pressure from the measured temperatures (hydrostatic), the light that reaches each height
 * (Eddington's approximation, plane layers, at eight wavelengths), and how fast a body under its parachute comes down.
 */
import { LAMBDA, weights } from './skies.ts';

/** Points of every table between the lowest and the highest place. */
export const TABLE_N = 1024;

export interface AirProfile {
  /** Heights (km) from the lowest to the highest, and the temperature at each (K). */
  T: readonly (readonly [number, number])[];
  /** A known pressure: km, bar. */
  at: readonly [number, number];
  /** Gravity (m/s²) at height 0, radius (km), mean molecular mass. */
  g: number;
  R: number;
  mu: number;
}

/** A layer of cloud or haze; `ext`: 1/km at 560 nm where it is full. */
export interface Layer {
  from: number;
  to: number;
  ext: number;
  /** Wavelength slope of the extinction; share scattered at the eight wavelengths; forwardness. */
  slope?: number;
  albedo: readonly number[];
  g: number;
  /** Extinction falls off upwards by e in this height (km) instead of ending. */
  fall?: number;
}

export interface Column {
  low: number;
  high: number;
  /** At each point: pressure (bar), temperature (K). */
  P: Float64Array;
  T: Float64Array;
  /** Red, green and blue at each point: extinction and scattering of gas and haze (1/km), mean light from all round, its upward flow, sunlight. */
  ext: Float32Array;
  sca: Float32Array;
  mean: Float32Array;
  flow: Float32Array;
  sun: Float32Array;
}

const N = TABLE_N;
const line = (t: readonly (readonly [number, number])[], x: number): number => {
  let i = 1;
  while (i < t.length - 1 && t[i][0] < x) i++;
  const [a, b] = [t[i - 1], t[i]];
  const k = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * k;
};

export function pressures(p: AirProfile): { low: number; high: number; P: Float64Array; T: Float64Array } {
  const low = p.T[0][0];
  const high = p.T[p.T.length - 1][0];
  const T = Float64Array.from({ length: N }, (_, i) => line(p.T, low + ((high - low) * i) / (N - 1)));
  const ln = new Float64Array(N);
  const dz = (high - low) / (N - 1);
  for (let i = 1; i < N; i++) {
    const z = low + (i - 0.5) * dz;
    const g = p.g * (p.R / (p.R + z)) ** 2;
    ln[i] = ln[i - 1] - (p.mu * g * dz) / (8.314 * 0.5 * (T[i] + T[i - 1]));
  }
  const shift = Math.log(p.at[1]) - ln[Math.round(((p.at[0] - low) / (high - low)) * (N - 1))];
  return { low, high, P: ln.map((v) => Math.exp(v + shift)), T };
}

/** Air's Rayleigh scattering at 550 nm, 1 atm and 288 K (1/km; Bucholtz 1995). */
const RAY = 0.01154;

export interface Light {
  /** Scattering of one molecule against one of air. */
  strength: number;
  /** Clouds and hazes: drawn with holes (`clouds`), and even ones. */
  layers: readonly Layer[];
  clouds: readonly (Layer & { cover: number })[];
  /** Absorption by the gas (1/km at the eight wavelengths) at a height, pressure and temperature. */
  absorbs?: (z: number, P: number, T: number, l: number) => number;
  /** Sine of the Sun's height; what the ground throws back (red, green, blue). */
  mu0: number;
  ground: readonly [number, number, number];
}

export const strength = (z: Layer, h: number): number => {
  if (z.fall) return h < z.from ? 0 : z.ext * Math.exp(-(h - z.from) / z.fall) * Math.min(1, (h - z.from) / (z.fall * 0.1 + 1e-6));
  const edge = Math.min(1, (z.to - z.from) * 0.12);
  return z.ext * Math.max(0, Math.min(1, (h - z.from) / edge, (z.to - h) / edge));
};

export function column(p: AirProfile, light: Light, sunT = 5772): Column {
  const { low, high, P, T } = pressures(p);
  const dz = (high - low) / (N - 1);
  const rgb = weights(sunT);
  const out = { ext: new Float32Array(N * 3), sca: new Float32Array(N * 3), mean: new Float32Array(N * 3), flow: new Float32Array(N * 3), sun: new Float32Array(N * 3) };
  LAMBDA.forEach((nm, l) => {
    const tau = new Float64Array(N);
    const om = new Float64Array(N);
    const g = new Float64Array(N);
    const ke = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const z = low + i * dz;
      const ray = RAY * (550 / nm) ** 4.08 * (P[i] / 1.01325) * (288.15 / T[i]) * light.strength;
      let [e, s, f] = [ray, ray, 0];
      for (const q of light.layers) {
        const x = strength(q, z) * (560 / nm) ** (q.slope ?? 0);
        e += x;
        s += x * q.albedo[l];
        f += x * q.albedo[l] * q.g;
      }
      const a = light.absorbs?.(z, P[i], T[i], l) ?? 0;
      e += a;
      const c = l >= 5 ? 0 : l === 3 || l === 4 ? 1 : l < 2 ? 2 : -1;
      if (c >= 0) {
        const n = c === 0 ? 3 : 2;
        out.ext[i * 3 + c] += e / n;
        out.sca[i * 3 + c] += s / n;
      }
      for (const q of light.clouds) {
        const x = strength(q, z) * (560 / nm) ** (q.slope ?? 0) * Math.min(1, q.cover);
        e += x;
        s += x * q.albedo[l];
        f += x * q.albedo[l] * q.g;
      }
      const G = s > 0 ? f / s : 0;
      // The forward peak counts as light not scattered at all (delta scaling).
      const F = G * G;
      const w = Math.min(0.999999, s / Math.max(e, 1e-12));
      ke[i] = Math.max(1e-9, e * (1 - w * F));
      om[i] = (w * (1 - F)) / (1 - w * F);
      g[i] = G / (1 + G);
    }
    // Optical depth from the top down.
    for (let i = N - 2; i >= 0; i--) tau[i] = tau[i + 1] + 0.5 * (ke[i] + ke[i + 1]) * dz;
    const beam = Float64Array.from(tau, (t) => Math.exp(-t / light.mu0));
    // d/dz (D dJ/dz) = k(1 − ω)J − kω·beam/4π, D = 1 / 3k(1 − ωg); solved from the ground up.
    const D = (i: number) => 1 / (3 * ke[i] * (1 - om[i] * g[i]));
    const A = light.ground[l >= 5 ? 0 : l >= 3 ? 1 : 2];
    const [a, b, c, r] = [0, 1, 2, 3].map(() => new Float64Array(N));
    for (let i = 1; i < N - 1; i++) {
      const [d0, d1] = [(2 * D(i) * D(i - 1)) / (D(i) + D(i - 1)), (2 * D(i) * D(i + 1)) / (D(i) + D(i + 1))];
      a[i] = -d0 / dz / dz;
      c[i] = -d1 / dz / dz;
      b[i] = -a[i] - c[i] + ke[i] * (1 - om[i]);
      r[i] = (ke[i] * om[i] * beam[i]) / (4 * Math.PI);
    }
    // Nothing comes in from above; the ground sends back its share.
    const top = (2 * D(N - 1)) / dz;
    [a[N - 1], b[N - 1], r[N - 1]] = [-top, 1 + top, 0];
    const k0 = (2 * D(0)) / dz;
    const back = (1 - A) / (1 + A);
    [b[0], c[0], r[0]] = [back + k0, -k0, (A * light.mu0 * beam[0] * 2) / (Math.PI * (1 + A)) / 2];
    for (let i = 1; i < N; i++) {
      const m = a[i] / b[i - 1];
      b[i] -= m * c[i - 1];
      r[i] -= m * r[i - 1];
    }
    const J = new Float64Array(N);
    J[N - 1] = r[N - 1] / b[N - 1];
    for (let i = N - 2; i >= 0; i--) J[i] = (r[i] - c[i] * J[i + 1]) / b[i];
    for (let i = 0; i < N; i++) {
      const up = -D(i) * ((J[Math.min(N - 1, i + 1)] - J[Math.max(0, i - 1)]) / (dz * (i && i < N - 1 ? 2 : 1)));
      for (let q = 0; q < 3; q++) {
        out.mean[i * 3 + q] += J[i] * rgb[l][q];
        out.flow[i * 3 + q] += up * rgb[l][q];
        out.sun[i * 3 + q] += beam[i] * rgb[l][q];
      }
    }
  });
  for (const t of [out.mean, out.sun]) for (let i = 0; i < t.length; i++) t[i] = Math.max(0, t[i]);
  return { low, high, P, T, ...out };
}

/** Speed of the fall (m/s) at each point: weight against the air's drag, so with the root of the density; `known`: km and m/s. */
export function fallSpeed(p: { mu: number }, c: Column, known: readonly [number, number]): Float64Array {
  const rho = Float64Array.from(c.P, (x, i) => (x * 1e5 * p.mu * 1e-3) / (8.314 * c.T[i]));
  const at = Math.round(((known[0] - c.low) / (c.high - c.low)) * (N - 1));
  return rho.map((x) => known[1] * Math.sqrt(rho[at] / x));
}
/** Seconds from one height down to another. */
export function fallTime(c: Column, v: Float64Array, from: number, to: number): number {
  const dz = (c.high - c.low) / (N - 1);
  let t = 0;
  for (let i = 0; i < N; i++) {
    const z = c.low + i * dz;
    if (z <= from && z > to) t += (dz * 1000) / v[i];
  }
  return t;
}
