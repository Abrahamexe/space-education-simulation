import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, RedFormat, RepeatWrapping } from 'three';

let made: Promise<Data3DTexture> | null = null;
/** The clouds' noise, made once for every scene with clouds. */
export const puffs = (): Promise<Data3DTexture> => (made ??= blow());

/** Billows for the clouds: a cube of noise that repeats, made in slices so that no frame waits. */
async function blow(): Promise<Data3DTexture> {
  const N = 64;
  const out = new Uint8Array(N * N * N);
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const octave = (n: number) => ({ n, p: Float32Array.from({ length: n * n * n * 3 }, rnd), g: Float32Array.from({ length: n * n * n }, rnd) });
  const set = [octave(4), octave(8), octave(16)];
  const worley = (o: (typeof set)[number], x: number, y: number, z: number) => {
    const [a, b, c] = [x * o.n, y * o.n, z * o.n];
    const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const q = (((k + dz + o.n) % o.n) * o.n + ((j + dy + o.n) % o.n)) * o.n + ((i + dx + o.n) % o.n);
      const d = (i + dx + o.p[q * 3] - a) ** 2 + (j + dy + o.p[q * 3 + 1] - b) ** 2 + (k + dz + o.p[q * 3 + 2] - c) ** 2;
      if (d < best) best = d;
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
  const value = (o: (typeof set)[number], x: number, y: number, z: number) => {
    const [a, b, c] = [x * o.n, y * o.n, z * o.n];
    const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
    const f = [a - i, b - j, c - k].map((t) => t * t * (3 - 2 * t));
    const at = (l: number, m: number, n: number) => o.g[(((k + n) % o.n) * o.n + ((j + m) % o.n)) * o.n + ((i + l) % o.n)];
    const mix = (p: number, q: number, t: number) => p + (q - p) * t;
    return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), f[0]), mix(at(0, 1, 0), at(1, 1, 0), f[0]), f[1]), mix(mix(at(0, 0, 1), at(1, 0, 1), f[0]), mix(at(0, 1, 1), at(1, 1, 1), f[0]), f[1]), f[2]);
  };
  let t0 = performance.now();
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [a, b, c] = [(x + 0.5) / N, (y + 0.5) / N, (z + 0.5) / N];
      const billow = 0.6 * worley(set[0], a, b, c) + 0.27 * worley(set[1], a, b, c) + 0.13 * worley(set[2], a, b, c);
      const soft = 0.65 * value(set[0], a, b, c) + 0.35 * value(set[1], a, b, c);
      out[(z * N + y) * N + x] = Math.round(255 * MathUtils.clamp(0.72 * billow + 0.5 * soft - 0.12, 0, 1));
    }
    if (performance.now() - t0 > 7) {
      await new Promise((r) => requestAnimationFrame(r));
      t0 = performance.now();
    }
  }
  const t = new Data3DTexture(out, N, N, N);
  t.format = RedFormat;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
