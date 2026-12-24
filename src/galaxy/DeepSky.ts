import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  type Mesh,
  PerspectiveCamera,
  Vector3,
  type ShaderMaterial,
  type Texture,
} from 'three';
import { DEEP_SKY, type Category, type DeepDef, type NebulaDef, type SystemDef } from '../config/deepsky';
import { EXTRAGALACTIC } from '../config/extragalactic';
import { movedToMap } from '../config/closeups';
import { blackHoleView } from './blackHoleView';
import { ExtraObject } from './objects/ExtraObject';
import type { BlackHoleView } from '../core/effects/BlackHoleEffect';
import type { Loader } from '../core/Loader';
import { equatorialToScene } from '../physics/frames';
import { GAL, makePoints } from './GalaxyModel';
import { Cluster } from './objects/Cluster';
import { GasCloud } from './objects/GasCloud';
import { PulsarObject } from './objects/PulsarObject';
import { calm } from '../core/calm';
import { SgrA } from './objects/SgrA';
import { SlicedNebula } from './objects/SlicedNebula';
import { StarSystem } from './objects/StarSystem';
import { DrawOrder } from './objects/drawOrder';
import { PictureSizes } from './objects/PictureSizes';
import type { BlackHoleInfo, DeepObject, DeepTarget, StarPoints } from './objects/common';

export type { DeepTarget } from './objects/common';

/** Marker colours by category (the galaxy map shows where everything is). */
const CATEGORY_COLOR: Record<Category, [number, number, number]> = {
  blackhole: [1.0, 0.55, 0.2],
  galaxy: [0.85, 0.8, 1.0],
  giant: [1.0, 0.5, 0.3],
  pulsar: [0.55, 0.75, 1.0],
  nebula: [1.0, 0.45, 0.7],
  birth: [1.0, 0.36, 0.42],
  system: [1.0, 0.9, 0.6],
  variable: [1.0, 0.75, 0.35],
  dwarf: [0.78, 0.82, 1.0],
  runaway: [0.55, 1.0, 0.8],
  cluster: [0.8, 0.9, 1.0],
};

/** A runaway's path: brightest at the star, fading back to where it was flung from. */
function flightLine(from: Vector3, to: Vector3): Line<BufferGeometry, LineBasicMaterial> {
  const N = 48;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const c = new Vector3(0.55, 1.0, 0.8);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const p = new Vector3().lerpVectors(from, to, t);
    pos.set([p.x, p.y, p.z], i * 3);
    const k = 0.08 + 0.92 * t * t;
    col.set([c.x * k, c.y * k, c.z * k], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  const line = new Line(g, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false }));
  line.name = 'flight';
  line.frustumCulled = false;
  line.renderOrder = 6;
  return line;
}

/** The object that draws a destination without a picture. */
function drawn(def: Exclude<DeepDef, NebulaDef>): DeepObject {
  switch (def.kind) {
    case 'system':
      return new StarSystem(def);
    case 'pulsar':
      return new PulsarObject(def);
    case 'gas':
      return new GasCloud(def);
    default:
      return new Cluster(def);
  }
}

/**
 * Every deep-sky destination, placed in the galaxy scene (pc): volumetric
 * nebulae from Hubble/Webb pictures, star systems at true scale, pulsars,
 * clusters, and the black holes the ray-traced effect renders.
 */
export class DeepSky {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly objects: DeepObject[] = [];
  /** The target the camera went to: its picture is opaque over what lies behind (GalaxyView). */
  focusId: string | null = null;
  private readonly markers: StarPoints;
  /** Guides (markers, flight lines): drawn after every object, never hidden by a picture. */
  private readonly guides = new Group();
  private readonly order = new DrawOrder();
  /** The galaxies next door: behind the Milky Way when they are farther than it. */
  private readonly backdrop = new Set<DeepObject>();

  /** The objects made from photographs, at their staged or measured size. */
  private readonly sizes: PictureSizes;
  private eye: Vector3 | null = null;
  /** A picture changed size, and its targets' framing with it. */
  onResize: (targets: readonly DeepTarget[]) => void = () => undefined;

  constructor(loader: Loader) {
    this.sizes = new PictureSizes(this.objects, this.group, () => this.eye, (now, before) => {
      if (this.backdrop.delete(before)) this.backdrop.add(now);
      this.onResize(now.targets);
    });
    this.objects.push(new SgrA());
    // What lies beyond the Milky Way is drawn on the universe map (CloseUps); the spirals next door stay as a backdrop.
    for (const def of DEEP_SKY) if (!movedToMap(def)) this.objects.push(def.kind === 'nebula' ? this.sizes.add(def, (d) => new SlicedNebula(d, loader)) : drawn(def));
    for (const def of EXTRAGALACTIC) {
      if (movedToMap(def)) continue;
      const o = this.sizes.add(def, (d) => new ExtraObject(d, loader));
      this.objects.push(o);
      this.backdrop.add(o);
    }
    for (const o of this.objects) {
      this.group.add(o.group);
      this.targets.push(...o.targets);
    }

    // Runaway stars: the line back to where they were flung from.
    for (const def of DEEP_SKY) {
      if (!def.flight || movedToMap(def)) continue;
      const from = equatorialToScene(def.flight.ra, def.flight.dec).multiplyScalar(def.flight.distPc);
      const to = equatorialToScene(def.ra, def.dec).multiplyScalar(def.distPc);
      const line = flightLine(from, to);
      line.name = `flight-${def.id}`;
      this.guides.add(line);
    }

    // Map markers: one point per destination, coloured by category.
    const main = this.targets.filter((t) => t.category);
    const pos: number[] = [];
    const col: number[] = [];
    for (const t of main) {
      pos.push(t.position.x, t.position.y, t.position.z);
      col.push(...CATEGORY_COLOR[t.category!]);
    }
    this.markers = makePoints(pos, col, new Array(main.length).fill(1e-3), { brightness: 1.4, nearFade: 0, minPx: 3, maxPx: 3 });
    this.markers.name = 'deepsky-markers';
    this.markers.renderOrder = 7;
    this.guides.add(this.markers);
    this.guides.renderOrder = 100_000;
    this.group.add(this.guides);
  }

  /** Catalogue objects built on demand (the picked ones, and the stars the camera comes close to), by key. */
  private readonly extra = new Map<string, DeepObject>();

  /** Show an object under `key` (a catalogue entry as a body), replacing what that key held; null removes it. */
  setExtra(key: string, def: SystemDef): StarSystem;
  setExtra(key: string, def: Exclude<DeepDef, NebulaDef> | null): DeepObject | null;
  setExtra(key: string, def: Exclude<DeepDef, NebulaDef> | null): DeepObject | null {
    const old = this.extra.get(key);
    if (old) {
      this.group.remove(old.group);
      this.objects.splice(this.objects.indexOf(old), 1);
      // Spheres and quads are shared module geometry; the materials and point buffers are its own.
      old.group.traverse((o) => {
        const m = o as Mesh;
        if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
        const g = m.geometry as BufferGeometry | undefined;
        if (g && g.type !== 'SphereGeometry' && g.type !== 'PlaneGeometry') g.dispose();
      });
      this.extra.delete(key);
    }
    if (!def) return null;
    const made = drawn(def);
    this.extra.set(key, made);
    this.objects.push(made);
    this.group.add(made.group);
    return made;
  }

  /** The object under a key. */
  extraAt(key: string): DeepObject | undefined {
    return this.extra.get(key);
  }

  scaled(): ShaderMaterial[] {
    const out: ShaderMaterial[] = [this.markers.material];
    for (const o of this.objects) out.push(...o.scaled());
    return out;
  }

  /** Every picture the objects would load seen from `from`; resolves when all have settled. */
  /** One object after the other, or, once `hurry` says so, the rest together. */
  async preload(from: Vector3, hurry: () => boolean): Promise<void> {
    const rest: Promise<unknown>[] = [];
    for (const o of this.objects) {
      await calm(hurry);
      const job = o.preload?.(from).catch(() => undefined);
      if (!job) continue;
      if (hurry()) rest.push(job);
      else await job;
    }
    await Promise.all(rest);
  }

  update(dt: number, elapsed: number, camera: PerspectiveCamera, zoom: number, live = false, fast = elapsed): void {
    this.eye = camera.position;
    for (const o of this.objects) o.update({ camera, dt, elapsed, fast, live, focusId: this.focusId });
    this.order.apply(this.objects, camera.position, { centre: GAL.centre, backdrop: this.backdrop });
    // Markers guide from afar, step aside up close.
    this.markers.material.uniforms.uBrightness.value = 1.4 * MathUtils.smoothstep(zoom, 20, 400);
  }

  /**
   * The black hole worth ray-tracing this frame (largest Einstein ring on
   * screen), described in its own frame for the effect; null if none.
   */
  blackHole(camera: PerspectiveCamera, viewportCssHeight: number, sky: Texture | null, elapsed: number): BlackHoleView | null {
    const holes: BlackHoleInfo[] = [];
    for (const o of this.objects) holes.push(...o.blackHoles);
    return blackHoleView(holes, camera, viewportCssHeight, sky, elapsed);
  }
}
