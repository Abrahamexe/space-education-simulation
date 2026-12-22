/**
 * The belts' bodies as catalogued: the largest of the main belt, the Hildas, Jupiter's Trojans and the
 * trans-Neptunian objects, with their measured orbits (NASA/JPL Small-Body Database, scripts/build-belts.mjs).
 * The Kirkwood gaps, the Hilda triangle and the plutinos are in the data, not drawn in.
 */
export interface BeltBody {
  a: number;
  e: number;
  i: number;
  node: number;
  peri: number;
  M0: number;
  /** Diameter, km (measured, or from the brightness and a typical albedo). */
  sizeKm: number;
  /** Measured share of sunlight sent back; 0: not measured. */
  albedo: number;
  kind: 'main' | 'trojan' | 'tno';
}

const KINDS = ['main', 'trojan', 'tno'] as const;
const FIELDS = 9;

/** Both lists, largest first. */
export async function loadBelts(url: string): Promise<{ main: BeltBody[]; kuiper: BeltBody[] }> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const buf = await r.arrayBuffer();
  const [near, far] = new Uint32Array(buf, 0, 2);
  const v = new Uint16Array(buf, 8);
  const turn = (2 * Math.PI) / 65535;
  const all = Array.from({ length: near + far }, (_, k): BeltBody => {
    const o = k * FIELDS;
    return {
      a: Math.exp(v[o] / 12_000),
      e: v[o + 1] / 65535,
      i: (v[o + 2] / 65535) * Math.PI,
      node: v[o + 3] * turn,
      peri: v[o + 4] * turn,
      M0: v[o + 5] * turn,
      sizeKm: Math.exp(v[o + 6] / 7000),
      albedo: v[o + 7] / 65535,
      kind: KINDS[v[o + 8]],
    };
  });
  return { main: all.slice(0, near), kuiper: all.slice(near) };
}

/** Surface colour of the rock up close (linear). */
export function rockColor(b: BeltBody): [number, number, number] {
  if (b.kind === 'tno') return [0.42, 0.33, 0.27];
  if (b.kind === 'trojan') return [0.085, 0.068, 0.055];
  return b.albedo > 0.12 ? [0.19, 0.145, 0.105] : [0.075, 0.073, 0.072];
}

/** Its light from afar: stony ones warm, dark carbon-rich ones cool, Trojans and icy bodies reddish. */
export function tintOf(b: BeltBody): [number, number, number] {
  if (b.kind === 'tno') return [0.95, 0.78, 0.66];
  if (b.kind === 'trojan') return [0.92, 0.66, 0.5];
  if (!b.albedo) return [0.8, 0.8, 0.8];
  return b.albedo > 0.12 ? [1, 0.8, 0.56] : [0.6, 0.72, 0.92];
}
