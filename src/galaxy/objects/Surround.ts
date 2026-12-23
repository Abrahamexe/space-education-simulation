import {
  BackSide,
  BoxGeometry,
  CustomBlending,
  DataTexture,
  Group,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  RGBAFormat,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import vert from '../../shaders/deepsky/surround.vert?raw';
import frag from '../../shaders/deepsky/surround.frag?raw';
import { LowRes } from '../../core/LowRes';
import { galaxyNoise } from '../noise';
import { makePoints } from '../GalaxyModel';
import type { StarPoints } from './common';
import { SURROUND_GRID, SURROUND_HALF, type SurroundData } from './surroundData';

/** How much gas and dust is drawn round a picture, and how many stars. */
export interface SurroundSpec {
  gas: number;
  dust: number;
  stars: number;
}

/**
 * What surrounds a nebula's photograph: gas in the colours of its own rim, dust, and the stars of the
 * disc it lies in, in front as well as behind, so the picture does not end at its edge. Modelled, not
 * observed (the card says so); the photograph itself is not touched.
 */
export class Surround {
  readonly group = new Group();
  readonly stars: StarPoints;
  private readonly box: Mesh<BoxGeometry, ShaderMaterial>;
  private ready = false;
  private readonly inv = new Matrix4();

  /**
   * from: its colours and stars (surroundData.ts); W, H: the picture's size (local units).
   */
  constructor(from: SurroundData, W: number, H: number, seed: number, spec: SurroundSpec, edge: Texture) {
    // Shaped like the picture, 1.6 widths out.
    const k = Math.max(W, H);
    const h = new Vector3(...SURROUND_HALF);
    const tint = new DataTexture(from.tint, SURROUND_GRID, SURROUND_GRID, RGBAFormat, HalfFloatType);
    tint.minFilter = tint.magFilter = LinearFilter;
    tint.needsUpdate = true;
    this.box = new Mesh(
      new BoxGeometry(2 * h.x, 2 * h.y, 2 * h.z),
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          uN: { value: null },
          uFil: { value: null },
          uTint: { value: tint },
          uEdge: { value: edge },
          uCamObj: { value: new Vector3() },
          uHalf: { value: h },
          uWH: { value: new Vector2(W / k, H / k) },
          uMid: { value: new Vector2(0, 0) },
          uGas: { value: spec.gas },
          uDust: { value: spec.dust },
          uFade: { value: 0 },
          uSeed: { value: new Vector3((seed % 97) / 97, (seed % 61) / 61, (seed % 43) / 43) },
          uSteps: { value: 26 },
        },
        side: BackSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: SrcAlphaFactor,
      }),
    );
    this.box.scale.setScalar(k);
    this.box.frustumCulled = false;
    this.box.renderOrder = 2.95;
    this.box.visible = false;
    LowRes.apply(this.box, 1, true);
    this.group.add(this.box);

    this.stars = makePoints(from.pos, from.col, from.size, { brightness: 1, nearFade: k * 0.05, minPx: 1, maxPx: 4 });
    this.stars.renderOrder = 2.8;
    this.stars.visible = false;
    this.group.add(this.stars);

    galaxyNoise()
      .then((n) => {
        this.box.material.uniforms.uN.value = n.smooth;
        this.box.material.uniforms.uFil.value = n.threads;
        this.ready = true;
      })
      .catch(() => undefined);
  }

  /** fade: 0..1; dist: camera to the picture (local units); px: the picture's width on screen. */
  update(camera: PerspectiveCamera, fade: number, px: number): void {
    // A picture a few pixels wide has no surroundings to see.
    const k = fade * Math.min(1, Math.max(0, (px - 14) / 50));
    // Filling the view, every pixel pays for each step: fewer of them.
    this.box.material.uniforms.uSteps.value = Math.round(26 - 9 * Math.min(1, Math.max(0, (px - 450) / 1050)));
    this.stars.visible = k > 0.01;
    this.stars.material.uniforms.uBrightness.value = k;
    this.box.visible = this.ready && k > 0.004;
    if (!this.box.visible) return;
    const u = this.box.material.uniforms;
    u.uFade.value = k;
    this.box.updateWorldMatrix(true, false);
    (u.uCamObj.value as Vector3).copy(camera.position).applyMatrix4(this.inv.copy(this.box.matrixWorld).invert());
  }
}
