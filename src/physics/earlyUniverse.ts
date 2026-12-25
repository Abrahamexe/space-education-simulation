/**
 * The universe's size and heat at any age, its light counted in: before some hundred thousand years light weighed as much
 * as matter, and the expansion ran otherwise than matter alone would have it. Flat ΛCDM, Planck 2018 (rounded):
 * H0 = 67.7, Ωm = 0.31, light and neutrinos 9.1e-5.
 */
const H0 = 0.0693; // 1/Gyr
const OM = 0.31;
const OL = 0.69;
const EQUAL = 9.1e-5 / OM;
/** The sky's temperature today (K): Fixsen 2009. */
export const T0 = 2.7255;

/** Gyr since the Big Bang at a size (today: 1). */
export function ageAt(a: number): number {
  const matter = (2 / (3 * H0 * Math.sqrt(OL))) * Math.asinh(Math.sqrt(OL / OM) * a ** 1.5);
  // What light adds to matter's pull, exact for the two together; long settled when dark energy begins to tell.
  const k = 2 / (3 * H0 * Math.sqrt(OM));
  return matter + k * ((a - 2 * EQUAL) * Math.sqrt(a + EQUAL) + 2 * EQUAL ** 1.5 - a ** 1.5);
}

/** The size at an age (Gyr). */
export function sizeAt(gyr: number): number {
  let [lo, hi] = [-6, 0.1];
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (ageAt(10 ** m) < gyr) lo = m;
    else hi = m;
  }
  return 10 ** ((lo + hi) / 2);
}

export const NOW_GYR = ageAt(1);
