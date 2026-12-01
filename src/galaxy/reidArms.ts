import { tx } from '../i18n/core.ts';

/**
 * The Milky Way's spiral arms as MEASURED: log-periodic spirals fitted to the parallaxes of
 * ~200 high-mass star-forming regions (masers) by the BeSSeL and VERA surveys.
 * Source: Reid et al. 2019, ApJ 885, 131, Table 2 (arXiv:1910.03357).
 *
 *   ln(R / R_kink) = −(β − β_kink) · tan ψ
 *
 * R: Galactocentric radius (kpc); β: Galactocentric azimuth, 0 towards the Sun and growing the way
 * the Galaxy rotates; ψ: pitch angle, ψ< for β < β_kink and ψ> beyond it (the "kink"). Only the
 * azimuth range β_min…β_max is constrained by data; the far side of the Galaxy is mostly unmapped.
 * The paper assumes R0 = 8.15 kpc (we place the Sun at GRAVITY's 8.178; 0.3 % apart).
 */

export interface ReidArm {
  id: string;
  name: string;
  /** Number of masers the fit uses. */
  n: number;
  betaMin: number;
  betaMax: number;
  betaKink: number;
  /** Radius at the kink (kpc). */
  rKink: number;
  /** Pitch angles before and after the kink (deg). */
  psiLo: number;
  psiHi: number;
  /** Intrinsic Gaussian 1σ width at the kink (kpc). */
  width: number;
  /** Display colour (linear RGB). */
  color: readonly [number, number, number];
}

export const REID_ARMS: readonly ReidArm[] = [
  { id: 'threekpc', name: tx('3-kpc Kolu'), n: 3, betaMin: 15, betaMax: 18, betaKink: 15, rKink: 3.52, psiLo: -4.2, psiHi: -4.2, width: 0.18, color: [1.0, 0.85, 0.3] },
  { id: 'norma', name: tx('Norma Kolu'), n: 11, betaMin: 5, betaMax: 54, betaKink: 18, rKink: 4.46, psiLo: -1.0, psiHi: 19.5, width: 0.14, color: [1.0, 0.35, 0.3] },
  { id: 'scutum', name: tx('Kalkan-Erboğa Kolu'), n: 36, betaMin: 0, betaMax: 104, betaKink: 23, rKink: 4.91, psiLo: 14.1, psiHi: 12.1, width: 0.23, color: [0.35, 0.6, 1.0] },
  { id: 'sagittarius', name: tx('Yay-Karina Kolu'), n: 35, betaMin: 2, betaMax: 97, betaKink: 24, rKink: 6.04, psiLo: 17.1, psiHi: 1.0, width: 0.27, color: [0.75, 0.45, 1.0] },
  { id: 'local', name: tx('Orion Kolu (Yerel Kol)'), n: 28, betaMin: -8, betaMax: 34, betaKink: 9, rKink: 8.26, psiLo: 11.4, psiHi: 11.4, width: 0.31, color: [0.3, 0.95, 0.95] },
  { id: 'perseus', name: tx('Perseus Kolu'), n: 41, betaMin: -23, betaMax: 115, betaKink: 40, rKink: 8.87, psiLo: 10.3, psiHi: 8.7, width: 0.35, color: [0.95, 0.95, 1.0] },
  { id: 'outer', name: tx('Dış Kol'), n: 11, betaMin: -16, betaMax: 71, betaKink: 18, rKink: 12.24, psiLo: 3.0, psiHi: 9.4, width: 0.65, color: [1.0, 0.62, 0.25] },
];

const DEG = Math.PI / 180;

/** Galactocentric radius (kpc) of an arm at azimuth β (deg). */
export function armRadius(a: ReidArm, betaDeg: number): number {
  const psi = (betaDeg < a.betaKink ? a.psiLo : a.psiHi) * DEG;
  return a.rKink * Math.exp(-(betaDeg - a.betaKink) * DEG * Math.tan(psi));
}

/** Width of an arm (kpc) at radius R: the fitted width at the kink plus Reid's 42 pc/kpc growth. */
export function armWidth(a: ReidArm, rKpc: number): number {
  return Math.max(0.05, a.width + 0.042 * (rKpc - a.rKink));
}

/** The arm's centreline over its measured azimuths: [R (kpc), β (deg)]. */
export function armLine(a: ReidArm, stepDeg = 1): [number, number][] {
  const out: [number, number][] = [];
  const n = Math.max(2, Math.ceil((a.betaMax - a.betaMin) / stepDeg) + 1);
  for (let i = 0; i < n; i++) {
    const b = a.betaMin + ((a.betaMax - a.betaMin) * i) / (n - 1);
    out.push([armRadius(a, b), b]);
  }
  return out;
}
