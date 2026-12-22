import { DataUtils } from 'three';
import { Random } from '../../utils/random';

export const SURROUND_GRID = 32;
/** Half size of the box round a picture, in picture widths. */
export const SURROUND_HALF = [1.55, 1.35, 0.66] as const;

/** What a Surround is made of, worked out from its picture (in the nebula worker). */
export interface SurroundData {
  /** SURROUND_GRID² half floats RGBA. */
  tint: Uint16Array<ArrayBuffer>;
  pos: Float32Array;
  col: Float32Array;
  size: Float32Array;
}

/** px: the picture at N×N (sRGB, rows top-down); W, H its size; count: stars of the disc round it. */
export function surroundData(px: Uint8ClampedArray, N: number, W: number, H: number, seed: number, count: number): SurroundData {
  const k = Math.max(W, H);
  return { tint: tintMap(px, N, W / k, H / k, SURROUND_HALF), ...discStars(W, H, k, seed, count) };
}

/** Stars of the disc around it: many faint, few bright; none crowding the picture's middle. */
function discStars(W: number, H: number, k: number, seed: number, count: number): Omit<SurroundData, 'tint'> {
  const rnd = new Random(seed || 1);
  const pos: number[] = [];
  const col: number[] = [];
  const size: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = (rnd.next() * 2 - 1) * 4.2;
    const y = (rnd.next() * 2 - 1) * 3;
    const z = (rnd.next() * 2 - 1) * 3;
    const b = rnd.next() ** 14 * 2.2 + 0.03 + 0.09 * rnd.next() ** 2;
    if (Math.abs(x) < 0.38 * (W / k) && Math.abs(y) < 0.38 * (H / k) && z > -0.2 && b < 0.5) continue;
    pos.push(x * k, y * k, z * k);
    const t = rnd.next();
    const c = t < 0.35 ? [1, 0.74, 0.5] : t < 0.7 ? [1, 0.95, 0.88] : [0.62, 0.78, 1];
    const g = Math.min(1, 0.25 + b * 2.2);
    col.push(c[0] * g, c[1] * g, c[2] * g);
    size.push(k * (0.0014 + 0.0042 * Math.min(1, b)));
  }
  return { pos: Float32Array.from(pos), col: Float32Array.from(col), size: Float32Array.from(size) };
}

/** The colours of the picture's light carried outwards over the box (inverse-distance mean, brighter parts count more). */
function tintMap(px: Uint8ClampedArray, N: number, w: number, h: number, half: readonly number[]): Uint16Array<ArrayBuffer> {
  const G = 24;
  const lin = (v: number) => (v / 255) ** 2.2;
  const low = new Float32Array(G * G * 4);
  const cell = N / G;
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      const o = (j * G + i) * 4;
      let n = 0;
      for (let y = Math.floor(j * cell); y < Math.floor((j + 1) * cell); y += 2) {
        for (let x = Math.floor(i * cell); x < Math.floor((i + 1) * cell); x += 2) {
          const k = (y * N + x) * 4;
          for (let c = 0; c < 3; c++) low[o + c] += lin(px[k + c]);
          n++;
        }
      }
      for (let c = 0; c < 3; c++) low[o + c] /= n || 1;
      low[o + 3] = 0.0015 + low[o] * 1.4 + low[o + 1] * 0.4 + low[o + 2] * 0.5;
    }
  }
  const data = new Uint16Array(SURROUND_GRID * SURROUND_GRID * 4);
  for (let j = 0; j < SURROUND_GRID; j++) {
    for (let i = 0; i < SURROUND_GRID; i++) {
      const X = ((i + 0.5) / SURROUND_GRID) * 2 * half[0] - half[0];
      const Y = ((j + 0.5) / SURROUND_GRID) * 2 * half[1] - half[1];
      let sw = 0;
      // How bright the picture is right here: beside a dark cloud the dark goes on, beside glowing gas the glow.
      let near = 0;
      let nw = 0;
      const c = [0, 0, 0];
      for (let b = 0; b < G; b++) {
        for (let a = 0; a < G; a++) {
          const o = (b * G + a) * 4;
          const dx = ((a + 0.5) / G - 0.5) * w - X;
          const dy = (0.5 - (b + 0.5) / G) * h - Y;
          const k = low[o + 3] / (dx * dx + dy * dy + 0.004) ** 1.6;
          sw += k;
          const m = 1 / (dx * dx + dy * dy + 0.003) ** 2.4;
          nw += m;
          near += m * low[o + 3];
          for (let q = 0; q < 3; q++) c[q] += k * low[o + q];
        }
      }
      const o = (j * SURROUND_GRID + i) * 4;
      const lum = 0.0015 + (c[0] * 1.4 + c[1] * 0.4 + c[2] * 0.5) / sw;
      const level = 0.12 + 1.25 * Math.min(1.2, near / nw / lum);
      for (let q = 0; q < 3; q++) c[q] *= level;
      for (let q = 0; q < 3; q++) data[o + q] = DataUtils.toHalfFloat(c[q] / sw);
      data[o + 3] = DataUtils.toHalfFloat(1);
    }
  }
  return data;
}
