import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Data3DTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, PlaneGeometry, Points, RGFormat, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget } from 'three';
import frag from '../../shaders/darkmatter/collision.frag?raw';
import { Stage } from '../darkmatter/render/Stage';

/** What scripts/bake-bullet.ts wrote in front of the frames. */
export interface CollisionData {
  frames: number;
  nx: number;
  nr: number;
  x0: number;
  width: number;
  rho: [number, number];
  kT: [number, number];
  halos: { m: number; rs: number; r200: number }[];
  /** Per frame: time from the closest approach (Gyr), main halo, smaller halo, smaller halo's gas (Mpc). */
  track: [number, number, number, number | null][];
  gas: Uint8Array<ArrayBuffer>;
}

export async function loadCollision(url: string): Promise<CollisionData> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  let buf = await res.arrayBuffer();
  // Some servers unpack .gz themselves.
  if (new Uint8Array(buf, 0, 2).join() === '31,139') buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  return { ...JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), gas: new Uint8Array(buf, 4 + n) };
}

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** The member galaxies: mostly ellipticals, spread like the mass of their cluster (placed at random). */
function members(d: CollisionData): Points<BufferGeometry, ShaderMaterial> {
  const r = rng(41);
  const N = [230, 90];
  const n = N[0] + N[1];
  const pos = new Float32Array(3 * n);
  const own = new Float32Array(n);
  const look = new Float32Array(4 * n);
  const tint = new Float32Array(3 * n);
  const c = new Color();
  for (let i = 0; i < n; i++) {
    const h = i < N[0] ? 0 : 1;
    const first = i === 0 || i === N[0];
    const { rs } = d.halos[h];
    const rad = first ? 0 : Math.min(d.halos[h].r200 * 0.75, (h ? 0.42 : 1.15) * rs * (h ? 5 : 1) * r() ** 1.6 * 1.6 + 0.05);
    const z = 2 * r() - 1;
    const a = 2 * Math.PI * r();
    const s = Math.sqrt(1 - z * z);
    pos.set([rad * s * Math.cos(a), rad * z, rad * s * Math.sin(a)], 3 * i);
    own[i] = h;
    // Size (Mpc across), axis ratio, angle, light.
    look.set([first ? (h ? 0.34 : 0.42) : 0.08 + 0.16 * r() ** 3, first ? 0.72 : 0.45 + 0.55 * r(), Math.PI * r(), first ? 2.4 : 0.9 + 1.1 * r()], 4 * i);
    c.setHSL(0.07 + 0.05 * r(), 0.55 + 0.25 * r(), 0.72);
    if (r() < 0.12) c.setHSL(0.58, 0.5, 0.75);
    tint.set([c.r, c.g, c.b], 3 * i);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('own', new BufferAttribute(own, 1));
  g.setAttribute('look', new BufferAttribute(look, 4));
  g.setAttribute('tint', new BufferAttribute(tint, 3));
  const m = new ShaderMaterial({
    uniforms: { uX: { value: [0, 0] }, uPx: { value: 1 }, uLight: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float own; attribute vec4 look; attribute vec3 tint;
      uniform float uX[2]; uniform float uPx;
      varying vec4 vLook; varying vec3 vTint;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position.x - (own < 0.5 ? uX[0] : uX[1]), position.yz, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(look.x * uPx / -mv.z, 3.0, 400.0);
        vLook = look; vTint = tint;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight; varying vec4 vLook; varying vec3 vTint;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float c = cos(vLook.z), s = sin(vLook.z);
        p = vec2(p.x * c + p.y * s, (p.y * c - p.x * s) / vLook.y);
        float r = length(p);
        if (r > 1.0) discard;
        // De Vaucouleurs' law, let down to nothing at the rim.
        float l = exp(-7.67 * (pow(r / 0.16 + 0.002, 0.25) - 1.0)) * 0.42 * (1.0 - r) * (1.0 - r);
        l = l / (1.0 + 0.5 * l);
        gl_FragColor = vec4(mix(vTint, vec3(1.0, 0.96, 0.9), smoothstep(0.4, 1.6, l)) * l * vLook.w * uLight, 1.0);
      }`,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 2;
  return p;
}

/** The collision of two galaxy clusters as a volume to look at from any side, at any moment. */
export class CollisionView {
  readonly stage: Stage;
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  /** The gas in a map of half the size: it is smooth, and marching it is the costly part. */
  private readonly gas: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly gasScene = new Scene();
  private readonly map = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly galaxies: Points<BufferGeometry, ShaderMaterial>;
  private readonly tex: Data3DTexture;
  private at = 0;

  constructor(host: HTMLElement, private readonly data: CollisionData, base: string) {
    this.stage = new Stage(host, { fov: 32 });
    this.stage.camera.position.set(0, 0.35, 4.6);
    this.stage.controls.minDistance = 1.2;
    this.stage.controls.maxDistance = 9;
    const d = data;
    this.tex = new Data3DTexture(d.gas, d.nx, d.nr, d.frames);
    this.tex.format = RGFormat;
    this.tex.type = UnsignedByteType;
    this.tex.minFilter = this.tex.magFilter = LinearFilter;
    this.tex.unpackAlignment = 1;
    this.tex.needsUpdate = true;
    const sky = new TextureLoader().load(`${base}textures/universe/deepfield.webp`);
    sky.colorSpace = SRGBColorSpace;
    sky.minFilter = LinearMipmapLinearFilter;
    const plane = new PlaneGeometry(2, 2);
    const material = {
        uniforms: {
          uGas: { value: this.tex },
          uSky: { value: sky },
          uTime: { value: 0 },
          uGasBox: { value: new Vector4(d.x0, d.width, d.width / 4, 0) },
          uRho: { value: d.rho },
          uKT: { value: d.kT },
          uHalo: { value: d.halos.map((h) => new Vector4(0, h.rs, h.m, h.r200)) },
          uLight: { value: new Vector3(1, 1, 1) },
          uGasMap: { value: this.map.texture },
          uUnproject: { value: new Matrix4() },
          uEye: { value: new Vector3() },
          uSeed: { value: 0 },
        },
        vertexShader: 'varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: frag,
        depthTest: false,
        depthWrite: false,
    };
    this.quad = new Mesh(plane, new ShaderMaterial(material));
    // Same uniforms, except that a pass must not hold the map it draws into.
    this.gas = new Mesh(plane, new ShaderMaterial({ ...material, uniforms: { ...material.uniforms, uGasMap: { value: null } }, defines: { GAS: 1 } }));
    this.gas.frustumCulled = this.quad.frustumCulled = false;
    this.gasScene.add(this.gas);
    this.galaxies = members(d);
    this.stage.scene.add(this.quad, this.galaxies);
    this.stage.onUpdate(() => this.frame());
    this.setTime(0);
  }

  /** First and last moment, Gyr from the closest approach. */
  get span(): [number, number] {
    return [this.data.track[0][0], this.data.track[this.data.frames - 1][0]];
  }

  get time(): number {
    return this.at;
  }

  setTime(gyr: number): void {
    const [a, b] = this.span;
    this.at = Math.min(b, Math.max(a, gyr));
    const f = ((this.at - a) / (b - a)) * (this.data.frames - 1);
    const i = Math.min(this.data.frames - 2, Math.floor(f));
    const k = f - i;
    const x = [1, 2].map((q) => (this.data.track[i][q] as number) * (1 - k) + (this.data.track[i + 1][q] as number) * k);
    const u = this.quad.material.uniforms;
    u.uTime.value = (f + 0.5) / this.data.frames;
    x.forEach((v, h) => (u.uHalo.value[h].x = v));
    this.galaxies.material.uniforms.uX.value = x;
  }

  setLight(l: { gas?: number; dark?: number; lens?: number; galaxies?: number }): void {
    const u = this.quad.material.uniforms.uLight.value as Vector3;
    if (l.gas !== undefined) u.x = l.gas;
    if (l.dark !== undefined) u.y = l.dark;
    if (l.lens !== undefined) u.z = l.lens;
    if (l.galaxies !== undefined) this.galaxies.material.uniforms.uLight.value = l.galaxies;
  }

  private frame(): void {
    const c = this.stage.camera;
    c.updateMatrixWorld();
    const u = this.quad.material.uniforms;
    u.uUnproject.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    u.uEye.value.copy(c.position);
    const r = this.stage.renderer;
    const { width, height: h } = r.domElement;
    const [mw, mh] = [Math.ceil(width / 2), Math.ceil(h / 2)];
    if (this.map.width !== mw || this.map.height !== mh) this.map.setSize(mw, mh);
    const back = r.getRenderTarget();
    r.setRenderTarget(this.map);
    r.render(this.gasScene, c);
    r.setRenderTarget(back);
    this.galaxies.material.uniforms.uPx.value = h / (2 * Math.tan((c.fov * Math.PI) / 360));
  }

  dispose(): void {
    this.tex.dispose();
    (this.quad.material.uniforms.uSky.value as { dispose(): void }).dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
    this.gas.material.dispose();
    this.map.dispose();
    this.galaxies.geometry.dispose();
    this.galaxies.material.dispose();
    this.stage.dispose();
  }
}
