import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial } from 'three';
import vertexShader from '../../../shaders/darkmatter/disc.vert?raw';
import fragmentShader from '../../../shaders/darkmatter/disc.frag?raw';
import { SOFT_LAYER } from './MatterField';
import { pointScale } from './ParticleLayer';

/** Turn of the spiral wave (rad / Myr): slower than the inner stars, faster than the outermost. */
const WAVE = 0.0105;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A disc galaxy of soft starlight and fine stars whose stars circle at a given speed for each radius
 * (two curves: measured, and expected from the visible matter alone). A drawing, not a photograph.
 */
export class SpiralDisc {
  readonly group = new Group();
  private readonly parts: Points<BufferGeometry, ShaderMaterial>[] = [];
  private obs = 0;
  private vis = 0;

  /** `rd`: scale length and `rMax`: edge (data units); `omega(r, k)`: rad / Myr on curve k; `scale`: scene units per data unit. */
  constructor(opts: { rd: number; rMax: number; scale: number; omega: (r: number, curve: 0 | 1) => number; stars?: number }) {
    const r = rng(33);
    for (const haze of [1, 0]) {
      const n = haze ? 5000 : (opts.stars ?? 26_000);
      const orbit = new Float32Array(4 * n);
      const omega = new Float32Array(2 * n);
      for (let i = 0; i < n; i++) {
        // Exponential disc: surface density ∝ e^(−R/Rd), so R ~ Gamma(2, Rd), cut at the edge.
        let R = Infinity;
        const rd = opts.rd * (haze ? 1.5 : 1.35);
        while (R > opts.rMax) R = -rd * Math.log(Math.max(1e-9, r()) * Math.max(1e-9, r()));
        const z = 0.18 * Math.sqrt(-2 * Math.log(Math.max(r(), 1e-9))) * Math.cos(2 * Math.PI * r()) * (1 + 1.6 * Math.exp(-R * R));
        orbit.set([R, 2 * Math.PI * r(), z, r()], 4 * i);
        omega.set([opts.omega(R, 0), opts.omega(R, 1)], 2 * i);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(3 * n), 3));
      g.setAttribute('orbit', new BufferAttribute(orbit, 4));
      g.setAttribute('omega', new BufferAttribute(omega, 2));
      const m = new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { uTimeObs: { value: 0 }, uTimeVis: { value: 0 }, uScale: { value: 500 }, uHaze: { value: haze }, uMax: { value: opts.rMax }, uLight: { value: 1 }, uWave: { value: 0 } },
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      });
      const p = new Points(g, m);
      p.frustumCulled = false;
      if (haze) p.layers.set(SOFT_LAYER);
      p.onBeforeRender = (renderer, _s, camera) => {
        m.uniforms.uScale.value = pointScale(renderer, (camera as { fov?: number }).fov ?? 50);
        m.uniformsNeedUpdate = true;
      };
      this.parts.push(p);
      this.group.add(p);
    }
    this.group.scale.setScalar(opts.scale);
    this.setLight(1);
  }

  /** Moves the stars on by `myr` along the measured curve (0) or the expected one (1). */
  advance(myr: number, curve: 0 | 1 = 0): void {
    if (curve) this.vis += myr;
    else this.obs += myr;
    for (const p of this.parts) {
      const u = p.material.uniforms;
      u.uTimeObs.value = this.obs;
      u.uTimeVis.value = this.vis;
      u.uWave.value = WAVE * (this.obs + this.vis);
    }
  }

  setLight(k: number): void {
    this.parts[0].material.uniforms.uLight.value = 0.075 * k;
    this.parts[1].material.uniforms.uLight.value = 0.5 * k;
  }

  dispose(): void {
    for (const p of this.parts) {
      p.geometry.dispose();
      p.material.dispose();
    }
  }
}
