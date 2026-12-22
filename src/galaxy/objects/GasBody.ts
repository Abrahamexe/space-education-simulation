import { BackSide, BoxGeometry, CustomBlending, MathUtils, Matrix4, Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor, Vector3, Vector4, ZeroFactor, type PerspectiveCamera } from 'three';
import vert from '../../shaders/deepsky/surround.vert?raw';
import frag from '../../shaders/deepsky/gasbody.frag?raw';
import gasNoise from '../../shaders/deepsky/gasnoise.glsl?raw';
import { galaxyNoise } from '../noise';
import { LowRes } from '../../core/LowRes';
import { PhotoVolume } from './PhotoVolume';

/** The shapes gasbody.frag knows, by its MODEL number. */
const MODELS = { bubble: 1, clouds: 2, ring: 3, stream: 4, dwarf: 5, arches: 6, reflection: 7, wind: 8, remnant: 9, ionised: 10, planetary: 11 } as const;

export interface GasBodyOptions {
  model: keyof typeof MODELS;
  /** Half size of its box, in units of `unit`. */
  half: readonly [number, number, number];
  /** One unit of the shape (pc). */
  unit: number;
  gain?: number;
  /** Spine of a chain or stream, or the stars that light it (w: how much), in units. */
  points?: readonly Vector4[];
  /** Spin axis of a wind; for the arches, a shift of their noise. */
  axis?: Vector3;
  /** Numbers of the shape (remnant, ionised, planetary; see gasbody.frag) and a shift of its noise. */
  form?: Vector4;
  seed?: Vector3;
}

/**
 * Gas or dust with no photograph to build it from (PhotoVolume does those), as a ray-marched body:
 * the walls of a bubble, a chain of clouds, a stream. Where it is and how large comes from the papers
 * cited where it is made; its fine structure is noise.
 */
export class GasBody {
  readonly mesh: Mesh<BoxGeometry, ShaderMaterial>;
  private ready = false;
  private readonly inv = new Matrix4();
  private readonly size: number;

  constructor(o: GasBodyOptions) {
    this.size = 2 * Math.max(...o.half) * o.unit;
    this.mesh = new Mesh(
      new BoxGeometry(2 * o.half[0], 2 * o.half[1], 2 * o.half[2]),
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: gasNoise + frag,
        defines: { MODEL: MODELS[o.model], ...(o.points ? { POINTS: o.points.length } : {}) },
        uniforms: {
          uN: { value: null },
          uFil: { value: null },
          uCamObj: { value: new Vector3() },
          uHalf: { value: new Vector3(...o.half) },
          uSteps: { value: 64 },
          uGain: { value: o.gain ?? 1 },
          uFade: { value: 0 },
          uAxis: { value: o.axis ?? new Vector3(0, 0, 1) },
          uForm: { value: o.form ?? new Vector4() },
          uSeed: { value: o.seed ?? new Vector3() },
          ...(o.points ? { uP: { value: o.points } } : {}),
        },
        side: BackSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: SrcAlphaFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      }),
    );
    this.mesh.scale.setScalar(o.unit);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2.95;
    this.mesh.visible = false;
    // The nebulae of the catalogue are looked at up close; the rest is a backdrop of thin gas.
    LowRes.apply(this.mesh, MODELS[o.model] >= 9 ? 1.4 : o.model === 'stream' || o.model === 'dwarf' ? 0.7 : 1);
    galaxyNoise()
      .then((n) => {
        this.mesh.material.uniforms.uN.value = n.smooth;
        this.mesh.material.uniforms.uFil.value = n.threads;
        this.ready = true;
      })
      .catch(() => undefined);
  }

  /** Stand it on three unit axes at `at` (its parent's frame). */
  place(at: Vector3, x: Vector3, y: Vector3, z: Vector3): this {
    this.mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
    this.mesh.position.copy(at);
    return this;
  }

  update(camera: PerspectiveCamera, amount: number): void {
    this.mesh.visible = this.ready && amount > 0.004;
    if (!this.mesh.visible) return;
    this.mesh.updateWorldMatrix(true, false);
    const cam = this.mesh.material.uniforms.uCamObj.value as Vector3;
    cam.setFromMatrixPosition(this.mesh.matrixWorld);
    const share = this.size / Math.max(cam.distanceTo(camera.position), 1e-12) / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2));
    cam.copy(camera.position).applyMatrix4(this.inv.copy(this.mesh.matrixWorld).invert());
    const u = this.mesh.material.uniforms;
    u.uFade.value = Math.min(1, amount);
    // Filling the view, every pixel pays for each step; a faint one in the background needs fewer.
    u.uSteps.value = Math.round(PhotoVolume.steps * MathUtils.lerp(2.2, 1.4, MathUtils.smoothstep(share, 0.5, 1.6)) * MathUtils.lerp(0.45, 1, MathUtils.smoothstep(amount, 0.1, 0.6)));
  }
}
