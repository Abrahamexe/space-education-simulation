import { AdditiveBlending, BackSide, LinearMipmapLinearFilter, Matrix3, Mesh, ShaderMaterial, SphereGeometry, type Texture } from 'three';

/**
 * The Milky Way's diffuse band on the surface sky: the solar view's galactic panorama (Solar System
 * Scope, galactic equirect, u = 0.5 − l/2π, v = 0.5 − b/π), read from a blurred mip level so its
 * baked-in stars melt into the glow (the catalogue draws the real ones). It shows only where the sky
 * is dark enough: the HUD's limiting magnitude fades it from Bortle 1 (bright, structured) to
 * Bortle 6 (gone), and air mass dims it near the horizon.
 */

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform mat3 uViewToGal;
uniform float uK;
uniform float uLod;
varying vec3 vDir;
const float PI = 3.141592653589793;
void main() {
  vec3 d = normalize(vDir);
  vec3 g = uViewToGal * d;
  float l = atan(g.y, g.x);
  float b = asin(clamp(g.z, -1.0, 1.0));
  vec2 uv = vec2(0.5 - l / (2.0 * PI), 0.5 - b / PI);
  // The panorama's band is faint (≈ 2–3 % of full scale; the Galactic Centre ≈ 8 %): stretch it in
  // display (sRGB-like) space, structure from a lightly blurred level, glow from a heavily blurred one.
  // Broad glow only: a 5×5 tent at a moderate level, wide enough to melt the panorama's own stars
  // (the catalogue draws the real ones) yet keep the dark lanes of the Great Rift.
  vec3 glow = vec3(0.0);
  // Equal steps on the sky: a texel spans cos(b) less longitude away from the band.
  vec2 px = vec2(1.0 / 256.0 / max(cos(b), 0.15), 1.0 / 128.0);
  float wsum = 0.0;
  for (int i = -2; i <= 2; i++) {
    for (int j = -2; j <= 2; j++) {
      float w = (3.0 - abs(float(i))) * (3.0 - abs(float(j)));
      glow += pow(textureLod(uMap, uv + vec2(float(i), float(j)) * px, uLod).rgb, vec3(1.0 / 2.2)) * w;
      wsum += w;
    }
  }
  glow /= wsum;
  vec3 c = max(glow - vec3(0.016), vec3(0.0)) * 1.3;
  // The eye sees the band nearly colourless (rod vision); keep a hint of the bulge's warmth.
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(lum) * vec3(1.0, 0.96, 0.9), c, 0.25);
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
          uMap: { value: null as Texture | null },
          uViewToGal: { value: new Matrix3() },
          uK: { value: 0 },
          uLod: { value: 3 },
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
