import { HALOS, M31_OBS, type HaloId } from '../../config/localgroup.ts';
import { nfwMass, r200, rhoS, rs, type Nfw } from './potential.ts';
import { mulberry32 } from './stream.ts';
import { G_KPC, KMS_TO_KPC_PER_GYR } from './units.ts';

/**
 * Monte Carlo ensemble of Local Group futures (after Sawala et al. 2025, arXiv:2408.00064, simplified):
 * the Milky Way, M31, M33 and the LMC are extended NFW halos (enclosed-mass forces, point masses
 * beyond r200) with Chandrasekhar dynamical friction inside each other's halos. Present positions,
 * velocities and masses are drawn from their measurement errors.
 */

const K = KMS_TO_KPC_PER_GYR;
const G = G_KPC * K * K; // kpc^3 / (Msun Gyr^2)
const DT = 0.005;
const SAMPLE_EVERY = 20;
const MERGE_SEP = 20;
const MERGE_DV = 50 * K;
const LN_LAMBDA = 3;
const IDS: HaloId[] = ['mw', 'm31', 'm33', 'lmc'];

export interface EnsembleInput {
  seed: number;
  n: number;
  tEndGyr: number;
  overrides?: { noErrors?: boolean; vTanKms?: number };
}

export interface EnsembleResult {
  mergedFrac: number;
  /** n × steps × 3: M31 − MW separation vector (kpc) at each stored step. */
  tracks: Float32Array;
  merged: Uint8Array;
  /** Merger time (Gyr from now) per sample, NaN when it does not merge. */
  tMerge: Float32Array;
  steps: number;
}

const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return y;
};

function nfwRho(h: Nfw, r: number): number {
  const x = Math.max(r, 1e-3) / rs(h);
  return rhoS(h) / (x * (1 + x) ** 2);
}

/** Enclosed mass of halo h at r, total mass beyond r200 (truncated halo). */
function encl(h: Nfw, r: number): number {
  return r >= r200(h) ? h.m200 : nfwMass(h, r);
}

export function runEnsemble(inp: EnsembleInput): EnsembleResult {
  const rand = mulberry32(inp.seed);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
  const err = inp.overrides?.noErrors ? 0 : 1;
  const total = Math.round(inp.tEndGyr / DT);
  const steps = Math.floor(total / SAMPLE_EVERY) + 1;
  const tracks = new Float32Array(inp.n * steps * 3);
  const merged = new Uint8Array(inp.n);
  const tMerge = new Float32Array(inp.n).fill(NaN);

  const nb = IDS.length;
  const pos = new Float64Array(3 * nb);
  const vel = new Float64Array(3 * nb);
  const acc = new Float64Array(3 * nb);
  const halo: Nfw[] = [];
  const r2 = new Float64Array(nb);
  const sig = new Float64Array(nb);

  const forces = () => {
    acc.fill(0);
    for (let i = 0; i < nb; i++) {
      for (let j = 0; j < nb; j++) {
        if (i === j) continue;
        const dx = pos[3 * j] - pos[3 * i], dy = pos[3 * j + 1] - pos[3 * i + 1], dz = pos[3 * j + 2] - pos[3 * i + 2];
        const r = Math.max(Math.hypot(dx, dy, dz), 0.5);
        // Symmetric pair force: the other body's mass times the enclosed-mass fraction of the heavier
        // halo of the pair, so forces are equal and opposite and orbits conserve energy.
        const big = halo[i].m200 >= halo[j].m200 ? halo[i] : halo[j];
        const k = (G * halo[j].m200 * (encl(big, r) / big.m200)) / (r * r * r);
        acc[3 * i] += k * dx;
        acc[3 * i + 1] += k * dy;
        acc[3 * i + 2] += k * dz;
        // Dynamical friction on i inside j (the lighter body is braked, the host takes the reaction).
        if (r < r2[j] && halo[i].m200 <= halo[j].m200) {
          const vx = vel[3 * i] - vel[3 * j], vy = vel[3 * i + 1] - vel[3 * j + 1], vz = vel[3 * i + 2] - vel[3 * j + 2];
          const v = Math.max(Math.hypot(vx, vy, vz), 1);
          const X = v / (Math.SQRT2 * sig[j]);
          const f = erf(X) - ((2 * X) / Math.sqrt(Math.PI)) * Math.exp(-X * X);
          // Explicit drag is stable only while |kdf| dt < 2; cap well below it near halo centres.
          const kdf = Math.max(-0.5 / DT, -4 * Math.PI * G * G * halo[i].m200 * nfwRho(halo[j], r) * LN_LAMBDA * f / (v * v * v));
          acc[3 * i] += kdf * vx;
          acc[3 * i + 1] += kdf * vy;
          acc[3 * i + 2] += kdf * vz;
          // Reaction on the host halo keeps momentum, so friction only ever removes orbital energy.
          const q = halo[i].m200 / halo[j].m200;
          acc[3 * j] -= q * kdf * vx;
          acc[3 * j + 1] -= q * kdf * vy;
          acc[3 * j + 2] -= q * kdf * vz;
        }
      }
    }
  };

  let nMerged = 0;
  for (let s = 0; s < inp.n; s++) {
    for (let b = 0; b < nb; b++) {
      const id = IDS[b];
      const o = M31_OBS.value[id];
      const m = o.m200 * 10 ** (err * o.dexErr * gauss());
      halo[b] = { m200: m, c: HALOS[id].nfw.value.c };
      r2[b] = r200(halo[b]);
      // Velocity dispersion of the halo ~ Vmax / sqrt(2), Vmax at 2.16 rs.
      const rm = 2.16 * rs(halo[b]);
      sig[b] = Math.sqrt((G * nfwMass(halo[b], rm)) / rm / 2);
      const d = 1 + err * o.distErr * gauss();
      for (let c = 0; c < 3; c++) {
        pos[3 * b + c] = o.pos[c] * d;
        vel[3 * b + c] = (o.vel[c] + err * o.velErr * gauss()) * K;
      }
    }
    // M31: radial + tangential speed sampled separately (van der Marel 2019 / Salomon 2021).
    {
      const o = M31_OBS.value.m31;
      const p = pos.subarray(3, 6);
      const rr = Math.hypot(p[0], p[1], p[2]);
      const rh = [p[0] / rr, p[1] / rr, p[2] / rr];
      const t = o.tanDir;
      const vr = o.vRad + err * o.vRadErr * gauss();
      const vt = inp.overrides?.vTanKms ?? Math.abs(o.vTan + err * o.vTanErr * gauss());
      for (let c = 0; c < 3; c++) vel[3 + c] = (vr * rh[c] + vt * t[c]) * K;
    }
    // Centre-of-mass frame.
    let mt = 0;
    const cm = [0, 0, 0, 0, 0, 0];
    for (let b = 0; b < nb; b++) {
      mt += halo[b].m200;
      for (let c = 0; c < 3; c++) {
        cm[c] += halo[b].m200 * pos[3 * b + c];
        cm[3 + c] += halo[b].m200 * vel[3 * b + c];
      }
    }
    for (let b = 0; b < nb; b++) for (let c = 0; c < 3; c++) {
      pos[3 * b + c] -= cm[c] / mt;
      vel[3 * b + c] -= cm[3 + c] / mt;
    }

    forces();
    let out = 0;
    const base = s * steps * 3;
    const store = () => {
      for (let c = 0; c < 3; c++) tracks[base + 3 * out + c] = pos[3 + c] - pos[c];
      out++;
    };
    store();
    for (let k = 1; k <= total; k++) {
      for (let i = 0; i < 3 * nb; i++) vel[i] += 0.5 * DT * acc[i];
      for (let i = 0; i < 3 * nb; i++) pos[i] += DT * vel[i];
      forces();
      for (let i = 0; i < 3 * nb; i++) vel[i] += 0.5 * DT * acc[i];
      if (!merged[s]) {
        const sep = Math.hypot(pos[3] - pos[0], pos[4] - pos[1], pos[5] - pos[2]);
        const dv = Math.hypot(vel[3] - vel[0], vel[4] - vel[1], vel[5] - vel[2]);
        if (sep < MERGE_SEP && dv < MERGE_DV) {
          merged[s] = 1;
          tMerge[s] = k * DT;
          nMerged++;
        }
      }
      if (k % SAMPLE_EVERY === 0 && out < steps) store();
    }
    while (out < steps) store();
  }
  return { mergedFrac: nMerged / inp.n, tracks, merged, tMerge, steps };
}
