import {
  BufferAttribute,
  ClampToEdgeWrapping,
  DataTexture,
  FloatType,
  HalfFloatType,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  type PerspectiveCamera,
  RedFormat,
  RepeatWrapping,
  RGFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  Vector3,
  WebGLRenderTarget,
  GLSL3,
} from 'three';
import type { Loader } from '../core/Loader';
import { fillInStrips } from '../core/uploads';
import { DUST_SKY } from './dustSky';
import { projUniforms, SKY_PROJECT } from './projection';
import { TERRAIN } from './terrainMap';
import type { WorldSite } from './worlds';

/**
 * The ground of the Moon and Mars round a landing site, out to 160 km. Its maps run by compass direction
 * and the logarithm of the distance, so one mesh with the same number of steps serves the rock at one's
 * feet and the mountain on the horizon. Drawn from the farthest ring inwards: whatever stands nearer
 * covers what lies behind, without a depth buffer. The Sun's shadows are marched over the same maps into
 * a map of their own, a strip a frame, again only once the Sun has moved.
 */

const { W, H, D0, LOG } = TERRAIN;
/** Eye over the ground (m). */
const EYE = 1.7;
/** The Sun moved this far (rad): new shadows. */
const SHADOW_STEP = 0.0012;
const SUN_R = 0.00465;

const VERT = /* glsl */ `
${SKY_PROJECT}
uniform sampler2D uHeight;
uniform float uCol0;
uniform float uColStep;
uniform float uRowStep;
out float vCol;
out float vRow;
out vec3 vPos;
const float W = ${W}.0;
const float H = ${H}.0;
void main() {
  // Rings from the horizon inwards; the last one closes under the feet.
  float row = H - 1.0 - (float(gl_InstanceID) + position.y) * uRowStep;
  float col = uCol0 + position.x * uColStep;
  float d = ${D0} * exp((max(row, 0.0) + 0.5) / H * ${LOG});
  float t = texelFetch(uHeight, ivec2(int(mod(col, W)), int(max(row, 0.0))), 0).r;
  if (row < 0.0) { t = 0.0; d = 0.02; }
  float az = (col + 0.5) / W * 6.283185307;
  vPos = vec3(d * sin(az), t * d - ${EYE}, -d * cos(az));
  vCol = col + 0.5;
  vRow = max(row, 0.0) + 0.5;
  vec4 p = skyProject(viewMatrix * vec4(normalize(vPos) * 10.0, 1.0));
  gl_Position = vec4(p.xy, 0.0, p.w);
}
`;

const FRAG = /* glsl */ `
${DUST_SKY}
uniform sampler2D uSlope;
uniform sampler2D uMap;
uniform sampler2D uShadow;
uniform vec3 uSun;
uniform float uSunI;
uniform vec3 uFill;
uniform vec3 uEarth;
uniform vec3 uEarthI;
uniform float uGain;
uniform float uMars;
in float vCol;
in float vRow;
in vec3 vPos;
out vec4 fragColor;
const float W = ${W}.0;
const float H = ${H}.0;

float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  return float(n ^ (n >> 16)) / 4294967295.0;
}
/** Value noise with its slope. */
vec3 grain(vec2 p) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
    du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}

/** Light sent back by bare ground: Lommel–Seeliger with some Lambert in it. */
float ground(vec3 n, vec3 l, vec3 v) {
  float i = dot(n, l);
  float e = max(dot(n, v), 0.03);
  float k = max(i, 0.0);
  return mix(k, 1.6 * k / (k + e), mix(0.55, 0.25, uMars)) * smoothstep(-0.02, 0.03, i);
}

void main() {
  float dist = length(vPos.xz);
  vec2 dir = vec2(vPos.x, -vPos.z) / max(dist, 1e-4);
  vec2 uv = vec2(vCol / W, vRow / H);
  vec2 g = texture(uSlope, uv).rg;
  // East and north.
  vec2 s = g.x * dir + g.y * vec2(dir.y, -dir.x);
  // Finer than the maps: the grain of the soil, where a pixel is small enough to show it.
  float px = max(length(fwidth(vPos.xz)), 1e-4);
  vec2 q = vec2(vPos.x, -vPos.z);
  float speck = 0.0;
  float size = 0.55;
  for (int k = 0; k < 6; k++) {
    float w = smoothstep(0.75, 0.2, px / size) * smoothstep(70.0, 25.0, dist);
    if (w > 0.0) {
      vec3 n = grain(q / size + float(k) * 17.3);
      s += n.yz * w * 0.1;
      speck += (n.x - 0.5) * w * 0.13;
    }
    size *= 0.47;
    q = mat2(0.8, 0.6, -0.6, 0.8) * q;
  }
  vec3 n = normalize(vec3(-s.x, 1.0, s.y));
  vec3 v = -normalize(vPos);
  // Pictures come in with their first row on top.
  vec3 alb = texture(uMap, vec2(uv.x, 1.0 - uv.y)).rgb * (1.0 + speck);
  // The orbiters' map is stretched in colour; the rovers' balanced pictures show a duller, browner ground.
  if (uMars > 0.5) alb = mix(alb, dot(alb, vec3(0.3, 0.55, 0.15)) * vec3(1.62, 0.98, 0.62), 0.7);

  // The shadow's edge averaged over what this pixel covers.
  float dv = fwidth(vRow) / H;
  float lit = 0.0;
  for (int k = -1; k <= 1; k++) lit += texture(uShadow, uv + vec2(0.0, dv * float(k) * 0.33)).r;
  lit /= 3.0;
  float phase = max(dot(v, uSun), 0.0);
  // Towards one's own shadow the grains hide theirs: the brightening every astronaut photographed.
  float surge = 1.0 + (0.45 * exp(-(1.0 - phase) * 60.0) + 0.3 * exp(-(1.0 - phase) * 6.0)) * (1.0 - 0.6 * uMars);
  vec3 sunC = mix(vec3(1.0, 0.985, 0.96), vec3(1.0, 0.86, 0.72), uMars);
  vec3 c = alb * uGain * (sunC * uSunI * ground(n, uSun, v) * lit * surge
    + uFill * (0.55 + 0.45 * n.y)
    + uEarthI * ground(n, uEarth, v));
  if (uMars > 0.5) {
    vec3 to = -v;
    vec3 far = dustSky(normalize(vec3(to.x, max(to.y, 0.0) + 0.015, to.z)), uSun);
    c = mix(c, far, 1.0 - exp(-dist / 34000.0));
  }
  fragColor = vec4(c, 1.0);
}
`;

const SHADOW_FRAG = /* glsl */ `
uniform sampler2D uHeight;
uniform vec3 uSun;
uniform float uSteps;
in vec2 vUv;
out vec4 fragColor;
const float PI2 = 6.283185307;
float heightAt(vec2 p) {
  float d = max(length(p), 1e-3);
  return textureLod(uHeight, vec2(atan(p.x, p.y) / PI2, log(max(d, ${D0}) / ${D0}) / ${LOG}), 0.0).r * d;
}
void main() {
  float d = ${D0} * exp(vUv.y * ${LOG});
  vec2 p = d * vec2(sin(vUv.x * PI2), cos(vUv.x * PI2));
  vec2 to = vec2(uSun.x, -uSun.z);
  float hor = max(length(to), 1e-3);
  to /= hor;
  float h = heightAt(p);
  float rise = uSun.y / hor;
  float s = 0.011 * d;
  // As far as the highest ground there is could still reach.
  float far = min(150000.0, 5000.0 / max(rise, 0.02) + d * 0.5);
  float k = pow(far / s, 1.0 / uSteps);
  s *= mix(1.0, k, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
  float top = -10.0;
  for (float i = 0.0; i < uSteps; i++) {
    top = max(top, (heightAt(p + to * s) - h) / s);
    s *= k;
    if (s > far) break;
  }
  // The Sun's disc is half a degree wide: its edge comes out from behind a hill little by little.
  fragColor = vec4(vec3(smoothstep(-${SUN_R}, ${SUN_R}, uSun.y - top * hor / sqrt(1.0 + top * top) * sqrt(1.0 + rise * rise))), 1.0);
}
`;

interface Maps {
  height: Texture;
  slope: Texture;
  map: Texture;
  /** Tangent of the skyline's height by direction. */
  skyline: Float32Array;
}

export class Terrain {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  current: WorldSite | null = null;
  /** Steps of the mesh and of the shadows: less on weak machines. */
  fine = true;
  private maps: Maps | null = null;
  private wanted: string | null = null;
  private loading: Promise<boolean> | null = null;
  private readonly shadow = [0, 1].map(
    () =>
      new WebGLRenderTarget(W, H, {
        format: RedFormat,
        type: UnsignedByteType,
        depthBuffer: false,
        wrapS: RepeatWrapping,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
      }),
  );
  private front = 0;
  /** Strips done of the shadows being made, and the Sun they are for. */
  private strip = -1;
  private readonly made = new Vector3(0, -2, 0);
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly quadScene = new Scene();
  private readonly quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private readonly loader: Loader) {
    const cols = 2048;
    const g = new InstancedBufferGeometry();
    const pos = new Float32Array((cols + 1) * 6);
    for (let c = 0; c <= cols; c++) pos.set([c, 0, 0, c, 1, 0], c * 6);
    const idx = new Uint16Array(cols * 6);
    for (let c = 0; c < cols; c++) idx.set([c * 2, c * 2 + 1, c * 2 + 2, c * 2 + 2, c * 2 + 1, c * 2 + 3], c * 6);
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setIndex(new BufferAttribute(idx, 1));
    g.instanceCount = 1;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...projUniforms,
          uHeight: { value: null },
          uSlope: { value: null },
          uMap: { value: null },
          uShadow: { value: this.shadow[0].texture },
          uCol0: { value: 0 },
          uColStep: { value: 1 },
          uRowStep: { value: 1 },
          uSun: { value: new Vector3(0, 1, 0) },
          uSunI: { value: 1 },
          uFill: { value: new Vector3() },
          uEarth: { value: new Vector3(0, 1, 0) },
          uEarthI: { value: new Vector3() },
          uGain: { value: 1 },
          uMars: { value: 0 },
        },
        side: 2,
        depthTest: false,
        depthWrite: false,
      }),
    );
    // Opaque things are drawn first in three.js; this one covers the sky behind it.
    this.mesh.material.transparent = true;
    this.mesh.renderOrder = 80;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.quad = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: SHADOW_FRAG,
        uniforms: { uHeight: { value: null }, uSun: { value: new Vector3() }, uSteps: { value: 72 } },
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }

  get ready(): boolean {
    return !!this.maps && this.current?.id === this.wanted;
  }

  /** Fetch a site's ground and put it on the graphics card; false if it could not be. */
  load(site: WorldSite): Promise<boolean> {
    if (this.wanted === site.id && this.loading) return this.loading;
    this.wanted = site.id;
    const job = this.fetch(site)
      .then((maps) => {
        if (this.wanted !== site.id) {
          drop(maps);
          return false;
        }
        if (this.maps) drop(this.maps);
        this.maps = maps;
        this.current = site;
        this.uniforms.uHeight.value = maps.height;
        this.uniforms.uSlope.value = maps.slope;
        this.uniforms.uMap.value = maps.map;
        this.uniforms.uMars.value = site.world === 'Mars' ? 1 : 0;
        this.quad.material.uniforms.uHeight.value = maps.height;
        this.made.set(0, -2, 0);
        this.strip = -1;
        return true;
      })
      .catch(() => {
        if (this.wanted === site.id) this.loading = this.wanted = null;
        return false;
      });
    this.loading = job;
    return job;
  }

  /** Maps made elsewhere, in the same layout (no measured ground: src/ui/shows/SunsetScene.ts). */
  adopt(height: Texture, slope: Texture, map: Texture): void {
    if (this.maps) drop(this.maps);
    // A site still on its way comes too late.
    this.wanted = this.loading = this.current = null;
    this.maps = { height, slope, map, skyline: new Float32Array(W) };
    this.uniforms.uHeight.value = this.quad.material.uniforms.uHeight.value = height;
    this.uniforms.uSlope.value = slope;
    this.uniforms.uMap.value = map;
    this.made.set(0, -2, 0);
    this.strip = -1;
  }

  /** The view is left: some 200 MB of maps go. */
  release(): void {
    if (this.maps) drop(this.maps);
    this.maps = this.current = this.loading = this.wanted = null;
    this.mesh.visible = false;
    for (const s of this.shadow) s.dispose();
  }

  private async fetch(site: WorldSite): Promise<Maps> {
    const base = `${import.meta.env.BASE_URL}data/worlds/${site.id}`;
    const worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' });
    const heights = new Promise<{ t: Float32Array<ArrayBuffer>; slope: Uint16Array<ArrayBuffer>; skyline: Float32Array }>((ok, fail) => {
      worker.onmessage = (e: MessageEvent<{ t: Float32Array<ArrayBuffer>; slope: Uint16Array<ArrayBuffer>; skyline: Float32Array; error?: string }>) => (e.data.error ? fail(new Error(e.data.error)) : ok(e.data));
      worker.onerror = () => fail(new Error('terrain worker'));
      worker.postMessage(new URL(`${base}.bin`, location.href).href);
    }).finally(() => worker.terminate());
    const [{ t, slope, skyline }, map] = await Promise.all([heights, this.loader.loadDeferred(`data/worlds/${site.id}.webp`, { wrapRepeatS: true })]);
    const r = this.loader.renderer;
    const smooth = r.extensions.has('OES_texture_float_linear');
    const put = async (data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>, make: (d: typeof data | null) => DataTexture) => {
      const from = make(data);
      const to = make(null);
      for (const x of [from, to]) {
        x.wrapS = RepeatWrapping;
        x.wrapT = ClampToEdgeWrapping;
        x.needsUpdate = true;
      }
      await fillInStrips(r, from, to);
      return to;
    };
    const height = await put(t, (d) => {
      const x = new DataTexture(d as Float32Array<ArrayBuffer>, W, H, RedFormat, FloatType);
      x.minFilter = x.magFilter = smooth ? LinearFilter : NearestFilter;
      return x;
    });
    const slopes = await put(slope, (d) => {
      const x = new DataTexture(d as Uint16Array<ArrayBuffer>, W, H, RGFormat, HalfFloatType);
      x.magFilter = LinearFilter;
      x.minFilter = LinearMipmapLinearFilter;
      x.generateMipmaps = true;
      x.anisotropy = 8;
      return x;
    });
    return { height, slope: slopes, map, skyline };
  }

  /** Whether a direction (east, up, south) is behind the ground. */
  hides(d: readonly [number, number, number]): boolean {
    if (!this.maps) return d[1] < 0;
    const col = Math.floor(((Math.atan2(d[0], -d[2]) / (2 * Math.PI) + 1) % 1) * W);
    return d[1] < this.maps.skyline[col] * Math.hypot(d[0], d[2]);
  }

  /** Mesh over what is in view, and the next strip of the shadows. */
  update(camera: PerspectiveCamera, az: number, alt: number, fov: number, sun: Vector3): void {
    if (!this.maps) return;
    const u = this.uniforms;
    // Half the picture's diagonal, and the azimuths it can reach at this height.
    const diag = Math.min(180, (fov / 2) * Math.hypot(1, camera.aspect) * 1.1 + 2);
    const top = Math.abs(alt) + diag;
    const half = top >= 88 ? 180 : Math.min(180, (Math.asin(Math.min(1, Math.sin((diag * Math.PI) / 180) / Math.cos((alt * Math.PI) / 180))) * 180) / Math.PI + 2);
    const cols = (half / 180) * W;
    let step = this.fine ? 1 : 2;
    while (cols / step > 2048) step *= 2;
    const n = Math.min(2048, Math.ceil(cols / step));
    u.uColStep.value = step;
    u.uCol0.value = Math.floor(((az - half) / 360) * W / step) * step;
    const rows = this.fine && fov < 45 ? 1 : 2;
    u.uRowStep.value = rows;
    const g = this.mesh.geometry;
    g.setDrawRange(0, n * 6);
    g.instanceCount = Math.ceil(H / rows);
    u.uSun.value.copy(sun);
    this.shade(sun);
  }

  /** All of the shadows at once (before the first picture). */
  shadeNow(sun: Vector3): void {
    this.made.set(0, -2, 0);
    this.strip = -1;
    for (let k = 0; k < 64 && (k === 0 || this.strip >= 0); k++) this.shade(sun);
  }

  private shade(sun: Vector3): void {
    if (!this.maps) return;
    const strips = this.fine ? 8 : 24;
    if (this.strip < 0) {
      // Below the horizon only high ground is lit; far below, none.
      if (this.made.angleTo(sun) < SHADOW_STEP || (sun.y < -0.12 && this.made.y < -0.12 && this.made.y > -1.5)) return;
      this.strip = 0;
      this.made.copy(sun);
      this.quad.material.uniforms.uSun.value.copy(sun);
      this.quad.material.uniforms.uSteps.value = this.fine ? 84 : 48;
    }
    const r = this.loader.renderer;
    const back = this.shadow[1 - this.front];
    const prev = r.getRenderTarget();
    const auto = r.autoClear;
    const y0 = Math.floor((H * this.strip) / strips);
    const y1 = Math.floor((H * (this.strip + 1)) / strips);
    back.scissorTest = true;
    back.scissor.set(0, y0, W, y1 - y0);
    r.autoClear = false;
    r.setRenderTarget(back);
    r.render(this.quadScene, this.quadCam);
    r.setRenderTarget(prev);
    r.autoClear = auto;
    if (++this.strip < strips) return;
    this.strip = -1;
    this.front = 1 - this.front;
    this.uniforms.uShadow.value = back.texture;
  }
}

function drop(m: Maps): void {
  m.height.dispose();
  m.slope.dispose();
  m.map.dispose();
}
