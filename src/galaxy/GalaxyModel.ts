import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  SphereGeometry,
  Group,
  Matrix4,
  Mesh,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import starsVert from '../shaders/galaxy/stars.vert?raw';
import { DiscSky } from './DiscSky';
import { DEEP_SKY } from '../config/deepsky';
import { catalog, type CatalogEntry } from './catalog/catalogs';
import { DiscVolume } from './DiscVolume';
import { GasBody } from './objects/GasBody';
import { StarDots } from './objects/StarDots';
import { DISC_WAVE_GLSL } from './discWave';
import starsFrag from '../shaders/galaxy/stars.frag?raw';
import deepVert from '../shaders/galaxy/deepfield.vert?raw';
import deepFrag from '../shaders/galaxy/deepfield.frag?raw';
import {
  DISC_IMAGE_WIDTH_PC,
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
  // Towards Sgr A* itself (Reid & Brunthaler 2004), 0.07° from l = 0, b = 0; the plane runs through it,
  // tilted so that the Sun stands Z0 above.
  const toCentre = equatorialToScene(266.4168, -29.0078);
  const centre = toCentre.clone().multiplyScalar(R0_PC);
  const tilt = Math.asin(Z0_PC / R0_PC);
  const n = galacticToScene(0, Math.PI / 2);
  n.addScaledVector(toCentre, -n.dot(toCentre)).normalize().multiplyScalar(Math.cos(tilt)).addScaledVector(toCentre, -Math.sin(tilt));
  const xs = toCentre.clone().negate();
  xs.addScaledVector(n, -xs.dot(n)).normalize();
  const ys = xs.clone().cross(n);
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

/** Is `p` on the other side of the disc's plane from the camera? */
export function beyondDisc(p: Vector3, camera: Vector3): boolean {
  const c = GAL.centre.dot(GAL.n);
  return (p.dot(GAL.n) - c) * (camera.dot(GAL.n) - c) < 0;
}

export function markerPosition(m: GalaxyMarker, out = new Vector3()): Vector3 {
  if (m.ra !== undefined && m.dec !== undefined) return equatorialToScene(m.ra, m.dec, out).multiplyScalar(m.distPc);
  return galacticToScene((m.l ?? 0) * DEG, (m.b ?? 0) * DEG, out).multiplyScalar(m.distPc);
}

type StarPoints = Points<BufferGeometry, ShaderMaterial>;

const floats = (a: ArrayLike<number>) => (a instanceof Float32Array ? a : Float32Array.from(a));

/** Light a star point must add to be drawn at all. */
const STAR_LEAST = 0.001;

/**
 * A cloud of stars in random order, small on screen: its first `share` carries the light of all, and
 * what was too faint to draw stays so.
 */
export function thinOut(points: StarPoints, share: number, brightness: number): void {
  const count = points.geometry.getAttribute('position').count;
  const n = Math.min(count, Math.max(1, Math.round(count * share)));
  points.geometry.setDrawRange(0, n);
  points.material.uniforms.uBrightness.value = brightness * (count / n);
  points.material.uniforms.uLeast.value = STAR_LEAST * (count / n);
}

export function makePoints(
  pos: ArrayLike<number>,
  col: ArrayLike<number>,
  size: ArrayLike<number>,
  o: { brightness: number; nearFade: number; minPx: number; maxPx?: number; soft?: 'haze'; cloudPc?: number; glow?: number; spreadPx?: number },
): StarPoints {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(floats(pos), 3));
  g.setAttribute('aColor', new BufferAttribute(floats(col), 3));
  g.setAttribute('aSize', new BufferAttribute(floats(size), 1));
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
        uLeast: { value: STAR_LEAST },
        ...(o.soft
          ? {
              uDesat: { value: 0.4 },
              uCloudPc: { value: o.cloudPc ?? 300 },
              uGlow: { value: o.glow ?? 3 },
              // By default the largest size a cloud is drawn at: no effect.
              uSpreadPx: { value: o.spreadPx ?? 140 },
            }
          : {}),
      },
      defines: o.soft ? { HAZE: '' } : {},
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  return pts;
}

/**
 * Uniforms of the outer disc's warp and corrugation wave (discWave.ts), shared by reference by
 * the disc's volume; GalaxyView advances uWaveT with its clock × speed.
 */
export const DISC_WAVE = {
  uWaveOn: { value: 1 },
  uWaveT: { value: 0 },
  /** How far the view has turned with the disc (rad), and the clock of the matter streaming through it (Myr). */
  uTurn: { value: 0 },
  uFlowT: { value: 0 },
  uGalCentre: { value: GAL.centre },
  uGalN: { value: GAL.n },
  uGalX: { value: GAL.xs },
  uGalY: { value: GAL.ys },
};

/**
 * The galaxy at large: the disc as a volume from outside (DiscVolume) and as a sky from inside
 * (DiscSky), a sparse halo with its globular clusters, the Sagittarius dwarf, the landmark stars of
 * the solar neighbourhood and the Sun.
 */
export class GalaxyModel {
  readonly group = new Group();
  /** The disc, bar and dust as one volume, with the gas structures over and under it. */
  readonly volume = new DiscVolume();
  /** The same disc round an object inside it. */
  readonly sky = new DiscSky();
  /** Every point cloud, for the shared per-frame uniforms. */
  readonly points: StarPoints[] = [];
  private readonly rnd = new Random(0x6a1a);

  constructor() {
    this.group.add(this.sky.mesh, this.volume.mesh);
    this.addHaloAndSatellites();
    this.addMarkers();
    void this.addGlobulars().catch(() => undefined);
    this.addDeepField();
  }

  /** Field clouds (the halo) fade in as the camera leaves the neighbourhood. */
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
    // The Magellanic Clouds are drawn from their photographs (GalaxyView).
    this.addSgrDwarf();
  }

  private readonly dwarf = new Group();
  private dwarfGas!: GasBody;
  private dwarfStars!: StarDots;

  /**
   * The Sagittarius dwarf: a spheroid some 10 000 ly long, pulled out across the disc and bent by the
   * Milky Way's tide (Ibata et al. 1997; Majewski et al. 2003). Single stars are drawn at random in it.
   */
  private addSgrDwarf(): void {
    const at = markerPosition(SATELLITES.find((s) => s.id === 'sgr-dwarf')!);
    const u = GAL.n.clone().addScaledVector(GAL.xs, -0.25).normalize();
    const v = new Vector3().crossVectors(u, GAL.ys).normalize();
    const w = new Vector3().crossVectors(u, v);
    const unit = 2300;
    this.dwarfGas = new GasBody({ model: 'dwarf', half: [5.5, 2.6, 2.2], unit }).place(new Vector3(), u, v, w);
    const rnd = new Random(0x5a9d);
    const stars: number[][] = [];
    const p = new Vector3();
    for (let i = 0; i < 6000; i++) {
      const x = rnd.gaussian() * 1.4;
      const wide = 0.34 + 0.07 * Math.abs(x);
      p.set(0, 0, 0)
        .addScaledVector(u, x * unit)
        .addScaledVector(v, (0.09 * x * Math.abs(x) + rnd.gaussian() * wide) * unit)
        .addScaledVector(w, rnd.gaussian() * wide * unit);
      stars.push([p.x, p.y, p.z, 1, 0.72 + 0.2 * rnd.next(), 0.45 + 0.3 * rnd.next(), Math.pow(rnd.next(), 9) * 0.5]);
    }
    this.dwarfStars = new StarDots(stars, 8, unit * 4);
    this.dwarf.name = 'galaxy-sgr-dwarf';
    this.dwarf.position.copy(at);
    this.dwarf.add(this.dwarfGas.mesh, this.dwarfStars.points);
    this.group.add(this.dwarf);
  }

  /** Every frame: the Sagittarius dwarf, 0..1 of it, and the size of its stars. */
  updateDwarf(camera: PerspectiveCamera, k: number, scale: number): void {
    this.dwarf.visible = k > 0.003;
    if (!this.dwarf.visible) return;
    // Under the disc seen from above (or the other way round): the disc is drawn over it.
    const order = beyondDisc(this.dwarf.position, camera.position) ? 0.9 : 2.95;
    this.dwarfGas.mesh.renderOrder = order;
    this.dwarfStars.points.renderOrder = order + 0.01;
    this.dwarfGas.update(camera, k);
    this.dwarfStars.update(camera, k);
    this.dwarfStars.points.material.uniforms.uScale.value = scale;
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
    this.sky.setPicture(tex);
  }

  /**
   * What does not turn with the disc (the far galaxies, the halo and its dwarf) goes back by `m`, the
   * turn undone about the centre: it stays put while the view follows the disc.
   */
  turnBack(m: Matrix4, q: Quaternion): void {
    this.deepField.quaternion.premultiply(q);
    for (const p of this.points) if (/^galaxy-(halo|globulars)/.test(p.name)) p.applyMatrix4(m);
    this.dwarf.applyMatrix4(m);
  }

  /** The distant-galaxy background, 0..1. */
  setDeepField(k: number): void {
    this.deepField.material.uniforms.uIntensity.value = 0.55 * k;
    this.deepField.visible = k > 0.002;
  }

  /** The Galaxy's known globular clusters at their measured places (Harris 2010). */
  private async addGlobulars(): Promise<void> {
    const list = await catalog('globulars');
    const made = new Map(DEEP_SKY.map((d) => [d.id, d]));
    const cloud = (entries: readonly CatalogEntry[], name: string) => {
      const pos: number[] = [];
      const col: number[] = [];
      const size: number[] = [];
      for (const e of entries) {
        // One built by hand stands at its own distance, a little off the catalogue's: one place for both.
        const own = e.twin ? made.get(e.twin) : undefined;
        const at = own ? equatorialToScene(own.ra, own.dec).multiplyScalar(own.distPc) : e.position;
        pos.push(at.x, at.y, at.z);
        // The bright ones (Omega Centauri: a million stars) stand out from the faint.
        const k = Math.min(1.3, 10 ** (-0.16 * ((e.get('mv') ?? -6) + 7.5)));
        col.push(1.0 * k, 0.86 * k, 0.62 * k);
        size.push(45);
      }
      // Each a ball of ~10^5 stars most of them within some 14 pc: a small fuzzy glow, a point from afar.
      // Near by, that glow would saturate into a flat white ball: it thins out as it grows.
      this.add(makePoints(pos, col, size, { brightness: 1.3, nearFade: 400, minPx: 2, maxPx: 8, soft: 'haze', cloudPc: 14, glow: 1.5, spreadPx: 8 }), name);
    };
    cloud(list.filter((e) => !e.twin), 'galaxy-globulars');
    // Those built by hand keep their place while the disc turns (turnBack), and so do their points.
    cloud(list.filter((e) => e.twin), 'galaxy-made-globulars');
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
}
