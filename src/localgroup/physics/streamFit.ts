/** Sagittarius stream fit metric (pure; used by the evidence stop and its tests). */

/** Stars farther than 10 kpc from the core: the arms (the catalogue is ~2/3 core stars). */
export function armsOnly(stars: Float32Array, core: ArrayLike<number>, rMin = 10): Float32Array {
  const out: number[] = [];
  for (let i = 0; i < stars.length; i += 3) {
    if (Math.hypot(stars[i] - core[0], stars[i + 1] - core[1], stars[i + 2] - core[2]) > rMin) out.push(stars[i], stars[i + 1], stars[i + 2]);
  }
  return new Float32Array(out);
}

/** Mean distance (kpc) from each point of a (every `stepA`-th) to its nearest point of b (every `stepB`-th). */
function meanNearest(a: Float32Array, b: Float32Array, stepA: number, stepB: number): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.length / 3; i += stepA) {
    let best = Infinity;
    for (let j = 0; j < b.length / 3; j += stepB) {
      const dx = b[3 * j] - a[3 * i], dy = b[3 * j + 1] - a[3 * i + 1], dz = b[3 * j + 2] - a[3 * i + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best) best = d2;
    }
    if (best < Infinity) {
      sum += Math.sqrt(best);
      n++;
    }
  }
  return n ? sum / n : Infinity;
}

/**
 * Stream misfit (kpc, smaller is better) on the arms only: how far the observed arm stars lie from
 * the model (coverage) plus a quarter of how far model stars stray from the observed arms.
 */
export function streamMismatch(modelArms: Float32Array, observedArms: Float32Array): number {
  if (modelArms.length === 0 || observedArms.length === 0) return Infinity;
  const stepObs = Math.max(1, Math.floor(observedArms.length / 3 / 2500));
  return meanNearest(observedArms, modelArms, stepObs, 1) + 0.25 * meanNearest(modelArms, observedArms, 1, stepObs);
}
