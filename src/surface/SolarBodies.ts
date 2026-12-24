import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector3,
} from 'three';
import type { Loader } from '../core/Loader';
import { SKY_BODIES, type SkyBodyId, type SkyState } from './astro';
import { transmittance } from './atmosphere';
import { projUniforms, SKY_PROJECT } from './projection';
import { starMaterial } from './StarLayer';

/**
 * The Sun, the Moon and the planets at their true apparent sizes and places. Moon and planets are
 * textured spheres oriented by the IAU rotation models and lit from the Sun's real direction, so
 * phases, the Moon's libration and the terminator come out right; tiny discs also draw as points
 * with their catalogue magnitude. Near the horizon each is dimmed and reddened by the air it shines
 * through (atmosphere.ts). Draw order: Sun, then Moon and planets over it (eclipses, occultations).
 */

const SUN_D = 30;
const BODY_D = 20;

const TEXTURES: Partial<Record<SkyBodyId, string>> = {
  Moon: 'textures/moon/2k_moon.jpg',
  Mercury: 'textures/mercury/2k_mercury.jpg',
  Venus: 'textures/venus/2k_venus_atmosphere.jpg',
  Mars: 'textures/mars/2k_mars.jpg',
  Jupiter: 'textures/jupiter/2k_jupiter.jpg',
  Saturn: 'textures/saturn/2k_saturn.jpg',
  Uranus: 'textures/uranus/2k_uranus.jpg',
  Neptune: 'textures/neptune/2k_neptune.jpg',
};
/** Only seen from other worlds: fetched when one is visited. */
const EARTH = ['textures/earth/4k_earth_daymap.jpg', 'textures/earth/4k_earth_clouds.jpg'];

const SUN_VERT = /* glsl */ `
${SKY_PROJECT}
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = skyProject(modelViewMatrix * vec4(position, 1.0));
}
`;
const SUN_FRAG = /* glsl */ `
uniform float uDisc;
uniform vec3 uTint;
uniform float uI;
uniform float uGlow;
uniform float uCorona;
varying vec2 vUv;
void main() {
  float r = length(vUv) / uDisc;
  float ang = atan(vUv.y, vUv.x);
  float mu = sqrt(max(0.0, 1.0 - r * r));
  // Limb darkening (Neckel & Labs-like, visible band).
  float disc = r < 1.0 ? (0.4 + 0.6 * mu) : 0.0;
  float aa = smoothstep(1.0, 0.97, r);
  float glow = uGlow * (exp(-(r - 1.0) * 1.6) * 0.06 + exp(-(r - 1.0) * 0.25) * 0.012) * step(1.0, r);
  // The corona, seen only while the Moon hides the disc: brightness falling as r^-2.6, a few streamers.
  float streams = 0.6 + 0.4 * (sin(ang * 3.0 + 0.7) * 0.5 + 0.5) * (0.7 + 0.3 * sin(ang * 11.0 + 2.1));
  float corona = uCorona * step(1.0, r) * pow(max(r, 1.0), -2.6) * streams * smoothstep(9.5, 4.0, r);
  vec3 c = uTint * (disc * aa * uI + glow) + vec3(0.92, 0.95, 1.0) * corona;
  gl_FragColor = vec4(c, 1.0);
}
`;

/** What a bright Moon does in the eye: a halo round the disc, and a disc too bright to show its seas while it is small. */
const GLARE_FRAG = /* glsl */ `
uniform float uDisc;
uniform float uHalf;
uniform vec3 uTint;
uniform float uI;
varying vec2 vUv;
void main() {
  float r = length(vUv) * uHalf;
  float out_ = max(r - uDisc, 0.0);
  float g = 0.5 * exp(-out_ / 5.0) + 0.17 * exp(-out_ / 20.0) + 0.045 * exp(-out_ / 60.0);
  g *= smoothstep(1.0, 0.7, length(vUv));
  gl_FragColor = vec4(uTint * g * uI, 1.0);
}
`;

const BODY_VERT = /* glsl */ `
${SKY_PROJECT}
varying vec3 vN;
varying vec2 vUv;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = skyProject(modelViewMatrix * vec4(position, 1.0));
}
`;
const BODY_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uSunward;
uniform vec3 uView;
uniform vec3 uTint;
uniform float uBright;
uniform float uEarthshine;
uniform float uLommel;
uniform float uAlpha;
uniform sampler2D uClouds;
uniform float uAir;
// Earth's shadow on the Moon (lunar eclipses), in units of 1000 km, view frame, geocentric.
uniform float uShadow;
uniform vec3 uMoonGeo;
uniform vec3 uAxis;
uniform float uMoonR;
uniform float uKu;
uniform float uKp;
varying vec3 vN;
varying vec2 vUv;
const float RE = 6.3781;
void main() {
  vec3 n = normalize(vN);
  float mu0 = max(dot(n, uSunward), 0.0);
  float mu = max(dot(n, -uView), 1e-3);
  // Lommel–Seeliger for the Moon (flat full Moon), Lambert for the planets.
  float lit = mix(mu0, 2.0 * mu0 / (mu0 + mu), uLommel);
  vec3 alb = texture2D(uMap, vUv).rgb;
  alb = pow(alb, vec3(2.2));
  // The Moon's map is stretched: its seas are half as bright as the highlands, not a fifth.
  if (uLommel > 0.5) alb = mix(alb, sqrt(alb) * 0.42, 0.65);
  // The Earth: clouds over the ground, and the blue of its air towards the edge.
  if (uAir > 0.5) {
    alb = mix(alb, vec3(0.62), pow(texture2D(uClouds, vUv).r, 1.4) * 0.92);
    alb = mix(alb, vec3(0.22, 0.42, 0.85), 0.16 + 0.6 * pow(1.0 - mu, 3.0));
  }
  float sunVis = 1.0;
  vec3 umbraLight = vec3(0.0);
  if (uShadow > 0.5) {
    // Umbra and penumbra cones (Earth's radius + 2 % for the atmosphere, Danjon's rule).
    vec3 q = uMoonGeo + n * uMoonR;
    float L = dot(q, uAxis);
    float dist = length(q - uAxis * L);
    float ru = 1.02 * (RE - L * uKu);
    float rp = 1.02 * (RE + L * uKp);
    sunVis = clamp((dist - ru) / (rp - ru), 0.0, 1.0);
    // Sunlight bent through the Earth's atmosphere: red, darker towards the shadow's centre.
    float inUmbra = 1.0 - smoothstep(ru * 0.97, ru * 1.03, dist);
    float depth = clamp(1.0 - dist / ru, 0.0, 1.0);
    // Physically ~1e-4 of the full Moon; the dark-adapted eye compresses that, so show it as a deep copper.
    umbraLight = vec3(1.0, 0.33, 0.1) * 0.22 * mix(1.0, 0.35, depth) * inUmbra;
  }
  vec3 c = alb * (lit * uBright * sunVis + uEarthshine + umbraLight * uBright * (0.4 + 0.6 * lit)) * uTint;
  gl_FragColor = vec4(c * uAlpha, uAlpha);
}
`;

interface BodyMesh {
  id: SkyBodyId;
  mesh: Mesh<SphereGeometry, ShaderMaterial>;
}

export class SolarBodies {
  readonly group = new Group();
  private readonly sun: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly glare: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly bodies: BodyMesh[] = [];
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly pointIds = SKY_BODIES.filter((b) => b !== 'Sun');
  private readonly tmp = new Vector3();
  private readonly m4 = new Matrix4();

  constructor(private readonly loader: Loader) {
    this.sun = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: {
          ...projUniforms,
          uDisc: { value: 0.2 }, uTint: { value: new Vector3(1, 1, 1) }, uI: { value: 40 }, uGlow: { value: 1 }, uCorona: { value: 0 } },
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.sun.renderOrder = 20;
    this.sun.frustumCulled = false;
    this.group.add(this.sun);

    this.glare = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: GLARE_FRAG,
        uniforms: { ...projUniforms, uDisc: { value: 4 }, uHalf: { value: 200 }, uTint: { value: new Vector3(1, 1, 1) }, uI: { value: 0 } },
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.glare.renderOrder = 33;
    this.glare.frustumCulled = false;
    this.glare.visible = false;
    this.group.add(this.glare);

    for (const id of SKY_BODIES) {
      if (id === 'Sun') continue;
      const mat = new ShaderMaterial({
        vertexShader: BODY_VERT,
        fragmentShader: BODY_FRAG,
        uniforms: {
          ...projUniforms,
          uMap: { value: null as Texture | null },
          uSunward: { value: new Vector3() },
          uView: { value: new Vector3() },
          uTint: { value: new Vector3(1, 1, 1) },
          uBright: { value: 1 },
          uEarthshine: { value: 0 },
          uLommel: { value: id === 'Moon' ? 1 : 0 },
          uAlpha: { value: 1 },
          uClouds: { value: null as Texture | null },
          uAir: { value: id === 'Earth' ? 1 : 0 },
          uShadow: { value: 0 },
          uMoonGeo: { value: new Vector3() },
          uAxis: { value: new Vector3() },
          uMoonR: { value: 1.7374 },
          uKu: { value: 0 },
          uKp: { value: 0 },
        },
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new Mesh(new SphereGeometry(1, id === 'Moon' ? 96 : 48, id === 'Moon' ? 64 : 32), mat);
      mesh.renderOrder = id === 'Moon' || id === 'Earth' ? 32 : 30;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);
      this.bodies.push({ id, mesh });
      const path = TEXTURES[id];
      if (path) void loader.load(path).then((t) => (mat.uniforms.uMap.value = t)).catch(() => undefined);
    }

    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pointIds.length * 3), 3));
    g.setAttribute('aMag', new BufferAttribute(new Float32Array(this.pointIds.length), 1));
    g.setAttribute('aColor', new BufferAttribute(new Float32Array(this.pointIds.length * 3).fill(1), 3));
    const pm = starMaterial();
    pm.uniforms.uRefract.value = 0; // positions are refracted already
    this.points = new Points(g, pm);
    this.points.renderOrder = 31;
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  private earth: Promise<void> | null = null;

  /** The Earth's picture, before it is seen from another world. */
  loadEarth(): Promise<void> {
    const u = this.bodies.find((b) => b.id === 'Earth')!.mesh.material.uniforms;
    this.earth ??= Promise.all(EARTH.map((p) => this.loader.loadDeferred(p)))
      .then(([map, clouds]) => {
        u.uMap.value = map;
        u.uClouds.value = clouds;
      })
      .catch(() => void (this.earth = null));
    return this.earth;
  }

  get sunMesh(): Mesh {
    return this.sun;
  }

  /** The point layer's uniforms (limiting magnitude etc. follow the stars'). */
  get pointUniforms() {
    return this.points.material.uniforms;
  }

  /** Disc radius on screen (px) for a body's apparent radius. */
  private static px(radius: number, pxPerRad: number): number {
    return radius * pxPerRad;
  }

  update(
    sky: SkyState,
    pxPerRad: number,
    opts: { sunI: number; sunGlow: number; corona: number; moonGlare: number; moonBright: number; planetBright: (id: SkyBodyId) => number; ground: boolean },
  ): void {
    const b = sky.bodies;
    // Sun.
    const s = b.Sun;
    // The other worlds' air (none, or the dust's: dustSky.ts) is not this one's.
    const through = (d: [number, number, number]) => (sky.home === 'Earth' ? transmittance(d) : [1, 1, 1]);
    const tSun = through(s.geomDir);
    const sunU = this.sun.material.uniforms;
    const discPx = Math.max(SolarBodies.px(s.radius, pxPerRad), 2);
    const halfPx = Math.max(discPx * 10, 60);
    const half = (halfPx / pxPerRad) * SUN_D;
    this.sun.position.set(s.dir[0], s.dir[1], s.dir[2]).multiplyScalar(SUN_D);
    this.sun.scale.setScalar(half);
    this.sun.lookAt(0, 0, 0); // the eye is at the origin
    sunU.uDisc.value = discPx / halfPx;
    sunU.uTint.value.set(tSun[0], tSun[1], tSun[2]);
    sunU.uI.value = opts.sunI;
    sunU.uGlow.value = opts.sunGlow;
    sunU.uCorona.value = opts.corona;
    this.sun.visible = opts.sunI > 0 && !(opts.ground && s.alt < -1.2);

    // Zoomed in the eye (or the telescope) looks at the disc itself: the glare gives way to its surface.
    const m = b.Moon;
    const mPx = SolarBodies.px(m.radius, pxPerRad);
    const mi = opts.moonGlare * Math.min(1, Math.max(0, 1.15 - Math.log2(Math.max(mPx, 4) / 4) / 4));
    this.glare.visible = mi > 0.004 && !(opts.ground && m.alt < -1);
    if (this.glare.visible) {
      const gu = this.glare.material.uniforms;
      const tm = through(m.geomDir);
      gu.uDisc.value = mPx;
      gu.uHalf.value = mPx + 220;
      gu.uTint.value.set(tm[0], tm[1] * 0.97, tm[2] * 0.9);
      gu.uI.value = mi;
      this.glare.position.set(m.dir[0], m.dir[1], m.dir[2]).multiplyScalar(BODY_D);
      this.glare.lookAt(0, 0, 0);
      this.glare.scale.setScalar((gu.uHalf.value / pxPerRad) * BODY_D);
    }

    // Moon and planets.
    for (const bm of this.bodies) {
      const st = b[bm.id];
      const u = bm.mesh.material.uniforms;
      const r = st.radius;
      bm.mesh.position.set(st.dir[0], st.dir[1], st.dir[2]).multiplyScalar(BODY_D);
      bm.mesh.scale.setScalar(Math.tan(r) * BODY_D);
      // Orientation: local y = pole, x = prime meridian, z = x × y (see astro.ts frames).
      const x = this.tmp.set(st.meridian[0], st.meridian[1], st.meridian[2]);
      const y = new Vector3(st.pole[0], st.pole[1], st.pole[2]);
      const z = new Vector3().crossVectors(x, y).normalize();
      x.crossVectors(y, z).normalize();
      this.m4.makeBasis(x, y, z);
      bm.mesh.quaternion.setFromRotationMatrix(this.m4);
      u.uSunward.value.set(st.sunward[0], st.sunward[1], st.sunward[2]);
      u.uView.value.set(st.dir[0], st.dir[1], st.dir[2]);
      const tr = through(st.geomDir);
      u.uTint.value.set(tr[0], tr[1], tr[2]);
      const px = SolarBodies.px(r, pxPerRad);
      const below = opts.ground && st.alt < -1;
      if (bm.id === sky.home) bm.mesh.visible = false;
      else if (bm.id === 'Moon' && sky.home === 'Earth') {
        u.uBright.value = opts.moonBright * (1 + 2 * mi);
        u.uEarthshine.value = 0.004 * opts.moonBright * (1 - st.phase);
        u.uAlpha.value = 1;
        const sh = earthShadow(sky);
        u.uShadow.value = sh.near ? 1 : 0;
        u.uMoonGeo.value.set(sh.moon[0], sh.moon[1], sh.moon[2]);
        u.uAxis.value.set(sh.axis[0], sh.axis[1], sh.axis[2]);
        u.uKu.value = sh.ku;
        u.uKp.value = sh.kp;
        bm.mesh.visible = !below;
      } else {
        // The disc takes over from the point as it grows past a couple of pixels. In front of the Sun
        // (a transit) it is a black dot of at least 3 px radius, opaque.
        const sd = b.Sun.dir;
        const onSun = Math.acos(Math.min(1, st.dir[0] * sd[0] + st.dir[1] * sd[1] + st.dir[2] * sd[2])) < b.Sun.radius && st.distKm < b.Sun.distKm;
        const a = onSun ? 1 : Math.min(1, Math.max(0, (px - 1.2) / 2.5));
        if (onSun && px < 3) bm.mesh.scale.multiplyScalar(3 / Math.max(px, 1e-3));
        u.uAlpha.value = a;
        u.uShadow.value = 0;
        u.uEarthshine.value = 0;
        u.uBright.value = opts.planetBright(bm.id);
        bm.mesh.visible = a > 0 && !below;
      }
    }
    // Planets as points (their magnitude, the same visibility rules as the stars).
    const g = this.points.geometry;
    const pos = g.getAttribute('position') as BufferAttribute;
    const mag = g.getAttribute('aMag') as BufferAttribute;
    const col = g.getAttribute('aColor') as BufferAttribute;
    this.pointIds.forEach((id, i) => {
      const st = b[id];
      pos.setXYZ(i, st.dir[0], st.dir[1], st.dir[2]);
      const px = SolarBodies.px(st.radius, pxPerRad);
      // Fade the point while the disc grows: hand the light over.
      mag.setX(i, id === 'Moon' && sky.home === 'Earth' ? 99 : st.mag + Math.max(0, (px - 1.5) * 0.8));
      const c = PLANET_TINT[id] ?? [1, 1, 1];
      col.setXYZ(i, c[0], c[1], c[2]);
    });
    pos.needsUpdate = true;
    mag.needsUpdate = true;
    col.needsUpdate = true;
  }
}

const RE_K = 6.3781;
const RS_K = 695.7;

/**
 * Earth's shadow at the Moon (units of 1000 km, view frame, geocentric): the Moon's centre, the
 * shadow axis (away from the Sun), the cones' slopes, and how much of the Sun the Moon's centre still
 * sees (1 outside the penumbra, 0 in the umbra). Geocentre = observer − (R⊕ + h)·up.
 */
export function earthShadow(sky: SkyState): {
  near: boolean;
  moon: [number, number, number];
  axis: [number, number, number];
  ku: number;
  kp: number;
  sunVis: number;
} {
  const up = RE_K + sky.site.heightM / 1e6;
  const m = sky.bodies.Moon;
  const s = sky.bodies.Sun;
  const moon: [number, number, number] = [(m.geomDir[0] * m.distKm) / 1000, (m.geomDir[1] * m.distKm) / 1000 + up, (m.geomDir[2] * m.distKm) / 1000];
  const sun = [(s.geomDir[0] * s.distKm) / 1000, (s.geomDir[1] * s.distKm) / 1000 + up, (s.geomDir[2] * s.distKm) / 1000];
  const ds = Math.hypot(sun[0], sun[1], sun[2]);
  const axis: [number, number, number] = [-sun[0] / ds, -sun[1] / ds, -sun[2] / ds];
  const ku = (RS_K - RE_K) / ds;
  const kp = (RS_K + RE_K) / ds;
  const L = moon[0] * axis[0] + moon[1] * axis[1] + moon[2] * axis[2];
  const dist = Math.hypot(moon[0] - axis[0] * L, moon[1] - axis[1] * L, moon[2] - axis[2] * L);
  const ru = 1.02 * (RE_K - L * ku);
  const rp = 1.02 * (RE_K + L * kp);
  const sunVis = L <= 0 ? 1 : Math.max(0, Math.min(1, (dist - ru) / (rp - ru)));
  return { near: L > 0 && dist < rp + 1.8, moon, axis, ku, kp, sunVis };
}

/** Naked-eye colours (Mars ruddy, Saturn yellowish, Jupiter cream). */
const PLANET_TINT: Partial<Record<SkyBodyId, [number, number, number]>> = {
  Mercury: [1, 0.93, 0.85],
  Venus: [1, 0.98, 0.9],
  Mars: [1, 0.62, 0.42],
  Jupiter: [1, 0.95, 0.85],
  Saturn: [1, 0.9, 0.7],
  Uranus: [0.8, 0.95, 1],
  Earth: [0.75, 0.87, 1],
  Moon: [1, 0.97, 0.92],
  Neptune: [0.7, 0.8, 1],
};
