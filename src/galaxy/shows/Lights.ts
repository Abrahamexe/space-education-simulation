import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, type Color, type Vector3 } from 'three';

/** Named stars as lights of a fixed size on the screen, whatever their distance: a bright core in a soft glow. */
const VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aPx;
attribute float aLight;
uniform float uDpr;
varying vec3 vColor;
varying float vLight;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.w > 0.0 && aLight > 0.0 ? vec4(p.xy / p.w, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = aPx * uDpr;
  vColor = aColor;
  vLight = aLight;
}`;
const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vLight;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  float core = exp(-r * r * 60.0);
  float glow = exp(-r * r * 7.0) * 0.32 * (1.0 - smoothstep(0.7, 1.0, r));
  gl_FragColor = vec4((mix(vColor, vec3(1.0), 0.6) * core * 1.6 + vColor * glow) * vLight, 1.0);
}`;

export class Lights {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly pos: BufferAttribute;
  private readonly color: BufferAttribute;
  private readonly px: BufferAttribute;
  private readonly light: BufferAttribute;

  constructor(readonly max: number) {
    const g = new BufferGeometry();
    const attr = (name: string, k: number) => {
      const x = new BufferAttribute(new Float32Array(max * k), k);
      x.setUsage(DynamicDrawUsage);
      g.setAttribute(name, x);
      return x;
    };
    this.pos = attr('position', 3);
    this.color = attr('aColor', 3);
    this.px = attr('aPx', 1);
    this.light = attr('aLight', 1);
    this.points = new Points(
      g,
      new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uDpr: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
    this.points.onBeforeRender = (r) => {
      this.points.material.uniforms.uDpr.value = (r.getRenderTarget()?.height ?? r.domElement.height) / window.innerHeight;
    };
  }

  set(i: number, at: Vector3, color: Color, px: number, light = 1): void {
    this.pos.setXYZ(i, at.x, at.y, at.z);
    this.color.setXYZ(i, color.r, color.g, color.b);
    this.px.setX(i, px);
    this.light.setX(i, light);
  }

  commit(count = this.max): void {
    for (const x of [this.pos, this.color, this.px, this.light]) x.needsUpdate = true;
    this.points.geometry.setDrawRange(0, count);
  }
}
