/**
 * Local Group galaxies are ~1/50 of the gaps between them: at true size the group is a black screen
 * with a few dots. From afar each is drawn enlarged to a readable size, in its true place, and shrinks
 * to its true size as the camera comes near. Pure maths (tested); UniverseModel applies it.
 */

/** Sharpness of the change-over: near 1 px-for-px the true size takes over within a factor of ~2. */
const P = 4;

/** Enlargement for a galaxy that covers `realPx` on screen and should not look smaller than `wantPx`. */
export function enlargement(realPx: number, wantPx: number): number {
  if (!(realPx > 0) || wantPx <= 0) return 1;
  return (1 + (wantPx / realPx) ** P) ** (1 / P);
}

/** Readable size (px, the galaxy's light) by absolute magnitude: M31 the largest, dwarfs small. */
export function wantedPx(vmag: number): number {
  return Math.max(18, 100 * 0.77 ** (vmag + 21));
}

/** How much a satellite shows beside its enlarged host: hidden while it would sit inside the host's picture. */
export function besideHost(sepMpc: number, hostRadiusMpc: number): number {
  if (!(hostRadiusMpc > 0)) return 1;
  const t = Math.min(1, Math.max(0, (sepMpc / hostRadiusMpc - 0.75) / 0.6));
  return t * t * (3 - 2 * t);
}
