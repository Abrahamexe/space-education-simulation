import * as A from 'astronomy-engine';
import { BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial } from 'three';
import { CELESTRAK_WAIT_MS, parseTle, tleState, tleText, TLE_VALID_DAYS, type TleElements } from '../spacecraft/LiveTle';
import { satMagnitude } from '../core/passes.ts';
import { mulMat3Vec, observer, type Mat3, type Site, type Vec3 } from './astro';
import { tx } from '../i18n/core.ts';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * Artificial satellites on the surface sky: CelesTrak's "brightest" and "space stations" groups
 * (current two-line elements, cached for 6 hours), propagated with the app's Kepler + J2 model
 * (spacecraft/LiveTle.ts). Each is placed from the observer's own position on the Earth (a low
 * orbiter sits several degrees apart for two towns), dimmed by range and phase, and goes dark when it
 * enters the Earth's shadow, as they do an hour or two after sunset. Elements are only trusted
 * within TLE_VALID_DAYS of their epoch: far from today the layer stays empty.
 */

export interface Sat {
  norad: number;
  name: string;
  el: TleElements;
  /** Magnitude at 1000 km and half phase. */
  stdMag: number;
  /** Per frame: view direction, magnitude, sunlit, altitude above the Earth (km), range (km). */
  dir: Vec3;
  mag: number;
  lit: boolean;
  heightKm: number;
  rangeKm: number;
  up: boolean;
}

const AU_KM = 149_597_870.7;
const RE = 6378.137;
const CACHE_MS = 6 * 3600 * 1000;
const STORE_KEY = 'kosmos.sats';
const GROUPS = ['stations', 'visual'];
/** Known standard magnitudes; others default to the "visual" group's typical value. */
const STD_MAG: Record<number, number> = { 25544: -1.8, 48274: -0.8, 20580: 2.2 };
const NAMES: Record<number, string> = {
  25544: tx('ISS (Uluslararası Uzay İstasyonu)'),
  48274: tx('Tiangong (Çin uzay istasyonu)'),
  20580: tx('Hubble Uzay Teleskobu'),
};
const ECL_TO_EQJ_COS = Math.cos((23.4392911 * Math.PI) / 180);
const ECL_TO_EQJ_SIN = Math.sin((23.4392911 * Math.PI) / 180);

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform float uPixelRatio;
uniform float uGround;
attribute float aMag;
varying float vAlpha;
void main() {
  vec3 d = normalize(position);
  float below = step(d.y, -0.002) * uGround;
  float flux = pow(10.0, 0.4 * clamp(6.5 - aMag, -2.0, 10.0));
  vAlpha = (aMag > 50.0 ? 0.0 : clamp(0.35 + 0.3 * log(flux), 0.25, 1.0)) * (1.0 - below);
  gl_PointSize = vAlpha > 0.0 ? (2.6 + 1.6 * pow(flux, 0.22)) * uPixelRatio : 0.0;
  vec4 p = skyProject(viewMatrix * vec4(d * 34.0, 1.0));
  gl_Position = p.xyww;
}
`;
const FRAG = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float a = vAlpha * exp(-r2 * 3.5);
  gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * a, a);
}
`;

export class Satellites {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  sats: Sat[] = [];
  /** No elements near this date (more than TLE_VALID_DAYS from their epochs). */
  outOfRange = false;
  private loading: Promise<void> | null = null;
  private readonly pos = new Float32Array(256 * 3);
  private readonly magAttr = new Float32Array(256);
  private readonly r = [0, 0, 0];
  private readonly v = [0, 0, 0];

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('aMag', new BufferAttribute(this.magAttr, 1));
    g.setDrawRange(0, 0);
    this.points = new Points(
      g,
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { ...projUniforms, uPixelRatio: { value: 1 }, uGround: { value: 1 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: NormalBlending,
        premultipliedAlpha: true,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 33;
    this.points.visible = false;
  }

  get uniforms() {
    return this.points.material.uniforms;
  }

  get(norad: number): Sat | undefined {
    return this.sats.find((s) => s.norad === norad);
  }

  /** Fetch the element sets (once per session; cached for 6 h across visits). */
  load(): Promise<void> {
    this.loading ??= (async () => {
      let text = '';
      try {
        const c = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { t: number; text: string } | null;
        if (c && Date.now() - c.t < CACHE_MS) text = c.text;
      } catch {
        /* ignore */
      }
      if (!text) {
        const parts = await Promise.all(
          GROUPS.map((g) =>
            fetch(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=TLE`, { signal: AbortSignal.timeout(CELESTRAK_WAIT_MS) })
              .then((r) => (r.ok ? r.text() : ''))
              .catch(() => ''),
          ),
        );
        text = parts.join('\n');
        // CelesTrak out of reach: at least the ones everybody looks for, from its public copy.
        if (!text.trim()) text = (await Promise.all(Object.keys(NAMES).map((n) => tleText(Number(n)).catch(() => '')))).join('\n');
        if (text.trim()) {
          try {
            localStorage.setItem(STORE_KEY, JSON.stringify({ t: Date.now(), text }));
          } catch {
            /* storage full */
          }
        }
      }
      const lines = text.split(/\r?\n/).map((s) => s.trimEnd());
      const seen = new Set<number>();
      for (let i = 1; i + 1 < lines.length; i++) {
        if (!lines[i].startsWith('1 ') || !lines[i + 1].startsWith('2 ')) continue;
        const el = parseTle(lines[i], lines[i + 1]);
        const norad = Number(lines[i].slice(2, 7));
        const raw = lines[i - 1].trim();
        if (!el || seen.has(norad) || this.sats.length >= 256) continue;
        // The stations group also lists docked ships and modules: only the stations themselves.
        if (!(norad in STD_MAG) && /DEB|MODULE|CARGO|PROGRESS|SOYUZ|DRAGON|CYGNUS|TIANZHOU|SHENZHOU|HTV|CREW/.test(raw)) continue;
        seen.add(norad);
        this.sats.push({
          norad,
          name: NAMES[norad] ?? titleCase(raw),
          el,
          stdMag: STD_MAG[norad] ?? 4.2,
          dir: [0, 0, 0],
          mag: 99,
          lit: false,
          heightKm: 0,
          rangeKm: 0,
          up: false,
        });
      }
    })();
    return this.loading;
  }

  /** Place every satellite for this moment and site. `jd` is the app's (TDB) Julian date. */
  update(date: Date, jd: number, site: Site, eq: Mat3, atmLimit: number): void {
    const obs = A.ObserverVector(date, observer(site), false);
    const o: Vec3 = [obs.x * AU_KM, obs.y * AU_KM, obs.z * AU_KM];
    const sv = A.GeoVector(A.Body.Sun, date, false);
    const sl = Math.hypot(sv.x, sv.y, sv.z);
    const sun: Vec3 = [sv.x / sl, sv.y / sl, sv.z / sl];
    const r = this.r;
    let n = 0;
    let any = false;
    for (const s of this.sats) {
      s.up = false;
      s.mag = 99;
      if (Math.abs(jd - s.el.epochJd) > TLE_VALID_DAYS) continue;
      any = true;
      tleState(s.el, jd, r, this.v);
      // Ecliptic J2000 → equatorial J2000.
      const x = r[0];
      const y = r[1] * ECL_TO_EQJ_COS - r[2] * ECL_TO_EQJ_SIN;
      const z = r[1] * ECL_TO_EQJ_SIN + r[2] * ECL_TO_EQJ_COS;
      const tx = x - o[0];
      const ty = y - o[1];
      const tz = z - o[2];
      const range = Math.hypot(tx, ty, tz);
      const d = mulMat3Vec(eq, [tx / range, ty / range, tz / range]);
      // Earth's shadow: a cylinder of the Earth's radius behind it (umbra and penumbra are a few km apart here).
      const along = x * sun[0] + y * sun[1] + z * sun[2];
      const perp = Math.hypot(x - along * sun[0], y - along * sun[1], z - along * sun[2]);
      const lit = along > 0 || perp > RE;
      const mag = satMagnitude(s.stdMag, range, -(tx * sun[0] + ty * sun[1] + tz * sun[2]) / range);
      s.dir = d;
      s.lit = lit;
      s.mag = lit ? mag : 99;
      s.heightKm = Math.hypot(x, y, z) - RE;
      s.rangeKm = range;
      s.up = d[1] > 0;
      if (n < 256) {
        this.pos.set(d, n * 3);
        this.magAttr[n] = lit && mag < atmLimit + 1 ? mag : 99;
        n++;
      }
    }
    this.outOfRange = this.sats.length > 0 && !any;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.getAttribute('position').needsUpdate = true;
    g.getAttribute('aMag').needsUpdate = true;
  }
}

function titleCase(s: string): string {
  return s.replace(/\S+/g, (w) => (/\d/.test(w) || w.length <= 3 ? w : w[0] + w.slice(1).toLowerCase()));
}
