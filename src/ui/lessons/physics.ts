/**
 * The formulas of the lessons, on their own so that they can be tested against the measurements
 * (tests/physics/lessons.test.ts). Plain numbers in, plain numbers out; units in each comment.
 */

export const C_KMS = 299_792.458;
const G = 6.6743e-11;
const M_SUN = 1.98841e30;
const M_JUP = 1.89813e27;
const M_EARTH = 5.9722e24;
const R_SUN = 6.957e8;
const R_JUP = 7.1492e7;
const AU = 1.495_978_707e11;
const DAY = 86_400;

type Triple = readonly [number, number, number];

// ---- Light -----------------------------------------------------------------------------------------
/** Black-body light per wavelength, in any unit: nm, K. */
export const planck = (nm: number, T: number): number => 1e13 / nm ** 5 / (Math.exp(1.438_777e7 / (nm * T)) - 1);
/** Wavelength of the brightest light (nm). */
export const wien = (T: number): number => 2.897_772e6 / T;
/** Balmer lines of hydrogen in air (nm): from level n to 2. */
export const balmer = (n: number): number => 364.506_82 * (n * n / (n * n - 4));
/** Recession (km/s) by the relativistic Doppler formula. */
export const doppler = (z: number): number => (C_KMS * ((1 + z) ** 2 - 1)) / ((1 + z) ** 2 + 1);

/** Black body of T laid on a spectrum (380–760 nm by 0.5): its scale by least squares, and the mean miss. */
export function fitPlanck(flux: readonly number[], T: number, from = 380): { scale: number; miss: number } {
  let fp = 0;
  let pp = 0;
  const p = flux.map((_, i) => planck(380 + i / 2, T));
  flux.forEach((f, i) => {
    if (380 + i / 2 < from) return;
    fp += f * p[i];
    pp += p[i] * p[i];
  });
  const scale = fp / pp;
  let miss = 0;
  let n = 0;
  flux.forEach((f, i) => {
    if (380 + i / 2 < from) return;
    miss += Math.abs(f - scale * p[i]);
    n++;
  });
  return { scale, miss: miss / n };
}

// ---- Orbits ----------------------------------------------------------------------------------------
/** Mass (M☉) inside an orbit of a AU in P years. */
export const keplerMass = (aAu: number, years: number): number => aAu ** 3 / years ** 2;
/** Least mass (M_Jup) of a planet that swings a star of M M☉ by K m/s in P days, on a circle. */
export const planetMass = (K: number, days: number, M: number): number => (K * (days * DAY) ** (1 / 3) * (M * M_SUN) ** (2 / 3)) / (2 * Math.PI * G) ** (1 / 3) / M_JUP;
/** Mean density (g/cm³) of a planet given in Jupiters. */
export const density = (mJup: number, rJup: number): number => (mJup * M_JUP) / ((4 / 3) * Math.PI * (rJup * R_JUP) ** 3) / 1000;
export const jupiters = (ratio: number, starSun: number): number => (ratio * starSun * R_SUN) / R_JUP;
export const EARTHS_PER_JUP = M_JUP / M_EARTH;

/** Sine through (day, value, error) at a trial period: amplitude, phase (days of zero, rising), offset and scatter. */
export function fitSine(points: readonly Triple[], days: number): { K: number; t0: number; mean: number; rms: number } {
  const a = [0, 1, 2].map(() => [0, 0, 0, 0]);
  const w = (2 * Math.PI) / days;
  for (const [t, v, e] of points) {
    const row = [1, Math.sin(w * t), Math.cos(w * t)];
    const k = 1 / (e * e + 25);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) a[r][c] += k * row[r] * row[c];
      a[r][3] += k * row[r] * v;
    }
  }
  for (let r = 0; r < 3; r++)
    for (let q = 0; q < 3; q++) {
      if (q === r) continue;
      const f = a[q][r] / a[r][r];
      for (let c = r; c < 4; c++) a[q][c] -= f * a[r][c];
    }
  const [mean, s, c] = a.map((row, r) => row[3] / row[r]);
  const rms = Math.sqrt(points.reduce((sum, [t, v]) => sum + (v - mean - s * Math.sin(w * t) - c * Math.cos(w * t)) ** 2, 0) / points.length);
  return { K: Math.hypot(s, c), t0: -Math.atan2(c, s) / w, mean, rms };
}

/**
 * Light of a star while a dark disc crosses it. k: planet's radius in the star's; z: centre to centre in
 * the star's radii; limb darkening quadratic (u1, u2). Summed over rings of the star.
 */
export function transitLight(k: number, z: number, u1: number, u2: number): number {
  if (z >= 1 + k) return 1;
  const N = 200;
  let lost = 0;
  let all = 0;
  for (let i = 0; i < N; i++) {
    const r = (i + 0.5) / N;
    const mu = Math.sqrt(1 - r * r);
    const light = 1 - u1 * (1 - mu) - u2 * (1 - mu) ** 2;
    all += light * r * 2 * Math.PI;
    // The part of this ring the planet covers.
    let half = 0;
    if (z < 1e-9) half = r < k ? Math.PI : 0;
    else {
      const c = (r * r + z * z - k * k) / (2 * r * z);
      half = c >= 1 ? 0 : c <= -1 ? Math.PI : Math.acos(c);
    }
    lost += light * r * 2 * half;
  }
  return 1 - lost / all;
}
/** HD 189733 b: period (days), a/R*, impact parameter: Agol et al. 2010; the star: Torres et al. 2008. Limb darkening of a 5050 K star in TESS's band (Claret 2017, near). */
export const HD189 = { days: 2.218_575_67, aR: 8.863, b: 0.6631, u1: 0.4, u2: 0.2, star: 0.756, ratio: 0.155, K: 205, mass: 0.806 };
/** Its light h hours from mid-transit, for a planet of k star radii. */
export function hd189(k: number, h: number): number {
  const a = (2 * Math.PI * h) / (HD189.days * 24);
  const cosI = HD189.b / HD189.aR;
  return transitLight(k, HD189.aR * Math.hypot(Math.sin(a), Math.cos(a) * cosI), HD189.u1, HD189.u2);
}

// ---- Stars -----------------------------------------------------------------------------------------
/** Light (L☉) of a star of R R☉ and T K. */
export const lightOf = (R: number, T: number): number => R * R * (T / 5772) ** 4;
/** Gravitational redshift (km/s) at the surface of M M☉, R R☉. */
export const redshiftOf = (M: number, R: number): number => (G * M * M_SUN) / (R * R_SUN) / (C_KMS * 1000) / 1000;
/** Density (kg/cm³) of M M☉ in R R☉. */
export const starDensity = (M: number, R: number): number => (M * M_SUN) / ((4 / 3) * Math.PI * (R * R_SUN) ** 3) / 1e6;
/** Swing (km/s) of a star of m1 M☉ round a dark one of m2, P days, seen at incl degrees, on a circle. */
export const swing = (m1: number, m2: number, days: number, incl: number): number => ((2 * Math.PI * G * M_SUN) / (days * DAY)) ** (1 / 3) * (m2 / (m1 + m2) ** (2 / 3)) * Math.sin((incl * Math.PI) / 180) / 1000;
/** Mean speed (km/s) that covers pc parsecs in some years. */
export const coverSpeed = (pc: number, years: number): number => (pc * 3.085_678e13) / (years * 365.25 * DAY);

// ---- Black hole ---------------------------------------------------------------------------------------
/** Schwarzschild radius (AU) of M M☉. */
export const holeAu = (M: number): number => (2 * G * M * M_SUN) / (C_KMS * 1000) ** 2 / AU;
/** Width of the shadow on the sky (µas): √27 · 2GM/c² at R kpc. */
export const shadowMuas = (M: number, kpc: number): number => (Math.sqrt(27) * holeAu(M)) / (kpc * 1000) * 1e6;
/** Speed (km/s) at the closest point of an orbit a (AU), e round M M☉. */
export const periSpeed = (M: number, aAu: number, e: number): number => Math.sqrt((G * M * M_SUN * (1 + e)) / (aAu * AU * (1 - e))) / 1000;

// ---- Galaxies ---------------------------------------------------------------------------------------------
const G_KPC = 4.300_917e-6;
/** Rotation (km/s) from an NFW halo of M M☉ inside 95 × the critical density, concentration c, at r kpc; H₀ 70. */
export function haloSpeed(M: number, c: number, r: number): number {
  const rho = (3 * 0.07 ** 2) / (8 * Math.PI * G_KPC);
  const R = Math.cbrt((3 * M) / (4 * Math.PI * 95 * rho));
  const m = (x: number) => Math.log(1 + x) - x / (1 + x);
  return Math.sqrt((G_KPC * M * (m((r / R) * c) / m(c))) / r);
}
/** Mass (M☉) inside r kpc of a disc turning at v km/s (as if round). */
export const massInside = (v: number, r: number): number => (v * v * r) / G_KPC;

// ---- Universe ------------------------------------------------------------------------------------------------
const E = (z: number, om: number, ol: number) => Math.sqrt(om * (1 + z) ** 3 + (1 - om - ol) * (1 + z) ** 2 + ol);
function simpson(f: (x: number) => number, a: number, b: number, n = 64): number {
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + ((b - a) * i) / n) * (i % 2 ? 4 : 2);
  return (s * (b - a)) / n / 3;
}
/** Luminosity distance in units of c/H₀. */
export function lumDist(z: number, om: number, ol = 1 - om): number {
  const d = simpson((x) => 1 / E(x, om, ol), 0, z);
  const k = 1 - om - ol;
  const s = Math.sqrt(Math.abs(k));
  return (1 + z) * (k > 1e-6 ? Math.sinh(s * d) / s : k < -1e-6 ? Math.sin(s * d) / s : d);
}
/** Distance modulus for H₀ (km/s/Mpc). */
export const modulus = (z: number, h0: number, om: number, ol = 1 - om): number => 5 * Math.log10((lumDist(z, om, ol) * C_KMS) / h0) + 25;
/** Age (Gyr) of a flat universe of matter and a cosmological constant. */
export const age = (h0: number, om: number): number => (977.792 / h0) * (2 / (3 * Math.sqrt(1 - om))) * Math.asinh(Math.sqrt((1 - om) / om));
/** Size of a flat universe against today, t Gyr after the start. */
export const sizeAt = (t: number, h0: number, om: number): number => Math.cbrt((om / (1 - om)) * Math.sinh((1.5 * Math.sqrt(1 - om) * t * h0) / 977.792) ** 2);

/** Mean miss (magnitudes) of a model against supernovae [z, modulus, error], its brightness zero left free. */
export function misses(sne: readonly Triple[], om: number, ol = 1 - om): { shift: number; rms: number; chi2: number } {
  let s = 0;
  let w = 0;
  const d = sne.map(([z, mu, e]) => {
    const r = mu - modulus(z, 70, om, ol);
    s += r / (e * e);
    w += 1 / (e * e);
    return r;
  });
  const shift = s / w;
  return { shift, rms: Math.sqrt(d.reduce((q, r) => q + (r - shift) ** 2, 0) / d.length), chi2: d.reduce((q, r, i) => q + ((r - shift) / sne[i][2]) ** 2, 0) };
}

/** Smooth part (A s² + B s + C) and bump of s² ξ at a separation s (Mpc/h). */
export const bumpRow = (s: number, at: number, width = 11): number[] => [1, s / 100, (s / 100) ** 2, (s / 100) ** 2 * Math.exp(-0.5 * ((s - at) / width) ** 2)];
/** A bump on a smooth curve laid on correlation points [s, s² ξ, error]: the chi-squared left with the bump at `at`. */
export function fitBump(points: readonly Triple[], at: number, width = 11): { chi2: number; k: number[] } {
  const use = points.filter(([s]) => s > 50 && s < 152);
  const row = (s: number) => bumpRow(s, at, width);
  const n = 4;
  const a = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  for (const [s, v, e] of use) {
    const t = row(s);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) a[r][c] += (t[r] * t[c]) / (e * e);
      a[r][n] += (t[r] * v) / (e * e);
    }
  }
  for (let r = 0; r < n; r++)
    for (let q = 0; q < n; q++) {
      if (q === r) continue;
      const f = a[q][r] / a[r][r];
      for (let c = r; c <= n; c++) a[q][c] -= f * a[r][c];
    }
  const k = a.map((x, r) => x[n] / x[r]);
  const chi2 = use.reduce((sum, [s, v, e]) => sum + ((v - row(s).reduce((q, t, i) => q + t * k[i], 0)) / e) ** 2, 0);
  return { chi2, k };
}

// ---- Growth of structure (flat, matter and a cosmological constant) ------------------------------------------
const share = (z: number, om: number) => (om * (1 + z) ** 3) / (om * (1 + z) ** 3 + 1 - om);
/** Size of the ripples at z against today's (Carroll, Press & Turner 1992). */
export function growthAt(z: number, om: number): number {
  const g = (x: number) => {
    const m = share(x, om);
    return (2.5 * m) / (m ** (4 / 7) - (1 - m) + (1 + m / 2) * (1 + (1 - m) / 70));
  };
  return g(z) / g(0) / (1 + z);
}
/** f σ₈(z): how fast matter gathers, as galaxies' own motions show it. */
export const gathering = (z: number, sigma8: number, om: number): number => sigma8 * growthAt(z, om) * share(z, om) ** 0.55;
/** Sum of squared misses in units of the errors. */
export const gatherChi2 = (points: readonly Triple[], sigma8: number, om: number): number => points.reduce((s, [z, v, e]) => s + ((v - gathering(z, sigma8, om)) / e) ** 2, 0);
