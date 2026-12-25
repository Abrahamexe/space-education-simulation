import { KM_PER_AU } from '../config/astro';
import { scale, type ScaleMode } from './scale';
import { MathUtils, Vector3 } from 'three';
import { BeltPlace } from '../bodies/Regions';
import { CelestialBody } from '../bodies/CelestialBody';
import { Moon } from '../bodies/Moon';
import type { FocusEntry, SolarSystem } from '../bodies/SolarSystem';
import { INTERACTION } from '../config/visual';
import sunData from '../data/sun.json';
import { directionToPose } from './CameraRig';
import type { Engine } from './Engine';
import type { Selection } from './Selection';
import type { Focusable } from './types';

const F = INTERACTION.flight;

/** The main stops, from the Sun outwards (navigation bar, number keys, ← →). */
export const MAIN_BODIES = ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const UP = new Vector3(0, 1, 0);

/** The spacecraft mode's overview (NASA's Eyes stands about as far out). */
const WIDE = { au: 5.2, elevationDeg: 34 };

/**
 * High-level navigation: what "go to Saturn", "back" and "home" mean in
 * camera terms. Chooses framing distances (rings need more room), a sunlit
 * viewing side with a pleasing phase angle, and keeps the selection in sync.
 */
export class Navigator {
  private readonly tmp = new Vector3();

  constructor(
    private readonly engine: Engine,
    private readonly system: SolarSystem,
    private readonly selection: Selection,
  ) {
    selection.onSelect((e) => system.highlight(e && e.id !== 'sun' ? e.id : null));
    selection.onHover((e) => system.hoverHighlight(e?.id ?? null));
  }

  entry(id: string): FocusEntry | undefined {
    return this.system.focusables.find((f) => f.id === id);
  }

  /** Comfortable viewing distance for a body (scene units). */
  framingDistance(e: FocusEntry): number {
    // Framing is tuned for landscape; a portrait screen has a narrower
    // horizontal field of view, so back off accordingly.
    const aspect = this.engine.camera.aspect;
    return this.baseFraming(e) * (aspect < 1 ? Math.min(1 / aspect, 2.2) * 0.9 : 1);
  }

  private baseFraming(e: FocusEntry): number {
    const body = e.body;
    const view = body.getViewRadius?.() ?? body.getRadius();
    if (e.kind === 'comet' && view > body.getRadius() * 1.01) return view * F.cometTailFraming;
    if (e.kind === 'region') return view * F.framingRadii.region;
    if (body instanceof CelestialBody && body.rings) {
      return body.getRadius() * Math.max(F.ringFramingRadii, body.rings.outer * 2.6);
    }
    return body.getRadius() * F.framingRadii[e.kind];
  }

  /** Viewing direction: from the body towards the Sun, swung to show the terminator. */
  private sunlitDirection(body: Focusable): Vector3 {
    const pos = body.getAbsolutePosition(this.tmp.clone());
    if (pos.lengthSq() === 0) {
      // The Sun itself: keep the current viewing direction; a belt round it is seen from well above its plane.
      const now = this.engine.camera.position.clone().sub(this.engine.rig.controls.target).normalize();
      if (!(body instanceof BeltPlace)) return now;
      const flat = Math.hypot(now.x, now.z) || 1;
      return new Vector3((now.x / flat) * 0.82, 0.57, (now.z / flat) * 0.82);
    }
    const dir = pos.negate().normalize();
    dir.applyAxisAngle(UP, MathUtils.degToRad(F.phaseDeg));
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const el = MathUtils.degToRad(F.elevationDeg);
    return new Vector3((dir.x / flat) * Math.cos(el), Math.sin(el), (dir.z / flat) * Math.cos(el));
  }

  /** Each may take a click at a point of the screen before the bodies do (the Earth's satellites, a passing asteroid). */
  readonly interceptors: ((x: number, y: number) => boolean)[] = [];

  /** Things that are no bodies but can be clicked: the pointer shows it. */
  readonly clickable: ((x: number, y: number) => boolean)[] = [];

  /** Takes a pick instead of a flight (the second end of a measurement). */
  intercept: ((e: FocusEntry) => boolean) | null = null;

  /** Click, label, navigation bar, search, keys: cinematic flight to the body. */
  flyTo(e: FocusEntry): Promise<void> {
    if (this.intercept?.(e)) return Promise.resolve();
    this.selection.select(e);
    return this.engine.rig.flyTo(e.body, {
      distance: this.framingDistance(e),
      direction: this.sunlitDirection(e.body),
    });
  }

  /** The same flight without opening its card (the opening tour). */
  glide(e: FocusEntry, seconds: number): Promise<void> {
    return this.engine.rig.flyTo(e.body, { distance: this.framingDistance(e), direction: this.sunlitDirection(e.body), duration: seconds });
  }

  /** H: overview of the inner system. */
  home(): Promise<void> {
    const sun = this.entry('sun')!;
    this.selection.select(null);
    const { direction, distance } = this.homeView();
    return this.engine.rig.flyTo(sun.body, { distance, direction });
  }

  /**
   * Arriving from the galaxy: start far out along `dir` (from the Sun) and
   * fly in to the overview, slowing down as the system grows.
   */
  homeFrom(dir: Vector3, distance: number, seconds: number): Promise<void> {
    this.selection.select(null);
    const rig = this.engine.rig;
    rig.setFocus(this.entry('sun')!.body);
    const from = directionToPose(dir, distance);
    rig.setPose(from);
    const home = this.homeView();
    const to = directionToPose(home.direction, home.distance);
    // Turn the short way round.
    to.azimuth = from.azimuth + Math.atan2(Math.sin(to.azimuth - from.azimuth), Math.cos(to.azimuth - from.azimuth));
    return rig.flyPose(from, to, seconds, 'power2.out');
  }

  /** The scale the picture is at or on its way to. */
  scaleMode: () => ScaleMode = () => scale.mode;
  /** Spacecraft mode: the overview takes in the orbits out to a little beyond Mars. */
  wide = false;

  private homeView(): { direction: Vector3; distance: number } {
    const h = INTERACTION.home;
    const el = MathUtils.degToRad(h.elevationDeg);
    const az = MathUtils.degToRad(h.azimuthDeg);
    const direction = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    if (this.wide) {
      const el2 = MathUtils.degToRad(WIDE.elevationDeg);
      direction.set(Math.sin(az) * Math.cos(el2), Math.sin(el2), Math.cos(az) * Math.cos(el2));
      return { direction, distance: scale.radiusIn(this.scaleMode(), WIDE.au * KM_PER_AU) * Math.max(1, 1.1 / this.engine.camera.aspect) };
    }
    // The Sun as large as it will be once a scale switch under way is over.
    return { direction, distance: scale.radiusIn(this.scaleMode(), sunData.radiusKm) * h.radii };
  }

  /**
   * ← / →: the previous / next stop. Among a planet's moons while a moon is
   * selected, along the main bodies otherwise (wrapping at both ends).
   */
  step(dir: 1 | -1): Promise<void> {
    const cur = this.selection.selected;
    const ring = cur?.parent
      ? this.system.focusables.filter((f) => f.parent === cur.parent)
      : MAIN_BODIES.map((id) => this.entry(id)).filter((e): e is FocusEntry => !!e);
    let i = cur ? ring.findIndex((e) => e.id === cur.id) : -1;
    if (i < 0) {
      // A dwarf planet or the comet: continue from the Sun.
      i = dir > 0 ? -1 : 0;
    }
    const next = ring[(i + dir + ring.length) % ring.length];
    return this.flyTo(next);
  }

  /** Something of its own to leave first. */
  beforeBack: (() => boolean) | null = null;

  /** Esc: moon → its planet, anything else → home. */
  back(): Promise<void> {
    if (this.beforeBack?.()) return Promise.resolve();
    const cur = this.selection.selected;
    if (cur?.body instanceof Moon) {
      const parent = this.entry((cur.body.parent as CelestialBody).id);
      if (parent) return this.flyTo(parent);
    }
    return this.home();
  }
}
