import type { CosmicWebSim } from '../../../universe/CosmicWebSim';
import { SOFT_LAYER } from '../render/MatterField';
import { pointScale } from '../render/ParticleLayer';
import type { Stage } from '../render/Stage';

/** The web-formation run of the universe map inside a dark-matter scene, its matter softened into a glow. */
export class WebBackdrop {
  constructor(private readonly stage: Stage, readonly sim: CosmicWebSim, scale: number) {
    sim.darkMatter.layers.set(SOFT_LAYER);
    sim.gas.layers.set(SOFT_LAYER);
    sim.setUnit(scale);
    sim.group.visible = true;
    stage.scene.add(sim.group);
    for (const p of [sim.darkMatter, sim.gas, sim.galaxies])
      p.onBeforeRender = (renderer, _s, camera) => {
        p.material.uniforms.uScale.value = pointScale(renderer, (camera as { fov?: number }).fov ?? 50);
        p.material.uniformsNeedUpdate = true;
      };
  }

  /** State at `gyr`, the gas having covered `gasLag` of its way; `light` 0..1 fades it in. */
  set(gyr: number, gasLag: number, light: number, dt: number): void {
    this.sim.setTime(gyr);
    this.sim.lagGas(gasLag);
    this.sim.setLight(0.0085 * light, 0.034 * light, 0.32 * light);
    // A slab of the box, seen face on: filaments and voids stay readable.
    this.sim.setSlab(26);
    this.sim.group.rotation.z += dt * 0.012;
  }

  dispose(): void {
    this.stage.scene.remove(this.sim.group);
    this.sim.dispose();
  }
}
