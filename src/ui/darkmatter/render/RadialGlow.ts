import { AdditiveBlending, BackSide, Color, DataTexture, HalfFloatType, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3, Vector4, DataUtils } from 'three';
import fragmentShader from '../../../shaders/darkmatter/glow.frag?raw';
import vertexShader from '../../../shaders/localgroup/halo.vert?raw';
import { columnProjector } from '../shells';

const N = 256;

/**
 * Up to four round clouds on one centre, each given by its mass profile r²·ρ(r), drawn as perfectly
 * smooth volumes: the columns are worked out on the CPU when the profiles change.
 */
export class RadialGlow {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly project: ReturnType<typeof columnProjector>[];
  private readonly column = new Float32Array(4 * N);
  private readonly half = new Uint16Array(4 * N);
  private readonly texture: DataTexture;

  /** `scale`: scene units per unit of `radii`; `soft`: core softening of each cloud (same unit as `radii`);
   * `softness`: how strongly faint parts are lifted. */
  constructor(radii: Float64Array, colors: string[], scale: number, soft: number[], softness = 3) {
    const made = new Map<number, ReturnType<typeof columnProjector>>();
    this.project = soft.map((s) => {
      if (!made.has(s)) made.set(s, columnProjector(radii, N, s));
      return made.get(s)!;
    });
    this.texture = new DataTexture(this.half, N, 1, RGBAFormat, HalfFloatType);
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    const r = radii[radii.length - 1] * scale;
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uColumn: { value: this.texture },
        uCentre: { value: new Vector3() },
        uRadius: { value: r },
        uColors: { value: [0, 1, 2, 3].map((i) => new Color(colors[i] ?? '#000000')) },
        uGain: { value: new Vector4(0, 0, 0, 0) },
        uSoftness: { value: softness },
      },
      blending: AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      side: BackSide,
    });
    // A little larger than the cloud: the sphere's flat facets must not cut its edge.
    this.mesh = new Mesh(new SphereGeometry(r * 1.03, 48, 24), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
    this.mesh.onBeforeRender = () => {
      material.uniforms.uCentre.value.setFromMatrixPosition(this.mesh.matrixWorld);
      material.uniformsNeedUpdate = true;
    };
  }

  /** New profile for cloud i; returns its brightest column (before the gain). */
  setProfile(i: number, profile: Float64Array): number {
    this.project[i](profile, this.column, 4, i);
    let max = 0;
    for (let k = i; k < 4 * N; k += 4) {
      max = Math.max(max, this.column[k]);
    }
    return max;
  }

  /** Uploads the columns, each divided by its `ref` (0: hidden). */
  commit(refs: number[]): void {
    for (let k = 0; k < 4 * N; k++) {
      const ref = refs[k & 3] ?? 0;
      this.half[k] = ref > 0 ? DataUtils.toHalfFloat(Math.min(1000, this.column[k] / ref)) : 0;
    }
    this.texture.needsUpdate = true;
  }

  setGain(a: number, b = 0, c = 0, d = 0): void {
    (this.mesh.material.uniforms.uGain.value as Vector4).set(a, b, c, d);
    this.mesh.visible = a + b + c + d > 0;
  }

  dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** An NFW dark-matter halo (scale radius rs, drawn out to `rMax`, both in data units). */
export function nfwGlow(rs: number, rMax: number, scale: number, color: string): RadialGlow {
  const radii = Float64Array.from({ length: 300 }, (_, i) => rMax * (i / 299) ** 2);
  const g = new RadialGlow(radii, [color], scale, [0.05 * rs]);
  // r²·ρ with ρ ∝ 1 / (x (1 + x)²), cut off softly at the edge.
  g.setProfile(0, Float64Array.from(radii, (r) => ((r / rs) / (1 + r / rs) ** 2) * (1 - (r / rMax) ** 4)));
  g.commit([0.9]);
  return g;
}
