import { DEEP_SKY, type Facts, type NebulaDef } from '../config/deepsky';
import { tx } from '../i18n/core.ts';
import { EXTRAGALACTIC, type ExtraDef } from '../config/extragalactic';

/**
 * Deep-sky objects on the surface sky: nebulae, galaxies and clusters at their J2000 positions. The
 * positions, distances, names, facts and pictures come from the galaxy view's config (one source);
 * what is added here is how each looks from the ground: true extent, position angle, integrated
 * magnitude (Messier / NGC / Stellarium data, rounded) and a tint for the naked-eye glow.
 * The picture of an object covers only the part the telescope framed (its `widthDeg`), the glow the
 * whole object. Pictures lie on the sky as matched to a north-up survey (`onSky`); without that, north up.
 */

export type DsoKind = 'nebula' | 'galaxy' | 'cluster' | 'globular' | 'planetary' | 'remnant';

export interface DsoPhoto {
  folder: string;
  file: string;
  /** Image point (fractions, y down) that sits at the object's RA/Dec. */
  anchor: readonly [number, number];
  /** Width of the picture on the sky (deg) and its aspect (width / height). */
  widthDeg: number;
  aspect: number;
  /** Turn (deg counter-clockwise from north up) and where the anchor lies from RA/Dec (deg: right, up). */
  rollDeg: number;
  shiftDeg: readonly [number, number];
  /** Whether that was measured against a survey. */
  measured: boolean;
  /** How it fades out (galaxy/objects/edgeMask.ts): gas that goes on round the frame, or a field of stars. */
  wide?: boolean;
  field?: boolean;
}

export interface SkyObject {
  id: string;
  name: string;
  kind: DsoKind;
  /** J2000, degrees. */
  ra: number;
  dec: number;
  distPc: number;
  /** True extent (arcmin) and the major axis's position angle (deg, north through east). */
  majArcmin: number;
  minArcmin: number;
  paDeg: number;
  /** Integrated visual magnitude; 99 when nothing shows to the eye (the picture still can). */
  mag: number;
  /** Naked-eye tint (linear RGB). */
  color: readonly [number, number, number];
  photo?: DsoPhoto;
  facts?: Facts;
  /** False when the galaxy view has no matching destination (no "Uzayda göster"). */
  space?: boolean;
}

interface Truth {
  maj: number;
  min?: number;
  pa?: number;
  mag: number;
  kind: DsoKind;
}

/** How each object looks from the ground (arcmin, deg, magnitude). Ids as in the galaxy config. */
const TRUTH: Record<string, Truth> = {
  // Nebulae and remnants.
  orion: { maj: 85, min: 60, pa: 0, mag: 4.0, kind: 'nebula' },
  etacar: { maj: 120, min: 120, mag: 1.0, kind: 'nebula' },
  carina: { maj: 16, mag: 6.7, kind: 'nebula' },
  lagoon: { maj: 90, min: 40, pa: 90, mag: 6.0, kind: 'nebula' },
  trifid: { maj: 28, mag: 6.3, kind: 'nebula' },
  pillars: { maj: 35, min: 28, mag: 6.0, kind: 'nebula' },
  northamerica: { maj: 120, min: 100, pa: 0, mag: 4.0, kind: 'nebula' },
  heart: { maj: 150, min: 150, mag: 6.5, kind: 'nebula' },
  rosette: { maj: 80, min: 80, mag: 6.0, kind: 'nebula' },
  crescent: { maj: 18, min: 12, pa: 45, mag: 7.4, kind: 'nebula' },
  veil: { maj: 180, min: 180, mag: 7.0, kind: 'remnant' },
  crab: { maj: 7, min: 5, pa: 90, mag: 8.4, kind: 'remnant' },
  westerlund2: { maj: 14, mag: 8.0, kind: 'nebula' },
  helix: { maj: 16, mag: 7.6, kind: 'planetary' },
  dumbbell: { maj: 8, min: 6, mag: 7.5, kind: 'planetary' },
  ring: { maj: 1.4, min: 1.0, mag: 8.8, kind: 'planetary' },
  // Galaxies (their pictures carry the faint, large outskirts the eye never sees).
  m31: { maj: 190, min: 60, pa: 35, mag: 3.4, kind: 'galaxy' },
  m33: { maj: 70, min: 42, pa: 23, mag: 5.7, kind: 'galaxy' },
  m51: { maj: 11, min: 7, pa: 163, mag: 8.4, kind: 'galaxy' },
  m101: { maj: 29, mag: 7.9, kind: 'galaxy' },
  m104: { maj: 9, min: 4, pa: 89, mag: 8.0, kind: 'galaxy' },
  m82: { maj: 11, min: 4.3, pa: 65, mag: 8.4, kind: 'galaxy' },
  m87: { maj: 7, mag: 8.6, kind: 'galaxy' },
  cena: { maj: 25, min: 20, pa: 55, mag: 6.8, kind: 'galaxy' },
  // Clusters (no picture of their own).
  pleiades: { maj: 110, mag: 1.6, kind: 'cluster' },
  beehive: { maj: 95, mag: 3.7, kind: 'cluster' },
  hpersei: { maj: 30, mag: 4.3, kind: 'cluster' },
  chipersei: { maj: 30, mag: 4.4, kind: 'cluster' },
  omegacen: { maj: 36, mag: 3.9, kind: 'globular' },
  tuc47: { maj: 50, mag: 4.1, kind: 'globular' },
  m13: { maj: 20, mag: 5.8, kind: 'globular' },
  m4: { maj: 36, mag: 5.6, kind: 'globular' },
};

const TINT: Record<DsoKind, readonly [number, number, number]> = {
  nebula: [0.82, 0.9, 0.88],
  remnant: [0.8, 0.88, 0.9],
  planetary: [0.7, 0.92, 0.85],
  galaxy: [0.95, 0.92, 0.85],
  cluster: [0.72, 0.82, 1.0],
  globular: [1.0, 0.93, 0.8],
};

const DEG = 180 / Math.PI;

/** How a picture lies on the sky, from its frame width in the config and the fit to the survey. */
function placed(widthPc: number, distPc: number, onSky: NebulaDef['onSky']): Pick<DsoPhoto, 'widthDeg' | 'rollDeg' | 'shiftDeg' | 'measured'> {
  const w = (widthPc / distPc) * DEG;
  const [rollDeg, width, right = 0, up = 0] = onSky ?? [0, 1];
  return { widthDeg: w * width, rollDeg, shiftDeg: [right * w, up * w], measured: !!onSky };
}

function build(): SkyObject[] {
  const out: SkyObject[] = [];
  const add = (
    id: string,
    name: string,
    ra: number,
    dec: number,
    distPc: number,
    photo: DsoPhoto | undefined,
    facts: Facts | undefined,
    fallbackKind: DsoKind,
    sky?: ExtraDef['sky'],
  ) => {
    const t = TRUTH[id] ?? (sky && { ...sky, kind: 'galaxy' as const });
    out.push({
      id,
      name,
      kind: t?.kind ?? fallbackKind,
      ra,
      dec,
      distPc,
      majArcmin: t?.maj ?? 0,
      minArcmin: t?.min ?? t?.maj ?? 0,
      paDeg: t?.pa ?? 0,
      mag: t?.mag ?? 99,
      color: TINT[t?.kind ?? fallbackKind],
      photo,
      facts,
    });
  };
  for (const d of DEEP_SKY) {
    if (d.kind === 'nebula') {
      const n = d as NebulaDef;
      add(
        n.id,
        n.name,
        n.ra,
        n.dec,
        n.distPc,
        { folder: n.folder ?? 'deepsky', file: n.image, anchor: n.anchor ?? [0.5, 0.5], ...placed(n.widthPc, n.distPc, n.onSky), aspect: n.aspect, wide: n.category === 'birth' && !n.folder, field: n.starField },
        n.facts,
        n.id === 'crab' || n.id === 'casa' || n.id === 'tycho' || n.id === 'keplersnr' ? 'remnant' : 'nebula',
      );
    } else if (d.kind === 'cluster' && TRUTH[d.id]) {
      add(d.id, d.name, d.ra, d.dec, d.distPc, undefined, d.facts, d.globular ? 'globular' : 'cluster');
    }
  }
  for (const g of EXTRAGALACTIC) {
    if (!g.image && !g.sky) continue;
    add(
      g.id,
      g.name,
      g.ra,
      g.dec,
      g.distPc,
      g.image && { folder: 'extragalactic', file: g.image.skyFile ?? g.image.file, anchor: g.image.anchor, ...placed(g.image.widthPc, g.distPc, g.image.onSky), aspect: g.image.aspect },
      g.facts,
      'galaxy',
      g.sky,
    );
  }
  // The Magellanic Clouds: far too large for the galaxy view's pictures, but two of the sky's finest
  // naked-eye sights from the south (and not in the Milky Way panorama, whose stars were filtered).
  out.push(
    {
      id: 'lmc',
      name: tx('Büyük Macellan Bulutu'),
      kind: 'galaxy',
      ra: 80.894,
      dec: -69.756,
      distPc: 49_970,
      majArcmin: 650,
      minArcmin: 550,
      paDeg: 170,
      mag: 0.9,
      color: TINT.galaxy,
      space: false,
      facts: {
        type: tx('Cüce galaksi · Samanyolu uydusu'),
        stats: [],
        text: tx("Samanyolu'nun en büyük uydu galaksisi. Güney yarımkürede çıplak gözle bulut gibi görünür; içinde Tarantula Bulutsusu ve 1987A süpernovası vardır."),
      },
    },
    {
      id: 'smc',
      name: tx('Küçük Macellan Bulutu'),
      kind: 'galaxy',
      ra: 13.187,
      dec: -72.829,
      distPc: 62_000,
      majArcmin: 320,
      minArcmin: 185,
      paDeg: 45,
      mag: 2.7,
      color: TINT.galaxy,
      space: false,
      facts: {
        type: tx('Cüce galaksi · Samanyolu uydusu'),
        stats: [],
        text: tx("Büyük Macellan Bulutu'ndan küçük ve daha uzak, güney göğünde sönük bir bulut. İkisi Samanyolu'nun çekimiyle birbirine ve bize bağlı."),
      },
    },
  );
  return out;
}

export const SKY_OBJECTS: readonly SkyObject[] = build();

/** The object's angular radius (deg) for picking and for fitting the view. */
export function objectRadiusDeg(o: SkyObject): number {
  const photo = o.photo ? o.photo.widthDeg / 2 : 0;
  return Math.max(o.majArcmin / 120, photo * 0.5, 0.02);
}
