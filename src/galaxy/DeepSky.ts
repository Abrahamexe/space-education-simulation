import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  type Object3D,
  Line,
  LineBasicMaterial,
  MathUtils,
  Matrix3,
  type Mesh,
  PerspectiveCamera,
  Vector3,
  type ShaderMaterial,
  type Texture,
} from 'three';
import { DEEP_SKY, type Category, type SystemDef } from '../config/deepsky';
import { EXTRAGALACTIC } from '../config/extragalactic';
import { ExtraObject } from './objects/ExtraObject';
import type { BlackHoleView } from '../core/effects/BlackHoleEffect';
import type { Loader } from '../core/Loader';
import { SCENE_TO_GALACTIC, equatorialToScene } from '../physics/frames';
import { makePoints } from './GalaxyModel';
import { Cluster } from './objects/Cluster';
import { PulsarObject } from './objects/PulsarObject';
import { SgrA } from './objects/SgrA';
import { SlicedNebula } from './objects/SlicedNebula';
import { StarSystem } from './objects/StarSystem';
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
  line.frustumCulled = false;
  line.renderOrder = 6;
  return line;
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
  private readonly order: { o: DeepObject; d: number }[] = [];
  private readonly groupsOf = new WeakMap<DeepObject, Object3D[]>();
  private readonly tmp = new Vector3();
  private readonly camRot = new Matrix3();
  private readonly invRot = new Matrix3();

  constructor(loader: Loader) {
    this.objects.push(new SgrA());
    for (const def of DEEP_SKY) {
      if (def.kind === 'nebula') this.objects.push(new SlicedNebula(def, loader));
      else if (def.kind === 'system') this.objects.push(new StarSystem(def));
      else if (def.kind === 'pulsar') this.objects.push(new PulsarObject(def));
      else this.objects.push(new Cluster(def));
    }
    // Beyond the Milky Way, out to TON 618.
    for (const def of EXTRAGALACTIC) this.objects.push(new ExtraObject(def, loader));
    for (const o of this.objects) {
      this.group.add(o.group);
      this.targets.push(...o.targets);
    }

    // Runaway stars: the line back to where they were flung from.
    for (const def of DEEP_SKY) {
      if (!def.flight) continue;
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

  /** Catalogue stars built as bodies on demand (the picked one, and those the camera comes close to), by key. */
  private readonly extra = new Map<string, StarSystem>();

  /** Show a star system under `key` (a catalogue star as a body), replacing what that key held; null removes it. */
  setExtra(key: string, def: SystemDef | null): StarSystem | null {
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
    const sys = new StarSystem(def);
    this.extra.set(key, sys);
    this.objects.push(sys);
    this.group.add(sys.group);
    return sys;
  }

  /** Keys of the extra bodies shown. */
  extraKeys(): string[] {
    return [...this.extra.keys()];
  }

  scaled(): ShaderMaterial[] {
    const out: ShaderMaterial[] = [this.markers.material];
    for (const o of this.objects) out.push(...o.scaled());
    return out;
  }

  /** Every picture the objects would load seen from `from`; resolves when all have settled. */
  preload(from: Vector3): Promise<void> {
    return Promise.all(this.objects.map((o) => o.preload?.(from).catch(() => undefined))).then(() => undefined);
  }

  update(dt: number, elapsed: number, camera: PerspectiveCamera, zoom: number): void {
    for (const o of this.objects) o.update({ camera, dt, elapsed, focusId: this.focusId });
    // Objects draw farthest first (a Group's renderOrder orders its whole
    // subtree), after the galaxy itself: a picture then hides what lies
    // behind it (its cover) without dimming what is in front.
    const order = this.order;
    order.length = 0;
    for (const o of this.objects) {
      if (!o.group.visible) continue;
      const p = (o as { position?: Vector3 }).position;
      order.push({ o, d: p ? camera.position.distanceToSquared(p) : 0 });
    }
    order.sort((a, b) => b.d - a.d);
    for (let i = 0; i < order.length; i++) {
      // A nested Group starts its own order: give it the object's.
      let groups = this.groupsOf.get(order[i].o);
      if (!groups) {
        groups = [];
        order[i].o.group.traverse((x) => (x as Group).isGroup && groups!.push(x));
        this.groupsOf.set(order[i].o, groups);
      }
      for (const x of groups) x.renderOrder = 1 + i;
    }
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
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const pxPerRad = viewportCssHeight / (2 * tanHalf);
    let best: BlackHoleInfo | null = null;
    let bestPx = 0.6;
    for (const h of holes) {
      const D = camera.position.distanceTo(h.position);
      if (!(D > 0)) continue;
      // Einstein radius for a background at infinity: sqrt(2 Rs / D).
      const px = Math.sqrt((2 * h.rsPc) / D) * pxPerRad;
      if (px < bestPx) continue;
      // Well behind the camera: skip.
      this.tmp.copy(h.position).applyMatrix4(camera.matrixWorldInverse);
      if (this.tmp.z > 0 && D > h.rsPc * 60) continue;
      best = h;
      bestPx = px;
    }
    if (!best) return null;

    this.invRot.copy(best.rot).transpose();
    const camPos = camera.position.clone().sub(best.position).applyMatrix3(this.invRot).divideScalar(best.rsPc);
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements;
    const right = new Vector3(e[0], e[1], e[2]).normalize().applyMatrix3(this.invRot);
    const up = new Vector3(e[4], e[5], e[6]).normalize().applyMatrix3(this.invRot);
    const back = new Vector3(e[8], e[9], e[10]).normalize().applyMatrix3(this.invRot);
    this.camRot.set(right.x, up.x, back.x, right.y, up.y, back.y, right.z, up.z, back.z);
    const skyMat = SCENE_TO_GALACTIC.clone().multiply(best.rot);
    return {
      camPos,
      camRot: this.camRot,
      tanHalfFov: tanHalf,
      disc: best.disc,
      sky,
      skyGain: best.skyGain ?? 1.4,
      skyMat,
      time: elapsed,
    };
  }
}
