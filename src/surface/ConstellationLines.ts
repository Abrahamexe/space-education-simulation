import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix3, Mesh, ShaderMaterial, Vector2 } from 'three';
import { radecToVec } from './astro';
import { projUniforms, SKY_PROJECT } from './projection';
import type { ConstellationDef } from './SurfaceView';

/**
 * The constellation figures as thin, smooth ribbons (a WebGL line is a jagged single pixel). They stop
 * short of the stars they join, so the stars stay clear of them. Each constellation has its own weight:
 * 0 rests in the background, 1 is the one being looked at (brighter and a little wider).
 */

const DEG = Math.PI / 180;
/** Gap left before each star, and the longest straight piece (degrees). */
const GAP_DEG = 0.75;
const STEP_DEG = 3;

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform mat3 uFrame;
uniform float uRefract;
uniform float uWeights[CONS];
uniform vec2 uRes;
uniform float uPixelRatio;
attribute vec3 aOther;
attribute float aSide;
attribute float aCon;
varying float vSide;
varying float vWeight;
varying float vHalf;
const float DEG = 0.017453292519943295;
vec4 place(vec3 v) {
  vec3 d = normalize(uFrame * v);
  float h = asin(clamp(d.y, -1.0, 1.0)) / DEG;
  if (uRefract > 0.0 && h > -2.0) {
    float hh = max(h, -1.0);
    float R = 1.02 / tan((hh + 10.3 / (hh + 5.11)) * DEG) / 60.0;
    float h2 = (h + R) * DEG;
    vec2 hz = normalize(d.xz + vec2(1e-9));
    d = vec3(hz.x * cos(h2), sin(h2), hz.y * cos(h2));
  }
  return skyProject(viewMatrix * vec4(d * 35.0, 1.0));
}
void main() {
  vec4 a = place(position);
  vec4 b = place(aOther);
  vWeight = uWeights[int(aCon + 0.5)];
  // ±1 at the piece's start, ±2 at its end, where the direction (and so the side) is reversed.
  float end = step(1.5, abs(aSide));
  vSide = sign(aSide) * (1.0 - 2.0 * end);
  if (a.w <= 0.0 || b.w <= 0.0) {
    vHalf = 1.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // Half width in pixels, plus one for the soft edge.
  vHalf = (0.55 + 0.45 * vWeight) * uPixelRatio + 1.0;
  vec2 along = (b.xy / b.w - a.xy / a.w) * uRes;
  vec2 across = normalize(vec2(-along.y, along.x) + vec2(1e-6));
  a.xy += across * sign(aSide) * vHalf * 2.0 / uRes * a.w;
  gl_Position = a.xyww;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uRest;
varying float vSide;
varying float vWeight;
varying float vHalf;
void main() {
  float px = abs(vSide) * vHalf;
  float a = 1.0 - smoothstep(vHalf - 1.5, vHalf, px);
  gl_FragColor = vec4(mix(uColor, vec3(0.62, 0.8, 1.0), vWeight) * a * mix(uRest, 0.95, vWeight), 1.0);
}
`;

export class ConstellationLines {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly weights: Float32Array;

  constructor(cons: readonly ConstellationDef[]) {
    this.weights = new Float32Array(cons.length);
    const pos: number[] = [];
    const other: number[] = [];
    const side: number[] = [];
    const con: number[] = [];
    const index: number[] = [];
    cons.forEach((c, ci) => {
      for (const line of c.lines) {
        for (let k = 1; k < line.length; k++) {
          const p = radecToVec(line[k - 1][0] * DEG, line[k - 1][1] * DEG);
          const q = radecToVec(line[k][0] * DEG, line[k][1] * DEG);
          const angle = Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]));
          if (angle < 1e-6) continue;
          const gap = Math.min(GAP_DEG * DEG, angle * 0.25) / angle;
          const n = Math.max(1, Math.ceil(angle / DEG / STEP_DEG));
          // Along the great circle (slerp).
          const at = (t: number) => {
            const s = Math.sin(angle);
            const u = Math.sin((1 - t) * angle) / s;
            const v = Math.sin(t * angle) / s;
            return [u * p[0] + v * q[0], u * p[1] + v * q[1], u * p[2] + v * q[2]];
          };
          for (let i = 0; i < n; i++) {
            const a = at(gap + (1 - 2 * gap) * (i / n));
            const b = at(gap + (1 - 2 * gap) * ((i + 1) / n));
            const o = side.length;
            pos.push(...a, ...a, ...b, ...b);
            other.push(...b, ...b, ...a, ...a);
            // Seen from b the segment runs the other way: its sides swap.
            side.push(1, -1, -2, 2);
            con.push(ci, ci, ci, ci);
            index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
          }
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aOther', new BufferAttribute(new Float32Array(other), 3));
    g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1));
    g.setAttribute('aCon', new BufferAttribute(new Float32Array(con), 1));
    g.setIndex(index);
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        defines: { CONS: Math.max(1, cons.length) },
        uniforms: {
          ...projUniforms,
          uFrame: { value: new Matrix3() },
          uRefract: { value: 1 },
          uWeights: { value: this.weights },
          uRes: { value: new Vector2(1, 1) },
          uPixelRatio: { value: 1 },
          uColor: { value: new Color(0x5f8fd6) },
          uRest: { value: 0.3 },
        },
        transparent: true,
        blending: AdditiveBlending,
        side: DoubleSide,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }

  setWeight(i: number, w: number): void {
    this.weights[i] = w;
  }
}
