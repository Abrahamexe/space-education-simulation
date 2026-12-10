import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * The ground and the skyline. Below a horizon line made of the place's own shapes: low rolling hills
 * everywhere; tree crowns in forest patches out in the country; blocks of buildings, with a few lit
 * windows at night, in towns and cities (how much of each follows the site's Bortle class, the
 * arrangement a seed from the coordinates). The ground is lit by the sky in the same units as the sky
 * and hazed towards the horizon. Drawn over the sky and every body, so what is below is hidden.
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
uniform vec3 uAmbient;
uniform vec3 uHaze;
uniform float uPxPerRad;
uniform float uTrees;
uniform float uCity;
uniform float uSeed;
uniform float uNight;
varying vec3 vDir;
const float DEG = 0.017453292519943295;

float hash(float n) { return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453); }
float noise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}
/** Smooth periodic noise in azimuth (degrees, 0…360) so 360° meets 0°. */
float pnoise(float a, float scale) {
  float t = a / 360.0;
  float n = 360.0 / scale;
  float i = floor(t * n);
  float f = fract(t * n);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(mod(i, n)), hash(mod(i + 1.0, n)), f);
}

float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec3 d = normalize(vDir);
  float alt = asin(clamp(d.y, -1.0, 1.0)) / DEG;
  float a = atan(d.x, -d.z) / DEG + 180.0;

  // Hills: a few hundred metres of relief a few km off.
  float hills = pnoise(a, 23.0) * 0.55 + pnoise(a, 7.0) * 0.25 + pnoise(a, 2.3) * 0.08;
  hills = hills * 1.1 - 0.15;

  // Trees: forest patches with irregular crowns (each crown ~1°, 2–4° tall at ~100 m).
  float forest = smoothstep(0.45, 0.6, pnoise(a, 40.0));
  // Crowns: pointed conifers mixed with rounder broadleaf trees, each about a degree wide.
  float tw = 0.7 + 0.6 * hash(floor(a / 0.9) + 50.0);
  float tf = fract(a / tw);
  float conifer = 1.0 - abs(tf - 0.5) * 2.0;
  float broad = sqrt(max(0.0, 1.0 - pow((tf - 0.5) * 2.0, 2.0)));
  float crown = 0.35 + 0.65 * mix(broad, conifer, step(0.5, hash(floor(a / tw) + 9.0)));
  float trees = hills + uTrees * forest * (1.2 + 2.4 * pnoise(a, 9.0)) * crown;

  // Buildings: flat-topped blocks 0.6–2.5° wide, taller in the city, in districts round the horizon.
  float w = 0.6 + 1.9 * hash(floor(a / 2.5) + 300.0);
  float bin = floor(a / w);
  float district = smoothstep(0.3, 0.45, pnoise(a, 55.0) + uCity * 0.35);
  float hb = uCity * district * (0.8 + 6.0 * pow(hash(bin + 17.0), 2.0));
  float building = hills + hb;

  float hor = max(hills, max(trees, building)) * DEG;
  float edge = 1.0 / max(uPxPerRad, 1.0);
  float ground = smoothstep(hor + edge, hor - edge, alt * DEG);
  if (ground <= 0.0) discard;

  // Darker straight down, hazier towards the horizon line.
  float depth = clamp(-(alt - hills) / 2.5, 0.0, 1.0);
  // The ground has a face: seen from 1.7 m up, the plane below the horizon carries fields, scrub and
  // bare patches (value noise on the ground plane), fading into haze with distance.
  float below = max(-d.y, 0.004);
  vec2 gp = d.xz / below * 1.7;
  float dist = 1.7 / below;
  float tex = 0.5 * n2(gp * 0.45) + 0.3 * n2(gp * 1.9) + 0.2 * n2(gp * 8.0);
  vec3 tint = mix(vec3(1.0, 0.86, 0.66), vec3(0.66, 1.0, 0.7), smoothstep(0.3, 0.7, n2(gp * 0.07 + 7.0)));
  float city = uCity * 0.5;
  tint = mix(tint, vec3(0.85), city);
  float fade = exp(-dist / 450.0);
  vec3 groundC = uAmbient * tint * mix(1.0, 0.45 + 1.1 * tex, fade);
  vec3 c = mix(uHaze, groundC, pow(depth, 0.5));
  // Silhouettes (trees, buildings) stand dark against the sky.
  float raised = step(hills + 0.05, alt);
  c = mix(c, uAmbient * 0.6, raised);
  // Lit windows: a sparse warm grid on the buildings, at night.
  if (raised > 0.5 && building * DEG >= alt * DEG && uCity > 0.0) {
    vec2 g = vec2(a / 0.16, alt / 0.13);
    vec2 cell = floor(g);
    vec2 f = fract(g);
    float lit = step(0.78, hash(cell.x * 7.13 + cell.y * 91.7));
    float pane = step(0.25, f.x) * step(f.x, 0.75) * step(0.25, f.y) * step(f.y, 0.7);
    c += vec3(1.0, 0.72, 0.38) * 0.12 * lit * pane * uNight;
  }
  gl_FragColor = vec4(c * ground, ground);
}
`;

export class Ground {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(10, 256, 64, 0, Math.PI * 2, Math.PI / 2 - 0.2, Math.PI / 2 + 0.2),
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...projUniforms,
          uAmbient: { value: new Vector3(0.02, 0.025, 0.02) },
          uHaze: { value: new Vector3(0.05, 0.06, 0.08) },
          uPxPerRad: { value: 1000 },
          uTrees: { value: 1 },
          uCity: { value: 0 },
          uSeed: { value: 0 },
          uNight: { value: 0 },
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
