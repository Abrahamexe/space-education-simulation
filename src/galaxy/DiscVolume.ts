import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import vert from '../shaders/galaxy/volume.vert?raw';
import frag from '../shaders/galaxy/volume.frag?raw';
import outFrag from '../shaders/galaxy/volumeOut.frag?raw';
import { DISC_IMAGE_WIDTH_PC } from '../config/galaxy';
import { gpuBudget } from '../core/gpuBudget';
import { galaxyNoise } from './noise';
import { DISC_KPC_GLSL } from './discWave';
import { DISC_WAVE, GAL } from './GalaxyModel';

/** What a frame of the volume may cost, per quality level: resolution (share of the screen's) and steps. */
export interface VolumeQuality {
  scale: number;
  /** Never more pixels than this (high-density screens), in millions. */
  maxMp: number;
  steps: number;
}

/** Sub-pixel shifts that repeat every 8 frames (Halton 2, 3). */
const HALTON = [[0.5, 0.333], [0.25, 0.667], [0.75, 0.111], [0.125, 0.444], [0.625, 0.778], [0.375, 0.222], [0.875, 0.556], [0.0625, 0.889]];

/**
 * The Milky Way seen from outside: a volume of old stars, gas, star-forming regions and dust built on
 * the face-on picture. Marched at reduced resolution into a buffer that accumulates over frames (each
 * takes different samples, last frame's are carried along with the disc), so few steps a frame settle
 * into a clean picture; stars are added at full resolution when it is drawn over the scene.
 */
export class DiscVolume {
  /** Drawn in the galaxy scene, after the background. */
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  quality: VolumeQuality = { scale: 0.6, maxMp: 0.55, steps: 60 };
  /** Fermi bubbles, Smith Cloud, Sagittarius stream: strength (Structures.ts). */
  readonly structures = new Vector3();
  private readonly march: ShaderMaterial;
  readonly scene = new Scene();
  private readonly ortho = new OrthographicCamera();
  private targets: WebGLRenderTarget[] = [];
  private frame = 0;
  private fresh = true;
  private hasPicture = false;
  private hasNoise = false;
  private readonly size = new Vector2();
  private readonly tmp = new Vector3();
  private readonly prev = { cam: new Vector3(), fwd: new Vector3() };

  constructor() {
    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const view = {
      uImg: { value: null as Texture | null },
      uWidth: { value: DISC_IMAGE_WIDTH_PC / 1000 },
      uLod: { value: 0 },
      uCam: { value: new Vector3() },
      uRight: { value: new Vector3() },
      uUp: { value: new Vector3() },
      uFwd: { value: new Vector3() },
    };
    const motion = { uWaveOn: DISC_WAVE.uWaveOn, uWaveT: DISC_WAVE.uWaveT, uTurn: DISC_WAVE.uTurn, uFlowT: DISC_WAVE.uFlowT };
    this.march = new ShaderMaterial({
      vertexShader: vert,
      fragmentShader: DISC_KPC_GLSL + frag,
      uniforms: {
        ...view,
        uN: { value: null },
        uFil: { value: null },
        uJitter: { value: new Vector2() },
        uPix: { value: 0.001 },
        uFrame: { value: 0 },
        uSteps: { value: 64 },
        uStruct: { value: this.structures },
        ...motion,
        uHist: { value: null },
        uKeep: { value: 0 },
        uPrevCam: { value: this.prev.cam },
        uPrevRight: { value: new Vector3() },
        uPrevUp: { value: new Vector3() },
        uPrevFwd: { value: this.prev.fwd },
      },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    const quad = new Mesh(tri, this.march);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.mesh = new Mesh(
      tri,
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: DISC_KPC_GLSL + outFrag,
        uniforms: { ...view, uVol: { value: null }, uPix: { value: 0.001 }, uK: { value: 0 }, uCoarse: { value: 0.7 }, ...motion },
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: SrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'galaxy-volume';
    this.mesh.visible = false;
    this.loadNoise().catch((e) => console.warn('galaxy noise', e));
  }

  /** Picture and noise are in: the volume can show. */
  get ready(): boolean {
    return this.hasPicture && this.hasNoise;
  }

  private async loadNoise(): Promise<void> {
    const n = await galaxyNoise();
    this.march.uniforms.uN.value = n.smooth;
    this.march.uniforms.uFil.value = n.threads;
    this.hasNoise = true;
    this.fresh = true;
  }

  setPicture(tex: Texture): void {
    const u = this.march.uniforms;
    u.uImg.value = tex;
    const w = (tex.image as { width?: number } | null)?.width ?? 4096;
    u.uLod.value = Math.log2(w / 4096);
    this.hasPicture = true;
    this.fresh = true;
  }

  /** Scene direction → picture frame (right, up, north). */
  private toDisc(v: Vector3, out: Vector3): Vector3 {
    return out.set(-v.dot(GAL.ys), -v.dot(GAL.xs), v.dot(GAL.n));
  }

  /** March this frame (before the scene is drawn). k: 0..1 how much of the disc shows. */
  render(renderer: WebGLRenderer, camera: PerspectiveCamera, k: number): void {
    const on = k > 0.001 && this.ready;
    this.mesh.visible = on;
    if (!on) {
      this.fresh = true;
      return;
    }
    renderer.getDrawingBufferSize(this.size);
    const s0 = Math.min(this.quality.scale, Math.sqrt((this.quality.maxMp * 1e6) / Math.max(1, this.size.x * this.size.y))) * gpuBudget.detail;
    const w = Math.max(64, Math.round(this.size.x * s0));
    const h = Math.max(64, Math.round(this.size.y * s0));
    if (!this.targets.length) {
      this.targets = [0, 1].map(() => new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }));
      this.fresh = true;
    }
    const u = this.march.uniforms;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const e = camera.matrixWorld.elements;
    const fwd = u.uFwd.value as Vector3;
    const right = u.uRight.value as Vector3;
    const up = u.uUp.value as Vector3;
    const cam = u.uCam.value as Vector3;
    // Last frame's view, for the reprojection.
    this.prev.cam.copy(cam);
    this.prev.fwd.copy(fwd);
    (u.uPrevRight.value as Vector3).copy(right).divideScalar(Math.max(right.lengthSq(), 1e-9));
    (u.uPrevUp.value as Vector3).copy(up).divideScalar(Math.max(up.lengthSq(), 1e-9));
    this.toDisc(this.tmp.set(e[0], e[1], e[2]), right).multiplyScalar(tan * camera.aspect);
    this.toDisc(this.tmp.set(e[4], e[5], e[6]), up).multiplyScalar(tan);
    this.toDisc(this.tmp.set(-e[8], -e[9], -e[10]), fwd);
    this.toDisc(this.tmp.copy(camera.position).sub(GAL.centre).multiplyScalar(0.001), cam);

    const moved = this.prev.cam.distanceTo(cam) / Math.max(cam.length(), 0.5) + this.prev.fwd.distanceTo(fwd);
    // Still: average many frames (nearly as many while the disc only turns). Moving: follow quickly, so nothing smears.
    u.uKeep.value = this.fresh ? 0 : moved > 0.25 ? 0 : moved > 0.004 ? 0.86 : moved > 1e-5 ? 0.92 : 0.94;
    this.fresh = false;
    this.frame++;
    const s = HALTON[this.frame % 8];
    (u.uJitter.value as Vector2).set(((s[0] - 0.5) * 2) / w, ((s[1] - 0.5) * 2) / h);
    u.uFrame.value = this.frame;
    u.uSteps.value = this.quality.steps;
    u.uPix.value = (2 * tan) / h;
    // A new size: the buffer to draw into takes it now, the other one, still the old size, carries the picture over.
    const to = this.targets[this.frame % 2];
    if (to.width !== w || to.height !== h) to.setSize(w, h);
    u.uHist.value = this.targets[(this.frame + 1) % 2].texture;
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(to);
    renderer.render(this.scene, this.ortho);
    renderer.setRenderTarget(old);

    const o = this.mesh.material.uniforms;
    o.uVol.value = to.texture;
    o.uPix.value = (2 * tan) / this.size.y;
    o.uK.value = k;
    o.uCoarse.value = Math.log2(this.size.y / h);
  }
}
