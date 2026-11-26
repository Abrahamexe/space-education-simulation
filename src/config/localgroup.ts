import type { MilkyWay, Nfw } from '../localgroup/physics/potential.ts';
import { tx } from '../i18n/core.ts';

/**
 * Local Group parameters. Every number carries its source (shown in the evidence panel).
 * Coordinates: Galactocentric, kpc; the Sun sits at x = -8.18 kpc (GRAVITY 2019).
 */

export interface Sourced<T> {
  value: T;
  err?: T;
  ref: string;
  arxiv: string;
}

export const SUN_X_KPC = -8.18;

export const MW: Sourced<MilkyWay> = {
  value: { halo: { m200: 1.0e12, c: 11 }, discM: 6.8e10, discA: 3.0, discB: 0.28, bulgeM: 5e9, bulgeA: 1.0 },
  ref: tx('Hale: Cautun ve ark. 2020 (M200 ≈ 1,0×10¹² M☉); disk ve şişkinlik: Bovy 2015 (MWPotential2014)'),
  arxiv: '1911.04557',
};

export type HaloId = 'mw' | 'm31' | 'm33' | 'lmc';

export const HALOS: Record<HaloId, { name: string; nfw: Sourced<Nfw>; posKpc: [number, number, number] }> = {
  mw: { name: tx('Samanyolu'), nfw: { value: MW.value.halo, ref: MW.ref, arxiv: MW.arxiv }, posKpc: [0, 0, 0] },
  m31: {
    name: 'Andromeda (M31)',
    nfw: { value: { m200: 1.5e12, c: 9 }, ref: tx('Patel, Besla ve Sohn 2017 (M_vir ≈ 1,5×10¹² M☉)'), arxiv: '1609.04823' },
    posKpc: [-378.9, 612.7, -283.1],
  },
  m33: {
    name: tx('Üçgen (M33)'),
    nfw: { value: { m200: 2.5e11, c: 10 }, ref: tx('Patel, Besla ve Sohn 2017 (M_vir ≈ 2,5×10¹¹ M☉)'), arxiv: '1609.04823' },
    posKpc: [-476.1, 491.1, -412.9],
  },
  lmc: {
    name: tx('Büyük Macellan Bulutu'),
    nfw: { value: { m200: 1.38e11, c: 9 }, ref: tx('Erkal ve ark. 2019 (Orphan akıntısından 1,38×10¹¹ M☉)'), arxiv: '1812.08192' },
    posKpc: [-1.1, -41.1, -27.9],
  },
};

const KPG = 1.02271; // km/s -> kpc/Gyr
const phase = (pos: [number, number, number], velKms: [number, number, number]) =>
  Float64Array.from([...pos, ...velKms.map((v) => v * KPG)]);

/** Sagittarius dwarf today: Galactocentric position, velocity and bound mass. */
export const SGR: Sourced<{ state: Float64Array; massSun: number }> = {
  value: { state: phase([17.5, 2.5, -6.5], [237.9, -24.3, 209.0]), massSun: 4e8 },
  ref: tx('Vasiliev ve Belokurov 2021 (Sgr çekirdeğinin konumu, hızı ve bağlı kütlesi)'),
  arxiv: '2006.02929',
};

/** LMC today (Kallivayalil et al. 2013 proper motions). */
export const LMC_NOW: Sourced<{ state: Float64Array }> = {
  value: { state: phase([-1.1, -41.1, -27.9], [-57, -226, 221]) },
  ref: tx('Kallivayalil ve ark. 2013 (HST öz hareketleri)'),
  arxiv: '1301.0832',
};

export interface BodyObs {
  pos: [number, number, number];
  vel: [number, number, number];
  m200: number;
  /** 1-sigma errors: mass in dex, distance as a fraction, each velocity component in km/s. */
  dexErr: number;
  distErr: number;
  velErr: number;
}

const unit = (v: number[]) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n) as [number, number, number];
};
/** Tangential direction of M31's motion: van der Marel 2012 velocity minus its radial part. */
const m31TanDir = (() => {
  const r = unit(HALOS.m31.posKpc);
  const v = [66.1, -76.3, 45.1];
  const vr = v[0] * r[0] + v[1] * r[1] + v[2] * r[2];
  return unit(v.map((x, i) => x - vr * r[i]));
})();

/** Present-day Local Group used by the M31 future ensemble (Galactocentric, kpc, km/s). */
export const M31_OBS: Sourced<Record<HaloId, BodyObs> & { m31: BodyObs & { vRad: number; vRadErr: number; vTan: number; vTanErr: number; tanDir: [number, number, number] } }> = {
  value: {
    mw: { pos: [0, 0, 0], vel: [0, 0, 0], m200: HALOS.mw.nfw.value.m200, dexErr: 0.1, distErr: 0, velErr: 0 },
    m31: {
      pos: HALOS.m31.posKpc, vel: [0, 0, 0], m200: HALOS.m31.nfw.value.m200, dexErr: 0.1, distErr: 0.05, velErr: 0,
      vRad: -109.3, vRadErr: 4.4, vTan: 57, vTanErr: 33, tanDir: m31TanDir,
    },
    m33: { pos: HALOS.m33.posKpc, vel: [43.1, 101.3, 138.8], m200: HALOS.m33.nfw.value.m200, dexErr: 0.15, distErr: 0.05, velErr: 20 },
    lmc: { pos: HALOS.lmc.posKpc, vel: [-57, -226, 221], m200: HALOS.lmc.nfw.value.m200, dexErr: 0.15, distErr: 0.02, velErr: 10 },
  },
  ref: tx('M31 hızı: van der Marel ve ark. 2019 (v_r −109,3 ± 4,4; v_t 57 ± 33 km/s); yöntem: Sawala ve ark. 2025'),
  arxiv: '2408.00064',
};

/** Visible (baryonic) masses used by the evidence stops' "visible vs required" bars. */
export const VISIBLE = {
  /** Milky Way + M31: stars and cold gas. */
  pair: {
    value: 1.8e11,
    ref: tx('Samanyolu yıldızları 6,1×10¹⁰ M☉ (Licquia ve Newman 2015) + M31 yıldızları ~1×10¹¹ M☉ (Tamm ve ark. 2012) + soğuk gaz ~2×10¹⁰ M☉'),
    arxiv: '1407.1078',
  },
  /** Milky Way: stars and cold gas. */
  mw: { value: 7e10, ref: tx('Bland-Hawthorn ve Gerhard 2016 (yıldızlar ~5×10¹⁰ + gaz ~1×10¹⁰ M☉; yuvarlatılmış)'), arxiv: '1602.07702' },
  /** Stellar mass-to-light ratio for old dwarf populations (V band). */
  upsilonStar: 2,
} as const;

/** Leo I: Galactocentric distance from the catalogue; 3D speed with its proper motion (Sohn et al. 2013). */
export const LEO1_SPEED: Sourced<{ vKms: number; errKms: number }> = {
  value: { vKms: 196, errKms: 19 },
  ref: tx('Sohn ve ark. 2013 (HST öz hareketi: radyal 167,9, teğet ~101 km/s)'),
  arxiv: '1210.6039',
};

/** LMC visible mass: stars + H I. */
export const LMC_VISIBLE: Sourced<number> = {
  value: 3.2e9,
  ref: tx('Yıldızlar 2,7×10⁹ M☉ (van der Marel ve ark. 2002) + H I 0,46×10⁹ M☉ (Staveley-Smith ve ark. 2003)'),
  arxiv: 'astro-ph/0205161',
};
