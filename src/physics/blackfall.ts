/**
 * A fall into a black hole that does not turn, let go from rest far away (the "raindrop" of Painlevé and
 * Gullstrand). Lengths and times in M = GM/c² and GM/c³: the horizon is at 2, the ring of light at 3.
 * One's own clock, and the light seen on the way, are the same outside and inside the horizon.
 */
const ROOT27 = Math.sqrt(27);
/** GM/c² and GM/c³ of one Sun (km, s). */
export const SUN_KM = 1.476625;
export const SUN_S = 4.925491e-6;

/** Speed of the fall against those who stand still there; within the horizon nothing can, and it passes light's. */
export const speedAt = (r: number): number => Math.sqrt(2 / r);
/** One's own time left till the end. */
export const timeLeft = (r: number): number => (Math.SQRT2 / 3) * r ** 1.5;
export const radiusWith = (t: number): number => ((3 * t) / Math.SQRT2) ** (2 / 3);
/** Light shines in from a direction `a` (rad from straight outwards): how much its waves are shortened. */
export const shiftOf = (r: number, a: number): number => 1 / (1 + speedAt(r) * Math.cos(a));
/** Light one sends straight out, as it arrives far away: 0 from the horizon on. */
export const shiftOut = (r: number): number => Math.max(0, 1 - speedAt(r));

/** Where the shadow's edge is seen, as an angle from straight outwards: the light that all but circles at 3. */
export function shadowEdge(r: number): number {
  const b = ROOT27 * speedAt(r);
  const s = Math.asin(Math.min(1, ROOT27 / Math.hypot(r, b)));
  return Math.atan2(b, r) + (r > 3 ? Math.PI - s : s);
}
/** Share of the whole sky the shadow takes: never more than half. */
export const shadowShare = (r: number): number => (1 + Math.cos(shadowEdge(r))) / 2;

/** Pull between head and feet (g) for a body of `h` metres, `suns` heavy the hole. */
export function tide(r: number, suns: number, h = 1.8): number {
  const m = suns * SUN_KM * 1000;
  return (2 * h * 299_792_458 ** 2) / (m * m * r ** 3) / 9.80665;
}

/** Rows (directions): the first half sky, the second shadow, both dense at the edge. */
export const DIRS = 512;
/** Columns: the angle swept round the hole, 0 … 3π. */
export const SWEEPS = 288;
export const SWEEP_MAX = 3 * Math.PI;
/** Images: the swept angle back to the direction. */
export const IMAGES = 1024;

export interface Light {
  /** 1/r along each ray, below 0 once it is out. */
  u: Float32Array;
  /** The whole angle swept till infinitely far, for the rays of the sky. */
  swept: Float32Array;
  /** Direction for each swept angle: where a star is seen. */
  back: Float32Array;
  edge: number;
}

export const newLight = (): Light => ({ u: new Float32Array(DIRS * SWEEPS), swept: new Float32Array(DIRS), back: new Float32Array(IMAGES), edge: 0 });

/** Direction of row `i`. */
export function dirOf(i: number, edge: number): number {
  const half = DIRS / 2;
  if (i < half) return edge * (1 - (1 - i / half) ** 4);
  return edge + (Math.PI - edge) * ((i - half + 1) / half) ** 4;
}

/** All rays that reach an eye falling through `r`, followed back: u″ = 3u² − u. */
export function trace(r: number, out: Light): Light {
  const { u: table, swept, back } = out;
  const edge = (out.edge = shadowEdge(r));
  const v = speedAt(r);
  const h = SWEEP_MAX / (SWEEPS - 1);
  for (let i = 0; i < DIRS; i++) {
    const a = dirOf(i, edge);
    const at = i * SWEEPS;
    const sin = Math.max(1e-5, Math.sin(a));
    let u = 1 / r;
    let w = (-u * (Math.cos(a) + v)) / sin;
    const sky = i < DIRS / 2;
    swept[i] = sky ? SWEEP_MAX * 1.5 : -1;
    // From within: rays that never came from our sky.
    let state = 1 + v * Math.cos(a) <= 0 ? 2 : 0;
    for (let j = 0; j < SWEEPS; j++) {
      table[at + j] = state === 2 ? 4 : Math.max(-0.5, Math.min(u, 4));
      if (state === 2) continue;
      if (state === 1) {
        u += w * h;
        continue;
      }
      let left = h;
      while (left > 1e-12) {
        const d = Math.min(left, 0.24 / (1 + 2.4 * Math.abs(u) + 0.6 * Math.abs(w)), h);
        const half = w + 0.5 * d * (3 * u * u - u);
        const next = u + d * half;
        if (next <= 0) {
          state = 1;
          swept[i] = j * h + (h - left) + (d * u) / (u - next);
          w = half;
          u = -half === 0 ? 0 : next + half * (left - d);
          break;
        }
        w = half + 0.5 * d * (3 * next * next - next);
        u = next;
        left -= d;
        if (u > 3 && w > 0) {
          state = 2;
          break;
        }
      }
    }
  }
  swept[0] = 0;
  let i = 0;
  for (let k = 0; k < IMAGES; k++) {
    const want = (k / (IMAGES - 1)) * SWEEP_MAX;
    while (i < DIRS / 2 - 2 && swept[i + 1] < want) i++;
    const f = Math.min(1, Math.max(0, (want - swept[i]) / Math.max(1e-9, swept[i + 1] - swept[i])));
    back[k] = dirOf(i, edge) + (dirOf(i + 1, edge) - dirOf(i, edge)) * f;
  }
  return out;
}
