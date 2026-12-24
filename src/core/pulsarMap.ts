/** The pulsar map of the Pioneer plaques and the Voyager record: its unit of time and its way of telling the date. */

/** One period of neutral hydrogen's 1420.405751768 MHz transition (s): the map's unit, drawn as the two circles. */
export const HYDROGEN_S = 1 / 1420405751.768;
const YEAR_S = 365.25 * 86400;

export interface MapPulsar {
  name: string;
  ra: number;
  dec: number;
  /** pc, and how it is known: 'D' from the radio pulse's dispersion alone. */
  dist: number;
  how: string;
  /** Period on 3 March 1972 (s) and how much it grows each second. */
  p72: number;
  p1: number;
  /** Width of the pulse at half its height (s). */
  w50: number | null;
}

/** A period in hydrogen units as the map writes it, in binary. */
export const binary = (periodS: number) => Math.round(periodS / HYDROGEN_S).toString(2);

/** The period `years` after 1972, slowing as a turning magnet in empty space does (P·Ṗ constant). */
export const periodAfter = (p: Pick<MapPulsar, 'p72' | 'p1'>, years: number) => Math.sqrt(p.p72 ** 2 + 2 * p.p72 * p.p1 * years * YEAR_S);

/** The other way round: how long ago the map was made, from a period measured now. */
export const yearsFrom = (p: Pick<MapPulsar, 'p72' | 'p1'>, period: number) => (period ** 2 - p.p72 ** 2) / (2 * p.p72 * p.p1 * YEAR_S);
