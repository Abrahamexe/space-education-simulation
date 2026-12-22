import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, AddEquation, OneFactor, Points, ShaderMaterial, Vector2, Vector4, type WebGLRenderer } from 'three';
import starVert from '../../../shaders/darkmatter/particle.vert?raw';
import starFrag from '../../../shaders/darkmatter/particle.frag?raw';
import fieldVert from '../../../shaders/darkmatter/field.vert?raw';
import fieldFrag from '../../../shaders/darkmatter/field.frag?raw';
import { FIELD_LAYER, fieldPass } from './MatterField';
import { columnScale, spacingOf } from './smoothing';

export type ParticleKind = 'dm' | 'gas' | 'star';

const SIZE = new Vector2();

/** Pixels per (world unit / depth) for whatever is being drawn into: the screen or a smaller map. */
export function pointScale(renderer: WebGLRenderer, fov: number): number {
  const h = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(SIZE).y;
  return h / (2 * Math.tan((fov * Math.PI) / 360));
}

export interface LayerOptions {
  count: number;
  kind: ParticleKind;
  /** Scene units per data unit, e.g. 0.1 to draw kpc data at 10 kpc per unit. */
  scale?: number;
  /** Dark matter, gas, starlight: brightness of the smooth field (1: a typical column is mid-bright). */
  gain?: number;
  /** Cloud radius in particle spacings. */
  smooth?: number;
  /** Gas without temperatures: 0 icy, 0.5 violet, 1 orange. */
  tone?: number;
  /** Stars and galaxies: also drawn as points of this colour, size (data units × scale) and brightness. */
  color?: Color | string;
  size?: number;
  opacity?: number;
  maxPx?: number;
}

/**
 * One population of particles. Dark matter and gas are drawn as a smooth field (MatterField); stars
 * and galaxies as fine points, with `gain` > 0 also as the smooth light of the many unseen ones.
 * Positions come as two frames (xyz triplets) blended on the GPU with `uMix`, so sparse simulation
 * frames play smoothly.
 */
export class ParticleLayer {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly geometry = new BufferGeometry();
  private readonly materials: ShaderMaterial[] = [];
  private readonly last = new Map<string, Float32Array>();
  private readonly n: number;
  private readonly field: ShaderMaterial | null = null;
  private readonly opacity: number;
  private scaled = false;
  private light = 1;
  private spread = 1;
  private weight = 1;
  private readonly gain: number;
  private readonly smooth: number;

  constructor(opts: LayerOptions) {
    const n = (this.n = opts.count);
    const star = opts.kind === 'star';
    this.gain = opts.gain ?? (star ? 0 : 1);
    this.smooth = opts.smooth ?? (star ? 2.2 : 3.2);
    this.opacity = opts.opacity ?? 1;
    for (const [name, size, fill] of [['position', 3, 0], ['positionB', 3, 0], ['rhoA', 1, 1], ['rhoB', 1, 1], ['tA', 1, 4], ['tB', 1, 4], ['hA', 1, 1], ['hB', 1, 1]] as const)
      this.geometry.setAttribute(name, new BufferAttribute(new Float32Array(n * size).fill(fill), size));
    const shared = { uMix: { value: 0 }, uRhoRef: { value: 0 }, uRhoMax: { value: 2 }, uTemp: { value: 0 } };
    const unit = opts.scale ?? 1;

    let main: Points<BufferGeometry, ShaderMaterial> | null = null;
    if (star) {
      const m = new ShaderMaterial({
        vertexShader: starVert,
        fragmentShader: starFrag,
        uniforms: {
          ...shared,
          uSize: { value: opts.size ?? 0.05 },
          uScale: { value: 500 },
          uMinPx: { value: 1.8 },
          uMaxPx: { value: opts.maxPx ?? 10 },
          uColor: { value: new Color(opts.color ?? '#ffffff') },
          uOpacity: { value: this.opacity },
        },
        blending: AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        transparent: true,
      });
      main = this.make(m);
    }
    if (this.gain > 0) {
      const channel = opts.kind === 'dm' ? new Vector4(1, 0, 0, 0) : opts.kind === 'gas' ? new Vector4(0, 1, 1, 0) : new Vector4(0, 0, 0, 1);
      const m = (this.field = new ShaderMaterial({
        vertexShader: fieldVert,
        fragmentShader: fieldFrag,
        uniforms: {
          ...shared,
          uSmooth: { value: this.smooth },
          uUnit: { value: unit },
          uWeight: { value: 0 },
          uScale: { value: 500 },
          uMaxPx: { value: star ? 90 : (opts.maxPx ?? 220) },
          uTone: { value: opts.tone ?? 1 },
          uRes: { value: 1 },
          uNear: { value: 0.05 },
          uChannel: { value: channel },
        },
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        depthWrite: false,
        depthTest: false,
        transparent: true,
      }));
      const cloud = this.make(m);
      cloud.layers.set(FIELD_LAYER);
      if (main) main.add(cloud);
      else main = cloud;
    }
    this.points = main!;
    this.points.scale.setScalar(unit);
  }

  private make(m: ShaderMaterial): Points<BufferGeometry, ShaderMaterial> {
    const p = new Points(this.geometry, m);
    p.frustumCulled = false;
    p.onBeforeRender = (renderer, _scene, camera) => {
      m.uniforms.uScale.value = pointScale(renderer, (camera as { fov?: number }).fov ?? 50);
      if (m.uniforms.uRes) m.uniforms.uRes.value = fieldPass.res;
      m.uniformsNeedUpdate = true;
    };
    this.materials.push(m);
    return p;
  }

  private put(name: string, a: Float32Array): void {
    if (this.last.get(name) === a) return;
    const attr = this.geometry.getAttribute(name) as BufferAttribute;
    (attr.array as Float32Array).set(a.subarray(0, attr.array.length));
    attr.needsUpdate = true;
    this.last.set(name, a);
  }

  private set(name: string, v: number): void {
    for (const m of this.materials) if (m.uniforms[name]) m.uniforms[name].value = v;
  }

  /**
   * Frames a and b (xyz triplets) and the blend; buffers upload only when an array changes. Arrays
   * rewritten in place need their spacings given (`ha`, `hb`), else they are worked out here.
   */
  setFrames(a: Float32Array, b: Float32Array, mix: number, ha?: Float32Array, hb?: Float32Array): void {
    this.put('position', a);
    this.put('positionB', b);
    if (this.field) {
      this.put('hA', ha ?? spacingOf(a));
      this.put('hB', hb ?? spacingOf(b));
      if (!this.scaled) {
        this.scaled = true;
        this.weight = this.gain / columnScale(a.subarray(0, 3 * this.n));
        this.relight();
      }
    }
    this.set('uMix', Math.min(1, Math.max(0, mix)));
  }

  /** Per-particle densities for both frames; brightness = ρ / ref (capped). ref ≤ 0 turns it off. */
  setRho(a: Float32Array, b: Float32Array, ref: number, max = 2): void {
    this.put('rhoA', a);
    this.put('rhoB', b);
    this.set('uRhoRef', ref);
    this.set('uRhoMax', max);
  }

  /** Per-particle visibility 0..1 for both frames (e.g. "is gas" / "is a star"); replaces density brightness. */
  setVisibility(a: Float32Array, b: Float32Array): void {
    this.setRho(a, b, 1, 1);
  }

  /** Per-particle log10 T for both frames; colours the gas. */
  setTemperature(a: Float32Array, b: Float32Array): void {
    this.put('tA', a);
    this.put('tB', b);
    this.set('uTemp', 1);
  }

  /** Brightness relative to the layer's own (0 hides it). */
  setLight(v: number): void {
    this.light = v;
    this.points.visible = v > 0;
    this.relight();
  }

  /** Clouds this many times wider (matter drawn stretched out by the caller). */
  setSpread(k: number): void {
    this.spread = k;
    this.relight();
  }

  private relight(): void {
    this.set('uOpacity', this.opacity * this.light);
    this.set('uSmooth', this.smooth * this.spread);
    this.set('uWeight', this.weight * this.light);
  }

  dispose(): void {
    this.geometry.dispose();
    for (const m of this.materials) m.dispose();
  }
}
