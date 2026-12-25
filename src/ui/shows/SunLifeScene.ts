import {
  AdditiveBlending,
  AddEquation,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  NoColorSpace,
  OneFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SrcAlphaFactor,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Texture,
} from 'three';
import { HabitableZoneRing } from '../../bodies/HabitableZoneRing';
import type { SunView } from '../../config/sunlife';
import { LowRes } from '../../core/LowRes';
import planetsData from '../../data/planets.json';
import { AnimatedStar, type StarKind } from '../../galaxy/objects/AnimatedStar';
import { temperatureColor } from '../../galaxy/objects/common';
import { habitableZone } from '../../physics/habitable';
import airFrag from '../../shaders/sunlife/air.frag?raw';
import basicVert from '../../shaders/sunlife/basic.vert?raw';
import biteFrag from '../../shaders/sunlife/bite.frag?raw';
import discFrag from '../../shaders/sunlife/disc.frag?raw';
import earthFrag from '../../shaders/sunlife/earth.frag?raw';
import nebulaFrag from '../../shaders/sunlife/nebula.frag?raw';
import windFrag from '../../shaders/sunlife/wind.frag?raw';

/** Solar radius and the Earth's in AU: the scene's unit. */
export const SUN_AU = 1 / 215.032;
export const EARTH_AU = 6371 / 149597870.7;
const DEG = Math.PI / 180;
/** Expansion of the shed gas as measured in planetary nebulae (km/s), in AU a year. */
const GAS_AU_YR = (25 * 31557600) / 149597870.7;

export interface SunState {
  age: number;
  mass: number;
  /** Suns. */
  light: number;
  temp: number;
  /** AU. */
  radius: number;
}

const SKY_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const SKY_FRAG = /* glsl */ `
uniform sampler2D uSky; uniform sampler2D uGlow; uniform float uHas; uniform float uHasGlow; uniform float uDim;
uniform vec3 uRight; uniform vec3 uTop; uniform vec3 uFront; uniform vec2 uLens; uniform vec2 uShift;
varying vec2 vP;
const float PI = 3.141592653589793;
void main() {
  vec2 q = vP + uShift;
  vec3 d = normalize(uFront + uRight * q.x * uLens.x + uTop * q.y * uLens.y);
  // The Milky Way's band lies aslant to the planets' orbits, as it does.
  vec3 g = vec3(dot(d, vec3(-0.055, 0.494, 0.868)), dot(d, vec3(-0.994, -0.111, 0.0)), dot(d, vec3(-0.096, 0.863, -0.497)));
  g = normalize(g);
  vec2 uv = vec2(0.5 - atan(g.y, g.x) / (2.0 * PI), 0.5 + asin(clamp(g.z, -1.0, 1.0)) / PI);
  float spread = max(length(dFdx(d)), length(dFdy(d)));
  float lod = clamp(log2(spread * 8192.0 / (2.0 * PI)), 0.0, 9.0);
  vec3 c = textureLod(uSky, uv, lod).rgb;
  vec3 s = c * smoothstep(0.03, 0.3, max(c.r, max(c.g, c.b))) * 2.6;
  vec3 b = pow(textureLod(uGlow, vec2(uv.x, 1.0 - uv.y), max(lod - 1.0, 0.0)).rgb, vec3(1.0 / 2.2));
  b = max(b - vec3(0.04), vec3(0.0));
  gl_FragColor = vec4((s * uHas + b * b * 0.55 * uHasGlow) * uDim, 1.0);
}`;
const GLARE_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec2 uHalf;
varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  c.xy += position.xy * uHalf * c.w;
  gl_Position = c;
  #include <logdepthbuf_vertex>
}`;
const GLARE_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uTint; uniform float uPower;
varying vec2 vP;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vP);
  if (r > 1.0) discard;
  float e = 1.0 - r;
  float g = 0.55 * exp(-r * 30.0) + 0.09 * exp(-r * 8.0) + 0.012 / (r + 0.06) * e * e;
  gl_FragColor = vec4(uTint * g * uPower * smoothstep(0.0, 0.4, e), 1.0);
}`;

interface World {
  id: string;
  name: string;
  /** Today's distance (AU). */
  a: number;
  group: Group;
  line: LineLoop<BufferGeometry, LineBasicMaterial>;
  color: Color;
  /** Where it is on its way (rad), and one point of its ellipse. */
  phase: number;
  at: Vector3;
  dot: Points<BufferGeometry, ShaderMaterial>;
  point: (E: number, out: Vector3) => Vector3;
}

const WHITE = new Color(1, 1, 1);
const EMBER = new Color(1, 0.5, 0.18);

const dotMaterial = (color: Color) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: color.clone().lerp(new Color(1, 1, 1), 0.35) }, uShow: { value: 1 }, uSize: { value: 9 } },
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform float uSize;\nvoid main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize;\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 uColor; uniform float uShow;\nvoid main() {\n#include <logdepthbuf_fragment>\nfloat r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.6, 0.9, r)) * uShow; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }`,
  });

/** Radii of the birth disc and of the shed shells as drawn (AU). */
const DISC_AU = 26;
const WIND_AU = 6.5;
/** A world going under: seconds until it is gone, how far round it comes meanwhile, and until its last trace has faded. */
const SINK_S = 3.4;
const SWEEP = 2.3;
const BITE_S = 7.5;

const KINDS: StarKind[] = ['sunlike', 'giant', 'hot', 'white'];

/** The Sun as it will be, the orbits round it, the Earth under it, and the gas it leaves: one scene in AU, the Sun in the middle. */
export class SunLifeScene {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 1e-7, 1e7);
  readonly worlds: World[] = [];
  private readonly stars = new Map<StarKind, AnimatedStar>();
  private readonly glare: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly sky: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly zone: HabitableZoneRing;
  private readonly today: LineLoop<BufferGeometry, LineBasicMaterial>;
  private readonly globe: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly air: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly gas: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly disc: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly wind: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly bite: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly spark: Mesh<PlaneGeometry, ShaderMaterial>;
  /** The world going under, since when, and how large the Sun was. */
  private sinking: { id: string; from: number; start: number; radius: number } | null = null;
  private readonly tilt = new Group();
  private readonly v = new Vector3();
  private readonly m = new Matrix4();
  private time = 0;
  private spin = 1.9;

  constructor() {
    const { scene } = this;
    const quad = new PlaneGeometry(2, 2);
    this.sky = new Mesh(quad, new ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
      uniforms: { uSky: { value: null }, uGlow: { value: null }, uHas: { value: 0 }, uHasGlow: { value: 0 }, uDim: { value: 1 }, uRight: { value: new Vector3() }, uTop: { value: new Vector3() }, uFront: { value: new Vector3() }, uLens: { value: { x: 1, y: 1 } }, uShift: { value: { x: 0, y: 0 } } },
    }));
    this.sky.renderOrder = -10;
    for (const k of KINDS) {
      const s = new AnimatedStar(1, 1, 5772, k, 7);
      s.become(5772, 0);
      // Seen beside round orbits, a giant that is far out of round looks like a fault.
      if (k === 'giant') s.surface.material.uniforms.uLump.value = 0.016;
      s.hidePuffs();
      this.stars.set(k, s);
      scene.add(s.group);
    }
    this.glare = new Mesh(quad, new ShaderMaterial({ vertexShader: GLARE_VERT, fragmentShader: GLARE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uHalf: { value: { x: 0.2, y: 0.2 } }, uTint: { value: new Color() }, uPower: { value: 1 } } }));
    this.glare.renderOrder = 12;

    this.zone = new HabitableZoneRing(habitableZone(5772, 1));
    this.zone.mesh.rotation.x = -Math.PI / 2;

    const circle = new BufferGeometry().setFromPoints(Array.from({ length: 160 }, (_, i) => new Vector3(Math.cos((i / 160) * 2 * Math.PI), Math.sin((i / 160) * 2 * Math.PI), 0)));
    this.today = new LineLoop(circle, new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false }));
    this.today.renderOrder = 14;

    for (const p of planetsData.planets as unknown as { id: string; name: string; orbit: Record<'a' | 'e' | 'I' | 'varpi' | 'Omega' | 'L', number[]>; render: { orbitColor?: number[] } }[]) this.worlds.push(this.world(p));

    const tex = (file: string, use: (t: Texture) => void, color = true) =>
      new TextureLoader().load(`${import.meta.env.BASE_URL}${file}`, (t) => {
        t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
        t.wrapS = RepeatWrapping;
        t.minFilter = LinearMipmapLinearFilter;
        t.anisotropy = 8;
        use(t);
      });
    const sunV = { value: new Vector3(1, 0, 0) };
    const sunSin = { value: 0.005 };
    const sunCol = { value: new Color(1, 1, 1) };
    const ball = new SphereGeometry(1, 192, 128);
    this.globe = new Mesh(ball, new ShaderMaterial({
      vertexShader: basicVert, fragmentShader: earthFrag,
      uniforms: { uDay: { value: null }, uHeight: { value: null }, uClouds: { value: null }, uSunV: sunV, uSunO: { value: new Vector3() }, uSunSin: sunSin, uSunCol: sunCol, uDry: { value: 0 }, uGreen: { value: 1 }, uCloud: { value: 0.5 }, uHeat: { value: 390 }, uTime: { value: 0 }, uR: { value: EARTH_AU } },
    }));
    const RIM = 1.022;
    this.air = new Mesh(ball, new ShaderMaterial({
      vertexShader: basicVert, fragmentShader: airFrag, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, side: BackSide,
      uniforms: { uSunV: sunV, uSunSin: sunSin, uSunCol: sunCol, uAir: { value: new Color() }, uThick: { value: 1 }, uRim: { value: RIM }, uCentre: { value: new Vector3() } },
    }));
    this.air.scale.setScalar(RIM);
    this.air.renderOrder = 6;
    this.globe.add(this.air);
    this.globe.scale.setScalar(EARTH_AU);
    this.globe.visible = false;
    this.tilt.rotation.x = 23.4 * DEG;
    this.tilt.add(this.globe);
    const g = this.globe.material.uniforms;
    tex('textures/earth/4k_earth_daymap.jpg', (t) => (g.uDay.value = t));
    tex('textures/earth/4k_earth_clouds.jpg', (t) => (g.uClouds.value = t));
    tex('data/paleo/h0.webp', (t) => {
      t.flipY = false;
      g.uHeight.value = t;
    }, false);
    const k = this.sky.material.uniforms;
    tex('textures/stars/8k_stars_milky_way.jpg', (t) => {
      k.uSky.value = t;
      k.uHas.value = 1;
    });
    tex('textures/surface/milkyway-eso-4k.jpg', (t) => {
      k.uGlow.value = t;
      k.uHasGlow.value = 1;
    });

    this.gas = new Mesh(new SphereGeometry(1.36, 48, 32), new ShaderMaterial({
      vertexShader: basicVert, fragmentShader: nebulaFrag, transparent: true, depthTest: false, depthWrite: false, side: BackSide,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor,
      uniforms: { uEye: { value: new Vector3() }, uTime: { value: 0 }, uLit: { value: 0 }, uFade: { value: 0 } },
    }));
    this.gas.name = 'sun-nebula';
    this.gas.frustumCulled = false;
    this.gas.renderOrder = -5;
    this.gas.rotation.set(0.5, 0, 0.62);
    LowRes.apply(this.gas, 1.4);
    const volume = (name: string, frag: string, radius: number, uniforms: Record<string, { value: unknown }>) => {
      const m = new Mesh(new SphereGeometry(1, 48, 32), new ShaderMaterial({
        vertexShader: basicVert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false, side: BackSide,
        blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor,
        uniforms: { uEye: { value: new Vector3() }, uR: { value: radius }, uTime: { value: 0 }, uFade: { value: 0 }, ...uniforms },
      }));
      m.name = name;
      m.scale.setScalar(radius);
      m.frustumCulled = false;
      m.renderOrder = -5;
      LowRes.apply(m, 1.4);
      return m;
    };
    this.disc = volume('birth-disc', discFrag, DISC_AU, {});
    this.wind = volume('shed-shells', windFrag, WIND_AU, { uSun: { value: 1 } });
    this.bite = new Mesh(new SphereGeometry(1, 96, 64), new ShaderMaterial({
      vertexShader: basicVert, fragmentShader: biteFrag, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uStart: { value: 0 }, uT: { value: 0 }, uSweep: { value: SWEEP }, uSink: { value: SINK_S } },
    }));
    this.bite.renderOrder = 11;
    this.spark = new Mesh(quad, new ShaderMaterial({ vertexShader: GLARE_VERT, fragmentShader: GLARE_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uHalf: { value: { x: 0.2, y: 0.2 } }, uTint: { value: new Color(1, 0.72, 0.42) }, uPower: { value: 1 } } }));
    this.spark.renderOrder = 12;
    scene.add(this.sky, this.gas, this.disc, this.wind, this.zone.mesh, this.bite, this.spark, this.glare, this.today, this.tilt);
    for (const o of [this.bite, this.spark, this.sky, this.glare, this.today, this.globe, this.air]) o.frustumCulled = false;
  }

  private world(p: { id: string; name: string; orbit: Record<'a' | 'e' | 'I' | 'varpi' | 'Omega' | 'L', number[]>; render: { orbitColor?: number[] } }): World {
    const o = p.orbit;
    const [a, e, i, N, w] = [o.a[0], o.e[0], o.I[0] * DEG, o.Omega[0] * DEG, (o.varpi[0] - o.Omega[0]) * DEG];
    const b = Math.sqrt(1 - e * e);
    const point = (E: number, out: Vector3): Vector3 => {
      const [x, y] = [Math.cos(E) - e, b * Math.sin(E)];
      const [u, v] = [x * Math.cos(w) - y * Math.sin(w), x * Math.sin(w) + y * Math.cos(w)];
      return out.set(u * Math.cos(N) - v * Math.cos(i) * Math.sin(N), v * Math.sin(i), -(u * Math.sin(N) + v * Math.cos(i) * Math.cos(N)));
    };
    const pts = Array.from({ length: 512 }, (_, k) => point((k / 512) * 2 * Math.PI, new Vector3()));
    const color = new Color(...((p.render.orbitColor ?? [0.8, 0.8, 0.8]) as [number, number, number]));
    const line = new LineLoop(new BufferGeometry().setFromPoints(pts), new LineBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false }));
    line.frustumCulled = false;
    line.renderOrder = 8;
    const group = new Group();
    // The planet itself: far too small to see, so a dot stands for it, with the way it has just come.
    const n = 48;
    const trail = new Line(new BufferGeometry(), new LineBasicMaterial({ transparent: true, vertexColors: true, blending: AdditiveBlending, depthWrite: false }));
    trail.geometry.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    const cols = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) color.toArray(cols, k * 3), (cols[k * 3] *= (k / n) ** 2), (cols[k * 3 + 1] *= (k / n) ** 2), (cols[k * 3 + 2] *= (k / n) ** 2);
    trail.geometry.setAttribute('color', new BufferAttribute(cols, 3));
    trail.name = 'trail';
    trail.frustumCulled = false;
    trail.renderOrder = 9;
    const dot = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3)), dotMaterial(color));
    dot.frustumCulled = false;
    dot.renderOrder = 13;
    group.add(line, trail, dot);
    this.scene.add(group);
    return { id: p.id, name: p.name, a, group, line, color, phase: ((o.L[0] - o.varpi[0]) * DEG) % (2 * Math.PI), at: new Vector3(), dot, point };
  }

  /** The Earth's place in the scene; what the view from it is built on. */
  earthAt(mass: number, out = new Vector3()): Vector3 {
    return out.copy(this.worlds[2].at).setLength(1 / mass);
  }

  /** Everything as it is at an age. `gone`: which worlds the Sun has taken. */
  set(s: SunState, gone: ReadonlySet<string>, view: SunView, blown: number, shed: number, dt: number): void {
    this.time += dt;
    const { time, camera } = this;
    const eye = camera.position;
    // ---- The star: one kind of surface passes into the next ------------------------------------
    const giant = MathUtils.smoothstep(Math.log10(s.radius / SUN_AU), 0.75, 1.35) * (1 - MathUtils.smoothstep(s.temp, 5200, 6400));
    const white = 1 - MathUtils.smoothstep(Math.log10(s.radius / SUN_AU), -1.4, -0.6);
    const hot = MathUtils.smoothstep(s.temp, 6600, 9000);
    const shares: [StarKind, number][] = [['sunlike', 1], ['giant', giant], ['hot', hot], ['white', white * hot]];
    shares.forEach(([k, f], i) => {
      const star = this.stars.get(k)!;
      const covered = shares.slice(i + 1).some(([, g]) => g > 0.997);
      star.become(k === 'white' ? Math.min(s.temp, 26000) : s.temp, covered ? 0 : f);
      if (!star.group.visible) return;
      star.pulse(s.radius * (1 + i * 4e-4), k === 'white' ? 0.7 : 1);
      star.surface.renderOrder = i;
      star.update(1, time, camera);
    });
    const tint = temperatureColor(s.temp);
    const h = window.innerHeight;
    const perAu = h / (2 * Math.tan((camera.fov * DEG) / 2));
    const px = (s.radius / eye.length()) * perAu;
    const g = this.glare.material.uniforms;
    // Too small to be a disc, it is a light: as wide on the picture whatever its distance.
    const wide = 0.34 + 0.16 * MathUtils.clamp(Math.log10(Math.max(s.light, 0.1)) / 3, 0, 1);
    g.uHalf.value = { x: (wide * h) / window.innerWidth, y: wide };
    (g.uTint.value as Color).copy(tint);
    g.uPower.value = 1.5 * (1 - MathUtils.smoothstep(px, 5, 60)) + 0.16 * (1 - MathUtils.smoothstep(px, 60, 400));
    this.glare.visible = g.uPower.value > 0.002;

    // ---- Orbits: as the Sun grows lighter they widen -------------------------------------------
    const far = eye.length();
    const orbits = view === 'orbits' || view === 'sun';
    // While the disc is there the planets are only growing in it.
    const grown = MathUtils.smoothstep(Math.log10(Math.max(s.age, 1)), 6.3, 7.2);
    for (const w of this.worlds) {
      const on = orbits && !gone.has(w.id);
      w.group.visible = on;
      // Slower the farther out, as Kepler has it: a year of the Earth's in 24 s.
      // Seen from the Earth it stands: its way would carry it out of the camera's reach within a frame.
      if (view !== 'earth') w.phase += (dt * 2 * Math.PI) / 24 / w.a ** 1.5;
      if (!w.group.visible && w.id !== 'earth') continue;
      const k = 1 / s.mass;
      w.group.scale.setScalar(k * w.a);
      w.point(w.phase, w.at).multiplyScalar(k * w.a);
      const near = (w.a * k - s.radius) / (w.a * k);
      w.line.material.opacity = 0.62 * MathUtils.smoothstep(far / w.a, 0.25, 1.2) * (1 - MathUtils.smoothstep(far / w.a, 30, 90)) + 0.3 * (1 - MathUtils.smoothstep(near, 0, 0.12));
      w.line.material.opacity *= grown;
      // Close above the giant's gas a world glows and boils away.
      const hot = 1 - MathUtils.smoothstep(near, 0.02, 0.3);
      (w.dot.material.uniforms.uColor.value as Color).copy(w.color).lerp(WHITE, 0.35).lerp(EMBER, hot);
      w.dot.position.copy(w.point(w.phase, this.v));
      w.dot.material.uniforms.uShow.value = Math.min(1, w.line.material.opacity * 2.2);
      w.dot.material.uniforms.uSize.value = (9 + 3 * hot) * Math.min(window.devicePixelRatio, 2);
      const trail = w.group.getObjectByName('trail') as Line<BufferGeometry, LineBasicMaterial>;
      trail.material.opacity = Math.min(1, w.line.material.opacity * 1.8);
      const pos = trail.geometry.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        w.point(w.phase - ((pos.count - 1 - i) / pos.count) * 0.9, this.v);
        pos.setXYZ(i, this.v.x, this.v.y, this.v.z);
      }
      pos.needsUpdate = true;
    }
    const hz = habitableZone(MathUtils.clamp(s.temp, 2600, 7200), s.light);
    this.zone.mesh.visible = orbits && s.temp < 9000;
    if (this.zone.mesh.visible) {
      if (Math.abs(Math.log(hz.conservativeInner / this.inner)) > 0.002) {
        this.inner = hz.conservativeInner;
        this.zone.rebuild(undefined, hz);
      }
      this.zone.mesh.material.uniforms.uOpacity.value = 0.5 * grown * MathUtils.smoothstep(far / hz.conservativeInner, 0.5, 1.6) * (1 - MathUtils.smoothstep(far / hz.conservativeInner, 40, 120));
    }
    // Today's Sun, for its size.
    const ring = SUN_AU / s.radius;
    this.ruler = view !== 'sun' || (ring > 0.93 && ring < 1.08) ? null : ring < 12 ? 'sun' : 'earth';
    const size = this.ruler === 'earth' ? EARTH_AU : SUN_AU;
    this.today.visible = !!this.ruler;
    this.today.quaternion.copy(camera.quaternion);
    this.today.scale.setScalar(size);
    // A star the size of a planet has the Earth beside it, for its size.
    this.today.position.set(this.ruler === 'earth' ? -s.radius * 1.35 - size : 0, 0, 0).applyQuaternion(camera.quaternion);
    this.today.material.opacity = 0.8 * MathUtils.smoothstep((perAu * size) / far, 3, 9);

    this.setEarth(s, view, dt);
    this.setGas(s, view, blown);
    this.setShed(s, orbits, shed, grown, dt);
    this.setBite(s, orbits, gone);
    this.paintSky(s, view);
  }

  private setShed(s: SunState, orbits: boolean, shed: number, grown: number, dt: number): void {
    const { camera, time } = this;
    const eye = camera.position;
    const d = this.disc.material.uniforms;
    // From close by the Sun one looks out through the hole in its middle.
    d.uFade.value = orbits ? (1 - grown) * MathUtils.smoothstep(eye.length(), 1.5, 6) : 0;
    this.disc.visible = d.uFade.value > 0.004;
    (d.uEye.value as Vector3).copy(eye);
    d.uTime.value = time;
    const w = this.wind.material.uniforms;
    this.shed += ((orbits ? shed : 0) - this.shed) * (1 - Math.exp(-dt * 2.2));
    w.uFade.value = this.shed;
    this.wind.visible = this.shed > 0.01;
    (w.uEye.value as Vector3).copy(eye);
    w.uSun.value = s.radius;
    w.uTime.value = time;
  }
  private shed = 0;

  /** The Sun's gas has just reached this world. */
  sink(id: string, radius: number): void {
    const w = this.worlds.find((o) => o.id === id)!;
    this.sinking = { id, from: this.time, start: Math.atan2(-w.at.z, w.at.x), radius };
  }

  private setBite(s: SunState, orbits: boolean, gone: ReadonlySet<string>): void {
    const { sinking, bite, spark, camera } = this;
    const t = sinking ? this.time - sinking.from : 0;
    // Gone back in time, or the Sun has shrunk away from the place.
    if (sinking && (t > BITE_S || !gone.has(sinking.id) || s.radius < sinking.radius * 0.7)) this.sinking = null;
    bite.visible = spark.visible = !!this.sinking && orbits;
    if (!bite.visible || !sinking) return;
    bite.scale.setScalar(s.radius * 1.004);
    bite.material.uniforms.uStart.value = sinking.start;
    bite.material.uniforms.uT.value = t;
    const p = this.sinkPlace(spark.position)!;
    // Light over the edge of the Sun, hidden while the place is on its far side.
    const facing = p.dot(camera.position) / (p.length() * camera.position.length());
    const after = Math.max(0, t - SINK_S);
    const wide = 0.09 + 0.2 * MathUtils.smoothstep(after, 0, 0.35);
    spark.material.uniforms.uHalf.value = { x: (wide * window.innerHeight) / window.innerWidth, y: wide };
    spark.material.uniforms.uPower.value = MathUtils.smoothstep(facing, -0.05, 0.25) * MathUtils.smoothstep(t, 0, 0.25) * (after ? 1.5 * Math.exp(-after / 0.7) : 0.9);
  }

  /** Where the world going under is just now (null: none is). */
  sinkPlace(out: Vector3): Vector3 | null {
    const o = this.sinking;
    if (!o) return null;
    const a = o.start + SWEEP * Math.min((this.time - o.from) / SINK_S, 1);
    return out.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(this.bite.scale.x);
  }
  /** From where the place it goes under is best seen: an angle round the Sun. */
  get sinkYaw(): number | null {
    return this.sinking && this.time - this.sinking.from < SINK_S + 1 ? this.sinking.start + SWEEP * 0.6 + Math.PI / 2 : null;
  }
  get sinkingId(): string | null {
    return this.sinking && this.time - this.sinking.from < SINK_S ? this.sinking.id : null;
  }

  /** The circle drawn for size: today's Sun, or the Earth. */
  ruler: 'sun' | 'earth' | null = null;

  /** On its edge, where its name goes. */
  rulerEdge(out: Vector3): Vector3 {
    return out.set(0.72, 0.72, 0).multiplyScalar(this.today.scale.x).applyQuaternion(this.camera.quaternion).add(this.today.position);
  }

  private inner = 1;

  private setEarth(s: SunState, view: SunView, dt: number): void {
    const { globe, camera, time } = this;
    globe.visible = view === 'earth';
    if (!globe.visible) return;
    const at = this.earthAt(s.mass, this.v.clone());
    this.tilt.position.copy(at);
    this.spin += dt * 0.012;
    globe.rotation.y = this.spin;
    this.tilt.updateMatrixWorld(true);
    const u = globe.material.uniforms;
    const toSun = at.clone().negate().normalize();
    (u.uSunV.value as Vector3).copy(toSun).transformDirection(camera.matrixWorldInverse);
    (u.uSunO.value as Vector3).copy(toSun).transformDirection(this.m.copy(globe.matrixWorld).invert());
    const flux = s.light * s.mass * s.mass;
    u.uSunSin.value = Math.min(0.97, s.radius * s.mass);
    u.uTime.value = time;
    // The eye opens and closes with the light: a thousandfold Sun is shown only a little brighter.
    (u.uSunCol.value as Color).copy(temperatureColor(s.temp)).lerp(new Color(1, 1, 1), 0.35).multiplyScalar(2.1 * (1 + 0.12 * Math.log10(Math.max(flux, 0.5))));
    u.uDry.value = MathUtils.smoothstep(flux, 1.085, 1.5);
    u.uGreen.value = 1 - MathUtils.smoothstep(flux, 1.04, 1.12);
    // Steam closes over it as the seas go, and is lost in its turn.
    u.uCloud.value = flux < 1.5 ? 0.5 + 0.34 * MathUtils.smoothstep(flux, 1.06, 1.3) : 0.84 * (1 - MathUtils.smoothstep(flux, 1.6, 3.2));
    // 394 K where the Sun stands overhead on bare ground at today's distance and light.
    u.uHeat.value = 394 * flux ** 0.25;
    const a = this.air.material.uniforms;
    const steam = MathUtils.smoothstep(flux, 1.06, 1.4);
    (a.uAir.value as Color).setRGB(0.28 + 0.5 * steam, 0.52 + 0.3 * steam, 1);
    a.uThick.value = (1 + 0.6 * steam) * (1 - MathUtils.smoothstep(flux, 2.2, 12)) + 0.02;
    this.air.visible = a.uThick.value > 0.03;
    (a.uCentre.value as Vector3).copy(at).applyMatrix4(camera.matrixWorldInverse).divideScalar(EARTH_AU);
  }

  /** The shell's radius (AU) `blown` years after the last great loss. */
  static shell(blown: number): number {
    return Math.max(blown, 1) * GAS_AU_YR;
  }

  private setGas(s: SunState, view: SunView, blown: number): void {
    const { gas, camera } = this;
    const u = gas.material.uniforms;
    // It thins out as it grows; after some tens of thousands of years nothing of it is left to see.
    const fade = blown > 0 && view === 'nebula' ? MathUtils.smoothstep(blown, 300, 2500) * (1 - MathUtils.smoothstep(Math.log10(blown), 4.55, 5.1)) : 0;
    gas.visible = fade > 0.003;
    if (!gas.visible) return;
    gas.scale.setScalar(SunLifeScene.shell(blown));
    gas.updateMatrixWorld(true);
    (u.uEye.value as Vector3).copy(camera.position).applyMatrix4(this.m.copy(gas.matrixWorld).invert());
    u.uTime.value = this.time;
    u.uLit.value = MathUtils.smoothstep(s.temp, 18000, 40000);
    u.uFade.value = fade;
  }

  private paintSky(s: SunState, view: SunView): void {
    const { camera } = this;
    const u = this.sky.material.uniforms;
    camera.matrixWorld.extractBasis(u.uRight.value as Vector3, u.uTop.value as Vector3, u.uFront.value as Vector3);
    (u.uFront.value as Vector3).negate();
    const t = Math.tan((camera.fov * DEG) / 2);
    u.uLens.value = { x: t * camera.aspect, y: t };
    u.uShift.value = { x: this.shift.x, y: this.shift.y };
    // By day, beside a Sun that fills the sky, no star is seen.
    const size = Math.min(1, (s.radius / camera.position.length()) * 2.2);
    u.uDim.value = view === 'earth' ? 0.55 * (1 - 0.85 * size) : 0.75 - 0.3 * size;
  }

  private readonly shift = { x: 0, y: 0 };

  /** Sets the camera; `lift`, `side`: the picture's middle moved up and to the left, of its half height and width. */
  look(eye: Vector3, target: Vector3, up: Vector3, lift: number, side = 0): void {
    const { camera } = this;
    const [w, h] = [window.innerWidth, window.innerHeight];
    camera.aspect = w / h;
    camera.position.copy(eye);
    camera.up.copy(up);
    camera.lookAt(target);
    if (lift || side) camera.setViewOffset(w, h, (side * w) / 2, (lift * h) / 2, w, h);
    else camera.clearViewOffset();
    this.shift.x = side;
    this.shift.y = -lift;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  /** Where a place falls on the window, or null behind the camera. */
  project(p: Vector3): { x: number; y: number } | null {
    const v = this.v.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z >= 0) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }
}
