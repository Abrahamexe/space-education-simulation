import { G_KPC, RHO_CRIT } from './units.ts';

/**
 * Gravitational potentials in kpc, km/s, Msun (Phi in (km/s)^2, accelerations in (km/s)^2/kpc).
 * Radii are clamped to R_MIN so centres stay finite.
 */

const R_MIN = 1e-4;

export interface Nfw {
  m200: number;
  c: number;
}

export interface MilkyWay {
  halo: Nfw;
  /** Miyamoto–Nagai disc mass and scale lengths (kpc). */
  discM: number;
  discA: number;
  discB: number;
  /** Hernquist bulge mass and scale (kpc). */
  bulgeM: number;
  bulgeA: number;
}

const mu = (x: number) => Math.log(1 + x) - x / (1 + x);

/** Radius enclosing a mean density of 200 rho_crit (kpc). */
export function r200(h: Nfw): number {
  return Math.cbrt((3 * h.m200) / (4 * Math.PI * 200 * RHO_CRIT));
}

/** Scale radius and mu(c), cached per halo object (hot in orbit integration). */
const derived = new WeakMap<Nfw, { m200: number; c: number; rs: number; muC: number }>();
function nfwConst(h: Nfw): { rs: number; muC: number } {
  let d = derived.get(h);
  if (!d || d.m200 !== h.m200 || d.c !== h.c) {
    d = { m200: h.m200, c: h.c, rs: r200(h) / h.c, muC: mu(h.c) };
    derived.set(h, d);
  }
  return d;
}

export function rs(h: Nfw): number {
  return nfwConst(h).rs;
}

/** Mass inside radius r (Msun). */
export function nfwMass(h: Nfw, r: number): number {
  const k = nfwConst(h);
  return (h.m200 * mu(Math.max(r, 0) / k.rs)) / k.muC;
}

export function nfwPhi(h: Nfw, r: number): number {
  const k = nfwConst(h);
  const rr = Math.max(r, R_MIN);
  return (-G_KPC * h.m200 * Math.log(1 + rr / k.rs)) / (k.muC * rr);
}

/** Acceleration at (x, y, z) written into out[0..2]. */
export function nfwAccel(h: Nfw, x: number, y: number, z: number, out: Float64Array): void {
  const r = Math.max(Math.hypot(x, y, z), R_MIN);
  const k = (-G_KPC * nfwMass(h, r)) / (r * r * r);
  out[0] = k * x;
  out[1] = k * y;
  out[2] = k * z;
}

/** Characteristic density rho_s (Msun/kpc^3). */
export function rhoS(h: Nfw): number {
  const s = rs(h);
  return h.m200 / (4 * Math.PI * s * s * s * mu(h.c));
}

/** Projected (surface) density at projected radius R (Msun/kpc^2), Bartelmann 1996. */
export function projectedNfw(h: Nfw, R: number): number {
  const s = rs(h);
  const X = Math.max(R / s, R_MIN);
  const k = 2 * rhoS(h) * s;
  if (Math.abs(X - 1) < 1e-3) return k / 3;
  let f: number;
  if (X < 1) f = 1 - (2 / Math.sqrt(1 - X * X)) * Math.atanh(Math.sqrt((1 - X) / (1 + X)));
  else f = 1 - (2 / Math.sqrt(X * X - 1)) * Math.atan(Math.sqrt((X - 1) / (X + 1)));
  return (k * f) / (X * X - 1);
}

export function mwPhi(mw: MilkyWay, x: number, y: number, z: number): number {
  const r = Math.max(Math.hypot(x, y, z), R_MIN);
  const R2 = x * x + y * y;
  const zb = Math.sqrt(z * z + mw.discB * mw.discB);
  const disc = (-G_KPC * mw.discM) / Math.sqrt(R2 + (mw.discA + zb) ** 2);
  const bulge = (-G_KPC * mw.bulgeM) / (r + mw.bulgeA);
  return nfwPhi(mw.halo, r) + disc + bulge;
}

export function mwAccel(mw: MilkyWay, x: number, y: number, z: number, out: Float64Array): void {
  nfwAccel(mw.halo, x, y, z, out);
  const r = Math.max(Math.hypot(x, y, z), R_MIN);
  const kb = (-G_KPC * mw.bulgeM) / (r * (r + mw.bulgeA) ** 2);
  const zb = Math.sqrt(z * z + mw.discB * mw.discB);
  const az = mw.discA + zb;
  const d3 = (x * x + y * y + az * az) ** 1.5;
  const kd = (-G_KPC * mw.discM) / d3;
  out[0] += kb * x + kd * x;
  out[1] += kb * y + kd * y;
  out[2] += kb * z + (kd * z * az) / zb;
}

/** Escape speed sqrt(-2 Phi) at galactocentric radius r in the disc plane (km/s). */
export function vEsc(mw: MilkyWay, r: number): number {
  return Math.sqrt(Math.max(0, -2 * mwPhi(mw, r, 0, 0)));
}
