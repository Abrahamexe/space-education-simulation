import type { DepthSpec } from '../../config/deepsky';

/**
 * Stars of a dwarf galaxy spread like the light of its photograph: placed on the picture where it is
 * bright (Milky Way stars before it left out), at depths as the body's (estimated). They stand for the
 * galaxy's giants, not for catalogued stars. Rows of x, y, z (`W`: picture width), r, g, b, brightness.
 */
export function memberStars(
  px: Uint8ClampedArray,
  N: number,
  d: Extract<DepthSpec, { model: 'ellipsoid' }>,
  anchor: readonly [number, number],
  aspect: number,
  W: number,
  seed: number,
  count = 2600,
): number[][] {
  let s = seed % 2147483646 || 1;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  // The light in coarse cells: a lone star does not draw a crowd round itself.
  const M = 32;
  const cell = N / M;
  const light = new Float32Array(M * M);
  const rgb = new Float32Array(M * M * 3);
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < M; i++) {
      const l: [number, number][] = [];
      for (let y = Math.floor(j * cell); y < (j + 1) * cell; y += 2)
        for (let x = Math.floor(i * cell); x < (i + 1) * cell; x += 2) {
          const k = (y * N + x) * 4;
          l.push([px[k] + px[k + 1] + px[k + 2], k]);
        }
      l.sort((a, b) => a[0] - b[0]);
      const [v, k] = l[l.length >> 1];
      light[j * M + i] = v / 765;
      for (let c = 0; c < 3; c++) rgb[(j * M + i) * 3 + c] = px[k + c] / 255;
    }
  }
  const sky = [...light].sort((a, b) => a - b)[Math.floor(M * M * 0.25)];
  const max = Math.max(...light) - sky;
  const out: number[][] = [];
  const h = 1 / aspect;
  for (let n = 0; n < count * 60 && out.length < count; n++) {
    const u = rnd();
    const v = rnd();
    const x = u - 0.5;
    const y = (0.5 - v) * h;
    const r = Math.hypot(x - anchor[0], y - anchor[1]) / d.extent;
    if (r > 0.95) continue;
    const c = Math.min(M - 1, Math.floor(v * M)) * M + Math.min(M - 1, Math.floor(u * M));
    const l = (light[c] - sky) / Math.max(max, 1e-3);
    if (rnd() > Math.max(l, 0) ** 1.4 * (1 - r * r)) continue;
    // Depth: normal, narrower towards the middle where most of the light is.
    const g = Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-6))) * Math.cos(2 * Math.PI * rnd());
    const z = g * d.depth * d.extent * (0.14 + 0.24 * r);
    // Coloured as the light there, the giants a little redder, some stars bluer.
    const t = [rgb[c * 3], rgb[c * 3 + 1], rgb[c * 3 + 2]];
    const top = Math.max(...t, 0.05);
    const warm = rnd() < 0.2 ? [0.75, 0.88, 1] : [1, 0.86, 0.68];
    const mix = t.map((w, i) => 0.45 * (w / top) + 0.55 * warm[i]);
    out.push([x * W, y * W, z * W, ...mix, 0.02 + 0.42 * rnd() ** 8]);
  }
  return out;
}
