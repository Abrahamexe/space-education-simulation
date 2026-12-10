import { Color, Vector3 } from 'three';
import { blackbodyLinear, saturate } from '../utils/color';
import { equatorialToScene } from '../physics/frames';
import { bvToKelvin } from '../surface/astro';
import { GAIA_STRIDE } from '../surface/FaintStars';
import type { GalaxyModel } from './GalaxyModel';
import { makePoints } from './GalaxyModel';

/**
 * The Sun's neighbourhood star by star: every catalogue star with a measured distance, placed in 3-D
 * round the Sun — the bright ones from Hipparcos (HYG, stars-3d.bin) and the faint ones from Gaia DR3
 * parallaxes (the same gaia-*.bin files the surface sky uses, so nothing is fetched twice). Sizes
 * follow each star's true luminosity, colours its temperature. About a million points within a few
 * thousand light years; off by default (N), loaded the first time it is turned on.
 */

const MAS_TO_PC = 1000;
/** Gaia parallaxes past this distance are too uncertain to place a star (pc). */
const MAX_PC = 4000;

export class NearStars {
  on = false;
  count = 0;
  private loading: Promise<void> | null = null;
  private readonly names: string[] = [];

  constructor(private readonly model: GalaxyModel) {}

  setOn(on: boolean): Promise<void> {
    this.on = on;
    this.apply();
    if (!on) return Promise.resolve();
    this.loading ??= this.load().then(() => this.apply());
    return this.loading;
  }

  private apply(): void {
    for (const n of this.names) {
      const o = this.model.group.getObjectByName(n);
      if (o) o.visible = this.on;
    }
  }

  private async load(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}data/stars/`;
    const [hyg, a, b] = await Promise.all(
      ['stars-3d.bin', 'gaia-a.bin', 'gaia-b.bin'].map((f) =>
        fetch(base + f)
          .then((r) => (r.ok ? r.arrayBuffer() : new ArrayBuffer(0)))
          .catch(() => new ArrayBuffer(0)),
      ),
    );
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    const c = new Color();
    const v = new Vector3();
    const push = (x: number, y: number, z: number, absMag: number, bv: number) => {
      // J2000 equatorial → scene (the frame helper works on directions).
      const r = Math.hypot(x, y, z);
      if (!(r > 0)) return;
      const ra = (Math.atan2(y, x) * 180) / Math.PI;
      const dec = (Math.asin(z / r) * 180) / Math.PI;
      equatorialToScene(ra, dec, v).multiplyScalar(r);
      pos.push(v.x, v.y, v.z);
      blackbodyLinear(bvToKelvin(bv), c);
      saturate(c, 0.85);
      col.push(c.r, c.g, c.b);
      // Physical size from luminosity: the Sun 0.012 pc; giants larger, dwarfs smaller.
      size.push(Math.min(0.3, Math.max(0.004, 0.012 * Math.pow(10, -0.2 * (absMag - 4.8)))));
    };
    const h = new Float32Array(hyg);
    for (let i = 0; i + 4 < h.length; i += 5) push(h[i], h[i + 1], h[i + 2], h[i + 3], h[i + 4]);
    for (const buf of [a, b]) {
      const dv = new DataView(buf);
      const n = buf.byteLength / GAIA_STRIDE;
      for (let i = 0; i < n; i++) {
        const o = i * GAIA_STRIDE;
        const plx = dv.getUint16(o + 8, true) / 100;
        if (!(plx > 0)) continue;
        const d = MAS_TO_PC / plx;
        if (d > MAX_PC) continue;
        const ux = dv.getInt16(o, true) / 32767;
        const uy = dv.getInt16(o + 2, true) / 32767;
        const uz = dv.getInt16(o + 4, true) / 32767;
        const l = Math.hypot(ux, uy, uz) || 1;
        const g = dv.getUint8(o + 6) / 20 + 6;
        const raw = dv.getInt8(o + 7);
        const xc = raw === -128 ? 0.8 : raw / 40;
        const V = g + 0.0176 + 0.00686 * xc + 0.1732 * xc * xc;
        push((ux / l) * d, (uy / l) * d, (uz / l) * d, V - 5 * Math.log10(d / 10), Math.max(-0.4, Math.min(2.2, (xc - 0.05) / 1.25)));
      }
    }
    this.count = pos.length / 3;
    const pts = makePoints(pos, col, size, { brightness: 1.4, nearFade: 0.05, minPx: 0, maxPx: 12 });
    this.model.addPoints(pts, 'galaxy-near-stars');
    this.names.push('galaxy-near-stars');
  }
}
