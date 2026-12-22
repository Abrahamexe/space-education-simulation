import { Group } from 'three';
import { DM } from './palette';
import { RadialGlow } from './RadialGlow';

export type ShellComponent = 'dm' | 'baryon' | 'photon' | 'neutrino';
export type ShellFields = Record<ShellComponent, Float64Array>;

export const SHELL_COLORS: Record<ShellComponent, string> = { dm: DM, baryon: '#ff9a4a', photon: '#9fd8ff', neutrino: '#8fe3b0' };
const KEYS = Object.keys(SHELL_COLORS) as ShellComponent[];
/** Brightness of each component's densest line of sight. */
const LIGHT: Record<ShellComponent, number> = { dm: 0.8, baryon: 0.85, photon: 0.42, neutrino: 0.3 };
/**
 * Softening of the centre (Mpc). Wide for all but the dark matter: r² weighs the mass profile's
 * middle up so much that the shell, the point of the scene, would vanish beside it.
 */
const SOFT: Record<ShellComponent, number> = { dm: 9, baryon: 90, photon: 90, neutrino: 90 };

/**
 * The BAO model's radial profiles drawn in 3D as glowing, see-through shells: for each component the
 * column density of its mass profile along every line of sight. Not a simulation: a picture of the
 * model's mass profiles (the UI says so).
 */
export class ShellView {
  readonly object = new Group();
  private readonly glow: RadialGlow;
  private readonly areas0 = new Map<ShellComponent, number>();
  private readonly visible = new Map<ShellComponent, boolean>();

  /** `scale`: scene units per Mpc. */
  constructor(private readonly radii: Float64Array, scale: number) {
    this.glow = new RadialGlow(radii, KEYS.map((k) => SHELL_COLORS[k]), scale, KEYS.map((k) => SOFT[k]), 12);
    this.object.add(this.glow.mesh);
  }

  /** Redraws every component from its profile r²·δ (Mpc grid `radii`). `fade` scales all of them. */
  set(fields: ShellFields, fade = 1): void {
    const refs: number[] = [];
    const gains: number[] = [];
    KEYS.forEach((k, i) => {
      const p = fields[k];
      let area = 0;
      for (let j = 1; j < p.length; j++) area += Math.max(0, p[j]) * (this.radii[j] - this.radii[j - 1]);
      if (!this.areas0.has(k) && area > 0) this.areas0.set(k, area);
      // Each is shown against its own densest line of sight, so the wave stays readable from its
      // first moments to today; it dims as the component leaves the perturbation (photons stream off).
      refs.push(this.glow.setProfile(i, p));
      const left = Math.min(1, area / (this.areas0.get(k) || 1));
      gains.push(this.visible.get(k) === false ? 0 : LIGHT[k] * (0.15 + 0.85 * left) * fade);
    });
    this.glow.commit(refs);
    this.glow.setGain(gains[0], gains[1], gains[2], gains[3]);
  }

  setVisible(k: ShellComponent, on: boolean): void {
    this.visible.set(k, on);
  }

  dispose(): void {
    this.glow.dispose();
  }
}
