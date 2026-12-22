import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  OneMinusSrcColorFactor,
  SphereGeometry,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  Vector3,
  Vector4,
  ZeroFactor,
  type Texture,
} from 'three';
import starsVert from '../shaders/galaxy/stars.vert?raw';
import { DiscVolume } from './DiscVolume';
import { DISC_WAVE_GLSL } from './discWave';
import starsFrag from '../shaders/galaxy/stars.frag?raw';
import deepVert from '../shaders/galaxy/deepfield.vert?raw';
import deepFrag from '../shaders/galaxy/deepfield.frag?raw';
import {
  BULGE_HEIGHT_PC,
  DISC_IMAGE_WIDTH_PC,
  DISC_SCALE_HEIGHT_PC,
  GALAXY_VIEW as GV,
  NEIGHBOURHOOD,
  R0_PC,
  SATELLITES,
  Z0_PC,
  type GalaxyMarker,
} from '../config/galaxy';
import { equatorialToScene, galacticToScene } from '../physics/frames';
import { Random } from '../utils/random';

const DEG = Math.PI / 180;

/**
 * Galactocentric frame in scene orientation, origin at the Sun (pc).
 * xs: centre → Sun, ys: direction of Galactic rotation at the Sun,
 * n: north Galactic pole. The mid-plane passes Z0 below the Sun.
 */
export const GAL = (() => {
  const toCentre = galacticToScene(0, 0);
  const n = galacticToScene(0, Math.PI / 2);
  const ys = galacticToScene(Math.PI / 2, 0);
  const xs = toCentre.clone().negate();
  const centre = toCentre.clone().multiplyScalar(R0_PC).addScaledVector(n, -Z0_PC);
  return { xs, ys, n, centre };
})();

/**
 * Disc-image coordinates (fractions of the width, y down) → scene pc on the
 * mid-plane, z pc above it. Image right = −ys (l = 270°), image up = −xs
 * (towards the centre), seen from the north pole.
 */
export function imageToScene(nx: number, ny: number, z = 0, out = new Vector3()): Vector3 {
  const W = DISC_IMAGE_WIDTH_PC;
  return out
    .copy(GAL.centre)
    .addScaledVector(GAL.ys, -(nx - 0.5) * W)
    .addScaledVector(GAL.xs, -(0.5 - ny) * W)
    .addScaledVector(GAL.n, z);
}

export function markerPosition(m: GalaxyMarker, out = new Vector3()): Vector3 {
  if (m.ra !== undefined && m.dec !== undefined) return equatorialToScene(m.ra, m.dec, out).multiplyScalar(m.distPc);
  return galacticToScene((m.l ?? 0) * DEG, (m.b ?? 0) * DEG, out).multiplyScalar(m.distPc);
}

type StarPoints = Points<BufferGeometry, ShaderMaterial>;

export function makePoints(
  pos: ArrayLike<number>,
  col: ArrayLike<number>,
  size: ArrayLike<number>,
  o: { brightness: number; nearFade: number; minPx: number; maxPx?: number; soft?: 'glow' | 'absorb' | 'haze'; cloudPc?: number; glow?: number },
): StarPoints {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  g.setAttribute('aColor', new BufferAttribute(Float32Array.from(col), 3));
  g.setAttribute('aSize', new BufferAttribute(Float32Array.from(size), 1));
  const pts = new Points(
    g,
    new ShaderMaterial({
      vertexShader: DISC_WAVE_GLSL + starsVert,
      fragmentShader: starsFrag,
      uniforms: {
        uScale: { value: 1000 },
        uMaxPx: { value: o.maxPx ?? GV.maxPointPx },
        uMinPx: { value: o.minPx },
        uBrightness: { value: o.brightness },
        uNearFade: { value: o.nearFade },
        uExposure: { value: 0 },
        ...(o.soft
          ? {
              ...SOFT_GLOW,
              uCloudPc: { value: o.cloudPc ?? (o.soft === 'absorb' ? 220 : 300) },
              uGlow: { value: o.glow ?? (o.soft === 'glow' ? 0.34 : o.soft === 'haze' ? 3 : 1) },
              uMask: { value: o.soft === 'absorb' ? 0 : o.soft === 'haze' ? 1 : 0.25 },
              ...(o.soft === 'haze' ? { uHazeOn: { value: 1 } } : {}),
            }
          : {}),
      },
      defines: o.soft ? { SOFT_GLOW: '', ...(o.soft === 'absorb' ? { ABSORB: '' } : o.soft === 'haze' ? { HAZE: '' } : {}) } : {},
      transparent: true,
      depthWrite: false,
      // Absorbing dust multiplies what is already drawn by (1 − its colour).
      ...(o.soft === 'absorb'
        ? { blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneMinusSrcColorFactor }
        : { blending: AdditiveBlending }),
    }),
  );
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  return pts;
}

/**
 * The galaxy at large: the face-on disc image on the mid-plane, star
 * particles sampled from that image (so the 3-D sparkle and the picture
 * agree, with a thin disc and a puffed-up bulge), a sparse halo, the
 * satellite galaxies, the landmark stars of the solar neighbourhood and
 * the Sun.
 */
/**
 * Uniforms of the outer disc's warp and corrugation wave (discWave.ts), shared by reference by the
 * disc slices, the disc stars and the dust lane; GalaxyView advances uWaveT with its clock × speed.
 */
export const DISC_WAVE = {
  uWaveOn: { value: 1 },
  uWaveT: { value: 0 },
  uGalCentre: { value: GAL.centre },
  uGalN: { value: GAL.n },
  uGalX: { value: GAL.xs },
  uGalY: { value: GAL.ys },
};

/**
 * Disc light from inside the Galaxy (stars.vert SOFT_GLOW): the object in focus (view space, w = its
 * depth) and its radius, and how far the soft mode is on (0 outside the disc). Shared by reference by
 * the disc stars and the dust clouds; GalaxyView sets them every frame.
 */
export const SOFT_GLOW = {
  uFocusView: { value: new Vector4(0, 0, -1e9, 1e9) },
  uFocusR: { value: 0 },
  uSoftOn: { value: 0 },
  uDesat: { value: 0.4 },
};

export class GalaxyModel {
  readonly group = new Group();
  /** The disc, bar and dust as one volume, with the gas structures over and under it. */
  readonly volume = new DiscVolume();
  /** Every point cloud, for the shared per-frame uniforms. */
  readonly points: StarPoints[] = [];
  private discStars: StarPoints | null = null;
  private readonly rnd = new Random(0x6a1a);

  constructor() {
    this.group.add(this.volume.mesh);
    this.addHaloAndSatellites();
    this.addMarkers();
    this.addGlobulars();
    this.addDeepField();
  }

  /** Field clouds (disc stars, halo, satellites) fade in as the camera leaves the neighbourhood. */
  readonly field: StarPoints[] = [];
  private deepField!: Mesh<SphereGeometry, ShaderMaterial>;

  /** Points made elsewhere (NearStars) joining the galaxy's own: scaled and dimmed with them. */
  addPoints(p: StarPoints, name: string): void {
    this.add(p, name);
  }

  private add(p: StarPoints, name: string, field = false): void {
    p.name = name;
    p.userData.baseBrightness = p.material.uniforms.uBrightness.value;
    if (field) this.field.push(p);
    this.points.push(p);
    this.group.add(p);
  }

  private addHaloAndSatellites(): void {
    const rnd = this.rnd;
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    const p = new Vector3();
    const S = GV.starSizePc;
    for (let i = 0; i < GV.haloStars; i++) {
      p.set(rnd.gaussian(), rnd.gaussian(), rnd.gaussian()).multiplyScalar(9000).add(GAL.centre);
      pos.push(p.x, p.y, p.z);
      col.push(0.9, 0.85, 0.8);
      size.push(S * 0.8);
    }
    // The stellar halo: ~10^8 unresolved old stars per particle, a soft glow round the disc.
    const halo = makePoints(pos, col, size, { brightness: GV.brightness * 0.45, nearFade: 40, minPx: 0, soft: 'haze', cloudPc: 1600 });
    this.add(halo, 'galaxy-halo', true);
    // Satellite galaxies: each its own soft glow, clouds sized to the galaxy.
    for (const sat of SATELLITES) {
      // The Magellanic Clouds are drawn from their photographs (GalaxyView).
      if (!sat.count) continue;
      pos.length = 0;
      col.length = 0;
      size.length = 0;
      const c = markerPosition(sat);
      for (let i = 0; i < sat.count; i++) {
        p.set(rnd.gaussian(), rnd.gaussian() * 0.6, rnd.gaussian()).multiplyScalar(sat.radiusPc * 0.5).add(c);
        pos.push(p.x, p.y, p.z);
        const t = rnd.next() * 0.5;
        col.push(0.8 + 0.15 * t, 0.85 + 0.1 * t, 1);
        size.push(S * rnd.range(0.7, 1.2));
      }
      const pts = makePoints(pos, col, size, { brightness: GV.brightness * 0.45, nearFade: 40, minPx: 0, soft: 'haze', cloudPc: sat.radiusPc * 0.25 });
      this.add(pts, `galaxy-sat-${sat.id}`, true);
    }
  }

  private addMarkers(): void {
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    const p = new Vector3();
    for (const m of NEIGHBOURHOOD) {
      if (!m.star) continue;
      markerPosition(m, p);
      pos.push(p.x, p.y, p.z);
      col.push(...m.star);
      size.push(Math.max(0.02, m.distPc * 0.004));
    }
    this.add(makePoints(pos, col, size, { brightness: 1.6, nearFade: 0, minPx: 2.5, maxPx: 10 }), 'galaxy-markers');
    const sun = makePoints([0, 0, 0], [1.0, 0.86, 0.6], [0.02], { brightness: 2.4, nearFade: 0, minPx: 5, maxPx: 10 });
    sun.renderOrder = 3;
    this.add(sun, 'galaxy-sun');
  }

  /** Swap in a (higher-resolution) disc texture. */
  setDiscTexture(tex: Texture): void {
    this.volume.setPicture(tex);
  }

  /** The distant-galaxy background, 0..1. */
  setDeepField(k: number): void {
    this.deepField.material.uniforms.uIntensity.value = 0.55 * k;
    this.deepField.visible = k > 0.002;
  }

  /** About 150 globular clusters in the halo, concentrated towards the centre (Harris 2010). */
  private addGlobulars(): void {
    const rnd = new Random(0x6c0b);
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    const p = new Vector3();
    for (let i = 0; i < 150; i++) {
      // Density falls as r^-3.5 beyond about 1 kpc: r = r0 * u^(-1/2.5).
      const r = Math.min(1200 * Math.pow(Math.max(rnd.next(), 1e-3), -1 / 2.5), 40_000);
      const ct = rnd.range(-1, 1);
      const st = Math.sqrt(1 - ct * ct);
      const ph = rnd.next() * Math.PI * 2;
      p.copy(GAL.centre)
        .addScaledVector(GAL.xs, r * st * Math.cos(ph))
        .addScaledVector(GAL.ys, r * st * Math.sin(ph))
        .addScaledVector(GAL.n, r * ct);
      pos.push(p.x, p.y, p.z);
      col.push(1.0, 0.86, 0.62);
      size.push(45);
    }
    // Each a ball of ~10^5 stars some 30 pc across: a small fuzzy glow, a point from afar.
    this.add(makePoints(pos, col, size, { brightness: 1.3, nearFade: 20, minPx: 2, maxPx: 8, soft: 'haze', cloudPc: 30, glow: 1.5 }), 'galaxy-globulars');
  }

  private addDeepField(): void {
    this.deepField = new Mesh(
      new SphereGeometry(1, 64, 32),
      new ShaderMaterial({
        vertexShader: deepVert,
        fragmentShader: deepFrag,
        uniforms: { uIntensity: { value: 0 } },
        depthWrite: false,
        depthTest: false,
        side: BackSide,
      }),
    );
    this.deepField.frustumCulled = false;
    this.deepField.renderOrder = -10;
    this.deepField.name = 'deep-field';
    this.group.add(this.deepField);
  }

  /**
   * Absorbing dust for the view from inside the disc: clouds in a thin layer at the mid-plane (the
   * disc stars' own positions pressed to a third of their height), in clumps, so seen edge-on they
   * make a dark rift along the band of light. Drawn only behind the object in focus (stars.vert ABSORB).
   */
  private addDustClouds(stars: Float32Array, n: number): void {
    const rnd = new Random(0xd057);
    const pos: number[] = [];
    const p = new Vector3();
    const c = GAL.centre;
    const nrm = GAL.n;
    for (let i = 0; i < n; i++) {
      if (rnd.next() > 0.5) continue;
      p.set(stars[i * 3], stars[i * 3 + 1], stars[i * 3 + 2]);
      const h = p.clone().sub(c).dot(nrm);
      p.addScaledVector(nrm, -h * 0.7);
      // Clumps: a smooth pattern a few hundred pc across leaves gaps between the clouds.
      const clump = Math.sin(p.x / 650 + 1.3) * Math.sin(p.y / 820 + 0.4) * Math.sin(p.z / 740 + 2.1) + 0.4 * Math.sin(p.x / 230 + 0.7) * Math.sin(p.z / 260 + 1.9);
      if (clump < 0.05) continue;
      pos.push(p.x, p.y, p.z);
    }
    const m = pos.length / 3;
    // Reddening: blue light is absorbed more than red.
    const col = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) col.set([0.42, 0.52, 0.66], i * 3);
    const pts = makePoints(pos, col, new Float32Array(m).fill(1), {
      brightness: GV.dustAbsorb,
      nearFade: 40,
      minPx: 0,
      soft: 'absorb',
    });
    Object.assign(pts.material.uniforms, DISC_WAVE);
    // After the disc light, so it darkens it.
    pts.renderOrder = 2.6;
    this.add(pts, 'galaxy-dust-clouds', true);
  }

  /**
   * Disc stars from the image: positions drawn with probability rising with
   * the pixel's brightness, colours from the pixel. Thickness: a thin disc,
   * puffing up into the bulge near the centre.
   */
  buildDiscStars(image: CanvasImageSource): void {
    if (this.discStars) return;
    const N = 512;
    const canvas = document.createElement('canvas');
    canvas.width = N;
    canvas.height = N;
    const g2d = canvas.getContext('2d', { willReadFrequently: true });
    if (!g2d) return;
    g2d.drawImage(image, 0, 0, N, N);
    const px = g2d.getImageData(0, 0, N, N).data;
    const lum = new Float32Array(N * N);
    let maxL = 0;
    for (let i = 0; i < N * N; i++) {
      const l = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / (3 * 255);
      lum[i] = l;
      if (l > maxL) maxL = l;
    }
    const rnd = this.rnd;
    const count = GV.discStars;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const p = new Vector3();
    const toLinear = (c: number) => Math.pow(c / 255, 2.2);
    const S = GV.starSizePc;
    let n = 0;
    for (let guard = 0; n < count && guard < count * 60; guard++) {
      const fx = rnd.next();
      const fy = rnd.next();
      const i = Math.min(N - 1, Math.floor(fy * N)) * N + Math.min(N - 1, Math.floor(fx * N));
      const l = lum[i] / (maxL || 1);
      if (l < 0.04 || rnd.next() > Math.pow(l, 1.6)) continue;
      // Radius from the centre (pc) sets the thickness: bulge vs thin disc.
      const r = Math.hypot(fx - 0.5, fy - 0.5) * DISC_IMAGE_WIDTH_PC;
      const bulge = Math.max(0, 1 - r / 2600);
      const sigma = DISC_SCALE_HEIGHT_PC * 0.35 + bulge * bulge * BULGE_HEIGHT_PC;
      imageToScene(fx, fy, rnd.gaussian() * sigma, p);
      pos.set([p.x, p.y, p.z], n * 3);
      const rr = toLinear(px[i * 4]);
      const gg = toLinear(px[i * 4 + 1]);
      const bb = toLinear(px[i * 4 + 2]);
      const m = Math.max(rr, gg, bb, 1e-4);
      const k = 0.55 + 0.45 * l;
      col.set([(rr / m) * k, (gg / m) * k, (bb / m) * k], n * 3);
      size[n] = S * rnd.range(0.5, 1.25);
      n++;
    }
    const pts = makePoints(pos.subarray(0, n * 3), col.subarray(0, n * 3), size.subarray(0, n), {
      brightness: GV.brightness * 0.22,
      nearFade: 40,
      minPx: 0,
      soft: 'glow',
    });
    Object.assign(pts.material.uniforms, DISC_WAVE);
    this.discStars = pts;
    this.add(pts, 'galaxy-disc-stars', true);
    this.addDustClouds(pos, n);
  }
}
