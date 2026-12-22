import {
  BackSide,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  BoxGeometry,
  CustomBlending,
  MathUtils,
  Matrix4,
  Mesh,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  ZeroFactor,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import vert from '../../shaders/deepsky/surround.vert?raw';
import frag from '../../shaders/deepsky/photovolume.frag?raw';
import faceVert from '../../shaders/deepsky/discface.vert?raw';
import faceFrag from '../../shaders/deepsky/discface.frag?raw';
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

/** Texels across a disc's face-on map. */
const FACE_SIZE = 1024;
const flatCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** A disc galaxy's face-on map (discface.frag), worked out again whenever a sharper photograph arrives. */
class DiscFace {
  private readonly target: WebGLRenderTarget;
  /** Hidden in the scene, so that its shader is compiled along with the volume's. */
  readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private from: Texture | null = null;

  constructor(uniforms: ShaderMaterial['uniforms'], edge: boolean, size: number) {
    this.target = new WebGLRenderTarget(size, size, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    const { uN, uFil, uMap, uSky, uAnchor, uAspect, uSeed, uDisc, uBody, uSpan } = uniforms;
    this.quad = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: faceVert,
        fragmentShader: faceFrag,
        defines: edge ? { EDGE: '' } : {},
        uniforms: { uN, uFil, uMap, uSky, uAnchor, uAspect, uSeed, uDisc, uBody, uSpan },
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      }),
    );
    this.quad.frustumCulled = false;
    this.quad.visible = false;
  }

  get texture(): Texture {
    return this.target.texture;
  }

  /** Called as the volume is about to be drawn. */
  sync(renderer: WebGLRenderer): void {
    const map = this.quad.material.uniforms.uMap.value as Texture | null;
    if (!map || map === this.from) return;
    this.from = map;
    const target = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    this.quad.visible = true;
    renderer.render(this.quad, flatCamera);
    this.quad.visible = false;
    renderer.setRenderTarget(target);
    renderer.autoClear = auto;
  }

  dispose(): void {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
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
  private readonly face: DiscFace | null = null;

  /** `lens`: dims inside the X-ray lens (the Local Group scene). */
  constructor(def: Pick<NebulaDef, 'id' | 'depth' | 'category' | 'aspect' | 'distPc'>, W: number, anchor: readonly [number, number], zRange: number, shared: Shared, lens = false, faceSize = FACE_SIZE) {
    const b = bodyOf(def.depth, def.category === 'galaxy', zRange, def.aspect)!;
    const d: DepthSpec = def.depth;
    const major = 'majorDeg' in d ? (d.majorDeg ?? 0) * DEG : 0;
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
          uDisc: { value: new Vector4(Math.cos(major), Math.sin(major), Math.sin(inc), d.model === 'ellipsoid' ? (d.axisRatio ?? 1) : Math.cos(inc)) },
          uBody: { value: new Vector2(...b.body) },
          uFace: { value: null },
          uSpan: { value: b.body[1] * (b.model === 2 ? 1.27 : 1.05) },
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
    if (b.model === 1 || b.model === 2) {
      const face = new DiscFace(this.mesh.material.uniforms, b.model === 2, faceSize);
      this.face = face;
      this.mesh.material.uniforms.uFace.value = face.texture;
      this.mesh.add(face.quad);
      this.mesh.onBeforeRender = (renderer) => face.sync(renderer);
    }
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

  dispose(): void {
    this.face?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
