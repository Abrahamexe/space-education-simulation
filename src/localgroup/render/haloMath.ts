import { rhoS, rs, type Nfw } from '../physics/potential.ts';

/**
 * CPU twin of halo.frag: NFW density integrated along a straight line with impact parameter b
 * through a sphere of radius rOut, using l = b tan(phi) with phi uniform (midpoint rule). The
 * substitution keeps the integrand smooth at the cusp, so a few dozen steps suffice.
 */
export function lineIntegralNfw(h: Nfw, b: number, steps: number, rOut: number): number {
  if (b >= rOut) return 0;
  const s = rs(h);
  const bb = Math.max(b, 1e-3 * s);
  const phiMax = Math.acos(Math.min(1, bb / rOut));
  const dphi = (2 * phiMax) / steps;
  const k = rhoS(h);
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const phi = -phiMax + (i + 0.5) * dphi;
    const sec = 1 / Math.cos(phi);
    const x = (bb * sec) / s;
    sum += (k / (x * (1 + x) * (1 + x))) * bb * sec * sec;
  }
  return sum * dphi;
}
