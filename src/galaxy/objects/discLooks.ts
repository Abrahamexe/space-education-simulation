import { Color } from 'three';
import type { DiscLook } from '../../core/effects/BlackHoleEffect';

/**
 * How the gas round each black hole looks, by how it is fed (accretion theory: Shakura & Sunyaev 1973 for
 * thin discs, Narayan & Yi 1995 for starved, puffed-up flows; the Event Horizon Telescope saw M87* and
 * Sgr A* as the latter). Colours are shown as the eye would tell hotter from cooler, not measured ones.
 */
const c = (r: number, g: number, b: number) => new Color(r, g, b);

/** Starved holes: thin, hot gas in a thick, see-through flow. */
const starved = (gain: number, density = 0.16, warm = c(1, 0.42, 0.12)): DiscLook => ({
  inner: 2.2, outer: 13, gain, doppler: 0.5, hot: c(1, 0.8, 0.55), warm, thick: 0.2, density, clump: 1,
});
/** Well-fed holes: a flat, dense, blazing disc, bluish white inside. */
const quasar = (gain: number, hot = c(0.78, 0.88, 1), warm = c(1, 0.72, 0.42)): DiscLook => ({
  inner: 3, outer: 20, gain, doppler: 0.5, hot, warm, thick: 0.055, density: 1.6, clump: 0.75,
});

const LOOKS: Record<string, DiscLook> = {
  // Sgr A* takes in a hundred-millionth of what it could: a few faint wisps.
  'sgr-a': starved(0.05, 0.1),
  m87: starved(0.8, 0.3, c(1, 0.5, 0.14)),
  m31: starved(0.3, 0.08, c(1, 0.5, 0.25)),
  m104: starved(0.45, 0.16),
  // Centaurus A: a warped, dusty disc being fed by the galaxy it swallowed.
  cena: { inner: 3, outer: 17, gain: 1.15, doppler: 0.45, hot: c(1, 0.86, 0.68), warm: c(1, 0.42, 0.12), thick: 0.1, density: 0.9, clump: 1 },
  herculesa: starved(0.55, 0.2, c(1, 0.4, 0.3)),
  alcyoneus: starved(0.45, 0.16, c(0.9, 0.45, 0.5)),
  // Holm 15A's giant is almost idle in a cluster of old, gas-poor galaxies.
  holm15a: starved(0.32, 0.12, c(1, 0.6, 0.3)),
  q3c273: quasar(1.7),
  ton618: quasar(2.1, c(0.72, 0.85, 1), c(1, 0.8, 0.58)),
  uhz1: quasar(1.5, c(0.85, 0.85, 1), c(1, 0.6, 0.36)),
  // X-ray binaries: small and far hotter.
  cygx1: { inner: 3, outer: 24, gain: 1.7, doppler: 0.55, hot: c(0.68, 0.82, 1), warm: c(0.95, 0.85, 0.8), thick: 0.05, density: 1.5, clump: 0.85 },
  v404cyg: { inner: 3.6, outer: 22, gain: 0.9, doppler: 0.55, hot: c(1, 0.9, 0.76), warm: c(1, 0.5, 0.2), thick: 0.09, density: 0.5, clump: 1 },
  // SS 433 is fed more than it can swallow: the disc swells and blows half of it away.
  ss433: { inner: 3, outer: 24, gain: 1.5, doppler: 0.4, hot: c(0.9, 0.94, 1), warm: c(1, 0.62, 0.36), thick: 0.26, density: 1.2, clump: 1 },
};

const FALLBACK: DiscLook = { inner: 3, outer: 18, gain: 1.2, doppler: 0.45, hot: c(1, 0.92, 0.78), warm: c(1, 0.48, 0.14), thick: 0.08, density: 1, clump: 1 };

/** The disc of a hole, by the id of its object. */
export function discLook(id: string): DiscLook {
  return LOOKS[id] ?? FALLBACK;
}
