import exoPhases from '../../data/generated/exo-phases.json';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineLoop,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  Quaternion,
  type PlaneGeometry,
} from 'three';
import planetVert from '../../shaders/deepsky/planet.vert?raw';
import planetFrag from '../../shaders/deepsky/planet.frag?raw';
import diskVert from '../../shaders/deepsky/disk.vert?raw';
import diskFrag from '../../shaders/deepsky/disk.frag?raw';
import { AU_PER_PC, EARTH_RADIUS_AU, RS_KM_PER_SUN, SUN_RADIUS_AU, type Facts, type PlanetDef, type SystemDef } from '../../config/deepsky';
import { KM_PER_AU } from '../../config/astro';
import { equatorialToScene } from '../../physics/frames';
import { makePoints } from '../GalaxyModel';
import {
  DEG,
  binaryOffset,
  rotationOf,
  skyFrame,
  temperatureColor,
  yearNow,
  yearToJd,
  type BlackHoleInfo,
  type DeepContext,
  type DeepObject,
  type DeepTarget,
  type StarPoints,
} from './common';
import { makeGlow } from './StarGlow';
import { HabitableZoneRing } from '../../bodies/HabitableZoneRing';
import { habitableZone, luminosity } from '../../physics/habitable';
import { science } from '../../core/Science';
import { Matrix4 as M4 } from 'three';
import { PulsarBeams } from './PulsarBeams';
import { PLANET_TYPE_NAME, type PlanetType } from './exoplanetType';
import { planetLook, type PlanetLook } from './planetLook';
import { planetFactor } from '../planetSize';
import { sizeMode } from '../../core/sizeMode';
import { discLook } from './discLooks';
import streamVert from '../../shaders/deepsky/stream.vert?raw';
import streamFrag from '../../shaders/deepsky/stream.frag?raw';
import { AnimatedStar, starKind } from './AnimatedStar';
import { tx, locale } from '../../i18n/core.ts';

const SPHERE = new SphereGeometry(1, 96, 64);
const PV1 = new Vector3();
const PV2 = new Vector3();
const PV3 = new Vector3();

const PLANET_TYPE_INDEX: Record<PlanetType, number> = { lava: 0, barren: 1, temperate: 2, eyeball: 3, icy: 4, subNeptune: 5, giant: 6, hotJupiter: 7 };

/** Seconds per pulsation cycle on screen (Mira's 332 days and Delta Cephei's 5.4 days alike). */
const PULSE_SHOWN_S = 6;
/** A lesson sets the pulsating star's moment itself: phase from its brightest (0..1), light against the mean. */
/**
 * A lesson sets where a system's planets stand: `turn` in turns of the orbit, 0 between its star and us.
 * `real`: drawn no larger than they are.
 */
export const ORBIT: { now: { id: string; turn: number; real?: boolean } | null } = { now: null };
export const PULSE: { now: { phase: number; light: number } | null } = { now: null };

interface OrbitPlace {
  /** A moment (Julian date) at which the planet stood between its star and us. */
  jd: number;
  days: number;
  /** Uncertainty of today's place, turns. */
  turns: number;
}
const PLACES = exoPhases.planets as Record<string, OrbitPlace>;
/** The planets of PSR B1257+12 have names of their own. */
const LETTERS: Record<string, string> = { Draugr: 'b', Poltergeist: 'c', Phobetor: 'd' };
/** When a planet stood in front of its star (NASA Exoplanet Archive); null if not known well enough. */
function placeOf(system: string, planet: string): OrbitPlace | null {
  const letter = LETTERS[planet] ?? planet.replace(/^Proxima /, '').charAt(0);
  return PLACES[`${system}/${letter}`] ?? null;
}

/** Days per real second for a system: its fastest orbit takes ~14 s. */
function rateFor(def: SystemDef): number {
  const periods: number[] = [];
  if (def.orbit) periods.push(def.orbit.periodYears * 365.25);
  for (const p of def.planets ?? []) periods.push(p.periodDays);
  const fastest = periods.length ? Math.min(...periods) : 365;
  return MathUtils.clamp(fastest / 14, 0.002, 30);
}

/** One body of the system for the HUD's navigation bar and cards. */
export interface SystemMember {
  targetId: string;
  name: string;
  /** Swatch colour (CSS). */
  swatch: string;
  facts: Facts;
}

const KM_PER_EARTH_RADIUS = 6371;
const KM_PER_SUN_RADIUS = 695_700;

function num(v: number, digits = 2): string {
  const d = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? Math.min(digits, 1) : digits;
  return v.toLocaleString(locale, { maximumFractionDigits: d });
}

function spectralClass(K: number): string {
  return K >= 30_000 ? 'O' : K >= 10_000 ? 'B' : K >= 7500 ? 'A' : K >= 6000 ? 'F' : K >= 5200 ? 'G' : K >= 3700 ? 'K' : 'M';
}

function period(days: number): string {
  if (days < 2) return tx`${num(days * 24, 1)} saat`;
  if (days < 800) return tx`${num(days, 1)} gün`;
  return tx`${num(days / 365.25, 1)} yıl`;
}

/** Thousands of catalogue stars share an id length: theirs is taken from the whole id, so spots and loops differ. */
function starSeed(id: string): number {
  if (!id.startsWith('cat-')) return id.length * 131;
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0;
  return h % 1_000_003;
}

/**
 * A ring system (J1407b) in planet radii, tilted to the orbit plane: dusty bands with clear gaps,
 * lit evenly (the rings are far wider than the planet's shadow).
 */
function ringMesh(r: NonNullable<PlanetDef['rings']>, color: readonly [number, number, number]): Mesh {
  const gaps = [...(r.gaps ?? []), -1, -1, -1, -1].slice(0, 4);
  const m = new Mesh(
    new RingGeometry(r.innerR, r.outerR, 256, 1),
    new ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() {
          vP = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec2 uR;
        uniform vec4 uGaps;
        varying vec2 vP;
        float hash(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        void main() {
          float t = (length(vP) - uR.x) / (uR.y - uR.x);
          // Dozens of bands of uneven density.
          float k = t * 37.0;
          float band = mix(hash(floor(k)), hash(floor(k) + 1.0), smoothstep(0.0, 1.0, fract(k)));
          float a = 0.25 + 0.6 * band * band;
          for (int i = 0; i < 4; i++) {
            if (uGaps[i] < 0.0) continue;
            a *= smoothstep(0.012, 0.03, abs(t - uGaps[i]));
          }
          a *= smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.9, 1.0, t));
          gl_FragColor = vec4(uColor * (0.7 + 0.5 * band), a * 0.7);
        }`,
      uniforms: {
        uColor: { value: new Color(color[0], color[1], color[2]) },
        uR: { value: new Vector2(r.innerR, r.outerR) },
        uGaps: { value: new Vector4(gaps[0], gaps[1], gaps[2], gaps[3]) },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  m.rotation.x = MathUtils.degToRad(r.tiltDeg);
  m.frustumCulled = false;
  return m;
}

/** Arrival direction for a ringed planet (world, unit): 40° from the ring pole. */
function ringView(tiltDeg: number, frame: Matrix4): Vector3 {
  const t = MathUtils.degToRad(tiltDeg);
  const a = MathUtils.degToRad(40);
  // Ring plane: local XY turned about X by the tilt, so its pole is (0, −sin t, cos t).
  return new Vector3(Math.sin(a), -Math.sin(t) * Math.cos(a), Math.cos(t) * Math.cos(a)).transformDirection(frame);
}

function hex(c: Color): string {
  return `#${c.clone().convertLinearToSRGB().getHexString()}`;
}

interface Body {
  group: Group;
  star?: AnimatedStar;
  glow?: Mesh<PlaneGeometry, ShaderMaterial>;
  pulsar?: PulsarBeams;
  hole?: BlackHoleInfo;
  massSun: number;
}

/**
 * A star system at true scale in AU (the group maps AU → pc): stars with
 * blackbody colours, limb darkening and convection (giant cells for a red
 * supergiant), binary orbits from published elements, exoplanets lit by
 * their star, and — for an X-ray binary — a black hole fed by a gas stream
 * from its companion through an accretion disc. Black holes and neutron
 * stars hand over to the ray-traced hole effect and pulsar beams.
 */
export class StarSystem implements DeepObject {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly blackHoles: BlackHoleInfo[] = [];
  readonly position: Vector3;
  readonly frame: Matrix4;
  private readonly frameRot: Matrix3;
  private readonly bodies: Body[] = [];
  private readonly planetLooks = new Map<string, PlanetLook>();
  private readonly planets: {
    mesh: Mesh<SphereGeometry, ShaderMaterial>;
    ring: Mesh | null;
    def: NonNullable<SystemDef['planets']>[number];
    phase: number;
    radiusAu: number;
    /** Room round it, in its own radii. */
    gap: number;
    /** One face always to the star (short orbits). */
    locked: boolean;
    tilt: number;
    /** Times its true size it is drawn. */
    factor: number;
  }[] = [];
  /** Smallest and largest enlargement of the planets now (1: true size), for the HUD's note. */
  readonly planetScale = { min: 1, max: 1 };
  private readonly camLocal = new Vector3();
  private readonly invFrame = new Matrix4();
  private readonly spinQ = new Quaternion();
  private readonly basis = new Matrix4();
  private planetPoints: StarPoints | null = null;
  private readonly planetFrame = new Matrix3();
  private year = yearNow();
  private readonly rate: number;
  private stream: Mesh<CylinderGeometry, ShaderMaterial> | null = null;
  private disc: Mesh<RingGeometry, ShaderMaterial> | null = null;
  private readonly discGroup = new Group();
  private readonly tmp = new Vector3();
  private readonly orbitNormal = new Vector3(0, 0, 1);
  private readonly extent: number;
  private readonly orbitLines: LineLoop[] = [];
  private readonly planetLines: LineLoop[] = [];
  private readonly hzRings: HabitableZoneRing[] = [];
  /** Orbit lines on/off (HUD layer toggle). */
  showOrbits = true;
  /** Bodies for the HUD (stars first, then planets outwards). */
  readonly members: SystemMember[] = [];

  constructor(readonly def: SystemDef) {
    const dir = equatorialToScene(def.ra, def.dec);
    this.position = dir.clone().multiplyScalar(def.distPc);
    this.frame = skyFrame(dir, this.position).multiply(new Matrix4().makeScale(1 / AU_PER_PC, 1 / AU_PER_PC, 1 / AU_PER_PC));
    this.frameRot = rotationOf(this.frame);
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(this.frame);
    this.group.name = `deepsky-${def.id}`;
    this.rate = rateFor(def);
    this.extent = Math.max(def.orbit?.aAu ?? 0, ...(def.planets ?? []).map((p) => p.aAu), (def.stars[0]?.radiusSun ?? 1) * SUN_RADIUS_AU * 4);

    // Orbital plane normal (sky frame), from two points of the relative orbit.
    if (def.orbit) {
      const a = binaryOffset(def.orbit, def.orbit.tP + def.orbit.periodYears * 0.1, new Vector3());
      const b = binaryOffset(def.orbit, def.orbit.tP + def.orbit.periodYears * 0.35, new Vector3());
      this.orbitNormal.crossVectors(a, b).normalize();
    }

    def.stars.forEach((s, i) => this.addBody(s, i));
    if (def.orbit) this.addBinaryOrbits();
    if (def.planets) this.addPlanets();
    if (def.accretion) this.addAccretion();
    this.addHabitableZones();
    this.buildMembers();

    // Main target: from the Sun's side, 25° above the orbital plane, the
    // plane level on screen.
    const planeN = (def.planets ? new Vector3(0, 0, 1).applyMatrix3(this.planetFrame) : def.orbit ? this.orbitNormal.clone() : def.stars[0].poleToSunDeg !== undefined ? new Vector3(0, Math.sin(def.stars[0].poleToSunDeg * DEG), Math.cos(def.stars[0].poleToSunDeg * DEG)) : new Vector3(0, 1, 0))
      .applyMatrix3(this.frameRot)
      .normalize();
    const toSun = dir.clone().negate();
    const inPlane = toSun.clone().addScaledVector(planeN, -toSun.dot(planeN));
    if (inPlane.lengthSq() < 1e-6) inPlane.set(1, 0, 0).addScaledVector(planeN, -planeN.x);
    const arrive = inPlane.normalize().addScaledVector(planeN, Math.tan(25 * DEG)).normalize();
    if (def.stars[0].poleToSunDeg !== undefined && this.targets[0]) Object.assign(this.targets[0], { viewDir: arrive.clone(), up: planeN.clone() });
    this.targets.push({
      id: def.id,
      name: def.name,
      fact: def.facts.text,
      facts: def.facts,
      kind: def.category === 'blackhole' ? 'blackhole' : def.category === 'pulsar' ? 'pulsar' : 'system',
      category: def.category,
      position: this.position,
      range: [0, 6000],
      // A catalogue system often has one planet: its whole orbit in view, or the planet is mostly out of it.
      framePc: def.planets && !def.id.startsWith('cat-') ? Math.min(def.framePc, (1.6 * this.extent) / AU_PER_PC) : def.framePc,
      priority: 8,
      viewDir: arrive,
      up: planeN,
      minPc: def.framePc * 0.002,
      maxDistPc: 4000,
      distPc: def.distPc,
    });
  }

  private addBody(s: SystemDef['stars'][number], index: number): void {
    const body: Body = { group: new Group(), massSun: s.massSun };
    this.group.add(body.group);
    if (s.blackHole) {
      const rsPc = (s.massSun * RS_KM_PER_SUN) / KM_PER_AU / AU_PER_PC;
      // Hole frame: its disc in the orbital plane.
      const y = this.orbitNormal.clone();
      const x = new Vector3(1, 0, 0).addScaledVector(y, -y.x).normalize();
      const z = new Vector3().crossVectors(x, y);
      const local = new Matrix3().set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
      const rot = this.frameRot.clone().multiply(local);
      body.hole = {
        id: `${this.def.id}-hole`,
        position: new Vector3(),
        rsPc,
        rot,
        disc: this.def.accretion
          ? discLook(this.def.id) : null,
      };
      // Nothing falls in: only the bent light of what lies behind betrays it.
      if (!this.def.accretion) body.hole.skyGain = 7;
      this.blackHoles.push(body.hole);
      // View along the disc, slightly above it: the film shot.
      const inPlane = new Vector3(0, 0, 1).addScaledVector(y, -y.z);
      if (inPlane.lengthSq() < 1e-6) inPlane.copy(x);
      const view = inPlane.normalize().addScaledVector(y, Math.tan(9 * DEG)).normalize().applyMatrix3(this.frameRot);
      this.targets.push({
        id: `${this.def.id}-hole`,
        name: tx`${this.def.short}: olay ufku`,
        fact: tx('Işığın bile kaçamadığı sınır. Kara gölgenin çevresinde, arkadaki her şeyin ışığı bükülerek halkalara dönüşür.'),
        kind: 'blackhole',
        position: new Vector3(),
        range: [0, this.extent * 3 / AU_PER_PC],
        framePc: rsPc * (this.def.accretion ? 70 : 30),
        priority: 9,
        viewDir: view,
        up: this.orbitNormal.clone().applyMatrix3(this.frameRot),
        minPc: rsPc * 2.4,
        maxDistPc: (this.extent * 6) / AU_PER_PC,
      });
    } else if (s.pulsar) {
      body.pulsar = new PulsarBeams(s.pulsar, s.pulsar.beamLengthPc * AU_PER_PC, [0.6, 0.78, 1.0], 2e-5);
      body.group.add(body.pulsar.group);
    }
    // Jets (SS 433): the same cone geometry as pulsar beams, precessing (shown sped up).
    const jets = index === 0 ? this.def.jets : undefined;
    if (jets) {
      const spin = { positionAngleDeg: jets.positionAngleDeg, inclinationDeg: jets.inclinationDeg, magneticDeg: jets.coneDeg, periodS: jets.precessionDays * 86400, shownPeriodS: 8, beamLengthPc: jets.lengthAu / AU_PER_PC };
      body.pulsar = new PulsarBeams(spin, jets.lengthAu, [0.75, 0.85, 1.0], 2e-5, 1.5);
      body.group.add(body.pulsar.group);
    }
    if (!s.blackHole && !s.pulsar) {
      const R = s.radiusSun * SUN_RADIUS_AU;
      const color = temperatureColor(s.tempK);
      const giant = !!this.def.supergiant;
      // Animated like the Sun: granulation, spots, flares, corona, loops.
      const kind = starKind(s.tempK, s.radiusSun, giant);
      const star = new AnimatedStar(R, 1 / AU_PER_PC, s.tempK, kind, starSeed(this.def.id) + index * 17, s.squash ?? 1);
      // A pole turned towards us (Vega): the group's +Z points at the Sun.
      if (s.poleToSunDeg !== undefined) star.group.rotation.x = Math.PI / 2 - s.poleToSunDeg * DEG;
      body.star = star;
      body.group.add(star.group);
      // A brown dwarf glows faintly (mostly in the infrared).
      const glowBase = giant ? 0.45 : kind === 'brown' ? 0.5 : 2.2;
      const glow = makeGlow(color, R * (giant ? 1.8 : 2.6), glowBase, 16, giant ? 0.02 : 0.12);
      glow.userData.base = glowBase;
      glow.userData.radiusAu = R;
      body.glow = glow;
      body.group.add(glow);
      this.targets.push({
        id: `${this.def.id}-star-${index}`,
        name: s.name,
        fact: this.def.facts.text,
        kind: 'star',
        position: new Vector3(),
        range: [0, (this.extent * 4) / AU_PER_PC],
        // Close enough to watch the surface boil (zoom out for the system).
        framePc: (R * 5) / AU_PER_PC,
        priority: 5,
        minPc: (R * 1.3) / AU_PER_PC,
        maxDistPc: (this.extent * 10) / AU_PER_PC,
      });
    }
    this.bodies.push(body);
  }

  /**
   * Habitable zone round each ordinary star (Kopparapu et al. 2014), in the
   * planets' orbital plane, or the binary's, or the sky plane. Around a
   * binary star each band is the zone of that star alone — an
   * approximation, fair for wide pairs like Alfa Centauri.
   */
  private addHabitableZones(): void {
    const orient = new M4();
    if (this.def.planets) orient.setFromMatrix3(this.planetFrame);
    else if (this.def.orbit) orient.makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), this.orbitNormal));
    this.def.stars.forEach((s, i) => {
      if (s.blackHole || s.pulsar || s.tempK < 1500) return;
      const ring = new HabitableZoneRing(habitableZone(s.tempK, luminosity(s.radiusSun, s.tempK)));
      ring.mesh.quaternion.setFromRotationMatrix(orient);
      this.bodies[i].group.add(ring.mesh);
      this.hzRings.push(ring);
    });
    const sync = () => this.hzRings.forEach((r) => (r.mesh.visible = science.habitableZones));
    science.onChange(sync);
    sync();
  }

  private addBinaryOrbits(): void {
    const o = this.def.orbit!;
    const [m1, m2] = [this.bodies[0].massSun, this.bodies[1].massSun];
    const f1 = m2 / (m1 + m2);
    const f2 = m1 / (m1 + m2);
    for (const [f, color] of [
      [-f1, 0x8fa6d6],
      [f2, 0xf2b35e],
    ] as const) {
      const seg = 360;
      const arr = new Float32Array(seg * 3);
      for (let k = 0; k < seg; k++) {
        binaryOffset(o, o.tP + (k / seg) * o.periodYears, this.tmp).multiplyScalar(f);
        arr.set([this.tmp.x, this.tmp.y, this.tmp.z], k * 3);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(arr, 3));
      const line = new LineLoop(g, new LineBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending }));
      line.frustumCulled = false;
      this.orbitLines.push(line);
      this.group.add(line);
    }
  }

  private addPlanets(): void {
    const inc = (this.def.planetInclinationDeg ?? 60) * DEG;
    // Planet orbit plane: tilted about x from the sky plane.
    this.planetFrame.set(1, 0, 0, 0, Math.cos(inc), -Math.sin(inc), 0, Math.sin(inc), Math.cos(inc));
    const star = this.def.stars[0];
    const light = temperatureColor(star.tempK);
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    (this.def.planets ?? []).forEach((p, i) => {
      const R = p.radiusEarth * EARTH_RADIUS_AU;
      const look = planetLook(p, star, this.def.id);
      const { type, seed, glow } = look;
      // A hot Jupiter's own colour where it was measured (HD 189733 b is deep blue).
      const tint = type === 'hotJupiter' ? p.color.map((v) => v ** 1.7) : look.tint;
      const mesh = new Mesh(
        SPHERE,
        new ShaderMaterial({
          vertexShader: planetVert,
          fragmentShader: planetFrag,
          defines: { TYPE: PLANET_TYPE_INDEX[type] },
          uniforms: {
            uTint: { value: new Color(tint[0], tint[1], tint[2]) },
            uSeed: { value: seed },
            uGlow: { value: glow },
            uIce: { value: look.ice },
            uOcean: { value: look.ocean },
            uCloud: { value: look.cloud },
            uAtm: { value: look.atm },
            // Half way to white: the eye adapts to its star's light, so surfaces keep their colours.
            uLightColor: { value: light.clone().lerp(new Color(1, 1, 1), 0.5) },
            uTeq: { value: look.teq },
            uTime: { value: 0 },
            uSun: { value: new Vector3() },
            uCam: { value: new Vector3() },
          },
        }),
      );
      this.planetLooks.set(p.name, look);
      mesh.scale.setScalar(R);
      mesh.frustumCulled = false;
      const ring = p.rings ? ringMesh(p.rings, p.color) : null;
      if (ring) this.group.add(ring);
      this.group.add(mesh);
      // Free room round it: to the neighbouring orbits, or to its star.
      const others = (this.def.planets ?? []).filter((x) => x !== p).map((x) => Math.abs(x.aAu - p.aAu));
      const gap = Math.min(p.aAu * 0.6, ...others) / (R * Math.max(1, p.rings?.outerR ?? 1));
      this.planets.push({ mesh, ring, def: p, phase: (i * 2.399) % (Math.PI * 2), radiusAu: R, gap, locked: p.periodDays < 30, tilt: (seed - 0.5) * 0.9, factor: 1 });
      pos.push(0, 0, 0);
      // Seen as a dot from far away: the class's colour.
      const dot = type === 'temperate' || type === 'eyeball' ? [0.5, 0.65, 0.9] : type === 'lava' ? [1, 0.45, 0.25] : tint;
      col.push(dot[0] * 0.9, dot[1] * 0.9, dot[2] * 0.9);
      size.push(R * 2);
      // Orbit line.
      const seg = 256;
      const arr = new Float32Array(seg * 3);
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        this.tmp.set(Math.cos(a) * p.aAu, Math.sin(a) * p.aAu, 0).applyMatrix3(this.planetFrame);
        arr.set([this.tmp.x, this.tmp.y, this.tmp.z], k * 3);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(arr, 3));
      const hab = p.note?.includes(tx('yaşanabilir'));
      const line = new LineLoop(
        g,
        new LineBasicMaterial({ color: hab ? 0x7fd6a0 : 0x8fa6d6, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending }),
      );
      line.frustumCulled = false;
      this.planetLines.push(line);
      this.group.add(line);
      this.targets.push({
        id: `${this.def.id}-planet-${p.name}`,
        name: this.def.id === 'trappist1' ? `TRAPPIST-1${p.name}` : p.name,
        fact: tx`${p.radiusEarth.toLocaleString(locale)} Dünya yarıçapı · yörünge ${p.periodDays.toLocaleString(locale)} gün${p.note ? ' · ' + p.note : ''}.`,
        kind: 'planet',
        position: new Vector3(),
        range: [0, (this.extent * 3) / AU_PER_PC],
        // A ringed planet is framed by its rings, seen 40° off their pole (edge-on they are a line).
        framePc: (R * Math.max(8, (p.rings?.outerR ?? 0) * 2.6)) / AU_PER_PC,
        viewDir: p.rings ? ringView(p.rings.tiltDeg, this.frame) : undefined,
        priority: hab ? 4 : 3,
        minPc: (R * 1.4) / AU_PER_PC,
        maxDistPc: (this.extent * 8) / AU_PER_PC,
      });
    });
    this.planetPoints = makePoints(pos, col, size, { brightness: 1.2, nearFade: 0, minPx: 2.5, maxPx: 6 });
    this.planetPoints.name = `${this.def.id}-planets`;
    this.group.add(this.planetPoints);
  }

  /** X-ray binary: accretion disc around the hole and the stream feeding it. */
  private addAccretion(): void {
    const outer = this.def.accretion!.outerAu;
    const inner = outer * 0.02;
    this.disc = new Mesh(
      new RingGeometry(inner, outer, 256, 8),
      new ShaderMaterial({
        vertexShader: diskVert,
        fragmentShader: diskFrag,
        uniforms: {
          uInner: { value: inner },
          uOuter: { value: outer },
          uTime: { value: 0 },
          uIntensity: { value: 1.6 },
          uCamLocal: { value: new Vector3() },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    );
    this.disc.frustumCulled = false;
    // Ring in the orbital plane: its local XY → plane ⟂ orbit normal.
    this.disc.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), this.orbitNormal);
    this.discGroup.add(this.disc);
    this.group.add(this.discGroup);

    // The stream: a tube bent along the gas's fall, its shape set in the vertex shader.
    const giver = this.def.stars.find((s) => !s.blackHole && s !== this.def.stars[0]) ?? this.def.stars[1];
    this.stream = new Mesh(
      new CylinderGeometry(1, 1, 1, 40, 120, true),
      new ShaderMaterial({
        vertexShader: streamVert,
        fragmentShader: streamFrag,
        uniforms: {
          uStart: { value: new Vector3() },
          uDir: { value: new Vector3() },
          uSide: { value: new Vector3() },
          uUp: { value: new Vector3() },
          uLen: { value: 1 },
          uOuter: { value: outer },
          uStarR: { value: giver.radiusSun * SUN_RADIUS_AU },
          uTime: { value: 0 },
          uColor: { value: temperatureColor(giver.tempK).lerp(new Color(1, 0.72, 0.5), 0.35) },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    );
    this.stream.name = `${this.def.id}-stream`;
    this.stream.frustumCulled = false;
    this.group.add(this.stream);
  }

  /** Extent of the system (pc): its widest orbit or a few star radii. */
  get extentPc(): number {
    return this.extent / AU_PER_PC;
  }

  /**
   * Card data per body, as rich as the solar panel's: size, mass,
   * temperature, luminosity and habitable zone for stars; orbit, light
   * received, equilibrium temperature and zone verdict for planets.
   */
  private buildMembers(): void {
    const def = this.def;
    def.stars.forEach((s, i) => {
      if (s.blackHole) {
        const rsKm = s.massSun * RS_KM_PER_SUN;
        this.members.push({
          targetId: `${def.id}-hole`,
          name: s.name,
          swatch: '#9aa4b8',
          facts: {
            type: tx('Yıldız kütleli kara delik'),
            stats: [
              [tx('Kütle'), tx`${num(s.massSun, 1)} Güneş`],
              [tx('Olay ufku yarıçapı'), `${num(rsKm, 0)} km`],
            ],
            text: tx('Işığın bile kaçamadığı sınır. Kara gölgenin çevresinde, arkadaki her şeyin ışığı bükülerek halkalara dönüşür.'),
          },
        });
        return;
      }
      if (s.pulsar) {
        this.members.push({
          targetId: def.id,
          name: s.name,
          swatch: '#9fc4ff',
          facts: {
            type: tx('Nötron yıldızı · pulsar'),
            stats: [
              [tx('Kütle'), tx`${num(s.massSun)} Güneş`],
              [tx('Çap'), '≈ 20 km'],
              [tx('Dönme süresi'), `${num(s.pulsar.periodS * 1000, 2)} ms`],
            ],
            text: def.facts.text,
          },
        });
        return;
      }
      const L = luminosity(s.radiusSun, s.tempK);
      const stats: [string, string][] = [
        [tx('Tür'), tx`${spectralClass(s.tempK)} türü yıldız`],
        [tx('Yarıçap'), tx`${num(s.radiusSun)}× Güneş · ${num(s.radiusSun * KM_PER_SUN_RADIUS, 0)} km`],
        [tx('Kütle'), tx`${num(s.massSun)} Güneş`],
        [tx('Yüzey sıcaklığı'), `${num(s.tempK, 0)} K`],
        [tx('Parlaklık'), tx`${num(L, L < 0.01 ? 5 : 2)} Güneş`],
      ];
      if (s.tempK >= 1500) {
        const hz = habitableZone(s.tempK, L);
        stats.push([tx('Yaşanabilir bölge'), `${num(hz.conservativeInner, 3)} – ${num(hz.conservativeOuter, 3)} AU`]);
      }
      this.members.push({
        targetId: `${def.id}-star-${i}`,
        name: s.name,
        swatch: hex(temperatureColor(s.tempK)),
        facts: {
          type: def.stars.length > 1 ? tx`Çoklu sistemin ${i === 0 ? tx('baş') : tx('eş')} yıldızı` : tx('Yıldız'),
          stats,
          text: def.facts.text,
        },
      });
    });
    const host = def.stars[0];
    const L = luminosity(host.radiusSun, host.tempK);
    const hz = host.tempK >= 1500 && !host.blackHole && !host.pulsar ? habitableZone(host.tempK, L) : null;
    for (const p of def.planets ?? []) {
      const flux = L / (p.aAu * p.aAu);
      // Equilibrium temperature for an Earth-like Bond albedo of 0.3.
      const teq = (255 * Math.pow(L, 0.25)) / Math.sqrt(p.aAu);
      const lightMin = (p.aAu * KM_PER_AU) / 299_792.458 / 60;
      const zone = !hz
        ? null
        : p.aAu < hz.optimisticInner
          ? tx('iç sınırın içinde (çok sıcak)')
          : p.aAu < hz.conservativeInner
            ? tx('iyimser bölgede (sıcak kenar)')
            : p.aAu <= hz.conservativeOuter
              ? tx('bölgenin içinde')
              : p.aAu <= hz.optimisticOuter
                ? tx('iyimser bölgede (soğuk kenar)')
                : tx('dış sınırın ötesinde (çok soğuk)');
      const stats: [string, string][] = [
        [tx('Yarıçap'), tx`${num(p.radiusEarth)}× Dünya · ${num(p.radiusEarth * KM_PER_EARTH_RADIUS, 0)} km`],
        [tx('Yıldızına uzaklık'), `${num(p.aAu, 4)} AU`],
        [tx('Yörünge süresi'), period(p.periodDays)],
        [tx('Aldığı ışık'), tx`${num(flux)}× Dünya`],
        [tx('Denge sıcaklığı'), `≈ ${num(teq - 273.15, 0)} °C`],
        [tx('Yıldız ışığının varışı'), lightMin < 1 ? `${num(lightMin * 60, 0)} s` : tx`${num(lightMin, 1)} dk`],
      ];
      if (zone) stats.push([tx('Yaşanabilir bölge'), zone]);
      const place = placeOf(def.id, p.name);
      stats.push([tx('Yörüngedeki yeri'), place ? tx`bugün için ölçümden (±${num(Math.max(1, place.turns * 360), 0)}°)` : tx('ölçülmüş zamanı yok, temsilî')]);
      const look = this.planetLooks.get(p.name);
      if (p.massEarth) stats.push([tx('Kütle'), tx`${num(p.massEarth, p.massEarth < 10 ? 2 : 0)}× Dünya${p.measured?.startsWith('En az') ? ' (en az)' : ''}`]);
      if (look?.density !== undefined) stats.push([tx('Yoğunluk'), tx`${num(look.density, 2)}× Dünya`]);
      const known = p.measured ? tx` Bilinen: ${p.measured}.` : '';
      const guess = !look
        ? ''
        : look.atm === 0
          ? tx('atmosferi yok; çıplak, güneşte kavrulan kaya.')
          : look.type === 'temperate' || look.type === 'eyeball'
            ? tx`${look.waterRich ? tx('düşük yoğunluğu su ya da buz zengini olabileceğini gösteriyor; ') : ''}yüzeyin yaklaşık %${Math.round(look.ocean * 100)}'i su, buz payı %${Math.round(look.ice * 100)} varsayıldı${look.type === 'eyeball' ? tx('; yıldızına kilitli, karanlık yüzü donmuş') : ''}.`
            : look.type === 'icy'
              ? tx('yıldızından az ışık alıyor; yüzeyi buzla kaplı olmalı.')
              : look.type === 'lava'
                ? tx('yüzeyi erimiş kaya olacak kadar sıcak.')
                : look.type === 'subNeptune'
                  ? tx('kalın hidrojen ya da su buharı atmosferi, puslu görünüm.')
                  : look.type === 'giant' || look.type === 'hotJupiter'
                    ? tx('gaz devi; renk sıcaklığına göre seçildi.')
                    : tx('sıcak, kuru kayalık yüzey.');
      const note = p.note ? ` ${p.note.charAt(0).toLocaleUpperCase(locale)}${p.note.slice(1)}.` : '';
      this.members.push({
        targetId: `${def.id}-planet-${p.name}`,
        name: def.id === 'trappist1' ? `TRAPPIST-1${p.name}` : p.name,
        swatch: hex(new Color(p.color[0], p.color[1], p.color[2])),
        facts: {
          type: tx`${PLANET_TYPE_NAME[look?.type ?? 'barren']} (tahmini tür)`,
          stats,
          text: tx`${host.name} çevresinde dolanıyor.${note}${known} Denge sıcaklığı, ışığın %30'unu yansıtan ve sera etkisi olmayan bir yüzey için hesaplandı. Tahmin: ${guess} Görünüm temsilidir; hiçbir ötegezegenin yüzeyi henüz görüntülenemedi.`,
        },
      });
    }
  }

  scaled(): ShaderMaterial[] {
    const out: ShaderMaterial[] = [];
    for (const b of this.bodies) {
      if (b.glow) out.push(b.glow.material);
      if (b.pulsar) out.push(b.pulsar.glow.material);
    }
    if (this.planetPoints) out.push(this.planetPoints.material);
    return out;
  }

  update(ctx: DeepContext): void {
    const cam = ctx.camera.position;
    const dist = cam.distanceTo(this.position);
    this.year = ctx.live ? yearNow() : this.year + (ctx.dt * this.rate) / 365.25;

    // Positions are always kept current (cheap): labels, flights and the
    // black-hole effect need them even while the system is not drawn.
    if (this.def.orbit && this.bodies.length >= 2) {
      const [m1, m2] = [this.bodies[0].massSun, this.bodies[1].massSun];
      binaryOffset(this.def.orbit, this.year, this.tmp);
      this.bodies[0].group.position.copy(this.tmp).multiplyScalar(-m2 / (m1 + m2));
      this.bodies[1].group.position.copy(this.tmp).multiplyScalar(m1 / (m1 + m2));
    }
    for (const b of this.bodies) if (b.hole) b.hole.position.copy(b.group.position).applyMatrix4(this.frame);
    for (const t of this.targets) {
      if (t.id.startsWith(`${this.def.id}-star-`)) {
        const idx = Number(t.id.slice(`${this.def.id}-star-`.length));
        t.position.copy(this.bodies[idx].group.position).applyMatrix4(this.frame);
      } else if (t.id === `${this.def.id}-hole`) {
        const hb = this.bodies.find((b) => b.hole);
        if (hb) t.position.copy(hb.group.position).applyMatrix4(this.frame);
      }
    }
    const set = ORBIT.now?.id === this.def.id ? ORBIT.now : null;
    this.planets.forEach((p) => {
      const at = placeOf(this.def.id, p.def.name);
      let a = p.phase + ((this.year * 365.25) / p.def.periodDays) * Math.PI * 2;
      if (set || at) {
        // Straight between the star and us: where the orbit comes nearest to the Sun, the frame's origin.
        const us = PV1.copy(this.position).negate().normalize();
        const x = PV2.set(1, 0, 0).applyMatrix3(this.planetFrame).transformDirection(this.frame).dot(us);
        const y = PV2.set(0, 1, 0).applyMatrix3(this.planetFrame).transformDirection(this.frame).dot(us);
        // Measured planets count their turns from the last time they stood there.
        a = Math.atan2(y, x) + (set ? set.turn : ((yearToJd(this.year) - at!.jd) / at!.days) % 1) * Math.PI * 2;
      }
      p.mesh.position.set(Math.cos(a) * p.def.aAu, Math.sin(a) * p.def.aAu, 0).applyMatrix3(this.planetFrame);
      const t = this.targets.find((x) => x.id === `${this.def.id}-planet-${p.def.name}`);
      if (t) {
        t.position.copy(p.mesh.position).applyMatrix4(this.frame);
        // Arrive on the day side: from the star's direction, turned ~40° along the orbit and a
        // little above it, so the lit face and the terminator both show.
        const toStar = PV1.copy(p.mesh.position).negate().transformDirection(this.frame);
        const normal = PV2.set(0, 0, 1).applyMatrix3(this.planetFrame).transformDirection(this.frame);
        const along = PV3.crossVectors(normal, toStar).normalize();
        if (!p.ring) (t.viewDir ??= new Vector3()).copy(toStar).multiplyScalar(0.75).addScaledVector(along, 0.6).addScaledVector(normal, 0.3).normalize();
        t.up ??= normal.clone();
      }
    });

    // Drawn only within a few thousand system sizes (the label guides you in).
    this.group.visible = dist < Math.max((this.extent * 3000) / AU_PER_PC, 0.5);
    if (!this.group.visible) return;
    this.group.updateMatrixWorld(true);
    // Right next to a black hole the orbit lines would only be lensed into
    // stray arcs across the view.
    const hole = this.bodies.find((b) => b.hole)?.hole;
    const nearHole = !!hole && cam.distanceTo(hole.position) < (this.extent * 0.04) / AU_PER_PC;
    for (const l of this.orbitLines) l.visible = !nearHole && this.showOrbits;
    for (const l of this.planetLines) l.visible = this.showOrbits;
    this.bodies.forEach((b, i) => {
      // Pulsating variables: one cycle every PULSE_SHOWN_S (light peaks a little before the size does); at the real speed, days to months long, they hold still.
      const pl = this.def.stars[i]?.pulse;
      if (pl && b.star) {
        const beat = PULSE.now;
        const ph = (beat ? beat.phase : ((ctx.fast ?? ctx.elapsed) / PULSE_SHOWN_S) % 1) * Math.PI * 2 - (beat ? 0.6 : 0);
        b.star.pulse(1 + pl.radius * Math.sin(ph), beat ? beat.light : 1 + pl.light * Math.sin(ph + 0.6));
      }
    });
    for (const b of this.bodies) {
      b.star?.update(ctx.dt, ctx.elapsed, ctx.camera);
      // The point-of-light glow guides from afar; once the disc is resolved
      // (a few dozen pixels) the animated surface takes over.
      if (b.glow && b.star) {
        const r = (b.glow.userData.radiusAu as number) / AU_PER_PC;
        const d = cam.distanceTo(this.tmp.setFromMatrixPosition(b.group.matrixWorld));
        // Seen through a lesson's telescope the disc is resolved from far off.
        const k = set?.real ? 1 : MathUtils.smoothstep(r / Math.max(d, 1e-30), 0.004, 0.03);
        b.glow.material.uniforms.uIntensity.value = (b.glow.userData.base as number) * (1 - k);
        b.glow.visible = k < 0.999;
      }
      if (b.pulsar) {
        b.pulsar.update(ctx.elapsed, ctx.camera);
        // Next to the hole itself the jets' far-off glow would fill the view.
        if (b.hole) b.pulsar.group.visible = cam.distanceTo(b.hole.position) > b.hole.rsPc * 3000;
      }
    }
    if (this.planets.length && this.planetPoints) {
      const pos = this.planetPoints.geometry.getAttribute('position') as BufferAttribute;
      const cl = this.camLocal.copy(cam).applyMatrix4(this.invFrame.copy(this.frame).invert());
      const focal = window.innerHeight / 2 / Math.tan(MathUtils.degToRad(ctx.camera.fov) / 2);
      let near = Infinity;
      for (const p of this.planets) near = Math.min(near, cl.distanceTo(p.mesh.position) / p.def.aAu);
      const N = PV2.set(0, 0, 1).applyMatrix3(this.planetFrame);
      // Beside a planet its orbit would only cut across the view.
      const far = MathUtils.smoothstep(near, 0.02, 0.2);
      for (const l of this.planetLines) (l.material as LineBasicMaterial).opacity = 0.4 * far;
      const scale = this.planetScale;
      scale.min = Infinity;
      scale.max = 1;
      this.planets.forEach((p, i) => {
        const at = p.mesh.position;
        pos.setXYZ(i, at.x, at.y, at.z);
        const d = Math.max(cl.distanceTo(at), 1e-12);
        const realPx = ((2 * p.radiusAu) / d) * focal;
        p.factor = planetFactor(realPx, p.def.radiusEarth, p.gap, near, window.innerHeight, sizeMode.real || !!set?.real);
        scale.min = Math.min(scale.min, p.factor);
        scale.max = Math.max(scale.max, p.factor);
        const R = p.radiusAu * p.factor;
        p.mesh.scale.setScalar(R);
        // Its frame: +Y the spin axis; short orbits keep +X on the star, others turn.
        const x = PV1.copy(at).negate().normalize();
        const z = PV3.crossVectors(x, N).normalize();
        this.basis.makeBasis(x, N, z);
        p.mesh.quaternion.setFromRotationMatrix(this.basis);
        if (!p.locked) {
          this.basis.makeBasis(PV1.set(1, 0, 0), N, PV3.crossVectors(PV1, N));
          p.mesh.quaternion.setFromRotationMatrix(this.basis);
          p.mesh.rotateX(p.tilt);
          p.mesh.rotateY((((ctx.fast ?? ctx.elapsed) / 90) % 1) * Math.PI * 2);
        }
        if (p.ring) {
          p.ring.position.copy(at);
          p.ring.scale.setScalar(R);
        }
        const u = p.mesh.material.uniforms;
        const inv = this.spinQ.copy(p.mesh.quaternion).invert();
        (u.uSun.value as Vector3).copy(at).negate().normalize().applyQuaternion(inv);
        (u.uCam.value as Vector3).copy(cl).sub(at).divideScalar(R).applyQuaternion(inv);
        u.uTime.value = ctx.elapsed;
      });
      pos.needsUpdate = true;
      // Dots only from so far off that the globes themselves are a pixel or two.
      this.planetPoints.visible = this.planets.every((p) => (p.radiusAu * p.factor * 2 * focal) / Math.max(cl.distanceTo(p.mesh.position), 1e-12) < 3);
    }

    // Accretion disc and stream.
    if (this.disc && this.stream) {
      const hole = this.bodies.find((b) => b.hole)!;
      const star = this.bodies.find((b) => b.star)!;
      this.discGroup.position.copy(hole.group.position);
      const u = this.disc.material.uniforms;
      u.uTime.value = ctx.elapsed;
      // The flat ring stands for the whole disc from afar; next to the hole its traced inner part takes over.
      u.uIntensity.value = 1.6 * MathUtils.smoothstep(cam.distanceTo(hole.hole?.position ?? this.position) * AU_PER_PC, this.def.accretion!.outerAu * 0.1, this.def.accretion!.outerAu * 0.7);
      this.disc.visible = (u.uIntensity.value as number) > 0.002;
      this.disc.updateMatrixWorld();
      (u.uCamLocal.value as Vector3).copy(cam).applyMatrix4(this.disc.matrixWorld.clone().invert());
      // Stream from the companion's inner face (≈ L1) spiralling into the disc edge.
      const outer = this.def.accretion!.outerAu;
      const from = star.group.position;
      const to = hole.group.position;
      const sep = this.tmp.subVectors(to, from);
      const su = this.stream.material.uniforms;
      const dirN = (su.uDir.value as Vector3).copy(sep).normalize();
      const side = (su.uSide.value as Vector3).crossVectors(this.orbitNormal, dirN).normalize();
      (su.uUp.value as Vector3).crossVectors(dirN, side);
      const starR = su.uStarR.value as number;
      (su.uStart.value as Vector3).copy(from).addScaledVector(dirN, starR * 0.97);
      su.uLen.value = Math.max(sep.length() - starR * 0.97 - outer * 0.8, 0);
      su.uTime.value = ctx.elapsed;
    }
  }
}
