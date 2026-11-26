/**
 * Motion blur for beams spinning faster than the screen can show: within one frame the beam sweeps
 * `sweep` radians (capped at a full turn), and is drawn as that many copies spread over the arc —
 * what a camera exposing for one frame would record. Dimmer per copy, so the smear averages out.
 */

export const MAX_COPIES = 32;
/** Sweep per frame (rad) below which the beam is drawn sharp. */
const SHARP = 0.08;

export function spinBlur(dtS: number, periodS: number): { sweep: number; copies: number; intensity: number } {
  const sweep = Math.min(2 * Math.PI, (2 * Math.PI * Math.max(0, dtS)) / periodS);
  if (!(sweep > SHARP)) return { sweep, copies: 1, intensity: 1 };
  const copies = Math.min(MAX_COPIES, Math.ceil(sweep / SHARP));
  // Exposure average (1/copies) lifted a little so a full smear stays visible.
  return { sweep, copies, intensity: Math.min(1, 2.5 / copies) };
}
