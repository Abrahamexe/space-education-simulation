import { BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, NormalBlending, Points, ShaderMaterial, Vector3, type PerspectiveCamera } from 'three';
import { JD_UNIX_EPOCH } from '../config/astro';
import { TDB_MINUS_UTC_S } from '../core/Time';
import type { FrameContext, Updatable } from '../core/types';
import { ECLIPTIC_TO_SCENE } from '../physics/frames';
import { temeToEcliptic } from '../spacecraft/tle';
import { ribbonData, ribbonGeometry } from '../spacecraft/Ribbon';
import vert from '../shaders/swarm/swarm.vert?raw';
import frag from '../shaders/swarm/swarm.frag?raw';
import type { CelestialBody } from './CelestialBody';
import { lineMaterial } from './EventGuides';

/** In the order of scripts/fetch-earthsats.mjs. */
export const SWARM_GROUPS = ['starlink', 'constellation', 'navigation', 'geo', 'station', 'other', 'rocket', 'debris'] as const;
export type SwarmGroup = (typeof SWARM_GROUPS)[number];

export const SWARM_COLOR: Record<SwarmGroup, string> = {
  starlink: '#8db8ff',
  constellation: '#b59cff',
  navigation: '#7fe0a0',
  geo: '#ffd27a',
  station: '#ffffff',
  other: '#c9d3df',
  rocket: '#ff9c62',
  debris: '#ff6a5c',
};

const RE = 6378.137;
const MU = 398600.4418;
const J2 = 1.08262668e-3;
const TAU = Math.PI * 2;
/** GM of the Earth in Earth radii³ per day². */
const MU_DAY = (MU * 86400 * 86400) / RE ** 3;
/** The angles are brought up to date (in doubles) when this old (days); between, the graphics card moves the points. */
const STALE = 0.004;
/** Gone when the Earth is but a dot: camera distance in Earth radii. */
const FADE = [60, 140] as const;
const HEAD = 12;
const ROW = 20;

export interface SwarmObject {
  index: number;
  norad: number;
  name: string;
  group: SwarmGroup;
  year: number;
  /** Height of the lowest and highest point (km), tilt (deg), time round (min). */
  low: number;
  high: number;
  tilt: number;
  period: number;
}

/**
 * Everything followed in orbit round the Earth, some twenty thousand points at their places: a Kepler
 * orbit with the drifts from the Earth's flattening, as in spacecraft/tle.ts. The element sets are a
 * snapshot (`epoch`): weeks away from it the cloud is still right, single places are not.
 */
export class EarthSwarm implements Updatable {
  count = 0;
  /** Date of the element sets (JD, UTC). */
  epoch = 0;
  counts = Object.fromEntries(SWARM_GROUPS.map((g) => [g, 0])) as Record<SwarmGroup, number>;
  private readonly root = new Group();
  private points: Points<BufferGeometry, ShaderMaterial> | null = null;
  private orbit: Mesh | null = null;
  private loading: Promise<void> | null = null;
  private names: string[] = [];
  private ids = new Uint32Array();
  private groups = new Uint8Array();
  private years = new Uint16Array();
  /** Per object: mean motion (rad/day), eccentricity, inclination; node, perigee, mean anomaly at the epoch; drifts of node and perigee. */
  private el = new Float64Array();
  private angles = new Float32Array();
  private basedAt = Number.NaN;
  private on = false;
  private only: SwarmGroup | null = null;
  private chosen = -1;
  private readonly m = new Matrix4();
  private readonly v = new Vector3();

  constructor(
    private readonly earth: CelestialBody,
    world: Group,
  ) {
    this.root.name = 'earth-swarm';
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;
    world.add(this.root);
  }

  get visible(): boolean {
    return this.on;
  }

  set visible(v: boolean) {
    this.on = v;
    this.root.visible = v;
    if (!v) this.choose(null);
  }

  /** One group alone, or all of them. */
  show(group: SwarmGroup | null): void {
    this.only = group;
    this.basedAt = Number.NaN;
  }

  load(): Promise<void> {
    this.loading ??= (async () => {
      const base = import.meta.env.BASE_URL;
      const [bin, names] = await Promise.all([
        fetch(`${base}data/earthsats.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))),
        fetch(`${base}data/earthsats.txt`).then((r) => (r.ok ? r.text() : '')),
      ]);
      this.names = names.split('\n');
      this.build(new DataView(bin));
    })().catch((e) => {
      this.loading = null;
      throw e;
    });
    return this.loading;
  }

  private build(d: DataView): void {
    const n = (this.count = d.getUint32(0, true));
    this.epoch = d.getFloat64(4, true);
    this.ids = new Uint32Array(n);
    this.groups = new Uint8Array(n);
    this.years = new Uint16Array(n);
    this.el = new Float64Array(n * 8);
    this.angles = new Float32Array(n * 3);
    const orbit = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const o = HEAD + k * ROW;
      const id = d.getUint32(o, true);
      this.ids[k] = id & 0xffffff;
      this.groups[k] = id >>> 24;
      this.years[k] = d.getUint16(o + 18, true);
      this.counts[SWARM_GROUPS[this.groups[k]]]++;
      const motion = d.getFloat32(o + 4, true);
      const u = (j: number) => d.getUint16(o + 8 + j * 2, true) / 65536;
      const e = u(0);
      const i = u(1) * Math.PI;
      const a = Math.cbrt(MU_DAY / motion ** 2);
      const j2 = 1.5 * J2 * (1 / (a * (1 - e * e))) ** 2 * motion;
      this.el.set([motion, e, i, u(2) * TAU, u(3) * TAU, u(4) * TAU, -j2 * Math.cos(i), j2 * (2 - 2.5 * Math.sin(i) ** 2)], k * 8);
      orbit.set([motion, e, i], k * 3);
    }
    const g = new BufferGeometry();
    // three.js wants a position; the shader works it out itself.
    g.setAttribute('position', new BufferAttribute(this.angles, 3));
    g.setAttribute('aOrbit', new BufferAttribute(orbit, 3));
    g.setAttribute('aGroup', new BufferAttribute(Float32Array.from(this.groups), 1));
    g.setAttribute('aYear', new BufferAttribute(Float32Array.from(this.years), 1));
    const material = new ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uDt: { value: 0 },
        uMu: { value: MU_DAY },
        uYear: { value: 3000 },
        uOnly: { value: -1 },
        uFade: { value: 1 },
        uChosen: { value: -1 },
        uPx: { value: 1 },
        uSun: { value: new Vector3(1, 0, 0) },
        uColors: { value: SWARM_GROUPS.map((k) => new Color(SWARM_COLOR[k])) },
      },
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
    });
    this.points = new Points(g, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 24;
    this.root.add(this.points);
  }

  /** Days since the epoch of the element sets, on the elements' own clock. */
  private days(ctx: FrameContext): number {
    return ctx.time.jd - this.epoch;
  }

  update(ctx: FrameContext): void {
    if (!this.on || !this.points) return;
    const t = this.days(ctx);
    if (!(Math.abs(t - this.basedAt) < STALE)) this.rebase(t);
    const jd = ctx.time.jd + TDB_MINUS_UTC_S / 86400;
    // The elements' axes in the scene; one unit is an Earth radius.
    const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => {
      temeToEcliptic(v, jd);
      return new Vector3(v[0], v[1], v[2]).applyMatrix3(ECLIPTIC_TO_SCENE);
    });
    const r = this.earth.getRadius();
    this.root.matrix.makeBasis(axes[0], axes[1], axes[2]).scale(this.v.set(r, r, r)).setPosition(this.earth.getAbsolutePosition(this.v));
    this.root.matrixWorldNeedsUpdate = true;
    const u = this.points.material.uniforms;
    u.uDt.value = t - this.basedAt;
    u.uYear.value = ctx.time.date.getUTCFullYear();
    u.uOnly.value = this.only ? SWARM_GROUPS.indexOf(this.only) : -1;
    const sun = this.earth.getAbsolutePosition(new Vector3()).negate().normalize();
    (u.uSun.value as Vector3).set(sun.dot(axes[0]), sun.dot(axes[1]), sun.dot(axes[2]));
  }

  /** Once the camera has moved. */
  updateView(ctx: FrameContext): void {
    if (!this.on || !this.points) return;
    const d = this.earth.getRenderPosition(this.v).distanceTo(ctx.cameraPosition) / this.earth.getRadius();
    const u = this.points.material.uniforms;
    u.uFade.value = 1 - Math.min(1, Math.max(0, (d - FADE[0]) / (FADE[1] - FADE[0])));
    // Finer from far off, where they crowd together.
    u.uPx.value = ctx.pixelRatio * (d < 3 ? 2.6 : d < 8 ? 2.1 : 1.8);
    if (this.orbit) (this.orbit.material as ShaderMaterial).uniforms.uHalf.value = (1.5 * ctx.pixelRatio) / 2 / Math.max(ctx.viewportHeight, 1);
  }

  private rebase(t: number): void {
    const { el, angles } = this;
    for (let k = 0, n = this.count; k < n; k++) {
      const o = k * 8;
      angles[k * 3] = (el[o + 3] + el[o + 6] * t) % TAU;
      angles[k * 3 + 1] = (el[o + 4] + el[o + 7] * t) % TAU;
      angles[k * 3 + 2] = (el[o + 5] + el[o] * t) % TAU;
    }
    this.basedAt = t;
    this.points!.geometry.attributes.position.needsUpdate = true;
  }

  /** Place in the elements' axes, Earth radii, for a mean anomaly `ahead` of today's. */
  private place(k: number, dt: number, out: Vector3, E?: number): Vector3 {
    const o = k * 8;
    const e = this.el[o + 1];
    const i = this.el[o + 2];
    const node = this.angles[k * 3];
    const peri = this.angles[k * 3 + 1];
    if (E === undefined) {
      const M = this.angles[k * 3 + 2] + this.el[o] * dt;
      E = M + e * Math.sin(M);
      for (let j = 0; j < 5; j++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    }
    const a = Math.cbrt(MU_DAY / this.el[o] ** 2);
    const x = a * (Math.cos(E) - e);
    const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const [cw, sw, cn, sn, ci] = [Math.cos(peri), Math.sin(peri), Math.cos(node), Math.sin(node), Math.cos(i)];
    const px = cw * x - sw * y;
    const py = sw * x + cw * y;
    return out.set(cn * px - sn * ci * py, sn * px + cn * ci * py, Math.sin(i) * py);
  }

  /** The object nearest to a point of the screen (CSS px), if one is under it. */
  pick(x: number, y: number, ctx: { jd: number; camera: PerspectiveCamera; width: number; height: number }, reach = 9): SwarmObject | null {
    if (!this.on || !this.points) return null;
    const dt = ctx.jd - this.epoch - this.basedAt;
    const year = new Date((ctx.jd - JD_UNIX_EPOCH) * 86_400_000).getUTCFullYear();
    // The root's matrix in the world as drawn.
    this.root.updateWorldMatrix(true, false);
    this.m.copy(ctx.camera.projectionMatrix).multiply(ctx.camera.matrixWorldInverse).multiply(this.root.matrixWorld);
    const eye = ctx.camera.position.clone().applyMatrix4(this.root.matrixWorld.clone().invert());
    const p = this.v;
    let best = -1;
    let score = reach;
    for (let k = 0; k < this.count; k++) {
      if ((this.only && SWARM_GROUPS[this.groups[k]] !== this.only) || this.years[k] > year) continue;
      this.place(k, dt, p);
      const [ox, oy, oz] = [p.x, p.y, p.z];
      const w = this.m.elements[3] * ox + this.m.elements[7] * oy + this.m.elements[11] * oz + this.m.elements[15];
      if (w <= 0) continue;
      p.applyMatrix4(this.m);
      const d = Math.hypot(((p.x + 1) / 2) * ctx.width - x, ((1 - p.y) / 2) * ctx.height - y);
      if (d >= score) continue;
      // Behind the Earth?
      const [dx, dy, dz] = [ox - eye.x, oy - eye.y, oz - eye.z];
      const s = Math.min(1, Math.max(0, -(eye.x * dx + eye.y * dy + eye.z * dz) / (dx * dx + dy * dy + dz * dz)));
      if (s < 1 && Math.hypot(eye.x + dx * s, eye.y + dy * s, eye.z + dz * s) < 1) continue;
      best = k;
      score = d;
    }
    return best < 0 ? null : this.object(best);
  }

  find(norad: number): SwarmObject | null {
    const k = this.ids.indexOf(norad);
    return k < 0 ? null : this.object(k);
  }

  private object(k: number): SwarmObject {
    const [n, e, i] = this.el.subarray(k * 8, k * 8 + 3);
    const a = Math.cbrt(MU_DAY / n ** 2);
    return {
      index: k,
      norad: this.ids[k],
      name: this.names[k] || String(this.ids[k]),
      group: SWARM_GROUPS[this.groups[k]],
      year: this.years[k],
      low: (a * (1 - e) - 1) * RE,
      high: (a * (1 + e) - 1) * RE,
      tilt: (i * 180) / Math.PI,
      period: (TAU / n) * 1440,
    };
  }

  /** The height most of a group keeps to: its middle half (km). */
  heights(group: SwarmGroup): [number, number] {
    const g = SWARM_GROUPS.indexOf(group);
    const h: number[] = [];
    for (let k = 0; k < this.count; k++) if (this.groups[k] === g) h.push((Math.cbrt(MU_DAY / this.el[k * 8] ** 2) - 1) * RE);
    h.sort((a, b) => a - b);
    return [h[Math.floor(h.length * 0.25)] ?? 0, h[Math.floor(h.length * 0.75)] ?? 0];
  }

  /** Draws one object's orbit; null: none. */
  choose(o: SwarmObject | null): void {
    if (this.orbit) {
      this.orbit.removeFromParent();
      this.orbit.geometry.dispose();
      (this.orbit.material as ShaderMaterial).dispose();
      this.orbit = null;
    }
    this.chosen = o?.index ?? -1;
    if (this.points) this.points.material.uniforms.uChosen.value = this.chosen;
    if (!o) return;
    const pts: number[] = [];
    for (let j = 0; j <= 256; j++) pts.push(...this.place(o.index, 0, this.v, (j / 256) * TAU).toArray());
    this.orbit = new Mesh(ribbonGeometry(ribbonData(pts)), lineMaterial(SWARM_COLOR[o.group], 0.75));
    this.orbit.frustumCulled = false;
    this.root.add(this.orbit);
  }

  /** Where the chosen one is, in the scene's render space; null: none. */
  chosenAt(jd: number, out: Vector3): Vector3 | null {
    if (this.chosen < 0 || !this.on) return null;
    return this.place(this.chosen, jd - this.epoch - this.basedAt, out).applyMatrix4(this.root.matrixWorld);
  }
}
