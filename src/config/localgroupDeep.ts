import type { DepthSpec } from './deepsky';

/**
 * How the Local Group's members are built in 3-D on the universe map (up close, from their whole
 * photographs: universe/LocalGroupDeep.ts). The shape of each picture's light (major-axis angle,
 * axis ratio, 90 % light radius) is measured by scripts/build-localgroup.mjs; the kind of body
 * and, where the photo's light misleads (foreground stars, bars), the inclination are published:
 *  - disc: a rotating disc tilted by its inclination (spirals, disc irregulars);
 *  - edge: a disc seen nearly edge-on (NGC 55);
 *  - sph: a spheroid of old stars (dwarf ellipticals and spheroidals, M32);
 *  - deep: an irregular cloud deeper than it is wide (the SMC, ~5–20 kpc along the line of sight);
 *  - irr: an irregular cloud (no measurable orientation) a third as deep as wide, cut at its outline:
 *    dwarf irregulars are thick, puffed-up systems, not thin discs. The depth is an estimate.
 */
type Shape = 'disc' | 'edge' | 'sph' | 'deep' | 'irr';

const SHAPES: Record<string, { shape: Shape; incDeg?: number }> = {
  // Inclinations: M31 77° (Walterbos & Kennicutt 1987), M33 55° (Corbelli & Schneider 1997),
  // LMC 34.7° (van der Marel & Kallivayalil 2014), NGC 300 40° (Puche+ 1990),
  // NGC 3109 75° (Jobin & Carignan 1990), WLM 74° (Leaman+ 2012).
  m31: { shape: 'disc', incDeg: 77 },
  m33: { shape: 'disc', incDeg: 55 },
  lmc: { shape: 'disc', incDeg: 34.7 },
  smc: { shape: 'deep' },
  m32: { shape: 'sph' },
  ngc205: { shape: 'sph' },
  ngc185: { shape: 'sph' },
  ngc147: { shape: 'sph' },
  fornax: { shape: 'sph' },
  sculptor: { shape: 'sph' },
  ngc6822: { shape: 'disc' },
  ic1613: { shape: 'disc' },
  ic10: { shape: 'irr' },
  wlm: { shape: 'disc', incDeg: 74 },
  ngc55: { shape: 'edge' },
  ngc300: { shape: 'disc', incDeg: 40 },
  sexa: { shape: 'irr' },
  sexb: { shape: 'irr' },
  ngc3109: { shape: 'disc', incDeg: 75 },
  ic5152: { shape: 'disc' },
};

/**
 * Members whose photograph is mostly dark between single stars: shrunk to a few pixels its mean light is
 * next to nothing, so from afar they are drawn this much brighter (0.045 / mean linear light within r90).
 */
export const FAR_GAIN: Readonly<Record<string, number>> = {
  sexa: 10, sexb: 10, fornax: 8, ngc147: 7, ic3104: 6, sculptor: 4.3, wlm: 2.5, ngc185: 2.1, ngc4163: 2.1, ddo190: 2, ic10: 2, ic1613: 1.4, ddo125: 1.4,
};

/** Inclination from an axis ratio, for an intrinsic thickness q0 = 0.2 (Hubble 1926). */
function inclination(q: number): number {
  const c2 = Math.max(0, (q * q - 0.04) / 0.96);
  return Math.min(80, Math.max(10, (Math.acos(Math.sqrt(c2)) * 180) / Math.PI));
}

/** The depth model of a member, from its measured shape (picture widths). */
export function lgDepth(id: string, m: { majorDeg: number; axisRatio: number; r90: number }): DepthSpec {
  const s = SHAPES[id] ?? { shape: 'irr' };
  const r = m.r90;
  const oval = { majorDeg: m.majorDeg, axisRatio: Math.max(m.axisRatio, 0.5) };
  switch (s.shape) {
    case 'disc': {
      const inc = s.incDeg ?? inclination(m.axisRatio);
      // r90 is a circular radius: the disc's semi-major axis is longer by 1/√q.
      return { model: 'disc', incDeg: inc, majorDeg: m.majorDeg, bulge: 0.025, thick: 0.006, extent: Math.min(0.5, (1.25 * r) / Math.sqrt(Math.max(m.axisRatio, 0.3))) };
    }
    case 'edge':
      return { model: 'edge', majorDeg: m.majorDeg, length: Math.min(0.48, 1.3 * r), bulge: 0.03 };
    case 'sph':
      return { model: 'ellipsoid', radius: Math.min(0.48, 1.3 * r), depth: 0.8, extent: Math.min(0.5, 1.45 * r), ...oval };
    case 'deep':
      return { model: 'ellipsoid', radius: Math.min(0.48, 1.3 * r), depth: 1.2, extent: 0.5, lumpy: true };
    default:
      // A thick cloud; the outline (≈ 1.5 × r90) leaves out the Milky Way stars round it.
      return { model: 'ellipsoid', radius: Math.min(0.48, 1.4 * r), depth: 0.45, extent: Math.min(0.5, 1.5 * r), ...oval, lumpy: true };
  }
}
