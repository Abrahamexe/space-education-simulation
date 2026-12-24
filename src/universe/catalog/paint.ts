/**
 * A galaxy without a photograph, painted as it would look from Earth: its size, flattening, tilt and
 * Hubble type are measured, and from the type follow the size of its bulge, how tightly its arms wind,
 * its bar and its colours. Where each arm, dust lane and star cloud stands is drawn at random (the card
 * says so). The picture then becomes a body like a photograph does (galaxy/objects/SlicedNebula.ts).
 * Pure: runs in paint.worker.ts and in the tests.
 */

export type Look = 'spiral' | 'lens' | 'irregular';

export interface GalaxyPaint {
  look: Look;
  /** Hubble stage: 0 (S0/a) … 1 Sa, 3 Sb, 5 Sc, 7 Sd, 9 Sm. */
  stage: number;
  /** 0 none, 0.5 weak (SAB), 1 strong (SB). */
  bar: number;
  /** Minor over major axis on the sky. */
  q: number;
  /** Tilt (deg) of the disc; 90 is edge-on. */
  incDeg: number;
  /** Major axis on the picture, counter-clockwise from +x. */
  majorDeg: number;
  seed: number;
}

/** Width of the picture over the galaxy's measured diameter. */
export const FRAME = 1.55;

/** Smooth noise on a lattice, −1..1. */
function noise2(seed: number): (x: number, y: number) => number {
  const p = new Uint8Array(512);
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const next = () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return ((s ^ (s >>> 12)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const G = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]).flat();
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const X = xi & 255;
    const Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const g = (h: number, dx: number, dy: number) => G[(h & 15) * 2] * dx + G[(h & 15) * 2 + 1] * dy;
    const a = g(p[p[X] + Y], fx, fy);
    const b = g(p[p[X + 1] + Y], fx - 1, fy);
    const c = g(p[p[X] + Y + 1], fx, fy - 1);
    const d = g(p[p[X + 1] + Y + 1], fx - 1, fy - 1);
    return 1.5 * (a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v);
  };
}

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** RGBA, n×n, rows from the top; black sky. */
export function paintGalaxy(g: GalaxyPaint, n: number): Uint8ClampedArray<ArrayBuffer> {
  const noise = noise2(g.seed);
  const fbm = (x: number, y: number, oct: number) => {
    let s = 0;
    let a = 0.5;
    for (let i = 0; i < oct; i++) {
      s += a * noise(x, y);
      x = x * 2.03 + 17.1;
      y = y * 2.03 - 9.7;
      a *= 0.55;
    }
    return s;
  };
  const rnd = (k: number) => {
    const s = Math.sin(g.seed * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const spiral = g.look === 'spiral';
  const wild = g.look === 'irregular';
  const T = clamp(g.stage, 0, 10);
  const edge = g.incDeg > 80;
  const cosI = Math.max(Math.cos((g.incDeg * Math.PI) / 180), 0.05);
  const ca = Math.cos((g.majorDeg * Math.PI) / 180);
  const sa = Math.sin((g.majorDeg * Math.PI) / 180);
  // The exponential disc's scale length and the bulge, in units of the measured radius (R25).
  const h = wild ? 0.36 : 0.29 - 0.004 * T;
  const bulgeR = 0.115 - 0.0085 * T;
  const bulge = wild ? 0 : g.look === 'lens' ? 3.4 : 2.3 * Math.exp(-T / 3.4);
  // Pitch angle of the arms: tight in Sa, open in Sd.
  const wind = 1 / Math.tan(((8 + 2.9 * T) * (0.85 + 0.3 * rnd(1)) * Math.PI) / 180);
  const hand = rnd(2) < 0.5 ? -1 : 1;
  const arms = rnd(3) < 0.62 ? 2 : rnd(4) < 0.5 ? 3 : 4;
  // Grand arms or many short ones.
  const flock = clamp(0.2 + 0.5 * rnd(5) + 0.03 * T, 0, 0.8);
  const phase = rnd(6) * Math.PI * 2;
  const barAngle = rnd(7) * Math.PI;
  const barL = g.bar > 0 && !wild ? (0.2 + 0.1 * rnd(8)) * (0.7 + 0.3 * g.bar) : 0;
  const young = spiral ? clamp(0.3 + 0.13 * T, 0, 1.2) : wild ? 1.1 : 0;
  const gas = spiral ? clamp(0.6 + 0.1 * T - 0.012 * T * T, 0, 0.95) : 0;
  const old = spiral ? 1 - 0.055 * T : 1;
  const offX = 0.12 * (rnd(9) - 0.5);
  const offY = 0.16 * (rnd(10) - 0.5);

  /** How far in an arm a point of the disc is, and the dust over it. */
  const field = [0, 0];
  const at = (u: number, V: number): void => {
    const rr = Math.hypot(u, V);
    if (wild) {
      const wx = u - offX + 0.2 * fbm(u * 1.6 + 3, V * 1.6, 3);
      const wy = V - offY + 0.2 * fbm(u * 1.6 - 8, V * 1.6 + 6, 3);
      field[0] = clamp(0.5 + 1.25 * fbm(wx * 2.6, wy * 2.6, 6)) * Math.exp(-((Math.hypot(wx, wy * 1.15) / 0.72) ** 3));
      field[1] = 0.5 * smooth(0.08, 0.5, fbm(wx * 4 - 20, wy * 4 + 11, 6)) * Math.exp(-rr / 0.5);
      return;
    }
    // Along (ln r) and across the arms; noise bends and frays them.
    const lr = Math.log(Math.max(rr, 0.02));
    const bend = 0.42 * fbm(u * 1.5 + 7, V * 1.5, 2) + (0.14 + 0.18 * flock) * fbm(u * 5, V * 5 + 4, 5);
    const psi = hand * Math.atan2(V, u) - wind * lr + phase + bend;
    const main = Math.pow(0.5 + 0.5 * Math.cos(arms * psi), 2.1);
    const spur = Math.pow(0.5 + 0.5 * Math.cos((arms * 2 + 1) * psi * 0.999 + 4 * fbm(u * 2 + 40, V * 2, 2)), 2);
    const patchy = clamp(0.68 + 1.15 * fbm(u * 3.4 + 12, V * 3.4 - 5, 5));
    const inner = smooth(Math.max(barL * 0.75, 0.04), Math.max(barL * 1.15, 0.17), rr);
    field[0] = ((1 - flock) * main * (0.55 + 0.6 * patchy) + flock * (0.6 * spur + 0.5 * main) * patchy * 1.25) * inner;
    const lane = Math.pow(0.5 + 0.5 * Math.cos(arms * psi + 0.95), 6) * (1 - 0.55 * flock);
    const cloud = fbm(u * 7 + 31, V * 7, 6);
    field[1] = gas * (1.25 * lane * clamp(0.65 + 1.5 * cloud) + 1.15 * smooth(0.02, 0.5, cloud) * (0.3 + 0.8 * main)) * inner * Math.exp(-((rr / 0.85) ** 3)) * Math.min(1.6, 1 / Math.sqrt(cosI));
  };

  // Light before the dust, and the dust: three colours and the depth.
  const L = new Float32Array(n * n * 4);
  const px = n / (2 * FRAME);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 2 * FRAME;
      const y = (0.5 - (j + 0.5) / n) * 2 * FRAME;
      const u = x * ca + y * sa;
      const v = -x * sa + y * ca;
      const V = v / cosI;
      if (edge ? Math.abs(u) > 1.45 || Math.abs(v) > 0.6 : Math.hypot(u, V) > 1.5 && Math.hypot(u, v) > 0.5) continue;
      const o = (j * n + i) * 4;
      const add = (k: number, r: number, gr: number, b: number) => {
        L[o] += k * r;
        L[o + 1] += k * gr;
        L[o + 2] += k * b;
      };
      // Old light of the bulge: nearly round, whatever the tilt.
      const flat = g.look === 'lens' ? 0.72 : 0.8;
      const rb = Math.hypot(u, v / (flat + (1 - flat) * cosI));
      if (bulge > 0) add(bulge * Math.exp(-3.2 * (Math.pow(rb / bulgeR + 0.02, 0.45) - 0.17)) * (1 - smooth(0.6, 1.3, rb)), 1, 0.79, 0.5);
      if (edge) {
        const a = Math.abs(u);
        const rim = 1 - smooth(0.85, 1.4, a);
        const w = v + 0.03 * noise(u * 1.3 + 5, 0.5) * a;
        const thick = 0.034 + 0.02 * a;
        add(1.6 * old * Math.exp(-a / h) * rim / Math.cosh(w / thick) ** 2, 1, 0.85, 0.64);
        if (g.look !== 'lens') {
          const c = clamp(0.55 + 1.5 * fbm(u * 8, w * 20, 5));
          add(1.7 * young * Math.exp(-a / (h * 1.4)) * Math.exp(-((w / (thick * 0.8)) ** 2)) * c * rim, 0.52, 0.71, 1);
        }
        const d = g.look === 'lens' ? 0.7 * Math.exp(-a / 0.25) : 2 * Math.exp(-((a / 0.8) ** 4));
        L[o + 3] = d * Math.exp(-(((w + 0.004 + 0.012 * fbm(u * 6, 3, 4)) / (0.015 + 0.006 * a)) ** 2)) * clamp(0.75 + 1.5 * fbm(u * 9, w * 24, 5), 0, 1.5);
        continue;
      }
      const rr = Math.hypot(u, V);
      const rim = 1 - smooth(0.85, 1.45, rr * (1 + 0.12 * noise(u * 1.8, V * 1.8)));
      const disc = Math.exp(-rr / h) * rim;
      if (g.look === 'lens') {
        // A bright core, a level shelf (the lens it is named for) and a faint round skirt.
        const shelf = 1 - smooth(0.34, 0.62, rr * (1 + 0.05 * noise(u * 1.4, V * 1.4)));
        add(0.62 * disc + 0.085 * shelf + 0.03 * Math.exp(-rr / 0.45) * rim, 1, 0.84, 0.6);
        // Some keep a small ring of dust round the core: it shows against the bulge when tilted.
        if (g.incDeg > 55 && rnd(11) < 0.45) L[o + 3] = 0.6 * Math.exp(-(((rr - 0.075) / 0.022) ** 2)) * clamp(0.5 + 1.6 * fbm(u * 26, V * 26, 4));
        if (barL > 0) add(bar(u, V) * 0.9, 1, 0.82, 0.56);
        continue;
      }
      at(u, V);
      const arm = field[0];
      if (wild) {
        const body = Math.exp(-Math.hypot(u - offX, V - offY) / h) * rim;
        add(0.7 * body * (0.5 + 0.5 * arm), 1, 0.88, 0.7);
        add(1.7 * body * arm * arm, 0.52, 0.72, 1);
      } else {
        add(old * disc * (0.75 + 0.45 * arm), 1, 0.85, 0.62);
        add(2.1 * young * Math.exp(-rr / (h * 1.5)) * rim * arm * arm * (0.75 + 0.9 * fbm(u * 13, V * 13, 4)), 0.5, 0.7, 1);
        // The faint young stars between the arms hold the outer disc together.
        add(0.3 * young * Math.exp(-rr / (h * 1.7)) * rim * (0.45 + 0.55 * arm) * clamp(0.8 + 0.7 * fbm(u * 6 - 9, V * 6, 5)), 0.62, 0.77, 1);
        if (barL > 0) {
          add(bar(u, V) * 0.9, 1, 0.82, 0.56);
          // Two dark lanes run in along the bar.
          const bu = u * Math.cos(barAngle) + V * Math.sin(barAngle);
          const bv = -u * Math.sin(barAngle) + V * Math.cos(barAngle);
          const side = bu * hand > 0 ? 1 : -1;
          const off = side * barL * (0.05 + 0.14 * Math.abs(bu) / barL) + barL * 0.05 * noise(bu * 14, 7);
          field[1] += 0.9 * g.bar * gas * Math.exp(-(((bv - off) / (barL * 0.045)) ** 2)) * (1 - smooth(barL * 0.75, barL * 1.05, Math.abs(bu))) * clamp(0.7 + 1.4 * fbm(bu * 20, bv * 20, 4));
        }
      }
      L[o + 3] = field[1];
    }
  }

  function bar(u: number, V: number): number {
    const bu = u * Math.cos(barAngle) + V * Math.sin(barAngle);
    const bv = -u * Math.sin(barAngle) + V * Math.cos(barAngle);
    const s = Math.pow(Math.pow(Math.abs(bu) / barL, 2.4) + Math.pow(Math.abs(bv) / (barL * 0.27), 2.4), 1 / 2.4);
    return (0.35 + 0.65 * g.bar) * Math.exp(-s * s * 1.5);
  }

  // Young star clusters and the pink clouds round them, one by one where the arms are.
  if (young > 0) {
    let seed = (g.seed * 2654435761) >>> 0;
    const next = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const spots = Math.round((wild ? 2600 : 5200) * young);
    for (let k = 0; k < spots; k++) {
      const rr = -Math.log(1 - next() * 0.985) * h * 1.7;
      const a = next() * Math.PI * 2;
      const u = rr * Math.cos(a);
      let v: number;
      let in01 = 0.7;
      if (edge) v = (next() + next() - 1) * 0.03;
      else {
        at(u, rr * Math.sin(a));
        in01 = field[0];
        v = rr * Math.sin(a) * cosI;
      }
      const chance = next();
      const kind = next();
      const bright = next() ** 5;
      if (rr > 1.15 || chance > in01 * in01 * 1.5) continue;
      const pink = kind < 0.16;
      const size = pink ? 0.003 + 0.008 * bright : 0.0022 + 0.004 * bright;
      const k0 = (pink ? 0.16 + 0.5 * bright : 0.18 + 1.1 * bright) * (0.35 + Math.exp(-rr / (h * 1.6)));
      const cx = ((u * ca - v * sa) / (2 * FRAME) + 0.5) * n;
      const cy = (0.5 - (u * sa + v * ca) / (2 * FRAME)) * n;
      const sg = Math.max(size * px, 0.55);
      const thin = Math.min(1, (size * px / sg) ** 2);
      const m = Math.ceil(sg * 3);
      const col = pink ? [1, 0.3, 0.42] : kind < 0.3 ? [1, 0.86, 0.62] : [0.6, 0.78, 1];
      for (let y = Math.max(0, Math.floor(cy - m)); y <= Math.min(n - 1, cy + m); y++)
        for (let x = Math.max(0, Math.floor(cx - m)); x <= Math.min(n - 1, cx + m); x++) {
          const e = k0 * thin * Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (2 * sg * sg));
          const o = (y * n + x) * 4;
          for (let c = 0; c < 3; c++) L[o + c] += e * col[c];
        }
    }
  }

  const out = new Uint8ClampedArray(n * n * 4);
  // A disc without arms has only its shading to show: a gentler stretch.
  const soft = g.look === 'lens' ? 4 : 7;
  for (let o = 0; o < L.length; o += 4) {
    out[o + 3] = 255;
    const tau = clamp(L[o + 3], 0, 2.4);
    const r = L[o] * Math.exp(-0.72 * tau);
    const gr = L[o + 1] * Math.exp(-tau);
    const b = L[o + 2] * Math.exp(-1.35 * tau);
    const l = 0.3 * r + 0.5 * gr + 0.2 * b;
    if (l < 2e-3) continue;
    // The stretch of a telescope picture: faint arms show, the core does not burn out.
    const k = Math.asinh(l * soft) / (Math.asinh(1.58 * soft) * l) * smooth(0.004, 0.05, l);
    out[o] = 255 * Math.pow(clamp(r * k), 0.84);
    out[o + 1] = 255 * Math.pow(clamp(gr * k), 0.84);
    out[o + 2] = 255 * Math.pow(clamp(b * k), 0.84);
  }
  return out;
}
