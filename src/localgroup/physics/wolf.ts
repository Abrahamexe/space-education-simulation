import { G_PC } from './units.ts';

/**
 * Wolf et al. 2010 (arXiv:0908.2995): mass inside the 3D half-light radius r½ ≈ 4/3 R_h of a
 * dispersion-supported system, M½ = 3 σ² r½ / G = 4 σ² R_h / G.
 */
export function wolfMass(sigmaKms: number, rhPc: number): number {
  return (3 * sigmaKms * sigmaKms * ((4 / 3) * rhPc)) / G_PC;
}

/** Mass-to-light ratio inside r½: half of the V-band luminosity (L = 10^(-0.4 (M_V - 4.83))). */
export function massToLight(mHalf: number, mv: number): number {
  const L = 10 ** (-0.4 * (mv - 4.83));
  return mHalf / (L / 2);
}
