import { AddEquation, BackSide, CustomBlending, Group, MathUtils, Matrix3, Matrix4, Mesh, OneFactor, ShaderMaterial, SphereGeometry, SrcAlphaFactor, Vector3, type PerspectiveCamera } from 'three';
import vert from '../../shaders/deepsky/stellarbody.vert?raw';
import frag from '../../shaders/deepsky/stellarbody.frag?raw';
import type { StellarDef } from '../../config/extragalactic';
import type { Random } from '../../utils/random';
import { DEG } from './common';
import { StarDots } from './StarDots';

const sphere = new SphereGeometry(1.03, 40, 24);

/** The effective radius holds half the light; the body is drawn out to this many of them. */
const REACH = 3.6;

/**
 * An elliptical galaxy from its measured size, flattening and tilt: the smooth light of old stars, its
 * brightest globular clusters, and a dusty disc where it has one. Estimated: the depth along the line of
 * sight, and where each cluster and dust cloud stands. In the sky frame (x west, y north, z towards us).
 */
export class StellarBody {
  readonly group = new Group();
  readonly radius: number;
  private readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly clusters: StarDots;
  private readonly inverse = new Matrix4();

  constructor(d: StellarDef, rnd: Random) {
    this.radius = d.rePc * REACH;
    // Position angles run from north through east (−x).
    const major = (90 + d.paDeg) * DEG;
    const uniforms: ShaderMaterial['uniforms'] = {
      uCam: { value: new Vector3() },
      uTint: { value: new Vector3(...d.color) },
      uK: { value: d.brightness },
      uFade: { value: 1 },
      uSteps: { value: 72 },
      uRe: { value: 1 / REACH },
      uShape: { value: new Vector3(Math.cos(major), Math.sin(major), d.axisRatio) },
    };
    if (d.dust) {
      const a = (90 + d.dust.paDeg) * DEG;
      const i = d.dust.incDeg * DEG;
      const m = new Vector3(Math.cos(a), Math.sin(a), 0);
      const n = new Vector3(-Math.sin(a) * Math.sin(i), Math.cos(a) * Math.sin(i), Math.cos(i));
      const q = new Vector3().crossVectors(n, m);
      uniforms.uDisc = { value: new Matrix3().set(m.x, m.y, m.z, q.x, q.y, q.z, n.x, n.y, n.z) };
      uniforms.uDustR = { value: d.dust.radiusPc / this.radius };
    }
    this.mesh = new Mesh(
      sphere,
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        defines: d.dust ? { DUST: '' } : {},
        transparent: true,
        depthWrite: false,
        side: BackSide,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: SrcAlphaFactor,
      }),
    );
    this.mesh.scale.setScalar(this.radius);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2.85;

    const list: number[][] = [];
    while (list.length < d.clusters) {
      const r = (d.rePc * 1.2) / Math.sqrt(Math.max(rnd.next(), 1e-6) ** (-2 / 3) - 1);
      if (r > this.radius * 2.2) continue;
      const z = rnd.range(-1, 1);
      const a = rnd.next() * Math.PI * 2;
      const s = Math.sqrt(1 - z * z);
      // Two families: metal-rich red ones and metal-poor blue ones.
      const c = rnd.next() < 0.5 ? [1, 0.8, 0.55] : [0.82, 0.88, 1];
      list.push([r * s * Math.cos(a), r * s * Math.sin(a), r * z, ...c, 0.02 + 0.24 * rnd.next() ** 4]);
    }
    this.clusters = new StarDots(list, 12, this.radius * 2);
    this.group.add(this.mesh, this.clusters.points);
  }

  get materials(): ShaderMaterial[] {
    return [this.clusters.points.material];
  }

  /** `amount`: how far the body stands in for the photograph (0..1); `dist`: camera to centre (pc). */
  update(camera: PerspectiveCamera, dist: number, amount: number): void {
    // Seen from beside the black hole the whole galaxy is a haze round everything: it gives way.
    const fade = amount * MathUtils.smoothstep(dist, this.radius * 0.004, this.radius * 0.12);
    const u = this.mesh.material.uniforms;
    u.uFade.value = fade;
    this.mesh.visible = fade > 0.003;
    const px = (this.radius / Math.max(dist, 1e-9)) * (window.innerHeight / Math.tan(MathUtils.degToRad(camera.fov) / 2));
    u.uSteps.value = MathUtils.clamp(px / 6, 20, 72);
    this.mesh.updateWorldMatrix(true, false);
    (u.uCam.value as Vector3).copy(camera.position).applyMatrix4(this.inverse.copy(this.mesh.matrixWorld).invert());
    this.clusters.update(camera, 0.65 * Math.max(amount, 0.4) * MathUtils.smoothstep(dist, this.radius * 0.004, this.radius * 0.12));
  }
}
