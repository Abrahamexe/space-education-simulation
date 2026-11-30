/**
 * Single-scattering atmosphere (Nishita 1993 style): Rayleigh + Mie with exponential profiles and an
 * ozone layer (Chappuis band, the blue of twilight), the Earth's shadow included, so day, sunset,
 * blue hour and the shadow belt come out of the same equations. The shader (SKY_GLSL) and this
 * TypeScript copy share the constants; the TypeScript side gives the eye adaptation and the
 * transmittance (reddening, dimming) for the Sun, Moon and planets near the horizon.
 *
 * Units: metres; radiance relative to the Sun's irradiance = 1.
 */

export const ATMO = {
  earthR: 6_360e3,
  topR: 6_420e3,
  hR: 8_000,
  hM: 1_200,
  /** Rayleigh scattering at sea level for 680 / 550 / 440 nm (1/m). */
  betaR: [5.8e-6, 13.5e-6, 33.1e-6] as const,
  /** Mie scattering (clear air, 1/m); extinction is 1.11× (absorbing aerosol). */
  betaM: 21e-6,
  mieG: 0.76,
  /** Ozone absorption (1/m at peak density), tent profile 10–40 km. */
  betaO: [0.65e-6, 1.881e-6, 0.085e-6] as const,
} as const;

type V3 = [number, number, number];

function raySphere(oy: number, dy: number, r: number): number {
  // Origin (0, oy, 0), unit direction; far intersection distance or −1.
  const b = oy * dy;
  const c = oy * oy - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  return -b + s;
}

function hitsEarth(px: number, py: number, pz: number, dx: number, dy: number, dz: number): boolean {
  const b = px * dx + py * dy + pz * dz;
  const c = px * px + py * py + pz * pz - ATMO.earthR * ATMO.earthR;
  if (b > 0) return false;
  return b * b - c > 0;
}

function ozone(h: number): number {
  return Math.max(0, 1 - Math.abs(h - 25_000) / 15_000);
}

/** Optical depths (Rayleigh, Mie, ozone) from a point along `d` to the top of the atmosphere. */
function opticalDepth(px: number, py: number, pz: number, dx: number, dy: number, dz: number, steps: number): V3 {
  // Distance to the outer sphere from an arbitrary point.
  const b = px * dx + py * dy + pz * dz;
  const c = px * px + py * py + pz * pz - ATMO.topR * ATMO.topR;
  const t = -b + Math.sqrt(Math.max(0, b * b - c));
  const ds = t / steps;
  let r = 0;
  let m = 0;
  let o = 0;
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) * ds;
    const h = Math.hypot(px + dx * s, py + dy * s, pz + dz * s) - ATMO.earthR;
    r += Math.exp(-h / ATMO.hR) * ds;
    m += Math.exp(-h / ATMO.hM) * ds;
    o += ozone(h) * ds;
  }
  return [r, m, o];
}

/** Fraction of light reaching the observer from outside the atmosphere along `dir` (view frame, y up). */
export function transmittance(dir: V3, heightM = 0): V3 {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const d: V3 = [dir[0] / len, dir[1] / len, dir[2] / len];
  const oy = ATMO.earthR + heightM + 1;
  if (hitsEarth(0, oy, 0, d[0], d[1], d[2]) && d[1] < -0.02) return [0, 0, 0];
  const [r, m, o] = opticalDepth(0, oy, 0, d[0], d[1], d[2], 24);
  return [0, 1, 2].map((i) => Math.exp(-(ATMO.betaR[i] * r + ATMO.betaM * 1.11 * m + ATMO.betaO[i] * o))) as V3;
}

/**
 * Sky radiance seen along `dir` with the Sun along `sun` (both view frame). Same model as the shader,
 * coarser; used for the eye adaptation.
 */
export function skyRadiance(dir: V3, sun: V3, heightM = 0): V3 {
  const oy = ATMO.earthR + heightM + 1;
  const [dx, dy, dz] = dir;
  const tMax = raySphere(oy, dy, ATMO.topR);
  const steps = 12;
  const ds = tMax / steps;
  const sumR: V3 = [0, 0, 0];
  const sumM: V3 = [0, 0, 0];
  const depth: V3 = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) * ds;
    const px = dx * s;
    const py = oy + dy * s;
    const pz = dz * s;
    const h = Math.hypot(px, py, pz) - ATMO.earthR;
    if (h < 0) break;
    const dr = Math.exp(-h / ATMO.hR) * ds;
    const dm = Math.exp(-h / ATMO.hM) * ds;
    const dO = ozone(h) * ds;
    depth[0] += dr;
    depth[1] += dm;
    depth[2] += dO;
    if (hitsEarth(px, py, pz, sun[0], sun[1], sun[2])) continue;
    const l = opticalDepth(px, py, pz, sun[0], sun[1], sun[2], 6);
    for (let c = 0; c < 3; c++) {
      const tau =
        ATMO.betaR[c] * (depth[0] + l[0]) + ATMO.betaM * 1.11 * (depth[1] + l[1]) + ATMO.betaO[c] * (depth[2] + l[2]);
      const att = Math.exp(-tau);
      sumR[c] += att * dr;
      sumM[c] += att * dm;
    }
  }
  const mu = dx * sun[0] + dy * sun[1] + dz * sun[2];
  const pR = (3 / (16 * Math.PI)) * (1 + mu * mu);
  const g = ATMO.mieG;
  const pM = (3 / (8 * Math.PI)) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  return [0, 1, 2].map((c) => sumR[c] * ATMO.betaR[c] * pR + sumM[c] * ATMO.betaM * pM) as V3;
}

export function luminance(c: V3): number {
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** The Moon's light relative to the Sun's: full Moon ≈ 1 / 400 000, scaled by phase (Lambert-ish). */
export function moonLightFactor(phaseFraction: number): number {
  return 2.5e-6 * Math.pow(Math.max(0, phaseFraction), 1.5);
}
