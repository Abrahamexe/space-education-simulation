/**
 * The Milky Way's outer disc out of the plane, as measured:
 *  - Warp: an S-shaped bend fitted to Cepheids by Chen et al. 2019 (Nature Astronomy 3, 320),
 *    z = 0.148 (R − 12.2)^1.33 sin(φ − 17.5°) kpc: flat to 12 kpc, ~2.3 kpc at 20 kpc, up on the
 *    side the disc rotates towards, down on the other. Its line of nodes precesses prograde at
 *    ~10.9 km/s/kpc (Poggio et al. 2020, Nature Astronomy 4, 590): one turn per ~560 Myr.
 *  - Corrugation: a small vertical wave (≲ 0.2 kpc) travelling outwards through the outer disc
 *    (Xu et al. 2015; Gaia's "great wave", Poggio et al. 2025).
 * Inside 9 kpc nothing moves (the Sun at 8.2 kpc and the objects drawn round it stay put).
 * The view turns with the spiral arms and the Sun (GalaxyView), `turn` radians so far: the warp, which
 * goes round more slowly, falls behind by as much.
 * φ: Galactocentric azimuth, 0 towards the Sun, increasing towards l = 90° (direction of rotation).
 * Time: galaxy view seconds × multiplier; 1 s at 1× is MYR_PER_S million years.
 *
 * Inside the disc the matter circles by the flat rotation curve (236 km/s at the Sun, Reid et al. 2019;
 * the rise in the inner 2 kpc is simplified) while the arms keep their shape: a density wave turning
 * about as fast as the Sun does (~28 km/s/kpc, Dias et al. 2019). So gas and stars near the centre run
 * ahead through the arms and those outside fall behind. The bar turns with the arms here (in truth faster).
 *
 * discWaveKpc is the tested reference; DISC_WAVE_GLSL is the same formula for the vertex shaders,
 * DISC_KPC_GLSL for the volume (in its picture frame), with the flow.
 */

/** Galaxy time shown per second at 1× (Myr). */
export const MYR_PER_S = 1;
/** One turn of the warp's line of nodes (Myr): 2π / 10.86 km/s/kpc. */
export const WARP_PRECESSION_MYR = 565;
const WARP_A = 0.148;
const WARP_R0 = 12.2;
const WARP_B = 1.33;
const WARP_PHI0 = (17.5 * Math.PI) / 180;
const WAVE_KPC = 0.18;
const WAVELENGTH_KPC = 3.5;
/** Outward phase speed of the corrugation (kpc/Myr, ~20 km/s). */
const WAVE_SPEED = 0.02;

/** Circular speed (kpc/Myr) and the radius (kpc) inside which the curve falls to the centre. */
const V_KPC_MYR = 236 * 1.022_712e-3;
const V_CORE = 1.2;
/** Lifetime of a cloud or star field in the flow (Myr) before it is drawn anew: no endless winding-up. */
const FLOW_MYR = 48;

/** Angular speed of the disc's matter (rad/Myr) at radius R (kpc). */
export const discOmega = (R: number): number => V_KPC_MYR / Math.hypot(R, V_CORE);
/** Turn of the arms, and of the view with them (rad/Myr): the Sun's own, one turn in ~215 Myr. */
export const PATTERN_OMEGA = discOmega(8.178);

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Height above the mid-plane (kpc) at radius R (kpc), azimuth phi (rad), view time t (s at 1×), view turned by `turn` (rad). */
export function discWaveKpc(R: number, phi: number, t: number, turn = 0): number {
  if (R < 9) return 0;
  const myr = t * MYR_PER_S;
  const d = Math.max(R - WARP_R0, 0);
  const warp = d > 0 ? WARP_A * Math.pow(d, WARP_B) * Math.sin(phi + turn - WARP_PHI0 - (2 * Math.PI * myr) / WARP_PRECESSION_MYR) : 0;
  const env = WAVE_KPC * smooth(9, 11, R) * (1 - smooth(18, 22, R));
  const corr = env * Math.sin((2 * Math.PI * (R - WAVE_SPEED * myr)) / WAVELENGTH_KPC + phi);
  return warp + corr;
}

/**
 * GLSL twin. Uniforms: uWaveOn (0/1), uWaveT (s at 1×), uTurn (rad), uGalCentre (scene pc), uGalN (north pole),
 * uGalX (centre → Sun), uGalY (direction of rotation at the Sun). discWaveDz(world) → offset along uGalN (pc).
 */
export const DISC_WAVE_GLSL = /* glsl */ `
uniform float uWaveOn;
uniform float uWaveT;
uniform float uTurn;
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
  float myr = uWaveT * ${MYR_PER_S.toFixed(3)};
  float d = max(R - ${WARP_R0.toFixed(2)}, 0.0);
  // pow only of a positive base (GLSL pow(0, b) is undefined on some GPUs).
  float warp = d > 0.0 ? ${WARP_A.toFixed(3)} * pow(d, ${WARP_B.toFixed(2)}) * sin(phi + uTurn - ${WARP_PHI0.toFixed(5)} - 6.2831853 * myr / ${WARP_PRECESSION_MYR.toFixed(1)}) : 0.0;
  float env = ${WAVE_KPC.toFixed(3)} * smoothstep(9.0, 11.0, R) * (1.0 - smoothstep(18.0, 22.0, R));
  float corr = env * sin(6.2831853 * (R - ${WAVE_SPEED.toFixed(3)} * myr) / ${WAVELENGTH_KPC.toFixed(2)} + phi);
  return (warp + corr) * 1000.0;
}
`;

/**
 * For the volume's shaders (kpc; picture frame: x right, y up, the Sun at −y, rotation clockwise).
 * wave(p, R): height of the disc. The flow is two overlapping generations of clouds (phase 0 and 0.5),
 * each fading in, drawn along by the rotation and fading out: flowAngle(R, phase) is how far it has
 * turned past the arms, flowShear how strongly that shears it, flowWeight its share (the two add to 1).
 */
export const DISC_KPC_GLSL = /* glsl */ `
uniform float uWaveOn;
uniform float uWaveT;
uniform float uTurn;
uniform float uFlowT;

float wave(vec2 p, float R) {
  if (uWaveOn < 0.5 || R < 9.0) return 0.0;
  float phi = atan(-p.x, -p.y);
  float d = max(R - ${WARP_R0.toFixed(2)}, 0.0);
  float warp = d > 0.0 ? ${WARP_A.toFixed(3)} * pow(d, ${WARP_B.toFixed(2)}) * sin(phi + uTurn - ${WARP_PHI0.toFixed(5)} - 6.2831853 * uWaveT / ${WARP_PRECESSION_MYR.toFixed(1)}) : 0.0;
  float env = ${WAVE_KPC.toFixed(3)} * smoothstep(9.0, 11.0, R) * (1.0 - smoothstep(18.0, 22.0, R));
  return warp + env * sin(6.2831853 * (R - ${WAVE_SPEED.toFixed(3)} * uWaveT) / ${WAVELENGTH_KPC.toFixed(2)} + phi);
}

// Clockwise by a (the disc's own sense, the Sun at -y).
vec2 cw(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x + s * p.y, c * p.y - s * p.x);
}

float flowAge(float phase) { return (fract(uFlowT / ${FLOW_MYR.toFixed(1)} + phase) - 0.5) * ${FLOW_MYR.toFixed(1)}; }
float flowCycle(float phase) { return mod(floor(uFlowT / ${FLOW_MYR.toFixed(1)} + phase), 32.0) + phase; }
float flowWeight(float phase) { return 1.0 - abs(2.0 * fract(uFlowT / ${FLOW_MYR.toFixed(1)} + phase) - 1.0); }
float flowAngle(float R, float phase) {
  return (${V_KPC_MYR.toFixed(6)} / sqrt(R * R + ${(V_CORE * V_CORE).toFixed(3)}) - ${PATTERN_OMEGA.toFixed(6)}) * flowAge(phase);
}
// R times the change of that angle with R.
float flowShear(float R, float phase) {
  float q = R * R + ${(V_CORE * V_CORE).toFixed(3)};
  return -${V_KPC_MYR.toFixed(6)} * R * R / (q * sqrt(q)) * flowAge(phase);
}
`;
