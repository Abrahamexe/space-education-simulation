import { Vector3 } from 'three';
import planetsData from '../data/planets.json';
import moonsData from '../data/moons.json';
import dwarfData from '../data/dwarf-planets.json';
import cometData from '../data/comets.json';
import asteroidData from '../data/asteroids.json';
import satellitesData from '../data/generated/satellites.json';
import { TheoryOrbit, planetPosition, smallBodyOrbit } from '../physics/theory';
import smallBodiesData from '../data/generated/small-bodies.json';
import { PLANETS } from '../config/visual';
import { QUALITY_PRESETS, type QualityLevel } from '../config/quality';
import { sunUniforms } from '../core/lighting';
import type { Engine } from '../core/Engine';
import type { Loader } from '../core/Loader';
import type { Focusable, FrameContext } from '../core/types';
import { OsculatingOrbit, TableOrbit, type OsculatingElementsData } from '../physics/orbits';
import { Belt } from './Belt';
import type { BeltBody } from './beltData';
import type { CelestialBody } from './CelestialBody';
import { Apophis } from './Apophis';
import { Comet } from './Comet';
import { Earth } from './Earth';
import { Heliosphere } from './Heliosphere';
import { BeltPlace, OortCloud, TrojanSwarm, LagrangePoint } from './Regions';
import { Moon, type MoonData, type SatelliteRecord } from './Moon';
import { orbitFocusUniforms } from './OrbitLine';
import { Planet, type HeliocentricBodyData } from './Planet';
import type { PlanetData } from './planetTypes';
import type { Sun } from './Sun';
import { tx } from '../i18n/core.ts';

export type BodyKind = 'star' | 'planet' | 'dwarf' | 'asteroid' | 'moon' | 'comet' | 'region' | 'craft';

export interface FocusEntry {
  id: string;
  name: string;
  kind: BodyKind;
  body: Focusable;
  /** Parent id for moons. */
  parent?: string;
}

/** Update priorities: parents must move before their moons. */
const PRIORITY_HELIOCENTRIC = 0;
const PRIORITY_MOON = 1;

/**
 * Builds the whole system from the data files (adding a body = adding a JSON
 * entry) and owns the per-frame plumbing shared by all bodies: sunlight
 * uniforms, view-dependent updates, eclipses, orbit visibility, belts.
 */
export class SolarSystem {
  readonly planets: Planet[] = [];
  readonly dwarfs: Planet[] = [];
  /** Asteroids, a Kuiper-belt object and an interstellar visitor. */
  readonly asteroids: Planet[] = [];
  readonly moons: Moon[] = [];
  readonly comets: Comet[] = [];
  readonly asteroidBelt: Belt;
  /** Termination shock and heliopause; shown with the belts. */
  readonly heliosphere = new Heliosphere();
  /** The Sun's outermost shell of comets; shown with the belts, from far away. */
  readonly oort = new OortCloud();
  /** Jupiter's L4 / L5 Trojan swarms (places to fly to; their rocks are in the main belt layer). */
  readonly trojans: TrojanSwarm[] = [];
  readonly lagrange: LagrangePoint[] = [];
  readonly kuiperBelt: Belt;
  private readonly byId = new Map<string, CelestialBody>();
  private readonly entries: FocusEntry[] = [];
  private readonly sunRender = new Vector3();
  private orbitsVisible = true;
  /** Galactic motion shown: heliocentric ellipses would contradict the trails. */
  private galacticFrame = false;
  private readonly tmp = new Vector3();
  private get origin() {
    return this.engine.origin;
  }

  constructor(
    private readonly engine: Engine,
    loader: Loader,
    private readonly sun: Sun,
    belts: { main: BeltBody[]; kuiper: BeltBody[] },
  ) {
    this.entries.push({ id: 'sun', name: tx('Güneş'), kind: 'star', body: sun });

    // ---- Planets (JPL's mean orbits, led through the places of VSOP87) -----------------------------------
    for (const data of planetsData.planets as unknown as PlanetData[]) {
      const model = new TheoryOrbit(new TableOrbit(data.orbit), (d, out) => planetPosition(data.id, d, out), 5);
      const desc = data as unknown as HeliocentricBodyData;
      const planet =
        data.render.shader === 'earth'
          ? new Earth(desc, model, engine.world, engine.origin, loader)
          : new Planet(desc, model, engine.world, engine.origin, loader);
      this.register(planet, 'planet', PRIORITY_HELIOCENTRIC);
      this.planets.push(planet);
    }

    // ---- Dwarf planets and comets (JPL osculating elements, followed over the years where the planets change them) ----------------
    const sb = new Map(smallBodiesData.bodies.map((b) => [b.id, b as unknown as OsculatingElementsData]));
    for (const data of dwarfData.bodies as unknown as HeliocentricBodyData[]) {
      const el = sb.get(data.id);
      if (!el) throw new Error(`No SBDB elements for ${data.id}`);
      const dwarf = new Planet(data, smallBodyOrbit(data.id) ?? new OsculatingOrbit(el), engine.world, engine.origin, loader);
      dwarf.orbit!.opacity = PLANETS.orbit.minorOpacity;
      this.register(dwarf, 'dwarf', PRIORITY_HELIOCENTRIC);
      this.dwarfs.push(dwarf);
    }
    for (const data of asteroidData.bodies as unknown as HeliocentricBodyData[]) {
      const el = sb.get(data.id);
      if (!el) throw new Error(`No SBDB elements for ${data.id}`);
      const rock =
        data.id === 'apophis'
          ? new Apophis(data, this.byId.get('earth') as Planet, engine.world, engine.origin, loader)
          : new Planet(data, smallBodyOrbit(data.id) ?? new OsculatingOrbit(el), engine.world, engine.origin, loader);
      rock.orbit!.opacity = PLANETS.orbit.minorOpacity;
      this.register(rock, 'asteroid', PRIORITY_HELIOCENTRIC);
      this.asteroids.push(rock);
    }
    for (const data of cometData.comets as unknown as HeliocentricBodyData[]) {
      const el = sb.get(data.id);
      if (!el) throw new Error(`No SBDB elements for ${data.id}`);
      const comet = new Comet(data, smallBodyOrbit(data.id) ?? new OsculatingOrbit(el), engine.world, engine.origin, loader, engine.scene);
      comet.orbit!.opacity = PLANETS.orbit.minorOpacity;
      this.register(comet, 'comet', PRIORITY_HELIOCENTRIC);
      this.comets.push(comet);
    }

    // ---- Moons (JPL satellite mean elements) ---------------------------------------
    const sats = satellitesData.satellites as unknown as SatelliteRecord[];
    for (const data of moonsData.moons as unknown as MoonData[]) {
      const parent = this.byId.get(data.parent);
      const sat = sats.find((s) => s.name === data.jplName);
      if (!parent || !sat) throw new Error(`Moon ${data.id}: missing parent or elements`);
      const moon = new Moon(data, sat, parent, engine.world, engine.origin, loader);
      parent.satellites.push(moon);
      // Mutual eclipses: the moon shades its planet, the planet shades the moon.
      parent.shadowCasters.push(moon);
      moon.shadowCasters.push(parent);
      this.register(moon, 'moon', PRIORITY_MOON, data.parent);
      this.moons.push(moon);
    }

    // ---- Belts ----------------------------------------------------------------------
    this.asteroidBelt = new Belt('asteroid-belt', belts.main, engine.world, { seed: 7 });
    this.kuiperBelt = new Belt('kuiper-belt', belts.kuiper, engine.world, { seed: 11 });
    engine.add(this.asteroidBelt, 0, true);
    engine.add(this.kuiperBelt, 0, true);
    engine.world.add(this.heliosphere.group);
    engine.world.add(this.oort.points);
    const earth = this.byId.get('earth');
    if (earth) {
      const names: Record<1 | 2 | 3 | 4 | 5, string> = {
        1: tx('Güneş–Dünya L1 (SOHO)'),
        2: tx('Güneş–Dünya L2 (Webb)'),
        3: tx('Güneş–Dünya L3'),
        4: tx('Güneş–Dünya L4'),
        5: tx('Güneş–Dünya L5'),
      };
      for (const n of [1, 2, 3, 4, 5] as const) {
        const p = new LagrangePoint(earth, sun, n);
        this.lagrange.push(p);
        this.entries.push({ id: `lagrange-l${n}`, name: names[n], kind: 'region', body: p });
      }
    }
    const jupiter = this.byId.get('jupiter');
    if (jupiter) {
      this.trojans.push(new TrojanSwarm(jupiter, sun, 1), new TrojanSwarm(jupiter, sun, -1));
      this.entries.push(
        { id: 'trojans-l4', name: tx('Truva sürüsü L4 (Yunanlılar)'), kind: 'region', body: this.trojans[0] },
        { id: 'trojans-l5', name: tx('Truva sürüsü L5 (Truvalılar)'), kind: 'region', body: this.trojans[1] },
      );
    }
    const mainPlace = new BeltPlace(this.asteroidBelt, sun);
    const kuiperPlace = new BeltPlace(this.kuiperBelt, sun);
    this.entries.push(
      { id: 'asteroid-belt', name: tx('Asteroit kuşağı'), kind: 'region', body: mainPlace },
      { id: 'kuiper-belt', name: tx('Kuiper kuşağı'), kind: 'region', body: kuiperPlace },
    );
    // A belt steps forward while it, or a swarm in it, is what the camera is on.
    this.asteroidBelt.isSubject = () => {
      const f = engine.rig.focusTarget;
      return f === mainPlace || this.trojans.some((t) => t === f);
    };
    this.kuiperBelt.isSubject = () => engine.rig.focusTarget === kuiperPlace;
    this.entries.push(
      { id: 'heliosphere', name: tx('Heliosfer'), kind: 'region', body: this.heliosphere },
      { id: 'oort', name: tx('Oort bulutu'), kind: 'region', body: this.oort },
    );

    engine.addLate({ update: (ctx) => this.updateView(ctx) }, 0, true);
    this.applyOrbitVisibility();
  }

  private register(body: CelestialBody, kind: BodyKind, priority: number, parent?: string): void {
    this.byId.set(body.id, body);
    this.entries.push({ id: body.id, name: body.name, kind, body, parent });
    this.engine.add(body, priority, true);
    this.engine.postfx.addOccluder(body);
  }

  /** A focusable that is not a celestial body (spacecraft): search, labels, picking, cards. */
  addFocusable(entry: FocusEntry): void {
    this.entries.push(entry);
  }

  /** Distance from a render-space point to the nearest body surface (free camera, near plane). */
  surfaceDistance(renderPos: Vector3): number {
    let best = Infinity;
    for (const e of this.entries) {
      if ((e.body as { hidden?: boolean }).hidden) continue;
      const p = this.origin.toRender(e.body.getAbsolutePosition(this.tmp), this.tmp);
      const d = p.distanceTo(renderPos) - e.body.getRadius();
      if (d < best) best = d;
      // Inside Saturn's rings the nearest thing is a lump of ice.
      const rings = (e.body as { rings?: { iceDistance(scale: number): number } | null }).rings;
      if (rings) best = Math.min(best, rings.iceDistance(e.body.getRadius()));
    }
    return Math.max(best, 0);
  }

  get(id: string): CelestialBody | undefined {
    return this.byId.get(id);
  }

  /** Every focusable body, Sun first, then planets, dwarfs, comets, moons. */
  get focusables(): FocusEntry[] {
    return this.entries;
  }

  get bodies(): CelestialBody[] {
    return [...this.byId.values()];
  }

  /** Apply a quality preset's body counts. */
  applyQuality(level: QualityLevel): void {
    const q = QUALITY_PRESETS[level];
    this.asteroidBelt.setCount(q.asteroids);
    this.kuiperBelt.setCount(q.kuiper);
  }

  setOrbitsVisible(v: boolean): void {
    this.orbitsVisible = v;
    this.applyOrbitVisibility();
  }

  /**
   * Planet orbits follow the toggle. Dwarf-planet and comet orbits are long,
   * steep ellipses that cut across every view, so they only appear for the
   * body (or a moon of it) that is selected or under the pointer.
   */
  private applyOrbitVisibility(): void {
    const v = this.orbitsVisible;
    const sel = this.selectedId ? this.entries.find((e) => e.id === this.selectedId) : undefined;
    const relevant = new Set([this.selectedId, this.hoveredId, sel?.parent]);
    for (const b of this.byId.values()) {
      if (b instanceof Moon) b.orbitsEnabled = v;
      else if (b.orbit) {
        const minor =
          this.dwarfs.includes(b as Planet) || this.asteroids.includes(b as Planet) || this.comets.includes(b as Comet);
        b.orbit.line.visible = v && !this.galacticFrame && !this.playground && (!minor || relevant.has(b.id));
      }
    }
  }

  /** Playground: Kepler ellipses no longer hold; trails replace them. */
  private playground = false;

  setPlayground(on: boolean): void {
    this.playground = on;
    this.applyOrbitVisibility();
  }

  /** Hide the Sun-centred orbit ellipses while the galactic trails are shown. */
  setGalacticFrame(on: boolean): void {
    this.galacticFrame = on;
    this.applyOrbitVisibility();
  }

  get showOrbits(): boolean {
    return this.orbitsVisible;
  }

  set showOrbits(v: boolean) {
    this.setOrbitsVisible(v);
  }

  get showBelts(): boolean {
    return this.asteroidBelt.visible;
  }

  set showBelts(v: boolean) {
    this.asteroidBelt.visible = v;
    this.kuiperBelt.visible = v;
    this.heliosphere.visible = v;
    this.oort.visible = v;
    for (const t of this.trojans) t.visible = v;
    for (const p of this.lagrange) p.visible = v;
  }

  private selectedId: string | null = null;
  private hoveredId: string | null = null;

  /** Emphasise the selected orbit fully and the hovered one a little. */
  highlight(id: string | null): void {
    this.selectedId = id;
    this.applyHighlights();
  }

  hoverHighlight(id: string | null): void {
    this.hoveredId = id;
    this.applyHighlights();
  }

  private applyHighlights(): void {
    for (const b of this.byId.values()) {
      if (!b.orbit) continue;
      b.orbit.highlight = b.id === this.selectedId ? 1 : b.id === this.hoveredId ? 0.5 : 0;
    }
    this.applyOrbitVisibility();
  }

  private updateView(ctx: FrameContext): void {
    // The Sun is the heliocentric origin; in render space it sits at -origin.
    this.sun.getRenderPosition(this.sunRender);
    sunUniforms.uSunPosW.value.copy(this.sunRender);
    this.oort.update(ctx, this.sunRender);

    const rig = this.engine.rig;
    const fadeNear = rig.focusRadius * PLANETS.orbit.fadeNearRadii;
    const focus = rig.focusTarget;
    if (focus) {
      orbitFocusUniforms.uFocusPos.value.copy(this.origin.toRender(focus.getAbsolutePosition(this.tmp), this.tmp));
      // The focused body's own path (and its planet's, for a moon) would run
      // straight through the view: fade it widely. Others only right at the body.
      const focused = focus as CelestialBody;
      const parent = focused instanceof Moon ? focused.parent : null;
      for (const b of this.byId.values()) {
        if (!b.orbit) continue;
        const own = b === focused || b === parent;
        b.orbit.focusFade = rig.focusRadius * (own ? PLANETS.orbit.focusFadeRadii : PLANETS.orbit.focusFadeOtherRadii);
      }
    }
    for (const b of this.byId.values()) b.updateView(ctx, this.sunRender, fadeNear);
  }
}
