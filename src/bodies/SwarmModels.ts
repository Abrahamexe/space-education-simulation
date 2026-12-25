import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type Group, type Texture } from 'three';
import { ORBITER_KINDS, type OrbiterKind } from '../core/orbiterKinds';
import { warm } from '../core/warm';
import { orbiterParts } from '../spacecraft/orbiterModels';

/** Most drawn at once. */
const MOST = 420;
/** Objects looked through each frame: all of them within a tenth of a second. */
const SCAN = 3000;
/** Sizes on the screen (CSS px): from here on it is a model rather than a dot, and no larger than this until its true size is. */
const LEAST_PX = 5;
const LARGEST_PX = 40;
const STATION_PX = 90;
/** In the Earth's shadow. */
const DARK = 0.14;
/** Over the sunlit Earth, small and dark blue as most are, they would be specks: a little more light. */
const BRIGHT = 1.7;

export interface SwarmSource {
  count: number;
  kind(k: number): OrbiterKind;
  shown(k: number): boolean;
  station(k: number): boolean;
  /** Place and the way across its orbit, elements' axes, Earth radii. */
  place(k: number, out: Vector3): Vector3;
  normal(k: number, out: Vector3): Vector3;
}

export interface SwarmView {
  /** Camera and the way it looks, elements' axes, Earth radii. */
  eye: Vector3;
  look: Vector3;
  /** CSS px to an Earth radius at a distance of one. */
  focal: number;
  sun: Vector3;
  /** 1 near the Earth, 0 where the cloud has faded. */
  fade: number;
  seconds: number;
  /** Not to be drawn here (the chosen one has a model of its own), or -1. */
  skip: number;
}

/** 0…1, always the same for an object. */
export const chance = (k: number) => (Math.imul(k + 1, 2654435761) >>> 0) / 4294967296;

/** 1 in sunlight, 0 behind the Earth; place in Earth radii. */
export function sunlit(p: Vector3, sun: Vector3): number {
  const along = p.dot(sun);
  if (along > 0) return 1;
  const off = Math.sqrt(Math.max(0, p.lengthSq() - along * along));
  return Math.min(1, Math.max(0, (off - 0.985) / 0.02));
}

/** How an object is held: satellites level over the ground, stages and pieces turning over slowly, each its own way. */
export function bearing(k: number, tumbles: boolean, p: Vector3, normal: Vector3, seconds: number, out: Quaternion): Quaternion {
  if (tumbles) {
    const [a, b] = [chance(k) * Math.PI * 2, chance(k + 7919) * 2 - 1];
    const s = Math.sqrt(1 - b * b);
    return out.setFromAxisAngle(axis.set(s * Math.cos(a), b, s * Math.sin(a)), chance(k + 104729) * 6.28 + seconds * (0.08 + 0.16 * chance(k + 31)));
  }
  const y = axis.copy(p).normalize();
  basis.makeBasis(normal, y, across.crossVectors(normal, y));
  return out.setFromRotationMatrix(basis);
}
const axis = new Vector3();
const across = new Vector3();
const basis = new Matrix4();

/**
 * The nearest of the objects as small models in place of their dots. At their true size none would be seen: they are
 * drawn larger, growing as the camera comes nearer; some of a crowd before others, so that it does not close up.
 */
export class SwarmModels {
  private readonly kinds = new Map<string, { meshes: InstancedMesh[]; n: number }>();
  private picked: { k: number; size: number }[] = [];
  private found: { k: number; size: number; px: number }[] = [];
  private at = 0;
  private ready = false;
  /** Which objects have a model now, for the dots to step aside. */
  readonly mask: Float32Array<ArrayBuffer>;
  maskChanged = false;
  /** How soon models appear: more slowly the more objects are shown (see `share`). */
  private crowd = 6;
  private gain = 20;

  constructor(private readonly root: Group, private readonly of: SwarmSource, env: Texture) {
    this.mask = new Float32Array(of.count);
    void this.make(env);
  }

  private async make(env: Texture): Promise<void> {
    const used = new Set<string>();
    for (let k = 0; k < this.of.count; k++) used.add(this.of.kind(k).key);
    for (const kind of ORBITER_KINDS) {
      if (!used.has(kind.key)) continue;
      const meshes = orbiterParts(kind, env).map(({ geometry, material }) => {
        const m = new InstancedMesh(geometry, material, MOST);
        m.instanceColor = new InstancedBufferAttribute(new Float32Array(MOST * 3).fill(1), 3);
        m.count = 0;
        m.frustumCulled = false;
        return m;
      });
      this.kinds.set(kind.key, { meshes, n: 0 });
      // One kind at a time: the page goes on meanwhile.
      await new Promise((r) => setTimeout(r));
    }
    const first = [...this.kinds.values()].flatMap((k) => k.meshes);
    // Materials shared between kinds are compiled once.
    await Promise.all([...new Map(first.map((m) => [m.material, m])).values()].map(warm));
    this.root.add(...first);
    this.ready = true;
  }

  /** The number shown and their usual distance from the Earth's centre (Earth radii). */
  share(shown: number, orbit: number): void {
    this.crowd = shown / 2800;
    // From where the camera first stands over a group, its nearest ones are already more than dots.
    this.gain = 5 * Math.max(4, orbit * 2.1) * (shown < 10 ? 5 : shown < 1000 ? 1.8 : 1);
    this.reset();
  }

  /** The ones drawn as models in the last frame, and how large (CSS px). */
  readonly drawn = new Map<number, number>();

  reset(): void {
    this.at = 0;
    this.found = [];
  }

  /** `none`: the camera is at one of them; at true size the others are out of sight. */
  update(v: SwarmView, none: boolean): void {
    if (!this.ready) return;
    this.scan(v, none);
    for (const k of this.kinds.values()) k.n = 0;
    this.drawn.clear();
    const { of } = this;
    if (!none)
      for (const { k, size } of this.picked) {
        if (k === v.skip) continue;
        const kind = of.kind(k);
        const slot = this.kinds.get(kind.key)!;
        of.place(k, p);
        const d = p.distanceTo(v.eye);
        const cap = of.station(k) ? STATION_PX : LARGEST_PX;
        const drawn = Math.min(size, (cap * d) / v.focal) * v.fade;
        bearing(k, kind.build === 'shard' || !!kind.skin, p, of.normal(k, normal), v.seconds, q);
        m.compose(p, q, s.setScalar(drawn / kind.sizeM));
        c.setScalar(BRIGHT * (DARK + (1 - DARK) * sunlit(p, v.sun)));
        for (const mesh of slot.meshes) {
          mesh.setMatrixAt(slot.n, m);
          mesh.setColorAt(slot.n, c);
        }
        slot.n++;
        this.drawn.set(k, (drawn * v.focal) / d);
      }
    for (const { meshes, n } of this.kinds.values())
      for (const mesh of meshes) {
        mesh.count = n;
        mesh.visible = n > 0;
        if (!n) continue;
        for (const a of [mesh.instanceMatrix, mesh.instanceColor!]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * a.itemSize);
          a.needsUpdate = true;
        }
      }
  }

  private scan(v: SwarmView, none: boolean): void {
    const { of } = this;
    const end = none ? of.count : Math.min(of.count, this.at + SCAN);
    if (!none)
      for (let k = this.at; k < end; k++) {
        if (!of.shown(k)) continue;
        // Its drawn size stays the same while it moves: it grows only by coming nearer.
        const size = this.gain / (0.4 + this.crowd * chance(k)) / v.focal;
        of.place(k, p);
        const d = p.distanceTo(v.eye);
        const px = (size * v.focal) / d;
        if (px < LEAST_PX || normal.subVectors(p, v.eye).dot(v.look) < 0) continue;
        // Behind the Earth?
        const t = -v.eye.dot(normal) / (d * d);
        if (t > 0 && t < 1 && v.eye.lengthSq() - t * t * d * d < 0.98) continue;
        this.found.push({ k, size, px });
      }
    this.at = end;
    if (end < of.count) return;
    this.found.sort((a, b) => b.px - a.px);
    this.mask.fill(0);
    this.picked = this.found.slice(0, MOST).sort((a, b) => a.k - b.k);
    for (const o of this.picked) this.mask[o.k] = 1;
    this.maskChanged = true;
    this.reset();
  }
}

const p = new Vector3();
const normal = new Vector3();
const q = new Quaternion();
const s = new Vector3();
const m = new Matrix4();
const c = new Color();
