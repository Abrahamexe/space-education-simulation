import { AmbientLight, DirectionalLight, PMREMGenerator, Vector3, type Object3D, type Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import trackData from '../data/generated/spacecraft.json';
import { SPACECRAFT, type CraftDef } from '../config/spacecraft';
import type { Engine } from '../core/Engine';
import type { FrameContext } from '../core/types';
import type { SolarSystem } from '../bodies/SolarSystem';
import { CraftMapper } from './CraftMapper';
import { craftModel, fitted, Spacecraft } from './Spacecraft';
import type { CraftTrackData } from './Trajectory';

/** Frame time path building may take (ms). */
const PATH_BUILD_MS = 4;
const LIGHT = 2.2;

/**
 * Telescopes and probes (config/spacecraft.ts) in the solar-system view:
 * builds them, registers them for search, labels, picking and the info
 * card, lights the nearest one from the Sun and hides them all in the
 * playground (its bodies no longer follow the ephemerides) or while the
 * spacecraft mode is off.
 */
export class SpacecraftLayer {
  readonly crafts: Spacecraft[] = [];
  /** On while the spacecraft list in the left menu is open (Hud: true scale, trails, markers). */
  private on = false;
  private hiddenByPlayground = false;
  /** What bare metal mirrors. */
  readonly env: Texture;
  private readonly gltf: GLTFLoader;
  /** Sunlight on what is looked at, where that is no craft of this layer (a satellite in the Earth's shadow: 0). */
  shade = 1;
  private readonly light = new DirectionalLight(0xffffff, LIGHT);
  private readonly ambient = new AmbientLight(0xffffff, 0.05);
  private readonly camAbs = new Vector3();
  private readonly tmp = new Vector3();
  private readonly listeners = new Set<(on: boolean) => void>();

  constructor(
    private readonly engine: Engine,
    system: SolarSystem,
  ) {
    const mapper = new CraftMapper(system);
    const gltf = this.gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const pmrem = new PMREMGenerator(engine.renderer);
    const env = this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    engine.scene.add(this.light, this.light.target, this.ambient);
    const tracks = (trackData as unknown as { craft: Record<string, CraftTrackData> }).craft;
    for (const def of SPACECRAFT) {
      const track = tracks[def.track];
      if (!track) continue;
      const craft = new Spacecraft(def, track, mapper, engine.world, gltf, env);
      this.crafts.push(craft);
      system.addFocusable({ id: def.id, name: def.name, kind: 'craft', body: craft });
    }
    // Positions after planets and moons have moved this frame (the camera follows them);
    // sizes, paths and light once the camera has moved too.
    engine.add({ update: (ctx) => this.update(ctx) }, 2, true);
    engine.addLate({ update: (ctx) => this.updateView(ctx) }, 0, true);
  }

  get visible(): boolean {
    return this.on;
  }

  set visible(v: boolean) {
    if (v === this.on) return;
    this.on = v;
    this.listeners.forEach((fn) => fn(v));
  }

  /** Spacecraft mode in effect (on, and not hidden by the playground). */
  get active(): boolean {
    return this.on && !this.hiddenByPlayground;
  }

  onChange(fn: (on: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Voyage paths and orbits drawn (the orbit toggle while in spacecraft mode). */
  get showPaths(): boolean {
    return this.pathsOn;
  }

  set showPaths(v: boolean) {
    this.pathsOn = v;
    for (const c of this.crafts) c.pathsOn = v;
  }

  private pathsOn = true;

  /** Developer panel: model size multiplier (1 = the bodies' size curve). */
  set exaggeration(k: number) {
    this.exag = k;
    for (const c of this.crafts) c.exaggeration = k;
  }

  get exaggeration(): number {
    return this.exag;
  }

  private exag = 1;

  /** Developer panel: path brightness, marker size. */
  tune(o: { pathGain?: number; markerScale?: number }): void {
    for (const c of this.crafts) Object.assign(c, o);
  }

  setPlayground(active: boolean): void {
    this.hiddenByPlayground = active;
  }

  craft(id: string): Spacecraft | undefined {
    return this.crafts.find((c) => c.id === id);
  }

  /** The craft of a catalogue number, if it is one of these. */
  defOf(norad: number): CraftDef | undefined {
    return SPACECRAFT.find((d) => d.norad === norad);
  }

  /** The model of a craft by its catalogue number (metres), if there is one here. */
  modelOf(norad: number): Promise<{ object: Object3D; def: CraftDef }> | null {
    const def = this.defOf(norad);
    return def ? craftModel(def, this.gltf, this.env).then((object) => ({ object: fitted(object, def.sizeM), def })) : null;
  }

  highlight(selectedId: string | null, hoveredId: string | null): void {
    for (const c of this.crafts) c.highlight = c.id === selectedId ? 1 : c.id === hoveredId ? 0.5 : 0;
  }

  private update(ctx: FrameContext): void {
    if (!this.engine.rig.active) return;
    const show = this.on && !this.hiddenByPlayground;
    for (const c of this.crafts) c.update(ctx, show);
  }

  private updateView(ctx: FrameContext): void {
    if (!this.engine.rig.active) return;
    const focus = this.engine.rig.focusTarget;
    const closeUp = !!focus && this.crafts.includes(focus as Spacecraft);
    this.engine.origin.toAbsolute(ctx.cameraPosition, this.camAbs);
    // Path building gets a few milliseconds of each frame.
    const budget = { until: performance.now() + PATH_BUILD_MS };
    const view = { closeUp };
    let nearest: Spacecraft | null = null;
    let best = Infinity;
    for (const c of this.crafts) {
      c.updateView(ctx, this.camAbs, view, budget);
      if (c.hidden) continue;
      const d = c.getAbsolutePosition(this.tmp).distanceTo(this.camAbs) / c.getRadius();
      if (d < best) {
        best = d;
        nearest = c;
      }
    }
    // Sunlight on the craft nearest the camera (in its own size units).
    if (nearest) {
      this.light.intensity = LIGHT;
      this.shine(nearest.getAbsolutePosition(this.tmp));
    } else {
      // Whatever else has a model: where the camera looks.
      this.light.intensity = LIGHT * this.shade;
      this.shine(this.engine.origin.toAbsolute(this.engine.rig.controls.target, this.tmp));
    }
  }

  private shine(abs: Vector3): void {
      const render = this.engine.origin.toRender(abs, new Vector3());
      const toSun = abs.lengthSq() > 0 ? abs.clone().negate().normalize() : new Vector3(0, 1, 0);
      this.light.position.copy(render).add(toSun);
      this.light.target.position.copy(render);
      this.light.target.updateMatrixWorld();
  }
}
