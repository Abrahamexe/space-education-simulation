import {
  BackSide,
  BoxGeometry,
  CustomBlending,
  MathUtils,
  Matrix4,
  Mesh,
  OneFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import vert from '../../shaders/deepsky/surround.vert?raw';
import frag from '../../shaders/deepsky/photovolume.frag?raw';
import type { DepthSpec, NebulaDef } from '../../config/deepsky';
import { galaxyNoise } from '../noise';
import { DEG } from './common';
import { bodyOf } from './photoBody';

/** The picture's shared uniforms the volume reads (SlicedNebula). */
interface Shared {
  uMap: { value: Texture | null };
  uDepth: { value: Texture | null };
  uEdge: { value: Texture | null };
  uSky: { value: Vector3 };
}

/**
 * A nebula or galaxy as a solid body for the sides its photograph does not show: seen from the Sun's
 * side the photograph stands, and as the camera leaves that line this takes over (SlicedNebula). A
 * volume ray-marched in the picture's frame, made of its own colours and structure model.
 */
export class PhotoVolume {
  /** Steps along each line of sight (quality preset). */
  static steps = 72;
  readonly mesh: Mesh<BoxGeometry, ShaderMaterial>;
  private noise = false;
  private readonly inv = new Matrix4();

  /** `lens`: dims inside the X-ray lens (the Local Group scene). */
  constructor(def: Pick<NebulaDef, 'id' | 'depth' | 'category' | 'aspect' | 'distPc'>, W: number, anchor: readonly [number, number], zRange: number, shared: Shared, lens = false) {
    const b = bodyOf(def.depth, def.category === 'galaxy', zRange, def.aspect)!;
    const d: DepthSpec = def.depth;
    const major = 'majorDeg' in d ? d.majorDeg * DEG : 0;
    const inc = d.model === 'disc' ? d.incDeg * DEG : 0;
    const seed = def.id.length * 7919 + Math.round(def.distPc);
    this.mesh = new Mesh(
      new BoxGeometry(2 * b.half[0], 2 * b.half[1], 2 * b.half[2]),
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        defines: { MODEL: b.model, MID: b.model === 0 ? '0.0' : '1.0', ...(lens ? { LENS: '' } : {}) },
        uniforms: {
          uMap: shared.uMap,
          uDepth: shared.uDepth,
          uEdge: shared.uEdge,
          uSky: shared.uSky,
          uN: { value: null },
          uFil: { value: null },
          uCamObj: { value: new Vector3() },
          uHalf: { value: new Vector3(...b.half) },
          uAnchor: { value: new Vector2(...anchor) },
          uAspect: { value: def.aspect },
          uZRange: { value: zRange },
          uLod: { value: 0 },
          ...(lens ? { uLens: { value: new Vector3() }, uLensOn: { value: 0 } } : {}),
          uGain: { value: 1 },
          uFade: { value: 0 },
          uSteps: { value: PhotoVolume.steps },
          uSeed: { value: new Vector3((seed % 97) / 97, (seed % 61) / 61, (seed % 43) / 43) },
          uFat: { value: b.fat },
          uThread: { value: b.thread },
          uDust: { value: b.dust },
          uDisc: { value: new Vector4(Math.cos(major), Math.sin(major), Math.sin(inc), Math.cos(inc)) },
          uBody: { value: new Vector2(...b.body) },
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
    // The gas model's ellipsoid is centred on the picture, the galaxies' on their nucleus.
    if (b.model !== 0) this.mesh.geometry.translate(anchor[0], anchor[1], 0);
    this.mesh.scale.setScalar(W);
    this.mesh.frustumCulled = false;
    // Small ones after large ones: what lies within a cloud is drawn over it.
    this.mesh.renderOrder = 2.98 + 0.01 * (1 - Math.min(1, Math.log10(Math.max(W, 1)) / 6));
    this.mesh.visible = false;
    galaxyNoise()
      .then((n) => {
        this.mesh.material.uniforms.uN.value = n.smooth;
        this.mesh.material.uniforms.uFil.value = n.threads;
        this.noise = true;
      })
      .catch(() => undefined);
  }

  get ready(): boolean {
    return this.noise;
  }

  /** `px`: its width on screen; filling the view it takes fewer steps (every pixel pays for each). */
  update(camera: PerspectiveCamera, amount: number, gain: number, px: number): void {
    this.mesh.visible = this.noise && amount > 0.004;
    if (!this.mesh.visible) return;
    const u = this.mesh.material.uniforms;
    u.uFade.value = amount;
    u.uGain.value = gain;
    // Few pixels wide it can afford more of them, and needs them: there is no detail to hide the grain.
    const small = 1 - MathUtils.smoothstep(px, 120, 400);
    u.uSteps.value = Math.min(128, Math.round(PhotoVolume.steps * MathUtils.lerp(1, 0.62, MathUtils.smoothstep(px, 450, 1500)) * (1 + 0.5 * small)));
    this.mesh.updateWorldMatrix(true, false);
    (u.uCamObj.value as Vector3).copy(camera.position).applyMatrix4(this.inv.copy(this.mesh.matrixWorld).invert());
  }
}
