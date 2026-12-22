import {
  Color,
  Frustum,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NoBlending,
  ShaderMaterial,
  Sphere,
  Vector2,
  WebGLRenderTarget,
  type BufferGeometry,
  type Camera,
  type WebGLRenderer,
} from 'three';
import { gpuBudget } from './gpuBudget';

const targets = new WeakMap<WebGLRenderer, WebGLRenderTarget>();
const frustum = new Frustum();
const matrix = new Matrix4();
const sphere = new Sphere();
const size = new Vector2();
const clearColor = new Color();

/** Softened a little: the march's per-pixel jitter averages out, and gas has no edges to lose. */
const FRAG = /* glsl */ `
uniform sampler2D uLow;
uniform vec2 uLowPx;    // one screen pixel in the buffer's 0..1
uniform vec2 uLowTexel; // one texel of the buffer
void main() {
  vec2 uv = gl_FragCoord.xy * uLowPx;
  vec2 d = uLowTexel * 0.75;
  gl_FragColor = 0.25 * (texture2D(uLow, uv + d) + texture2D(uLow, uv - d) + texture2D(uLow, uv + vec2(d.x, -d.y)) + texture2D(uLow, uv + vec2(-d.x, d.y)));
}`;

/**
 * Ray-marched gas costs by the pixel and has no fine detail to lose: it is marched at a share of the
 * screen's resolution, just before its turn to be drawn, and laid over the scene in its place. The mesh
 * keeps its order, blending and uniforms; its owner need not know.
 *
 * The material must not test depth, and write light in rgb and what is left of the light behind it in a
 * (or be additive).
 */
export class LowRes {
  /** Share of the screen's resolution (quality preset). */
  static scale = 0.5;

  /** `detail`: resolution relative to the preset's, for a body that is itself what is looked at. */
  static apply(mesh: Mesh<BufferGeometry, ShaderMaterial>, detail = 1): void {
    const heavy = mesh.material;
    heavy.uniforms.uLow = { value: null };
    heavy.uniforms.uLowPx = { value: new Vector2() };
    heavy.uniforms.uLowTexel = { value: new Vector2() };
    const u = heavy.uniforms;
    mesh.material = new ShaderMaterial({
      vertexShader: heavy.vertexShader,
      fragmentShader: FRAG,
      side: heavy.side,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: heavy.blending,
      blendSrc: heavy.blendSrc,
      blendDst: heavy.blendDst,
      blendSrcAlpha: heavy.blendSrcAlpha,
      blendDstAlpha: heavy.blendDstAlpha,
    });
    // One set of uniforms: whoever drives the body sets them on the mesh as before.
    mesh.material.uniforms = u;
    heavy.blending = NoBlending;
    // A hidden child: compiled and disposed of with the scene, drawn only from here.
    const march = new Mesh(mesh.geometry, heavy);
    march.name = `${mesh.name || 'volume'}-march`;
    march.frustumCulled = false;
    march.visible = false;
    mesh.add(march);

    mesh.onBeforeRender = (renderer, _scene, camera) => {
      if (!inView(mesh, camera)) return;
      const outer = renderer.getRenderTarget();
      if (outer) size.set(outer.width, outer.height);
      else renderer.getDrawingBufferSize(size);
      const k = Math.min(1, LowRes.scale * detail * gpuBudget.detail);
      const w = Math.max(16, Math.round(size.x * k));
      const h = Math.max(16, Math.round(size.y * k));
      let target = targets.get(renderer);
      if (!target) {
        target = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
        targets.set(renderer, target);
      }
      // Bodies of different detail share the buffer: it grows to the largest and the others use a corner.
      if (target.width < w || target.height < h || (size.x > 64 && (target.width > size.x || target.height > size.y))) target.setSize(w, h);
      target.viewport.set(0, 0, w, h);
      (u.uLowPx.value as Vector2).set(w / target.width / size.x, h / target.height / size.y);
      (u.uLowTexel.value as Vector2).set(1 / target.width, 1 / target.height);
      u.uLow.value = null;

      const auto = renderer.autoClear;
      renderer.getClearColor(clearColor);
      const alpha = renderer.getClearAlpha();
      renderer.autoClear = false;
      renderer.setRenderTarget(target);
      // No light, and all of what is behind: where the march finds nothing.
      renderer.setClearColor(0x000000, 1);
      renderer.clear(true, false, false);
      march.visible = true;
      renderer.render(march, camera);
      march.visible = false;
      renderer.setClearColor(clearColor, alpha);
      renderer.setRenderTarget(outer);
      renderer.autoClear = auto;
      u.uLow.value = target.texture;
    };
  }
}

function inView(mesh: Mesh<BufferGeometry, ShaderMaterial>, camera: Camera): boolean {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return frustum.intersectsSphere(sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld));
}
