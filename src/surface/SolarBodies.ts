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

const SUN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const SUN_FRAG = /* glsl */ `
uniform float uDisc;
uniform vec3 uTint;
uniform float uI;
uniform float uGlow;
varying vec2 vUv;
void main() {
  float r = length(vUv) / uDisc;
  float mu = sqrt(max(0.0, 1.0 - r * r));
  // Limb darkening (Neckel & Labs-like, visible band).
  float disc = r < 1.0 ? (0.4 + 0.6 * mu) : 0.0;
  float aa = smoothstep(1.0, 0.97, r);
  float glow = uGlow * (exp(-(r - 1.0) * 1.6) * 0.06 + exp(-(r - 1.0) * 0.25) * 0.012) * step(1.0, r);
  vec3 c = uTint * (disc * aa * uI + glow);
  gl_FragColor = vec4(c, 1.0);
}
`;

const BODY_VERT = /* glsl */ `
varying vec3 vN;
varying vec2 vUv;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
varying vec3 vN;
varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  float mu0 = max(dot(n, uSunward), 0.0);
  float mu = max(dot(n, -uView), 1e-3);
  // Lommel–Seeliger for the Moon (flat full Moon), Lambert for the planets.
  float lit = mix(mu0, 2.0 * mu0 / (mu0 + mu), uLommel);
  vec3 alb = texture2D(uMap, vUv).rgb;
  alb = pow(alb, vec3(2.2));
  vec3 c = alb * (lit * uBright + uEarthshine) * uTint;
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
  private readonly bodies: BodyMesh[] = [];
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly pointIds = SKY_BODIES.filter((b) => b !== 'Sun' && b !== 'Moon');
  private readonly tmp = new Vector3();
  private readonly m4 = new Matrix4();

  constructor(loader: Loader) {
    this.sun = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: { uDisc: { value: 0.2 }, uTint: { value: new Vector3(1, 1, 1) }, uI: { value: 40 }, uGlow: { value: 1 } },
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.sun.renderOrder = 20;
    this.sun.frustumCulled = false;
    this.group.add(this.sun);

    for (const id of SKY_BODIES) {
      if (id === 'Sun') continue;
      const mat = new ShaderMaterial({
        vertexShader: BODY_VERT,
        fragmentShader: BODY_FRAG,
        uniforms: {
          uMap: { value: null as Texture | null },
          uSunward: { value: new Vector3() },
          uView: { value: new Vector3() },
          uTint: { value: new Vector3(1, 1, 1) },
          uBright: { value: 1 },
          uEarthshine: { value: 0 },
          uLommel: { value: id === 'Moon' ? 1 : 0 },
          uAlpha: { value: 1 },
        },
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new Mesh(new SphereGeometry(1, id === 'Moon' ? 96 : 48, id === 'Moon' ? 64 : 32), mat);
      mesh.renderOrder = id === 'Moon' ? 32 : 30;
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
    opts: { sunI: number; moonBright: number; planetBright: (id: SkyBodyId) => number; ground: boolean },
  ): void {
    const b = sky.bodies;
    // Sun.
    const s = b.Sun;
    const tSun = transmittance(s.geomDir);
    const sunU = this.sun.material.uniforms;
    const discPx = Math.max(SolarBodies.px(s.radius, pxPerRad), 2);
    const halfPx = Math.max(discPx * 6, 60);
    const half = (halfPx / pxPerRad) * SUN_D;
    this.sun.position.set(s.dir[0], s.dir[1], s.dir[2]).multiplyScalar(SUN_D);
    this.sun.scale.setScalar(half);
    sunU.uDisc.value = discPx / halfPx;
    sunU.uTint.value.set(tSun[0], tSun[1], tSun[2]);
    sunU.uI.value = opts.sunI;
    this.sun.visible = !(opts.ground && s.alt < -1.2);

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
      const tr = transmittance(st.geomDir);
      u.uTint.value.set(tr[0], tr[1], tr[2]);
      const px = SolarBodies.px(r, pxPerRad);
      const below = opts.ground && st.alt < -1;
      if (bm.id === 'Moon') {
        u.uBright.value = opts.moonBright;
        u.uEarthshine.value = 0.004 * opts.moonBright * (1 - st.phase);
        u.uAlpha.value = 1;
        bm.mesh.visible = !below;
      } else {
        // The disc takes over from the point as it grows past a couple of pixels.
        const a = Math.min(1, Math.max(0, (px - 1.2) / 2.5));
        u.uAlpha.value = a;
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
      mag.setX(i, st.mag + Math.max(0, (px - 1.5) * 0.8));
      const c = PLANET_TINT[id] ?? [1, 1, 1];
      col.setXYZ(i, c[0], c[1], c[2]);
    });
    pos.needsUpdate = true;
    mag.needsUpdate = true;
    col.needsUpdate = true;
  }
}

/** Naked-eye colours (Mars ruddy, Saturn yellowish, Jupiter cream). */
const PLANET_TINT: Partial<Record<SkyBodyId, [number, number, number]>> = {
  Mercury: [1, 0.93, 0.85],
  Venus: [1, 0.98, 0.9],
  Mars: [1, 0.62, 0.42],
  Jupiter: [1, 0.95, 0.85],
  Saturn: [1, 0.9, 0.7],
  Uranus: [0.8, 0.95, 1],
  Neptune: [0.7, 0.8, 1],
};
