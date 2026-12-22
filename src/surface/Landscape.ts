import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3, type Texture } from 'three';
import type { Loader } from '../core/Loader';
import { tx } from '../i18n/core.ts';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * The ground: photographed landscapes round the observer, Poly Haven 360° panoramas (CC0) with the sky
 * cut out (scripts/build-landscapes.mjs). The picture keeps its daylight colours; here it is lit by the
 * night's own light and graded as the dark-adapted eye sees it: little colour, bluish. Stars show through
 * the gaps between leaves. Until the picture is in, everything under the horizon is plain dark ground.
 * 'auto' picks by the height of the place.
 */

export type LandscapeId = 'auto' | 'meadow' | 'forest' | 'mountain' | 'plateau' | 'lake';
export const LANDSCAPES: { id: LandscapeId; name: string }[] = [
  { id: 'auto', name: tx('Yere göre (otomatik)') },
  { id: 'meadow', name: tx('Ağaçlı yayla') },
  { id: 'forest', name: tx('Orman') },
  { id: 'mountain', name: tx('Dağ eteği') },
  { id: 'plateau', name: tx('Yüksek plato') },
  { id: 'lake', name: tx('Göl kıyısı') },
];
type PhotoId = Exclude<LandscapeId, 'auto'>;

/** Altitude (degrees) of the pictures' top row; trees reach the zenith in the forest. */
const TOP_DEG: Record<PhotoId, number> = { meadow: 60, forest: 90, mountain: 60, plateau: 60, lake: 60 };

/** The surroundings that suit a place, by its height above the sea. */
export function landscapeFor(heightM: number): PhotoId {
  if (heightM >= 2200) return 'plateau';
  if (heightM >= 700) return 'mountain';
  return heightM < 60 ? 'lake' : 'meadow';
}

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
uniform float uTop;
uniform float uHasMap;
varying vec3 vDir;
const float PI = 3.141592653589793;
const float BOTTOM = -0.7853982;
void main() {
  vec3 d = normalize(vDir);
  float az = atan(d.x, -d.z);
  float alt = asin(clamp(d.y, -1.0, 1.0));
  // Night's own light, with a floor so shapes still read on the darkest night.
  vec3 light = max(uAmbient, vec3(0.017, 0.021, 0.03));
  vec4 t = vec4(vec3(0.05), smoothstep(0.002, -0.002, alt));
  if (uHasMap > 0.5) {
    // Screen-space steps of the longitude jump at the seam: take them from the direction instead.
    float u = az / (2.0 * PI);
    vec2 uv = vec2(u, (alt - BOTTOM) / (uTop - BOTTOM));
    float du = fwidth(fract(u + 0.5)) < fwidth(fract(u)) ? dFdx(fract(u + 0.5)) : dFdx(fract(u));
    float dv = fwidth(fract(u + 0.5)) < fwidth(fract(u)) ? dFdy(fract(u + 0.5)) : dFdy(fract(u));
    t = textureGrad(uMap, vec2(fract(u), clamp(uv.y, 0.001, 0.999)), vec2(du, dFdx(uv.y)), vec2(dv, dFdy(uv.y)));
    if (alt > uTop) t = vec4(0.0);
  }
  if (t.a < 0.004) discard;
  // The dark-adapted eye: shapes in blue-grey, only a trace of the daylight colour.
  float lum = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 night = mix(lum * vec3(0.68, 0.88, 1.3), t.rgb, 0.3);
  // Mid-grey (0.18) in the picture → the light of the night.
  vec3 c = night / 0.18 * light * 0.85;
  // Distant ground melts into the horizon's haze; the ground at one's feet sinks into the dark.
  c = mix(c, uHaze, exp(-abs(alt) * 55.0) * 0.35);
  c *= mix(0.12, 1.0, smoothstep(BOTTOM, -0.12, alt));
  gl_FragColor = vec4(c * t.a, t.a);
}
`;

export class Landscape {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  current: PhotoId | null = null;
  /** 8K pictures (off on low quality or small GPUs). */
  sharp = true;
  private readonly cache = new Map<string, Promise<Texture | null>>();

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
          uTop: { value: Math.PI / 3 },
          uHasMap: { value: 0 },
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
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }

  /** Switch to a landscape; resolves once its picture is on (false if it failed to load). */
  async set(id: PhotoId): Promise<boolean> {
    this.current = id;
    const file = `${id}_${this.sharp && this.loader.renderer.capabilities.maxTextureSize >= 8192 ? '8k' : '4k'}`;
    let p = this.cache.get(file);
    if (!p) {
      p = this.loader.loadDeferred(`textures/surface/landscapes/${file}.webp`, { wrapRepeatS: true }).catch(() => null);
      this.cache.set(file, p);
    }
    const tex = await p;
    if (this.current !== id) return false;
    // One picture on the GPU at a time (an 8K one takes over 100 MB).
    const old = this.uniforms.uMap.value as Texture | null;
    if (old && old !== tex) old.dispose();
    this.uniforms.uMap.value = tex;
    this.uniforms.uTop.value = (TOP_DEG[id] * Math.PI) / 180;
    this.uniforms.uHasMap.value = tex ? 1 : 0;
    return !!tex;
  }

  /** The chosen picture is on. */
  get ready(): boolean {
    return !!this.uniforms.uMap.value;
  }
}
