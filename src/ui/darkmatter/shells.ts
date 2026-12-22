/**
 * How a round cloud looks from outside: its mass profile r²·δ(r) (negative parts count as empty)
 * turned into the column density along lines of sight passing the centre at `out` different
 * distances b, evenly spaced from 0 to the last radius. In each step of the radius grid the density
 * is taken constant, so the path length through the shell is exact and nothing blows up at r = b.
 */
export function columnProjector(radii: Float64Array, out: number, soft: number): (profile: Float64Array, to: Float32Array, stride?: number, offset?: number) => void {
  const n = radii.length;
  const rMax = radii[n - 1];
  const path = new Float32Array(out * n);
  for (let j = 0; j < out; j++) {
    const b2 = ((j / (out - 1)) * rMax) ** 2;
    for (let i = 1; i < n; i++) {
      const r1 = radii[i] ** 2 - b2;
      if (r1 <= 0) continue;
      const r0 = Math.max(0, radii[i - 1] ** 2 - b2);
      const mid = 0.5 * (radii[i] + radii[i - 1]);
      path[j * n + i] = (2 * (Math.sqrt(r1) - Math.sqrt(r0))) / (mid * mid + soft * soft);
    }
  }
  return (profile, to, stride = 1, offset = 0) => {
    for (let j = 0; j < out; j++) {
      let s = 0;
      for (let i = 1; i < n; i++) {
        const m = 0.5 * (profile[i] + profile[i - 1]);
        if (m > 0) s += m * path[j * n + i];
      }
      to[stride * j + offset] = s;
    }
  };
}
