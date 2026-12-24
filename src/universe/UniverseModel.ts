import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Data3DTexture,
  DoubleSide,
  Group,
  LinearFilter,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  Quaternion,
  RedFormat,
  ShaderMaterial,
  SphereGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import type { Loader } from '../core/Loader';
import { sendTexture } from '../core/uploads';
import { inflate } from '../utils/inflate.ts';
import data from '../data/generated/universe.json';
import { CMB_RADIUS_MPC, comovingMpc, EVIDENCE } from '../config/universe';
import lgPhotos from '../data/generated/localgroup.json';
import { DISC_IMAGE, DISC_IMAGE_WIDTH_PC } from '../config/galaxy';
import { GAL } from '../galaxy/GalaxyModel';

import { equatorialToScene } from '../physics/frames';
import { MemberBody, MILKY_WAY_DEPTH } from '../galaxy/objects/MemberBody';
import { besideHost, enlargement, wantedPx } from './enlarge';
import galVert from '../shaders/universe/galaxies.vert?raw';
import galFrag from '../shaders/universe/galaxies.frag?raw';
import { LowRes } from '../core/LowRes';
import densVert from '../shaders/universe/density.vert?raw';
import densFrag from '../shaders/universe/density.frag?raw';
import { FlowField } from './FlowField';
import { Random } from '../utils/random';
import cmbVert from '../shaders/universe/cmb.vert?raw';
import cmbFrag from '../shaders/universe/cmb.frag?raw';
import deepFieldVert from '../shaders/universe/deepfield.vert?raw';
import deepFieldFrag from '../shaders/universe/deepfield.frag?raw';
import photoVert from '../shaders/universe/photo.vert?raw';
import photoFrag from '../shaders/universe/photo.frag?raw';
import basinFrag from '../shaders/universe/basin.frag?raw';

/** Milky Way: absolute magnitude and light width (Mpc) for its size on the map. */
const MW_VMAG = -20.9;
const MW_LIGHT_MPC = 0.032;
/** How far an enlarged picture turns to the camera (1: fully); its true tilt returns with its true size. */
const FACE_CAMERA = 0.8;
/** Light of the bodies, to match the photographs. */
const BODY_GAIN = 1.25;

/** Galaxies drifting down the flow lines (cinematic flow layer). */

/** A galaxy picture on a quad; `distMpc` is its distance from the Milky Way. */
export interface GalaxyPhoto {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  name: string;
  widthMpc: number;
}

/** A Local Group galaxy on the map: its picture, turned and enlarged by `placeLocalGroup`. */
export interface GroupPhoto extends GalaxyPhoto {
  /** Its place and true orientation (scene frame). */
  centre: Vector3;
  facing: Quaternion;
  /** Width of its light (Mpc) and absolute magnitude. */
  lightMpc: number;
  vmag: number;
  /** The galaxy it orbits closely, if that one is drawn too. */
  host: GroupPhoto | null;
  enlarge: number;
  /** 0..1: hidden while it sits inside its enlarged host. */
  show: number;
  /** The galaxy as a solid body: drawn instead of the picture once it is more than a few pixels wide. */
  body: MemberBody;
}

function photoMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: photoVert,
    fragmentShader: photoFrag,
    uniforms: { uMap: { value: null }, uOpacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
}

const BASE = `${import.meta.env.BASE_URL}`;

/** Equatorial J2000 unit vector. */
export function radecUnit(raDeg: number, decDeg: number, out = new Vector3()): Vector3 {
  const ra = (raDeg * Math.PI) / 180;
  const de = (decDeg * Math.PI) / 180;
  return out.set(Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de));
}

/** Data frame (equatorial Cartesian) → scene frame, the same orientation as the solar and galaxy scenes. */
export const EQ_TO_SCENE = (() => {
  const x = equatorialToScene(0, 0);
  const y = equatorialToScene(90, 0);
  const z = equatorialToScene(0, 90);
  return new Matrix4().makeBasis(x, y, z);
})();

/** Equatorial → Galactic (rows: the Galactic axes in equatorial coordinates). */
const EQ_TO_GAL = (() => {
  const X = radecUnit(266.405, -28.936);
  const Y = radecUnit(318.004, 48.33);
  const Z = radecUnit(192.8595, 27.1283);
  return new Matrix3().set(X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z);
})();

type PointsMat = ShaderMaterial & { uniforms: Record<'uScale' | 'uMinPx' | 'uMaxPx' | 'uBrightness' | 'uCrisp', { value: number }> };

function pointsMaterial(): PointsMat {
  return new ShaderMaterial({
    vertexShader: galVert,
    fragmentShader: galFrag,
    uniforms: { uScale: { value: 1 }, uMinPx: { value: 1 }, uMaxPx: { value: 24 }, uBrightness: { value: 1 }, uCrisp: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  }) as PointsMat;
}

export function pointCloud(pos: Float32Array, color: Float32Array, size: Float32Array): Points<BufferGeometry, PointsMat> {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aColor', new BufferAttribute(color, 3));
  g.setAttribute('aSize', new BufferAttribute(size, 1));
  const p = new Points(g, pointsMaterial());
  p.frustumCulled = false;
  return p;
}

const EARLY = [1.0, 0.8, 0.58];
const LATE = [0.68, 0.8, 1.0];

/**
 * The universe map's layers, all in the data frame (equatorial Mpc) inside
 * `group`, which turns them into the scene frame: Local Group members,
 * 2MRS and SDSS galaxies, the dark-matter density volume, the flow lines
 * and the CMB sphere. Built from scripts/build-universe.mjs output; the
 * binary parts load on first use.
 */
export class UniverseModel {
  readonly group = new Group();
  localGroup: Points<BufferGeometry, PointsMat>;
  /** The galaxies of `localGroup`, in its order, and their colours. */
  private readonly pointNames: string[];
  private readonly pointCol: Float32Array;
  private readonly pointK = new Map<string, number>();

  /** The members drawn as points give way to their stars up close (`amount`: 0..1). */
  yieldPoints(amount: (name: string) => number): void {
    const col = this.localGroup.geometry.getAttribute('aColor');
    this.pointNames.forEach((n, i) => {
      const k = amount(n);
      if (k === (this.pointK.get(n) ?? 0)) return;
      this.pointK.set(n, k);
      for (let c = 0; c < 3; c++) col.array[3 * i + c] = this.pointCol[3 * i + c] * (1 - k);
      col.needsUpdate = true;
    });
  }
  twoMrs: Points<BufferGeometry, PointsMat> | null = null;
  sdss: Points<BufferGeometry, PointsMat> | null = null;
  density: Mesh<BoxGeometry, ShaderMaterial> | null = null;
  flow: FlowField | null = null;
  /** Laniakea's boundary (basin of attraction of the Milky Way's flow). */
  basin: Mesh<BoxGeometry, ShaderMaterial> | null = null;
  /** Hot cluster gas (MCXC X-ray clusters): soft pink glows of radius R500. */
  gas: Points<BufferGeometry, PointsMat> | null = null;
  readonly cmb: Mesh<SphereGeometry, ShaderMaterial>;
  /** Hubble's Ultra Deep Field all round: the sky behind the Local Group. */
  readonly deepField: Mesh<SphereGeometry, ShaderMaterial>;
  private deepFieldAsked = false;
  readonly milkyWay: Points<BufferGeometry, PointsMat>;
  private loading: Promise<void> | null = null;
  /** Local Group members drawn from their photos (scene frame). */
  readonly photos: GroupPhoto[] = [];
  /** The Milky Way among them. */
  readonly home: GroupPhoto;
  /** Evidence-stop pictures (Bullet Cluster, Abell 1689, Coma), shown near them. */
  readonly evidencePhotos: (GalaxyPhoto & { centre: Vector3 })[] = [];
  /** The Milky Way's own disc (scene frame, outside `group`). */
  readonly milkyWayDisc: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Scene-frame extras (the Milky Way disc); added next to `group`. */
  readonly sceneGroup = new Group();

  constructor(private readonly loader: Loader) {
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(EQ_TO_SCENE);

    // The Milky Way: a soft glow at the origin.
    this.milkyWay = pointCloud(new Float32Array([0, 0, 0]), new Float32Array([1, 0.9, 0.75]), new Float32Array([0.05]));
    this.milkyWay.material.uniforms.uMinPx.value = 5;

    // Local Group members (McConnachie 2012): size and colour from the V luminosity.
    // Members with a photo are drawn from it, not as a point.
    const withPhoto = new Set(lgPhotos.galaxies.map((g) => g.name));
    const lg = data.localGroup.filter((g) => !withPhoto.has(g.name));
    const pos = new Float32Array(lg.length * 3);
    const col = new Float32Array(lg.length * 3);
    const size = new Float32Array(lg.length);
    const u = new Vector3();
    lg.forEach((g, i) => {
      radecUnit(g.ra, g.dec, u).multiplyScalar(g.dMpc);
      pos.set([u.x, u.y, u.z], i * 3);
      const M = g.vmag ?? -10;
      // Kiloparsecs: dwarfs a few kpc, M31 ~ 40 kpc across.
      // Faint dwarfs: small and dim (most are barely visible even in deep images).
      size[i] = Math.min(0.02, 0.0012 * 10 ** (-0.12 * (M + 10)));
      const k = Math.min(1, Math.max(0.2, 0.2 + (-M - 8) / 10));
      col.set([0.9 * k, 0.85 * k, 0.8 * k], i * 3);
    });
    this.localGroup = pointCloud(pos, col, size);
    this.pointNames = lg.map((g) => g.name);
    this.pointCol = col.slice();
    this.localGroup.material.uniforms.uMinPx.value = 1.5;

    // The CMB.
    this.cmb = new Mesh(
      new SphereGeometry(CMB_RADIUS_MPC, 128, 64),
      new ShaderMaterial({
        vertexShader: cmbVert,
        fragmentShader: cmbFrag,
        uniforms: { uMap: { value: null }, uEqToGal: { value: EQ_TO_GAL }, uOpacity: { value: 0 } },
        side: BackSide,
        depthWrite: false,
      }),
    );
    this.cmb.frustumCulled = false;
    this.cmb.renderOrder = -10;

    // The far galaxies behind the Local Group (loaded when first shown).
    this.deepField = new Mesh(
      new SphereGeometry(1, 32, 16),
      new ShaderMaterial({
        vertexShader: deepFieldVert,
        fragmentShader: deepFieldFrag,
        uniforms: { uMap: { value: null }, uOpacity: { value: 0 } },
        side: BackSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.deepField.frustumCulled = false;
    this.deepField.renderOrder = -9;
    this.deepField.visible = false;

    this.group.add(this.cmb, this.deepField, this.milkyWay, this.localGroup);

    // Local Group photos: each quad faces the Milky Way, north up and east to
    // the left as on the sky, so from home it looks like the photograph.
    const dirU = new Vector3();
    const north = new Vector3();
    const west = new Vector3();
    for (const p of lgPhotos.galaxies) {
      const g = data.localGroup.find((x) => x.name === p.name);
      if (!g) continue;
      const W = p.widthPc / 1e6;
      // The picture hangs from its light-weighted centre, which sits on the galaxy's position.
      const mesh = new Mesh(new PlaneGeometry(W, W).translate(-(p.centre[0] - 0.5) * W, (p.centre[1] - 0.5) * W, 0), photoMaterial());
      const ra = (g.ra * Math.PI) / 180;
      const de = (g.dec * Math.PI) / 180;
      radecUnit(g.ra, g.dec, dirU);
      north.set(-Math.sin(de) * Math.cos(ra), -Math.sin(de) * Math.sin(ra), Math.cos(de));
      west.set(Math.sin(ra), -Math.cos(ra), 0);
      const toHome = dirU.clone().negate();
      const facing = new Quaternion().setFromRotationMatrix(new Matrix4().multiplyMatrices(EQ_TO_SCENE, new Matrix4().makeBasis(west, north, toHome)));
      const centre = dirU.clone().multiplyScalar(g.dMpc).applyMatrix4(EQ_TO_SCENE);
      mesh.frustumCulled = false;
      mesh.visible = false;
      const body = MemberBody.of(p, W);
      this.sceneGroup.add(mesh, body.group);
      this.photos.push({ mesh, name: p.name, widthMpc: W, centre, facing, lightMpc: 2 * p.r90 * W, vmag: g.vmag ?? -12, host: null, enlarge: 1, show: 1, body });
      this.pendingPhotos.push([mesh, `textures/localgroup/${p.file}`, body]);
    }

    // Evidence stops: their pictures facing the Milky Way, like the Local Group's.
    for (const ev of EVIDENCE) {
      const sp = ev.space;
      if (!sp) continue;
      const d = sp.distMpc ?? comovingMpc(sp.z ?? 0);
      const W = sp.widthMpc;
      const mesh = new Mesh(new PlaneGeometry(W, W / sp.aspect), photoMaterial());
      const ra = (sp.ra * Math.PI) / 180;
      const de = (sp.dec * Math.PI) / 180;
      radecUnit(sp.ra, sp.dec, dirU);
      north.set(-Math.sin(de) * Math.cos(ra), -Math.sin(de) * Math.sin(ra), Math.cos(de));
      west.set(Math.sin(ra), -Math.cos(ra), 0);
      const centre = dirU.clone().multiplyScalar(d);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.makeBasis(west, north, dirU.clone().negate()).setPosition(centre);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);
      this.evidencePhotos.push({ mesh, name: ev.id, widthMpc: W, centre });
      this.pendingPhotos.push([mesh, `textures/evidence/${ev.id === 'coma' ? 'coma' : ev.id === 'lensing' ? 'a1689' : 'bullet'}_space.webp`]);
    }

    // The Milky Way: the face-on disc picture in the Galactic plane (scene frame).
    const Wd = DISC_IMAGE_WIDTH_PC / 1e6;
    this.milkyWayDisc = new Mesh(new PlaneGeometry(Wd, Wd), photoMaterial());
    const xAxis = GAL.ys.clone().negate();
    const yAxis = GAL.xs.clone().negate();
    const discFacing = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xAxis, yAxis, new Vector3().crossVectors(xAxis, yAxis)));
    this.milkyWayDisc.frustumCulled = false;
    this.milkyWayDisc.visible = false;
    const homeBody = new MemberBody('lg-mw', MILKY_WAY_DEPTH, Wd);
    this.pendingPhotos.push([this.milkyWayDisc, DISC_IMAGE.high, homeBody]);
    this.sceneGroup.add(this.milkyWayDisc, homeBody.group);
    this.home = { mesh: this.milkyWayDisc, name: 'The Galaxy', widthMpc: Wd, centre: GAL.centre.clone().multiplyScalar(1e-6), facing: discFacing, lightMpc: MW_LIGHT_MPC, vmag: MW_VMAG, host: null, enlarge: 1, show: 1, body: homeBody };
    const m31 = this.photos.find((p) => p.name.startsWith('Andromeda (M31'));
    for (const p of this.photos) {
      const g = data.localGroup.find((x) => x.name === p.name);
      if (p !== m31) p.host = g?.group === 'MW' ? this.home : g?.group === 'M31' ? (m31 ?? null) : null;
    }
  }

  private readonly qTurn = new Quaternion();
  private readonly vNormal = new Vector3();
  private readonly vToCam = new Vector3();

  /** k: 0..1, how much of the deep field shows. */
  showDeepField(k: number): void {
    const u = this.deepField.material.uniforms;
    if (k > 0.002 && !this.deepFieldAsked) {
      this.deepFieldAsked = true;
      this.loader.loadDeferred('textures/universe/deepfield.webp').then((t) => (u.uMap.value = t), () => undefined);
    }
    u.uOpacity.value = k;
    this.deepField.visible = k > 0.002 && u.uMap.value !== null;
  }

  /**
   * Local Group galaxies for this camera (Mpc): enlarged to a readable size from afar and turned
   * towards the camera, at true size and tilt up close. `k` 0..1 scales the enlargement (it goes away
   * as the group itself shrinks to a dot). `scale`: device px per unit at distance 1.
   */
  placeLocalGroup(cam: Vector3, scale: number, k: number): void {
    const place = (p: GroupPhoto) => {
      const dist = Math.max(cam.distanceTo(p.centre), 1e-6);
      p.enlarge = enlargement((p.lightMpc * scale) / dist, wantedPx(p.vmag) * k * (scale / 1086));
      const m = p.mesh;
      m.position.copy(p.centre);
      m.scale.setScalar(p.enlarge);
      const turn = FACE_CAMERA * (1 - 1 / p.enlarge);
      p.body.place(p.centre, p.facing, p.enlarge);
      this.vNormal.set(0, 0, 1).applyQuaternion(p.facing);
      this.vToCam.subVectors(cam, p.centre).normalize();
      // The nearer face: a disc seen from below turns its underside, not all the way round.
      if (this.vNormal.dot(this.vToCam) < 0) this.vToCam.negate();
      this.qTurn.setFromUnitVectors(this.vNormal, this.vToCam);
      m.quaternion.identity().slerp(this.qTurn, turn).multiply(p.facing);
    };
    place(this.home);
    for (const p of this.photos) place(p);
    for (const p of this.photos) {
      const h = p.host;
      p.show = h && h.enlarge > 1.05 ? besideHost(p.centre.distanceTo(h.centre), 0.5 * h.lightMpc * h.enlarge) : 1;
    }
  }

  /**
   * Draw a member `k` strong: as a body with its true tilt and depth, or as the flat picture while it
   * is only a few pixels wide. `scale`: device px per unit at distance 1.
   */
  drawMember(p: GroupPhoto, cam: PerspectiveCamera, k: number, scale: number): void {
    const px = (p.lightMpc * p.enlarge * scale) / Math.max(cam.position.distanceTo(p.centre), 1e-9);
    let solid = p.body.ready ? MathUtils.smoothstep(px, 9, 16) : 0;
    // The Milky Way has no close-up here: large and seen from above its disc, the picture is the sharper.
    if (p === this.home) {
      const above = Math.abs(this.vNormal.set(0, 0, 1).applyQuaternion(p.facing).dot(this.vToCam.subVectors(cam.position, p.centre).normalize()));
      solid *= 1 - MathUtils.smoothstep(px, 110, 260) * MathUtils.smoothstep(above, 0.3, 0.6);
    }
    p.body.update(cam, solid * Math.min(1, k), BODY_GAIN, scale);
    const u = p.mesh.material.uniforms;
    u.uOpacity.value = k * (1 - solid);
    p.mesh.visible = u.uOpacity.value > 0.002 && u.uMap.value !== null;
  }

  private readonly pendingPhotos: [Mesh<PlaneGeometry, ShaderMaterial>, string, MemberBody?][] = [];

  /** Load the galaxy photos (once). */
  private loadPhotos(): Promise<void> {
    return Promise.all(
      this.pendingPhotos.map(([mesh, url, body]) =>
        this.loader.loadDeferred(url).then((t) => {
          mesh.material.uniforms.uMap.value = t;
          body?.setMap(t);
        }),
      ),
    ).then(() => undefined);
  }

  /** Fetch and build the catalogue layers (once). */
  load(): Promise<void> {
    return (this.loading ??= Promise.all([
      Promise.all([this.loadPhotos(), this.loadShapes(), this.loadCmb()]).then(() => new ArrayBuffer(0)),
      this.fetch(data.twomrs.file),
      this.fetch(data.sdss.file),
      this.fetch(data.density.file).then(inflate),
      this.fetch(data.flow.file),
      this.fetch(data.basin.file),
      this.fetch(data.gas.file),
    ]).then(async ([, mrs, sdss, dens, flow, basin, gas]) => {
      // A frame between the steps: the galaxy is still flying while this map is put together.
      const steps = [
        () => this.buildGas(new Float32Array(gas)),
        () => this.build2mrs(new Float32Array(mrs)),
        () => this.buildSdss(new Int16Array(sdss)),
        () => this.buildDensity(dens),
        () => this.buildFlow(new Float32Array(flow)),
        () => this.buildBasin(new Uint8Array(basin)),
      ];
      for (const step of steps) {
        step();
        await new Promise((ok) => setTimeout(ok));
      }
      this.loadWeb().catch((e) => console.warn('web', e));
    }));
  }

  private fetch(file: string): Promise<ArrayBuffer> {
    return fetch(`${BASE}data/universe/${file}`).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${file}`);
      return r.arrayBuffer();
    });
  }

  private build2mrs(f: Float32Array): void {
    const n = f.length / 4;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([f[i * 4], f[i * 4 + 1], f[i * 4 + 2]], i * 3);
      const m = f[i * 4 + 3];
      const early = m > 0;
      const M = early ? -m : m;
      col.set(early ? EARLY : LATE, i * 3);
      // Brighter galaxies are bigger: ~15 kpc at M_K = −21, ~60 kpc at −24.
      size[i] = 0.015 * 10 ** (-0.2 * (M + 21));
    }
    this.twoMrs = pointCloud(pos, col, size);
    // Near ones are drawn as galaxies: the type is catalogued, the direction of its axis is drawn at random.
    const rnd = new Random(0x2a5);
    const shape = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const early = f[i * 4 + 3] > 0;
      // Any direction in space is as likely for its axis.
      const z = rnd.next() * 2 - 1;
      const a = rnd.next() * Math.PI * 2;
      const s = Math.sqrt(1 - z * z);
      shape.set([s * Math.cos(a), z, s * Math.sin(a), early ? -(0.55 + 0.4 * rnd.next()) : Math.floor(rnd.next() * 5)], i * 4);
    }
    this.twoMrs.geometry.setAttribute('aShape', new BufferAttribute(shape, 4));
    const m = this.twoMrs.material;
    m.defines = { SHAPES: 1 };
    (m.uniforms as Record<string, { value: unknown }>).uShapes = { value: this.shapes };
    this.twoMrsBase = pos.slice();
    this.group.add(this.twoMrs);
  }

  /** Redshift-space positions of the 2MRS galaxies, and their shifts to real space (Mpc, along the line of sight). */
  private twoMrsBase: Float32Array | null = null;
  private twoMrsShift: Float32Array | null = null;
  private shiftLoading: Promise<void> | null = null;
  private shiftK = 0;

  /** Move the 2MRS galaxies between redshift space (k = 0) and the reconstructed real space (k = 1). */
  setRealSpace(k: number): Promise<void> {
    this.shiftLoading ??= this.fetch('2mrs_shift.bin').then((b) => void (this.twoMrsShift = new Float32Array(b)));
    return this.shiftLoading.then(() => {
      const p = this.twoMrs;
      const base = this.twoMrsBase;
      const sh = this.twoMrsShift;
      if (!p || !base || !sh || k === this.shiftK) return;
      this.shiftK = k;
      const pos = p.geometry.getAttribute('position') as BufferAttribute;
      const a = pos.array as Float32Array;
      for (let i = 0; i < sh.length; i++) {
        const x = base[i * 3];
        const y = base[i * 3 + 1];
        const z = base[i * 3 + 2];
        const d = Math.hypot(x, y, z) || 1;
        const s = (sh[i] * k) / d;
        a[i * 3] = x + x * s;
        a[i * 3 + 1] = y + y * s;
        a[i * 3 + 2] = z + z * s;
      }
      pos.needsUpdate = true;
    });
  }

  /**
   * The 2MRS galaxy under a screen point (CSS px), or -1. `toScreen` projects
   * a scene-frame point to CSS px (null when behind the camera).
   */
  pickGalaxy(px: number, py: number, toScreen: (v: Vector3) => { x: number; y: number } | null, maxPx = 9): number {
    const p = this.twoMrs;
    if (!p || !p.visible) return -1;
    const a = (p.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
    const v = new Vector3();
    let best = -1;
    let bd = maxPx * maxPx;
    for (let i = 0; i < a.length / 3; i++) {
      v.set(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]).applyMatrix4(EQ_TO_SCENE);
      const s = toScreen(v);
      if (!s) continue;
      const d = (s.x - px) ** 2 + (s.y - py) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  /** Catalogue values for the inspector (loaded on first use). */
  private meta: Promise<{ id: string[]; ra: number[]; dec: number[]; cz: number[]; k: number[]; type: string[] }> | null = null;
  galaxyMeta(): Promise<{ id: string[]; ra: number[]; dec: number[]; cz: number[]; k: number[]; type: string[] }> {
    return (this.meta ??= fetch(`${BASE}data/universe/2mrs_meta.json`).then((r) => r.json()));
  }

  /** Predicted line-of-sight peculiar velocity (km/s) of a 2MRS galaxy (from its real-space shift). */
  galaxyPecVel(i: number): Promise<number> {
    this.shiftLoading ??= this.fetch('2mrs_shift.bin').then((b) => void (this.twoMrsShift = new Float32Array(b)));
    return this.shiftLoading.then(() => -(this.twoMrsShift?.[i] ?? 0) * data.h0);
  }

  private buildSdss(q: Int16Array): void {
    const s = data.sdss.quantMpc;
    const n = q.length / 3;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n).fill(0.025);
    for (let i = 0; i < n * 3; i++) pos[i] = q[i] * s;
    // The equatorial stripe (|Dec| < 6°) bright, the rest dim: seen from the
    // celestial pole it is the classic SDSS slice, Sloan Great Wall included.
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      const sinDec = z / Math.max(Math.hypot(x, y, z), 1e-9);
      const k = Math.abs(sinDec) < 0.105 ? 1.15 : 0.3;
      col.set([0.85 * k, 0.82 * k, 1.0 * k], i * 3);
    }
    this.sdss = pointCloud(pos, col, size);
    this.group.add(this.sdss);
  }

  private buildDensity(d: Uint8Array): void {
    const N = data.density.n;
    const tex = new Data3DTexture(d, N, N, N);
    tex.format = RedFormat;
    tex.type = UnsignedByteType;
    tex.minFilter = tex.magFilter = LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    const H = data.density.halfMpc;
    this.density = new Mesh(
      new BoxGeometry(2 * H, 2 * H, 2 * H),
      new ShaderMaterial({
        vertexShader: densVert,
        fragmentShader: densFrag,
        uniforms: {
          uDensity: { value: tex },
          uWeb: { value: tex },
          uHasWeb: { value: 0 },
          uFocus: { value: 300 },
          uTone: { value: new Vector2(5, 700) },
          uCamObj: { value: new Vector3() },
          uHalf: { value: H },
          uIntensity: { value: 1 },
          uScience: { value: 0 },
          uSteps: { value: 144 },
        },
        side: BackSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
      }),
    );
    this.density.frustumCulled = false;
    this.density.renderOrder = -5;
    LowRes.apply(this.density);
    this.group.add(this.density);
  }

  /** The fine cosmic web (scripts/build-web.mjs), after the rest: the smooth measured field shows until it is in. */
  private shapes: Texture | null = null;
  private async loadShapes(): Promise<void> {
    this.shapes = await this.loader.loadDeferred('textures/universe/galaxies.webp');
  }

  private async loadCmb(): Promise<void> {
    // No mipmaps: they draw seams at the poles and l = 0 of the equirectangular map.
    this.cmb.material.uniforms.uMap.value = await this.loader.loadDeferred('textures/universe/cmb.webp', { mipmaps: false });
  }

  /** The fine cosmic web (scripts/build-web.mjs), after the rest: the smooth measured field shows until it is in. */
  private async loadWeb(): Promise<void> {
    const d = await inflate(await this.fetch('web.bin.z'));
    if (!this.density) return;
    const N = data.density.n;
    const tex = new Data3DTexture(d, N, N, N);
    tex.format = RedFormat;
    tex.type = UnsignedByteType;
    tex.minFilter = tex.magFilter = LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    await sendTexture(this.loader.renderer, tex);
    const u = this.density.material.uniforms;
    u.uWeb.value = tex;
    u.uHasWeb.value = 1;
  }

  private buildGas(f: Float32Array): void {
    const n = f.length / 5;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([f[i * 5], f[i * 5 + 1], f[i * 5 + 2]], i * 3);
      // Glow out to ~1.5 R500; brighter clusters are hotter and denser.
      size[i] = f[i * 5 + 3] * 1.5;
      const k = Math.min(1.6, 0.35 + 0.6 * Math.sqrt(f[i * 5 + 4]));
      col.set([1.0 * k, 0.42 * k, 0.78 * k], i * 3);
    }
    this.gas = pointCloud(pos, col, size);
    this.gas.visible = false;
    this.group.add(this.gas);
  }

  private buildBasin(m: Uint8Array): void {
    const N = data.basin.n;
    const tex = new Data3DTexture(m, N, N, N);
    tex.format = RedFormat;
    tex.type = UnsignedByteType;
    tex.minFilter = tex.magFilter = LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    const H = data.basin.halfMpc;
    this.basin = new Mesh(
      new BoxGeometry(2 * H, 2 * H, 2 * H),
      new ShaderMaterial({
        vertexShader: densVert,
        fragmentShader: basinFrag,
        uniforms: { uMask: { value: tex }, uCamObj: { value: new Vector3() }, uHalf: { value: H }, uIntensity: { value: 0 } },
        side: BackSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
      }),
    );
    this.basin.frustumCulled = false;
    this.basin.renderOrder = -4;
    LowRes.apply(this.basin);
    this.basin.visible = false;
    this.group.add(this.basin);
  }

  private buildFlow(f: Float32Array): void {
    this.flow = new FlowField(f, data.flow.lengths);
    this.flow.group.visible = false;
    this.group.add(this.flow.group);
  }

  /** Point layers, for per-frame uniforms. */
  get pointLayers(): Points<BufferGeometry, PointsMat>[] {
    return [this.milkyWay, this.localGroup, this.twoMrs, this.sdss, this.gas].filter((p): p is Points<BufferGeometry, PointsMat> => !!p);
  }

  /** Camera position in the data frame (for the volume's ray march). */
  toData(scenePos: Vector3, out: Vector3): Vector3 {
    return out.copy(scenePos).applyMatrix4(this.inverse);
  }

  private readonly inverse = new Matrix4().copy(EQ_TO_SCENE).invert();
}
