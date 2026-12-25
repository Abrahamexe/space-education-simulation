/**
 * What an air does to light, at eight wavelengths: scattering by the gas (Rayleigh), scattering and absorption by dust
 * and haze (Mie theory after Bohren & Huffman 1983, over a spread of sizes), and the colour the eye makes of it.
 */

/** Wavelengths (nm), 35 apart. */
export const LAMBDA = [420, 455, 490, 525, 560, 595, 630, 665] as const;
const STEP = 35;
/** Steps of a phase function; the angle grows with the square, so that the glow round a star is finely drawn. */
export const PHASE_N = 128;
export const phaseAngle = (i: number): number => Math.PI * ((i + 0.5) / PHASE_N) ** 2;

type Eight = readonly number[];
const over = (f: (nm: number, i: number) => number): number[] => LAMBDA.map(f);

// ---- Colour ----------------------------------------------------------------------------------------

const lobe = (x: number, m: number, a: number, b: number) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
/** CIE 1931 colour matching, the fit of Wyman, Sloan & Shirley 2013. */
export function matching(nm: number): [number, number, number] {
  return [
    1.056 * lobe(nm, 599.8, 0.0264, 0.0323) + 0.362 * lobe(nm, 442, 0.0624, 0.0374) - 0.065 * lobe(nm, 501.1, 0.049, 0.0382),
    0.821 * lobe(nm, 568.8, 0.0213, 0.0247) + 0.286 * lobe(nm, 530.9, 0.0613, 0.0322),
    1.217 * lobe(nm, 437, 0.0845, 0.0278) + 0.681 * lobe(nm, 459, 0.0385, 0.0725),
  ];
}

const planck = (nm: number, T: number) => 1 / ((nm / 560) ** 5 * (Math.exp(1.438777e7 / (nm * T)) - 1));
const toRgb = ([X, Y, Z]: readonly number[]): [number, number, number] => [
  3.2406 * X - 1.5372 * Y - 0.4986 * Z,
  -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
  0.0557 * X - 0.204 * Y + 1.057 * Z,
];

const SUN_T = 5772;
/** Each wavelength's weight in red, green and blue for light of this temperature; the Sun's own light is white and 1. */
export function weights(T: number): [number, number, number][] {
  const raw = (t: number) =>
    over((nm) => planck(nm, t)).map((p, i) => {
      // The matching curves averaged over the wavelength's own share.
      const xyz = [0, 0, 0];
      for (let k = -2; k <= 2; k++) matching(LAMBDA[i] + (k * STEP) / 5).forEach((v, c) => (xyz[c] += (v * p) / 5));
      return toRgb(xyz);
    });
  const total = (w: [number, number, number][]) => [0, 1, 2].map((c) => w.reduce((s, x) => s + x[c], 0));
  const white = total(raw(SUN_T));
  const w = raw(T);
  // Equal brightness to the eye, whatever the colour.
  const lum = total(w).reduce((s, v, c) => s + (v / white[c]) * [0.2126, 0.7152, 0.0722][c], 0);
  return w.map((x) => x.map((v, c) => v / white[c] / lum) as [number, number, number]);
}

// ---- Gas -------------------------------------------------------------------------------------------

export interface Gas {
  /** Surface pressure (bar), gravity (m/s²), mean molecular mass, temperature (K). */
  bar: number;
  g: number;
  mu: number;
  T: number;
  /** Scattering of one molecule against one of air. */
  strength: number;
}

/** Height over which the pressure falls to 1/e (km). */
export const scaleHeight = (g: Gas): number => (8.314 * g.T) / (g.mu * g.g);
/** Rayleigh scattering on the ground (1/km): the Earth's optical depth of 0.0973 at 550 nm (Bucholtz 1995), scaled by the molecules overhead. */
export const rayleigh = (g: Gas): number[] => {
  const column = (g.bar / 1.01325) * (9.81 / g.g) * (28.96 / g.mu);
  return over((nm) => (0.0973 * (550 / nm) ** 4.08 * column * g.strength) / scaleHeight(g));
};

// ---- Dust ------------------------------------------------------------------------------------------

/** Mie scattering of one sphere: efficiencies, and the scattered intensity at each phase angle. */
export function mie(x: number, n: number, k: number, cos: readonly number[]): { ext: number; sca: number; at: Float64Array } {
  const last = Math.ceil(x + 4 * Math.cbrt(x) + 2);
  const top = Math.ceil(Math.max(last, x * Math.hypot(n, k)) + 16);
  // Logarithmic derivative by downward recurrence, complex.
  const dr = new Float64Array(top + 1);
  const di = new Float64Array(top + 1);
  const m2 = n * n + k * k;
  const [yr, yi] = [n / m2 / x, -k / m2 / x];
  for (let j = top; j > 0; j--) {
    const [a, b] = [j * yr, j * yi];
    const [p, q] = [dr[j] + a, di[j] + b];
    const s = p * p + q * q;
    dr[j - 1] = a - p / s;
    di[j - 1] = b + q / s;
  }
  let [psi0, psi1, chi0, chi1] = [Math.cos(x), Math.sin(x), -Math.sin(x), Math.cos(x)];
  const N = cos.length;
  const [pi0, pi1] = [new Float64Array(N), new Float64Array(N).fill(1)];
  const s = [0, 1, 2, 3].map(() => new Float64Array(N));
  let ext = 0;
  let sca = 0;
  for (let j = 1; j <= last; j++) {
    const psi = ((2 * j - 1) / x) * psi1 - psi0;
    const chi = ((2 * j - 1) / x) * chi1 - chi0;
    // a = (D/m + j/x)ψ − ψ' over the same with ξ = ψ − iχ; b with D·m.
    const f = (cr: number, ci: number): [number, number] => {
      const nr = cr * psi - psi1;
      const ni = ci * psi;
      const er = cr * psi + ci * chi - psi1;
      const ei = ci * psi - cr * chi + chi1;
      const e = er * er + ei * ei;
      return [(nr * er + ni * ei) / e, (ni * er - nr * ei) / e];
    };
    const [ar, ai] = f((dr[j] * n + di[j] * k) / m2 + j / x, (di[j] * n - dr[j] * k) / m2);
    const [br, bi] = f(dr[j] * n - di[j] * k + j / x, di[j] * n + dr[j] * k);
    ext += (2 * j + 1) * (ar + br);
    sca += (2 * j + 1) * (ar * ar + ai * ai + br * br + bi * bi);
    const w = (2 * j + 1) / (j * (j + 1));
    for (let i = 0; i < N; i++) {
      const p = pi1[i];
      const t = j * cos[i] * p - (j + 1) * pi0[i];
      s[0][i] += w * (ar * p + br * t);
      s[1][i] += w * (ai * p + bi * t);
      s[2][i] += w * (ar * t + br * p);
      s[3][i] += w * (ai * t + bi * p);
      pi1[i] = ((2 * j + 1) * cos[i] * p - (j + 1) * pi0[i]) / j;
      pi0[i] = p;
    }
    [psi0, psi1, chi0, chi1] = [psi1, psi, chi1, chi];
  }
  const at = new Float64Array(N);
  for (let i = 0; i < N; i++) at[i] = (s[0][i] ** 2 + s[1][i] ** 2 + s[2][i] ** 2 + s[3][i] ** 2) / 2;
  return { ext: (2 / (x * x)) * ext, sca: (2 / (x * x)) * sca, at };
}

export interface Dust {
  /** Extinction against that at 560 nm, the share of it that is scattered, and the phase function (its mean over the sphere is 1/4π). */
  ext: number[];
  albedo: number[];
  phase: Float32Array[];
}

const solid = Array.from({ length: PHASE_N }, (_, i) => 2 * Math.PI * (Math.cos(Math.PI * (i / PHASE_N) ** 2) - Math.cos(Math.PI * ((i + 1) / PHASE_N) ** 2)));
const norm = (p: ArrayLike<number>) => {
  let t = 0;
  for (let i = 0; i < PHASE_N; i++) t += p[i] * solid[i];
  return Float32Array.from(p, (v) => v / t);
};

/** Round grains, their sizes spread by Hansen's gamma distribution: effective radius (µm) and variance. */
export function grains(n: number, k: Eight, reff: number, veff: number): Dust {
  const cos = Array.from({ length: PHASE_N }, (_, i) => Math.cos(phaseAngle(i)));
  const M = 48;
  const ext: number[] = [];
  const albedo: number[] = [];
  const phase: Float32Array[] = [];
  LAMBDA.forEach((nm, l) => {
    let e = 0;
    let s = 0;
    const p = new Float64Array(PHASE_N);
    for (let j = 0; j < M; j++) {
      const r = reff * 0.04 * (100 ** ((j + 0.5) / M));
      const x = (2 * Math.PI * r * 1000) / nm;
      // Grains in this step (logarithmic) and the area they show.
      const w = r ** ((1 - 3 * veff) / veff) * Math.exp(-r / (reff * veff)) * r;
      const q = mie(x, n, k[l], cos);
      e += w * r * r * q.ext;
      s += w * r * r * q.sca;
      const c = w * (nm / 1000) ** 2;
      for (let i = 0; i < PHASE_N; i++) p[i] += c * q.at[i];
    }
    ext.push(e);
    albedo.push(Math.min(1, s / e));
    phase.push(norm(p));
  });
  const mid = ext[4];
  return { ext: ext.map((v) => v / mid), albedo, phase };
}

/** Haze of fluffy clumps, for which spheres do not hold: measured albedo and slope, and a forward lobe with a weak backward one. */
export function haze(slope: number, albedo: Eight, g: number): Dust {
  const hg = (c: number, q: number) => (1 - q * q) / (1 + q * q - 2 * q * c) ** 1.5;
  const p = norm(Float64Array.from({ length: PHASE_N }, (_, i) => 0.94 * hg(Math.cos(phaseAngle(i)), g) + 0.06 * hg(Math.cos(phaseAngle(i)), -0.3)));
  return { ext: over((nm) => (560 / nm) ** slope), albedo: [...albedo], phase: LAMBDA.map(() => p) };
}

// ---- Suns -------------------------------------------------------------------------------------------

/** Width of a star in the sky (degrees): radius in Suns, distance in AU. */
export const widthOf = (radius: number, au: number): number => (2 * Math.asin((radius * 695_700) / (au * 149_597_870.7)) * 180) / Math.PI;
/** From the first touch to the last ray (s): the way down is slanting away from the equator, and so longer. */
export function settingTime(deg: number, dayH: number, lat = 0, dec = 0): number {
  const [p, d] = [(lat * Math.PI) / 180, (dec * Math.PI) / 180];
  const hour = (alt: number) => Math.acos(Math.max(-1, Math.min(1, (Math.sin((alt * Math.PI) / 180) - Math.sin(p) * Math.sin(d)) / (Math.cos(p) * Math.cos(d)))));
  return ((hour(-deg / 2) - hour(deg / 2)) / (2 * Math.PI)) * dayH * 3600;
}
