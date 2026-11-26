// Bakes the Local Group time mode (docs/superpowers/specs/2026-11-26-yerel-grup-kanit-design.md):
//   lmc  live Milky Way halo + LMC halo, −2 Gyr → today, and a control run without the LMC from the
//        same initial conditions; the wake is the density ratio of the two runs (Poisson noise
//        cancels) → public/data/localgroup/lmc.bin
//   m31  live Milky Way, M31, M33 and LMC halos + massless stellar-disc tracers, today → +10 Gyr,
//        from the central measured values → public/data/localgroup/m31.bin
// Format: src/ui/darkmatter/bake/format.ts (positions in kpc, Milky Way halo centre at the origin).
// Run: npm run bake:lg [-- lmc|m31]
import { mkdirSync, writeFileSync } from 'node:fs';
import { encodeBake, type BakeHeader } from '../src/ui/darkmatter/bake/format.ts';
import { cicDensity, sampleDensity } from '../src/ui/darkmatter/bake/density.ts';
import { sampleNfw, type ExternalAccel } from '../src/localgroup/bake/nbody.ts';
import { ParallelNBody } from './lg/parallel.ts';
import { mulberry32 } from '../src/localgroup/physics/stream.ts';
import { leapfrog } from '../src/localgroup/physics/integrate.ts';
import { mwAccel, nfwMass, r200, rhoS, rs, type Nfw } from '../src/localgroup/physics/potential.ts';
import { G_KPC, KMS_TO_KPC_PER_GYR } from '../src/localgroup/physics/units.ts';
import { HALOS, LMC_NOW, M31_OBS, MW } from '../src/config/localgroup.ts';

const K = KMS_TO_KPC_PER_GYR;
const G = G_KPC * K * K;
const OUT = 'public/data/localgroup';
/** LG_SMOKE=1: tiny particle counts and few steps, to check the pipeline quickly. */
const SMOKE = process.env.LG_SMOKE === '1';
const S = SMOKE ? 0.03 : 1;
mkdirSync(OUT, { recursive: true });

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

/** Shrinking-sphere centre of particles [from, to) (every `stride`-th), starting at prev. */
function centre(state: Float64Array, from: number, to: number, prev: number[], stride = 1): number[] {
  let c = prev.slice();
  for (let r = 60; r > 4; r *= 0.75) {
    let x = 0, y = 0, z = 0, k = 0;
    for (let i = from; i < to; i += stride) {
      const dx = state[6 * i] - c[0], dy = state[6 * i + 1] - c[1], dz = state[6 * i + 2] - c[2];
      if (dx * dx + dy * dy + dz * dz < r * r) {
        x += state[6 * i]; y += state[6 * i + 1]; z += state[6 * i + 2]; k++;
      }
    }
    if (k < 20) break;
    c = [x / k, y / k, z / k];
  }
  return c;
}

/** Same-position subset of particles [from, to): n indices spread through the (radius-ordered) block. */
function subset(from: number, to: number, n: number, rand: () => number): Uint32Array {
  const idx = Array.from({ length: to - from }, (_, i) => from + i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return Uint32Array.from(idx.slice(0, Math.min(n, idx.length)));
}

function frameOf(state: Float64Array, picks: Uint32Array[], c: number[]): Float32Array {
  const n = picks.reduce((s, p) => s + p.length, 0);
  const f = new Float32Array(3 * n);
  let o = 0;
  for (const p of picks) for (const i of p) {
    f[o++] = state[6 * i] - c[0];
    f[o++] = state[6 * i + 1] - c[1];
    f[o++] = state[6 * i + 2] - c[2];
  }
  return f;
}

/** Places a sampled halo at position p with velocity v (km/s) into state at particle offset `at`. */
function place(state: Float64Array, at: number, halo: Float64Array, p: number[], vKms: number[]): void {
  const n = halo.length / 6;
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) {
    state[6 * (at + i) + d] = halo[6 * i + d] + p[d];
    state[6 * (at + i) + 3 + d] = halo[6 * i + 3 + d] + vKms[d] * K;
  }
}

/** Static Milky Way disc + bulge (Bovy 2015) centred on c, as an external acceleration. */
function discField(c: number[]): ExternalAccel {
  const noHalo = { ...MW.value, halo: { m200: 1, c: 10 } };
  const a = new Float64Array(3);
  return (pos, n, out) => {
    for (let i = 0; i < n; i++) {
      mwAccel(noHalo, pos[3 * i] - c[0], pos[3 * i + 1] - c[1], pos[3 * i + 2] - c[2], a);
      out[3 * i] += a[0] * K * K;
      out[3 * i + 1] += a[1] * K * K;
      out[3 * i + 2] += a[2] * K * K;
    }
  };
}
const discMass = (r: number) => (MW.value.discM * r ** 3) / (r * r + (MW.value.discA + MW.value.discB) ** 2) ** 1.5 + (MW.value.bulgeM * r * r) / (r + MW.value.bulgeA) ** 2;

// ---- LMC infall ------------------------------------------------------------------------------------

/** LMC state 2 Gyr ago: today's state integrated back in the static Milky Way with Chandrasekhar friction. */
function lmcPast(tBack: number): Float64Array {
  const s = Float64Array.from(LMC_NOW.value.state);
  const mLmc = HALOS.lmc.nfw.value.m200;
  const h = MW.value.halo;
  const sig = 120 * K;
  const acc = (x: number, y: number, z: number, out: Float64Array) => {
    mwAccel(MW.value, x, y, z, out);
    out[0] *= K * K; out[1] *= K * K; out[2] *= K * K;
    const r = Math.hypot(x, y, z);
    const v = Math.max(Math.hypot(s[3], s[4], s[5]), 1);
    const X = v / (Math.SQRT2 * sig);
    const erf = 1 - 1 / (1 + 0.278393 * X + 0.230389 * X * X + 0.000972 * X ** 3 + 0.078108 * X ** 4) ** 4;
    const f = erf - ((2 * X) / Math.sqrt(Math.PI)) * Math.exp(-X * X);
    const xr = r / rs(h);
    const rho = rhoS(h) / (xr * (1 + xr) ** 2);
    const k = (-4 * Math.PI * G * G * mLmc * rho * 3 * f) / v ** 3;
    out[0] += k * s[3]; out[1] += k * s[4]; out[2] += k * s[5];
  };
  leapfrog(s, acc, -0.001, Math.round(tBack / 0.001));
  return s;
}

async function bakeLmc(): Promise<void> {
  const T_BACK = 2;
  const DT = 0.0025;
  const STEPS = Math.round(T_BACK / DT / (SMOKE ? 20 : 1));
  const FRAMES = 50;
  const N_MW = Math.round(120000 * S);
  const EPS = 1.5;
  const THETA = 0.7;
  const rand = mulberry32(11);

  const mwH = MW.value.halo;
  const rMax = 2 * r200(mwH);
  const mp = nfwMass(mwH, rMax) / N_MW;
  const lmcH = HALOS.lmc.nfw.value;
  const nLmc = Math.round(lmcH.m200 / mp);
  log(`LMC bake: MW halo ${N_MW}, LMC ${nLmc} particles, m_p ${mp.toExponential(2)} Msun, ${STEPS} steps`);

  const mwP = sampleNfw(mwH, N_MW, rand, { rMax, extraMass: discMass });
  const lmcP = sampleNfw(lmcH, nLmc, rand, { rMax: r200(lmcH) });
  const past = lmcPast(T_BACK);
  log('LMC 2 Gyr ago at', [...past.subarray(0, 3)].map((x) => x.toFixed(0)).join(', '), 'kpc');

  const n = N_MW + nLmc;
  const runs = { lmc: new Float64Array(6 * n), ctrl: new Float64Array(6 * N_MW) };
  place(runs.lmc, 0, mwP, [0, 0, 0], [0, 0, 0]);
  place(runs.lmc, N_MW, lmcP, [past[0], past[1], past[2]], [past[3] / K, past[4] / K, past[5] / K]);
  place(runs.ctrl, 0, mwP, [0, 0, 0], [0, 0, 0]);
  const mLmcRun = new Float64Array(n).fill(mp);
  const mCtrl = new Float64Array(N_MW).fill(mp);

  const simL = new ParallelNBody(n);
  const simC = new ParallelNBody(N_MW);
  let cL = [0, 0, 0];
  let cC = [0, 0, 0];
  const pickMw = subset(0, N_MW, 30000, rand);
  const pickLmc = subset(N_MW, n, 8000, rand);
  const GRID = 48;
  const HALF = 240;
  const times: number[] = [];
  const frames: Float32Array[] = [];
  const rhos: Float32Array[] = [];
  const lmcCentres: number[][] = [];

  const capture = (t: number) => {
    cL = centre(runs.lmc, 0, N_MW, cL, 4);
    cC = centre(runs.ctrl, 0, N_MW, cC, 4);
    const lc = centre(runs.lmc, N_MW, n, lmcCentres.length ? lmcCentres[lmcCentres.length - 1].map((v, d) => v + cL[d]) : [past[0], past[1], past[2]]);
    lmcCentres.push(lc.map((v, d) => v - cL[d]));
    // Density of each run's Milky Way halo in its own centre frame; wake = ratio, smoothed by the grid.
    const grid = (s: Float64Array, c: number[]) => {
      const p = new Float32Array(3 * N_MW);
      for (let i = 0; i < N_MW; i++) for (let d = 0; d < 3; d++) p[3 * i + d] = s[6 * i + d] - c[d];
      const g = new Float32Array(GRID ** 3);
      cicDensity(p, 0, N_MW, mp, g, GRID, HALF);
      return g;
    };
    const gL = grid(runs.lmc, cL);
    const gC = grid(runs.ctrl, cC);
    const ratio = new Float32Array(GRID ** 3);
    for (let i = 0; i < ratio.length; i++) ratio[i] = (gL[i] + 1e-3 * mp) / (gC[i] + 1e-3 * mp);
    const f = frameOf(runs.lmc, [pickMw, pickLmc], cL);
    const rho = new Float32Array(pickMw.length);
    for (let k = 0; k < pickMw.length; k++) rho[k] = Math.max(1e-3, sampleDensity(ratio, GRID, HALF, f[3 * k], f[3 * k + 1], f[3 * k + 2]));
    times.push(+t.toFixed(4));
    frames.push(f);
    rhos.push(rho);
  };

  const t0 = performance.now();
  capture(-T_BACK);
  for (let k = 1; k <= STEPS; k++) {
    await simL.step(runs.lmc, mLmcRun, DT, THETA, EPS, discField(cL));
    await simC.step(runs.ctrl, mCtrl, DT, THETA, EPS, discField(cC));
    if (k % Math.round(STEPS / FRAMES) === 0 || k === STEPS) {
      capture(-T_BACK + k * DT);
      log(`t ${(-T_BACK + k * DT).toFixed(2)} Gyr · LMC at ${lmcCentres[lmcCentres.length - 1].map((x) => x.toFixed(0)).join(', ')} · ${((performance.now() - t0) / 60000).toFixed(1)} min`);
    }
  }
  await simL.dispose();
  await simC.dispose();

  const header: BakeHeader = {
    version: 1,
    times,
    groups: [
      { name: 'mwHalo', count: pickMw.length },
      { name: 'lmc', count: pickLmc.length },
    ],
    half: HALF * 1.5,
    rho: { group: 'mwHalo', lo: Math.log10(0.5), hi: Math.log10(2) },
    meta: {
      units: 'kpc, Gyr; Samanyolu halesinin merkezi orijinde',
      rhoMeaning: 'LMC’li koşunun Samanyolu halesi yoğunluğu / LMC’siz kontrol koşusununki (aynı başlangıç)',
      nMw: N_MW,
      nLmc,
      mParticle: mp,
      lmcToday: lmcCentres[lmcCentres.length - 1].map((x) => x.toFixed(1)).join(', '),
      method: 'Barnes–Hut N-cisim (θ 0,7, ε 1,5 kpc), canlı NFW haleler + sabit disk/şişkinlik',
    },
  };
  const bytes = encodeBake(header, frames, rhos);
  writeFileSync(`${OUT}/${SMOKE ? 'smoke-' : ''}lmc.bin`, bytes);
  log(`lmc.bin: ${times.length} frames, ${(bytes.length / 1e6).toFixed(2)} MB, LMC today at ${header.meta!.lmcToday} kpc (observed ${HALOS.lmc.posKpc.join(', ')})`);
}

// ---- M31 future ------------------------------------------------------------------------------------

/** Massless exponential-disc tracers on circular orbits in a halo, rotated so the spin is `normal`. */
function discTracers(h: Nfw, n: number, rd: number, normal: number[], rand: () => number): Float64Array {
  const out = new Float64Array(6 * n);
  const z = normal.map((x) => x / Math.hypot(...normal));
  const a = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const xh = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]];
  const xn = Math.hypot(...xh);
  const ex = xh.map((v) => v / xn);
  const ey = [z[1] * ex[2] - z[2] * ex[1], z[2] * ex[0] - z[0] * ex[2], z[0] * ex[1] - z[1] * ex[0]];
  for (let i = 0; i < n; i++) {
    // Exponential surface density: R from the Gamma(2) inverse via two uniforms.
    const R = Math.min(-rd * Math.log((rand() + 1e-9) * (rand() + 1e-9)), 6 * rd);
    const ph = 2 * Math.PI * rand();
    const zz = 0.3 * Math.log((rand() + 1e-9) / (rand() + 1e-9)) * 0.5;
    const v = Math.sqrt((G * (nfwMass(h, R) + 0.05 * h.m200 * (1 - (1 + R / rd) * Math.exp(-R / rd)))) / Math.max(R, 0.3));
    const c = Math.cos(ph), s = Math.sin(ph);
    for (let d = 0; d < 3; d++) {
      out[6 * i + d] = R * (c * ex[d] + s * ey[d]) + zz * z[d];
      out[6 * i + 3 + d] = v * (-s * ex[d] + c * ey[d]);
    }
  }
  return out;
}

/** M31's disc spin in Galactocentric coordinates from its inclination 77.5° and position angle 38°. */
function m31Spin(): number[] {
  const RAD = Math.PI / 180;
  const ra = 10.6847 * RAD, dec = 41.2690 * RAD;
  const l = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  const north = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
  const east = [-Math.sin(ra), Math.cos(ra), 0];
  const i = 77.5 * RAD, pa = 38 * RAD;
  // Minor axis on the sky; the north-west side is the near side.
  const minor = north.map((nv, k) => -Math.sin(pa) * nv + Math.cos(pa) * east[k]);
  const nEq = l.map((lv, k) => -Math.cos(i) * lv + Math.sin(i) * minor[k]);
  const T = [
    [-0.0548755604, -0.87343709, -0.4838350155],
    [0.4941094279, -0.44482963, 0.7469822445],
    [-0.867666149, -0.1980763734, 0.4559837762],
  ];
  return T.map((row) => row[0] * nEq[0] + row[1] * nEq[1] + row[2] * nEq[2]);
}

async function bakeM31(): Promise<void> {
  const T_END = 10;
  const DT = 0.005;
  const STEPS = Math.round(T_END / DT / (SMOKE ? 40 : 1));
  const FRAMES = 56;
  const EPS = 2;
  const THETA = 0.7;
  const MP = 2.5e7 / S;
  const N_STARS = Math.round(15000 * S);
  const rand = mulberry32(21);
  const ids = ['mw', 'm31', 'm33', 'lmc'] as const;
  const obs = M31_OBS.value;

  const halos = ids.map((id) => HALOS[id].nfw.value);
  const counts = halos.map((h) => Math.round(h.m200 / MP));
  const nHalo = counts.reduce((a, b) => a + b, 0);
  const n = nHalo + 2 * N_STARS;
  log(`M31 bake: halos ${counts.join(' / ')} + 2×${N_STARS} disc tracers, ${STEPS} steps`);

  const state = new Float64Array(6 * n);
  const masses = new Float64Array(n);
  const vel: Record<string, number[]> = {
    mw: [0, 0, 0],
    m31: (() => {
      const p = obs.m31.pos;
      const r = Math.hypot(...p);
      return p.map((x, k) => (obs.m31.vRad * x) / r + obs.m31.vTan * obs.m31.tanDir[k]);
    })(),
    m33: obs.m33.vel,
    lmc: obs.lmc.vel,
  };
  const ranges: Record<string, [number, number]> = {};
  let at = 0;
  ids.forEach((id, k) => {
    const h = halos[k];
    const p = sampleNfw(h, counts[k], rand, { rMax: r200(h) });
    place(state, at, p, obs[id].pos, vel[id]);
    masses.fill(MP, at, at + counts[k]);
    ranges[id] = [at, at + counts[k]];
    at += counts[k];
  });
  const mwStars = discTracers(halos[0], N_STARS, 2.6, [0, 0, 1], rand);
  const m31Stars = discTracers(halos[1], N_STARS, 5.3, m31Spin(), rand);
  place(state, at, mwStars, [0, 0, 0], vel.mw);
  ranges.mwStars = [at, at + N_STARS];
  at += N_STARS;
  place(state, at, m31Stars, obs.m31.pos, vel.m31);
  ranges.m31Stars = [at, at + N_STARS];

  // Centre-of-mass frame of the halos.
  const cm = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < nHalo; i++) for (let d = 0; d < 6; d++) cm[d] += state[6 * i + d] / nHalo;
  for (let i = 0; i < n; i++) for (let d = 0; d < 6; d++) state[6 * i + d] -= cm[d];

  const picks = {
    mw: subset(...ranges.mw, 10000, rand),
    m31: subset(...ranges.m31, 12000, rand),
    m33: subset(...ranges.m33, 3000, rand),
    lmc: subset(...ranges.lmc, 2000, rand),
    mwStars: subset(...ranges.mwStars, 8000, rand),
    m31Stars: subset(...ranges.m31Stars, 8000, rand),
  };
  const order = ['mw', 'm31', 'm33', 'lmc', 'mwStars', 'm31Stars'] as const;
  const sim = new ParallelNBody(n);
  const c: Record<string, number[]> = { mw: obs.mw.pos.map((x, d) => x - cm[d]), m31: obs.m31.pos.map((x, d) => x - cm[d]) };
  const times: number[] = [];
  const frames: Float32Array[] = [];
  const seps: number[] = [];
  let tMerge: number | null = null;

  const capture = (t: number) => {
    c.mw = centre(state, ...ranges.mw, c.mw, 2);
    c.m31 = centre(state, ...ranges.m31, c.m31, 2);
    const sep = Math.hypot(c.m31[0] - c.mw[0], c.m31[1] - c.mw[1], c.m31[2] - c.mw[2]);
    seps.push(sep);
    // Milky Way halo centre at the origin in every frame (as in the observation layer).
    times.push(+t.toFixed(4));
    frames.push(frameOf(state, order.map((k) => picks[k]), c.mw));
  };

  const t0 = performance.now();
  capture(0);
  const every = Math.round(STEPS / FRAMES);
  for (let k = 1; k <= STEPS; k++) {
    await sim.step(state, masses, DT, THETA, EPS);
    if (k % 20 === 0) {
      c.mw = centre(state, ...ranges.mw, c.mw, 4);
      c.m31 = centre(state, ...ranges.m31, c.m31, 4);
      const sep = Math.hypot(c.m31[0] - c.mw[0], c.m31[1] - c.mw[1], c.m31[2] - c.mw[2]);
      if (tMerge === null && sep < 20) tMerge = k * DT;
      if (tMerge !== null && sep > 60) tMerge = null;
    }
    if (k % every === 0 || k === STEPS) {
      capture(k * DT);
      log(`t ${(k * DT).toFixed(2)} Gyr · MW–M31 ${seps[seps.length - 1].toFixed(0)} kpc · ${((performance.now() - t0) / 60000).toFixed(1)} min`);
    }
  }
  await sim.dispose();

  const header: BakeHeader = {
    version: 1,
    times,
    groups: order.map((k) => ({ name: k, count: picks[k].length })),
    half: 1200,
    meta: {
      units: 'kpc, Gyr; Samanyolu halesinin merkezi orijinde',
      merged: tMerge === null ? 0 : 1,
      tMerge: tMerge ?? -1,
      separations: seps.map((s) => s.toFixed(0)).join(','),
      inputs: 'ölçümlerin merkez değerleri: M31 v_r −109,3, v_t 57 km/s (van der Marel 2019); kütleler src/config/localgroup.ts',
      method: 'Barnes–Hut N-cisim (θ 0,7, ε 2 kpc), dört canlı NFW hale; yıldız diskleri kütlesiz izleyici',
    },
  };
  const bytes = encodeBake(header, frames);
  writeFileSync(`${OUT}/${SMOKE ? 'smoke-' : ''}m31.bin`, bytes);
  log(`m31.bin: ${times.length} frames, ${(bytes.length / 1e6).toFixed(2)} MB, merged: ${tMerge === null ? 'no' : `yes at ${tMerge.toFixed(2)} Gyr`}`);
}

const which = process.argv[2];
if (!which || which === 'lmc') await bakeLmc();
if (!which || which === 'm31') await bakeM31();
