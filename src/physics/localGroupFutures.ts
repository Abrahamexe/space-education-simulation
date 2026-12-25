/**
 * The Local Group's four heaviest galaxies on their way through the next ten billion years, as in Sawala et al. 2025
 * (Nature Astronomy, arXiv 2408.00064): places and motions as measured, haloes as NFW profiles,
 * and dynamical friction by Chandrasekhar's formula. Every measured value carries its error; one draw from all of
 * them is one possible future.
 *
 * Galactocentric axes: x from the Sun towards the centre, y along the Galaxy's rotation, z to its north pole. kpc, km/s, Gyr, M☉.
 */
export const G = 4.30092e-6;
/** One km/s in kpc a Gyr. */
export const KMS = 1.02271;
/** Closer than this (kpc) two galaxies are bound to become one. */
const SOFT = 20;
const CORE = 4;
const DEG = Math.PI / 180;

export type V3 = [number, number, number];
export const GALAXIES = ['mw', 'm31', 'm33', 'lmc'] as const;
export type GalaxyId = (typeof GALAXIES)[number];

/** [value, 1σ]: Sawala et al. 2025, Extended Data Table 1. */
export const MEASURED = {
  mw: { mass: [100e10, 20e10], c: [10, 2] },
  m31: { mass: [130e10, 40e10], c: [10, 2], mu: [24.407, 0.032], pmRa: [48.9, 10.5], pmDec: [-36.9, 8.1], v: [-301, 1], ra: 10.6847, dec: 41.2688 },
  m33: { mass: [30e10, 10e10], c: [10, 2], mu: [24.67, 0.07], pmRa: [31, 19], pmDec: [-29, 16], v: [-179.2, 1.8], ra: 23.4621, dec: 30.6599 },
  lmc: { mass: [15e10, 5e10], c: [10, 2], mu: [18.477, 0.026], pmRa: [1910, 20], pmDec: [229, 47], v: [262.2, 3.4], ra: 78.76, dec: -69.19 },
} as const;
/** The Sun: its distance from the centre and its motion (same source). */
export const SUN = { d: 8.122, v: [12.9, 245.6, 7.78] as V3 };

// ICRS → Galactic (the north pole at 192.85948°, 27.12825°).
const GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];
/** A direction in ICRS axes turned into the Galaxy's. */
export const toGalactic = (v: V3): V3 => GAL.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V3;

/** Unit vectors at a place of the sky, in the Galaxy's axes: outward, east, north. */
export function skyFrame(raDeg: number, decDeg: number): { out: V3; east: V3; north: V3 } {
  const [a, d] = [raDeg * DEG, decDeg * DEG];
  const [ca, sa, cd, sd] = [Math.cos(a), Math.sin(a), Math.cos(d), Math.sin(d)];
  return { out: toGalactic([ca * cd, sa * cd, sd]), east: toGalactic([-sa, ca, 0]), north: toGalactic([-ca * sd, -sa * sd, cd]) };
}

export interface Halo {
  mass: number;
  c: number;
  /** Scale radius and virial radius (kpc). */
  rs: number;
  r200: number;
  /** M/m(c): from the mass to the profile. */
  norm: number;
  /** The dark matter's own spread of speeds (km/s). */
  sigma: number;
}

export interface Draw {
  halos: Halo[];
  pos: V3[];
  vel: V3[];
}

/** Critical density for H0 = 67.7 (M☉/kpc³). */
const RHO_C = (3 * (67.7 / 1000) ** 2) / (8 * Math.PI * G);
const shape = (x: number) => Math.log(1 + x) - x / (1 + x);

export function halo(mass: number, c: number): Halo {
  const r200 = Math.cbrt((3 * mass) / (800 * Math.PI * RHO_C));
  const rs = r200 / c;
  const vmax = Math.sqrt((0.2162 * G * mass) / shape(c) / rs);
  return { mass, c, rs, r200, norm: mass / shape(c), sigma: vmax / Math.SQRT2 };
}

/** One draw: `gauss` gives standard deviations (0: the measured values themselves). Cut at 2σ, as in the source. */
export function draw(gauss: () => number): Draw {
  const pick = ([m, s]: readonly [number, number]) => m + s * Math.max(-2, Math.min(2, gauss()));
  const halos: Halo[] = [];
  const pos: V3[] = [];
  const vel: V3[] = [];
  for (const id of GALAXIES) {
    const g = MEASURED[id];
    halos.push(halo(pick(g.mass), pick(g.c)));
    if (!('ra' in g)) {
      pos.push([0, 0, 0]);
      vel.push([0, 0, 0]);
      continue;
    }
    const d = 10 ** ((pick(g.mu) - 10) / 5);
    const k = (4.74047 * d) / 1000;
    const [e, n, v] = [k * pick(g.pmRa), k * pick(g.pmDec), pick(g.v)];
    const f = skyFrame(g.ra, g.dec);
    pos.push(f.out.map((o, i) => o * d - (i === 0 ? SUN.d : 0)) as V3);
    vel.push(f.out.map((o, i) => o * v + f.east[i] * e + f.north[i] * n + SUN.v[i]) as V3);
  }
  // From the common centre of mass, at rest.
  const m = halos.reduce((a, h) => a + h.mass, 0);
  for (const list of [pos, vel]) {
    const mid = [0, 1, 2].map((i) => list.reduce((a, p, j) => a + p[i] * halos[j].mass, 0) / m);
    for (const p of list) for (let i = 0; i < 3; i++) p[i] -= mid[i];
  }
  return { halos, pos, vel };
}

const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
};

export interface Future {
  draw: Draw;
  /** Gyr between two points of the paths. */
  step: number;
  /** For each galaxy x, y, z at each point. */
  paths: Float32Array[];
  /** The Milky Way to Andromeda (kpc) at each point. */
  gap: Float32Array;
  /** Gyr from which the two stay within 20 kpc: one galaxy from there (null: they do not come so close in this time). */
  merged: number | null;
  /** The same for each small galaxy and the large one it falls into. */
  joined: (number | null)[];
}

/** What Chandrasekhar's formula makes of a speed: erf X − 2X e^(−X²)/√π, over X³ (finite at rest). */
const slowing = (X: number) => (X < 0.05 ? 4 / (3 * Math.sqrt(Math.PI)) : (erf(X) - ((2 * X) / Math.sqrt(Math.PI)) * Math.exp(-X * X)) / X ** 3);

/** The Coulomb logarithm of a body of a given scale radius at a distance (Jethwa et al. 2016, as in the source). */
const coulomb = (r: number, rs: number) => Math.max(0, Math.log(r / (rs < 8 ? 0.45 * rs : 2.2 * rs - 14)));

/** Follows a draw for `gyr`; `every`: Gyr between the points kept. */
export function follow(d: Draw, gyr = 10, every = 0.01): Future {
  const n = GALAXIES.length;
  const x = d.pos.map((p) => [...p] as V3);
  const v = d.vel.map((p) => p.map((q) => q * KMS) as V3);
  const a = x.map(() => [0, 0, 0] as V3);
  const g = G * KMS * KMS;
  const h = [...d.halos];
  /** A small galaxy that has come within 20 kpc of a large one is part of it from then on. */
  const into: (number | null)[] = [null, null, null, null];
  const joined: (number | null)[] = [null, null, null, null];
  const force = () => {
    for (const q of a) q[0] = q[1] = q[2] = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (into[i] !== null || into[j] !== null) continue;
        const r = [x[j][0] - x[i][0], x[j][1] - x[i][1], x[j][2] - x[i][2]];
        const rr = Math.hypot(r[0], r[1], r[2]);
        // Inside each other's halo only what lies nearer the centre pulls (the source softens the whole mass by 20 kpc instead).
        const inside = (k: Halo) => (k.norm * shape(Math.min(rr, k.r200) / k.rs)) / k.mass;
        const pull = ((g * (inside(h[i]) + inside(h[j]))) / 2) / (rr * rr + CORE * CORE) ** 1.5;
        const u = [v[j][0] - v[i][0], v[j][1] - v[i][1], v[j][2] - v[i][2]];
        const s = Math.hypot(u[0], u[1], u[2]);
        // The lighter is slowed in the heavier's halo, and gives it the motion it loses.
        const drag = (host: Halo, body: Halo) => {
          if (rr > host.r200) return 0;
          const q = Math.max(rr, 3) / host.rs;
          const rho = host.norm / (4 * Math.PI * host.rs ** 3 * q * (1 + q) ** 2);
          const w = Math.SQRT2 * host.sigma * KMS;
          // Once inside each other the formula no longer holds: a steady settling is kept up in its place.
          const log = Math.max(coulomb(rr, body.rs), rr < 40 ? 0.35 : 0);
          return ((4 * Math.PI * g * g * body.mass * body.mass * rho * log) / w ** 3 / Math.sqrt(1 + body.mass / host.mass)) * slowing(s / w);
        };
        const f = h[j].mass > h[i].mass ? drag(h[j], h[i]) : drag(h[i], h[j]);
        for (let k = 0; k < 3; k++) {
          a[i][k] += pull * h[j].mass * r[k] + (f * u[k]) / h[i].mass;
          a[j][k] -= pull * h[i].mass * r[k] + (f * u[k]) / h[j].mass;
        }
      }
  };
  /** A small one close to a large one: their masses and momenta together. */
  const join = (t: number) => {
    for (let j = 2; j < n; j++) {
      if (into[j] !== null) continue;
      for (let i = 0; i < 2; i++) {
        if (Math.hypot(x[j][0] - x[i][0], x[j][1] - x[i][1], x[j][2] - x[i][2]) > SOFT) continue;
        const m = h[i].mass + h[j].mass;
        for (let k = 0; k < 3; k++) v[i][k] = (v[i][k] * h[i].mass + v[j][k] * h[j].mass) / m;
        h[i] = halo(m, h[i].c);
        into[j] = i;
        joined[j] = t;
        force();
        break;
      }
    }
  };
  const count = Math.round(gyr / every) + 1;
  const paths = x.map(() => new Float32Array(count * 3));
  const gap = new Float32Array(count);
  const sub = 5;
  const dt = every / sub;
  force();
  for (let t = 0; t < count; t++) {
    for (let i = 0; i < n; i++) paths[i].set(x[i], t * 3);
    gap[t] = Math.hypot(x[0][0] - x[1][0], x[0][1] - x[1][1], x[0][2] - x[1][2]);
    for (let q = 0; q < sub; q++) {
      for (let i = 0; i < n; i++) {
        const host = into[i];
        // What has joined settles onto its host.
        if (host !== null) for (let k = 0; k < 3; k++) x[i][k] = x[host][k] + (x[i][k] - x[host][k]) * Math.exp(-dt / 0.15) + v[host][k] * dt;
        else for (let k = 0; k < 3; k++) (v[i][k] += (a[i][k] * dt) / 2), (x[i][k] += v[i][k] * dt);
      }
      force();
      for (let i = 0; i < n; i++) if (into[i] === null) for (let k = 0; k < 3; k++) v[i][k] += (a[i][k] * dt) / 2;
    }
    join((t + 1) * every);
  }
  // Within 20 kpc: they are bound to become one, as in the source.
  // Time counts from when they stay so: after a head-on first passage they still fly apart for a while.
  let at = gap.some((r) => r < SOFT) ? count - 1 : -1;
  while (at > 0 && gap[at - 1] < SOFT) at--;
  return { draw: d, step: every, paths, gap, merged: at < 0 ? null : at * every, joined };
}

/** Normal deviates from a seed: the same seed, the same future. */
export function gaussFrom(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
}
