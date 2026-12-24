import { AdditiveBlending, BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * The dusty sky of Mars. Not a scattering model: the colours of the rovers' pictures (butterscotch by
 * day, a blue glow round the low Sun, since the fine dust throws blue light forward), over the angles from
 * the Sun and the horizon.
 */
export const DUST_SKY = /* glsl */ `
vec3 dustSky(vec3 d, vec3 s) {
  float day = smoothstep(-0.2, 0.1, s.y);
  float up = max(d.y, 0.0);
  float low = 1.0 - smoothstep(0.04, 0.4, s.y);
  float c = max(dot(d, s), 0.0);
  vec3 base = mix(vec3(0.50, 0.34, 0.205), vec3(0.255, 0.165, 0.098), 1.0 - exp(-up * 2.6));
  base *= mix(0.16, 1.0, smoothstep(-0.05, 0.45, s.y)) * day * day;
  vec3 near = mix(vec3(1.0, 0.84, 0.66), vec3(0.42, 0.60, 0.86), low);
  float glow = pow(c, 9.0) * 0.22 + pow(c, 60.0) * 0.45 + pow(c, 500.0) * 0.8;
  // At sunset the glow lies along the horizon more than above it.
  glow *= mix(1.0, exp(-up * 2.2), low);
  return base * (1.0 - 0.45 * low * pow(c, 5.0)) + near * glow * day * mix(0.55, 0.42, low);
}
`;

export class DustSky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(60, 96, 64),
      new ShaderMaterial({
        vertexShader: `${SKY_PROJECT}
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = skyProject(modelViewMatrix * vec4(position, 1.0)).xyww;
}`,
        fragmentShader: `${DUST_SKY}
uniform vec3 uSun;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  gl_FragColor = vec4(dustSky(d, uSun), 1.0);
}`,
        uniforms: { ...projUniforms, uSun: { value: new Vector3(0, 1, 0) } },
        side: BackSide,
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.renderOrder = 50;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
}
