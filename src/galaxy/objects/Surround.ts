import {
  BackSide,
  BoxGeometry,
  CustomBlending,
  DataTexture,
  DataUtils,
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
import { Random } from '../../utils/random';
import { galaxyNoise } from '../noise';
import { makePoints } from '../GalaxyModel';
import type { StarPoints } from './common';

/** How much gas and dust is drawn round a picture, and how many stars. */
export interface SurroundSpec {
  gas: number;
  dust: number;
  stars: number;
}

const GRID = 48;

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
  /** Half size of the box in the picture's units. */
  private readonly half: Vector3;

  /**
   * px: the picture at N×N (sRGB, rows top-down); W, H its size; mid its centre (all local units).
   */
  constructor(px: Uint8ClampedArray, N: number, W: number, H: number, seed: number, spec: SurroundSpec, edge: Texture) {
    // Shaped like the picture, 1.6 widths out.
    const k = Math.max(W, H);
    this.half = new Vector3(1.55 * k, 1.35 * k, 0.66 * k);
    const h = this.half.clone().divideScalar(k);
    this.box = new Mesh(
      new BoxGeometry(2 * h.x, 2 * h.y, 2 * h.z),
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          uN: { value: null },
          uFil: { value: null },
          uTint: { value: tintMap(px, N, W / k, H / k, h) },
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
    this.group.add(this.box);

    // Stars of the disc around it: many faint, few bright; none crowding the picture's middle.
    const rnd = new Random(seed || 1);
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    for (let i = 0; i < spec.stars; i++) {
      const x = (rnd.next() * 2 - 1) * 4.2;
      const y = (rnd.next() * 2 - 1) * 3;
      const z = (rnd.next() * 2 - 1) * 3;
      const b = rnd.next() ** 14 * 2.2 + 0.03 + 0.09 * rnd.next() ** 2;
      if (Math.abs(x) < 0.38 * (W / k) && Math.abs(y) < 0.38 * (H / k) && z > -0.2 && b < 0.5) continue;
      pos.push(x * k, y * k, z * k);
      const t = rnd.next();
      const c = t < 0.35 ? [1, 0.74, 0.5] : t < 0.7 ? [1, 0.95, 0.88] : [0.62, 0.78, 1];
      const g = Math.min(1, 0.25 + b * 2.2);
      col.push(c[0] * g, c[1] * g, c[2] * g);
      size.push(k * (0.0014 + 0.0042 * Math.min(1, b)));
    }
    this.stars = makePoints(pos, col, size, { brightness: 1, nearFade: k * 0.05, minPx: 1, maxPx: 4 });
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

/** The colours of the picture's light carried outwards over the box (inverse-distance mean, brighter parts count more). */
function tintMap(px: Uint8ClampedArray, N: number, w: number, h: number, half: Vector3): DataTexture {
  const G = 24;
  const lin = (v: number) => (v / 255) ** 2.2;
  const low = new Float32Array(G * G * 4);
  const cell = N / G;
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      const o = (j * G + i) * 4;
      let n = 0;
      for (let y = Math.floor(j * cell); y < Math.floor((j + 1) * cell); y += 2) {
        for (let x = Math.floor(i * cell); x < Math.floor((i + 1) * cell); x += 2) {
          const k = (y * N + x) * 4;
          for (let c = 0; c < 3; c++) low[o + c] += lin(px[k + c]);
          n++;
        }
      }
      for (let c = 0; c < 3; c++) low[o + c] /= n || 1;
      low[o + 3] = 0.0015 + low[o] * 1.4 + low[o + 1] * 0.4 + low[o + 2] * 0.5;
    }
  }
  const data = new Uint16Array(GRID * GRID * 4);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const X = ((i + 0.5) / GRID) * 2 * half.x - half.x;
      const Y = ((j + 0.5) / GRID) * 2 * half.y - half.y;
      let sw = 0;
      // How bright the picture is right here: beside a dark cloud the dark goes on, beside glowing gas the glow.
      let near = 0;
      let nw = 0;
      const c = [0, 0, 0];
      for (let b = 0; b < G; b++) {
        for (let a = 0; a < G; a++) {
          const o = (b * G + a) * 4;
          const dx = ((a + 0.5) / G - 0.5) * w - X;
          const dy = (0.5 - (b + 0.5) / G) * h - Y;
          const k = low[o + 3] / (dx * dx + dy * dy + 0.004) ** 1.6;
          sw += k;
          const m = 1 / (dx * dx + dy * dy + 0.003) ** 2.4;
          nw += m;
          near += m * low[o + 3];
          for (let q = 0; q < 3; q++) c[q] += k * low[o + q];
        }
      }
      const o = (j * GRID + i) * 4;
      const lum = 0.0015 + (c[0] * 1.4 + c[1] * 0.4 + c[2] * 0.5) / sw;
      const level = 0.12 + 1.25 * Math.min(1.2, near / nw / lum);
      for (let q = 0; q < 3; q++) c[q] *= level;
      for (let q = 0; q < 3; q++) data[o + q] = DataUtils.toHalfFloat(c[q] / sw);
      data[o + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const t = new DataTexture(data, GRID, GRID, RGBAFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
