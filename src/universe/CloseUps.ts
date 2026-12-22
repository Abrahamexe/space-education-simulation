import { MathUtils, type PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { closeUpOf } from '../config/closeups';
import type { BlackHoleView } from '../core/effects/BlackHoleEffect';
import type { Loader } from '../core/Loader';
import { blackHoleView } from '../galaxy/blackHoleView';
import type { DeepTarget } from '../galaxy/objects/common';
import { ExtraObject } from '../galaxy/objects/ExtraObject';
import { tx } from '../i18n/core.ts';
import type { UniverseTarget } from './UniverseView';

/** Parsecs per Mpc (the universe map's unit). */
const PC = 1e6;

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
  obj: ExtraObject;
  position: Vector3;
  views: CloseView[];
  /** Camera distance of the widest view (Mpc). */
  reach: number;
}

/**
 * Far places of the universe map as bodies: the Virgo cluster's heart, the quasars with their black
 * holes and jets, the first galaxies. Like LocalGroupDeep they live in a scene of their own in
 * parsecs, drawn over the map by the same scaled camera.
 */
export class CloseUps {
  readonly scene = new Scene();
  private readonly items = new Map<string, Item>();
  private elapsed = 0;
  private camera: PerspectiveCamera | null = null;
  private near: Item | null = null;
  /** 0..1: how far the camera has come up to one of them (the map behind gives way by as much). */
  amount = 0;

  constructor(places: readonly UniverseTarget[], loader: Loader) {
    for (const t of places) {
      const def = closeUpOf(t.def.id);
      if (!def) continue;
      // At the map's own distance, so that the card, the menu and the readout agree.
      const obj = new ExtraObject({ ...def, distPc: t.distMpc * PC }, loader);
      this.scene.add(obj.group);
      const position = obj.position.clone().divideScalar(PC);
      const label = (x: DeepTarget) =>
        x.kind === 'blackhole' ? tx('Kara delik') : x.id.endsWith('-wide') ? tx('Çevresi') : def.menu === 'cluster' ? tx('Kümenin kalbi') : tx('Galaksi');
      const views = obj.targets.map((x) => ({
        id: x.id,
        label: label(x),
        target: x,
        position,
        distance: x.framePc / PC,
        minDistance: (x.minPc ?? x.framePc * 0.05) / PC,
      }));
      this.items.set(t.def.id, { obj, position, views, reach: Math.max(...views.map((v) => v.distance)) });
    }
  }

  views(id: string): readonly CloseView[] {
    return this.items.get(id)?.views ?? [];
  }

  /** Start loading the pictures ahead of a flight. */
  preload(id: string, v: CloseView): void {
    const from = v.position.clone().multiplyScalar(PC).addScaledVector(v.target.viewDir ?? new Vector3(0, 0, 1), v.target.framePc);
    void this.items.get(id)?.obj.preload(from);
  }

  /** `cam`: the map's camera; `pc`: the same in parsecs. */
  update(cam: PerspectiveCamera, pc: PerspectiveCamera, dt: number, scale: number, off: boolean): void {
    this.elapsed += dt;
    this.camera = pc;
    this.near = null;
    this.amount = 0;
    for (const it of this.items.values()) {
      const k = off ? 0 : 1 - MathUtils.smoothstep(Math.log10(cam.position.distanceTo(it.position) / it.reach), 0.5, 1.8);
      it.obj.group.visible = k > 0;
      if (k <= 0) continue;
      this.near = it;
      this.amount = k;
      it.obj.update({ camera: pc, dt, elapsed: this.elapsed, focusId: it.obj.def.id });
      for (const m of it.obj.scaled()) m.uniforms.uScale.value = scale;
    }
  }

  /** The black hole to ray-trace this frame, if one is close. */
  blackHole(viewportCssHeight: number): BlackHoleView | null {
    return this.near && this.camera ? blackHoleView(this.near.obj.blackHoles, this.camera, viewportCssHeight, null, this.elapsed) : null;
  }

  render(renderer: WebGLRenderer): void {
    if (!this.near || !this.camera) return;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }
}
