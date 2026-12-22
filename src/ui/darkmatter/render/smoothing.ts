/**
 * Local particle spacing (the edge of the cube one particle has to itself) for every particle, from
 * a kd-tree: the set is halved along its longest side until a cell holds `leaf` particles or fewer.
 * Drawing each particle as a soft cloud a few spacings wide turns the points into the smooth
 * density they stand for: sharp where they crowd, broad where they are few.
 */
export function particleSpacing(pos: Float32Array, n = pos.length / 3, leaf = 14): Float32Array {
  const out = new Float32Array(n);
  const idx = new Uint32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  const stack = [0, n];
  const lo = [0, 0, 0];
  const hi = [0, 0, 0];
  while (stack.length) {
    const b = stack.pop()!;
    const a = stack.pop()!;
    if (b <= a) continue;
    for (let d = 0; d < 3; d++) {
      lo[d] = Infinity;
      hi[d] = -Infinity;
    }
    for (let k = a; k < b; k++)
      for (let d = 0; d < 3; d++) {
        const v = pos[3 * idx[k] + d];
        if (v < lo[d]) lo[d] = v;
        if (v > hi[d]) hi[d] = v;
      }
    const e = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    const widest = Math.max(e[0], e[1], e[2]);
    if (b - a <= leaf) {
      // A flat cell still has some depth: its thin sides count as a quarter of the widest.
      const v = Math.max(e[0], widest / 4) * Math.max(e[1], widest / 4) * Math.max(e[2], widest / 4);
      const s = Math.cbrt(v / (b - a));
      for (let k = a; k < b; k++) out[idx[k]] = s;
      continue;
    }
    const d = e[0] === widest ? 0 : e[1] === widest ? 1 : 2;
    const mid = (a + b) >> 1;
    select(idx, pos, d, a, b - 1, mid);
    stack.push(a, mid, mid, b);
  }
  return out;
}

/** Quickselect: afterwards idx[k] is in its sorted place along axis d, smaller ones before it. */
function select(idx: Uint32Array, pos: Float32Array, d: number, l: number, r: number, k: number): void {
  while (r > l) {
    const p = pos[3 * idx[(l + r) >> 1] + d];
    let i = l;
    let j = r;
    while (i <= j) {
      while (pos[3 * idx[i] + d] < p) i++;
      while (pos[3 * idx[j] + d] > p) j--;
      if (i <= j) {
        const t = idx[i];
        idx[i++] = idx[j];
        idx[j--] = t;
      }
    }
    if (k <= j) r = j;
    else if (k >= i) l = i;
    else return;
  }
}

const cache = new WeakMap<ArrayBufferLike, Map<number, Float32Array>>();

/** particleSpacing remembered per array (a frame is asked for by several layers and many times). */
export function spacingOf(pos: Float32Array): Float32Array {
  let m = cache.get(pos.buffer);
  if (!m) cache.set(pos.buffer, (m = new Map()));
  const key = pos.byteOffset;
  let h = m.get(key);
  if (!h || h.length !== pos.length / 3) m.set(key, (h = particleSpacing(pos)));
  return h;
}

/** Mean number of particles per unit area inside the half-number radius: a scale for the brightness. */
export function columnScale(pos: Float32Array): number {
  const n = pos.length / 3;
  if (!n) return 1;
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < n; i++) {
    x += pos[3 * i] / n;
    y += pos[3 * i + 1] / n;
    z += pos[3 * i + 2] / n;
  }
  const r2 = new Float32Array(n);
  for (let i = 0; i < n; i++) r2[i] = (pos[3 * i] - x) ** 2 + (pos[3 * i + 1] - y) ** 2 + (pos[3 * i + 2] - z) ** 2;
  r2.sort();
  return n / (2 * Math.PI * Math.max(r2[n >> 1], 1e-12));
}
