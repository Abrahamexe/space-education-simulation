import { SUN_X_KPC } from '../config/localgroup.ts';

/**
 * Sky ↔ Galactocentric frame of the Local Group scene: kpc, x from the Sun towards the Galactic
 * centre, y towards l = 90° (Galactic rotation), z to the north Galactic pole; Sun at x = −8.18.
 */

type V3 = [number, number, number];
const RAD = Math.PI / 180;
/** ICRS → Galactic rotation. */
const T = [
  [-0.0548755604, -0.87343709, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];
const rot = (v: V3): V3 => T.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V3;

function eqUnit(ra: number, dec: number): V3 {
  const a = ra * RAD, d = dec * RAD;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

/** Heliocentric distance (kpc) along (ra, dec) → Galactocentric position. */
export function galactocentric(ra: number, dec: number, dKpc: number): V3 {
  const u = rot(eqUnit(ra, dec));
  return [u[0] * dKpc + SUN_X_KPC, u[1] * dKpc, u[2] * dKpc];
}

/** Galactic-frame vectors of a sky position: west and north on the sky, and towards the Sun. */
export function skyBasis(ra: number, dec: number): { west: V3; north: V3; toSun: V3 } {
  const a = ra * RAD, d = dec * RAD;
  const north = rot([-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)]);
  const west = rot([Math.sin(a), -Math.cos(a), 0]);
  const u = rot(eqUnit(ra, dec));
  return { west, north, toSun: [-u[0], -u[1], -u[2]] };
}

export const SUN: V3 = [SUN_X_KPC, 0, 0];
