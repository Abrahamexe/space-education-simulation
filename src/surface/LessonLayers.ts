import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, LineSegments, Matrix3, ShaderMaterial, Vector3 } from 'three';
import { mulMat3Vec, radecToVec, type Mat3, type Vec3 } from './astro';
import { analemma, northPoleAt, planetPath, stationaryPoints, type AnalemmaPoint, type PathPoint } from './lessonMath';
import { SkyLines } from './SkyLines';
import { tx } from '../i18n/core.ts';
import { STAR_STRIDE, type StarLayer } from './StarLayer';

/**
 * What the lessons draw on the sky:
 *  - star trails: each bright star's arc round the celestial pole over the last hours (the camera's
 *    long exposure), rotated on the GPU so it follows the clock;
 *  - the analemma: the Sun at one clock time through a year;
 *  - a planet's path against the stars over eight months (retrograde loop), with dates;
 *  - the celestial pole's 26 000-year circle among the stars (precession), with years.
 */

const DEG = Math.PI / 180;
const TRAIL_SEGMENTS = 48;
const TRAIL_MAG = 3.4;
/** Sidereal rotation rate (rad per hour). */
const OMEGA = (2 * Math.PI) / 23.9344696;

const TRAIL_VERT = /* glsl */ `
uniform mat3 uEq;
uniform vec3 uPole;
uniform float uSpan;
attribute float aT;
varying float vT;
varying float vUp;
vec3 rotate(vec3 v, vec3 k, float a) {
  return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a));
}
void main() {
  vec3 d = normalize(uEq * position);
  // Back in time: the sky turned the other way about the pole.
  d = rotate(d, uPole, -uSpan * aT);
  vT = aT;
  vUp = d.y;
  vec4 p = projectionMatrix * viewMatrix * vec4(d * 34.0, 1.0);
  gl_Position = p.xyww;
}
`;
const TRAIL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vT;
varying float vUp;
void main() {
  float a = uOpacity * (1.0 - vT * 0.85) * smoothstep(-0.01, 0.01, vUp);
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;

export interface LessonLabel {
  key: string;
  text: string;
  /** View-frame direction. */
  dir: Vec3;
}

function setPoints(l: SkyLines, pts: number[]): void {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
  l.lines.geometry.dispose();
  l.lines.geometry = g;
}

const toThree = (m: Mat3, out: Matrix3) => out.set(...m);

export class LessonLayers {
  readonly group = new Group();
  private trails: LineSegments<BufferGeometry, ShaderMaterial> | null = null;
  private readonly analemmaLine = new SkyLines([], 0xffb347, 1.4, false);
  private readonly pathLine = new SkyLines([], 0xff8a6b, 0.95);
  private readonly poleLine = new SkyLines([], 0x9fd0ff, 0.85);
  private analemmaPts: AnalemmaPoint[] = [];
  private path: PathPoint[] = [];
  private pathStations: number[] = [];
  private poleMarks: { year: number; eqj: Vec3 }[] = [];
  /** Hours of trail behind each star (0 = off). */
  trailHours = 0;

  constructor() {
    this.analemmaLine.uniforms.uRefract.value = 0;
    for (const l of [this.analemmaLine, this.pathLine, this.poleLine]) {
      l.visible = false;
      // Over the sky light (an overlay, like the labels), under the ground.
      l.lines.renderOrder = 60;
      this.group.add(l.lines);
    }
  }

  /** Build the trail geometry from the catalogue (once). */
  initTrails(stars: StarLayer): void {
    if (this.trails) return;
    const pos: number[] = [];
    const t: number[] = [];
    for (let i = 0; i < stars.count; i++) {
      if (stars.data[i * STAR_STRIDE + 2] > TRAIL_MAG) break;
      const v = radecToVec(stars.data[i * STAR_STRIDE], stars.data[i * STAR_STRIDE + 1]);
      for (let k = 0; k < TRAIL_SEGMENTS; k++) {
        pos.push(...v, ...v);
        t.push(k / TRAIL_SEGMENTS, (k + 1) / TRAIL_SEGMENTS);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aT', new BufferAttribute(new Float32Array(t), 1));
    this.trails = new LineSegments(
      g,
      new ShaderMaterial({
        vertexShader: TRAIL_VERT,
        fragmentShader: TRAIL_FRAG,
        uniforms: {
          uEq: { value: new Matrix3() },
          uPole: { value: new Vector3(0, 1, 0) },
          uSpan: { value: 0 },
          uColor: { value: new Color(0xbcd4ff) },
          uOpacity: { value: 0.55 },
        },
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.trails.frustumCulled = false;
    this.trails.renderOrder = 41; // under the sky light, like the stars it traces
    this.trails.visible = false;
    this.group.add(this.trails);
  }

  setAnalemma(site: { latDeg: number; lonDeg: number; heightM: number } | null, year = 0, hourUT = 0): void {
    if (!site) {
      this.analemmaPts = [];
      this.analemmaLine.visible = false;
      return;
    }
    this.analemmaPts = analemma(site, year, hourUT, 1);
    const pts: number[] = [];
    const p = this.analemmaPts;
    for (let i = 0; i < p.length; i++) pts.push(...p[i].dir, ...p[(i + 1) % p.length].dir);
    setPoints(this.analemmaLine, pts);
    this.analemmaLine.visible = true;
  }

  get analemmaOn(): boolean {
    return this.analemmaLine.visible;
  }

  setPath(body: string | null, center = new Date()): void {
    if (!body) {
      this.path = [];
      this.pathLine.visible = false;
      return;
    }
    // Long enough for the whole loop of the slow outer planets too.
    const span = body === 'Mars' ? 130 : 200;
    this.path = planetPath(body, center, span, 2);
    this.pathStations = stationaryPoints(this.path);
    const pts: number[] = [];
    for (let i = 1; i < this.path.length; i++) pts.push(...this.path[i - 1].eqj, ...this.path[i].eqj);
    setPoints(this.pathLine, pts);
    this.pathLine.visible = true;
  }

  get pathOn(): boolean {
    return this.pathLine.visible;
  }

  setPolePath(on: boolean): void {
    if (on && !this.poleMarks.length) {
      const pts: number[] = [];
      let prev: Vec3 | null = null;
      for (let y = -12000; y <= 14000; y += 200) {
        const v = northPoleAt(y);
        if (prev) pts.push(...prev, ...v);
        prev = v;
        if (y % 2000 === 0) this.poleMarks.push({ year: y, eqj: v });
      }
      setPoints(this.poleLine, pts);
    }
    this.poleLine.visible = on;
  }

  get poleOn(): boolean {
    return this.poleLine.visible;
  }

  update(eq: Mat3, latDeg: number, refract: boolean): void {
    toThree(eq, this.pathLine.uniforms.uFrame.value);
    toThree(eq, this.poleLine.uniforms.uFrame.value);
    this.pathLine.uniforms.uRefract.value = refract ? 1 : 0;
    this.poleLine.uniforms.uRefract.value = refract ? 1 : 0;
    const tr = this.trails;
    if (tr) {
      tr.visible = this.trailHours > 0;
      const u = tr.material.uniforms;
      toThree(eq, u.uEq.value);
      // The north celestial pole sits due north at the latitude's altitude (south pole below for φ < 0).
      u.uPole.value.set(0, Math.sin(latDeg * DEG), -Math.cos(latDeg * DEG));
      u.uSpan.value = OMEGA * this.trailHours;
    }
  }

  /** Labels the lessons put on the sky (view frame). */
  labels(eq: Mat3): LessonLabel[] {
    const out: LessonLabel[] = [];
    if (this.analemmaLine.visible) {
      const p = this.analemmaPts;
      const marks: [number, number, string][] = [
        [2, 20, tx('Mart ekinoksu')],
        [5, 21, tx('Haziran gündönümü')],
        [8, 23, tx('Eylül ekinoksu')],
        [11, 21, tx('Aralık gündönümü')],
        [1, 11, tx('11 Şubat')],
        [10, 3, tx('3 Kasım')],
      ];
      for (const [m, d, text] of marks) {
        const q = p.find((x) => x.date.getUTCMonth() === m && x.date.getUTCDate() === d);
        if (q) out.push({ key: `an:${m}`, text, dir: q.dir });
      }
    }
    if (this.pathLine.visible && this.path.length) {
      const p = this.path;
      for (let i = 0; i < p.length; i += 15) {
        out.push({ key: `pa:${i}`, text: p[i].date.toISOString().slice(0, 10), dir: mulMat3Vec(eq, p[i].eqj) });
      }
      for (const i of this.pathStations) out.push({ key: `ps:${i}`, text: `${tx('durağan')} · ${p[i].date.toISOString().slice(5, 10)}`, dir: mulMat3Vec(eq, p[i].eqj) });
    }
    if (this.poleLine.visible) {
      for (const m of this.poleMarks) out.push({ key: `po:${m.year}`, text: m.year < 0 ? tx`MÖ ${-m.year}` : String(m.year), dir: mulMat3Vec(eq, m.eqj) });
    }
    return out;
  }
}
