import {
  MathUtils,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { PulsarDef } from '../../config/deepsky';
import { equatorialToScene } from '../../physics/frames';
import { DEG, skyFrame, type BlackHoleInfo, type DeepContext, type DeepObject, type DeepTarget } from './common';
import { GasBody } from './GasBody';
import { PulsarBeams } from './PulsarBeams';

/**
 * A lone pulsar at beam scale: the neutron star (a point of light — it is
 * only ~20 km across), its sweeping beams, and what surrounds it: Vela's
 * Chandra-imaged wind nebula (a bright torus round the spin axis with jets
 * along it), or for a magnetar, its enormous dipole field and the giant
 * flares that make it famous.
 */
export class PulsarObject implements DeepObject {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly blackHoles: BlackHoleInfo[] = [];
  readonly position: Vector3;
  private readonly beams: PulsarBeams;
  private wind: GasBody | null = null;
  private field: LineSegments | null = null;
  private flare: Mesh<SphereGeometry, ShaderMaterial> | null = null;
  private readonly spinAxis: Vector3;

  constructor(readonly def: PulsarDef) {
    const dir = equatorialToScene(def.ra, def.dec);
    this.position = dir.clone().multiplyScalar(def.distPc);
    const frame: Matrix4 = skyFrame(dir, this.position);
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(frame);
    this.group.name = `deepsky-${def.id}`;

    const s = def.spin;
    this.beams = new PulsarBeams(s, s.beamLengthPc, def.magnetar ? [1.0, 0.7, 0.95] : [0.6, 0.78, 1.0], s.beamLengthPc * 0.012);
    this.group.add(this.beams.group);
    const pa = s.positionAngleDeg * DEG;
    const zeta = s.inclinationDeg * DEG;
    this.spinAxis = new Vector3(-Math.sin(pa) * Math.sin(zeta), Math.cos(pa) * Math.sin(zeta), Math.cos(zeta));

    if (def.windNebulaPc) this.addWind(def.windNebulaPc);
    if (def.magnetar) this.addMagnetar(s.beamLengthPc * 0.6);

    const north = new Vector3().setFromMatrixColumn(frame, 1).normalize();
    this.targets.push({
      id: def.id,
      name: def.name,
      fact: def.facts.text,
      facts: def.facts,
      kind: 'pulsar',
      category: def.category,
      position: this.position,
      range: [0, 6000],
      framePc: def.framePc,
      priority: 8,
      viewDir: dir.clone().negate().addScaledVector(north, 0.35).normalize(),
      minPc: def.framePc * 0.05,
      maxDistPc: 4000,
      distPc: def.distPc,
    });
  }

  /** Pulsar wind nebula: equatorial torus + polar jets (Chandra's Vela picture). */
  private addWind(size: number): void {
    this.wind = new GasBody({ model: 'wind', half: [2.3, 2.3, 2.3], unit: size, gain: 0.5, axis: this.spinAxis });
    this.wind.mesh.name = `${this.def.id}-wind`;
    this.group.add(this.wind.mesh);
  }

  /** Magnetar: dipole field lines (r = L sin²θ) round the magnetic axis, and a giant-flare flash. */
  private addMagnetar(L: number): void {
    const pts: number[] = [];
    const lines = 14;
    for (let k = 0; k < lines; k++) {
      const phi = (k / lines) * Math.PI * 2;
      const Lk = L * (0.45 + 0.55 * ((k * 5) % 7) / 6);
      let prev: Vector3 | null = null;
      for (let j = 1; j < 64; j++) {
        const th = (j / 64) * Math.PI;
        const r = Lk * Math.sin(th) ** 2;
        const v = new Vector3(r * Math.sin(th) * Math.cos(phi), r * Math.cos(th), r * Math.sin(th) * Math.sin(phi));
        if (prev) pts.push(prev.x, prev.y, prev.z, v.x, v.y, v.z);
        prev = v;
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
    this.field = new LineSegments(g, new LineBasicMaterial({ color: 0xd88cff, transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending }));
    this.field.frustumCulled = false;
    // Align its axis with the beams' magnetic axis (inside the rotor).
    const tiltHolder = this.beams.group.children.find((c) => c.type === 'Group');
    const rotor = tiltHolder?.children[0];
    const tilt = rotor?.children[0];
    (tilt ?? this.group).add(this.field);

    this.flare = new Mesh(
      new SphereGeometry(1, 48, 32),
      new ShaderMaterial({
        uniforms: { uAlpha: { value: 0 }, uColor: { value: new Color(1.0, 0.75, 1.0) } },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec3 vN; varying vec3 vV;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uAlpha; uniform vec3 uColor;
          varying vec3 vN; varying vec3 vV;
          void main() {
            #include <logdepthbuf_fragment>
            float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
            vec3 c = uColor * uAlpha * (0.15 + rim);
            if (!(max(c.r, max(c.g, c.b)) >= 0.0005)) discard;
            gl_FragColor = vec4(c, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.flare.frustumCulled = false;
    this.group.add(this.flare);
  }

  scaled(): ShaderMaterial[] {
    return [this.beams.glow.material];
  }

  update(ctx: DeepContext): void {
    const dist = ctx.camera.position.distanceTo(this.position);
    this.group.visible = dist < 60;
    if (!this.group.visible) return;
    this.beams.update(ctx.elapsed, ctx.camera);
    this.wind?.update(ctx.camera, 1 - MathUtils.smoothstep(dist, this.def.framePc * 30, this.def.framePc * 90));
    if (this.flare) {
      // Sped up, a giant flare every 14 s: a flash and an expanding shell. (Really one in decades.)
      const clock = ctx.fast ?? ctx.elapsed;
      const t = clock > 0 ? (clock % 14) / 14 : 1;
      const r = this.def.spin.beamLengthPc * (0.05 + 1.6 * t);
      this.flare.scale.setScalar(r);
      this.flare.material.uniforms.uAlpha.value = t < 0.6 ? 2.2 * (1 - t / 0.6) ** 2 : 0;
      this.beams.glow.material.uniforms.uIntensity.value += t < 0.03 ? 60 : 0;
    }
  }
}
