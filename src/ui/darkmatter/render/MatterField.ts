import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, FloatType, HalfFloatType, LinearFilter, Mesh, ShaderMaterial, Vector2, WebGLRenderTarget, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { gpuBudget } from '../../../core/gpuBudget';
import fragmentShader from '../../../shaders/darkmatter/fieldMap.frag?raw';

/** Camera layer of the clouds that add up to the matter field (ParticleLayer: dark matter, gas). */
export const FIELD_LAYER = 1;
/** Camera layer of coloured points that are drawn small and softened (the cosmic web's matter). */
export const SOFT_LAYER = 2;

const SIZE = new Vector2();
/** Size of the map of the wide clouds relative to the fine one. */
const WIDE = 0.25;
/** The map being filled now, for the clouds' shader (field.vert). */
export const fieldPass = { res: 1 };

/**
 * Smooth matter for the dark-matter scenes. Before the picture is drawn, objects on FIELD_LAYER add
 * their column densities into a floating-point target and those on SOFT_LAYER their colours into
 * another, both at reduced size; a full-screen quad in the scene then colours and adds them. So
 * thousands of particles read as glowing gas and dark matter, not as dots. Wide clouds have no detail
 * a small map would lose, and cost by the pixel (22 000 of them up to 220 px wide: 49 ms on a strong
 * card), so they add up in one a quarter the size.
 */
export class MatterField {
  readonly quad: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly field: WebGLRenderTarget;
  private readonly wide: WebGLRenderTarget;
  private readonly soft: WebGLRenderTarget;
  private readonly clear = new Color();

  constructor(renderer: WebGLRenderer, private readonly scale: number) {
    // Full floats keep faint clouds from being lost on top of bright ones, where the GPU can blend them.
    const full = renderer.extensions.has('EXT_float_blend') && renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('OES_texture_float_linear');
    const opts = { depthBuffer: false, magFilter: LinearFilter, minFilter: LinearFilter, generateMipmaps: false } as const;
    this.field = new WebGLRenderTarget(2, 2, { ...opts, type: full ? FloatType : HalfFloatType });
    this.wide = new WebGLRenderTarget(2, 2, { ...opts, type: full ? FloatType : HalfFloatType });
    this.soft = new WebGLRenderTarget(2, 2, { ...opts, type: HalfFloatType });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader,
        uniforms: { uField: { value: this.field.texture }, uWide: { value: this.wide.texture }, uWideTexel: { value: new Vector2() }, uSoft: { value: this.soft.texture }, uSoftOn: { value: 0 }, uTexel: { value: new Vector2() } },
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    this.quad.frustumCulled = false;
    this.quad.renderOrder = -10;
    this.quad.visible = false;
  }

  /** Draws the two maps for this frame (nothing when no object uses them). */
  update(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    let used = 0;
    const look = (o: Object3D): void => {
      if (!o.visible) return;
      used |= o.layers.mask;
      for (const c of o.children) look(c);
    };
    this.quad.visible = false;
    for (const c of scene.children) look(c);
    const field = (used & (1 << FIELD_LAYER)) !== 0;
    const soft = (used & (1 << SOFT_LAYER)) !== 0;
    if (!field && !soft) return;

    renderer.getDrawingBufferSize(SIZE).multiplyScalar(this.scale * Math.max(0.6, gpuBudget.detail)).round().max(ONE);
    this.field.setSize(SIZE.x, SIZE.y);
    this.soft.setSize(SIZE.x, SIZE.y);
    this.wide.setSize(Math.ceil(SIZE.x * WIDE), Math.ceil(SIZE.y * WIDE));
    const u = this.quad.material.uniforms;
    (u.uTexel.value as Vector2).set(1 / SIZE.x, 1 / SIZE.y);
    (u.uWideTexel.value as Vector2).set(1 / this.wide.width, 1 / this.wide.height);
    u.uSoftOn.value = soft ? 1 : 0;

    const background = scene.background;
    const alpha = renderer.getClearAlpha();
    const mask = camera.layers.mask;
    const target = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    renderer.getClearColor(this.clear);
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    camera.layers.set(FIELD_LAYER);
    renderer.setRenderTarget(this.field);
    renderer.render(scene, camera);
    fieldPass.res = this.wide.height / SIZE.y;
    renderer.setRenderTarget(this.wide);
    renderer.render(scene, camera);
    fieldPass.res = 1;
    if (soft) {
      camera.layers.set(SOFT_LAYER);
      renderer.setRenderTarget(this.soft);
      renderer.render(scene, camera);
    }
    camera.layers.mask = mask;
    renderer.setRenderTarget(target);
    renderer.setClearColor(this.clear, alpha);
    renderer.autoClear = auto;
    scene.background = background;
    this.quad.visible = true;
  }

  dispose(): void {
    this.field.dispose();
    this.wide.dispose();
    this.soft.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}

const ONE = new Vector2(1, 1);
