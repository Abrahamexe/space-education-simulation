import { leapfrog } from './integrate.ts';
import { mwAccel, mwPhi, type MilkyWay } from './potential.ts';
import { G_KPC, KMS_TO_KPC_PER_GYR } from './units.ts';

/**
 * Particle-spray tidal stream (Fardal et al. 2015 layout, simplified): the progenitor is integrated
 * back tBack Gyr and then forward to today; every few steps particles leave the inner and outer
 * Lagrange points with the progenitor's angular velocity plus a small dispersion, then orbit in the
 * Milky Way, the progenitor's Plummer field and (optionally) a moving LMC. The Milky Way is fixed
 * (no reflex motion) and the progenitor keeps a constant mass.
 */

const K2 = KMS_TO_KPC_PER_GYR ** 2;
const G = G_KPC * K2; // kpc^3 / (Msun Gyr^2)
const DT = 0.002;
const RELEASE_EVERY = 4;
const LMC_PLUMMER = 15;

export interface SprayOptions {
  mw: MilkyWay;
  /** LMC mass (Msun) and present state [x, y, z, vx, vy, vz] (kpc, kpc/Gyr); both or neither. */
  lmcM?: number;
  lmcState?: Float64Array;
  /** Present-day progenitor [x, y, z, vx, vy, vz] (kpc, kpc/Gyr). */
  progenitor: Float64Array;
  progM: number;
  tBackGyr: number;
  /** Particles released per release step (alternating inner/outer Lagrange point). */
  nPerStep: number;
  seed?: number;
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sprayStream(o: SprayOptions): { stars: Float32Array; prog: Float32Array } {
  const steps = Math.max(1, Math.round(o.tBackGyr / DT));
  const rand = mulberry32(o.seed ?? 7);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

  const mwOnly = (x: number, y: number, z: number, out: Float64Array) => {
    mwAccel(o.mw, x, y, z, out);
    out[0] *= K2;
    out[1] *= K2;
    out[2] *= K2;
  };

  // LMC positions per forward step index k (0 = tBack ago, steps = today).
  const hasLmc = !!(o.lmcM && o.lmcState);
  const lmcPos = new Float64Array(3 * (steps + 1));
  if (hasLmc) {
    const s = Float64Array.from(o.lmcState!);
    lmcPos.set(s.subarray(0, 3), 3 * steps);
    leapfrog(s, mwOnly, -DT, steps, (i) => lmcPos.set(s.subarray(0, 3), 3 * (steps - 1 - i)));
  }
  /** Host (Milky Way + LMC) acceleration at forward step index k. */
  const host = (k: number, x: number, y: number, z: number, out: Float64Array) => {
    mwOnly(x, y, z, out);
    if (!hasLmc) return;
    const j = 3 * k;
    const dx = x - lmcPos[j], dy = y - lmcPos[j + 1], dz = z - lmcPos[j + 2];
    const kk = (-G * o.lmcM!) / (dx * dx + dy * dy + dz * dz + LMC_PLUMMER * LMC_PLUMMER) ** 1.5;
    out[0] += kk * dx;
    out[1] += kk * dy;
    out[2] += kk * dz;
  };

  // Time-indexed kick-drift-kick for one body.
  const a = new Float64Array(3);
  const kdk = (s: Float64Array, k0: number, dir: 1 | -1, onStep?: (k: number) => void) => {
    const dt = dir * DT;
    let k = k0;
    host(k, s[0], s[1], s[2], a);
    for (let i = 0; i < steps; i++) {
      for (let d = 0; d < 3; d++) s[3 + d] += 0.5 * dt * a[d];
      for (let d = 0; d < 3; d++) s[d] += dt * s[3 + d];
      k += dir;
      host(k, s[0], s[1], s[2], a);
      for (let d = 0; d < 3; d++) s[3 + d] += 0.5 * dt * a[d];
      onStep?.(k);
    }
  };

  const p = Float64Array.from(o.progenitor);
  kdk(p, steps, -1);
  const track = new Float64Array(6 * (steps + 1));
  track.set(p, 0);
  kdk(p, 0, 1, (k) => track.set(p, 6 * k));

  // Release particles and advance them all together (kick-drift with the host at step k).
  const nRel = Math.ceil(steps / RELEASE_EVERY);
  const maxN = nRel * Math.max(1, o.nPerStep);
  const s = new Float64Array(6 * maxN);
  let n = 0;
  const b = Math.max(0.1, 0.3 * Math.cbrt(o.progM / 1e8));
  const phiR = (x: number, y: number, z: number, r: number, rr: number) => mwPhi(o.mw, (x * rr) / r, (y * rr) / r, (z * rr) / r);

  for (let k = 0; k < steps; k++) {
    const j = 6 * k;
    const x = track[j], y = track[j + 1], z = track[j + 2];
    if (k % RELEASE_EVERY === 0) {
      const vx = track[j + 3], vy = track[j + 4], vz = track[j + 5];
      const r = Math.hypot(x, y, z);
      const L2 = (y * vz - z * vy) ** 2 + (z * vx - x * vz) ** 2 + (x * vy - y * vx) ** 2;
      const om2 = L2 / r ** 4;
      const e = r * 1e-3;
      const d2 = ((phiR(x, y, z, r, r + e) - 2 * phiR(x, y, z, r, r) + phiR(x, y, z, r, r - e)) / (e * e)) * K2;
      const rt = Math.cbrt((G * o.progM) / Math.max(1e-6, om2 - d2));
      const sigma = Math.sqrt((G * o.progM) / Math.max(rt, 0.01)) * 0.4;
      for (let m = 0; m < o.nPerStep && n < maxN; m++) {
        const f = 1 + ((m % 2 === 0 ? -1 : 1) * rt) / r;
        const q = 6 * n++;
        s[q] = x * f;
        s[q + 1] = y * f;
        s[q + 2] = z * f;
        s[q + 3] = vx * f + sigma * gauss();
        s[q + 4] = vy * f + sigma * gauss();
        s[q + 5] = vz * f + sigma * gauss();
      }
    }
    for (let i = 0; i < n; i++) {
      const q = 6 * i;
      host(k, s[q], s[q + 1], s[q + 2], a);
      const dx = s[q] - x, dy = s[q + 1] - y, dz = s[q + 2] - z;
      const kp = (-G * o.progM) / (dx * dx + dy * dy + dz * dz + b * b) ** 1.5;
      s[q + 3] += DT * (a[0] + kp * dx);
      s[q + 4] += DT * (a[1] + kp * dy);
      s[q + 5] += DT * (a[2] + kp * dz);
      s[q] += DT * s[q + 3];
      s[q + 1] += DT * s[q + 4];
      s[q + 2] += DT * s[q + 5];
    }
  }

  const stars = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) stars.set(s.subarray(6 * i, 6 * i + 3), 3 * i);
  const prog = new Float32Array(3 * (steps + 1));
  for (let k = 0; k <= steps; k++) prog.set(track.subarray(6 * k, 6 * k + 3), 3 * k);
  return { stars, prog };
}
