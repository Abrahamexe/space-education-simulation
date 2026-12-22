import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import lineVert from '../shaders/universe/flowline.vert?raw';
import lineFrag from '../shaders/universe/flowline.frag?raw';

/** The centres the measured flow ends at (data frame: equatorial Mpc), and their colours on the map. */
export type FlowCentre = 'ga' | 'perseus' | 'coma';
export const FLOW_CENTRES: readonly { id: FlowCentre; at: readonly [number, number, number]; color: readonly [number, number, number] }[] = [
  { id: 'perseus', at: [38.9, 42.7, 49], color: [0.2, 0.72, 0.5] },
  { id: 'ga', at: [-38.8, -5.7, -24.4], color: [0.92, 0.5, 0.2] },
  { id: 'coma', at: [-85.3, -14.3, 42.3], color: [0.7, 0.34, 0.74] },
];
/** A line belongs to a centre when it ends within this distance (Mpc). */
const REACH = 15;
const OTHER = [0.21, 0.25, 0.31] as const;

/** The centre a line ending at (x, y, z) runs to, or null for the smaller ones. */
export function centreOf(x: number, y: number, z: number): FlowCentre | null {
  for (const c of FLOW_CENTRES) if (Math.hypot(c.at[0] - x, c.at[1] - y, c.at[2] - z) < REACH) return c.id;
  return null;
}

/** What a click on the flow found. */
export interface FlowHit {
  line: number;
  centre: FlowCentre | null;
  /** The Milky Way's own path. */
  home: boolean;
  speedKms: number;
  /** Along the line, to its end (Mpc). */
  leftMpc: number;
  /** Moving away from the Milky Way (> 0) or towards it. */
  outward: number;
}

interface Line {
  /** Index of its first point in `pts`, and the number of points. */
  start: number;
  n: number;
  id: number;
  centre: FlowCentre | null;
  color: readonly [number, number, number];
  length: number;
}

/** Every third measured line is drawn: enough to read the flow, few enough to follow one. */
const KEEP = 3;
/** The Milky Way's line passes 3.7 Mpc from us at this point of the data (see HOME_LINE). */
const HOME_LINE = 15;
const HOME_FROM = 23;

/**
 * The flow of galaxies as a student can read it: every line in the colour of the centre it runs to,
 * brighter where lines join, soft light moving the way the galaxies move, and the Milky
 * Way's own path in white.
 */
export class FlowField {
  readonly group = new Group();
  private readonly ribbons: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly lines: Line[] = [];
  /** x, y, z, speed, distance along the line. */
  private readonly pts: number[] = [];
  private readonly res = { value: new Vector2(1, 1) };
  private readonly px = { value: 1 };
  private readonly opacity = { value: 0 };

  constructor(f: Float32Array, lengths: readonly number[]) {
    const P = this.pts;
    const starts: number[] = [];
    let o = 0;
    for (const n of lengths) {
      starts.push(o);
      o += n;
    }
    // How many lines pass each 4 Mpc cell: the trunks.
    const G = 100;
    const cell = (x: number, y: number, z: number) => (Math.floor(z / 4 + 50) * G + Math.floor(y / 4 + 50)) * G + Math.floor(x / 4 + 50);
    const count = new Uint16Array(G ** 3);
    const last = new Int32Array(G ** 3).fill(-1);
    lengths.forEach((n, l) => {
      for (let i = starts[l]; i < starts[l] + n; i++) {
        const q = cell(f[i * 4], f[i * 4 + 1], f[i * 4 + 2]);
        if (q >= 0 && q < count.length && last[q] !== l) {
          last[q] = l;
          count[q]++;
        }
      }
    });

    const trunk: number[] = [];
    const ends: number[] = [];
    const addLine = (l: number, from: number, home: boolean) => {
      const n = lengths[l] - from;
      if (n < 4) return;
      const base = starts[l] + from;
      const e = starts[l] + lengths[l] - 1;
      const centre = centreOf(f[e * 4], f[e * 4 + 1], f[e * 4 + 2]);
      const start = P.length / 5;
      // Our own path leaves from the Milky Way itself: the small offset to the measured line fades out.
      const off = home ? [f[base * 4], f[base * 4 + 1], f[base * 4 + 2]] : [0, 0, 0];
      let along = 0;
      for (let i = 0; i < n; i++) {
        const a = (base + i) * 4;
        const k = Math.exp(-i / 6);
        const p = [f[a] - off[0] * k, f[a + 1] - off[1] * k, f[a + 2] - off[2] * k];
        if (i) {
          const b = P.length - 5;
          along += Math.hypot(p[0] - P[b], p[1] - P[b + 1], p[2] - P[b + 2]);
        }
        P.push(p[0], p[1], p[2], f[a + 3], along);
        let sum = 0;
        let m = 0;
        for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) {
          const q = (base + j) * 4;
          sum += count[cell(f[q], f[q + 1], f[q + 2])] || 0;
          m++;
        }
        trunk.push(Math.min(1, Math.max(0, (sum / m - 2) / 38)));
        const r = Math.hypot(p[0], p[1], p[2]);
        ends.push((1 - Math.min(1, Math.max(0, (r - 120) / 75))) * (home ? 1 : Math.min(1, i / 16)));
      }
      const own = FLOW_CENTRES.find((c) => c.id === centre)?.color ?? OTHER;
      this.lines.push({ start, n, id: home ? -1 : l, centre, color: home ? [1, 1, 1] : own, length: along });
    };
    for (let l = 0; l < lengths.length; l++) if (l % KEEP === 0 && l !== HOME_LINE) addLine(l, 0, false);
    addLine(HOME_LINE, HOME_FROM, true);

    // Ribbons: two vertices per point.
    const nP = P.length / 5;
    const pos = new Float32Array(nP * 6);
    const tan = new Float32Array(nP * 6);
    const side = new Float32Array(nP * 2);
    const col = new Float32Array(nP * 6);
    const flow = new Float32Array(nP * 8);
    const line = new Float32Array(nP * 2);
    const index: number[] = [];
    const t = new Vector3();
    for (const L of this.lines) {
      for (let i = 0; i < L.n; i++) {
        const p = L.start + i;
        const a = (L.start + Math.max(0, i - 1)) * 5;
        const b = (L.start + Math.min(L.n - 1, i + 1)) * 5;
        t.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]).normalize();
        for (let s = 0; s < 2; s++) {
          const v = p * 2 + s;
          pos.set([P[p * 5], P[p * 5 + 1], P[p * 5 + 2]], v * 3);
          tan.set([t.x, t.y, t.z], v * 3);
          side[v] = s ? 1 : -1;
          col.set(L.color, v * 3);
          flow.set([P[p * 5 + 4], P[p * 5 + 3], trunk[p], ends[p]], v * 4);
          line[v] = L.id;
        }
        if (i < L.n - 1) {
          const v = p * 2;
          index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aTangent', new BufferAttribute(tan, 3));
    g.setAttribute('aSide', new BufferAttribute(side, 1));
    g.setAttribute('aColor', new BufferAttribute(col, 3));
    g.setAttribute('aFlow', new BufferAttribute(flow, 4));
    g.setAttribute('aLine', new BufferAttribute(line, 1));
    g.setIndex(index);
    this.ribbons = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: lineVert,
        fragmentShader: lineFrag,
        uniforms: {
          uRes: this.res,
          uPx: this.px,
          uOpacity: this.opacity,
          uTime: { value: 0 },
          uScience: { value: 0 },
          uPeriod: { value: 30 },
          uPicked: { value: -1 },
        },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: 2,
        blending: AdditiveBlending,
      }),
    );
    this.ribbons.frustumCulled = false;
    this.group.add(this.ribbons);
  }

  private readonly p = new Vector3();

  /** k: 0..1 visibility; size: drawing buffer (px); time in seconds. */
  update(k: number, science: boolean, time: number, period: number, size: Vector2, pixelRatio: number): void {
    this.group.visible = k > 0.002;
    if (!this.group.visible) return;
    this.res.value.copy(size);
    this.px.value = pixelRatio;
    this.opacity.value = k;
    const u = this.ribbons.material.uniforms;
    u.uTime.value = time;
    u.uScience.value = science ? 1 : 0;
    u.uPeriod.value = period;
  }

  /** Highlight a line (null: none). */
  set picked(line: number | null) {
    this.ribbons.material.uniforms.uPicked.value = line ?? -1;
  }

  /** The line under a screen point. `toScreen`: data-frame point → CSS px, null behind the camera. */
  pick(x: number, y: number, toScreen: (p: Vector3) => { x: number; y: number } | null, maxPx = 9): FlowHit | null {
    const P = this.pts;
    let best: FlowHit | null = null;
    let bd = maxPx ** 2;
    for (const L of this.lines) {
      let prev: { x: number; y: number } | null = null;
      for (let i = 0; i < L.n; i++) {
        const a = (L.start + i) * 5;
        if (Math.hypot(P[a], P[a + 1], P[a + 2]) > 185) {
          prev = null;
          continue;
        }
        const s = toScreen(this.p.set(P[a], P[a + 1], P[a + 2]));
        if (s && prev) {
          const ex = s.x - prev.x;
          const ey = s.y - prev.y;
          const h = Math.min(1, Math.max(0, ((x - prev.x) * ex + (y - prev.y) * ey) / Math.max(ex * ex + ey * ey, 1e-6)));
          // Our own path wins a tie: it is the one people look for.
          const d = ((x - prev.x - ex * h) ** 2 + (y - prev.y - ey * h) ** 2) * (L.id < 0 ? 0.3 : 1);
          if (d < bd) {
            bd = d;
            const b = a - 5;
            const r = Math.hypot(P[a], P[a + 1], P[a + 2]) || 1;
            const dot = (P[a] - P[b]) * P[a] + (P[a + 1] - P[b + 1]) * P[a + 1] + (P[a + 2] - P[b + 2]) * P[a + 2];
            best = { line: L.id, centre: L.centre, home: L.id < 0, speedKms: P[a + 3], leftMpc: L.length - P[a + 4], outward: dot / r };
          }
        }
        prev = s;
      }
    }
    return best;
  }
}
