import { G_KPC, KMS_TO_KPC_PER_GYR } from './units.ts';

/**
 * Timing argument (Kahn & Woltjer 1959): the Milky Way and M31 started together at the Big Bang
 * and fell back on a radial Kepler orbit. Parametric solution:
 *   r = A (1 - cos eta),  t = B (eta - sin eta),  A^3 = G M B^2,
 *   v = (A / B) sin eta / (1 - cos eta).
 * The approaching branch has eta in (pi, 2 pi).
 */

/** G in kpc^3 / (Msun Gyr^2). */
const G = G_KPC * KMS_TO_KPC_PER_GYR ** 2;
const LO = Math.PI + 1e-9;
const HI = 2 * Math.PI - 1e-6;

function bisect(f: (x: number) => number, lo: number, hi: number): number | null {
  let flo = f(lo);
  const fhi = f(hi);
  if (!(flo * fhi < 0)) return null;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    const fm = f(mid);
    if (fm * flo <= 0) hi = mid;
    else {
      lo = mid;
      flo = fm;
    }
  }
  return 0.5 * (lo + hi);
}

export function timingOrbit(mSun: number, tGyr: number, eta: number): { rKpc: number; vKms: number; tGyr: number } {
  const B = tGyr / (eta - Math.sin(eta));
  const A = Math.cbrt(G * mSun * B * B);
  const rKpc = A * (1 - Math.cos(eta));
  const v = ((A / B) * Math.sin(eta)) / (1 - Math.cos(eta));
  return { rKpc, vKms: v / KMS_TO_KPC_PER_GYR, tGyr };
}

/** Mass for which a radial orbit starting at r=0 reaches (r, v) after t; null if v >= 0 or no root. */
export function timingMass(rKpc: number, vKms: number, tGyr: number): { mSun: number; eta: number } | null {
  if (!(rKpc > 0) || !(tGyr > 0) || !(vKms < 0)) return null;
  const target = (vKms * KMS_TO_KPC_PER_GYR * tGyr) / rKpc;
  const f = (e: number) => (Math.sin(e) * (e - Math.sin(e))) / (1 - Math.cos(e)) ** 2 - target;
  const eta = bisect(f, LO, HI);
  if (eta === null) return null;
  const A = rKpc / (1 - Math.cos(eta));
  const B = tGyr / (eta - Math.sin(eta));
  return { mSun: (A * A * A) / (G * B * B), eta };
}

/** Today's approach speed a mass predicts for separation r after time t; null if it has not turned around. */
export function predictSpeed(mSun: number, rKpc: number, tGyr: number): { vKms: number; eta: number } | null {
  if (!(mSun > 0) || !(rKpc > 0) || !(tGyr > 0)) return null;
  const k = G * mSun * tGyr * tGyr;
  // log form keeps the residual well scaled across masses.
  const g = (e: number) => 3 * Math.log(rKpc / (1 - Math.cos(e))) - Math.log(k / (e - Math.sin(e)) ** 2);
  const eta = bisect(g, LO, HI);
  if (eta === null) return null;
  return { vKms: timingOrbit(mSun, tGyr, eta).vKms, eta };
}

/** [t, r] pairs from the Big Bang to today for the slider's mass; empty when there is no solution. */
export function timingCurve(mSun: number, rKpc: number, tGyr: number, n: number): Float64Array {
  const p = predictSpeed(mSun, rKpc, tGyr);
  if (!p) return new Float64Array(0);
  const out = new Float64Array(2 * n);
  const B = tGyr / (p.eta - Math.sin(p.eta));
  const A = rKpc / (1 - Math.cos(p.eta));
  for (let i = 0; i < n; i++) {
    const e = (p.eta * i) / (n - 1);
    out[2 * i] = B * (e - Math.sin(e));
    out[2 * i + 1] = A * (1 - Math.cos(e));
  }
  return out;
}
