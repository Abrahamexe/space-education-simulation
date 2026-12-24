import { LinearMipmapLinearFilter, Matrix3, Mesh, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, Vector4, type Texture } from 'three';

/**
 * Two black holes (or neutron stars) and the starry sky behind them, bent: light is followed step by step past both,
 * each bending it as a hole at rest does (Schwarzschild, exact for one; their sum is an approximation for two).
 * Lengths are in GM/c² of the pair, so the picture is the same for any mass.
 */
const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D uSky;
uniform sampler2D uGlow;
uniform float uHasGlow;
uniform mat3 uToGal;
uniform float uPx;
uniform float uTurn;
uniform float uHas;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uTop;
uniform vec3 uFront;
uniform vec2 uLens;
uniform vec4 uA; // place, horizon (or star) radius
uniform vec4 uB;
uniform vec2 uMass;
uniform vec2 uStar; // 1: a neutron star, with a surface
uniform float uPhase; // of the wave leaving now
uniform float uOmega; // its turning, and how fast that grows
uniform float uSlope;
uniform float uStrength;
uniform float uFront0; // waves have come this far
uniform float uWaves;
varying vec2 vUv;
const float PI = 3.141592653589793;

vec3 sky(vec3 d) {
  vec3 g = uToGal * d;
  vec2 uv = vec2(0.5 - atan(g.y, g.x) / (2.0 * PI), 0.5 + asin(clamp(g.z, -1.0, 1.0)) / PI);
  // How much sky one pixel holds after the bending, from the direction itself (the map has a seam, it has none).
  float spread = max(length(dFdx(d)), length(dFdy(d)));
  float lod = clamp(log2(spread * 8192.0 / (2.0 * PI)), 0.0, 9.0);
  vec3 c = textureLod(uSky, uv, lod).rgb;
  // Stars from the one map, the soft band of the Milky Way from the finer one.
  float l = max(c.r, max(c.g, c.b));
  vec3 s = c * smoothstep(0.03, 0.3, l) * 5.0;
  vec3 b = pow(textureLod(uGlow, vec2(uv.x, 1.0 - uv.y), max(lod - 1.0, 0.0)).rgb, vec3(1.0 / 2.2));
  b = max(b - vec3(0.04), vec3(0.0)) * 1.15;
  b *= 0.4 + 1.2 * smoothstep(0.03, 0.42, dot(b, vec3(0.333)));
  // Lifted as by a long exposure: what bends is the sky, so it has to be seen.
  return s * uHas + b * b * 1.15 * uHasGlow;
}

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

/** A neutron star's surface: a dark edge, hotter caps where its field comes out, faint mottling (all drawn, none measured). */
vec3 star(vec3 n, vec3 dir, float seed) {
  float mu = max(dot(n, -dir), 0.0);
  float c = cos(uTurn);
  float s = sin(uTurn);
  vec3 q = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
  float mott = noise(q * 19.0 + seed) * 0.6 + noise(q * 47.0 + seed) * 0.4;
  float cap = smoothstep(0.8, 1.0, abs(dot(q, normalize(vec3(0.45, 0.85, 0.1)))));
  float heat = 0.34 + 0.12 * (mott - 0.5) + 0.66 * cap * cap;
  vec3 col = mix(vec3(0.1, 0.24, 0.72), vec3(0.62, 0.84, 1.0), clamp(heat, 0.0, 1.0));
  return col * (0.05 + 1.1 * pow(mu, 1.25)) * (0.45 + 1.5 * heat);
}

/** The wave in the orbit's plane: two arms, wound by its own travel at the speed of light. */
vec3 ripple(vec3 p, float far, vec3 v) {
  float r = length(p.xz);
  if (r < 2.5 || r > uFront0) return vec3(0.0);
  float ph = uPhase - uOmega * r + 0.5 * uSlope * r * r - 2.0 * atan(p.z, p.x);
  float h = sin(ph);
  // Drawn as on a map: sixteen fine lines to a wave, lit where space is stretched or squeezed most.
  float k = ph * 16.0 / (2.0 * PI);
  float grad = length(vec2(uOmega - uSlope * r, 2.0 / r)) * 16.0 / (2.0 * PI);
  // One pixel, laid on the plane: longer where it is seen edge on.
  float px = uPx * far * grad / max(abs(v.y), 0.12);
  float line = (1.0 - smoothstep(0.5 * px, 1.7 * px, abs(fract(k) - 0.5))) * (1.0 - smoothstep(0.1, 0.5, px));
  float ink = line * (0.16 + 0.84 * h * h) + 0.05 * h * h * h * h;
  float fade = uStrength * smoothstep(2.5, 7.0, r) * (1.0 - smoothstep(34.0, 62.0, r)) * (1.0 - smoothstep(uFront0 - 6.0, uFront0, r));
  return mix(vec3(1.0, 0.56, 0.3), vec3(0.4, 0.72, 1.0), smoothstep(-0.35, 0.35, h)) * ink * fade * 14.0 / (r + 9.0);
}

void main() {
  vec3 v = normalize(uFront + uRight * vUv.x * uLens.x + uTop * vUv.y * uLens.y);
  vec3 p = uEye;
  vec3 v0 = v;
  vec3 glow = vec3(0.0);
  vec3 waves = vec3(0.0);
  float way = 0.0;
  bool hit = false;
  for (int i = 0; i < 220; i++) {
    vec3 a = p - uA.xyz;
    vec3 b = p - uB.xyz;
    float ra = length(a);
    float rb = length(b);
    if (ra < uA.w) { hit = true; if (uStar.x > 0.5) glow += star(a / ra, v, 0.0); break; }
    if (rb < uB.w) { hit = true; if (uStar.y > 0.5) glow += star(b / rb, v, 9.0); break; }
    float far = length(p);
    if (far > 70.0 && dot(p, v) > 0.0) break;
    float ds = clamp(min(ra - uA.w * 0.9, rb - uB.w * 0.9) * 0.16, 0.02, 5.0);
    // Photon path round a hole of mass m: r″ = −3 m h² r / r⁵.
    vec3 ca = cross(a, v);
    vec3 cb = cross(b, v);
    vec3 acc = -3.0 * uMass.x * dot(ca, ca) * a / (ra * ra * ra * ra * ra) - 3.0 * uMass.y * dot(cb, cb) * b / (rb * rb * rb * rb * rb);
    vec3 next = p + v * ds + 0.5 * acc * ds * ds;
    v = normalize(v + acc * ds);
    if (uWaves > 0.0 && p.y * next.y < 0.0) {
      vec3 q = mix(p, next, p.y / (p.y - next.y));
      // Drawn once: light that has gone round a hole carries too fine a copy of the lines. Close by they give way to the hole.
      float clear = smoothstep(2.2, 5.5, length(q - uA.xyz) / uA.w) * smoothstep(2.2, 5.5, length(q - uB.xyz) / uB.w);
      waves += ripple(q, way, v) * uWaves * clear * smoothstep(0.1, 0.72, dot(v, v0));
    }
    way += ds;
    p = next;
  }
  vec3 c = hit ? vec3(0.0) : sky(v);
  gl_FragColor = vec4(c + glow + waves * (hit ? 0.12 : 0.7), 1.0);
}`;

export interface MergerState {
  /** Places in the orbit's plane, in GM/c² of the pair; radii of horizon or surface; masses as shares of the whole. */
  a: Vector4;
  b: Vector4;
  masses: readonly [number, number];
  stars: readonly [boolean, boolean];
  phase: number;
  omega: number;
  slope: number;
  strength: number;
  /** How far the waves shown have come. */
  reach: number;
}

/** Scene to galactic axes: from where the scene opens, the band of the Milky Way leans behind the pair, its bright middle off to a side. */
function aslant(): Matrix3 {
  const x = new Vector3(-0.1, 0.25, -0.96).normalize();
  const z = new Vector3(0.45, 0.82, -0.3).addScaledVector(x, -new Vector3(0.45, 0.82, -0.3).dot(x)).normalize();
  const y = new Vector3().crossVectors(z, x);
  return new Matrix3().set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);
}

export class MergerScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(42, 1, 0.1, 200);
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  waves = true;
  private shown = 1;

  constructor() {
    const v = () => new Vector3();
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uSky: { value: null as Texture | null }, uHas: { value: 0 }, uGlow: { value: null as Texture | null }, uHasGlow: { value: 0 }, uPx: { value: 0.001 }, uTurn: { value: 0 },
          // The band of the Milky Way crosses the picture aslant, the Galaxy's bright middle behind the pair.
          uToGal: { value: aslant() },
          uEye: { value: v() }, uRight: { value: v() }, uTop: { value: v() }, uFront: { value: v() }, uLens: { value: { x: 1, y: 1 } },
          uA: { value: new Vector4(6, 0, 0, 1) }, uB: { value: new Vector4(-6, 0, 0, 1) }, uMass: { value: { x: 0.5, y: 0.5 } }, uStar: { value: { x: 0, y: 0 } },
          uPhase: { value: 0 }, uOmega: { value: 0 }, uSlope: { value: 0 }, uStrength: { value: 0 }, uFront0: { value: 0 }, uWaves: { value: 1 },
        },
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    const map = (file: string, name: string, has: string) =>
      new TextureLoader().load(`${import.meta.env.BASE_URL}textures/${file}`, (t) => {
        t.colorSpace = SRGBColorSpace;
        t.wrapS = RepeatWrapping;
        t.minFilter = LinearMipmapLinearFilter;
        t.anisotropy = 4;
        this.mesh.material.uniforms[name].value = t;
        this.mesh.material.uniforms[has].value = 1;
      });
    map('stars/8k_stars_milky_way.jpg', 'uSky', 'uHas');
    map('surface/milkyway-eso-4k.jpg', 'uGlow', 'uHasGlow');
  }

  /** The eye round the pair: angles (rad), distance (GM/c²). `lift`: the middle of the picture moved up, of its height. */
  look(yaw: number, pitch: number, dist: number, lift: number): void {
    const { camera } = this;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.position.set(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const u = this.mesh.material.uniforms;
    const t = Math.tan((camera.fov * Math.PI) / 360);
    (u.uEye.value as Vector3).copy(camera.position);
    camera.matrixWorld.extractBasis(u.uRight.value as Vector3, u.uTop.value as Vector3, u.uFront.value as Vector3);
    (u.uFront.value as Vector3).negate().addScaledVector(u.uTop.value as Vector3, -lift * 2 * t);
    u.uLens.value = { x: t * camera.aspect, y: t };
    u.uPx.value = (2 * t) / window.innerHeight;
  }

  set(s: MergerState, dt: number): void {
    const u = this.mesh.material.uniforms;
    (u.uA.value as Vector4).copy(s.a);
    (u.uB.value as Vector4).copy(s.b);
    u.uMass.value = { x: s.masses[0], y: s.masses[1] };
    u.uStar.value = { x: Number(s.stars[0]), y: Number(s.stars[1]) };
    u.uTurn.value = s.phase * 0.5;
    u.uPhase.value = s.phase % (2 * Math.PI);
    u.uOmega.value = s.omega;
    u.uSlope.value = s.slope;
    u.uStrength.value = s.strength;
    u.uFront0.value = s.reach;
    this.shown += (Number(this.waves) - this.shown) * Math.min(1, dt * 5);
    u.uWaves.value = this.shown < 0.01 ? 0 : this.shown;
  }
}
