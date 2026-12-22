import { Group, MathUtils, Matrix4, type PerspectiveCamera, type ShaderMaterial } from 'three';
import { makePoints } from '../GalaxyModel';
import type { StarPoints } from '../objects/common';
import { CATALOGS, CATALOG_KINDS, catalog, catalogNow, type CatalogEntry, type CatalogKind } from './catalogs';

/** Closer than this (pc) the object itself is there to see, and its point goes. */
const NEAR: Record<CatalogKind, number> = { holes: 1, globulars: 400, remnants: 150, planetaries: 6, hii: 250, pulsars: 1, open: 60, systems: 1 };

/** The catalogues on the map: a small coloured point for each object, for the list that is open or for all. */
export class CatalogLayer {
  readonly group = new Group();
  private readonly points = new Map<CatalogKind, StarPoints>();
  private all = false;
  private open: CatalogKind | null = null;
  private readonly m = new Matrix4();
  /** Called when a kind's points appear (their scale uniform has to be kept). */
  onPoints: (m: ShaderMaterial) => void = () => {};

  constructor() {
    this.group.name = 'catalog-points';
    this.group.renderOrder = 99_999;
  }

  /** Every catalogue at once (the layer's switch). */
  get on(): boolean {
    return this.all;
  }

  async setOn(on: boolean): Promise<void> {
    this.all = on;
    this.sync();
    if (on) await Promise.all(CATALOG_KINDS.map((k) => this.need(k)));
  }

  /** The catalogue whose list is open in the menu. */
  async show(kind: CatalogKind | null): Promise<void> {
    this.open = kind;
    this.sync();
    if (kind) await this.need(kind);
  }

  private shown(kind: CatalogKind): boolean {
    return this.all || this.open === kind;
  }

  private sync(): void {
    for (const [k, p] of this.points) p.visible = this.shown(k);
  }

  private async need(kind: CatalogKind): Promise<void> {
    const list = await catalog(kind);
    if (this.points.has(kind)) return;
    const pos: number[] = [];
    const col: number[] = [];
    for (const e of list) {
      pos.push(e.position.x, e.position.y, e.position.z);
      col.push(...CATALOGS[kind].color);
    }
    // A size no distance on the map takes below a pixel (the shader dims those): always the same small dot.
    const p = makePoints(pos, col, new Array(list.length).fill(1e5), { brightness: 1, nearFade: NEAR[kind], minPx: 3.2, maxPx: 3.2 });
    p.name = `catalog-${kind}`;
    this.points.set(kind, p);
    this.group.add(p);
    this.onPoints(p.material);
    this.sync();
  }

  update(zoom: number): void {
    // Inside a system or a nebula the map's points would sit on top of it.
    const k = MathUtils.smoothstep(zoom, 0.3, 6);
    for (const [kind, p] of this.points) {
      // Seen from afar thousands of points crowd round the Sun into one white blot: there each is faint,
      // fainter still with every catalogue on; close in they stand apart and get their full light.
      const n = CATALOGS[kind].count;
      const far = MathUtils.clamp(14 / Math.sqrt(n), 0.16, 1.5) * (this.all && this.open !== kind ? 0.55 : 1);
      p.material.uniforms.uBrightness.value = k * MathUtils.lerp(Math.max(far, 0.75), far, MathUtils.smoothstep(Math.log10(Math.max(zoom, 1)), 2.6, 4.3));
      p.material.uniforms.uMinPx.value = p.material.uniforms.uMaxPx.value = n < 1000 && !this.all ? 4.5 : 3.2;
      p.visible = this.shown(kind) && k > 0;
    }
  }

  /** The entry drawn nearest to a point on screen (CSS px), if any within `radius`. */
  pick(camera: PerspectiveCamera, x: number, y: number, w: number, h: number, radius = 9): CatalogEntry | null {
    const e = this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    let best: CatalogEntry | null = null;
    let bd = radius * radius;
    for (const [kind, pts] of this.points) {
      if (!pts.visible) continue;
      for (const it of catalogNow(kind) ?? []) {
        const p = it.position;
        const cw = e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15];
        if (cw <= 0) continue;
        const dx = ((e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) / cw + 1) * 0.5 * w - x;
        const dy = (1 - (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) / cw) * 0.5 * h - y;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = it;
        }
      }
    }
    return best;
  }
}
