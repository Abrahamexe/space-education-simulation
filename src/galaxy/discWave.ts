/**
 * Vertical motion of the Milky Way's outer disc: the warp (the disc bends up on one side and down on
 * the other beyond ~10 kpc, ~1–2 kpc at the edge; e.g. Chen et al. 2019) slowly turning, plus a
 * corrugation crest that runs round and outwards through the disc like a stadium wave (Gaia's
 * "great wave", Poggio et al. 2025, A&A). Zero inside 9 kpc: the Sun's neighbourhood and
 * the objects drawn there stay put. Time is the galaxy view's clock times its speed (1×/10×/100×);
 * one corrugation cycle takes WAVE_PERIOD_S seconds at 1× (the real period is ~10⁸ years).
 *
 * discWaveKpc is the reference; DISC_WAVE_GLSL is the same formula for the vertex shaders.
 */

/** Seconds per corrugation cycle at 1×. */
export const WAVE_PERIOD_S = 80;
/** Seconds per turn of the warp's line of nodes at 1×. */
export const WARP_PERIOD_S = 800;
const WAVELENGTH_KPC = 4;
const CORRUGATION_KPC = 0.3;
const WARP_MAX_KPC = 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Height above the mid-plane (kpc) at galactocentric radius R (kpc), azimuth phi (rad, 0 = Sun), time t (s). */
export function discWaveKpc(R: number, phi: number, t: number): number {
  if (R < 9) return 0;
  const d = Math.max(R - 10, 0);
  const warp = Math.min(WARP_MAX_KPC, 0.07 * d * d) * Math.sin(phi - (2 * Math.PI * t) / WARP_PERIOD_S);
  const env = CORRUGATION_KPC * smooth(9, 12, R) * (1 - smooth(19, 25, R));
  const corr = env * Math.sin((2 * Math.PI * R) / WAVELENGTH_KPC - phi - (2 * Math.PI * t) / WAVE_PERIOD_S);
  return warp + corr;
}

/**
 * GLSL twin. Uniforms: uWaveOn (0/1), uWaveT (s), uGalCentre (scene pc), uGalN (north pole),
 * uGalX (centre → Sun), uGalY (rotation direction). discWaveDz(world) → offset along uGalN (pc).
 */
export const DISC_WAVE_GLSL = /* glsl */ `
uniform float uWaveOn;
uniform float uWaveT;
uniform vec3 uGalCentre;
uniform vec3 uGalN;
uniform vec3 uGalX;
uniform vec3 uGalY;

float discWaveDz(vec3 world) {
  if (uWaveOn < 0.5) return 0.0;
  vec3 rel = world - uGalCentre;
  vec3 inPlane = rel - uGalN * dot(rel, uGalN);
  float R = length(inPlane) * 0.001;
  if (R < 9.0) return 0.0;
  float phi = atan(dot(inPlane, uGalY), dot(inPlane, uGalX));
  float d = max(R - 10.0, 0.0);
  float warp = min(${WARP_MAX_KPC.toFixed(1)}, 0.07 * d * d) * sin(phi - 6.2831853 * uWaveT / ${WARP_PERIOD_S.toFixed(1)});
  float env = ${CORRUGATION_KPC.toFixed(2)} * smoothstep(9.0, 12.0, R) * (1.0 - smoothstep(19.0, 25.0, R));
  float corr = env * sin(6.2831853 * R / ${WAVELENGTH_KPC.toFixed(1)} - phi - 6.2831853 * uWaveT / ${WAVE_PERIOD_S.toFixed(1)});
  return (warp + corr) * 1000.0;
}
`;
