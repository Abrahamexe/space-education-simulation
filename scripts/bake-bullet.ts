/**
 * The Bullet Cluster collision as a gas-dynamics calculation, baked for the browser.
 *
 * A head-on collision is symmetric about its axis, so the gas is solved on a (x, R) grid: the Euler
 * equations (HLLC, second order, gamma = 5/3) in the pull of two moving dark-matter halos. Set-up after
 * Springel & Farrar 2007 (MNRAS 380, 911): NFW halos of 1.5e15 and 1.5e14 Msun, concentrations 2 and
 * 7.2, falling together from rest at infinity. The halos keep their shape (collisionless, no tides).
 *
 * Run: node scripts/bake-bullet.ts   →  public/data/universe/bullet.bin.gz (+ numbers on the console)
 * Units: Mpc, Gyr, 1e14 Msun.
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const G = 0.44985;
const KMS = 1 / 977.8; // Mpc/Gyr per km/s
const GAMMA = 5 / 3;
const GAS = 0.12;

interface Halo { m: number; r200: number; rs: number; core: number; beta: number }
const halo = (m: number, c: number, core: number): Halo => {
  const r200 = Math.cbrt((3 * m) / (4 * Math.PI * 200 * 1.36e-3 * 1e0)) ;
  return { m, r200, rs: r200 / c, core, beta: 0.67 };
};
const MAIN = halo(15, 2, Number(process.env.CM ?? 0.36));
const SUB = halo(1.5, 7.2, Number(process.env.CS ?? 0.032));

/** NFW mass inside r (cut at 1.5 r200, a softened centre). */
const nfw = (h: Halo, r: number) => {
  const m = (x: number) => Math.log(1 + x) - x / (1 + x);
  return (h.m * m(Math.min(r, 1.5 * h.r200) / h.rs)) / m(h.r200 / h.rs);
};
const pull = (h: Halo, r: number) => (G * nfw(h, r)) / (r * r + 1e-5);
/** Gas: a beta model holding GAS of the mass inside r200. */
const shape = (h: Halo, r: number) => (1 + (r / h.core) ** 2) ** (-1.5 * h.beta) * (1 + (r / h.r200) ** 2) ** -1;
function gasOf(h: Halo) {
  const n = 4000, dr = (3 * h.r200) / n;
  let m = 0;
  for (let i = 0; i < n; i++) { const r = (i + 0.5) * dr; if (r < h.r200) m += 4 * Math.PI * r * r * dr * shape(h, r); }
  const rho0 = (GAS * h.m) / m;
  // Hydrostatic pressure, from outside in.
  const p = new Float64Array(n + 1);
  for (let i = n - 1; i >= 0; i--) { const r = (i + 0.5) * dr; p[i] = p[i + 1] + rho0 * shape(h, r) * pull(h, r) * dr; }
  return { rho: (r: number) => rho0 * shape(h, r), p: (r: number) => { const x = Math.min(r / dr, n - 1.001), i = Math.floor(x); return p[i] + (p[i + 1] - p[i]) * (x - i); } };
}

// ---- Orbit of the two halos (rigid, interpenetrating; no drag) ----------------------------------
const START = 3.2;
let xm = 0, xs = 0, vm = 0, vs = 0;
{
  const mt = MAIN.m + SUB.m;
  const v = Math.sqrt((2 * G * mt) / START);
  xm = (-START * SUB.m) / mt; xs = (START * MAIN.m) / mt; vm = (v * SUB.m) / mt; vs = (-v * MAIN.m) / mt;
}
const force = (d: number) => {
  // Pull between two extended halos: each feels the other's mass inside the distance, softened.
  const a = Math.abs(d);
  return (Math.sign(d) * G * nfw(MAIN, a) * nfw(SUB, Math.max(a, 0.35))) / (a * a + 0.03);
};

// ---- Grid ----------------------------------------------------------------------------------------
const NX = Number(process.env.NX ?? 768), NR = NX / 4;
const X0 = -3.4, W = 6.8, H = W / NX;
const SX = NX + 4, SR = NR + 4, N = SX * SR;
const rho = new Float64Array(N), mx = new Float64Array(N), mr = new Float64Array(N), en = new Float64Array(N), dye = new Float64Array(N);
const U = [rho, mx, mr, en, dye];
const D = U.map(() => new Float64Array(N));
const id = (i: number, j: number) => (j + 2) * SX + i + 2;
{
  const a = gasOf(MAIN), b = gasOf(SUB);
  for (let j = 0; j < NR; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + 0.5) * H, r = (j + 0.5) * H, k = id(i, j);
    const ra = a.rho(Math.hypot(x - xm, r)), rb = b.rho(Math.hypot(x - xs, r));
    // The smaller halo's gas where it is the denser one's own.
    const p = a.p(Math.hypot(x - xm, r)) + b.p(Math.hypot(x - xs, r));
    rho[k] = ra + rb; mx[k] = ra * vm + rb * vs; mr[k] = 0; dye[k] = rb;
    en[k] = p / (GAMMA - 1) + (0.5 * mx[k] ** 2) / rho[k];
  }
}
function bounds() {
  for (const [q, u] of U.entries()) {
    const s = q === 2 ? -1 : 1;
    for (let i = 0; i < NX; i++) { for (let g = 1; g <= 2; g++) { u[id(i, -g)] = s * u[id(i, g - 1)]; u[id(i, NR - 1 + g)] = u[id(i, NR - 1)]; } }
    for (let j = -2; j < NR + 2; j++) for (let g = 1; g <= 2; g++) { u[id(-g, j)] = u[id(0, j)]; u[id(NX - 1 + g, j)] = u[id(NX - 1, j)]; }
  }
}
const mc = (a: number, b: number) => (a * b <= 0 ? 0 : Math.sign(a) * Math.min(2 * Math.abs(a), 2 * Math.abs(b), 0.5 * Math.abs(a + b)));
const LEN = Math.max(SX, SR);
const w = Array.from({ length: 5 }, () => new Float64Array(LEN)), sl = Array.from({ length: 5 }, () => new Float64Array(LEN)), fl = Array.from({ length: 5 }, () => new Float64Array(LEN));
/** Fluxes along one line of primitives w = (rho, un, ut, p, dye fraction); half a step in time ahead (Hancock). */
function sweep(n: number, dt: number) {
  for (let q = 0; q < 5; q++) for (let i = 1; i < n - 1; i++) sl[q][i] = 0.5 * mc(w[q][i] - w[q][i - 1], w[q][i + 1] - w[q][i]);
  const k = dt / H;
  const L = [0, 0, 0, 0, 0], R = [0, 0, 0, 0, 0];
  const side = (o: number[], i: number, s: number) => {
    const r = w[0][i], u = w[1][i], p = w[3][i], dr = sl[0][i], du = sl[1][i], dp = sl[3][i];
    o[0] = Math.max(1e-9, r + s * dr - k * (u * dr + r * du)); o[1] = u + s * du - k * (u * du + dp / r); o[2] = w[2][i] + s * sl[2][i] - k * u * sl[2][i];
    o[3] = Math.max(1e-10, p + s * dp - k * (u * dp + GAMMA * p * du)); o[4] = w[4][i] + s * sl[4][i] - k * u * sl[4][i];
  };
  for (let i = 1; i < n - 2; i++) {
    side(L, i, 1); side(R, i + 1, -1);
    const cl = Math.sqrt((GAMMA * L[3]) / L[0]), cr = Math.sqrt((GAMMA * R[3]) / R[0]);
    const sL = Math.min(L[1] - cl, R[1] - cr), sR = Math.max(L[1] + cl, R[1] + cr);
    const sM = (R[3] - L[3] + L[0] * L[1] * (sL - L[1]) - R[0] * R[1] * (sR - R[1])) / (L[0] * (sL - L[1]) - R[0] * (sR - R[1]));
    const left = sM >= 0, S = left ? L : R, s = left ? sL : sR;
    const E = S[3] / (GAMMA - 1) + 0.5 * S[0] * (S[1] * S[1] + S[2] * S[2]);
    const f0 = S[0] * S[1]; let a0 = f0, a1 = f0 * S[1] + S[3], a2 = f0 * S[2], a3 = (E + S[3]) * S[1];
    if (left ? sL < 0 : sR > 0) {
      const c = (S[0] * (s - S[1])) / (s - sM);
      a0 += s * (c - S[0]); a1 += s * (c * sM - S[0] * S[1]); a2 += s * (c * S[2] - S[0] * S[2]);
      a3 += s * (c * (E / S[0] + (sM - S[1]) * (sM + S[3] / (S[0] * (s - S[1])))) - E);
    }
    fl[0][i] = a0; fl[1][i] = a1; fl[2][i] = a2; fl[3][i] = a3; fl[4][i] = a0 * S[4];
  }
}
function load(k: number, i: number, turn: boolean) {
  const r = Math.max(rho[k], 1e-9), u = mx[k] / r, v = mr[k] / r;
  w[0][i] = r; w[1][i] = turn ? v : u; w[2][i] = turn ? u : v; w[3][i] = Math.max(1e-10, (GAMMA - 1) * (en[k] - 0.5 * r * (u * u + v * v))); w[4][i] = dye[k] / r;
}
function maxSpeed() {
  let s = 0;
  for (let j = 0; j < NR; j++) for (let i = 0; i < NX; i++) { const k = id(i, j), r = rho[k], u = mx[k] / r, v = mr[k] / r, p = Math.max(1e-10, (GAMMA - 1) * (en[k] - 0.5 * r * (u * u + v * v))); s = Math.max(s, Math.max(Math.abs(u), Math.abs(v)) + Math.sqrt((GAMMA * p) / r)); }
  return s;
}
function step(dt: number) {
  bounds(); for (const d of D) d.fill(0);
  const c = dt / H;
  for (let j = 0; j < NR; j++) {
    for (let i = 0; i < SX; i++) load((j + 2) * SX + i, i, false);
    sweep(SX, dt);
    for (let q = 0; q < 5; q++) for (let i = 2; i < NX + 2; i++) D[q][(j + 2) * SX + i] -= c * (fl[q][i] - fl[q][i - 1]);
  }
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < SR; j++) load(j * SX + i + 2, j, true);
    sweep(SR, dt);
    for (let j = 0; j < NR; j++) {
      const k = id(i, j), rm = j, rp = j + 1, rc = j + 0.5, a = j + 1, b = j + 2;
      const g = (q: number) => (c * (rp * fl[q][b] - rm * fl[q][a])) / rc;
      D[0][k] -= g(0); D[1][k] -= g(2); D[2][k] -= g(1) - (c * w[3][b]) / rc; D[3][k] -= g(3); D[4][k] -= g(4);
    }
  }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NX; i++) {
    const k = id(i, j), x = X0 + (i + 0.5) * H, r = (j + 0.5) * H;
    const a = Math.hypot(x - xm, r), b = Math.hypot(x - xs, r), ga = -pull(MAIN, a) / a, gb = -pull(SUB, b) / b;
    const gx = ga * (x - xm) + gb * (x - xs), gr = (ga + gb) * r, r0 = rho[k], m0 = mx[k], n0 = mr[k];
    for (let q = 0; q < 5; q++) U[q][k] += D[q][k];
    const rr = 0.5 * (r0 + rho[k]);
    en[k] += dt * (0.5 * (m0 + mx[k]) * gx + 0.5 * (n0 + mr[k]) * gr);
    mx[k] += dt * rr * gx; mr[k] += dt * rr * gr;
    if (rho[k] < 1e-9) rho[k] = 1e-9;
  }
}

// ---- Run -----------------------------------------------------------------------------------------
const FRAMES = 112, OX = 320, OR = 80, FROM = -0.3, TO = 0.42;
const VX0 = -2.4, VW = 4.8; // the baked window (Mpc), R up to VW / 4
const out = new Uint8Array(FRAMES * OX * OR * 2);
const track: number[][] = [];
let t = 0, f = 0, tc = NaN;
{ // time of the passage, from the orbit alone
  let a = xm, b = xs, p = vm, q = vs, s = 0; const h = 1e-4;
  while (b > a) { const F = force(b - a); p += (h * F) / MAIN.m; q -= (h * F) / SUB.m; a += h * p; b += h * q; s += h; }
  tc = s; console.log('passage after', tc.toFixed(3), 'Gyr; speed', ((q - p) / KMS).toFixed(0), 'km/s');
}
const T_KEV = 1 / (KMS * KMS) * 1.0364e-5 * 0.6 / 1; // p/rho in (km/s)^2 → keV with mu = 0.6
const lg = (v: number, a: number, b: number) => Math.round(255 * Math.min(1, Math.max(0, (Math.log10(v) - a) / (b - a))));
/** Encodings: log10 rho in [-3.2, 1.2] (1e14 Msun/Mpc^3), log10 kT in [0, 1.8] (keV). */
function snap() {
  const s = VW / OX / H;
  for (let j = 0; j < OR; j++) for (let i = 0; i < OX; i++) {
    const gx = (VX0 - X0) / H + (i + 0.5) * s - 0.5, gr = (j + 0.5) * s - 0.5, i0 = Math.floor(gx), j0 = Math.floor(gr), a = gx - i0, b = gr - j0;
    let r = 0, e = 0; for (const [di, dj, q] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) { const k = id(i0 + di, j0 + dj); r += q * rho[k]; e += q * (GAMMA - 1) * (en[k] - (0.5 * (mx[k] ** 2 + mr[k] ** 2)) / rho[k]); }
    const o = 2 * ((f * OR + j) * OX + i); out[o] = lg(r, -3.2, 1.2); out[o + 1] = lg(Math.max((e / r) * T_KEV, 1e-3), 0, 1.8);
  }
  // Peak of the smaller cluster's own gas (seen from the side, X-ray weighted).
  let px = 0, pw = 0; for (let j = 0; j < NR; j++) for (let i = 0; i < NX; i++) { const k = id(i, j), y = dye[k] / rho[k]; if (y > 0.6) { const q = rho[k] ** 4 * (j + 0.5); px += q * (X0 + (i + 0.5) * H); pw += q; } }
  track.push([+(t - tc).toFixed(4), +xm.toFixed(4), +xs.toFixed(4), pw ? +(px / pw).toFixed(4) : NaN]);
}
const t0 = Date.now(); let n = 0;
while (f < FRAMES) {
  const next = tc + FROM + (f * (TO - FROM)) / (FRAMES - 1);
  let dt = (0.32 * H) / maxSpeed(); let hit = false; if (t + dt >= next) { dt = next - t; hit = true; }
  const F = force(xs - xm); vm += (dt * F) / MAIN.m; vs -= (dt * F) / SUB.m; xm += dt * vm; xs += dt * vs;
  step(dt); t += dt; n++;
  if (hit) { snap(); f++; if (f % 28 === 0) console.log(f, 'steps', n, ((Date.now() - t0) / 1000).toFixed(0) + 's', track.at(-1)); }
}
const head = Buffer.from(JSON.stringify({ frames: FRAMES, nx: OX, nr: OR, x0: VX0, width: VW, rho: [-3.2, 1.2], kT: [0, 1.8], halos: [MAIN, SUB].map((h) => ({ m: h.m, rs: +h.rs.toFixed(3), r200: +h.r200.toFixed(3) })), track }));
const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
const gz = gzipSync(Buffer.concat([len, head, Buffer.from(out)]), { level: 9 });
writeFileSync(process.env.OUT ?? new URL('../public/data/universe/bullet.bin.gz', import.meta.url), gz);
console.log((gz.length / 1e6).toFixed(2), 'MB; r200', MAIN.r200.toFixed(2), SUB.r200.toFixed(2));
