/**
 * Two compact bodies spiralling into each other: the wave they send, from their masses alone. The spiral is Einstein's
 * quadrupole formula (Peters 1964); the end is joined smoothly to the ring of the hole that is left (Berti, Cardoso &
 * Will 2006, with its spin from Barausse & Rezzolla 2009, both for holes without spin of their own). A sketch of the
 * wave, close to the measured one, not the template the detectors use.
 */

/** GM☉/c³ (s) and GM☉/c² (km). */
export const SUN_S = 4.925_490_947e-6;
export const SUN_KM = 1.476_625;

export interface Pair {
  /** Suns, the heavier first. */
  m1: number;
  m2: number;
  /** What is left, when measured. */
  mf?: number | null;
  /** Redshift: the wave arrives lower by 1 + z. */
  z: number;
}

/** Lighter than any black hole that a star leaves: drawn and ended as neutron stars. */
export const isStar = (m: number): boolean => m < 2.5;
/** A neutron star's radius (km): 11–13 by NICER and GW170817. */
export const STAR_KM = 12;

export interface Wave {
  chirpS: number;
  /** All in the frame of the bodies themselves: frequency where the spiral ends, of the ring, and how fast that dies (s). */
  fEnd: number;
  fRing: number;
  damp: number;
  /** Radius a body has, in km (a hole's horizon without spin). */
  radii: readonly [number, number];
  left: number;
}

export function wave(p: Pair): Wave {
  const M = p.m1 + p.m2;
  const eta = (p.m1 * p.m2) / (M * M);
  const chirpS = eta ** 0.6 * M * SUN_S;
  const left = p.mf ?? M * (1 - 0.057 * 4 * eta * (4 * eta));
  const spin = Math.sqrt(12) * eta - 3.871 * eta ** 2 + 4.028 * eta ** 3;
  const ms = left * SUN_S;
  const fRing = (1.5251 - 1.1568 * (1 - spin) ** 0.1292) / (2 * Math.PI * ms);
  const quality = 0.7 + 1.4187 * (1 - spin) ** -0.499;
  const radii = [p.m1, p.m2].map((m) => (isStar(m) ? STAR_KM : 2 * m * SUN_KM)) as [number, number];
  // Holes: a little short of the ring. With a star: where the two touch.
  const touch = Math.sqrt((M * SUN_KM) / (radii[0] + radii[1])) ** 3 / (Math.PI * M * SUN_S);
  return { chirpS, fEnd: isStar(p.m2) ? Math.min(touch, 0.8 * fRing) : 0.55 * fRing, fRing, damp: quality / (Math.PI * fRing), radii, left };
}

/** Seconds a spiral still lasts from a wave frequency, and the frequency so many seconds before the end. */
export const timeLeft = (w: Wave, f: number): number => (5 / 256) * w.chirpS * (Math.PI * w.chirpS * f) ** (-8 / 3);
export const freqAt = (w: Wave, s: number): number => ((5 * w.chirpS) / (256 * s)) ** (3 / 8) / (Math.PI * w.chirpS);

/** Frequency and strength (1 where the spiral ends) at `t` seconds from that end; before it, t < 0. */
export function at(w: Wave, t: number): { f: number; a: number } {
  if (t <= 0) {
    const f = freqAt(w, timeLeft(w, w.fEnd) - t);
    return { f, a: (f / w.fEnd) ** (2 / 3) };
  }
  // Slope of the frequency at the join: the curve goes on without a kink and settles on the ring.
  const slope = ((3 / 8) * w.fEnd) / timeLeft(w, w.fEnd);
  const f = w.fRing - (w.fRing - w.fEnd) * Math.exp((-t * slope) / (w.fRing - w.fEnd));
  const lag = w.damp * Math.atanh(Math.min(0.9, ((2 / 3) * slope * w.damp) / w.fEnd));
  return { f, a: Math.cosh(lag / w.damp) / Math.cosh((t - lag) / w.damp) };
}

/** Distance between the two (km), by Kepler, at a wave frequency (the orbit turns at half of it). */
export const apart = (p: Pair, f: number): number => Math.cbrt((((p.m1 + p.m2) * SUN_S) / (Math.PI * f) ** 2)) * 299_792.458;

/** The wave as it arrives here, as sound samples: at most `most` seconds, from `low` Hz up. `pitch`: raised so many times. */
export function samples(p: Pair, rate: number, most: number, low: number, pitch = 1): { data: Float32Array<ArrayBuffer>; end: number; from: number } {
  const w = wave(p);
  const slow = 1 + p.z;
  const lead = Math.min(most, timeLeft(w, low * slow) * slow - timeLeft(w, w.fEnd) * slow);
  const tail = Math.min(0.5, 9 * w.damp * slow);
  // Raising the pitch keeps the length: only the ear is served, the time stays the real one.
  const n = Math.ceil((lead + tail) * rate);
  const data = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const { f, a } = at(w, (i / rate - lead) / slow);
    phase += (2 * Math.PI * (f / slow) * pitch) / rate;
    const fade = Math.min(1, i / (rate * Math.min(0.15, lead * 0.3)), (n - 1 - i) / (rate * 0.004));
    data[i] = a * fade * Math.sin(phase);
  }
  return { data, end: lead, from: at(w, -lead / slow).f / slow };
}
