import { Vector3 } from 'three';
import { R0_PC, Z0_PC } from '../config/galaxy';
import { SUN_GALACTIC_VELOCITY_KM_S } from '../config/astro';
import { GAL } from './GalaxyModel';

/**
 * The Sun's path round the Galaxy, simplified: a circle at R0 at the local
 * circular speed Θ0 = 236 km/s (Reid et al. 2019), and the up-and-down bob
 * through the disc (today 20.8 pc above the mid-plane, rising at W = 7.25 km/s;
 * a vertical period of about 63 million years). Good to the eye over a few
 * turns; the real orbit also swings in and out by a few hundred parsecs.
 */

/** 1 km/s in parsecs per million years. */
export const PC_PER_MYR_PER_KM_S = 1.022_712;
const THETA0_KM_S = 236;
/** Angular speed round the centre (rad per million years). */
const OMEGA = (THETA0_KM_S * PC_PER_MYR_PER_KM_S) / R0_PC;
/** One turn round the Galaxy (million years). */
export const SUN_TURN_MYR = (2 * Math.PI) / OMEGA;
/** Vertical oscillation (rad per million years), period ≈ 63 Myr. */
const NU = (2 * Math.PI) / 63;
const W = SUN_GALACTIC_VELOCITY_KM_S[2] * PC_PER_MYR_PER_KM_S;
const Z_AMP = Math.hypot(Z0_PC, W / NU);
const Z_PHASE = Math.atan2(Z0_PC * NU, W);

/** Where the Sun is `tMyr` million years from now (scene frame: today's Sun at the origin, pc). */
export function sunAt(tMyr: number, out = new Vector3()): Vector3 {
  const th = OMEGA * tMyr;
  const z = Z_AMP * Math.sin(NU * tMyr + Z_PHASE);
  return out
    .copy(GAL.centre)
    .addScaledVector(GAL.xs, R0_PC * Math.cos(th))
    .addScaledVector(GAL.ys, R0_PC * Math.sin(th))
    .addScaledVector(GAL.n, z);
}

/** Height above the mid-plane (pc) `tMyr` million years from now. */
export function sunHeight(tMyr: number): number {
  return Z_AMP * Math.sin(NU * tMyr + Z_PHASE);
}
