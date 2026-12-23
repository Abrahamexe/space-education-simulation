import { enlargement } from '../universe/enlarge.ts';

/**
 * Planets are thousands of times smaller than the gaps between their orbits: at true size a star system
 * is a star and nothing else. From afar each is drawn enlarged to a readable size, in its true place, and
 * shrinks to its true size as the camera comes near. Pure maths (tested); StarSystem applies it.
 */

/** Readable size on screen (px, on a 900 px high view): larger planets stay larger. */
export function planetPx(radiusEarth: number): number {
  return Math.min(56, Math.max(18, 26 * radiusEarth ** 0.33));
}

/**
 * How many times its true size a planet is drawn.
 * realPx: its true diameter on screen; gap: distance to the nearest neighbouring orbit (or the star) over
 * its radius; near: camera distance to the closest planet over that planet's orbit radius; real: nothing enlarged.
 */
export function planetFactor(realPx: number, radiusEarth: number, gap: number, near: number, viewH = 900, real = false): number {
  if (real) return 1;
  const t = Math.min(1, Math.max(0, (near - 0.04) / 0.3));
  const want = planetPx(radiusEarth) * (viewH / 900) * t * t * (3 - 2 * t);
  return Math.max(1, Math.min(enlargement(realPx, want), gap * 0.4));
}
