/**
 * A journey at a steady push: the ship speeds up half the way and slows down the other half, those aboard feeling
 * the same weight throughout. Years and light years, so c = 1. (Misner, Thorne & Wheeler, §6.2.)
 */

/** One g in light years per year². */
export const ONE_G = (9.80665 * 365.25 * 86400) / 299_792_458;

export interface Trip {
  ly: number;
  a: number;
  /** Years aboard and at home, for the whole way. */
  ship: number;
  home: number;
  /** At the middle of the way. */
  topGamma: number;
}

export interface Moment {
  /** Years at home since the start, light years flown. */
  home: number;
  gone: number;
  left: number;
  gamma: number;
  beta: number;
  /** 1 − β without the loss of digits. */
  slack: number;
  braking: boolean;
}

export function trip(ly: number, a = ONE_G): Trip {
  const topGamma = 1 + (a * ly) / 2;
  const half = Math.acosh(topGamma) / a;
  return { ly, a, ship: 2 * half, home: (2 * Math.sinh(a * half)) / a, topGamma };
}

/** How things stand after `ship` years aboard. */
export function moment(t: Trip, ship: number): Moment {
  const s = Math.min(t.ship, Math.max(0, ship));
  const braking = s > t.ship / 2;
  // The second half is the first played backwards.
  const k = braking ? t.ship - s : s;
  const gamma = Math.cosh(t.a * k);
  const way = (gamma - 1) / t.a;
  const time = Math.sinh(t.a * k) / t.a;
  const beta = Math.tanh(t.a * k);
  return { home: braking ? t.home - time : time, gone: braking ? t.ly - way : way, left: braking ? way : t.ly - way, gamma, beta, slack: 1 / (gamma * gamma * (1 + beta)), braking };
}

/**
 * Light from a direction at angle θ from the way ahead (for those at rest), as met aboard: the cosine of the angle it
 * is seen at, and the factor its frequency is raised by.
 */
export function aberrate(cos: number, m: Pick<Moment, 'beta' | 'slack' | 'gamma'>): { cos: number; shift: number } {
  // 1 + β cos θ, kept exact behind the ship where both terms nearly cancel.
  const q = 1 + cos - m.slack * cos;
  return { cos: Math.min(1, Math.max(-1, 1 - (m.slack * (1 - cos)) / q)), shift: m.gamma * q };
}

/** A share of the speed of light with as many nines as it takes ("99,9998"). */
export function speedDigits(slack: number): number {
  return Math.min(9, Math.max(1, Math.ceil(-Math.log10(slack * 100)) + 1));
}
