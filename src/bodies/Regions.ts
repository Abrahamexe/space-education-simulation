import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3 } from 'three';
import { KM_PER_AU } from '../config/astro';
import { scale } from '../core/scale';
import type { Focusable, FrameContext } from '../core/types';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';
import { Random } from '../utils/random';
import type { Belt } from './Belt';
import type { CelestialBody } from './CelestialBody';

const DEG = Math.PI / 180;
const UP = new Vector3(0, 1, 0);

/**
 * A Jupiter Trojan swarm: the cloud of asteroids librating round Jupiter's
 * L4 (60° ahead, the "Greek camp") or L5 (60° behind, the "Trojan camp")
 * point. The rocks themselves are part of the main-belt layer (Belt.ts,
 * trojanFraction); this is the place to fly to, label and read about.
 * Scene y is the ecliptic pole, so a turn about it by +60° leads Jupiter.
 */
export class TrojanSwarm implements Focusable {
  private readonly rel = new Vector3();
  private readonly sunAbs = new Vector3();
  private shown = true;

  constructor(
    private readonly jupiter: CelestialBody,
    private readonly sun: Focusable,
    readonly lead: 1 | -1,
  ) {}

  set visible(v: boolean) {
    this.shown = v;
  }

  /** Hidden with the belts: nothing to label or pick. */
  get hidden(): boolean {
    return !this.shown;
  }

  getAbsolutePosition(out: Vector3): Vector3 {
    this.sun.getAbsolutePosition(this.sunAbs);
    this.jupiter.getAbsolutePosition(this.rel).sub(this.sunAbs);
    this.rel.applyAxisAngle(UP, this.lead * 60 * DEG);
    return out.copy(this.sunAbs).add(this.rel);
  }

  getRadius(): number {
    return this.jupiter.getRadius();
  }

  /** The swarm spreads some ±25° along the orbit: frame about half Jupiter's distance. */
  getViewRadius(): number {
    this.sun.getAbsolutePosition(this.sunAbs);
    return this.jupiter.getAbsolutePosition(this.rel).sub(this.sunAbs).length() * 0.45;
  }
}

/** A whole belt as a place to look at: the camera turns about the Sun, the belt round it fills the view. */
export class BeltPlace implements Focusable {
  /** At the Sun's place: no name there and nothing to click (the menu and the search lead here). */
  readonly unnamed = true;

  constructor(
    private readonly belt: Belt,
    private readonly sun: Focusable,
  ) {}

  get hidden(): boolean {
    return !this.belt.visible;
  }

  getAbsolutePosition(out: Vector3): Vector3 {
    return this.sun.getAbsolutePosition(out);
  }

  getRadius(): number {
    return this.belt.outerRadius * 0.02;
  }

  getViewRadius(): number {
    return this.belt.outerRadius * 0.4;
  }
}

/** Inner (Hills) cloud and outer cloud, AU: Oort 1950; Hills 1981; Dones et al. 2004. */
const INNER_AU = 2000;
const HILLS_OUTER_AU = 20_000;
const OUTER_AU = 100_000;
const POINTS = 14_000;

const vert = /* glsl */ `
  attribute float aBright;
  uniform float uPx;
  uniform float uFade;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPx;
    vA = aBright * uFade;
  }
`;
const frag = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.1, length(d)) * vA;
    if (a < 0.002) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

/**
 * The Oort cloud: the Sun's outermost shell of icy bodies, the source of the
 * long-period comets. Never observed directly; its extent is inferred from
 * comet orbits, so it is drawn as a faint cloud of points: a disc-hugging
 * inner (Hills) cloud from 2,000 AU, a round outer cloud to 100,000 AU,
 * through the same distance mapping as the orbits. It shows only once the
 * camera is well outside the planets: from inside, its points would read as
 * stars.
 */
export class OortCloud implements Focusable {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly dirs: Float32Array;
  private readonly au: Float32Array;
  private readonly label = new Vector3();
  private outerUnits = 1;
  private innerUnits = 1;
  private shown = true;

  constructor() {
    const rng = new Random(0x0047);
    this.dirs = new Float32Array(POINTS * 3);
    this.au = new Float32Array(POINTS);
    const bright = new Float32Array(POINTS);
    const v = new Vector3();
    for (let i = 0; i < POINTS; i++) {
      const hills = rng.next() < 0.35;
      // Log-uniform in distance: as many bodies per factor of distance.
      const lo = Math.log(hills ? INNER_AU : HILLS_OUTER_AU);
      const hi = Math.log(hills ? HILLS_OUTER_AU : OUTER_AU);
      const r = Math.exp(lo + (hi - lo) * rng.next());
      // Ecliptic direction; the Hills cloud keeps closer to the plane.
      const lon = rng.range(0, Math.PI * 2);
      const sinLat = hills ? Math.max(-1, Math.min(1, rng.gaussian() * 0.45)) : rng.range(-1, 1);
      const cosLat = Math.sqrt(1 - sinLat * sinLat);
      v.set(cosLat * Math.cos(lon), cosLat * Math.sin(lon), sinLat).applyMatrix3(ECLIPTIC_TO_SCENE);
      this.dirs.set([v.x, v.y, v.z], i * 3);
      this.au[i] = r;
      bright[i] = 0.35 + 0.65 * rng.next() ** 3;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 3), 3));
    geo.setAttribute('aBright', new BufferAttribute(bright, 1));
    this.points = new Points(
      geo,
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: { uPx: { value: 1.6 }, uFade: { value: 0 }, uColor: { value: new Color(0.62, 0.74, 1.0) } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.points.name = 'oort-cloud';
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.rebuild();
    scale.onChange(() => this.rebuild());
  }

  private rebuild(): void {
    const pos = this.points.geometry.getAttribute('position') as BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < POINTS; i++) {
      const d = scale.distance(this.au[i] * KM_PER_AU);
      arr[i * 3] = this.dirs[i * 3] * d;
      arr[i * 3 + 1] = this.dirs[i * 3 + 1] * d;
      arr[i * 3 + 2] = this.dirs[i * 3 + 2] * d;
    }
    pos.needsUpdate = true;
    this.points.geometry.computeBoundingSphere();
    this.innerUnits = scale.distance(INNER_AU * KM_PER_AU);
    this.outerUnits = scale.distance(OUTER_AU * KM_PER_AU);
    // Label: on the inner edge of the outer cloud, a little above the ecliptic.
    this.label
      .set(Math.cos(30 * DEG), 0, Math.sin(30 * DEG))
      .applyMatrix3(ECLIPTIC_TO_SCENE)
      .multiplyScalar(scale.distance(HILLS_OUTER_AU * KM_PER_AU));
  }

  /** Fades in as the camera leaves the inner cloud (distance from the Sun, scene units). */
  update(ctx: FrameContext, sunAbs: Vector3): void {
    const d = ctx.cameraPosition.distanceTo(sunAbs);
    const k = Math.min(1, Math.max(0, (d - this.innerUnits * 0.8) / (this.innerUnits * 2.2)));
    const u = this.points.material.uniforms;
    u.uFade.value = k * k;
    u.uPx.value = 1.6 * ctx.pixelRatio;
    this.points.visible = this.shown && k > 0.001;
  }

  set visible(v: boolean) {
    this.shown = v;
    if (!v) this.points.visible = false;
  }

  get hidden(): boolean {
    return !this.shown;
  }

  getAbsolutePosition(out: Vector3): Vector3 {
    return out.copy(this.label);
  }

  getRadius(): number {
    return this.innerUnits * 0.01;
  }

  getViewRadius(): number {
    return this.outerUnits;
  }
}

/** Sun–Earth L1 and L2: ~1.5 million km from Earth along the Sun–Earth line. */
const L12_KM = 1.5e6;

/**
 * A Sun–Earth Lagrange point: where a small body keeps its place relative to Sun and Earth.
 * L1 (towards the Sun, SOHO) and L2 (away, Webb) ride ~1.5 million km from Earth; L3 sits
 * opposite Earth beyond the Sun; L4 and L5 lead and trail Earth by 60°. Labels only, like
 * the Trojan swarms; it moves with Earth.
 */
export class LagrangePoint implements Focusable {
  private readonly rel = new Vector3();
  private readonly sunAbs = new Vector3();
  private shown = true;

  constructor(
    private readonly earth: CelestialBody,
    private readonly sun: Focusable,
    readonly n: 1 | 2 | 3 | 4 | 5,
  ) {}

  set visible(v: boolean) {
    this.shown = v;
  }

  get hidden(): boolean {
    return !this.shown;
  }

  private offset(): number {
    return scale.satelliteDistance(L12_KM, this.earth.desc.radiusKm.equatorial);
  }

  getAbsolutePosition(out: Vector3): Vector3 {
    this.sun.getAbsolutePosition(this.sunAbs);
    this.earth.getAbsolutePosition(this.rel).sub(this.sunAbs);
    const n = this.n;
    if (n === 1 || n === 2) {
      const d = this.rel.length();
      this.rel.multiplyScalar((d + (n === 1 ? -1 : 1) * this.offset()) / d);
    } else if (n === 3) this.rel.negate();
    else this.rel.applyAxisAngle(UP, (n === 4 ? 1 : -1) * 60 * DEG);
    return out.copy(this.sunAbs).add(this.rel);
  }

  getRadius(): number {
    return this.earth.getRadius();
  }

  getViewRadius(): number {
    if (this.n <= 2) return this.offset() * 1.6;
    this.sun.getAbsolutePosition(this.sunAbs);
    return this.earth.getAbsolutePosition(this.rel).sub(this.sunAbs).length() * 0.35;
  }
}
