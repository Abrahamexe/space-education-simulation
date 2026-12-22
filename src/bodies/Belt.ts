import {
  BufferAttribute,
  BufferGeometry,
  Color,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LineSegments,
  Matrix3,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
  AdditiveBlending,
  DynamicDrawUsage,
  type Group,
} from 'three';
import rockVert from '../shaders/belt/rock.vert?raw';
import rockFrag from '../shaders/belt/rock.frag?raw';
import dustVert from '../shaders/belt/dust.vert?raw';
import dustFrag from '../shaders/belt/dust.frag?raw';
import trailVert from '../shaders/belt/trail.vert?raw';
import trailFrag from '../shaders/belt/trail.frag?raw';
import hazeVert from '../shaders/belt/haze.vert?raw';
import hazeFrag from '../shaders/belt/haze.frag?raw';
import { BELTS } from '../config/visual';
import { KM_PER_AU } from '../config/astro';
import { sunUniforms } from '../core/lighting';
import { SCALE_CONFIG, scale } from '../core/scale';
import type { FrameContext, Updatable } from '../core/types';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';
import { rockColor, tintOf, type BeltBody } from './beltData';
import { fbm3 } from '../utils/noise';
import { Random } from '../utils/random';

/** Floats per body in the element table. */
const ELEM_STRIDE = 10;
/** Gaussian gravitational constant: mean motion n = k / a^1.5 (rad/day, a in AU). */
const GAUSS_K = 0.01720209895;
/**
 * Between exact Kepler solves the GPU extrapolates each body along its
 * velocity. Re-solve once the fastest body has swept this much mean anomaly:
 * the chord error grows as r·Δ²/2, i.e. ≈ 0.1 % of the orbit radius here,
 * well below a pixel at any distance from which the belt is a belt.
 */
const MAX_EXTRAPOLATION_RAD = 0.045;
/** Relative step for the numeric slope of the scale curve (mid-transition only). */
const SCALE_SLOPE_STEP = 1e-4;
/**
 * Draw a rock mesh only if that rock could be at least this many device
 * pixels in radius at the nearest point of the belt. Below that the dust
 * layer alone carries it (dust.vert hands over between 0.6 and 2 px), and
 * the mesh is pure vertex cost. Bodies are stored largest first, so only a
 * prefix has to be looked through; those to draw are packed together each frame.
 */
const ROCKS_MIN_RADIUS_PX = 0.6;
/** Numbers per rock on the graphics card: centre 3, velocity 3, size 1, spin 4, shape 3, colour 3. */
const ROCK_STRIDE = 17;
/** Straight pieces in each trail. */
const TRAIL_STEPS = 6;
/** Bodies that carry the haze. */
const HAZE_MAX = 3000;

/** A lumpy, faceted rock: subdivided icosahedron displaced by fbm. */
function rockGeometry(seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 1);
  const pos = g.getAttribute('position') as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const r = 1 + 0.32 * fbm3(v.x * 1.6, v.y * 1.6, v.z * 1.6, 4, seed);
    pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  g.computeVertexNormals(); // non-indexed → faceted, rocky shading
  return g;
}

/**
 * One belt (main or Kuiper): instanced rocks (Kepler on the CPU at an epoch,
 * extrapolated on the GPU in between), plus a
 * point layer that carries the look from far away.
 */
export class Belt implements Updatable {
  readonly rocks: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly dust: Points<BufferGeometry, ShaderMaterial>;
  readonly haze: Points<BufferGeometry, ShaderMaterial>;
  readonly trails: LineSegments<InstancedBufferGeometry, ShaderMaterial>;
  private readonly keplerUniforms = {
    uEclToScene: { value: new Matrix3().copy(ECLIPTIC_TO_SCENE) },
    uUnitsPerAu: { value: SCALE_CONFIG.cinematic.unitsPerAu as number },
    uDistExp: { value: SCALE_CONFIG.cinematic.distanceExponent as number },
    uRefRadiusUnits: { value: SCALE_CONFIG.cinematic.refRadiusUnits as number },
    uRadiusExp: { value: SCALE_CONFIG.cinematic.radiusExponent as number },
    uKmPerUnit: { value: SCALE_CONFIG.real.kmPerUnit as number },
    uScaleBlend: { value: 0 },
    uSizeBoost: { value: 1 },
  };
  private readonly capacity: number;
  private count: number;
  /** Per body: a, e, M0, n, P.xyz, Q.xyz (doubles). */
  private readonly elements: Float64Array;
  private readonly centers: Float32Array;
  /** Scene units per day at the epoch, for GPU extrapolation. */
  private readonly velocities: Float32Array;
  private readonly trailAttrs: InstancedBufferAttribute[];
  private readonly packed: InstancedInterleavedBuffer;
  private readonly looks: Float32Array;
  private readonly dustAttrs: BufferAttribute[];
  /** Fastest mean motion among the bodies (rad/day). */
  private readonly maxMeanMotion: number;
  /** Time (days since J2000) the centres were solved for. */
  private epochDays = Number.NaN;
  private scaleVersion = 0;
  private epochBlend = Number.NaN;
  private readonly extrapolation = { value: 0 };
  /** Whether the belt itself is what is looked at (set by SolarSystem); it eases between its faint and its full look. */
  isSubject: () => boolean = () => false;
  private k = 0;
  private last = Number.NaN;
  /** User toggle (belts on/off); rocks additionally depend on distance. */
  private enabled = true;
  /** Belt extent in scene units at the epoch: radial range in the ecliptic plane, half-thickness. */
  private readonly extent = { inner: 0, outer: 0, halfHeight: 0 };
  /** Diameters (km), descending. */
  private readonly sizes: Float32Array;
  /** Scene-unit radii for the current scale blend (refreshed with each solve). */
  private readonly sceneRadii: Float32Array;
  private readonly camAbs = new Vector3();

  constructor(
    readonly name: string,
    bodies: BeltBody[],
    private readonly world: Group,
    opts: { seed: number },
  ) {
    bodies = [...bodies].sort((a, b) => b.sizeKm - a.sizeKm);
    this.capacity = bodies.length;
    this.count = bodies.length;
    this.keplerUniforms.uSizeBoost.value = BELTS.sizeBoost;
    const n = bodies.length;
    this.elements = new Float64Array(n * ELEM_STRIDE);
    this.centers = new Float32Array(n * 3);
    this.velocities = new Float32Array(n * 3);
    const sizes = new Float32Array(n);
    this.sizes = sizes;
    this.sceneRadii = new Float32Array(n);
    const spin = new Float32Array(n * 4);
    const shape = new Float32Array(n * 3);
    const color = new Float32Array(n * 3);
    const tint = new Float32Array(n * 3);
    const rng = new Random(opts.seed);
    const axis = new Vector3();
    const P = new Vector3();
    const Q = new Vector3();
    bodies.forEach((b, k) => {
      // Perifocal axes P (towards perihelion) and Q, in scene coordinates.
      const cw = Math.cos(b.peri), sw = Math.sin(b.peri);
      const cO = Math.cos(b.node), sO = Math.sin(b.node);
      const cI = Math.cos(b.i), sI = Math.sin(b.i);
      P.set(cw * cO - sw * sO * cI, cw * sO + sw * cO * cI, sw * sI).applyMatrix3(ECLIPTIC_TO_SCENE);
      Q.set(-sw * cO - cw * sO * cI, -sw * sO + cw * cO * cI, cw * sI).applyMatrix3(ECLIPTIC_TO_SCENE);
      this.elements.set(
        [b.a, b.e, b.M0, GAUSS_K / Math.pow(b.a, 1.5), P.x, P.y, P.z, Q.x, Q.y, Q.z],
        k * ELEM_STRIDE,
      );
      sizes[k] = b.sizeKm;
      axis.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
      spin.set([axis.x, axis.y, axis.z, rng.range(0.05, 0.6) * (rng.next() < 0.5 ? -1 : 1)], k * 4);
      shape.set([rng.range(0.7, 1.3), rng.range(0.55, 1.0), rng.range(0.7, 1.2)], k * 3);
      const c = new Color(...rockColor(b)).multiplyScalar(0.85 + rng.next() * 0.3);
      color.set([c.r, c.g, c.b], k * 3);
      tint.set(tintOf(b), k * 3);
    });
    let maxN = 0;
    for (let k = 0; k < n; k++) maxN = Math.max(maxN, this.elements[k * ELEM_STRIDE + 3]);
    this.maxMeanMotion = maxN;

    // ---- Rocks ----------------------------------------------------------------
    const base = rockGeometry(opts.seed);
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('normal', base.getAttribute('normal'));
    const packed = new InstancedInterleavedBuffer(new Float32Array(n * ROCK_STRIDE), ROCK_STRIDE);
    packed.setUsage(DynamicDrawUsage);
    this.packed = packed;
    const part = (name: string, size: number, at: number) => geo.setAttribute(name, new InterleavedBufferAttribute(packed, size, at));
    part('aCenter', 3, 0);
    part('aVelocity', 3, 3);
    part('aSize', 1, 6);
    part('aSpin', 4, 7);
    part('aShape', 3, 11);
    part('aColor', 3, 14);
    // What never changes about a rock, laid out as on the card.
    this.looks = new Float32Array(n * (ROCK_STRIDE - 6));
    for (let i = 0; i < n; i++) {
      const at = i * (ROCK_STRIDE - 6);
      this.looks[at] = sizes[i];
      this.looks.set(spin.subarray(i * 4, i * 4 + 4), at + 1);
      this.looks.set(shape.subarray(i * 3, i * 3 + 3), at + 5);
      this.looks.set(color.subarray(i * 3, i * 3 + 3), at + 8);
    }
    geo.instanceCount = 0;
    this.rocks = new Mesh(
      geo,
      new ShaderMaterial({
        vertexShader: rockVert,
        fragmentShader: rockFrag,
        uniforms: { ...sunUniforms, ...this.keplerUniforms, uTime: { value: 0 }, uDt: this.extrapolation },
      }),
    );
    this.rocks.name = `${name}-rocks`;
    this.rocks.frustumCulled = false;
    world.add(this.rocks);

    // ---- Dust (distant look) ------------------------------------------------------
    const dgeo = new BufferGeometry();
    // Same centre array as the rocks, exposed as point positions.
    const dustCenters = new BufferAttribute(this.centers, 3).setUsage(DynamicDrawUsage);
    const dustVel = new BufferAttribute(this.velocities, 3).setUsage(DynamicDrawUsage);
    this.dustAttrs = [dustCenters, dustVel];
    dgeo.setAttribute('position', dustCenters);
    dgeo.setAttribute('aVelocity', dustVel);
    dgeo.setAttribute('aSize', new BufferAttribute(sizes, 1));
    dgeo.setAttribute('aColor', new BufferAttribute(tint, 3));
    this.dust = new Points(
      dgeo,
      new ShaderMaterial({
        vertexShader: dustVert,
        fragmentShader: dustFrag,
        uniforms: {
          ...sunUniforms,
          ...this.keplerUniforms,
          uDt: this.extrapolation,
          uPointSize: { value: BELTS.dustSizePx },
          uPixelRatio: { value: 1 },
          uViewportHalfHeight: { value: 500 },
          uTanHalfFov: { value: 0.4 },
          uIntensity: { value: BELTS.rest.dust },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.dust.name = `${name}-dust`;
    this.dust.frustumCulled = false;
    world.add(this.dust);

    // ---- Haze: the light of the bodies too small to draw, spread where the large ones are ------
    this.haze = new Points(
      dgeo.clone(),
      new ShaderMaterial({
        vertexShader: hazeVert,
        fragmentShader: hazeFrag,
        uniforms: { ...this.keplerUniforms, uDt: this.extrapolation, uAu: { value: BELTS.hazePatch }, uK: { value: 0 }, uViewportHalfHeight: { value: 500 }, uTanHalfFov: { value: 0.4 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.haze.geometry.setAttribute('position', dustCenters);
    this.haze.geometry.setAttribute('aVelocity', dustVel);
    this.haze.frustumCulled = false;
    this.haze.name = `${name}-haze`;
    // At rest its strength is zero: not drawn at all (dress() shows it), or thousands of black patches fill the screen.
    this.haze.visible = false;
    world.add(this.haze);

    // ---- Trails: the stretch of orbit each body has just come along ----------------------------
    const tg = new InstancedBufferGeometry();
    const seg: number[] = [];
    for (let k = 0; k < TRAIL_STEPS; k++) seg.push(k / TRAIL_STEPS, 0, 0, (k + 1) / TRAIL_STEPS, 0, 0);
    tg.setAttribute('position', new BufferAttribute(new Float32Array(seg), 3));
    const centers = new InstancedBufferAttribute(this.centers, 3).setUsage(DynamicDrawUsage);
    const velocities = new InstancedBufferAttribute(this.velocities, 3).setUsage(DynamicDrawUsage);
    this.trailAttrs = [centers, velocities];
    tg.setAttribute('aCenter', centers);
    tg.setAttribute('aVelocity', velocities);
    tg.setAttribute('aSize', new InstancedBufferAttribute(sizes, 1));
    tg.setAttribute('aColor', new InstancedBufferAttribute(tint, 3));
    this.trails = new LineSegments(
      tg,
      new ShaderMaterial({
        vertexShader: trailVert,
        fragmentShader: trailFrag,
        uniforms: { uDt: this.extrapolation, uArc: { value: BELTS.rest.arc }, uK: { value: BELTS.rest.trail } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.trails.frustumCulled = false;
    this.trails.name = `${name}-trails`;
    world.add(this.trails);
  }

  /** Show only the first `n` bodies, i.e. the largest (quality presets). */
  setCount(n: number): void {
    const c = Math.max(0, Math.min(n, this.capacity));
    this.count = c;
    this.epochDays = Number.NaN; // solve the newly visible ones
    this.dust.geometry.setDrawRange(0, c);
    this.haze.geometry.setDrawRange(0, Math.min(c, HAZE_MAX));
    this.trails.geometry.instanceCount = c;
  }

  set visible(v: boolean) {
    this.enabled = v;
    this.rocks.visible = v;
    this.dust.visible = v;
    this.haze.visible = v && this.k > 0.01;
    this.trails.visible = v;
  }

  /** Outer edge in the ecliptic plane, scene units. */
  get outerRadius(): number {
    return this.extent.outer;
  }

  private dress(elapsed: number): void {
    const dt = Math.min(0.1, Math.max(0, elapsed - this.last || 0));
    this.last = elapsed;
    const want = this.isSubject() ? 1 : 0;
    if (this.k === want) return;
    this.k += (want - this.k) * (1 - Math.exp(-dt * BELTS.ease));
    if (Math.abs(want - this.k) < 0.004) this.k = want;
    const { rest, full } = BELTS;
    const at = (key: keyof typeof rest) => rest[key] + (full[key] - rest[key]) * this.k;
    this.dust.material.uniforms.uIntensity.value = at('dust');
    this.haze.material.uniforms.uK.value = at('haze');
    this.haze.visible = this.enabled && this.k > 0.01;
    this.trails.material.uniforms.uK.value = at('trail');
    this.trails.material.uniforms.uArc.value = at('arc');
  }

  get visible(): boolean {
    return this.enabled;
  }

  /**
   * Kepler's equation once per body (double precision) at an epoch, plus the
   * body's scene-space velocity. The vertex shaders extrapolate linearly from
   * there, so the full solve runs only every ~MAX_EXTRAPOLATION_RAD of orbit
   * (hundreds of frames at everyday time rates) instead of every frame, and
   * never per vertex.
   */
  private propagate(days: number): void {
    const el = this.elements;
    const out = this.centers;
    const vel = this.velocities;
    // At the end points of the blend the km → units curve is a single power
    // law (cinematic, s = k·r^p) or a constant factor (real); only frames
    // mid-transition need the general path. g(r) = s(r)/r scales the
    // perifocal position; dg/dr feeds the velocity.
    const blend = scale.blend;
    const cin = SCALE_CONFIG.cinematic;
    const realK = KM_PER_AU / SCALE_CONFIG.real.kmPerUnit;
    const p = cin.distanceExponent;
    const TWO_PI = Math.PI * 2;
    const gOf = (r: number): number => scale.distance(r * KM_PER_AU) / r;
    let inner = Infinity;
    let outer = 0;
    let halfHeight = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * ELEM_STRIDE;
      const a = el[o];
      const e = el[o + 1];
      const n = el[o + 3];
      const M = (el[o + 2] + n * days) % TWO_PI;
      let E = M + e * Math.sin(M);
      for (let it = 0; it < 4; it++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      const sinE = Math.sin(E);
      const cosE = Math.cos(E);
      const b = a * Math.sqrt(1 - e * e);
      const x = a * (cosE - e);
      const y = b * sinE;
      const Edot = n / (1 - e * cosE);
      const xd = -a * sinE * Edot;
      const yd = b * cosE * Edot;
      const r = Math.sqrt(x * x + y * y); // Math.hypot is slow in V8
      let g: number;
      let dg: number; // dg/dr
      if (blend === 0) {
        g = cin.unitsPerAu * Math.pow(r, p - 1);
        dg = ((p - 1) * g) / r;
      } else if (blend === 1) {
        g = realK;
        dg = 0;
      } else {
        g = gOf(r);
        dg = (gOf(r * (1 + SCALE_SLOPE_STEP)) - g) / (r * SCALE_SLOPE_STEP);
      }
      const rd = (x * xd + y * yd) / r;
      const px = x * g;
      const py = y * g;
      const vx = xd * g + x * dg * rd;
      const vy = yd * g + y * dg * rd;
      const j = i * 3;
      out[j] = el[o + 4] * px + el[o + 7] * py;
      out[j + 1] = el[o + 5] * px + el[o + 8] * py;
      out[j + 2] = el[o + 6] * px + el[o + 9] * py;
      vel[j] = el[o + 4] * vx + el[o + 7] * vy;
      vel[j + 1] = el[o + 5] * vx + el[o + 8] * vy;
      vel[j + 2] = el[o + 6] * vx + el[o + 9] * vy;
      const rho = Math.sqrt(out[j] * out[j] + out[j + 2] * out[j + 2]);
      if (rho < inner) inner = rho;
      if (rho > outer) outer = rho;
      const h = Math.abs(out[j + 1]);
      if (h > halfHeight) halfHeight = h;
    }
    this.extent.inner = inner;
    this.extent.outer = outer;
    this.extent.halfHeight = halfHeight;
    for (const attr of [...this.trailAttrs, ...this.dustAttrs]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * 3);
      attr.needsUpdate = true;
    }
    if (blend !== this.epochBlend) {
      for (let i = 0; i < this.capacity; i++) this.sceneRadii[i] = scale.radius(this.sizes[i]);
    }
    this.epochDays = days;
    this.epochBlend = blend;
  }

  /**
   * Pack the rocks that span ROCKS_MIN_RADIUS_PX in front of the camera, and
   * say how many. Quick exit when even the largest rock at the belt's nearest
   * point (an annulus around the ecliptic) is too small; otherwise each rock's
   * extrapolated distance is checked (cheap: no trig). Drawing the whole prefix
   * instead was up to 14 000 rocks (3 million vertices) for the 300 in view.
   */
  private packRocks(ctx: FrameContext): number {
    const c = this.camAbs.copy(ctx.cameraPosition).sub(this.world.position); // heliocentric scene
    const rho = Math.hypot(c.x, c.z);
    const { inner, outer, halfHeight } = this.extent;
    const dr = Math.max(inner - rho, 0, rho - outer);
    const dy = Math.max(Math.abs(c.y) - halfHeight, 0);
    const d = Math.max(Math.hypot(dr, dy), 1e-6);
    // Smallest scene radius that still reaches the pixel threshold at d.
    const minR = (ROCKS_MIN_RADIUS_PX * d * Math.tan((ctx.camera.fov * Math.PI) / 360)) / (ctx.viewportHeight / 2);
    const boost = this.keplerUniforms.uSizeBoost.value;
    // Binary search the descending size list for the first rock below it.
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.sceneRadii[mid] * boost >= minR) lo = mid + 1;
      else hi = mid;
    }
    if (lo === 0) return 0;
    // Per rock: is it within the distance at which its radius still reaches
    // the threshold? Squared distances, no square roots.
    const k = minR / d; // threshold radius per unit distance
    const cen = this.centers;
    const vel = this.velocities;
    const dt = this.extrapolation.value;
    const e = ctx.camera.matrixWorld.elements;
    const out = this.packed.array as Float32Array;
    const looks = this.looks;
    const L = ROCK_STRIDE - 6;
    let drawn = 0;
    for (let i = 0; i < lo; i++) {
      const j = i * 3;
      const x = cen[j] + vel[j] * dt - c.x;
      const y = cen[j + 1] + vel[j + 1] * dt - c.y;
      const z = cen[j + 2] + vel[j + 2] * dt - c.z;
      const r = this.sceneRadii[i] * boost;
      const maxDist = r / k;
      if (x * x + y * y + z * z > maxDist * maxDist) continue;
      // Behind the camera (which looks down its -z), stretch included.
      if (x * e[8] + y * e[9] + z * e[10] > r * 2) continue;
      let at = drawn++ * ROCK_STRIDE;
      for (let m = 0; m < 3; m++) out[at++] = cen[j + m];
      for (let m = 0; m < 3; m++) out[at++] = vel[j + m];
      for (let m = 0, s = i * L; m < L; m++) out[at++] = looks[s + m];
    }
    if (drawn) {
      this.packed.clearUpdateRanges();
      this.packed.addUpdateRange(0, drawn * ROCK_STRIDE);
      this.packed.needsUpdate = true;
    }
    return drawn;
  }

  update(ctx: FrameContext): void {
    const k = this.keplerUniforms;
    k.uScaleBlend.value = scale.blend;
    if (scale.version !== this.scaleVersion) {
      // The cinematic curve was changed (developer panel): new constants, fresh solve.
      this.scaleVersion = scale.version;
      const c = SCALE_CONFIG.cinematic;
      k.uUnitsPerAu.value = c.unitsPerAu;
      k.uDistExp.value = c.distanceExponent;
      k.uRefRadiusUnits.value = c.refRadiusUnits;
      k.uRadiusExp.value = c.radiusExponent;
      this.epochDays = Number.NaN;
    }
    const days = ctx.time.daysSinceJ2000;
    if (this.enabled) {
      const stale =
        !(Math.abs(days - this.epochDays) * this.maxMeanMotion <= MAX_EXTRAPOLATION_RAD) || // NaN-safe
        scale.blend !== this.epochBlend;
      if (stale) this.propagate(days);
      this.extrapolation.value = days - this.epochDays;
      const drawn = this.packRocks(ctx);
      this.rocks.geometry.instanceCount = drawn;
      this.rocks.visible = drawn > 0;
    }
    this.dress(ctx.time.elapsed);
    this.rocks.material.uniforms.uTime.value = ctx.time.elapsed;
    const du = this.dust.material.uniforms;
    du.uPixelRatio.value = ctx.pixelRatio;
    du.uViewportHalfHeight.value = ctx.viewportHeight / 2;
    du.uTanHalfFov.value = Math.tan((ctx.camera.fov * Math.PI) / 360);
    const hu = this.haze.material.uniforms;
    hu.uViewportHalfHeight.value = du.uViewportHalfHeight.value;
    hu.uTanHalfFov.value = du.uTanHalfFov.value;
  }

  dispose(): void {
    this.rocks.geometry.dispose();
    this.rocks.material.dispose();
    this.dust.geometry.dispose();
    this.dust.material.dispose();
    this.haze.geometry.dispose();
    this.haze.material.dispose();
    this.trails.geometry.dispose();
    this.trails.material.dispose();
  }
}
