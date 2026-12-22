import {
  BufferAttribute,
  BufferGeometry,
  FramebufferTexture,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from 'three';

/** A frame that took longer moves the fade on by this much only (s): the first frame of a view must not eat it. */
const LONGEST_STEP = 0.04;

/**
 * One view fades into the next: the last picture of the old view stays on the graphics card and is laid
 * over the frames of the new one. (Copied into a 2-D canvas above the page it held the page for ~120 ms.)
 */
export class Dissolve {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly material = new ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D uShot; uniform float uK; uniform float uZoom; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(uShot, (vUv - 0.5) / uZoom + 0.5).rgb, uK); }`,
    uniforms: { uShot: { value: null as FramebufferTexture | null }, uK: { value: 0 }, uZoom: { value: 1 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  private readonly size = new Vector2();
  private t = 1;
  private seconds = 1;
  private zoom = 1;
  private compiled = false;

  constructor(private readonly renderer: WebGLRenderer) {
    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const quad = new Mesh(tri, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** Right after a frame was drawn: keep it, and fade it out over the coming ones. `zoom`: how far it goes on growing. */
  start(ms: number, zoom: number): void {
    this.drop();
    this.renderer.getDrawingBufferSize(this.size);
    const shot = new FramebufferTexture(this.size.x, this.size.y);
    this.renderer.setRenderTarget(null);
    this.renderer.copyFramebufferToTexture(shot);
    this.material.uniforms.uShot.value = shot;
    this.t = 0;
    this.seconds = ms / 1000;
    this.zoom = zoom;
  }

  /** After the view's own frame. */
  draw(dt: number): void {
    const u = this.material.uniforms;
    if (this.t >= 1) {
      // The very first frame, behind the loading screen, makes the shader.
      if (this.compiled) return;
      u.uK.value = 0;
    } else {
      const s = this.t * this.t * (3 - 2 * this.t);
      u.uK.value = 1 - s;
      u.uZoom.value = 1 + (this.zoom - 1) * s;
      this.t += Math.min(dt, LONGEST_STEP) / this.seconds;
    }
    this.compiled = true;
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = auto;
    if (this.t >= 1) this.drop();
  }

  private drop(): void {
    (this.material.uniforms.uShot.value as FramebufferTexture | null)?.dispose();
    this.material.uniforms.uShot.value = null;
  }
}
