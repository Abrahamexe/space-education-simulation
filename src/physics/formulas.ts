import { EQUATORIAL_TO_GALACTIC, KM_PER_AU } from '../config/astro.ts';

/**
 * The textbook relations behind the "Bilimsel" tab of the cards (src/ui/science.ts). Pure (tested).
 * Units are in the names; constants: CODATA 2018 and IAU 2015 nominal values.
 */

export const C_KMS = 299_792.458;
/** m³ kg⁻¹ s⁻². */
export const G_SI = 6.6743e-11;
/** The Sun's GM, km³/s². */
export const GM_SUN = 1.327_124_400_18e11;
export const T_SUN_K = 5772;
export const KM_PER_PC = 3.085_677_581e13;
export const LY_PER_PC = 3.261_563_777;
const RAD = Math.PI / 180;
/** Milliarcseconds, and microarcseconds, in one radian. */
const UAS_PER_RAD = (180 / Math.PI) * 3600e6;

export const parallaxPc = (mas: number): number => 1000 / mas;
export const distanceModulus = (pc: number): number => 5 * Math.log10(pc / 10);

/** 2GM/c² (km). */
export const schwarzschildKm = (massSun: number): number => (2 * GM_SUN * massSun) / C_KMS ** 2;
/** Diameter of a black hole's shadow, √27 · 2GM/c² for one that does not spin, on the sky (microarcseconds). */
export const shadowUas = (massSun: number, pc: number): number => ((Math.sqrt(27) * schwarzschildKm(massSun)) / (pc * KM_PER_PC)) * UAS_PER_RAD;

/** Stefan–Boltzmann, against the Sun. */
export const luminositySun = (radiusSun: number, tempK: number): number => radiusSun ** 2 * (tempK / T_SUN_K) ** 4;
/** Wien: where a black body shines most (nm). */
export const wienNm = (tempK: number): number => 2.897_771_955e6 / tempK;

/** Kepler's third law: AU, solar masses, years. */
export const keplerAu = (massSun: number, years: number): number => Math.cbrt(massSun * years ** 2);
export const keplerMassSun = (au: number, years: number): number => au ** 3 / years ** 2;
/** Orbit about a body of `gm` (km³/s²): days. */
export const keplerDays = (aKm: number, gm: number): number => (2 * Math.PI * Math.sqrt(aKm ** 3 / gm)) / 86_400;

/** Temperature of a planet that keeps (1 − albedo) of its light and glows evenly (K). */
export const equilibriumK = (tempK: number, radiusSun: number, au: number, albedo = 0.3): number =>
  tempK * Math.sqrt((radiusSun * 695_700) / (2 * au * KM_PER_AU)) * (1 - albedo) ** 0.25;

/** Surface gravity (m/s²), escape speed (km/s) and mean density (kg/m³) from GM (km³/s²) and radius (km). */
export const gravityMs2 = (gm: number, km: number): number => (gm / km ** 2) * 1000;
export const escapeKms = (gm: number, km: number): number => Math.sqrt((2 * gm) / km);
export const densityKgM3 = (gm: number, km: number): number => (gm * 1e9) / G_SI / ((4 / 3) * Math.PI * (km * 1000) ** 3);

/** Where a pulsar's field would have to turn at the speed of light (km). */
export const lightCylinderKm = (periodS: number): number => (C_KMS * periodS) / (2 * Math.PI);
/** Least mean density that holds a body together at this spin (kg/m³). */
export const spinDensity = (periodS: number): number => (3 * Math.PI) / (G_SI * periodS ** 2);

/** Comoving distance (Mpc) in a flat universe with any H₀ and Ωₘ (Simpson's rule). */
export function comovingIn(z: number, h0: number, om: number): number {
  const n = 200;
  let s = 0;
  for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) / Math.sqrt(om * (1 + (z * i) / n) ** 3 + 1 - om);
  return ((C_KMS / h0) * s * z) / (3 * n);
}

/** How long ago the light of redshift `z` left (Gyr): flat ΛCDM. */
export function lookbackGyr(z: number, h0: number, omegaM: number): number {
  const n = Math.max(200, Math.ceil(z * 200));
  let s = 0;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * z;
    s += 1 / ((1 + x) * Math.sqrt(omegaM * (1 + x) ** 3 + 1 - omegaM));
  }
  return ((s * z) / n) * (977.792 / h0);
}

/** Galactic longitude and latitude (deg) of J2000 RA/Dec. */
export function galactic(raDeg: number, decDeg: number): [number, number] {
  const v = [Math.cos(decDeg * RAD) * Math.cos(raDeg * RAD), Math.cos(decDeg * RAD) * Math.sin(raDeg * RAD), Math.sin(decDeg * RAD)];
  const [x, y, z] = [0, 1, 2].map((r) => v.reduce((s, c, i) => s + EQUATORIAL_TO_GALACTIC[r * 3 + i] * c, 0));
  return [((Math.atan2(y, x) / RAD) + 360) % 360, Math.asin(z) / RAD];
}

/** "05s 35d 17,3sn" parts: hours or degrees, minutes, seconds; rounded without a 60. */
export function sexagesimal(value: number, decimals: number): { sign: string; a: number; b: number; c: string } {
  const unit = 10 ** decimals;
  const total = Math.round(Math.abs(value) * 3600 * unit);
  return { sign: value < 0 ? '−' : '+', a: Math.floor(total / (3600 * unit)), b: Math.floor(total / (60 * unit)) % 60, c: ((total % (60 * unit)) / unit).toFixed(decimals) };
}

/** Straight-line distance of two points and the angle between them as seen from `eye` (deg). Any unit. */
export function between(a: readonly number[], b: readonly number[], eye: readonly number[] = [0, 0, 0]): { distance: number; angleDeg: number } {
  const u = a.map((v, i) => v - eye[i]);
  const w = b.map((v, i) => v - eye[i]);
  const cross = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
  return { distance: Math.hypot(...a.map((v, i) => v - b[i])), angleDeg: Math.atan2(cross, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / RAD };
}
