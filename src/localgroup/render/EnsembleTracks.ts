import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Points, PointsMaterial } from 'three';
import type { EnsembleResult } from '../physics/ensemble';

const MERGE = new Color('#ffb35e');
const APART = new Color('#8fa8d8');

/**
 * The M31 future ensemble: one faint line per sample (M31 relative to the Milky Way, kpc), warm
 * where that sample merges within 10 Gyr, cool where it does not; a dot per sample moves along its
 * line with the time slider.
 */
export class EnsembleTracks {
  readonly group = new Group();
  private readonly lines: LineSegments;
  private readonly dots: Points;
  private readonly dotPos: Float32Array;
  private readonly r: EnsembleResult;
  private readonly n: number;

  constructor(r: EnsembleResult, private readonly tEndGyr: number) {
    this.r = r;
    this.n = r.merged.length;
    const segs = r.steps - 1;
    const pos = new Float32Array(this.n * segs * 6);
    const col = new Float32Array(this.n * segs * 6);
    let o = 0;
    for (let s = 0; s < this.n; s++) {
      const c = r.merged[s] ? MERGE : APART;
      const base = s * r.steps * 3;
      for (let k = 0; k < segs; k++) {
        for (const q of [k, k + 1]) {
          pos[o] = r.tracks[base + 3 * q];
          pos[o + 1] = r.tracks[base + 3 * q + 1];
          pos[o + 2] = r.tracks[base + 3 * q + 2];
          col[o] = c.r;
          col[o + 1] = c.g;
          col[o + 2] = c.b;
          o += 3;
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    this.lines = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthTest: false, depthWrite: false }));
    this.lines.frustumCulled = false;
    this.dotPos = new Float32Array(this.n * 3);
    const dg = new BufferGeometry();
    dg.setAttribute('position', new BufferAttribute(this.dotPos, 3));
    const dc = new Float32Array(this.n * 3);
    for (let s = 0; s < this.n; s++) (r.merged[s] ? MERGE : APART).toArray(dc, 3 * s);
    dg.setAttribute('color', new BufferAttribute(dc, 3));
    this.dots = new Points(dg, new PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthTest: false, depthWrite: false }));
    this.dots.frustumCulled = false;
    this.group.add(this.lines, this.dots);
    this.setTime(0);
  }

  /** Moves the dots to time t (Gyr from now). */
  setTime(t: number): void {
    const r = this.r;
    const x = (Math.min(Math.max(t, 0), this.tEndGyr) / this.tEndGyr) * (r.steps - 1);
    const k = Math.min(r.steps - 2, Math.floor(x));
    const w = x - k;
    for (let s = 0; s < this.n; s++) {
      const b = s * r.steps * 3;
      for (let d = 0; d < 3; d++) this.dotPos[3 * s + d] = r.tracks[b + 3 * k + d] * (1 - w) + r.tracks[b + 3 * (k + 1) + d] * w;
    }
    (this.dots.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.lines.geometry.dispose();
    (this.lines.material as LineBasicMaterial).dispose();
    this.dots.geometry.dispose();
    (this.dots.material as PointsMaterial).dispose();
  }
}
