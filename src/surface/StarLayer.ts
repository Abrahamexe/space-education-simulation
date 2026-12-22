import { BufferAttribute, BufferGeometry, Color, Matrix3, NormalBlending, Points, ShaderMaterial } from 'three';
import { blackbodyLinear, saturate } from '../utils/color';
import { bvToKelvin } from './astro';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * The catalogue stars (HYG v4.1 to V = 8, public/data/stars) as points on the sky.
 * Positions stay in J2000 on the GPU; one matrix per frame turns them to the local horizon (precession,
 * nutation, Earth rotation). Refraction, extinction by air mass and the limiting magnitude (sky
 * brightness, Bortle class, Moon) decide what shows and how bright, in the shader.
 * Proper motion is applied on the CPU when the date moves by more than a few years.
 */

export const STAR_STRIDE = 6;
const MAS = Math.PI / (180 * 3600 * 1000);

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform mat3 uEq;
uniform float uLimit;
uniform float uExtK;
uniform float uPxPerRad;
uniform float uPixelRatio;
uniform float uGround;
uniform float uDay;
uniform float uScintill;
uniform float uTime;
uniform float uRefract;
uniform float uSpikes;
attribute float aMag;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
varying float vGlare;
varying float vCore;

const float DEG = 0.017453292519943295;

void main() {
  vec3 d = normalize(uEq * position);
  float h = asin(clamp(d.y, -1.0, 1.0)) / DEG;
  // Saemundsson refraction (deg), held below −1°.
  float hh = max(h, -1.0);
  float R = uRefract * 1.02 / tan((hh + 10.3 / (hh + 5.11)) * DEG) / 60.0;
  if (h > -2.0) {
    float h2 = (h + R) * DEG;
    vec2 hz = normalize(d.xz + vec2(1e-9));
    d = vec3(hz.x * cos(h2), sin(h2), hz.y * cos(h2));
  }
  // Extinction: Kasten–Young air mass, k mag per air mass.
  float hs = max(h, 0.0);
  float X = 1.0 / (sin(hs * DEG) + 0.50572 * pow(hs + 6.07995, -1.6364));
  float m = aMag + uExtK * (X - 1.0);
  float below = step(h + R, -0.3) * uGround;
  float delta = uLimit - m; // > 0: visible
  float flux = pow(10.0, 0.4 * clamp(delta, -2.0, 12.0));
  float vis = smoothstep(-0.25, 0.5, delta) * (1.0 - below);
  // Twinkle: stronger low in the sky (scintillation grows with air mass).
  float tw = 1.0 + uScintill * min(X, 6.0) * 0.06 * sin(uTime * (7.0 + fract(aMag * 13.1) * 9.0) + aMag * 91.7);
  // The faintest are barely there and the bright ones stand out, as to the eye: opacity climbs over
  // six magnitudes and size grows with the square root's square root of the light.
  float up = clamp(delta, 0.0, 12.0);
  vAlpha = vis * clamp(0.16 + 0.2 * up, 0.0, 1.0) * tw;
  float core = (1.7 + 1.25 * pow(flux, 0.3)) * uPixelRatio;
  // The brightest stars glare: a wide halo and faint diffraction-like glints (stronger for brighter ones).
  vGlare = uSpikes * clamp((1.6 - m) / 2.4, 0.0, 1.0);
  float size = core + vGlare * 34.0 * uPixelRatio;
  size = min(size, 64.0 * uPixelRatio);
  vCore = clamp(min(core, 26.0 * uPixelRatio) / max(size, 1.0), 0.05, 1.0);
  gl_PointSize = vis > 0.0 ? size : 0.0;
  // Colour shows only in bright stars (faint light is seen by the rods, colourless).
  float lum = dot(aColor, vec3(0.2126, 0.7152, 0.0722));
  vec3 tint = max(mix(vec3(lum), aColor, mix(0.25, 1.3, smoothstep(0.5, 5.0, up))), vec3(0.0));
  vColor = tint * (1.35 + 0.4 * max(0.0, log(flux) - 2.6));
  vec4 p = skyProject(viewMatrix * vec4(d * 40.0, 1.0));
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vGlare;
varying float vCore;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float rc2 = r2 / (vCore * vCore);
  float core = exp(-rc2 * 6.0);
  float halo = exp(-rc2 * 2.0) * 0.25;
  // Glare: a soft wide glow and a thin cross, fading out to the sprite's edge.
  float edge = 1.0 - smoothstep(0.7, 1.0, sqrt(r2));
  float glare = vGlare * (0.22 * exp(-sqrt(r2) * 5.5) + 0.16 * (exp(-abs(c.x) * 34.0 - abs(c.y) * 3.2) + exp(-abs(c.y) * 34.0 - abs(c.x) * 3.2))) * edge;
  float a = (core + halo + glare) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}
`;

/** Point-source material shared by the stars and the planets seen as points. */
export function starMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
          ...projUniforms,
      uEq: { value: new Matrix3() },
      uLimit: { value: 6 },
      uExtK: { value: 0.22 },
      uPxPerRad: { value: 1000 },
      uPixelRatio: { value: 1 },
      uGround: { value: 1 },
      uDay: { value: 0 },
      uScintill: { value: 1 },
      uTime: { value: 0 },
      uRefract: { value: 1 },
      uSpikes: { value: 1 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: NormalBlending,
    premultipliedAlpha: true,
  });
}

export class StarLayer {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  readonly count: number;
  /** [ra, dec, mag, B−V, pmRA·cosδ, pmDec] per star, J2000 (radians, mas/yr). */
  readonly data: Float32Array;
  private readonly pos: Float32Array;
  private epochYears = Number.NaN;

  constructor(data: Float32Array) {
    this.data = data;
    this.count = data.length / STAR_STRIDE;
    this.pos = new Float32Array(this.count * 3);
    const mag = new Float32Array(this.count);
    const col = new Float32Array(this.count * 3);
    const c = new Color();
    for (let i = 0; i < this.count; i++) {
      mag[i] = data[i * STAR_STRIDE + 2];
      blackbodyLinear(bvToKelvin(data[i * STAR_STRIDE + 3]), c);
      saturate(c, 0.85);
      col.set([c.r, c.g, c.b], i * 3);
    }
    this.setEpoch(0);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('aMag', new BufferAttribute(mag, 1));
    g.setAttribute('aColor', new BufferAttribute(col, 3));
    const mat = starMaterial();
    this.points = new Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  get uniforms() {
    return this.points.material.uniforms;
  }

  /** Move the stars along their proper motions to `years` after J2000 (linear; fine for millennia). */
  setEpoch(years: number): void {
    if (Math.abs(years - this.epochYears) < 5) return;
    this.epochYears = years;
    const d = this.data;
    for (let i = 0; i < this.count; i++) {
      const o = i * STAR_STRIDE;
      const dec0 = d[o + 1];
      const dec = dec0 + d[o + 5] * MAS * years;
      const ra = d[o] + (d[o + 4] * MAS * years) / Math.max(Math.cos(dec0), 1e-6);
      const cd = Math.cos(dec);
      this.pos[i * 3] = cd * Math.cos(ra);
      this.pos[i * 3 + 1] = cd * Math.sin(ra);
      this.pos[i * 3 + 2] = Math.sin(dec);
    }
    const attr = this.points?.geometry.getAttribute('position');
    if (attr) attr.needsUpdate = true;
  }

  /** Current J2000 unit vector of star `i` (with proper motion). */
  dirEqj(i: number): [number, number, number] {
    return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
  }
}
