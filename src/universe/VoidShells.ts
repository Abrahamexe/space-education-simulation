import { AdditiveBlending, Color, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Landmark } from '../config/universe';

const vert = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

// A thin glowing rim where the line of sight grazes the sphere, nearly nothing face-on: the void
// reads as an empty bubble. No smoothstep with equal edges, pow only of a non-negative base.
const frag = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vN;
varying vec3 vV;
void main() {
  #include <logdepthbuf_fragment>
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(max(f, 0.0), 6.0) * 0.55 + 0.006;
  vec3 c = uColor * rim * uOpacity;
  if (!(max(c.r, max(c.g, c.b)) >= 0.0015)) discard;
  gl_FragColor = vec4(c, 1.0);
}`;

export interface VoidTarget {
  def: Landmark;
  position: Vector3;
}

/**
 * The "Boşluklar" layer: each void with a radius drawn as a faint bubble (rim only) at its place,
 * fading in over its landmark's distance range like its label.
 */
export class VoidShells {
  readonly group = new Group();
  private readonly shells: { def: Landmark; mesh: Mesh<SphereGeometry, ShaderMaterial> }[] = [];
  private readonly geo = new SphereGeometry(1, 64, 32);

  constructor(targets: readonly VoidTarget[]) {
    for (const t of targets) {
      const r = t.def.radiusMpc;
      if (t.def.kind !== 'void' || !r) continue;
      const mesh = new Mesh(
        this.geo,
        new ShaderMaterial({
          vertexShader: vert,
          fragmentShader: frag,
          uniforms: { uColor: { value: new Color(0.78, 0.84, 1.0) }, uOpacity: { value: 0 } },
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      );
      mesh.position.copy(t.position);
      mesh.scale.setScalar(r);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      mesh.visible = false;
      this.group.add(mesh);
      this.shells.push({ def: t.def, mesh });
    }
  }

  /** Camera distances (Mpc) between which some bubble clearly shows. */
  span(): [number, number] {
    let lo = Infinity;
    let hi = 0;
    for (const { def } of this.shells) {
      lo = Math.min(lo, def.range[0] * 1.3);
      hi = Math.max(hi, def.range[1] * 0.85);
    }
    return [lo, hi];
  }

  /** `on`: the layer; `distMpc`: camera distance from the Milky Way; `cam`: camera position. */
  update(on: boolean, distMpc: number, cam: Vector3): void {
    for (const { def, mesh } of this.shells) {
      const [a, b] = def.range;
      const fadeIn = Math.min(1, Math.max(0, (distMpc - a) / (a * 0.6)));
      const fadeOut = 1 - Math.min(1, Math.max(0, (distMpc - b * 0.7) / (b * 0.3)));
      // From inside a bubble its rim is all round you: keep it faint.
      const inside = cam.distanceTo(mesh.position) < (def.radiusMpc ?? 0) ? 0.35 : 1;
      const k = on ? fadeIn * fadeOut * inside : 0;
      // The contested KBC void (round us) fainter still.
      mesh.material.uniforms.uOpacity.value = (def.id === 'kbc' ? 0.25 : 0.55) * k;
      mesh.visible = k > 0.002;
    }
  }

  dispose(): void {
    this.geo.dispose();
    for (const s of this.shells) s.mesh.material.dispose();
  }
}
