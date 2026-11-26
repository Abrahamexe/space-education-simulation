import { AdditiveBlending, BackSide, Color, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { HALOS, type HaloId } from '../../config/localgroup';
import { projectedNfw, r200, rhoS, rs } from '../physics/potential';
import type { QualityLevel } from '../../config/quality';
import haloVert from '../../shaders/localgroup/halo.vert?raw';
import haloFrag from '../../shaders/localgroup/halo.frag?raw';

const STEPS: Record<QualityLevel, number> = { low: 24, medium: 40, high: 64, ultra: 64 };

/**
 * Dark-matter halos of the Milky Way, M31, M33 and the LMC as volumes: each pixel integrates the
 * NFW density along its view ray (log brightness, cold blue; see halo.frag). Sizes and profiles come
 * from the sourced masses in src/config/localgroup.ts.
 */
export class HaloVolume {
  readonly group = new Group();
  private readonly mats: ShaderMaterial[] = [];

  constructor(level: QualityLevel) {
    const ref = HALOS.mw.nfw.value;
    // Column at one scale radius of the Milky Way's halo = 1 (all halos share the same mapping).
    const sigmaRef = projectedNfw(ref, rs(ref));
    for (const id of Object.keys(HALOS) as HaloId[]) {
      const h = HALOS[id].nfw.value;
      const R = r200(h);
      const mat = new ShaderMaterial({
        vertexShader: haloVert,
        fragmentShader: haloFrag,
        defines: { STEPS: STEPS[level] },
        uniforms: {
          uCentre: { value: new Vector3(...HALOS[id].posKpc) },
          uR200: { value: R },
          uRs: { value: rs(h) },
          uAmp: { value: (rhoS(h) * rs(h)) / sigmaRef },
          uGain: { value: 0.11 },
          uOpacity: { value: 1 },
          uLens: { value: new Vector3(0, 0, 0) },
          uLensOn: { value: 0 },
          uLensBoost: { value: 3.5 },
          uColor: { value: new Color(0.16, 0.36, 1.0) },
          uCore: { value: new Color(0.55, 0.75, 1.0) },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        side: BackSide,
      });
      const mesh = new Mesh(new SphereGeometry(R, 48, 24), mat);
      mesh.position.set(...HALOS[id].posKpc);
      mesh.frustumCulled = false;
      mesh.renderOrder = -1;
      this.group.add(mesh);
      this.mats.push(mat);
    }
  }

  /** Lens circle in device pixels (GL origin bottom-left); r = 0 or on = false turns it off. */
  setLens(on: boolean, x = 0, y = 0, r = 0): void {
    for (const m of this.mats) {
      m.uniforms.uLensOn.value = on ? 1 : 0;
      (m.uniforms.uLens.value as Vector3).set(x, y, r);
    }
  }

  setOpacity(k: number): void {
    for (const m of this.mats) m.uniforms.uOpacity.value = k;
  }

  dispose(): void {
    for (const c of this.group.children) (c as Mesh).geometry.dispose();
    for (const m of this.mats) m.dispose();
  }
}
