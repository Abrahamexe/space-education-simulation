import { MathUtils, type PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { closeUpOf, outsideOf } from '../config/closeups';
import type { ExtraDef } from '../config/extragalactic';
import type { BlackHoleView } from '../core/effects/BlackHoleEffect';
import type { Loader } from '../core/Loader';
import data from '../data/generated/universe.json';
import { blackHoleView } from '../galaxy/blackHoleView';
import type { BlackHoleInfo, DeepObject, DeepTarget } from '../galaxy/objects/common';
import { DrawOrder } from '../galaxy/objects/drawOrder';
import { ExtraObject } from '../galaxy/objects/ExtraObject';
import { PictureSizes } from '../galaxy/objects/PictureSizes';
import { SlicedNebula } from '../galaxy/objects/SlicedNebula';
import { StarSystem } from '../galaxy/objects/StarSystem';
import { tx } from '../i18n/core.ts';
import type { UniverseTarget } from './UniverseView';

/** Parsecs per Mpc (the universe map's unit). */
const PC = 1e6;
/** A star is a point long before the camera is near it: the map gives way from here on (pc). */
const STAR_REACH_PC = 50;

/** One way of looking at a close-up (Mpc, scene frame). */
export interface CloseView {
  id: string;
  /** Words on the card's switch. */
  label: string;
  target: DeepTarget;
  position: Vector3;
  distance: number;
  minDistance: number;
}

interface Item {
  id: string;
  obj: DeepObject;
  position: Vector3;
  views: CloseView[];
  /** Camera distance of the widest view (Mpc). */
  reach: number;
  reachMin: number;
  /** A thing inside the Large Magellanic Cloud. */
  inCloud: boolean;
}

/** How far the camera stands from a view, and may come (Mpc). */
const reachOf = (x: DeepTarget) => ({ distance: x.framePc / PC, minDistance: (x.minPc ?? x.framePc * 0.05) / PC });

/**
 * The places of the universe map as bodies: galaxies, clusters, quasars with their black holes and
 * jets, the first galaxies, and what there is to see inside the Magellanic Clouds. Like LocalGroupDeep
 * they live in a scene of their own in parsecs, drawn over the map by the same scaled camera.
 */
export class CloseUps {
  readonly scene = new Scene();
  private readonly items = new Map<string, Item>();
  private readonly objects: DeepObject[] = [];
  private readonly order = new DrawOrder();
  private readonly holes: BlackHoleInfo[] = [];
  private elapsed = 0;
  private camera: PerspectiveCamera | null = null;
  private any = false;
  /** 0..1: how far the camera has come up to one of them (the map behind gives way by as much). */
  amount = 0;
  /** The same for the things inside the Large Magellanic Cloud: its own picture gives way to them. */
  inCloud = 0;

  private readonly sizes = new PictureSizes(this.objects, this.scene, () => this.camera?.position ?? null, (now, before) => {
    for (const it of this.items.values()) {
      if (it.obj !== before) continue;
      it.obj = now;
      for (const v of it.views) Object.assign(v, reachOf(v.target));
      it.reach = Math.max(it.reachMin, ...it.views.map((v) => v.distance));
      this.onResize(it.views);
    }
  });
  /** A picture changed size, and its views' distances with it. */
  onResize: (views: readonly CloseView[]) => void = () => undefined;

  constructor(places: readonly UniverseTarget[], private readonly loader: Loader) {
    for (const t of places) {
      const distPc = t.distMpc * PC;
      // At the map's own distance, so that the card, the menu and the readout agree.
      const extra = closeUpOf(t.def.id);
      if (extra) this.addExtra(t.def.id, { ...extra, distPc }, loader);
      const inside = outsideOf(t.def.id);
      if (!inside) continue;
      if (inside.kind === 'nebula') {
        const o = this.sizes.add({ ...inside, distPc }, (d) => new SlicedNebula(d, loader));
        this.add(t.def.id, o, o.position, [[o.targets[0], tx('Bulutsu')]], true);
      } else {
        const o = new StarSystem({ ...inside, distPc });
        // No closer than the star's own body.
        const minPc = o.targets.find((x) => x.kind === 'star')?.minPc;
        this.add(t.def.id, o, o.position, [[{ ...o.targets[0], minPc }, tx('Yıldız')]], true, STAR_REACH_PC);
      }
    }
    // The black holes of the Local Group's galaxies, in the middle of their pictures (LocalGroupDeep).
    for (const g of data.localGroup) {
      const def = closeUpOf(`lg-${g.name}`);
      if (def) this.addExtra(`lg-${g.name}`, { ...def, ra: g.ra, dec: g.dec, distPc: g.dMpc * PC }, loader);
    }
  }

  /** A galaxy of the full list comes to stand on the map, and goes again. */
  addGuest(def: ExtraDef): void {
    if (!this.items.has(def.id)) this.addExtra(def.id, def, this.loader);
  }

  removeGuest(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    this.items.delete(id);
    this.objects.splice(this.objects.indexOf(it.obj), 1);
    this.scene.remove(it.obj.group);
    (it.obj as ExtraObject).dispose();
  }

  private addExtra(id: string, def: ExtraDef, loader: Loader): void {
    const obj = this.sizes.add(def, (d) => new ExtraObject(d, loader)) as ExtraObject;
    const member = id.startsWith('lg-');
    const label = (x: DeepTarget) =>
      x.kind === 'blackhole' ? tx('Kara delik') : x.id.endsWith('-wide') ? tx('Çevresi') : def.menu === 'cluster' ? tx('Kümenin kalbi') : tx('Galaksi');
    this.add(id, obj, obj.position, obj.targets.filter((x) => !member || x.kind === 'blackhole').map((x) => [x, label(x)]), false);
  }

  private add(id: string, obj: DeepObject, posPc: Vector3, views: [DeepTarget, string][], inCloud: boolean, reachPc = 0): void {
    this.scene.add(obj.group);
    this.objects.push(obj);
    const position = posPc.clone().divideScalar(PC);
    const made = views.map(([x, label]) => ({
      id: x.id,
      label,
      target: x,
      position,
      ...reachOf(x),
    }));
    this.items.set(id, { id, obj, position, views: made, reachMin: reachPc / PC, reach: Math.max(reachPc / PC, ...made.map((v) => v.distance)), inCloud });
  }

  views(id: string): readonly CloseView[] {
    return this.items.get(id)?.views ?? [];
  }

  /** Start loading the pictures ahead of a flight. */
  preload(id: string, v: CloseView): void {
    const from = v.position.clone().multiplyScalar(PC).addScaledVector(v.target.viewDir ?? new Vector3(0, 0, 1), v.target.framePc);
    void this.items.get(id)?.obj.preload?.(from);
  }

  /** `cam`: the map's camera; `pc`: the same in parsecs. */
  update(cam: PerspectiveCamera, pc: PerspectiveCamera, dt: number, scale: number, off: boolean): void {
    this.elapsed += dt;
    this.camera = pc;
    this.any = false;
    this.amount = 0;
    this.inCloud = 0;
    this.holes.length = 0;
    // The one the camera is at: the nearest for its size (its picture is solid before the others').
    let focus: string | null = null;
    let best = Infinity;
    for (const it of this.items.values()) {
      const r = cam.position.distanceTo(it.position) / it.reach;
      const k = off ? 0 : 1 - MathUtils.smoothstep(Math.log10(r), 0.5, 1.8);
      it.obj.group.visible = k > 0;
      if (k <= 0) continue;
      this.any = true;
      this.amount = Math.max(this.amount, k);
      if (it.inCloud) this.inCloud = Math.max(this.inCloud, k);
      if (r < best) {
        best = r;
        focus = it.obj.targets[0].id;
      }
    }
    if (!this.any) return;
    for (const { obj } of this.items.values()) {
      if (!obj.group.visible) continue;
      obj.update({ camera: pc, dt, elapsed: this.elapsed, focusId: focus });
      for (const m of obj.scaled()) m.uniforms.uScale.value = scale;
      this.holes.push(...obj.blackHoles);
    }
    this.order.apply(this.objects, pc.position);
  }

  /** The black hole to ray-trace this frame, if one is close. */
  blackHole(viewportCssHeight: number): BlackHoleView | null {
    return this.holes.length && this.camera ? blackHoleView(this.holes, this.camera, viewportCssHeight, null, this.elapsed) : null;
  }

  render(renderer: WebGLRenderer): void {
    if (!this.any || !this.camera) return;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }
}
