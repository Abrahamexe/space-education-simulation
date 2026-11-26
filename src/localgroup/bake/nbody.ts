import { nfwMass, rhoS, rs, type Nfw } from '../physics/potential.ts';
import { G_KPC, KMS_TO_KPC_PER_GYR } from '../physics/units.ts';

/**
 * Collisionless N-body for the Local Group bakes (Node, offline): NFW halo sampling with isotropic
 * Jeans velocities and a Barnes–Hut tree (monopole, Plummer softening). Units kpc, kpc/Gyr, Msun.
 */

const G = G_KPC * KMS_TO_KPC_PER_GYR ** 2;

export interface SampleOptions {
  /** Outer truncation radius (kpc). */
  rMax: number;
  /** Extra enclosed mass at r (e.g. a spherical stand-in for a disc), used for the velocities only. */
  extraMass?: (r: number) => number;
}

/**
 * n particles of a truncated NFW halo as [x, y, z, vx, vy, vz] × n (kpc, kpc/Gyr): radii by
 * inverse mass profile, isotropic Gaussian velocities from the Jeans equation, capped below the
 * local escape speed.
 */
export function sampleNfw(h: Nfw, n: number, rand: () => number, o: SampleOptions): Float64Array {
  const s = rs(h);
  const NG = 2000;
  const lr0 = Math.log(1e-3 * s);
  const lr1 = Math.log(o.rMax);
  const r = new Float64Array(NG);
  const M = new Float64Array(NG);
  const rho = new Float64Array(NG);
  const ext = o.extraMass ?? (() => 0);
  for (let i = 0; i < NG; i++) {
    r[i] = Math.exp(lr0 + ((lr1 - lr0) * i) / (NG - 1));
    M[i] = nfwMass(h, r[i]);
    const x = r[i] / s;
    rho[i] = rhoS(h) / (x * (1 + x) ** 2);
  }
  const mTot = M[NG - 1];
  // sigma_r^2 rho = ∫_r^rMax rho G M_tot(r') / r'^2 dr'  (trapezoid in r, inward).
  const sig2 = new Float64Array(NG);
  const phi = new Float64Array(NG);
  let acc = 0;
  phi[NG - 1] = (-G * (mTot + ext(o.rMax))) / o.rMax;
  for (let i = NG - 2; i >= 0; i--) {
    const f = (k: number) => (G * (M[k] + ext(r[k]))) / (r[k] * r[k]);
    const dr = r[i + 1] - r[i];
    acc += 0.5 * (rho[i] * f(i) + rho[i + 1] * f(i + 1)) * dr;
    sig2[i] = acc / rho[i];
    phi[i] = phi[i + 1] - 0.5 * (f(i) + f(i + 1)) * dr;
  }
  const at = (arr: Float64Array, rr: number) => {
    const t = ((Math.log(Math.max(rr, r[0])) - lr0) / (lr1 - lr0)) * (NG - 1);
    const i = Math.min(NG - 2, Math.max(0, Math.floor(t)));
    const w = Math.min(1, Math.max(0, t - i));
    return arr[i] * (1 - w) + arr[i + 1] * w;
  };
  const invM = (u: number) => {
    const target = u * mTot;
    let lo = 0;
    let hi = NG - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (M[mid] < target) lo = mid;
      else hi = mid;
    }
    const w = (target - M[lo]) / Math.max(1e-30, M[hi] - M[lo]);
    return Math.exp(Math.log(r[lo]) * (1 - w) + Math.log(r[hi]) * w);
  };
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

  const out = new Float64Array(6 * n);
  for (let p = 0; p < n; p++) {
    const rr = invM((p + rand()) / n);
    const cz = 2 * rand() - 1;
    const ph = 2 * Math.PI * rand();
    const sz = Math.sqrt(1 - cz * cz);
    out[6 * p] = rr * sz * Math.cos(ph);
    out[6 * p + 1] = rr * sz * Math.sin(ph);
    out[6 * p + 2] = rr * cz;
    const sg = Math.sqrt(Math.max(0, at(sig2, rr)));
    const vmax = 0.95 * Math.sqrt(-2 * at(phi, rr));
    let vx: number, vy: number, vz: number;
    do {
      vx = sg * gauss();
      vy = sg * gauss();
      vz = sg * gauss();
    } while (vx * vx + vy * vy + vz * vz > vmax * vmax);
    out[6 * p + 3] = vx;
    out[6 * p + 4] = vy;
    out[6 * p + 5] = vz;
  }
  return out;
}

// ---- Barnes–Hut tree ---------------------------------------------------------------------------

/** Buffers of a tree, allocatable as SharedArrayBuffers so worker threads can walk the same tree. */
export interface TreeBuffers {
  cap: number;
  /** child (8 per node, Int32), body (Int32), then cx cy cz hw nm mx my mz (Float64), order (Uint32). */
  child: ArrayBuffer | SharedArrayBuffer;
  body: ArrayBuffer | SharedArrayBuffer;
  geo: ArrayBuffer | SharedArrayBuffer;
  order: ArrayBuffer | SharedArrayBuffer;
  nOrder: number;
}

export class Tree {
  readonly cap: number;
  readonly child: Int32Array;
  readonly body: Int32Array;
  readonly cx: Float64Array; readonly cy: Float64Array; readonly cz: Float64Array; readonly hw: Float64Array;
  readonly nm: Float64Array; readonly mx: Float64Array; readonly my: Float64Array; readonly mz: Float64Array;
  readonly order: Uint32Array;
  readonly buffers: TreeBuffers;
  nodes = 0;
  private stack = new Int32Array(512);

  /** cap: max nodes; nOrder: max particles. Pass existing buffers to view another thread's tree. */
  constructor(cap: number, nOrder: number, shared = false, buffers?: TreeBuffers) {
    const B = shared ? SharedArrayBuffer : ArrayBuffer;
    const b: TreeBuffers = buffers ?? {
      cap,
      nOrder,
      child: new B(8 * cap * 4),
      body: new B(cap * 4),
      geo: new B(8 * cap * 8),
      order: new B(nOrder * 4),
    };
    this.buffers = b;
    this.cap = b.cap;
    this.child = new Int32Array(b.child);
    this.body = new Int32Array(b.body);
    const g = (k: number) => new Float64Array(b.geo, k * b.cap * 8, b.cap);
    [this.cx, this.cy, this.cz, this.hw, this.nm, this.mx, this.my, this.mz] = [0, 1, 2, 3, 4, 5, 6, 7].map(g) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array];
    this.order = new Uint32Array(b.order);
  }

  /** Builds the tree over particles with mass > 0 and a Morton-ordered list of all n particles. */
  build(pos: Float64Array, mass: Float64Array, n: number): boolean {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) {
      lo[d] = Math.min(lo[d], pos[3 * i + d]);
      hi[d] = Math.max(hi[d], pos[3 * i + d]);
    }
    mortonOrder(pos, n, lo, hi, this.order);
    const { child, body, cx, cy, cz, hw, nm, mx, my, mz } = this;
    this.nodes = 1;
    child.fill(-1, 0, 8);
    body[0] = -1;
    cx[0] = 0.5 * (lo[0] + hi[0]); cy[0] = 0.5 * (lo[1] + hi[1]); cz[0] = 0.5 * (lo[2] + hi[2]);
    hw[0] = 0.5 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.0001 + 1e-6;
    const makeChild = (p: number, oct: number): number => {
      const c = this.nodes++;
      if (c >= this.cap) throw new Error('tree overflow');
      child.fill(-1, 8 * c, 8 * c + 8);
      body[c] = -1;
      const h = hw[p] / 2;
      hw[c] = h;
      cx[c] = cx[p] + (oct & 1 ? h : -h);
      cy[c] = cy[p] + (oct & 2 ? h : -h);
      cz[c] = cz[p] + (oct & 4 ? h : -h);
      child[8 * p + oct] = c;
      return c;
    };
    const octant = (nd: number, i: number) => (pos[3 * i] > cx[nd] ? 1 : 0) | (pos[3 * i + 1] > cy[nd] ? 2 : 0) | (pos[3 * i + 2] > cz[nd] ? 4 : 0);
    // body: -1 empty, >= 0 leaf holding one particle, -2 internal.
    let any = false;
    for (let q = 0; q < n; q++) {
      const i = this.order[q];
      if (!(mass[i] > 0)) continue;
      any = true;
      let nd = 0;
      for (;;) {
        if (nd === 0 && this.nodes === 1 && body[0] === -1) {
          body[0] = i;
          break;
        }
        if (body[nd] >= 0) {
          const j = body[nd];
          if (hw[nd] < 1e-5) break; // coincident with j: i is dropped from the tree (negligible)
          body[nd] = -2;
          body[makeChild(nd, octant(nd, j))] = j;
        }
        if (body[nd] === -1) body[nd] = -2;
        const o = octant(nd, i);
        const c = child[8 * nd + o];
        if (c === -1) {
          body[makeChild(nd, o)] = i;
          break;
        }
        nd = c;
      }
    }
    // Masses and centres of mass, children before parents (children have larger indices).
    for (let nd = this.nodes - 1; nd >= 0; nd--) {
      const b = body[nd];
      if (b >= 0) {
        nm[nd] = mass[b];
        mx[nd] = pos[3 * b]; my[nd] = pos[3 * b + 1]; mz[nd] = pos[3 * b + 2];
        continue;
      }
      let m = 0, x = 0, y = 0, z = 0;
      for (let k = 0; k < 8; k++) {
        const c = child[8 * nd + k];
        if (c < 0) continue;
        m += nm[c]; x += nm[c] * mx[c]; y += nm[c] * my[c]; z += nm[c] * mz[c];
      }
      nm[nd] = m;
      mx[nd] = m > 0 ? x / m : cx[nd]; my[nd] = m > 0 ? y / m : cy[nd]; mz[nd] = m > 0 ? z / m : cz[nd];
    }
    return any;
  }

  /** Accelerations (kpc/Gyr^2) of the particles order[from..to) into out (3 per particle index). */
  walk(pos: Float64Array, from: number, to: number, theta: number, eps: number, out: Float64Array): void {
    const { child, body, hw, nm, mx, my, mz, order } = this;
    const e2 = eps * eps;
    const t2 = theta * theta;
    let stack = this.stack;
    for (let q = from; q < to; q++) {
      const i = order[q];
      const px = pos[3 * i], py = pos[3 * i + 1], pz = pos[3 * i + 2];
      let ax = 0, ay = 0, az = 0;
      let sp = 0;
      stack[sp++] = 0;
      while (sp > 0) {
        const nd = stack[--sp];
        const dx = mx[nd] - px, dy = my[nd] - py, dz = mz[nd] - pz;
        const r2 = dx * dx + dy * dy + dz * dz;
        const b = body[nd];
        if (b >= 0 || 4 * hw[nd] * hw[nd] < t2 * r2) {
          if (b === i || nm[nd] === 0) continue;
          const d2 = r2 + e2;
          const k = (G * nm[nd]) / (d2 * Math.sqrt(d2));
          ax += k * dx; ay += k * dy; az += k * dz;
          continue;
        }
        if (sp + 8 > stack.length) {
          const s2 = new Int32Array(stack.length * 2);
          s2.set(stack);
          stack = this.stack = s2;
        }
        for (let k = 0; k < 8; k++) {
          const c = child[8 * nd + k];
          if (c >= 0) stack[sp++] = c;
        }
      }
      out[3 * i] = ax; out[3 * i + 1] = ay; out[3 * i + 2] = az;
    }
  }
}

/** Particle indices sorted along a Morton (Z-order) curve: tree nodes and walks stay cache-local. */
function mortonOrder(pos: Float64Array, n: number, lo: number[], hi: number[], order: Uint32Array): void {
  const keys = new Float64Array(n);
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const spread = (v: number) => {
    let x = v & 0x3ff;
    x = (x | (x << 16)) & 0x30000ff;
    x = (x | (x << 8)) & 0x300f00f;
    x = (x | (x << 4)) & 0x30c30c3;
    x = (x | (x << 2)) & 0x9249249;
    return x;
  };
  const q = (v: number, d: number) => Math.max(0, Math.min(1023, Math.floor(((v - lo[d]) / span) * 1023)));
  for (let i = 0; i < n; i++) keys[i] = spread(q(pos[3 * i], 0)) | (spread(q(pos[3 * i + 1], 1)) << 1) | (spread(q(pos[3 * i + 2], 2)) << 2);
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => keys[a] - keys[b]);
  for (let i = 0; i < n; i++) order[i] = idx[i];
}

let serial: Tree | null = null;

/**
 * Gravitational acceleration (kpc/Gyr^2) on each of the n particles from all particles with mass > 0
 * (zero-mass particles are tracers: they feel the field but do not source it). Single-threaded.
 */
export function accelTree(pos: Float64Array, mass: Float64Array, n: number, theta: number, eps: number, out: Float64Array): void {
  if (!serial || serial.cap < 4 * n + 16 || serial.order.length < n) serial = new Tree(4 * n + 16, n);
  if (!serial.build(pos, mass, n)) {
    out.fill(0, 0, 3 * n);
    return;
  }
  serial.walk(pos, 0, n, theta, eps, out);
}


/** Extra (external) acceleration added to the tree's, e.g. a static disc. */
export type ExternalAccel = (pos: Float64Array, n: number, out: Float64Array) => void;

const lastAcc = new WeakMap<Float64Array, Float64Array>();
let posBuf = new Float64Array(0);

function forces(state: Float64Array, masses: Float64Array, theta: number, eps: number, ext: ExternalAccel | undefined): Float64Array {
  const n = masses.length;
  if (posBuf.length < 3 * n) posBuf = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) {
    posBuf[3 * i] = state[6 * i];
    posBuf[3 * i + 1] = state[6 * i + 1];
    posBuf[3 * i + 2] = state[6 * i + 2];
  }
  let a = lastAcc.get(state);
  if (!a || a.length !== 3 * n) {
    a = new Float64Array(3 * n);
    lastAcc.set(state, a);
  }
  accelTree(posBuf, masses, n, theta, eps, a);
  ext?.(posBuf, n, a);
  return a;
}

/** One kick-drift-kick step of state [x, y, z, vx, vy, vz] × n in place; reuses the last forces. */
export function stepTree(state: Float64Array, masses: Float64Array, dt: number, theta: number, eps: number, ext?: ExternalAccel): void {
  const n = masses.length;
  const a0 = lastAcc.get(state) ?? forces(state, masses, theta, eps, ext);
  for (let i = 0; i < n; i++) {
    for (let d = 0; d < 3; d++) state[6 * i + 3 + d] += 0.5 * dt * a0[3 * i + d];
    for (let d = 0; d < 3; d++) state[6 * i + d] += dt * state[6 * i + 3 + d];
  }
  const a1 = forces(state, masses, theta, eps, ext);
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) state[6 * i + 3 + d] += 0.5 * dt * a1[3 * i + d];
}
