import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineSegments, Matrix3, ShaderMaterial } from 'three';
import { radecToVec, type Vec3 } from './astro';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * Lines on the sky: constellation figures and boundaries, coordinate grids, the ecliptic. Vertices are
 * unit vectors in a source frame (J2000 equatorial, ecliptic, or the horizon itself); `uFrame` turns
 * them to the view each frame, refraction lifts them like the stars, and the ground hides the part
 * below the horizon.
 */

const DEG = Math.PI / 180;

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform mat3 uFrame;
uniform float uRefract;
varying float vAlt;
const float DEG = 0.017453292519943295;
void main() {
  vec3 d = normalize(uFrame * position);
  float h = asin(clamp(d.y, -1.0, 1.0)) / DEG;
  if (uRefract > 0.0 && h > -2.0) {
    float hh = max(h, -1.0);
    float R = 1.02 / tan((hh + 10.3 / (hh + 5.11)) * DEG) / 60.0;
    float h2 = (h + R) * DEG;
    vec2 hz = normalize(d.xz + vec2(1e-9));
    d = vec3(hz.x * cos(h2), sin(h2), hz.y * cos(h2));
  }
  vAlt = d.y;
  vec4 p = skyProject(viewMatrix * vec4(d * 35.0, 1.0));
  gl_Position = p.xyww;
}
`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlt;
void main() {
  gl_FragColor = vec4(uColor * uOpacity, 1.0);
}
`;

export class SkyLines {
  readonly lines: LineSegments<BufferGeometry, ShaderMaterial>;

  constructor(points: number[], color: Color | number, opacity: number, refract = true) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    this.lines = new LineSegments(
      g,
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...projUniforms,
          uFrame: { value: new Matrix3() },
          uRefract: { value: refract ? 1 : 0 },
          uColor: { value: new Color(color) },
          uOpacity: { value: opacity },
        },
        transparent: true,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 40;
  }

  get uniforms() {
    return this.lines.material.uniforms;
  }

  set visible(v: boolean) {
    this.lines.visible = v;
  }
  get visible(): boolean {
    return this.lines.visible;
  }
}

/** Push segment a→b, split so no piece is longer than `maxDeg` along a straight RA/Dec interpolation. */
export function pushRaDecSegment(out: number[], ra0: number, dec0: number, ra1: number, dec1: number, maxDeg: number): void {
  let dRa = ra1 - ra0;
  if (dRa > 180) dRa -= 360;
  if (dRa < -180) dRa += 360;
  const span = Math.max(Math.abs(dRa) * Math.cos(((dec0 + dec1) / 2) * DEG), Math.abs(dec1 - dec0));
  const n = Math.max(1, Math.ceil(span / maxDeg));
  let prev = radecToVec(ra0 * DEG, dec0 * DEG);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const v = radecToVec((ra0 + dRa * t) * DEG, (dec0 + (dec1 - dec0) * t) * DEG);
    out.push(...prev, ...v);
    prev = v;
  }
}

/** Grid of a spherical frame (unit vectors in that frame): parallels every `latStep`, meridians every `lonStep`. */
export function gridPoints(latStep: number, lonStep: number): number[] {
  const out: number[] = [];
  const v = (lon: number, lat: number): Vec3 => radecToVec(lon * DEG, lat * DEG);
  for (let lat = -90 + latStep; lat < 90; lat += latStep) {
    for (let lon = 0; lon < 360; lon += 2) out.push(...v(lon, lat), ...v(lon + 2, lat));
  }
  for (let lon = 0; lon < 360; lon += lonStep) {
    for (let lat = -88; lat < 88; lat += 2) out.push(...v(lon, lat), ...v(lon, lat + 2));
  }
  return out;
}

/** One great circle (the frame's equator), finely split. */
export function circlePoints(): number[] {
  const out: number[] = [];
  for (let lon = 0; lon < 360; lon += 1) out.push(...radecToVec(lon * DEG, 0), ...radecToVec((lon + 1) * DEG, 0));
  return out;
}
