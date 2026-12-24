import { Vector3 } from 'three';
import type { CelestialBody } from '../bodies/CelestialBody';
import type { Sun } from '../bodies/Sun';
import type { GalaxyView } from '../galaxy/GalaxyView';
import type { UniverseView } from '../universe/UniverseView';
import type { SurfaceArrival, SurfaceView } from '../surface/SurfaceView';
import { worldSite } from '../surface/worlds';
import { UNIVERSE_VIEW } from '../config/universe';
import { KM_PER_AU } from '../config/astro';
import { directionToPose } from './CameraRig';
import type { Engine } from './Engine';
import type { Navigator } from './Navigator';
import { scale } from './scale';
import type { Selection } from './Selection';
import { mapIdOf } from '../config/closeups';
import { routeTo, runRoute, type Level, type UniverseScale } from '../ui/scalePath';
import { SCALES } from '../config/universe';

/** Solar camera distance from the Sun where the trip hands over to the galaxy (AU, scene-mapped). */
const HANDOVER_AU = 8000;
/** Solar part of the trip out / back in (s). */
const OUT_S = 3;
const IN_S = 3.6;

/**
 * Solar System ↔ galaxy as one trip. Only the "Galaksiye çık" button leaves
 * (zooming out never switches): the camera speeds away from the Sun along
 * its line of sight, the galaxy view takes over behind a short dissolve
 * near the Sun and keeps pulling out. Back: the galaxy camera closes in on
 * the Sun, then the solar camera comes in from far out to the overview.
 */
/** The dive to the ground: how close it aims (Earth radii), its length, and when the sky takes over. */
const DIVE_RADII = 1.3;
const DIVE_S = 4.6;
const DIVE_SWAP = 0.8;

export class ViewSwitch {
  private swapping = false;
  private leaving = false;
  /** On the way from one view to another. */
  get moving(): boolean {
    return this.swapping || this.leaving;
  }

  private readonly listeners = new Set<(galaxy: boolean) => void>();
  private universe: UniverseView | null = null;
  private surface: SurfaceView | null = null;

  constructor(
    private readonly engine: Engine,
    readonly galaxy: GalaxyView,
    private readonly sun: Sun,
    private readonly nav: Navigator,
    private readonly selection: Selection,
  ) {
    galaxy.setMapMode(engine.rig.mapMode);
    engine.rig.onMapModeChange((on) => galaxy.setMapMode(on));
    galaxy.setExitHandler((dir) => this.transition(() => this.backToSolar(dir)));
    // Any user move during the trip out cancels it.
    engine.rig.onInterrupt(() => (this.leaving = false));
  }

  get inGalaxy(): boolean {
    return this.galaxy.active;
  }

  onChange(fn: (galaxy: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Swap views behind a dissolve, after `prepare` (loading, shader compiles) is done. */
  private transition(swap: () => void, prepare?: () => Promise<void>): void {
    if (this.swapping) return;
    this.swapping = true;
    void (prepare?.() ?? Promise.resolve()).then(() => {
      this.swapping = false;
      this.crossfade(swap, 900);
    });
  }

  /**
   * Swap views behind a dissolve: right after this frame is drawn, keep it,
   * switch, and fade it out over the new view. It keeps moving the way the
   * camera was going (`zoom`), so the swap never reads as a stop.
   */
  private crossfade(swap: () => void, ms = 1500, zoom = 1): void {
    if (this.swapping) return;
    this.swapping = true;
    const off = this.engine.onFrame(() => {
      off();
      this.engine.postfx.dissolve.start(ms, zoom);
      swap();
      this.swapping = false;
    });
  }

  private enter(dir: Vector3): void {
    this.selection.select(null);
    this.engine.rig.active = false;
    this.engine.postfx.setFlareSource(null);
    document.body.classList.add('mode-galaxy');
    this.galaxy.enter(dir, this.engine.camera.quaternion);
    this.listeners.forEach((fn) => fn(true));
  }

  /**
   * The universe map above the galaxy: "Evrene çık" pulls the galaxy camera
   * out to the Local Group, the map takes over behind a dissolve and keeps
   * pulling out to Laniakea; the way back mirrors it.
   */
  attachUniverse(u: UniverseView): void {
    this.universe = u;
    u.setMapMode(this.engine.rig.mapMode);
    this.engine.rig.onMapModeChange((on) => u.setMapMode(on));
    u.setExitHandler((dir) =>
      this.transition(() => {
        document.body.classList.remove('mode-universe');
        this.galaxy.resumeFromFar(dir, UNIVERSE_VIEW.entryMpc * 1e6);
      }),
    );
  }

  /**
   * The sky from the ground, below the Solar System: "Gökyüzü" dives at the night side of the
   * Earth and the surface view takes over on the way down; "Uzaya çık" dissolves back with the Earth in focus.
   */
  attachSurface(s: SurfaceView): void {
    this.surface = s;
    s.setExitHandler(() =>
      this.transition(() => {
        document.body.classList.remove('mode-surface');
        this.engine.setView();
        s.endVisit();
        this.engine.postfx.setFlareSource(this.sun);
        this.engine.rig.active = true;
        const back = this.nav.entry(this.surfaceReturnId) ?? this.nav.entry('earth');
        this.surfaceReturnId = 'earth';
        if (back) void this.nav.flyTo(back);
      }),
    );
  }

  private surfaceReturnId = 'earth';
  /** Leave the sky and fly to a body in the Solar System (a card's "Uzayda göster"). */
  leaveSurfaceTo(id: string): void {
    if (!this.surface?.active) return;
    this.surfaceReturnId = id;
    this.surface.leave();
  }

  /**
   * A deep-sky object's card on the surface sky: "Uzayda göster". Out through the Solar System to the
   * galaxy view, then a flight to the same object there (galaxy targets share the catalogue's ids).
   */
  showInGalaxy(id: string): void {
    const map = mapIdOf(id);
    if (map) return this.showOnMap(map);
    if (!this.surface?.active || !this.galaxy.targets.some((t) => t.id === id)) return;
    this.navigateTo('milkyWay');
    const token = this.routeToken;
    void this.waitUntil(() => token !== this.routeToken || (this.galaxy.active && !this.swapping && !this.leaving), 120000).then(async () => {
      if (token !== this.routeToken || !this.galaxy.active) return;
      const t = this.galaxy.targets.find((x) => x.id === id);
      if (t) await this.galaxy.flyToTarget(t);
    });
  }

  /** Flies to a place of the universe map and opens its card (set by the universe HUD's owner). */
  placeHandler: ((mapId: string) => void) | null = null;

  /** From any view to a place of the universe map. */
  showOnMap(mapId: string): void {
    if (this.inUniverse) return this.placeHandler?.(mapId);
    this.navigateTo('laniakea');
    const token = this.routeToken;
    void this.waitUntil(() => token !== this.routeToken || (this.inUniverse && !this.swapping && !this.leaving), 120000).then(() => {
      if (token !== this.routeToken || !this.inUniverse) return;
      this.cancelRoute();
      this.placeHandler?.(mapId);
    });
  }


  get inSurface(): boolean {
    return !!this.surface?.active;
  }

  /** Solar System → the sky from the ground: now, or at a moment with something to look at. */
  goToSurface(at?: SurfaceArrival): void {
    const s = this.surface;
    if (!s || s.active || this.galaxy.active || this.inUniverse || this.swapping || this.leaving) return;
    const ready = s.prepareEntry(at?.world).catch(() => undefined);
    const site = worldSite(at?.world);
    const world = site?.world;
    const earth = this.nav.entry(world ? world.toLowerCase() : 'earth');
    this.leaving = true;
    this.selection.select(null);
    const rig = this.engine.rig;
    // One unbroken dive: round to the night side and down, never coming to a stop in front of the Earth.
    if (earth) {
      const e = earth.body.getAbsolutePosition(new Vector3());
      const away = e.clone().sub(this.sun.getAbsolutePosition(new Vector3())).normalize();
      const side = new Vector3(0, 1, 0).cross(away).normalize();
      // The Moon and Mars have no lights at night, and their ground takes longer to come: towards the landing site, by day, and not so far down.
      const direction = site
        ? away.multiplyScalar(-1).addScaledVector((earth.body as CelestialBody).surfaceDirection(site.site.latDeg, site.site.lonDeg, new Vector3()), 1.1)
        : away.multiplyScalar(0.8).addScaledVector(side, 0.55).add(new Vector3(0, 0.22, 0));
      void rig.flyTo(earth.body, { distance: earth.body.getRadius() * (site ? 1.9 : DIVE_RADII), direction, duration: DIVE_S, ease: 'power1.inOut' });
    }
    const t0 = performance.now();
    const diving = this.waitUntil(() => performance.now() - t0 > DIVE_S * 1000 * DIVE_SWAP);
    void Promise.all([ready, diving]).then(() => {
      this.leaving = false;
      if (this.galaxy.active || this.inUniverse) return;
      this.crossfade(() => {
        rig.cancelFlight();
        rig.active = false;
        this.selection.select(null);
        this.engine.postfx.setFlareSource(null);
        document.body.classList.add('mode-surface');
        s.enter(at);
      }, 1700, 1.5);
    });
  }

  /** Where the camera is on the scale path. */
  get level(): Level {
    if (this.surface?.active) return 'surface';
    if (this.universe?.active) return this.universe.currentScale().id as UniverseScale;
    return this.galaxy.active ? 'milkyWay' : 'solar';
  }

  private routeToken = 0;
  /** Scale-path hook for the universe HUD (fly + show the scale card); defaults to a plain flight. */
  scaleHandler: ((id: UniverseScale) => Promise<void>) | null = null;

  /** Stop a scale-path trip between legs (Esc, a new trip). */
  cancelRoute(): void {
    this.routeToken++;
  }

  /**
   * Go to any level of the scale path, through as many views as it takes (solar → galaxy →
   * universe → a scale), one leg after another; a new trip or Esc stops it between legs.
   */
  navigateTo(to: Level): void {
    const token = ++this.routeToken;
    // A change of view under way: called off if it has only begun, waited for otherwise.
    if (this.leaving && !this.galaxy.active && to === 'solar') {
      this.leaving = false;
      void this.nav.home();
      return;
    }
    if (this.moving && this.level === to) {
      void this.waitUntil(() => !this.moving).then(() => token === this.routeToken && this.level !== to && this.navigateTo(to));
      return;
    }
    const settled = (ok: () => boolean) => this.waitUntil(() => ok() && !this.swapping && !this.leaving);
    void runRoute(
      routeTo(this.level, to),
      {
        toGalaxy: () => (this.goToGalaxy(), settled(() => this.galaxy.active)),
        toUniverse: () => (this.goToUniverse(), settled(() => this.inUniverse)),
        // The galaxy may still be settling from the universe hand-over: ask again until it goes.
        toSolar: async () => {
          for (let i = 0; i < 4 && this.galaxy.active && token === this.routeToken; i++) {
            void this.galaxy.returnToSun();
            await this.waitUntil(() => !this.galaxy.active && !this.swapping, 4000);
          }
          await settled(() => !this.galaxy.active && !this.inUniverse);
        },
        toGalaxyFromUniverse: () => (void this.universe?.returnHome(), settled(() => this.galaxy.active && !this.inUniverse)),
        toSurface: () => (this.goToSurface(), settled(() => this.inSurface)),
        fromSurface: () => (this.surface?.leave(), settled(() => !this.inSurface)),
        scale: (id) => {
          if (this.scaleHandler) return this.scaleHandler(id);
          const s = SCALES.find((x) => x.id === id);
          return s && this.universe ? this.universe.goScale(s) : Promise.resolve();
        },
      },
      () => token !== this.routeToken,
    );
  }

  /** Resolves once `ok()` holds (checked each frame), or after `timeoutMs`. */
  private waitUntil(ok: () => boolean, timeoutMs = 45000): Promise<void> {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const off = this.engine.onFrame(() => {
        if (ok() || performance.now() - t0 > timeoutMs) {
          off();
          resolve();
        }
      });
    });
  }

  get inUniverse(): boolean {
    return !!this.universe?.active;
  }

  goToUniverse(): void {
    const u = this.universe;
    if (!u || !this.galaxy.active || this.swapping || this.leaving) return;
    this.leaving = true;
    const ready = u.prepare();
    void this.galaxy.pullOut(UNIVERSE_VIEW.entryMpc * 1e6).then(() => {
      this.leaving = false;
      if (!this.galaxy.active) return;
      const dir = this.galaxy.camera.position.clone().normalize();
      this.transition(() => {
        this.galaxy.suspend();
        document.body.classList.add('mode-universe');
        u.enter(dir);
      }, () => ready.catch(() => undefined));
    });
  }

  /** Far end of the solar part of the trip (scene units from the Sun). */
  private handoverDistance(): number {
    return scale.distance(HANDOVER_AU * KM_PER_AU);
  }

  /** "Galaksiye çık": speed away from the Sun along the current line of sight, then hand over. */
  goToGalaxy(): void {
    if (this.galaxy.active || this.inSurface || this.leaving || this.swapping) return;
    const rig = this.engine.rig;
    rig.cancelFlight();
    const sunAbs = this.sun.getAbsolutePosition(new Vector3());
    const off = this.engine.origin.toAbsolute(this.engine.camera.position, new Vector3()).sub(sunAbs);
    const d0 = off.length();
    const dir = d0 > 0 ? off.divideScalar(d0) : new Vector3(0, 0.5, 1).normalize();
    // Loading and shader uploads start now, while the camera is on its way.
    const ready = this.galaxy.prepareEntry();
    const far = Math.max(this.handoverDistance(), d0 * 4);
    this.selection.select(null);
    rig.setFocus(this.sun);
    this.leaving = true;
    void rig.flyPose(directionToPose(dir, d0), directionToPose(dir, far), OUT_S, 'power2.in').then(() => {
      if (!this.leaving) return;
      this.leaving = false;
      this.transition(() => this.enter(dir), () => ready);
    });
  }

  private backToSolar(dir: Vector3): void {
    const engine = this.engine;
    engine.setView();
    engine.postfx.setFlareSource(this.sun);
    document.body.classList.remove('mode-galaxy');
    engine.rig.active = true;
    // Come in from far out along the galaxy camera's line of sight.
    void this.nav.homeFrom(dir, this.handoverDistance(), IN_S);
    this.listeners.forEach((fn) => fn(false));
  }
}
