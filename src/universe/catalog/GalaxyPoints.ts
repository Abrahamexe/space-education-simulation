import { type BufferGeometry, Group, Matrix4, type PerspectiveCamera, type Points, type ShaderMaterial, Vector3 } from 'three';
import { EQ_TO_SCENE, pointCloud, radecUnit } from '../UniverseModel';
import { shapeOf, type GalaxyEntry, type Shape } from './entry.ts';
import { galaxies } from './galaxies.ts';

const COLOR: Record<Shape, [number, number, number]> = {
  elliptical: [1, 0.72, 0.42],
  lens: [1, 0.84, 0.6],
  spiral: [0.6, 0.78, 1],
  barred: [0.6, 0.78, 1],
  irregular: [0.62, 1, 0.92],
  unknown: [0.85, 0.85, 0.9],
};

/** Its colour on the map, for its row in the menu. */
export const swatchOf = (e: GalaxyEntry): string => `rgb(${COLOR[shapeOf(e.type)].map((c) => Math.round(c * 255)).join(',')})`;

/** Scene position (Mpc). */
export function placeOf(e: GalaxyEntry, out = new Vector3()): Vector3 {
  return radecUnit(e.ra, e.dec, out).applyMatrix4(EQ_TO_SCENE).normalize().multiplyScalar(e.distMpc);
}

/** The named galaxies on the map: a small dot each, while their list is open or their layer is on. */
export class GalaxyPoints {
  readonly group = new Group();
  private points: Points<BufferGeometry, ShaderMaterial> | null = null;
  private entries: readonly GalaxyEntry[] = [];
  private pos: Float32Array = new Float32Array();
  private all = false;
  private open = false;
  private readonly m = new Matrix4();

  constructor() {
    this.group.name = 'galaxy-list';
  }

  /** The layer's switch. */
  get on(): boolean {
    return this.all;
  }

  setOn(on: boolean): Promise<void> {
    this.all = on;
    return on ? this.need() : Promise.resolve();
  }

  /** The list is open in the menu. */
  show(open: boolean): Promise<void> {
    this.open = open;
    return open ? this.need() : Promise.resolve();
  }

  private async need(): Promise<void> {
    const list = await galaxies();
    if (this.points) return;
    this.entries = list;
    this.pos = new Float32Array(list.length * 3);
    const col = new Float32Array(list.length * 3);
    const v = new Vector3();
    list.forEach((e, i) => {
      placeOf(e, v).toArray(this.pos, i * 3);
      col.set(COLOR[shapeOf(e.type)], i * 3);
    });
    this.points = pointCloud(this.pos, col, new Float32Array(list.length).fill(1e-6));
    this.points.name = 'galaxy-list-points';
    const u = this.points.material.uniforms;
    u.uCrisp.value = 1;
    this.group.add(this.points);
  }

  /** `k`: 0..1, how much of the map shows (it steps back up close to a body). */
  update(k: number, scale: number, distance: number): void {
    const p = this.points;
    if (!p) return;
    p.visible = (this.all || this.open) && k > 0.02;
    if (!p.visible) return;
    const u = p.material.uniforms;
    u.uScale.value = scale;
    // From far off thousands of dots run together: each smaller and fainter there.
    const far = Math.min(1, Math.max(0, (distance - 60) / 500));
    u.uMinPx.value = u.uMaxPx.value = 4.6 - 1.8 * far;
    u.uBrightness.value = k * (1 - 0.45 * far);
  }

  /** The galaxy drawn nearest to a point on screen (CSS px). */
  pick(camera: PerspectiveCamera, x: number, y: number, w: number, h: number, radius = 9): GalaxyEntry | null {
    if (!this.points?.visible) return null;
    const e = this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    let best = -1;
    let bd = radius * radius;
    for (let i = 0; i < this.entries.length; i++) {
      const [a, b, c] = [this.pos[3 * i], this.pos[3 * i + 1], this.pos[3 * i + 2]];
      const cw = e[3] * a + e[7] * b + e[11] * c + e[15];
      if (cw <= 0) continue;
      const dx = ((e[0] * a + e[4] * b + e[8] * c + e[12]) / cw + 1) * 0.5 * w - x;
      const dy = (1 - (e[1] * a + e[5] * b + e[9] * c + e[13]) / cw) * 0.5 * h - y;
      const d = dx * dx + dy * dy;
      if (d < bd) [bd, best] = [d, i];
    }
    return best < 0 ? null : this.entries[best];
  }
}
