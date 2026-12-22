import { Group } from 'three';
import { ParticleLayer } from '../../ui/darkmatter/render/ParticleLayer';

const BASE = import.meta.env.BASE_URL;
const MODEL_MAX = 4096;

/**
 * Tidal streams in the observation layer: Sagittarius members from Gaia (observed, warm white),
 * the live particle-spray model (orange, only while the Sagittarius stop is open) and the
 * Magellanic Stream's H I (gas), brightness following its column density.
 */
export class Streams {
  readonly group = new Group();
  sgr: ParticleLayer | null = null;
  ms: ParticleLayer | null = null;
  readonly model: ParticleLayer;
  /** Observed Sagittarius members (xyz triplets, kpc) once loaded. */
  sgrPositions: Float32Array | null = null;
  private readonly modelPos = new Float32Array(3 * MODEL_MAX);
  private readonly modelVis = new Float32Array(MODEL_MAX);

  constructor() {
    this.model = new ParticleLayer({ count: MODEL_MAX, color: '#ffa04a', size: 0.9, opacity: 0.5, kind: 'star', maxPx: 6 });
    this.model.setLight(0);
    this.group.add(this.model.points);
  }

  async load(): Promise<void> {
    const [sgr, ms] = await Promise.all(
      ['sgr.bin', 'ms.bin'].map((f) =>
        fetch(`${BASE}data/localgroup/${f}`).then((r) => {
          if (!r.ok) throw new Error(`${f}: ${r.status}`);
          return r.arrayBuffer();
        }),
      ),
    );
    const s = new Float32Array(sgr);
    this.sgrPositions = s;
    this.sgr = new ParticleLayer({ count: s.length / 3, color: '#fff0d8', size: 0.35, opacity: 0.2, kind: 'star', maxPx: 4, gain: 4, smooth: 3.2 });
    this.sgr.setFrames(s, s, 0);
    const m = new Float32Array(ms);
    const n = m.length / 4;
    const pos = new Float32Array(3 * n);
    const vis = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set(m.subarray(4 * i, 4 * i + 3), 3 * i);
      // log N_HI 18 … 20 → 0.15 … 1
      vis[i] = Math.min(1, Math.max(0.15, (m[4 * i + 3] - 18) / 2));
    }
    this.ms = new ParticleLayer({ count: n, kind: 'gas', gain: 0.35, tone: 0.75, smooth: 4 });
    this.ms.setFrames(pos, pos, 0);
    this.ms.setVisibility(vis, vis);
    this.group.add(this.sgr.points, this.ms.points);
  }

  /** Model stream stars (xyz triplets, kpc); null hides the model. */
  setModel(stars: Float32Array | null): void {
    if (!stars) {
      this.model.setLight(0);
      return;
    }
    const n = Math.min(MODEL_MAX, stars.length / 3);
    this.modelPos.set(stars.subarray(0, 3 * n));
    this.modelVis.fill(0);
    this.modelVis.fill(1, 0, n);
    // New arrays each time so the layer uploads them.
    const p = this.modelPos.slice();
    const v = this.modelVis.slice();
    this.model.setFrames(p, p, 0);
    this.model.setVisibility(v, v);
    this.model.setLight(1);
  }

  dispose(): void {
    this.model.dispose();
    this.sgr?.dispose();
    this.ms?.dispose();
  }
}
