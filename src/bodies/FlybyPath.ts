import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, MathUtils, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { flybyAt, flybyJd, flybySize, LUNAR_KM, type Flyby } from '../core/flybys';
import { scale } from '../core/scale';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Loader } from '../core/Loader';
import type { FrameContext, Updatable } from '../core/types';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';
import { ribbonData, ribbonGeometry, setRibbonRange, writeRibbon, type RibbonData } from '../spacecraft/Ribbon';
import type { CelestialBody } from './CelestialBody';
import { lineMaterial } from './EventGuides';
import { FlybyRock } from './FlybyRock';

export const FLYBY_COLOR = '#ffb27a';
const MOON_COLOR = '#aeb8c6';
const SAMPLES = 385;
const PATH_PX = 2;
const RING_PX = 1.2;
/** The asteroid itself takes over from its dot, and its way steps aside, between these radii (CSS px). */
const NEAR_PX = [1.5, 6] as const;

/**
 * An asteroid's way past the Earth, at true scale: the line it follows as seen from the Earth (brighter where it
 * has been), the asteroid as a dot of light, the shortest distance as a dashed line, and the Moon's mean distance
 * as a ring to measure by.
 */
export class FlybyPath implements Updatable {
  private readonly root = new Group();
  private flyby: Flyby | null = null;
  private data: RibbonData | null = null;
  private past: Mesh | null = null;
  private future: Mesh | null = null;
  private readonly dot: Points<BufferGeometry, ShaderMaterial>;
  private readonly v = new Vector3();
  private readonly o = { x: 0, y: 0, z: 0 };
  private here = false;

  /** The asteroid as a body, for a look from close up. */
  readonly rock: FlybyRock;
  /** Another body of the system stands for it (Apophis). */
  private own = false;
  /** 0 from afar, 1 with the asteroid in the picture. */
  private near = 0;

  constructor(private readonly earth: CelestialBody, world: Group, private readonly origin: FloatingOrigin, loader: Loader) {
    this.rock = new FlybyRock(world, origin, loader);
    this.root.name = 'flyby';
    this.root.visible = false;
    world.add(this.root);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
    this.dot = new Points(
      g,
      new ShaderMaterial({
        vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uPx;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = uPx;
  #include <logdepthbuf_vertex>
}`,
        fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uOn;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = 1.0 - smoothstep(0.24, 0.34, r) + 0.35 * exp(-r * r * 5.0) * (1.0 - smoothstep(0.8, 1.0, r));
  gl_FragColor = vec4(uColor * a * uOn, 1.0);
}`,
        uniforms: { uPx: { value: 20 }, uOn: { value: 1 }, uColor: { value: new Color('#ffe2c6') } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.dot.frustumCulled = false;
    this.dot.renderOrder = 26;
    this.root.add(this.dot);
  }

  private km(x: number, y: number, z: number, out: Vector3): Vector3 {
    const d = Math.hypot(x, y, z);
    return out.set(x, y, z).applyMatrix3(ECLIPTIC_TO_SCENE).normalize().multiplyScalar(scale.satelliteDistance(d, this.earth.radiusKm));
  }

  show(f: Flyby | null, own = false): void {
    for (const m of [...this.root.children]) {
      if (m === this.dot) continue;
      m.removeFromParent();
      (m as Mesh).geometry.dispose();
      ((m as Mesh).material as ShaderMaterial).dispose();
    }
    this.flyby = f;
    this.root.visible = !!f;
    this.own = own;
    this.here = false;
    this.near = 0;
    this.rock.put(null, 0);
    this.past = this.future = this.data = null;
    if (!f) return;
    const size = flybySize(f);
    if (!own) this.rock.become(f.name, Math.sqrt(size.low * size.high));
    this.data = ribbonData(this.points(f));
    const line = (d: RibbonData, color: string, opacity: number, px: number, dash = 0) => {
      const m = new Mesh(ribbonGeometry(d), lineMaterial(color, opacity, dash));
      m.frustumCulled = false;
      m.renderOrder = 23;
      m.userData.px = px;
      this.root.add(m);
      return m;
    };
    this.past = line(this.data, FLYBY_COLOR, 0.95, PATH_PX);
    this.future = line(this.data, FLYBY_COLOR, 0.38, PATH_PX);
    const ring: number[] = [];
    for (let i = 0; i <= 256; i++) ring.push(...this.km(Math.cos((i / 128) * Math.PI) * LUNAR_KM, Math.sin((i / 128) * Math.PI) * LUNAR_KM, 0, this.v).toArray());
    line(ribbonData(ring), MOON_COLOR, 0.4, RING_PX);
    const c = this.closest(new Vector3());
    const near: number[] = [];
    for (let i = 0; i <= 96; i++) near.push((c.x * i) / 96, (c.y * i) / 96, (c.z * i) / 96);
    line(ribbonData(near), '#ffffff', 0.5, RING_PX, 4);
  }

  private points(f: Flyby): Float64Array {
    const out = new Float64Array(SAMPLES * 3);
    const [a, b] = [f.t[0], f.t[f.t.length - 1]];
    const jd = flybyJd(f);
    for (let i = 0; i < SAMPLES; i++) {
      flybyAt(f, jd + (a + ((b - a) * Math.min(i, SAMPLES - 1.001)) / (SAMPLES - 1)) / 24, this.o);
      this.km(this.o.x, this.o.y, this.o.z, this.v).toArray(out, i * 3);
    }
    return out;
  }

  /** The nearest point of its way, from the Earth's centre (scene units). */
  closest(out: Vector3): Vector3 {
    const f = this.flyby!;
    flybyAt(f, flybyJd(f), this.o);
    return this.km(this.o.x, this.o.y, this.o.z, out);
  }

  /** The direction from which its way is seen unforeshortened, from the northern side. */
  facing(out: Vector3): Vector3 {
    const f = this.flyby!;
    const at = (h: number) => {
      flybyAt(f, flybyJd(f) + h / 24, this.o);
      return this.km(this.o.x, this.o.y, this.o.z, new Vector3());
    };
    out.crossVectors(at(-24), at(24)).normalize();
    return out.y < 0 ? out.negate() : out;
  }

  /** The asteroid's name stands beside its dot; close up it is not needed. */
  labelAt(out: Vector3): Vector3 | null {
    return this.near < 0.5 ? this.at(out) : null;
  }

  /** The asteroid's place (absolute); null while the clock is outside its table. */
  at(out: Vector3): Vector3 | null {
    return this.here ? out.copy(this.dot.position).add(this.root.position) : null;
  }

  /** Its place, before the camera follows it. */
  move(ctx: FrameContext): void {
    const f = this.flyby;
    if (!f) return;
    this.earth.getAbsolutePosition(this.root.position);
    this.here = flybyAt(f, ctx.time.jd, this.o);
    if (this.here) this.km(this.o.x, this.o.y, this.o.z, this.dot.position);
    if (!this.own) this.rock.put(this.at(this.v), this.earth.heliocentricDistanceKm);
  }

  update(ctx: FrameContext): void {
    const f = this.flyby;
    if (!f) return;
    const h = (ctx.time.jd - flybyJd(f)) * 24;
    this.near = 0;
    if (this.here && !this.own) {
      this.rock.updateView(ctx, this.origin.toRender(this.v.set(0, 0, 0), this.v), 0);
      const d = this.rock.getRenderPosition(this.v).distanceTo(ctx.cameraPosition);
      const px = ((this.rock.getRadius() / d) * ctx.viewportHeight) / ctx.pixelRatio / 2 / Math.tan((ctx.camera.fov * Math.PI) / 360);
      this.near = MathUtils.smoothstep(px, NEAR_PX[0], NEAR_PX[1]);
    }
    this.dot.visible = this.here && this.near < 1;
    this.dot.material.uniforms.uOn.value = 1 - this.near;
    const [a, b] = [f.t[0], f.t[f.t.length - 1]];
    const i = Math.round(Math.min(1, Math.max(0, (h - a) / (b - a))) * (SAMPLES - 1));
    setRibbonRange(this.past!.geometry, 0, i + 1);
    setRibbonRange(this.future!.geometry, i, SAMPLES);
    this.dot.material.uniforms.uPx.value = 22 * ctx.pixelRatio;
    for (const m of this.root.children) {
      // Lines through an asteroid metres wide: their points are not kept that finely.
      if (m !== this.dot) m.visible = this.near < 0.5;
      if (m !== this.dot) ((m as Mesh).material as ShaderMaterial).uniforms.uHalf.value = (m.userData.px * ctx.pixelRatio) / 2 / Math.max(ctx.viewportHeight, 1);
    }
  }

  /** The scale changed under it. */
  redraw(): void {
    if (this.flyby && this.data) writeRibbon(this.data, this.points(this.flyby));
  }
}
