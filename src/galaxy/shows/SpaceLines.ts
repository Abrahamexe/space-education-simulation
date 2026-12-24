import { AdditiveBlending, Color, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, ShaderMaterial, Vector2, type ColorRepresentation, type Vector3 } from 'three';

/**
 * Many straight pieces in space, each an even, soft-edged line of so many pixels: figures, sight lines and
 * distance rings of the galaxy view's shows. Never hidden by what stands before them.
 */
const VERT = /* glsl */ `
uniform vec2 uRes;
uniform float uDpr;
attribute vec3 aA;
attribute vec3 aB;
attribute vec4 aColor;
attribute vec4 aStyle; // width px, gap px at each end, dash px (0: solid), end fade
varying vec4 vColor;
varying float vSide;
varying float vHalf;
varying float vAlong;
varying float vLong;
varying float vDash;
varying float vFade;
void main() {
  vec4 a = modelViewMatrix * vec4(aA, 1.0);
  vec4 b = modelViewMatrix * vec4(aB, 1.0);
  // The part behind the eye is cut off, or it would fold back over the picture.
  float n = -max(length(b.xyz - a.xyz) * 1e-5, 1e-7);
  if ((a.z > n && b.z > n) || aColor.a <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.z > n) a = mix(a, b, (n - a.z) / (b.z - a.z));
  else if (b.z > n) b = mix(b, a, (n - b.z) / (a.z - b.z));
  vec4 ca = projectionMatrix * a;
  vec4 cb = projectionMatrix * b;
  vec2 pa = ca.xy / ca.w * uRes * 0.5;
  vec2 pb = cb.xy / cb.w * uRes * 0.5;
  vec2 d = pb - pa;
  float len = length(d);
  d = len > 1e-4 ? d / len : vec2(1.0, 0.0);
  float gap = min(aStyle.y * uDpr, len * 0.35);
  float hw = aStyle.x * uDpr * 0.5;
  vec2 p = mix(pa + d * gap, pb - d * gap, position.x) + vec2(-d.y, d.x) * position.y * (hw + 1.0);
  gl_Position = vec4(p / (uRes * 0.5), 0.0, 1.0);
  vSide = position.y * (hw + 1.0);
  vHalf = hw;
  vLong = len - 2.0 * gap;
  vAlong = position.x * vLong;
  vDash = aStyle.z * uDpr;
  vFade = aStyle.w;
  vColor = aColor;
}`;
const FRAG = /* glsl */ `
uniform float uOpacity;
varying vec4 vColor;
varying float vSide;
varying float vHalf;
varying float vAlong;
varying float vLong;
varying float vDash;
varying float vFade;
void main() {
  float a = 1.0 - smoothstep(vHalf - 0.5, vHalf + 1.0, abs(vSide));
  if (vDash > 0.0) a *= smoothstep(0.0, 1.0, abs(fract(vAlong / (vDash * 2.0)) - 0.5) * vDash * 2.0 - vDash * 0.5 + 0.5);
  if (vFade > 0.0) a *= mix(1.0, smoothstep(0.0, 1.0, vAlong / max(vLong, 1.0)), vFade);
  gl_FragColor = vec4(vColor.rgb * vColor.a * a * uOpacity, 1.0);
}`;

export interface LineStyle {
  color: ColorRepresentation;
  alpha: number;
  width?: number;
  gap?: number;
  dash?: number;
  /** 1: grows out of nothing from its first end. */
  fade?: number;
}

export class SpaceLines {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly a: InstancedBufferAttribute;
  private readonly b: InstancedBufferAttribute;
  private readonly color: InstancedBufferAttribute;
  private readonly style: InstancedBufferAttribute;
  private readonly c = new Color();
  private n = 0;

  constructor(readonly max: number) {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    const attr = (name: string, k: number) => {
      const x = new InstancedBufferAttribute(new Float32Array(max * k), k);
      x.setUsage(DynamicDrawUsage);
      g.setAttribute(name, x);
      return x;
    };
    this.a = attr('aA', 3);
    this.b = attr('aB', 3);
    this.color = attr('aColor', 4);
    this.style = attr('aStyle', 4);
    g.instanceCount = 0;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uRes: { value: new Vector2(1, 1) }, uDpr: { value: 1 }, uOpacity: { value: 1 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.onBeforeRender = (r) => {
      const u = this.mesh.material.uniforms;
      const t = r.getRenderTarget();
      if (t) (u.uRes.value as Vector2).set(t.width, t.height);
      else r.getDrawingBufferSize(u.uRes.value as Vector2);
      u.uDpr.value = (u.uRes.value as Vector2).y / window.innerHeight;
    };
  }

  clear(): void {
    this.n = 0;
    this.mesh.geometry.instanceCount = 0;
  }

  add(from: Vector3, to: Vector3, s: LineStyle): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    from.toArray(this.a.array, i * 3);
    to.toArray(this.b.array, i * 3);
    this.c.set(s.color).toArray(this.color.array, i * 4);
    this.color.array[i * 4 + 3] = s.alpha;
    this.style.array.set([s.width ?? 1.4, s.gap ?? 0, s.dash ?? 0, s.fade ?? 0], i * 4);
  }

  /** Hands what was added to the graphics card. */
  commit(): void {
    for (const x of [this.a, this.b, this.color, this.style]) x.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.n;
  }

  set opacity(v: number) {
    this.mesh.material.uniforms.uOpacity.value = v;
  }
}
