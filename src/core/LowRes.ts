import {
  Color,
  Frustum,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NoBlending,
  PerspectiveCamera,
  ShaderMaterial,
  Sphere,
  Vector2,
  Vector3,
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

/** Farther than this many of its radii, a body may keep its picture (`far`). */
const FAR = 4;
/** A kept picture is drawn again when it would be off by this much of a pixel, or this share of its size or light. */
const OFF_PX = 0.25;
const OFF_SHARE = 0.01;
const eye = new PerspectiveCamera();
const centre = new Vector3();
const from = new Vector3();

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

/** The same from a kept picture, looked up by where the body's surface was seen when it was drawn. */
const FAR_VERT = /* glsl */ `
uniform mat4 uFarMat;
varying vec4 vFar;
void main() {
  vFar = uFarMat * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FAR_FRAG = /* glsl */ `
uniform sampler2D uFar;
uniform float uFarOn;
uniform vec2 uFarTexel;
varying vec4 vFar;
` + FRAG.replace('void main() {', 'void near() {') + /* glsl */ `
void main() {
  if (uFarOn < 0.5) { near(); return; }
  vec2 uv = vFar.xy / vFar.w * 0.5 + 0.5;
  vec2 d = uFarTexel * 0.75;
  gl_FragColor = 0.25 * (texture2D(uFar, uv + d) + texture2D(uFar, uv - d) + texture2D(uFar, uv + vec2(d.x, -d.y)) + texture2D(uFar, uv + vec2(-d.x, d.y)));
}`;

/** A far body's picture of its own, and how it was seen when it was drawn. */
interface Kept {
  target: WebGLRenderTarget | null;
  dir: Vector3;
  dist: number;
  fade: number;
  /** Seen from near by: the picture of the whole view, and the view it was drawn for. */
  near: WebGLRenderTarget | null;
  view: Matrix4;
  look: string;
}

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

  /**
   * `detail`: resolution relative to the preset's, for a body that is itself what is looked at.
   * `far`: seen from far away, the body is drawn once into a small picture of its own, at the preset's full
   * resolution, and again only when it has visibly turned or grown; from near by, only when the view has
   * changed at all. For gas that does not move by itself and
   * whose vertex shader is the plain transform; its light may change with the uniform uFade.
   */
  static apply(mesh: Mesh<BufferGeometry, ShaderMaterial>, detail = 1, far = false): void {
    const heavy = mesh.material;
    heavy.uniforms.uLow = { value: null };
    heavy.uniforms.uLowPx = { value: new Vector2() };
    heavy.uniforms.uLowTexel = { value: new Vector2() };
    if (far) {
      heavy.uniforms.uFar = { value: null };
      heavy.uniforms.uFarOn = { value: 0 };
      heavy.uniforms.uFarTexel = { value: new Vector2() };
      heavy.uniforms.uFarMat = { value: new Matrix4() };
    }
    const kept: Kept | null = far ? { target: null, dir: new Vector3(), dist: 0, fade: 0, near: null, view: new Matrix4(), look: '' } : null;
    const u = heavy.uniforms;
    mesh.material = new ShaderMaterial({
      vertexShader: far ? FAR_VERT : heavy.vertexShader,
      fragmentShader: far ? FAR_FRAG : FRAG,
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
    mesh.material.addEventListener('dispose', () => {
      kept?.target?.dispose();
      kept?.near?.dispose();
      if (kept) kept.target = kept.near = null;
    });

    mesh.onBeforeRender = (renderer, _scene, camera) => {
      if (!inView(mesh, camera)) return;
      const outer = renderer.getRenderTarget();
      if (outer) size.set(outer.width, outer.height);
      else renderer.getDrawingBufferSize(size);
      if (kept) {
        const on = drawFar(renderer, mesh, march, camera as PerspectiveCamera, kept, LowRes.scale * detail);
        u.uFarOn.value = on ? 1 : 0;
        if (on) return;
      }
      const k = Math.min(1, LowRes.scale * detail * gpuBudget.detail);
      const w = Math.max(16, Math.round(size.x * k));
      const h = Math.max(16, Math.round(size.y * k));
      let target = kept ? kept.near : targets.get(renderer);
      if (kept && target) {
        // Nothing moved since: the same picture, to the last bit.
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
        const look = `${w} ${h} ${u.uFade?.value} ${u.uSteps?.value}`;
        if (look === kept.look && matrix.equals(kept.view)) return;
        kept.look = look;
        kept.view.copy(matrix);
      }
      if (!target) {
        target = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
        if (kept) kept.near = target;
        else targets.set(renderer, target);
      }
      // Bodies of different detail share the buffer: it grows to the largest and the others use a corner.
      if (target.width < w || target.height < h || (size.x > 64 && (target.width > size.x || target.height > size.y))) target.setSize(w, h);
      target.viewport.set(0, 0, w, h);
      (u.uLowPx.value as Vector2).set(w / target.width / size.x, h / target.height / size.y);
      (u.uLowTexel.value as Vector2).set(1 / target.width, 1 / target.height);
      u.uLow.value = null;

      draw(renderer, march, camera, target, outer);
      u.uLow.value = target.texture;
    };
  }
}

function draw(renderer: WebGLRenderer, march: Mesh, camera: Camera, target: WebGLRenderTarget, outer: WebGLRenderTarget | null): void {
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
}

/** Sees to a far body's own picture (drawn again only if it no longer fits); false: too near for one. */
function drawFar(renderer: WebGLRenderer, mesh: Mesh<BufferGeometry, ShaderMaterial>, march: Mesh, camera: PerspectiveCamera, kept: Kept, scale: number): boolean {
  sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
  centre.copy(sphere.center);
  from.setFromMatrixPosition(camera.matrixWorld).sub(centre);
  const dist = from.length();
  const R = sphere.radius;
  if (dist < R * FAR) return false;
  from.divideScalar(dist);
  const u = mesh.material.uniforms;
  // Its half width: as the tangent of an angle, and on the screen (projectionMatrix[5]: 1 / tan of half the view).
  const half = R / Math.sqrt(dist * dist - R * R);
  const halfPx = (half * camera.projectionMatrix.elements[5] * size.y) / 2;
  const px = Math.min(1024, Math.max(16, Math.ceil((2 * halfPx * Math.min(1, scale)) / 16) * 16));
  const fade = (u.uFade?.value as number | undefined) ?? 1;
  const old = kept.target;
  const fits =
    old !== null &&
    old.width >= px &&
    old.width <= px * 2 + 32 &&
    from.distanceTo(kept.dir) * halfPx < OFF_PX &&
    Math.abs(dist - kept.dist) < kept.dist * OFF_SHARE &&
    Math.abs(fade - kept.fade) <= kept.fade * OFF_SHARE;
  if (fits) return true;
  if (!old) kept.target = new WebGLRenderTarget(px, px, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  else if (old.width < px || old.width > px * 2 + 32) old.setSize(px, px);
  const target = kept.target!;
  kept.dir.copy(from);
  kept.dist = dist;
  kept.fade = fade;
  eye.position.setFromMatrixPosition(camera.matrixWorld);
  eye.up.set(0, 1, 0);
  if (Math.abs(from.y) > 0.99) eye.up.set(1, 0, 0);
  eye.lookAt(centre);
  eye.fov = (2 * Math.atan(half) * 180) / Math.PI;
  eye.near = (dist - R) * 0.99;
  eye.far = (dist + R) * 1.01;
  eye.updateProjectionMatrix();
  eye.updateMatrixWorld();
  u.uFar.value = null;
  draw(renderer, march, eye, target, renderer.getRenderTarget());
  u.uFar.value = target.texture;
  (u.uFarTexel.value as Vector2).setScalar(1 / target.width);
  (u.uFarMat.value as Matrix4).multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).multiply(mesh.matrixWorld);
  return true;
}

function inView(mesh: Mesh<BufferGeometry, ShaderMaterial>, camera: Camera): boolean {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return frustum.intersectsSphere(sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld));
}
