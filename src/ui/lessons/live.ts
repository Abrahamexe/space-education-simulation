import { type PerspectiveCamera, Vector3 } from 'three';
import type { GalaxyTarget } from '../../galaxy/GalaxyView';
import type { UniverseTarget } from '../../universe/UniverseView';
import type { Pair } from './chart';
import type { LessonScene, LessonStage } from './LessonView';
import { lessonApp } from './lessons';

/** One step of a lesson played in the app's own views. */
export interface Part {
  span: Pair;
  marks: { at: number; label: string }[];
  timeText: (t: number) => string;
  readout: (t: number) => [string, string][];
  /** To where it plays; `on` turns false when the reader has gone on meanwhile. */
  go: (on: () => boolean) => Promise<void>;
  tags?: () => { label: string; at: Vector3 | null; below?: boolean }[];
  draw: (c: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
  /** Each frame, once there. */
  follow?: (t: number) => void;
  layers?: LessonScene['layers'];
  /** Keeps the scene in the middle on a phone (no chart over its lower part). */
  middle?: boolean;
}

/**
 * A lesson played in the app's own views: it travels between them, hands their picture to the lesson
 * and puts back on leaving what a step has changed.
 */
export abstract class LiveScene implements LessonScene {
  protected readonly app = lessonApp();
  protected step = 0;
  protected there = false;
  /** The step's dial. */
  protected value = 0;
  protected abstract readonly parts: Part[];
  private trip = 0;
  private readonly voids: boolean;
  private readonly stops: (() => void)[] = [];
  private readonly fov: number;
  private readonly eye = new Vector3();
  time = 0;
  readonly stage: LessonStage;

  constructor(protected readonly host: HTMLElement) {
    const { engine, galaxy, universe, views } = this.app;
    this.fov = galaxy.camera.fov;
    // The outlines of the great voids are a layer of the map, not of a lesson.
    this.voids = universe.voidsOn;
    if (this.voids) universe.voidsOn = false;
    const camera = (): PerspectiveCamera => (views.inUniverse ? universe.camera : galaxy.active ? galaxy.camera : engine.camera);
    this.stage = {
      get camera() {
        return camera();
      },
      renderer: engine.renderer,
      onUpdate: (fn) => {
        let last = performance.now();
        const off = engine.onFrame(() => {
          const now = performance.now();
          fn(Math.min(0.1, (now - last) / 1000));
          last = now;
          this.follow();
        });
        this.stops.push(off);
      },
      start: () => undefined,
    };
  }

  // ---- Travel ----------------------------------------------------------------------------------------
  enter(i: number): Promise<void> {
    const trip = ++this.trip;
    this.step = i;
    this.there = false;
    this.leave();
    const on = () => trip === this.trip;
    const go = async () => {
      // A change of view on its way (steps passed quickly) ends first.
      await this.until(() => !on() || !(this.app.views.moving || this.app.universe.goingHome));
      if (on()) await this.part.go(on);
    };
    return go().then(() => {
      if (on()) this.there = true;
    });
  }

  protected until(ok: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const off = this.app.engine.onFrame(() => {
        if (!ok() && performance.now() - t0 < 60_000) return;
        off();
        resolve();
      });
    });
  }

  /** To a thing in the galaxy, by its id or as a target made for the lesson. */
  protected async toGalaxy(on: () => boolean, target: string | GalaxyTarget): Promise<void> {
    const { views, galaxy } = this.app;
    if (!galaxy.active || views.inUniverse) views.navigateTo('milkyWay');
    await this.until(() => !on() || (galaxy.active && !views.inUniverse && !views.moving));
    if (!on()) return;
    views.cancelRoute();
    const t = typeof target === 'string' ? galaxy.targets.find((x) => x.id === target) : target;
    if (t) await galaxy.flyToTarget(t);
  }

  /** To a body of the Solar System. */
  protected async toSolar(on: () => boolean, id: string): Promise<void> {
    const { views, galaxy, nav } = this.app;
    if (galaxy.active || views.inUniverse) views.navigateTo('solar');
    await this.until(() => !on() || (!galaxy.active && !views.inUniverse && !views.moving));
    if (!on()) return;
    views.cancelRoute();
    const e = nav.entry(id);
    if (e) await nav.flyTo(e);
  }

  /** To one of the map's scales. */
  protected async toScale(on: () => boolean, id: 'laniakea' | 'web' | 'observable'): Promise<void> {
    const { views, universe } = this.app;
    views.navigateTo(id);
    await this.until(() => !on() || (views.inUniverse && !views.moving && !universe.moving && views.level === id));
  }

  /** To one of the map's places. */
  protected async toPlace(on: () => boolean, id: string): Promise<void> {
    const { views, universe } = this.app;
    views.showOnMap(id);
    await this.until(() => !on() || (views.inUniverse && !views.moving && universe.moving));
    await this.until(() => !on() || !universe.moving);
  }

  /** To a point of the map (Mpc, scene frame), seen from `frameMpc` away. */
  protected async toPoint(on: () => boolean, id: string, position: Vector3, frameMpc: number): Promise<void> {
    if (!on()) return;
    await this.app.universe.goTarget({ def: { id, name: id, kind: 'galaxy', frameMpc }, position, distMpc: position.length() } as UniverseTarget);
  }

  /** Narrows the galaxy camera's view to `tall` parts of its distance, as a telescope does: from far off
   * things stand as on the sky, without perspective. */
  protected narrow(tall: number): void {
    const cam = this.app.galaxy.camera;
    const want = ((2 * Math.atan(tall / 2)) / Math.min(1, cam.aspect)) * (180 / Math.PI);
    if (Math.abs(cam.fov / want - 1) < 0.002) return;
    cam.fov *= (want / cam.fov) ** 0.05;
    cam.updateProjectionMatrix();
  }

  /** Puts back what the step changed; more in the lessons that change more. */
  protected leave(): void {
    delete this.host.dataset.locked;
    const cam = this.app.galaxy.camera;
    for (const c of [cam, this.app.universe.camera, this.app.engine.camera]) if (c.view?.enabled) c.clearViewOffset();
    if (cam.fov !== this.fov) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  private follow(): void {
    // On a phone the chart takes the lower part of the picture: the rest moves up above it.
    const { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement;
    const eye = this.stage.camera;
    if (this.there && w < 600 && !this.part.middle) eye.setViewOffset(w, h, 0, h * 0.2, w, h);
    else if (eye.view?.enabled) eye.clearViewOffset();
    if (this.there) this.part.follow?.(this.time);
  }

  // ---- What the shell shows -------------------------------------------------------------------------------
  protected get part(): Part {
    return this.parts[this.step];
  }
  get span() {
    return this.part.span;
  }
  get marks() {
    return this.part.marks;
  }
  get layers(): LessonScene['layers'] {
    return this.part.layers ?? [];
  }
  timeText(t: number): string {
    return this.part.timeText(t);
  }
  readout() {
    return this.part.readout(this.time);
  }
  tags() {
    const all = this.part.tags?.() ?? [];
    return this.there ? all : all.map((x) => ({ ...x, at: null }));
  }
  setLayer(_id: string, _on: boolean): void {}
  dial(v: number): void {
    this.value = v;
  }
  draw(c: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.there) this.part.draw(c, w, h, this.time);
  }

  protected screen(p: Vector3, w: number, h: number): Pair {
    const q = this.eye.copy(p).project(this.stage.camera);
    return [(q.x * 0.5 + 0.5) * w, (0.5 - q.y * 0.5) * h];
  }

  dispose(): void {
    this.trip++;
    this.app.views.cancelRoute();
    this.leave();
    if (this.voids) this.app.universe.voidsOn = true;
    for (const off of this.stops) off();
  }
}

/** The measurements behind the lessons (scripts/build-lessons.mjs), fetched once. */
export interface Measured {
  spectra: Record<'vega' | 'sun' | 'lamlep' | 'vb8' | 'q3c273', number[]>;
  transit: Pair[];
  rv: [number, number, number][];
  s2: Pair[];
  m33: { v: [number, number, number][]; stars: Pair[]; gas: Pair[] };
  bao: { near: [number, number, number][]; far: [number, number, number][] };
  sne: [number, number, number][];
  /** By mass: [Myr, log L, log T, log R]. */
  tracks: Record<string, [number, number, number, number][]>;
}
let data: Promise<Measured> | null = null;
export const measured = (): Promise<Measured> =>
  (data ??= fetch(`${import.meta.env.BASE_URL}data/lessons.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`lessons.json: ${r.status}`);
      return r.json() as Promise<Measured>;
    })
    .catch((e: unknown) => {
      data = null;
      throw e;
    }));

/** Between the points of a table sorted by its first column. */
export function between(table: readonly (readonly number[])[], x: number, col = 1): number {
  const i = table.findIndex((q) => q[0] >= x);
  if (i < 0) return table[table.length - 1][col];
  if (i === 0) return table[0][col];
  const [a, b] = [table[i - 1], table[i]];
  return a[col] + ((b[col] - a[col]) * (x - a[0])) / (b[0] - a[0] || 1);
}
