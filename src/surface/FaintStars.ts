import { BufferAttribute, BufferGeometry, Color, Points, type ShaderMaterial } from 'three';
import { blackbodyLinear, saturate } from '../utils/color';
import { bvToKelvin } from './astro';
import { starMaterial } from './StarLayer';

/**
 * The faint stars past the catalogue's V = 8: Gaia DR3 down to G = 11.5 (scripts/build-gaia-stars.mjs),
 * in two tiers fetched only when zooming in makes them visible (a: G ≤ 10, b: 10–11.5). They are drawn
 * by the same point shader as the bright stars (refraction, extinction, the limiting magnitude), so
 * they appear smoothly as the field of view narrows. Gaia G and BP − RP are turned into V and B − V
 * (Riello et al. 2021 polynomial; a linear fit for the colour).
 */

export const GAIA_STRIDE = 10;
const TIERS = [
  { id: 'a', from: 8.0 },
  { id: 'b', from: 9.6 },
] as const;

export interface FaintTier {
  id: string;
  count: number;
  /** J2000 unit vectors. */
  dir: Float32Array;
  /** V magnitude, B − V, parallax (mas; 0 = none). */
  vmag: Float32Array;
  bv: Float32Array;
  plx: Float32Array;
  points: Points<BufferGeometry, ShaderMaterial>;
}

export class FaintStars {
  readonly tiers: FaintTier[] = [];
  private readonly loading = new Map<string, Promise<void>>();

  constructor(private readonly onTier: (t: FaintTier) => void) {}

  /** Fetch the tiers the current limiting magnitude reaches. */
  want(limit: number): void {
    for (const t of TIERS) {
      if (limit < t.from || this.loading.has(t.id)) continue;
      this.loading.set(t.id, this.load(t.id).catch(() => undefined));
    }
  }

  private async load(id: string): Promise<void> {
    const buf = await fetch(`${import.meta.env.BASE_URL}data/stars/gaia-${id}.bin`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    });
    const dv = new DataView(buf);
    const n = buf.byteLength / GAIA_STRIDE;
    const dir = new Float32Array(n * 3);
    const vmag = new Float32Array(n);
    const bv = new Float32Array(n);
    const plx = new Float32Array(n);
    const col = new Float32Array(n * 3);
    const c = new Color();
    for (let i = 0; i < n; i++) {
      const o = i * GAIA_STRIDE;
      const x = dv.getInt16(o, true) / 32767;
      const y = dv.getInt16(o + 2, true) / 32767;
      const z = dv.getInt16(o + 4, true) / 32767;
      const l = Math.hypot(x, y, z) || 1;
      dir[i * 3] = x / l;
      dir[i * 3 + 1] = y / l;
      dir[i * 3 + 2] = z / l;
      const g = dv.getUint8(o + 6) / 20 + 6;
      const raw = dv.getInt8(o + 7);
      const xc = raw === -128 ? 0.8 : raw / 40;
      vmag[i] = g + 0.0176 + 0.00686 * xc + 0.1732 * xc * xc;
      bv[i] = Math.max(-0.4, Math.min(2.2, (xc - 0.05) / 1.25));
      plx[i] = dv.getUint16(o + 8, true) / 100;
      blackbodyLinear(bvToKelvin(bv[i]), c);
      saturate(c, 0.85);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(dir, 3));
    g.setAttribute('aMag', new BufferAttribute(vmag, 1));
    g.setAttribute('aColor', new BufferAttribute(col, 3));
    const points = new Points(g, starMaterial());
    points.frustumCulled = false;
    points.renderOrder = 9;
    const tier: FaintTier = { id, count: n, dir, vmag, bv, plx, points };
    this.tiers.push(tier);
    this.onTier(tier);
  }

  get(id: string): FaintTier | undefined {
    return this.tiers.find((t) => t.id === id);
  }
}
