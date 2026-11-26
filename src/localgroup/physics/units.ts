/**
 * Local Group unit system: kpc, km/s, Msun, Gyr. Pure module (no DOM/three).
 */

/** Gravitational constant in kpc (km/s)^2 / Msun. */
export const G_KPC = 4.30091e-6;
/** Gravitational constant in pc (km/s)^2 / Msun. */
export const G_PC = 4.30091e-3;
/** 1 km/s expressed in kpc/Gyr. */
export const KMS_TO_KPC_PER_GYR = 1.02271;
/** Hubble constant (Planck 2018, km/s/Mpc) used for r200. */
export const H0 = 67.7;
/** Critical density today in Msun/kpc^3: 3H^2 / (8 pi G), H in km/s/kpc. */
export const RHO_CRIT = (3 * (H0 / 1000) ** 2) / (8 * Math.PI * G_KPC);
