import { Color, MathUtils, Mesh, ShaderMaterial, SphereGeometry, Vector3, Vector4 } from 'three';
import type { Interior, LayerKind } from '../config/interiors';
import frag from '../shaders/planet/interior.frag?raw';

const MAX = 6;
/** Half the angle of the piece taken out (deg). */
const HALF = 56;
/** Seconds it takes to open. */
const OPEN_S = 1.6;
/** Streaks and grain of each material. */
const LOOK: Record<LayerKind, [number, number]> = { rock: [0, 1], ice: [0.1, 0.45], liquid: [0.75, 0.1], metal: [0.12, 0.55], gas: [0.5, 0] };

/** Uniforms every shell of a planet shares, by which it leaves out the piece that is taken away. */
export interface CutUniforms extends Record<string, { value: unknown }> {
  uCut: { value: number };
  uCutA: { value: Vector3 };
  uCutB: { value: Vector3 };
}

export const cutUniforms = (): CutUniforms => ({ uCut: { value: 0 }, uCutA: { value: new Vector3() }, uCutB: { value: new Vector3() } });

/**
 * A planet opened like a fruit: a wedge about its axis is left out of its surface (CutUniforms) and its layers
 * are drawn on the faces, at their true thickness. The wedge does not turn with the planet.
 */
export class InteriorCut {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private azimuth = 0;
  private half = 0;
  private want = 0;

  constructor(readonly def: Interior, readonly cut: CutUniforms) {
    const top = def.layers[0].r;
    const pad = <T>(f: (i: number) => T, rest: () => T) => Array.from({ length: MAX }, (_, i) => (i < def.layers.length ? f(i) : rest()));
    this.mesh = new Mesh(
      new SphereGeometry(1, 128, 64),
      new ShaderMaterial({
        vertexShader: `
varying vec3 vLocal;
varying float vW;
void main() {
  vLocal = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vW = gl_Position.w;
}`,
        fragmentShader: frag,
        uniforms: {
          ...this.cut,
          uCamLocal: { value: new Vector3() },
          uCount: { value: def.layers.length },
          uR: { value: pad((i) => def.layers[i].r / top, () => 0) },
          uColor: { value: pad((i) => new Color(def.layers[i].color), () => new Color()) },
          uLook: { value: pad((i) => { const l = def.layers[i]; return new Vector4(l.hot ?? 0, l.soft ? 1 : 0, ...LOOK[l.kind]); }, () => new Vector4()) },
          uPick: { value: -1 },
        },
      }),
    );
    this.mesh.name = 'interior';
    this.mesh.frustumCulled = false;
  }

  /** Opens towards a direction (the planet's own, unspun space). */
  open(towards: Vector3): void {
    this.azimuth = Math.atan2(towards.z, towards.x);
    this.want = 1;
  }

  close(): void {
    this.want = 0;
  }

  /** The list points at a layer: the others dim. */
  set pick(i: number) {
    this.mesh.material.uniforms.uPick.value = i;
  }

  get isOpen(): boolean {
    return this.want > 0 || this.half > 0;
  }

  /** The place of a layer's middle on the face on the viewer's right or left, `y` radii up the axis if it reaches so far (unspun). */
  place(layer: number, y: number, side: 1 | -1, out: Vector3): Vector3 {
    const { layers } = this.def;
    const r = (layers[layer].r + (layers[layer + 1]?.r ?? 0)) / 2 / layers[0].r;
    const az = this.azimuth + side * MathUtils.degToRad(HALF);
    const s = MathUtils.clamp(y / r, -0.88, 0.88);
    const c = Math.sqrt(1 - s * s);
    return out.set(Math.cos(az) * c, s, Math.sin(az) * c).multiplyScalar(r);
  }

  update(dt: number, camera: Vector3): void {
    this.half = MathUtils.clamp(this.half + ((this.want ? 1 : -1.6) * dt) / OPEN_S, 0, 1);
    const e = MathUtils.degToRad(HALF) * this.half * this.half * (3 - 2 * this.half);
    this.cut.uCut.value = this.half > 0.001 ? 1 : 0;
    // Normals of the two faces, pointing into the piece taken out.
    const [a, b] = [this.azimuth + e, this.azimuth - e];
    this.cut.uCutA.value.set(Math.sin(a), 0, -Math.cos(a));
    this.cut.uCutB.value.set(-Math.sin(b), 0, Math.cos(b));
    (this.mesh.material.uniforms.uCamLocal.value as Vector3).copy(this.mesh.worldToLocal(camera));
    this.mesh.visible = this.half > 0.001;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
