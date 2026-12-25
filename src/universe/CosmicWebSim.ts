import { AdditiveBlending, BufferAttribute, BufferGeometry, Data3DTexture, Group, HalfFloatType, LinearFilter, Points, RepeatWrapping, RGBAFormat, ShaderMaterial } from 'three';
import matterVert from '../shaders/universe/simMatter.vert?raw';
import galaxyVert from '../shaders/universe/simGalaxies.vert?raw';
import frag from '../shaders/universe/sim.frag?raw';
import { N_DM, N_GAS, SIM_BOX, type WebField } from './webField';
import { workerOptions } from '../i18n/core.ts';

export { SIM_BOX };

/**
 * How the cosmic web formed, as a time-lapse: the Zel'dovich approximation. Every bit of matter starts
 * at a point q and moves along a fixed displacement ψ(q) scaled by the linear growth factor D(t):
 * x = q + D(t)·ψ(q). ψ comes from a Gaussian random density field with a ΛCDM-like power spectrum (the
 * seeds seen in the CMB), so matter streams out of voids into sheets, filaments and knots as in N-body
 * simulations, until shells cross (smoothed here to delay that). Being analytic, any moment can be
 * shown at once and the time slider runs both ways.
 *
 * ψ is worked out in a worker (webField.ts) and kept in 3-D textures; the points are made on the GPU,
 * as many as the quality level allows, each drawn as large as the volume its matter fills. Three
 * populations: dark matter (the full displacement, blue), gas (a smoother displacement: pressure;
 * violet when cool, orange-white where it is heated) and galaxies (lit where matter ends up densest,
 * the denser the earlier).
 */

/** Points of dark matter; gas gets a third. */
export type SimDetail = 300_000 | 600_000 | 1_000_000 | 1_600_000;
/** Matter up to this far outside the slab can flow into it (Mpc). */
const SLAB_REACH = 24;

// ---- Cosmology (flat ΛCDM, Planck-like) -------------------------------------------------------

const OM = 0.31;
const OL = 0.69;
const H0_PER_GYR = 0.0693; // 67.7 km/s/Mpc in 1/Gyr

/** Cosmic time (Gyr) at scale factor a. */
export function ageGyr(a: number): number {
  return (2 / (3 * H0_PER_GYR * Math.sqrt(OL))) * Math.asinh(Math.sqrt(OL / OM) * a ** 1.5);
}
/** Scale factor at cosmic time t (Gyr). */
export function scaleAt(tGyr: number): number {
  return (Math.sqrt(OM / OL) * Math.sinh(1.5 * H0_PER_GYR * Math.sqrt(OL) * tGyr)) ** (2 / 3);
}
/** Linear growth factor, D(1) = 1 (Carroll, Press & Turner 1992). */
export function growth(a: number, Om = OM): number {
  const Ol = 1 - Om;
  const g = (x: number) => {
    const e = Om / x ** 3 + Ol;
    const om = Om / x ** 3 / e;
    const ol = Ol / e;
    return (2.5 * om) / (om ** (4 / 7) - ol + (1 + om / 2) * (1 + ol / 70));
  };
  return (a * g(a)) / g(1);
}
export const AGE_NOW = ageGyr(1);

type Layer = Points<BufferGeometry, ShaderMaterial>;

export class CosmicWebSim {
  readonly group = new Group();
  readonly darkMatter: Layer;
  readonly gas: Layer;
  readonly galaxies: Layer;
  /** Matter density and fluctuation amplitude (1 = σ8 0.81) this run was built with. */
  readonly om: number;
  readonly amp: number;
  /** The field has arrived from the worker. */
  ready = false;
  private worker: Worker | null;
  private readonly textures: Data3DTexture[] = [];

  /**
   * opts.amp scales the fluctuations (σ8 / 0.81); opts.om changes the matter density (transfer function
   * and growth). Same seed: same initial phases, so runs can be compared side by side.
   */
  constructor(seed = 7, opts: { amp?: number; om?: number; detail?: SimDetail } = {}) {
    this.om = opts.om ?? OM;
    this.amp = opts.amp ?? 1;
    const n = opts.detail ?? 600_000;
    this.darkMatter = this.matter(0, n);
    this.gas = this.matter(1, Math.round(n / 3));
    this.galaxies = this.points(new BufferGeometry(), galaxyVert, {});
    this.group.add(this.gas, this.darkMatter, this.galaxies);
    this.group.visible = false;
    this.setSlab(0);
    this.worker = new Worker(new URL('./webField.worker.ts', import.meta.url), /* @vite-ignore */ workerOptions());
    this.worker.onmessage = (e: MessageEvent<WebField>) => this.receive(e.data);
    this.worker.postMessage({ seed, amp: this.amp, om: this.om });
  }

  private points(g: BufferGeometry, vertexShader: string, extra: Record<string, { value: unknown }>, defines: Record<string, number> = {}): Layer {
    const m = new ShaderMaterial({
      vertexShader,
      fragmentShader: frag,
      defines,
      uniforms: {
        uD: { value: 1 },
        uScale: { value: 1 },
        uUnit: { value: 1 },
        uBrightness: { value: 1 },
        uA: { value: 1 },
        uEarly: { value: 0 },
        uKeen: { value: 1 },
        uSlab: { value: 0 },
        uBox: { value: SIM_BOX },
        ...extra,
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const p = new Points(g, m);
    p.frustumCulled = false;
    // Nothing to draw until the field is there.
    p.visible = false;
    return p;
  }

  private matter(kind: 0 | 1, count: number): Layer {
    const g = new BufferGeometry();
    g.setDrawRange(0, count);
    return this.points(g, matterVert, { uPsi: { value: null }, uDepth: { value: SIM_BOX }, uSpacing: { value: 1 } }, { KIND: kind });
  }

  private receive(f: WebField): void {
    this.worker?.terminate();
    this.worker = null;
    const texture = (d: Uint16Array, n: number) => {
      const t = new Data3DTexture(d as Uint16Array<ArrayBuffer>, n, n, n);
      t.format = RGBAFormat;
      t.type = HalfFloatType;
      t.minFilter = t.magFilter = LinearFilter;
      t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
      t.needsUpdate = true;
      this.textures.push(t);
      return t;
    };
    this.darkMatter.material.uniforms.uPsi.value = texture(f.dm, N_DM);
    this.gas.material.uniforms.uPsi.value = texture(f.gas, N_GAS);
    const g = this.galaxies.geometry;
    g.setAttribute('position', new BufferAttribute(f.galQ, 3));
    g.setAttribute('aPsi', new BufferAttribute(f.galPsi, 3));
    g.setAttribute('aForm', new BufferAttribute(f.galForm, 1));
    g.setAttribute('aLum', new BufferAttribute(f.galLum, 1));
    this.ready = true;
  }

  private get layers(): Layer[] {
    return [this.darkMatter, this.gas, this.galaxies];
  }

  /** Show the state at cosmic time t (Gyr). */
  setTime(tGyr: number): { a: number; z: number } {
    const a = scaleAt(Math.max(tGyr, 3.8e-4));
    const D = growth(a, this.om);
    // Before ~50 Myr the field is the CMB pattern: colour the matter by its seed density.
    const early = 1 - Math.min(1, Math.max(0, (Math.log10(tGyr) - Math.log10(0.02)) / (Math.log10(0.15) - Math.log10(0.02))));
    for (const p of this.layers) {
      const u = p.material.uniforms;
      u.uD.value = D;
      u.uA.value = a;
      u.uEarly.value = early;
    }
    return { a, z: 1 / a - 1 };
  }

  /** Gas behind the dark matter: it has covered only this fraction of its way (1: none behind). */
  lagGas(k: number): void {
    this.gas.material.uniforms.uD.value *= k;
  }

  /** Brightness of each population (0 hides it). */
  setLight(dm: number, gas: number, galaxies: number): void {
    for (const [p, b] of [[this.darkMatter, dm], [this.gas, gas], [this.galaxies, galaxies]] as const) {
      p.material.uniforms.uBrightness.value = b;
      p.visible = this.ready && b > 0.001;
    }
  }

  setScale(s: number): void {
    for (const p of this.layers) p.material.uniforms.uScale.value = s;
  }

  /** The group is drawn at this many scene units per Mpc (the universe map: 1). */
  setUnit(k: number): void {
    this.group.scale.setScalar(k);
    for (const p of this.layers) p.material.uniforms.uUnit.value = k;
  }

  /** Show only a slab |z| < half (Mpc) of the box, 0 = the whole box. The points gather where they show. */
  setSlab(half: number): void {
    const depth = half > 0 ? Math.min(SIM_BOX, 2 * (half + SLAB_REACH)) : SIM_BOX;
    for (const p of this.layers) p.material.uniforms.uSlab.value = half;
    for (const p of [this.darkMatter, this.gas]) {
      const u = p.material.uniforms;
      u.uDepth.value = depth;
      u.uSpacing.value = Math.cbrt((SIM_BOX * SIM_BOX * depth) / p.geometry.drawRange.count);
    }
  }

  dispose(): void {
    this.worker?.terminate();
    for (const t of this.textures) t.dispose();
    for (const p of this.layers) {
      p.geometry.dispose();
      p.material.dispose();
    }
  }
}
