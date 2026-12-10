import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3, type Texture } from 'three';
import type { Loader } from '../core/Loader';
import { tx } from '../i18n/core.ts';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * Photographed landscapes round the observer: Poly Haven 360° panoramas (CC0) with the sky cut out
 * (scripts/build-landscapes.mjs). The picture keeps its daylight colours; here it is lit by the night's
 * own light (moonlight and the glow of towns, the same ambient the drawn ground uses), with a faint
 * floor so the skyline still reads on the darkest night. Stars show through the gaps between leaves.
 * 'auto' keeps the drawn skyline that follows the site's light pollution (Ground.ts).
 */

export type LandscapeId = 'auto' | 'meadow' | 'forest' | 'mountain' | 'lake';
export const LANDSCAPES: { id: LandscapeId; name: string }[] = [
  { id: 'auto', name: tx('Yere göre çizilen ufuk') },
  { id: 'meadow', name: tx('Ağaçlı çayır') },
  { id: 'forest', name: tx('Orman') },
  { id: 'mountain', name: tx('Dağ yamacı') },
  { id: 'lake', name: tx('Göl kıyısı') },
];

const VERT = /* glsl */ `
${SKY_PROJECT}
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = skyProject(modelViewMatrix * vec4(position, 1.0));
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uAmbient;
uniform vec3 uHaze;
uniform float uRot;
varying vec3 vDir;
const float PI = 3.141592653589793;
void main() {
  vec3 d = normalize(vDir);
  float az = atan(d.x, -d.z);
  float alt = asin(clamp(d.y, -1.0, 1.0));
  vec2 uv = vec2(fract(az / (2.0 * PI) + uRot), alt / PI + 0.5);
  vec4 t = texture2D(uMap, uv);
  if (t.a < 0.004) discard;
  // Mid-grey (0.18) in the picture → the ambient light of the night; a floor so shapes still read.
  vec3 light = max(uAmbient, vec3(0.010, 0.011, 0.013));
  vec3 c = t.rgb / 0.18 * light * 0.8;
  // Distant ground melts into the horizon's haze.
  float haze = exp(-abs(alt) * 40.0) * 0.6;
  c = mix(c, uHaze, haze);
  gl_FragColor = vec4(c * t.a, t.a);
}
`;

export class Landscape {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  current: LandscapeId = 'auto';
  private readonly cache = new Map<LandscapeId, Promise<Texture | null>>();

  constructor(private readonly loader: Loader) {
    this.mesh = new Mesh(
      new SphereGeometry(9, 192, 96),
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...projUniforms,
          uMap: { value: null as Texture | null },
          uAmbient: { value: new Vector3(0.02, 0.02, 0.02) },
          uHaze: { value: new Vector3(0.05, 0.06, 0.08) },
          uRot: { value: 0 },
        },
        side: BackSide,
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.renderOrder = 80;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }

  /** Switch to a landscape; resolves once its picture is on (false if it failed to load). */
  async set(id: LandscapeId): Promise<boolean> {
    this.current = id;
    if (id === 'auto') return true;
    let p = this.cache.get(id);
    if (!p) {
      p = this.loader.load(`textures/surface/landscapes/${id}.webp`, { wrapRepeatS: true }).catch(() => null);
      this.cache.set(id, p);
    }
    const tex = await p;
    if (this.current !== id) return false;
    this.uniforms.uMap.value = tex;
    return !!tex;
  }

  /** A photographed landscape is chosen and loaded. */
  get ready(): boolean {
    return this.current !== 'auto' && !!this.uniforms.uMap.value;
  }
}
