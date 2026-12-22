import { AdditiveBlending, BufferAttribute, BufferGeometry, MathUtils, Points, ShaderMaterial, Vector3, type PerspectiveCamera } from 'three';
import { RENDER } from '../../config/visual';

/** uScale of a 720 px high view: the dots' pixel sizes are given for that. */
const REF_SCALE = 360 / Math.tan(MathUtils.degToRad(RENDER.fovDeg) / 2);

/** Stars seen one by one: sharp points, the bright ones larger, with glare and fine spikes. */
export class StarDots {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly at = new Vector3();

  /** `stars`: x, y, z, r, g, b, brightness (0..1) of each; `px`: size of the brightest; `sizePc`: the crowd's width. */
  constructor(stars: readonly (readonly number[])[], px: number, private readonly sizePc: number) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(stars.flatMap((s) => s.slice(0, 3))), 3));
    g.setAttribute('aStar', new BufferAttribute(new Float32Array(stars.flatMap((s) => s.slice(3, 7))), 4));
    this.points = new Points(
      g,
      new ShaderMaterial({
        uniforms: { uScale: { value: REF_SCALE }, uPx: { value: px }, uK: { value: 1 } },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute vec4 aStar; varying vec4 vStar; uniform float uScale; uniform float uPx;
          void main() {
            vStar = aStar;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = (3.4 + uPx * aStar.a) * clamp(uScale / ${REF_SCALE.toFixed(1)}, 0.8, 3.0);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          varying vec4 vStar; uniform float uK;
          void main() {
            #include <logdepthbuf_fragment>
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float r = length(p);
            if (r > 1.0) discard;
            float a = vStar.a;
            float s = exp(-r * r * mix(5.0, 38.0, smoothstep(0.0, 0.3, a))) + a * (1.0 - r) * (0.1 * exp(-r * 4.0) + 0.25 * exp(-min(abs(p.x), abs(p.y)) * 60.0));
            gl_FragColor = vec4(vStar.rgb * s * (0.35 + 2.4 * a) * uK, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  /** From afar the crowd covers fewer pixels: its light stays what it is, not a white blot. */
  update(camera: PerspectiveCamera, amount: number): void {
    this.points.updateWorldMatrix(true, false);
    const d = Math.max(this.at.setFromMatrixPosition(this.points.matrixWorld).distanceTo(camera.position), 1e-12);
    const px = (this.sizePc * REF_SCALE) / d;
    this.points.material.uniforms.uK.value = amount * Math.min(1, Math.pow(px / 380, 1.6));
    this.points.visible = this.points.material.uniforms.uK.value > 0.003;
  }
}
