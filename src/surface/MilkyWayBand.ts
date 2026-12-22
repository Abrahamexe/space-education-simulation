import { AdditiveBlending, BackSide, LinearMipmapLinearFilter, Matrix3, Mesh, ShaderMaterial, SphereGeometry, type Texture } from 'three';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * The Milky Way on the surface sky: ESO/S. Brunier's all-sky panorama (eso0932a, CC BY 4.0; galactic
 * equirect, u = 0.5 − l/2π, v = 0.5 − b/π) with its stars filtered out (the catalogue draws them). It shows only where the sky
 * is dark enough: the HUD's limiting magnitude fades it from Bortle 1 (bright, structured) to
 * Bortle 6 (gone), and air mass dims it near the horizon.
 */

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
uniform mat3 uViewToGal;
uniform float uK;
uniform float uLod;
uniform float uKnee;
varying vec3 vDir;
const float PI = 3.141592653589793;
void main() {
  vec3 d = normalize(vDir);
  vec3 g = uViewToGal * d;
  float l = atan(g.y, g.x);
  float b = asin(clamp(g.z, -1.0, 1.0));
  vec2 uv = vec2(0.5 - l / (2.0 * PI), 0.5 - b / PI);
  // ESO's panorama (stars already filtered out, scripts/build-milkyway.mjs), stretched in display
  // space so the faint outer band shows; the photo's sky background is taken off.
  vec3 c = pow(textureLod(uMap, uv, uLod).rgb, vec3(1.0 / 2.2));
  c = max(c - vec3(0.045), vec3(0.0)) * 1.15;
  // A soft knee: the bright clouds stop short of white, so the stars over them still show.
  c /= 1.0 + uKnee * c;
  // The eye sees the band nearly colourless (rod vision); keep the bulge's warmth and the arms' cool light.
  // Deepen the dust lanes: the band reads as structure, not as a smear.
  c *= 0.45 + 1.1 * smoothstep(0.03, 0.42, dot(c, vec3(0.333)));
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(lum) * vec3(0.94, 0.97, 1.04), c, 0.7);
  float h = max(d.y, 0.0);
  float X = 1.0 / (h + 0.50572 * pow(degrees(asin(h)) + 6.07995, -1.6364));
  float ext = pow(10.0, -0.4 * 0.25 * (min(X, 30.0) - 1.0));
  gl_FragColor = vec4(c * uK * ext, 1.0);
}
`;

export class MilkyWayBand {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(45, 96, 48),
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...projUniforms,
          uMap: { value: null as Texture | null },
          uViewToGal: { value: new Matrix3() },
          uK: { value: 0 },
          // A soft silhouette behind the stars: blurred, and its bright clouds stop short of white.
          uLod: { value: 1.3 },
          uKnee: { value: 1.1 },
        },
        side: BackSide,
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  setTexture(t: Texture): void {
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.needsUpdate = true;
    this.mesh.material.uniforms.uMap.value = t;
    this.mesh.visible = true;
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }
}
