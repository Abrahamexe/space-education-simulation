import {
  AddEquation, AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, Euler, FloatType, GLSL3, MathUtils, Matrix3, Matrix4, Mesh, NearestFilter, OneFactor,
  OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, Points, RedFormat, Scene, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4, type IUniform, type Texture, type WebGLRenderer,
} from 'three';
import { DISC_IMAGE } from '../../config/galaxy';
import { DEEP_SKY, S_STARS } from '../../config/deepsky';
import type { Hole } from '../../config/falls';
import { DiscSky } from '../../galaxy/DiscSky';
import { GAL } from '../../galaxy/GalaxyModel';
import { galaxyNoise } from '../../galaxy/noise';
import { rotationOf, skyFrame, yearNow } from '../../galaxy/objects/common';
import { sStarAt } from '../../galaxy/objects/SgrA';
import { DIRS, IMAGES, newLight, speedAt, SWEEP_MAX, SWEEPS, trace } from '../../physics/blackfall';
import { equatorialToScene } from '../../physics/frames';
import frag from '../../shaders/fall/fall.frag?raw';

const DEG = Math.PI / 180;
/** How high over the gas one falls. */
const LAT = 15 * DEG;
const VERT = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Stars as points: each where its light, bent once, twice or more round the hole, comes in. */
const STAR_VERT = /* glsl */ `
uniform sampler2D uBack;
uniform float uV;
uniform float uWhich;
uniform float uDpr;
uniform float uOpen;
in vec4 aStar; // direction, brightness
in float aHeat;
out vec3 vColor;
out float vPeak;
const float PI = 3.141592653589793;
const vec3 X = vec3(23587.0, 26160.0, 30942.0);
vec3 planck(float t) {
  vec3 x = X / clamp(t, 500.0, 4e6);
  return (exp(X / 6000.0) - 1.0) / max(exp(min(x, 60.0)) - 1.0, 1e-9);
}
float back(int i) { return texelFetch(uBack, ivec2(i, 0), 0).r; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  vec3 d = aStar.xyz;
  float th = acos(clamp(d.z, -1.0, 1.0));
  float s = uWhich < 0.5 ? th : uWhich < 1.5 ? 2.0 * PI - th : 2.0 * PI + th;
  float y = s / ${SWEEP_MAX.toFixed(8)} * ${(IMAGES - 1).toFixed(1)};
  int i = int(y);
  if (i >= ${IMAGES - 2}) return;
  float a0 = back(i);
  float a1 = back(i + 1);
  float a = mix(a0, a1, y - float(i));
  float slope = (a1 - a0) * ${((IMAGES - 1) / SWEEP_MAX).toFixed(6)};
  float mag = min(abs(sin(a) / max(sin(th), 2e-3) * slope), 400.0);
  float g = 1.0 / max(1.0 + uV * cos(a), 1e-3);
  vec3 c = planck(aHeat * g) / planck(aHeat).g;
  float flux = aStar.w * mag * c.g * uOpen;
  if (flux < 0.004) return;
  vec2 f = d.xy / max(length(d.xy), 1e-6) * (uWhich > 0.5 && uWhich < 1.5 ? -1.0 : 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vec3(sin(a) * f, cos(a)) * 10.0, 1.0);
  gl_Position.z = 0.0;
  float big = log2(1.0 + flux);
  gl_PointSize = min(2.3 + 1.5 * big, 22.0) * uDpr;
  vPeak = flux < 1.0 ? flux : 1.0 + 0.5 * big;
  vColor = pow(c / max(c.r, max(c.g, c.b)), vec3(1.25));
}`;
const STAR_FRAG = /* glsl */ `
in vec3 vColor;
in float vPeak;
out vec4 outColor;
uniform float uSeen;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  outColor = vec4(mix(vColor, vec3(1.0), 0.3 * smoothstep(0.35, 0.0, r)) * exp(-r * r * 9.0) * vPeak * uSeen, 1.0);
}`;

const table = (data: Float32Array, w: number, h: number) => {
  const t = new DataTexture(data as Float32Array<ArrayBuffer>, w, h, RedFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
};

/** What one falling into a black hole sees, outside and inside. The picture's frame: +z outwards, y up over the gas. */
export class FallScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(60, 1, 0.1, 100);
  hole: Hole | null = null;
  private readonly light = newLight();
  private readonly tabs = { rays: table(this.light.u, SWEEPS, DIRS), swept: table(this.light.swept, DIRS, 1), back: table(this.light.back, IMAGES, 1) };
  private readonly u: Record<string, IUniform>;
  private readonly sky: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly gas: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly stars: { points: Points<BufferGeometry, ShaderMaterial>[]; geo: BufferGeometry | null } = { points: [], geo: null };
  private readonly around = new DiscSky();
  private place: Vector3 | null = null;
  private last = Number.NaN;

  constructor(private readonly renderer: WebGLRenderer) {
    const val = <T>(value: T) => ({ value });
    this.u = {
      uLook: val(new Matrix3()), uLens: val(new Vector2()), uShift: val(new Vector2()), uPx: val(new Vector2()), uRays: val(this.tabs.rays), uSwept: val(this.tabs.swept), uBack: val(this.tabs.back),
      uEdge: val(3), uR: val(40), uV: val(0.2), uOpen: val(1), uSeen: val(1), uN: val(null), uDpr: val(1),
    };
    const plate = (sky: number, extra: Record<string, IUniform>) => {
      const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
        glslVersion: GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms: { ...this.u, ...extra }, defines: { SKY: sky }, depthTest: false, depthWrite: false,
        // The gas over the stars, by what it lets through.
        ...(sky ? {} : { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
      }));
      m.frustumCulled = false;
      m.renderOrder = sky ? 0 : 2;
      this.scene.add(m);
      return m;
    };
    this.sky = plate(1, { uMap: val(null), uMapGain: val(0), uToSky: val(new Matrix3()), uHaze: val(new Vector4()), uSun: val(new Vector4(0, 0, 1, 0)), uSunLook: val(new Vector3()) });
    this.gas = plate(0, { uFil: val(null), uLat: val(LAT), uGas: val(new Vector4()), uGlow: val(new Vector4()), uTime: val(0), uGrain: val(0) });
    for (let which = 0; which < 3; which++) {
      const p = new Points(new BufferGeometry(), new ShaderMaterial({
        glslVersion: GLSL3, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { ...this.u, uWhich: val(which) }, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
      }));
      p.frustumCulled = false;
      p.renderOrder = 1;
      this.scene.add(p);
      this.stars.points.push(p);
    }
    this.around.quality = { width: 4096, passes: 4, rows: 160 };
  }

  private picture: Promise<void> | null = null;

  async enter(h: Hole): Promise<void> {
    this.picture ??= Promise.all([galaxyNoise(), new TextureLoader().loadAsync(`${import.meta.env.BASE_URL}${DISC_IMAGE.high}`)]).then(([n, t]) => {
      this.u.uN.value = n.smooth;
      this.gas.material.uniforms.uFil.value = n.threads;
      this.around.setPicture(t as Texture);
    });
    await this.picture;
    this.hole = h;
    const s = this.sky.material.uniforms;
    s.uMapGain.value = 0;
    (s.uHaze.value as Vector4).set(0, 0, 0, 0);
    (s.uSunLook.value as Vector3).set(0, 0, 1);
    const { gas } = h;
    (this.gas.material.uniforms.uGas.value as Vector4).set(6, gas.out, gas.thick, gas.clump);
    (this.gas.material.uniforms.uGlow.value as Vector4).set(gas.kelvin, gas.bright, gas.dens, 0.0);

    // The scene's directions of the picture's axes: the gas's plane, and where round it one comes from.
    let axis = GAL.n.clone();
    let from = GAL.xs.clone();
    this.place = null;
    if (h.id === 'sgra') {
      const at = GAL.centre;
      const sky = rotationOf(skyFrame(at.clone().normalize(), at));
      axis = new Vector3(0, Math.cos(10 * DEG), Math.sin(10 * DEG)).applyMatrix3(sky);
      from = at.clone().negate().normalize();
      this.place = at.clone();
      (s.uHaze.value as Vector4).set(0.004, 0.0028, 0.002, 1.2);
    } else if (h.id === 'cygx1') {
      const c = DEEP_SKY.find((d) => d.id === 'cygx1')!;
      this.place = equatorialToScene(c.ra, c.dec).multiplyScalar(c.distPc);
      from = this.place.clone().negate().normalize();
    } else (s.uHaze.value as Vector4).set(0.022, 0.0135, 0.0075, 0.35);
    const r = from.addScaledVector(axis, -from.dot(axis)).normalize().multiplyScalar(Math.cos(LAT)).addScaledVector(axis, Math.sin(LAT));
    const y = axis.clone().addScaledVector(r, -Math.sin(LAT)).normalize();
    const x = new Vector3().crossVectors(y, r);
    const toScene = new Matrix3().set(x.x, y.x, r.x, x.y, y.y, r.y, x.z, y.z, r.z);
    const toFrame = toScene.clone().transpose();
    const disc = new Matrix3().set(-GAL.ys.x, -GAL.ys.y, -GAL.ys.z, -GAL.xs.x, -GAL.xs.y, -GAL.xs.z, GAL.n.x, GAL.n.y, GAL.n.z);
    (s.uToSky.value as Matrix3).copy(disc).multiply(toScene);
    if (h.id === 'cygx1') {
      // The supergiant fills a sixth of the sky's width; it stands off to the side of the way in.
      const st = DEEP_SKY.find((d) => d.id === 'cygx1')!;
      const size = Math.asin((22.3 * 0.00465047) / ('orbit' in st && st.orbit ? st.orbit.aAu : 0.244));
      const d = new Vector3(0.66, 0.24, -0.71).normalize();
      (s.uSun.value as Vector4).set(d.x, d.y, d.z, Math.cos(size));
      (s.uSunLook.value as Vector3).set(31_000, 0.62, size);
    }
    this.fill(h, toFrame);
    this.last = Number.NaN;
  }

  /** Stars round the place: measured ones where they are, the others strewn by how such places are filled. */
  private fill(h: Hole, toFrame: Matrix3): void {
    const out: number[] = [];
    const heat: number[] = [];
    let seed = 11;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const v = new Vector3();
    const n = h.id === 'sgra' ? 15_000 : h.id === 'm87' ? 12_000 : 5000;
    for (let i = 0; i < n; i++) {
      const z = rnd() * 2 - 1;
      const a = rnd() * 2 * Math.PI;
      const q = Math.sqrt(1 - z * z);
      v.set(q * Math.cos(a), q * Math.sin(a), z);
      if (h.id !== 'm87') {
        // Flattened towards the Galaxy's plane.
        const up = v.x * GAL.n.x + v.y * GAL.n.y + v.z * GAL.n.z;
        if (rnd() > (h.id === 'sgra' ? 0.45 + 0.55 * Math.exp(-up * up * 5) : 0.25 + 0.75 * Math.exp(-up * up * 14))) continue;
      }
      v.applyMatrix3(toFrame);
      // Counts rise some 2.2-fold a magnitude.
      const flux = 0.05 * (rnd() + 2e-4) ** -0.95;
      out.push(v.x, v.y, v.z, Math.min(flux, 14));
      const t = rnd();
      heat.push(h.id === 'm87' ? 3400 + 1500 * t : t < (h.id === 'sgra' ? 0.88 : 0.55) ? 3500 + 1800 * rnd() : t < 0.95 ? 5500 + 4000 * rnd() : 11_000 + 14_000 * rnd());
    }
    if (h.id === 'sgra') {
      const at = GAL.centre;
      const sky = rotationOf(skyFrame(at.clone().normalize(), at));
      for (const s of S_STARS) {
        sStarAt(s, yearNow(), v).normalize().applyMatrix3(sky).applyMatrix3(toFrame);
        out.push(v.x, v.y, v.z, 26);
        heat.push(s.tempK);
      }
    }
    this.stars.geo?.dispose();
    const g = (this.stars.geo = new BufferGeometry());
    g.setAttribute('aStar', new BufferAttribute(new Float32Array(out), 4));
    g.setAttribute('aHeat', new BufferAttribute(new Float32Array(heat), 1));
    g.setDrawRange(0, heat.length);
    for (const p of this.stars.points) p.geometry = g;
  }

  /** The Galaxy's band round the place, made a strip a frame; it shows from the first pass on. */
  private band(): void {
    if (!this.place) return;
    this.around.make(this.renderer, this.place);
    const { made } = this.around;
    const s = this.sky.material.uniforms;
    if (!made) return;
    s.uMap.value = made.map;
    const want = made.gain * (this.hole!.id === 'cygx1' ? 0.035 : 0.045);
    s.uMapGain.value = s.uMapGain.value ? MathUtils.lerp(s.uMapGain.value, want, 0.06) : want * 0.02;
  }

  /** `r` in GM/c²; `clock`: one's own time, for the gas; yaw and pitch from the hole (deg), fov, how far the picture is moved up. */
  paint(r: number, clock: number, yaw: number, pitch: number, fov: number, lift: number, side: number, seen: number): void {
    if (!this.hole) return;
    const { u, camera, renderer } = this;
    this.band();
    if (r !== this.last) {
      this.last = r;
      trace(r, this.light);
      for (const t of Object.values(this.tabs)) t.needsUpdate = true;
    }
    u.uEdge.value = this.light.edge;
    u.uR.value = r;
    u.uV.value = speedAt(r);
    u.uSeen.value = seen;
    // At the end all light is one thin ring: the eye opens to the rest.
    u.uOpen.value = 1 + 1.6 * Math.max(0, 1 - r);
    this.gas.material.uniforms.uTime.value = clock;
    this.gas.material.uniforms.uGrain.value = (this.gas.material.uniforms.uGrain.value + 0.61803) % 1;
    const [W, H] = [window.innerWidth, window.innerHeight];
    camera.aspect = W / H;
    camera.fov = fov;
    camera.quaternion.setFromEuler(new Euler(pitch * DEG, -yaw * DEG, 0, 'YXZ'));
    camera.setViewOffset(W, H, (-side * W) / 2, (lift * H) / 2, W, H);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const lens = Math.tan((fov * DEG) / 2);
    (u.uLens.value as Vector2).set(lens * camera.aspect, lens);
    (u.uShift.value as Vector2).set(-side, -lift);
    (u.uLook.value as Matrix3).setFromMatrix4(new Matrix4().makeRotationFromQuaternion(camera.quaternion));
    const size = renderer.getDrawingBufferSize(new Vector2());
    (u.uPx.value as Vector2).set(1 / size.x, 1 / size.y);
    u.uDpr.value = renderer.getPixelRatio();
  }

  get edge(): number {
    return this.light.edge;
  }

  dispose(): void {
    this.around.dispose();
    this.stars.geo?.dispose();
    for (const t of Object.values(this.tabs)) t.dispose();
    for (const m of [this.sky, this.gas, ...this.stars.points]) (m.material.dispose(), m.geometry.dispose());
  }
}
