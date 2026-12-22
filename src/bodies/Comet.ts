import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Group,
  type Object3D,
} from 'three';
import plumeVert from '../shaders/comet/plume.vert?raw';
import plumeFrag from '../shaders/comet/plume.frag?raw';
import comaVert from '../shaders/comet/coma.vert?raw';
import comaFrag from '../shaders/comet/coma.frag?raw';
import { KM_PER_AU } from '../config/astro';
import { COMET } from '../config/visual';
import { scale } from '../core/scale';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Loader } from '../core/Loader';
import type { FrameContext } from '../core/types';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';
import { positionFromEccentricAnomaly, solveKepler, type OrbitModel } from '../physics/orbits';
import { Planet, type HeliocentricBodyData } from './Planet';

/**
 * A periodic comet (Halley). The nucleus is an ordinary small body; the
 * coma and the two tails switch on as it nears the Sun (activity grows
 * inside ~4 AU), the ion tail pointing straight away from the Sun and the
 * dust tail curving back along the orbit.
 */
export class Comet extends Planet {
  private readonly plume: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly coma: Points<BufferGeometry, ShaderMaterial>;
  private readonly shared = {
    uNucleus: { value: new Vector3() },
    uAntiSun: { value: new Vector3(1, 0, 0) },
    uVelocity: { value: new Vector3(0, 0, 1) },
    uLength: { value: 1 },
    uActivity: { value: 0 },
    uTime: { value: 0 },
    uProjScale: { value: 1000 },
  };
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  /** Activity 0..1 (for UI/debug). */
  activity = 0;
  /** Coma + tail extent (scene units), see getViewRadius. */
  private viewRadius = 0;

  constructor(
    data: HeliocentricBodyData,
    model: OrbitModel,
    world: Group,
    origin: FloatingOrigin,
    loader: Loader,
    renderSpace: Object3D,
  ) {
    super(data, model, world, origin, loader);
    this.plume = new Mesh(
      new SphereGeometry(1, 24, 16),
      new ShaderMaterial({
        vertexShader: plumeVert,
        fragmentShader: plumeFrag,
        uniforms: {
          ...this.shared,
          uBallCentre: { value: new Vector3() },
          uBallRadius: { value: 1 },
          uIonColor: { value: new Color(...COMET.ion.color).multiplyScalar(COMET.ion.intensity) },
          uDustColor: { value: new Color(...COMET.dust.color).multiplyScalar(COMET.dust.intensity) },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        // The far side of the ball: the view may stand inside the tail.
        side: BackSide,
      }),
    );
    this.plume.frustumCulled = false;
    this.plume.renderOrder = 45;
    renderSpace.add(this.plume);

    const cg = new BufferGeometry();
    cg.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
    this.coma = new Points(
      cg,
      new ShaderMaterial({
        vertexShader: comaVert,
        fragmentShader: comaFrag,
        uniforms: {
          uNucleus: this.shared.uNucleus,
          uAntiSun: this.shared.uAntiSun,
          uProjScale: this.shared.uProjScale,
          uRadius: { value: 1 },
          uColor: { value: new Color(...COMET.coma.color) },
          uIntensity: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.coma.frustumCulled = false;
    this.coma.renderOrder = 44;
    renderSpace.add(this.coma);
  }

  /** Heliocentric ecliptic position (AU) at day d. */
  private eclipticAt(d: number, out: Vector3): Vector3 {
    const el = this.orbitModel.elements(d);
    return positionFromEccentricAnomaly(el, solveKepler(el.M, el.e), out);
  }

  /** Active: half the tail, so framing shows coma and tail; inactive: the bare nucleus. */
  getViewRadius(): number {
    return this.viewRadius || this.getRadius();
  }

  override updateView(ctx: FrameContext, sunRender: Vector3, fadeNear: number): void {
    super.updateView(ctx, sunRender, fadeNear);
    const d = ctx.time.daysSinceJ2000;
    const rKm = this.heliocentricDistanceKm;
    const rAu = rKm / KM_PER_AU;

    // Activity ramps up inside COMET.activeWithinAu, peaking near perihelion.
    const C = COMET;
    const x = Math.min(1, Math.max(0, (C.activeWithinAu - rAu) / (C.activeWithinAu - C.peakAtAu)));
    this.activity = Math.pow(x, 1.5);

    const s = this.shared;
    const nucleus = this.getRenderPosition(s.uNucleus.value);
    s.uAntiSun.value.copy(nucleus).sub(sunRender).normalize();
    // Direction of motion from a one-day finite difference.
    this.eclipticAt(d, this.a);
    this.eclipticAt(d + 1, this.b);
    s.uVelocity.value.copy(this.b.sub(this.a)).applyMatrix3(ECLIPTIC_TO_SCENE).normalize();

    // Tail length: physical length mapped through the scale curve.
    const tailKm = this.activity * C.tailMaxAu * KM_PER_AU;
    const length = Math.max(scale.distance(rKm + tailKm) - scale.distance(rKm), 1e-6);
    s.uLength.value = length;
    s.uActivity.value = this.activity;
    s.uTime.value = ctx.time.elapsed;
    s.uProjScale.value = ctx.viewportHeight / 2 / Math.tan((ctx.camera.fov * Math.PI) / 360);
    // One ball round both tails: the curved one reaches back along the orbit.
    const ball = this.plume.position.copy(nucleus).addScaledVector(s.uAntiSun.value, length * 0.5).addScaledVector(s.uVelocity.value, -length * 0.22);
    (this.plume.material.uniforms.uBallCentre.value as Vector3).copy(ball);
    this.plume.material.uniforms.uBallRadius.value = length * 0.78;
    this.plume.scale.setScalar(length * 0.78);
    const cu = this.coma.material.uniforms;
    cu.uRadius.value = length * C.coma.radiusRatio;
    cu.uIntensity.value = this.activity * C.coma.intensity;

    const on = this.activity > 0.001;
    this.plume.visible = this.coma.visible = on;
    this.viewRadius = on ? Math.max(this.getRadius(), length * 0.5) : this.getRadius();
  }
}
