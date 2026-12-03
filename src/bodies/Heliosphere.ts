import { AdditiveBlending, BackSide, Color, FrontSide, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import vert from '../shaders/common/heliosphere.vert?raw';
import frag from '../shaders/common/heliosphere.frag?raw';
import { KM_PER_AU } from '../config/astro';
import { scale } from '../core/scale';
import type { Focusable } from '../core/types';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';

const DEG = Math.PI / 180;
/**
 * Upwind direction of the interstellar flow (the heliosphere's nose):
 * ecliptic λ = 255.7°, β = 5.1° (IBEX, McComas et al. 2015).
 */
const NOSE_LON = 255.7 * DEG;
const NOSE_LAT = 5.1 * DEG;

interface Shell {
  /** Distance at the nose (AU) and how much longer the tail side is. */
  noseAu: number;
  tail: number;
  color: [number, number, number];
  opacity: number;
}

/**
 * Termination shock (Voyager 1 crossed it at 94 AU, Voyager 2 at 84 AU) and
 * heliopause (121.6 AU and 119 AU). Both are drawn as smooth shells, blunt
 * upwind and drawn out downwind; the real tail length is poorly known, so
 * its stretch is schematic.
 */
const SHELLS: Shell[] = [
  { noseAu: 90, tail: 1.6, color: [1, 0.72, 0.42], opacity: 0.045 },
  { noseAu: 121, tail: 2.4, color: [0.5, 0.7, 1], opacity: 0.07 },
];

/** Heliocentric distance (AU) of a shell in direction u (ecliptic, unit), given the nose direction. */
function shellAu(s: Shell, u: Vector3, nose: Vector3): number {
  const c = u.dot(nose); // 1 at the nose, −1 in the tail
  const t = (1 - c) / 2;
  return s.noseAu * (1 + (s.tail - 1) * t * t);
}

/**
 * The Sun's heliosphere, drawn through the same distance mapping as the
 * orbits, so it sits just beyond the Kuiper belt and the Voyagers' paths
 * cross it where they really did. Focusable: its label and card sit at the
 * heliopause nose.
 */
export class Heliosphere implements Focusable {
  readonly group = new Group();
  private readonly nose = new Vector3(
    Math.cos(NOSE_LAT) * Math.cos(NOSE_LON),
    Math.cos(NOSE_LAT) * Math.sin(NOSE_LON),
    Math.sin(NOSE_LAT),
  );
  private readonly meshes: Mesh<SphereGeometry, ShaderMaterial>[] = [];
  private noseScene = new Vector3();
  private noseRadius = 1;

  constructor() {
    this.group.name = 'heliosphere';
    for (const s of SHELLS) {
      for (const side of [BackSide, FrontSide]) {
        const m = new Mesh(
          new SphereGeometry(1, 96, 48),
          new ShaderMaterial({
            vertexShader: vert,
            fragmentShader: frag,
            uniforms: { uColor: { value: new Color(...s.color) }, uOpacity: { value: s.opacity * (side === BackSide ? 0.6 : 1) } },
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side,
          }),
        );
        m.userData.shell = s;
        m.frustumCulled = false;
        m.renderOrder = 3;
        this.meshes.push(m);
        this.group.add(m);
      }
    }
    this.rebuild();
    scale.onChange(() => this.rebuild());
  }

  /** Reshape every vertex through the current scale mapping. */
  private rebuild(): void {
    const u = new Vector3();
    for (const m of this.meshes) {
      const s = m.userData.shell as Shell;
      const pos = m.geometry.getAttribute('position');
      const unit = (m.userData.unit as Float32Array | undefined) ?? Float32Array.from(pos.array as Float32Array);
      m.userData.unit = unit;
      for (let i = 0; i < pos.count; i++) {
        // Sphere vertices are in scene axes; take them back to ecliptic for the shape.
        u.set(unit[i * 3], -unit[i * 3 + 2], unit[i * 3 + 1]).normalize();
        const d = scale.distance(shellAu(s, u, this.nose) * KM_PER_AU);
        pos.setXYZ(i, unit[i * 3] * d, unit[i * 3 + 1] * d, unit[i * 3 + 2] * d);
      }
      pos.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
    }
    const hp = SHELLS[SHELLS.length - 1];
    this.noseRadius = scale.distance(hp.noseAu * KM_PER_AU);
    this.noseScene.copy(this.nose).applyMatrix3(ECLIPTIC_TO_SCENE).multiplyScalar(this.noseRadius);
  }

  set visible(v: boolean) {
    this.group.visible = v;
  }

  get visible(): boolean {
    return this.group.visible;
  }

  /** Hidden layers have nothing to label or pick. */
  get hidden(): boolean {
    return !this.group.visible;
  }

  getAbsolutePosition(out: Vector3): Vector3 {
    return out.copy(this.noseScene);
  }

  getRadius(): number {
    return this.noseRadius * 0.02;
  }

  getViewRadius(): number {
    return this.noseRadius * 0.6;
  }
}
