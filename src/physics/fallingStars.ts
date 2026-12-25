/**
 * Stars in the pull of the Local Group's four galaxies on the way through one future (localGroupFutures.ts): each
 * galaxy a dark halo, a disc and a bulge that keep their shape until they merge. The same sums run on the graphics
 * card for half a million stars (shaders/futures/common.glsl); here for the Sun and for the tests.
 * Galactocentric axes, kpc and Myr.
 */
import { G, KMS, SUN, skyFrame, type Future, type V3 } from './localGroupFutures.ts';

/** One step of the stars (Myr). */
export const DT = 2;
/** From G in kpc (km/s)² / M☉ to kpc³ / Myr² / M☉. */
const GMYR = (G * KMS * KMS) / 1e6;

/**
 * Discs and bulges: masses (M☉) and Miyamoto–Nagai lengths of the discs, bulge mass and radius, then for the picture
 * the discs' scale length, outer edge and thickness. Milky Way: Bland-Hawthorn & Gerhard 2016; Andromeda: Tamm et al. 2012;
 * Triangulum: Corbelli et al. 2014; the Cloud: van der Marel & Kallivayalil 2014 (rounded).
 */
export const BODIES = [
  { disc: 5e10, a: 3, b: 0.3, bulge: 1.3e10, rb: 0.6, scale: 3.6, edge: 19, thick: 0.28 },
  { disc: 9e10, a: 5.2, b: 0.4, bulge: 3.4e10, rb: 0.8, scale: 5.6, edge: 27, thick: 0.32 },
  { disc: 0.7e10, a: 1.9, b: 0.25, bulge: 0.02e10, rb: 0.3, scale: 2, edge: 9, thick: 0.25 },
  { disc: 0.35e10, a: 1.6, b: 0.5, bulge: 0.01e10, rb: 0.4, scale: 1.5, edge: 6, thick: 0.45 },
];

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const DEG = Math.PI / 180;

/**
 * How a disc lies, from its look on the sky: `pa` of its long axis (degrees east of north), its tilt, and which end of
 * the short axis is nearer. The spin axis by the right hand: `recedes` is the end of the long axis going away from us.
 */
function spinOf(ra: number, dec: number, pa: number, inc: number, near: number, recedes: number): V3 {
  const f = skyFrame(ra, dec);
  const at = (deg: number) => f.east.map((e, i) => e * Math.sin(deg * DEG) + f.north[i] * Math.cos(deg * DEG)) as V3;
  const side = at(near);
  // In the disc along its short axis, towards the near side.
  const short = side.map((s, i) => s * Math.cos(inc * DEG) - f.out[i] * Math.sin(inc * DEG)) as V3;
  const n = unit(cross(at(pa), short));
  // Turning by the right hand round n, the receding end must move away.
  return dot(cross(n, at(recedes)), f.out) > 0 ? n : (n.map((x) => -x) as V3);
}
/** The Milky Way turns clockwise seen from its north. */
export const SPINS: V3[] = [[0, 0, -1], spinOf(10.6847, 41.2688, 37.7, 77.5, -52.3, 37.7), spinOf(23.4621, 30.6599, 22, 54, -68, 202), spinOf(78.76, -69.19, 139, 34, 49, 319)];

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A galaxy's place at a time (Gyr): a cubic through four points, since stars feel its bends. */
export function placeAt(f: Future, k: number, t: number): V3 {
  const p = f.paths[k];
  const n = p.length / 3;
  const x = Math.min(Math.max(t / f.step, 0), n - 1.001);
  const i = Math.floor(x);
  const u = x - i;
  const at = (j: number, c: number) => p[Math.min(Math.max(j, 0), n - 1) * 3 + c];
  return [0, 1, 2].map((q) => {
    const [a, b, d, e] = [at(i - 1, q), at(i, q), at(i + 1, q), at(i + 2, q)];
    return b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)));
  }) as V3;
}

export interface Body {
  c: V3;
  v: V3;
  /** G·M/m(c), scale radius, virial radius, G·M of the bulge. */
  halo: [number, number, number, number];
  /** G·M, a, b, the bulge's radius. */
  disc: [number, number, number, number];
  /** What its own path asks for beyond the others' pull at its centre. */
  fix: V3;
  /** How much that counts for the stars near it: its mass, in the Milky Way's, less what has been stripped. */
  hold: number;
  /** How far out (kpc) its stars go along with its centre: less while another galaxy tears at it. */
  reach: number;
}

/** One galaxy's pull at a place, added to `out`. */
export function pull(b: Body, n: V3, x: V3, out: V3, soft = 0.02): V3 {
  const d: V3 = [x[0] - b.c[0], x[1] - b.c[1], x[2] - b.c[2]];
  const r2 = dot(d, d) + soft;
  const r = Math.sqrt(r2);
  const q = Math.min(r, b.halo[2]) / b.halo[1];
  const z = dot(d, n);
  const B = Math.hypot(z, b.disc[2]);
  const A = b.disc[1] + B;
  const D = b.disc[0] / (r2 - soft - z * z + A * A + (soft > 1 ? soft : 0)) ** 1.5;
  const m = -(b.halo[0] * (Math.log(1 + q) - q / (1 + q))) / (r2 * r) - b.halo[3] / (r * (r + b.disc[3]) ** 2) - D;
  const l = -D * (-z + (z * A) / B);
  for (let i = 0; i < 3; i++) out[i] += d[i] * m + n[i] * l;
  return out;
}

/** The carrying ends well before the other galaxy: reaching across it, it would sling stars out of both. */
const reachOf = (c: V3[]) => Math.min(90, Math.max(8, 0.4 * Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1], c[0][2] - c[1][2])));
/** The four galaxies as they are at a time (Gyr) of a future. */
export function bodiesAt(f: Future, t: number): Body[] {
  const at = (q: number) => {
    const p = BODIES.map((_, k) => placeAt(f, k, q));
    // Once they have met for good, their centres sink into one (faster than the friction formula would take them).
    const u = f.merged === null ? 0 : smooth(q, f.merged + 0.1, f.merged + 0.7);
    if (u > 0) {
      const [m0, m1] = [f.draw.halos[0].mass, f.draw.halos[1].mass];
      const mid = p[0].map((x, i) => (x * m0 + p[1][i] * m1) / (m0 + m1));
      for (const k of [0, 1]) p[k] = p[k].map((x, i) => x + (mid[i] - x) * u) as V3;
    }
    return p;
  };
  const c = at(t);
  const [t0, t1] = [Math.max(0, t - 0.005), t + 0.005];
  const [c0, c1] = [at(t0), at(t1)];
  const out = BODIES.map((b, k): Body => {
    const [p, q] = [c0[k], c1[k]];
    const h = f.draw.halos[k];
    const j = f.joined[k];
    // How far its disc has turned into a round swarm.
    const puff = k < 2 ? (f.merged === null ? 0 : smooth(t, f.merged - 0.1, f.merged + 0.7)) : j === null ? 0 : smooth(t, j, j + 0.8);
    // A small galaxy is stripped on its way in: what it brings is spread through the large one, and its own pull fades.
    const near = Math.min(...[0, 1].map((i) => Math.hypot(c[k][0] - c[i][0], c[k][1] - c[i][1], c[k][2] - c[i][2])));
    const own = k > 1 ? (1 - puff) * (0.04 + 0.96 * smooth(near, 12, k === 2 ? 110 : 55)) : 1;
    return {
      c: c[k],
      v: p.map((x, i) => (q[i] - x) / ((t1 - t0) * 1000)) as V3,
      halo: [GMYR * h.norm * own, h.rs, h.r200, GMYR * b.bulge * own],
      disc: [GMYR * b.disc * own, b.a + (0.6 - b.a) * puff, b.b + (3.2 - b.b) * puff, b.rb],
      fix: [0, 0, 0],
      hold: (h.mass / 1e12) * own * own,
      reach: k < 2 ? reachOf(c) : 10,
    };
  });
  const s = 0.02;
  const m = Math.min(Math.max(t, s), (f.gap.length - 1) * f.step - s);
  const [before, mid, after] = [at(m - s), at(m), at(m + s)];
  out.forEach((b, k) => {
    const [p, q, r] = [before[k], mid[k], after[k]];
    const others: V3 = [0, 0, 0];
    out.forEach((o, j) => j !== k && pull(o, SPINS[j], b.c, others, 10));
    b.fix = [0, 1, 2].map((i) => (p[i] - 2 * q[i] + r[i]) / (s * 1000) ** 2 - others[i]) as V3;
  });
  return out;
}

/** The pull of all four, and with it what carries a galaxy's stars along with its centre. */
export function field(b: Body[], x: V3): V3 {
  const out: V3 = [0, 0, 0];
  const f: V3 = [0, 0, 0];
  let s = 0;
  for (let k = 0; k < 4; k++) {
    pull(b[k], SPINS[k], x, out);
    const q = ((x[0] - b[k].c[0]) ** 2 + (x[1] - b[k].c[1]) ** 2 + (x[2] - b[k].c[2]) ** 2) / b[k].reach ** 2;
    // Between two galaxies a star goes with the nearer; far from all of them it goes alone.
    const w = b[k].hold / (1 + q * q) / (0.02 + q);
    for (let i = 0; i < 3; i++) f[i] += b[k].fix[i] * w;
    s += w;
  }
  const g = Math.min(1, s * 0.8) / Math.max(s, 1e-9);
  return [out[0] + f[0] * g, out[1] + f[1] * g, out[2] + f[2] * g];
}

/** One star's step: half a way, the pull there (the bodies at the middle of the step), the other half. */
export function step(b: Body[], x: V3, v: V3, dt = DT): void {
  for (let i = 0; i < 3; i++) x[i] += (v[i] * dt) / 2;
  const a = field(b, x);
  for (let i = 0; i < 3; i++) (v[i] += a[i] * dt), (x[i] += (v[i] * dt) / 2);
}

/** A star on a round path in a galaxy's disc today. */
export function discStar(b: Body[], k: number, r: number, angle: number): { x: V3; v: V3 } {
  const n = SPINS[k];
  const e: V3 = k ? unit(cross([0, 1, 0], n)) : [1, 0, 0];
  const f = cross(n, e);
  const er = e.map((q, i) => q * Math.cos(angle) + f[i] * Math.sin(angle)) as V3;
  const x = er.map((q, i) => b[k].c[i] + q * r) as V3;
  const vc = Math.sqrt(-dot(pull(b[k], n, x, [0, 0, 0]), er) * r);
  const et = cross(n, er);
  return { x, v: et.map((q, i) => b[k].v[i] + q * vc) as V3 };
}

/** The Sun's way through a future: its place at every step (x, y, z). */
export function sunPath(f: Future): Float32Array {
  const n = Math.round(((f.gap.length - 1) * f.step * 1000) / DT) + 1;
  const out = new Float32Array(n * 3);
  const now = bodiesAt(f, 0);
  const { x, v } = discStar(now, 0, SUN.d, Math.PI);
  // Its own small motions besides: inward, ahead, and to the north.
  const own: V3 = [SUN.v[0], 12, SUN.v[2]];
  for (let i = 0; i < 3; i++) v[i] += (own[i] * KMS) / 1000;
  for (let i = 0; i < n; i++) {
    out.set(x, i * 3);
    step(bodiesAt(f, ((i + 0.5) * DT) / 1000), x, v);
  }
  return out;
}
