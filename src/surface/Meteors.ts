import * as A from 'astronomy-engine';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Matrix3, Mesh, ShaderMaterial } from 'three';
import { tx } from '../i18n/core.ts';
import { mulMat3Vec, radecToVec, type Mat3, type Vec3 } from './astro';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * Meteors ("kayan yıldızlar"). The major annual showers of the IAU Meteor Data Center list, each with its
 * radiant, the Sun's longitude at its peak, its peak ZHR and how sharply it rises and falls
 * (ZHR = ZHRmax · 10^(−B·|λ☉ − λmax|), Jenniskens 1994); plus the sporadic background (≈ 6 an hour).
 * The rate seen from here is ZHR · sin(radiant altitude) · r^(Lm − 6.5) (r = 2.4), so a shower is
 * strongest when its radiant is high under a dark sky, and in simulation time: running the clock an
 * hour a second shows an hour's meteors in a second. Each meteor flies straight away from its radiant
 * along a great circle; faster streams leave shorter, quicker trails.
 */

export interface Shower {
  id: string;
  name: string;
  raDeg: number;
  decDeg: number;
  /** Sun's longitude (J2000) at the peak, degrees. */
  peakLon: number;
  zhr: number;
  /** Profile steepness (per degree of solar longitude). */
  b: number;
  /** Entry speed, km/s. */
  v: number;
  /** Parent body. */
  parent: string;
  /** Usual peak date (for the card). */
  peak: string;
}

export const SHOWERS: Shower[] = [
  { id: 'QUA', name: tx('Quadrantidler'), raDeg: 230.1, decDeg: 48.5, peakLon: 283.15, zhr: 110, b: 1.8, v: 41, parent: '2003 EH1', peak: tx('3–4 Ocak') },
  { id: 'LYR', name: tx('Liridler'), raDeg: 271.4, decDeg: 33.6, peakLon: 32.32, zhr: 18, b: 0.9, v: 49, parent: 'C/1861 G1 (Thatcher)', peak: tx('22–23 Nisan') },
  { id: 'ETA', name: tx('Eta Akuaridler'), raDeg: 338.0, decDeg: -1.0, peakLon: 45.5, zhr: 50, b: 0.08, v: 66, parent: '1P/Halley', peak: tx('5–6 Mayıs') },
  { id: 'SDA', name: tx('Güney Delta Akuaridler'), raDeg: 340.0, decDeg: -16.0, peakLon: 127.0, zhr: 25, b: 0.07, v: 41, parent: '96P/Machholz', peak: tx('29–30 Temmuz') },
  { id: 'PER', name: tx('Perseidler'), raDeg: 48.0, decDeg: 58.0, peakLon: 140.0, zhr: 100, b: 0.2, v: 59, parent: '109P/Swift–Tuttle', peak: tx('12–13 Ağustos') },
  { id: 'DRA', name: tx('Drakonidler'), raDeg: 262.0, decDeg: 54.0, peakLon: 195.4, zhr: 10, b: 1.5, v: 20, parent: '21P/Giacobini–Zinner', peak: tx('8–9 Ekim') },
  { id: 'STA', name: tx('Güney Tauridler'), raDeg: 32.0, decDeg: 9.0, peakLon: 197.0, zhr: 5, b: 0.03, v: 27, parent: '2P/Encke', peak: tx('10 Ekim') },
  { id: 'ORI', name: tx('Orionidler'), raDeg: 95.0, decDeg: 16.0, peakLon: 208.0, zhr: 20, b: 0.12, v: 66, parent: '1P/Halley', peak: tx('21–22 Ekim') },
  { id: 'NTA', name: tx('Kuzey Tauridler'), raDeg: 58.0, decDeg: 22.0, peakLon: 230.0, zhr: 5, b: 0.03, v: 29, parent: '2P/Encke', peak: tx('12 Kasım') },
  { id: 'LEO', name: tx('Leonidler'), raDeg: 152.0, decDeg: 22.0, peakLon: 235.27, zhr: 15, b: 0.5, v: 71, parent: '55P/Tempel–Tuttle', peak: tx('17–18 Kasım') },
  { id: 'GEM', name: tx('Geminidler'), raDeg: 112.0, decDeg: 33.0, peakLon: 262.2, zhr: 150, b: 0.39, v: 35, parent: '3200 Phaethon', peak: tx('13–14 Aralık') },
  { id: 'URS', name: tx('Ursidler'), raDeg: 217.0, decDeg: 76.0, peakLon: 270.7, zhr: 10, b: 0.8, v: 33, parent: '8P/Tuttle', peak: tx('21–22 Aralık') },
];

const DEG = Math.PI / 180;
const MAX = 48;
const SPORADIC_PER_H = 6;
/** Population index: each magnitude fainter, this many times more meteors. */
const POP_R = 2.4;

interface Meteor {
  /** Start and unit direction of travel (J2000), and the arc it covers (rad). */
  p0: Vec3;
  ax: Vec3;
  arc: number;
  /** Real seconds since it lit, and its lifetime. */
  t: number;
  life: number;
  bright: number;
  color: [number, number, number];
}

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform mat3 uEq;
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  vec4 p = skyProject(viewMatrix * vec4(normalize(uEq * position) * 33.0, 1.0));
  gl_Position = p.xyww;
}
`;
const FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

/** Current ZHR of a shower at the Sun's ecliptic longitude. */
export function showerZhr(s: Shower, sunLon: number): number {
  let d = Math.abs(sunLon - s.peakLon) % 360;
  if (d > 180) d = 360 - d;
  return s.zhr * Math.pow(10, -s.b * d);
}

function rotateAbout(p: Vec3, ax: Vec3, ang: number): Vec3 {
  // p ⟂ ax: p·cos + ax·sin (both unit), a great circle.
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [p[0] * c + ax[0] * s, p[1] * c + ax[1] * s, p[2] * c + ax[2] * s];
}

/** 0..1 over the speeds meteors have (km/s). */
const fastness = (v: number) => Math.min(1, Math.max(0, (v - 20) / 50));

/** Fast meteors burn greener-blue (Mg, Fe lines), slow ones yellow-orange (Na). */
export function meteorColor(v: number): [number, number, number] {
  const fast = fastness(v);
  return fast > 0.6 ? [0.8, 1.0, 0.95] : fast < 0.3 ? [1.0, 0.85, 0.6] : [1.0, 0.97, 0.9];
}

export class Meteors {
  readonly streaks: Mesh<BufferGeometry, ShaderMaterial>;
  /** Showers with a rate worth naming now (ZHR ≥ 2), and their ZHR. */
  active: { s: Shower; zhr: number }[] = [];
  /** Sun's ecliptic longitude (deg), updated per frame. */
  sunLon = 0;
  private readonly list: Meteor[] = [];
  private readonly pos = new Float32Array(MAX * 6 * 6 * 3);
  private readonly col = new Float32Array(MAX * 6 * 6 * 3);
  private lastActiveMs = 0;

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new BufferAttribute(this.col, 3));
    g.setDrawRange(0, 0);
    this.streaks = new Mesh(
      g,
      new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...projUniforms, uEq: { value: new Matrix3() } }, transparent: true, blending: AdditiveBlending, side: DoubleSide, depthTest: false, depthWrite: false }),
    );
    this.streaks.frustumCulled = false;
    this.streaks.renderOrder = 34;
    this.streaks.visible = false;
  }

  /**
   * Spawn and age meteors. `simHours`: simulation time this frame (hours); `dt`: real seconds;
   * `eq`: J2000 → view; `limit`: naked-eye limiting magnitude; `radPerPx`: for the trail width.
   */
  update(date: Date, simHours: number, dt: number, eq: Mat3, limit: number, radPerPx: number): void {
    const now = performance.now();
    if (now - this.lastActiveMs > 1000) {
      this.lastActiveMs = now;
      this.sunLon = A.SunPosition(date).elon;
      this.active = SHOWERS.map((s) => ({ s, zhr: showerZhr(s, this.sunLon) }))
        .filter((a) => a.zhr >= 2)
        .sort((a, b) => b.zhr - a.zhr);
    }
    const lmK = Math.pow(POP_R, Math.min(0, limit - 6.5));
    // Spawn: Poisson with this frame's expected count (capped so fast clocks stay readable).
    const h = Math.max(0, Math.min(simHours, 0.5));
    if (h > 0) {
      for (const a of this.active) {
        const rad = radecToVec(a.s.raDeg * DEG, a.s.decDeg * DEG);
        const alt = mulMat3Vec(eq, rad)[1];
        if (alt <= 0) continue;
        this.spawnN(a.zhr * alt * lmK * h, rad, a.s.v, eq);
      }
      this.spawnN(SPORADIC_PER_H * lmK * h, null, 40, eq);
    }
    // Age and draw: each meteor as 6 segments from a dark tail to a bright head.
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      m.t += dt;
      if (m.t >= m.life) {
        this.list.splice(i, 1);
        continue;
      }
      const f = m.t / m.life;
      const head = m.arc * Math.min(1, f * 1.15);
      const tail = Math.max(0, head - m.arc * 0.45);
      // Flares up, then fades.
      const I = m.bright * Math.sin(Math.PI * Math.min(1, f * 1.05)) ** 0.7;
      // Sideways on the sphere: perpendicular to the path; the trail narrows from head to tail.
      const sx = m.p0[1] * m.ax[2] - m.p0[2] * m.ax[1];
      const sy = m.p0[2] * m.ax[0] - m.p0[0] * m.ax[2];
      const sz = m.p0[0] * m.ax[1] - m.p0[1] * m.ax[0];
      const half = radPerPx * (0.9 + Math.min(1.6, m.bright * 0.25));
      for (let k = 0; k < 6; k++) {
        const a0 = tail + ((head - tail) * k) / 6;
        const a1 = tail + ((head - tail) * (k + 1)) / 6;
        const p0 = rotateAbout(m.p0, m.ax, a0);
        const p1 = rotateAbout(m.p0, m.ax, a1);
        const h0 = half * (0.25 + 0.75 * (k / 6));
        const h1 = half * (0.25 + 0.75 * ((k + 1) / 6));
        const A0: Vec3 = [p0[0] - sx * h0, p0[1] - sy * h0, p0[2] - sz * h0];
        const B0: Vec3 = [p0[0] + sx * h0, p0[1] + sy * h0, p0[2] + sz * h0];
        const A1: Vec3 = [p1[0] - sx * h1, p1[1] - sy * h1, p1[2] - sz * h1];
        const B1: Vec3 = [p1[0] + sx * h1, p1[1] + sy * h1, p1[2] + sz * h1];
        const w0 = I * (k / 6) ** 1.6;
        const w1 = I * ((k + 1) / 6) ** 1.6;
        const c0 = [m.color[0] * w0, m.color[1] * w0, m.color[2] * w0];
        const c1 = [m.color[0] * w1, m.color[1] * w1, m.color[2] * w1];
        const o = (n * 6 + k) * 18;
        const quad = [A0, B0, A1, B0, B1, A1];
        const cols = [c0, c0, c1, c0, c1, c1];
        for (let q = 0; q < 6; q++) {
          this.pos.set(quad[q], o + q * 3);
          this.col.set(cols[q], o + q * 3);
        }
      }
      n++;
    }
    const g = this.streaks.geometry;
    g.setDrawRange(0, n * 36);
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('aColor').needsUpdate = true;
  }

  private spawnN(expected: number, radiant: Vec3 | null, v: number, eq: Mat3): void {
    let k = expected;
    while (k > 0 && this.list.length < MAX) {
      if (Math.random() < Math.min(1, k)) this.spawn(radiant, v, eq);
      k -= 1;
    }
  }

  private spawn(radiant: Vec3 | null, v: number, eq: Mat3): void {
    // A point above the horizon (rejection-sampled in J2000 via the view's up direction).
    const up: Vec3 = [eq[3], eq[4], eq[5]]; // row 1 of eqjToView: J2000 components of the zenith
    let p: Vec3 = [0, 0, 1];
    for (let tries = 0; tries < 20; tries++) {
      const z = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      p = [r * Math.cos(t), r * Math.sin(t), z];
      const alt = p[0] * up[0] + p[1] * up[1] + p[2] * up[2];
      if (alt < 0.17) continue;
      if (!radiant) break;
      const ang = Math.acos(Math.max(-1, Math.min(1, p[0] * radiant[0] + p[1] * radiant[1] + p[2] * radiant[2])));
      if (ang > 5 * DEG && ang < 90 * DEG) break;
    }
    // Away from the radiant along the great circle (a random direction for sporadics).
    let ax: Vec3;
    if (radiant) {
      const d = p[0] * radiant[0] + p[1] * radiant[1] + p[2] * radiant[2];
      ax = [p[0] * d - radiant[0], p[1] * d - radiant[1], p[2] * d - radiant[2]];
    } else {
      const q: Vec3 = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5];
      const d = q[0] * p[0] + q[1] * p[1] + q[2] * p[2];
      ax = [q[0] - d * p[0], q[1] - d * p[1], q[2] - d * p[2]];
    }
    const l = Math.hypot(ax[0], ax[1], ax[2]) || 1;
    ax = [ax[0] / l, ax[1] / l, ax[2] / l];
    // Seen meteors are mostly 2–5 mag (fainter ones are already left out of the rate by the sky limit).
    const mag = 5.5 - Math.log(1 / Math.max(1e-3, Math.random())) / Math.log(POP_R);
    // In the same units as the stars (a 1st-magnitude meteor is as bright as Vega-class stars and brighter).
    const bright = Math.min(10, Math.max(0.7, 1.4 * Math.pow(10, 0.4 * (4 - mag))));
    const fast = fastness(v);
    this.list.push({
      p0: p,
      ax,
      arc: (6 + Math.random() * 18) * DEG * (1.1 - 0.4 * fast),
      t: 0,
      life: (0.9 - 0.5 * fast) * (0.7 + Math.random() * 0.6),
      bright,
      color: meteorColor(v),
    });
  }

  /** Radiant's J2000 unit vector. */
  static radiant(s: Shower): Vec3 {
    return radecToVec(s.raDeg * DEG, s.decDeg * DEG);
  }
}
