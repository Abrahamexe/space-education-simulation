import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

/**
 * The ground: everything below a low, gently rolling horizon line (≤ 1°) is earth, lit by the sky
 * (ambient from the same adaptation as the sky) and hazed towards the horizon. Drawn over the sky
 * and every body, so what is below the horizon is hidden, as from a field.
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
uniform vec3 uAmbient;
uniform vec3 uHaze;
uniform float uPxPerRad;
varying vec3 vDir;
const float DEG = 0.017453292519943295;

float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}

void main() {
  vec3 d = normalize(vDir);
  float alt = asin(clamp(d.y, -1.0, 1.0));
  float az = atan(d.x, -d.z);
  float a = az / DEG + 180.0;
  // Seam-free rolling hills: noise on the unit circle of azimuth.
  float hills = 0.0;
  hills += noise(a / 23.0) * 0.55;
  hills += noise(a / 7.0 + 31.0) * 0.25;
  hills += noise(a / 2.3 + 77.0) * 0.08;
  // Join 360° back to 0°.
  float w = smoothstep(340.0, 360.0, a);
  float hills0 = noise(0.0) * 0.55 + noise(31.0) * 0.25 + noise(77.0) * 0.08;
  hills = mix(hills, hills0, w);
  float hor = (hills * 1.1 - 0.15) * DEG;
  float edge = 1.0 / max(uPxPerRad, 1.0);
  float ground = smoothstep(hor + edge, hor - edge, alt);
  if (ground <= 0.0) discard;
  // Darker straight down, hazier towards the horizon line.
  float depth = clamp(-(alt - hor) / (2.5 * DEG), 0.0, 1.0);
  vec3 c = mix(uHaze, uAmbient, pow(depth, 0.5));
  gl_FragColor = vec4(c * ground, ground);
}
`;

export class Ground {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(10, 128, 48, 0, Math.PI * 2, Math.PI / 2 - 0.05, Math.PI / 2 + 0.05),
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uAmbient: { value: new Vector3(0.02, 0.025, 0.02) },
          uHaze: { value: new Vector3(0.05, 0.06, 0.08) },
          uPxPerRad: { value: 1000 },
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
}
