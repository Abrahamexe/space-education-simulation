import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, LinearMipmapLinearFilter, Matrix3, Mesh, PerspectiveCamera, Points, Scene, ShaderMaterial, SphereGeometry, Vector3, type Texture } from 'three';
import { aberrate, type Moment } from '../../core/relativity';
import { bvToKelvin } from '../../surface/astro';
import { GAL } from '../GalaxyModel';

export interface ShipEffects {
  aberration: boolean;
  colour: boolean;
  brightness: boolean;
  grid: boolean;
}

/** Planck's law at three wavelengths (red, green, blue; nm·K over T), in white of a 6500 K body. */
const PLANCK = /* glsl */ `
const vec3 X = vec3(23587.0, 26160.0, 30942.0);
vec3 blackbody(float t) {
  t = clamp(t, 900.0, 80000.0);
  vec3 x = X / t;
  vec3 w = X / 6500.0;
  // The exponentials' quotient written so that neither can overflow.
  vec3 c = exp(w - x) * (1.0 - exp(-w)) / (1.0 - exp(-x));
  return c / max(c.r, max(c.g, c.b));
}`;

const STAR_VERT = /* glsl */ `
uniform vec3 uShip;
uniform vec3 uWay;
uniform float uSlack;
uniform float uGamma;
uniform float uDpr;
uniform float uPxPerRad;
uniform vec3 uOn; // aberration, colour, brightness
attribute vec2 aStar; // absolute magnitude, temperature
varying vec3 vColor;
varying float vPeak;
${PLANCK}
float logB(float t) {
  float x = X.g / t;
  return -x - log(1.0 - exp(-x));
}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  vec3 r = position - uShip;
  float d = length(r);
  if (d < 1e-6) return;
  vec3 u = r / d;
  // 1 + cos θ from the sum of the two directions: exact behind the ship too.
  float plus = 0.5 * dot(u + uWay, u + uWay);
  float mu = plus - 1.0;
  float q = plus - uSlack * mu;
  float shift = uGamma * q;
  vec3 across = u - mu * uWay;
  float c = 1.0 - uSlack * 0.5 * dot(u - uWay, u - uWay) / q;
  vec3 seen = uOn.x > 0.5 ? normalize(uWay * c + across / shift) : u;
  float m = aStar.x + 5.0 * log(d / 10.0) / 2.302585;
  float t = aStar.y;
  // A star's disc shrinks by the shift, its surface shines as one hotter by the shift: what the eye's green gets of it.
  float gain = uOn.z > 0.5 ? -2.0 * log(shift) + logB(t * shift) - logB(t) : 0.0;
  float flux = exp(clamp(-0.921 * (m - 4.6) + gain, -40.0, 18.0));
  if (flux < 0.006) return;
  gl_Position = projectionMatrix * viewMatrix * vec4(seen * 10.0, 1.0);
  gl_Position.z = 0.0;
  float big = log2(1.0 + flux);
  gl_PointSize = min(2.6 + 2.3 * big, 64.0) * uDpr;
  vPeak = flux < 1.0 ? flux : 1.0 + 0.55 * big;
  // Deeper than on a chart: the tone curve pales the brightest again.
  vColor = pow(blackbody(uOn.y > 0.5 ? t * shift : t), vec3(1.7));
}`;
const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vPeak;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  float core = exp(-r * r * 9.0);
  gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.35 * smoothstep(0.35, 0.0, r)) * core * vPeak, 1.0);
}`;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = (projectionMatrix * viewMatrix * vec4(position, 1.0)).xyww;
}`;
const SKY_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform mat3 uToGal;
uniform vec3 uWay;
uniform vec3 uSide;
uniform vec3 uUp;
uniform float uSlack;
uniform float uGamma;
uniform float uHas;
uniform float uPxAngle;
uniform vec3 uOn;
uniform float uGrid;
uniform sampler2D uPhoto;
uniform vec3 uCloud; // the nebula flown to, from the ship (pc)
uniform vec3 uEast;
uniform vec3 uNorth;
uniform float uHalf; // half its photograph's width there; 0: none
varying vec3 vDir;
const float PI = 3.141592653589793;
${PLANCK}
void main() {
  vec3 seen = normalize(vDir);
  float less = 0.5 * dot(seen - uWay, seen - uWay); // 1 − cos θ′
  float q = uSlack + (1.0 - uSlack) * less;
  float shift = 1.0 / (uGamma * q);
  float cosRest = 1.0 - (2.0 - uSlack) * less / q;
  vec3 rest = normalize(uWay * cosRest + (seen - (1.0 - less) * uWay) * shift);
  vec3 from = uOn.x > 0.5 ? rest : seen;
  float s = uOn.x > 0.5 ? shift : 1.0;
  vec3 g = uToGal * from;
  vec2 uv = vec2(0.5 - atan(g.y, g.x) / (2.0 * PI), 0.5 - asin(clamp(g.z, -1.0, 1.0)) / PI);
  float lod = max(1.0, log2(max(uPxAngle * s * 652.0, 1.0)));
  vec3 c = pow(textureLod(uMap, uv, lod).rgb, vec3(1.0 / 2.2));
  c = max(c - vec3(0.045), vec3(0.0)) * 1.15;
  c /= 1.0 + 1.1 * c;
  c *= 0.45 + 1.1 * smoothstep(0.03, 0.42, dot(c, vec3(0.333)));
  c *= c * 1.2 * uHas;
  if (uHalf > 0.0) {
    // Its photograph stands where the nebula is, at its true width, facing the way back to the Sun.
    float along = dot(from, uWay);
    vec3 at = from * (dot(uCloud, uWay) / max(along, 1e-4)) - uCloud;
    vec2 e = vec2(-dot(at, uEast), dot(at, uNorth)) / uHalf;
    if (along > 0.02 && dot(uCloud, uWay) > 0.0 && max(abs(e.x), abs(e.y)) < 1.0) {
      float edge = 1.0 - smoothstep(0.62, 0.99, length(e));
      vec3 cloud = textureLod(uPhoto, e * 0.5 + 0.5, log2(max(uPxAngle * s * length(uCloud) / uHalf * 2048.0, 1.0))).rgb;
      c = mix(c, vec3(0.0), edge * 0.85) + cloud * edge * 1.15;
    }
  }
  // The band's light is starlight: a body of about 5200 K, shifted as a whole.
  float own = uOn.x > 0.5 ? shift : 1.0 / (uGamma * (uSlack + (1.0 - uSlack) * less));
  vec3 a = X / 5200.0;
  vec3 b = X / (5200.0 * own);
  vec3 k = exp(clamp(a - b, -40.0, 12.0)) * (1.0 - exp(-a)) / (1.0 - exp(-b));
  if (uOn.y < 0.5) k = vec3(k.g);
  if (uOn.z < 0.5) k /= max(max(k.r, k.g), max(k.b, 1e-6));
  c *= min(k, vec3(30.0));
  // The oldest light of all, 2.725 K everywhere at rest: ahead of a fast enough ship it glows.
  float warm = 2.725 * own;
  if (warm > 700.0 && uOn.z > 0.5) c += blackbody(warm) * min(exp(23.0 - X.g / warm), 12.0);
  if (uGrid > 0.0) {
    // Circles every 15° round the way ahead and 24 lines from it, painted on the sky at rest.
    float th = acos(clamp(dot(from, uWay), -1.0, 1.0)) * 12.0 / PI;
    vec2 e = vec2(dot(from, uSide), dot(from, uUp));
    float ln = max(length(e), 1e-5);
    e /= ln;
    float ph = atan(e.y, e.x) * 12.0 / PI;
    float wt = max(fwidth(th), 1e-5);
    float wp = max(length(vec2(length(dFdx(e)), length(dFdy(e)))) * 12.0 / PI, 1e-5);
    float lt = (1.0 - smoothstep(0.4, 1.3, abs(fract(th - 0.5) - 0.5) / wt)) * (1.0 - smoothstep(0.12, 0.4, wt));
    float lp = (1.0 - smoothstep(0.4, 1.3, abs(fract(ph - 0.5) - 0.5) / wp)) * (1.0 - smoothstep(0.12, 0.4, wp));
    float tone = clamp(log2(own) * 0.45, -1.0, 1.0);
    vec3 line = tone > 0.0 ? mix(vec3(0.6, 0.66, 0.74), vec3(0.32, 0.6, 1.0), tone) : mix(vec3(0.6, 0.66, 0.74), vec3(1.0, 0.36, 0.24), -tone);
    c += line * max(lt, lp) * 0.42 * uGrid;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/** The sky from a ship near the speed of light: every star and the Milky Way behind them, shifted and gathered ahead. */
export class StarshipScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(70, 1, 0.1, 200);
  readonly way = new Vector3(0, 0, -1);
  /** Where the ship is (pc, from the Sun). */
  readonly at = new Vector3();
  effects: ShipEffects = { aberration: true, colour: true, brightness: true, grid: false };
  private moment: Moment | null = null;
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  private stars: Points<BufferGeometry, ShaderMaterial> | null = null;
  private grid = 0;

  constructor() {
    const shared = { uWay: { value: this.way }, uSlack: { value: 1 }, uGamma: { value: 1 }, uOn: { value: new Vector3(1, 1, 1) } };
    const x = GAL.centre.clone().normalize();
    this.sky = new Mesh(
      new SphereGeometry(50, 48, 32),
      new ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: {
          ...shared,
          uMap: { value: null as Texture | null },
          uToGal: { value: new Matrix3().set(x.x, x.y, x.z, GAL.ys.x, GAL.ys.y, GAL.ys.z, GAL.n.x, GAL.n.y, GAL.n.z) },
          uSide: { value: new Vector3() },
          uUp: { value: new Vector3() },
          uHas: { value: 0 },
          uPxAngle: { value: 0.001 },
          uGrid: { value: 0 },
          uPhoto: { value: null as Texture | null },
          uCloud: { value: new Vector3() },
          uEast: { value: new Vector3() },
          uNorth: { value: new Vector3() },
          uHalf: { value: 0 },
        },
        side: BackSide,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.starMaterial = new ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      uniforms: { ...shared, uShip: { value: this.at }, uDpr: { value: 1 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    });
  }

  private readonly starMaterial: ShaderMaterial;

  set map(t: Texture) {
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.needsUpdate = true;
    this.sky.material.uniforms.uMap.value = t;
    this.sky.material.uniforms.uHas.value = 1;
  }

  private cloud: Vector3 | null = null;

  /** The nebula flown to: its photograph, north up, `width` pc across. */
  setCloud(c: { at: Vector3; photo: Texture; width: number; north: Vector3 } | null): void {
    const u = this.sky.material.uniforms;
    this.cloud = c?.at.clone() ?? null;
    u.uHalf.value = c ? c.width / 2 : 0;
    u.uPhoto.value = c?.photo ?? null;
    if (!c) return;
    const d = c.at.clone().normalize();
    const n = c.north.clone().addScaledVector(d, -c.north.dot(d)).normalize();
    (u.uNorth.value as Vector3).copy(n);
    // Seen from the Sun with north up, east lies to the left.
    (u.uEast.value as Vector3).crossVectors(n, d);
  }

  /** `aim`: the star flown to, put where the card says it is (its measured distances differ from list to list). */
  setStars(table: { pos: Float32Array; absMag: Float32Array; bv: Float32Array }, aim: { at: Vector3; absMag: number; kelvin: number } | null): void {
    const n = table.absMag.length;
    const pos = new Float32Array((n + 2) * 3);
    pos.set(table.pos);
    const star = new Float32Array((n + 2) * 2);
    let bright = -1;
    const u = aim?.at.clone().normalize();
    for (let i = 0; i < n; i++) {
      star[i * 2] = table.absMag[i];
      star[i * 2 + 1] = bvToKelvin(table.bv[i]);
      if (!u || !aim) continue;
      const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const d = Math.hypot(x, y, z);
      if (x * u.x + y * u.y + z * u.z < d * 0.999995 || Math.abs(d / aim.at.length() - 1) > 0.35) continue;
      if (Math.abs(table.absMag[i] - aim.absMag) > 2.5) continue;
      if (bright < 0 || table.absMag[i] < table.absMag[bright]) bright = i;
    }
    const put = (i: number, at: Vector3, mag: number, t: number) => {
      at.toArray(pos, i * 3);
      star[i * 2] = mag;
      star[i * 2 + 1] = t;
    };
    // The Sun is in no catalogue of stars.
    put(n, new Vector3(), 4.83, 5772);
    if (aim) {
      if (bright >= 0) star[bright * 2] = 40;
      put(n + 1, aim.at, aim.absMag, aim.kelvin);
    } else put(n + 1, new Vector3(1e6, 0, 0), 40, 5000);
    this.dropStars();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aStar', new BufferAttribute(star, 2));
    this.stars = new Points(g, this.starMaterial);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 1;
    this.scene.add(this.stars);
  }

  private dropStars(): void {
    if (!this.stars) return;
    this.scene.remove(this.stars);
    this.stars.geometry.dispose();
    this.stars = null;
  }

  set(m: Moment, at: Vector3): void {
    this.moment = m;
    this.at.copy(at);
    if (this.cloud) (this.sky.material.uniforms.uCloud.value as Vector3).copy(this.cloud).sub(at);
  }

  /** The eye turned so far from the way ahead (rad). */
  look(yaw: number, pitch: number, up: Vector3): void {
    const { way, camera } = this;
    const side = new Vector3().crossVectors(way, up).normalize();
    const top = new Vector3().crossVectors(side, way);
    (this.sky.material.uniforms.uSide.value as Vector3).copy(side);
    (this.sky.material.uniforms.uUp.value as Vector3).copy(top);
    const dir = way.clone().multiplyScalar(Math.cos(yaw) * Math.cos(pitch)).addScaledVector(side, Math.sin(yaw) * Math.cos(pitch)).addScaledVector(top, Math.sin(pitch));
    camera.up.copy(top);
    camera.position.set(0, 0, 0);
    camera.lookAt(dir);
  }

  update(dt: number): void {
    const m = this.moment;
    if (!m) return;
    const [w, h] = [window.innerWidth, window.innerHeight];
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const u = this.sky.material.uniforms;
    u.uSlack.value = m.slack;
    u.uGamma.value = m.gamma;
    const e = this.effects;
    (u.uOn.value as Vector3).set(Number(e.aberration), Number(e.colour), Number(e.brightness));
    this.grid += (Number(e.grid) - this.grid) * Math.min(1, dt * 5);
    u.uGrid.value = this.grid < 0.01 ? 0 : this.grid;
    u.uPxAngle.value = (this.camera.fov * Math.PI) / 180 / h;
    this.starMaterial.uniforms.uDpr.value = window.devicePixelRatio;
  }

  /** How much its light was raised or lowered, for the thing `seen` was last asked of. */
  shift = 1;

  /** Where a thing at rest there is seen from the ship (unit). */
  seen(p: Vector3, out: Vector3): Vector3 {
    out.copy(p).sub(this.at).normalize();
    if (!this.moment) return out;
    const cos = out.dot(this.way);
    const { cos: c, shift } = aberrate(cos, this.moment);
    this.shift = shift;
    if (!this.effects.aberration) return out;
    out.addScaledVector(this.way, -cos);
    if (out.lengthSq() < 1e-16) return out.copy(this.way).multiplyScalar(cos > 0 ? 1 : -1);
    return out.normalize().multiplyScalar(Math.sqrt(Math.max(0, 1 - c * c))).addScaledVector(this.way, c);
  }

  rest(): void {
    this.dropStars();
  }
}
