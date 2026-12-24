import { ClampToEdgeWrapping, DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh, NoColorSpace, RGBAFormat, RedFormat, RepeatWrapping, ShaderMaterial, SphereGeometry, Texture, UnsignedByteType } from 'three';
import vert from '../shaders/planet/planet.vert?raw';
import frag from '../shaders/planet/paleo.frag?raw';
import { sphereGeometries } from './CelestialBody';
import { warm } from '../core/warm';
import type { Earth } from './Earth';

const DIR = `${import.meta.env.BASE_URL}data/paleo/`;
/** Tiles of the two sheets (scripts/build-paleo.mjs). */
const COLS = 10;
/** Maps kept on the card: the two in use, and a few on either side. */
const KEEP = 9;

export interface PaleoData {
  /** Ages of the maps (million years). */
  ages: number[];
  /** Upper and lower age, temperature (16, 50, 84 %), CO₂ (16, 50, 84 %), stage by stage. */
  climate: [number, number, number, number, number, number, number, number][];
  /** Age, length of the day (h), distance of the Moon (km). */
  moon: [number, number, number][];
  /** Where today's places lay at each map's age (°), as far back as their crust is known. */
  places: Record<string, ([number, number] | null)[]>;
}

const pixels = async (url: string): Promise<ImageData> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = document.createElement('canvas');
  [c.width, c.height] = [b.width, b.height];
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  b.close();
  return g.getImageData(0, 0, c.width, c.height);
};

/** A sheet of tiles as layers, so that each wraps round the globe by itself. */
function layers(img: ImageData, w: number, h: number, n: number, channels: 1 | 4): DataArrayTexture {
  const data = new Uint8Array(w * h * n * channels);
  for (let k = 0; k < n; k++) {
    const [ox, oy] = [(k % COLS) * w, Math.floor(k / COLS) * h];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const from = ((oy + y) * img.width + ox + x) * 4;
        const to = (k * w * h + y * w + x) * channels;
        for (let c = 0; c < channels; c++) data[to + c] = img.data[from + c];
      }
  }
  const t = new DataArrayTexture(data, w, h, n);
  t.format = channels === 1 ? RedFormat : RGBAFormat;
  t.type = UnsignedByteType;
  t.unpackAlignment = 1;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = RepeatWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/** The Earth as it was: a shell over today's, under the same air and clouds. */
export class PaleoEarth {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  data: PaleoData | null = null;
  private loading: Promise<void> | null = null;
  private readonly maps = new Map<number, Texture | Promise<Texture>>();
  private layer = -1;
  private compiled: Promise<void> | null = null;

  constructor(earth: Earth) {
    this.mesh = new Mesh(
      sphereGeometries().near,
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          // Light, clouds, eclipses: the very ones of the ground below.
          ...earth.surfaceMaterial.uniforms,
          uShellScale: { value: 1.0006 },
          uOld0: { value: null },
          uOld1: { value: null },
          uMove: { value: null },
          uIce: { value: null },
          uLayer: { value: 0 },
          uS: { value: 0 },
          uGreen: { value: 1 },
          uTemp: { value: 14 },
          uFade: { value: 0 },
        },
        transparent: true,
      }),
    );
    this.mesh.name = 'paleo-earth';
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    earth.body.add(this.mesh);
  }

  ready(): Promise<void> {
    return (this.loading ??= Promise.all([
      fetch(`${DIR}paleo.json`).then((r) => {
        if (!r.ok) throw new Error(`${r.status} paleo.json`);
        return r.json() as Promise<PaleoData>;
      }),
      pixels(`${DIR}move.webp`),
      pixels(`${DIR}ice.webp`),
    ])
      .then(([data, move, ice]) => {
        this.data = data;
        const u = this.mesh.material.uniforms;
        u.uMove.value = layers(move, 120, 60, data.ages.length, 4);
        u.uIce.value = layers(ice, 180, 90, data.ages.length, 1);
      })
      .catch((e) => {
        this.loading = null;
        throw e;
      }));
  }

  /** The map below an age, and how far on to the next. */
  private span(age: number): [number, number] {
    const { ages } = this.data!;
    let k = Math.min(ages.length - 2, Math.floor(age / 5));
    while (k > 0 && ages[k] > age) k--;
    while (k < ages.length - 2 && ages[k + 1] <= age) k++;
    return [k, MathUtils.clamp((age - ages[k]) / (ages[k + 1] - ages[k]), 0, 1)];
  }

  private map(k: number): Texture | Promise<Texture> {
    const have = this.maps.get(k);
    if (have) {
      // The latest asked for goes last: the oldest are dropped first.
      this.maps.delete(k);
      this.maps.set(k, have);
      return have;
    }
    const load = fetch(`${DIR}h${k}.webp`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} h${k}`);
        return r.blob();
      })
      .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then((image) => {
        const t = new Texture(image);
        t.colorSpace = NoColorSpace;
        t.flipY = false;
        t.wrapS = RepeatWrapping;
        t.minFilter = LinearMipmapLinearFilter;
        t.needsUpdate = true;
        if (this.maps.has(k)) this.maps.set(k, t);
        return t;
      })
      .catch((e) => {
        // Asked for again only after a while: a view that waits asks every frame.
        window.setTimeout(() => this.maps.delete(k), 3000);
        throw e;
      });
    this.maps.set(k, load);
    return load;
  }

  private trim(k: number): void {
    for (const [i, t] of this.maps) {
      if (this.maps.size <= KEEP) return;
      if (i === k || i === k + 1) continue;
      this.maps.delete(i);
      if (t instanceof Texture) this.drop(t);
      else void t.then((x) => this.drop(x), () => undefined);
    }
  }

  private drop(t: Texture): void {
    t.dispose();
    (t.image as ImageBitmap).close();
  }

  /** Fetches what this age is drawn from. */
  async load(age: number): Promise<void> {
    await this.ready();
    const [k] = this.span(age);
    await Promise.all([this.map(k), this.map(k + 1), (this.compiled ??= warm(this.mesh))]);
  }

  /** Shows an age; false while its maps are still on their way (the picture then stays as it was). `ahead`: the way it is going. */
  show(age: number, ahead: number): boolean {
    if (!this.data) return false;
    const [k, s] = this.span(age);
    const [a, b] = [this.map(k), this.map(k + 1)];
    for (const n of ahead < 0 ? [k - 1, k - 2, k - 3] : ahead > 0 ? [k + 2, k + 3] : []) if (n >= 0 && n < this.data.ages.length && !this.maps.has(n)) void Promise.resolve(this.map(n)).catch(() => undefined);
    if (a instanceof Promise || b instanceof Promise) {
      for (const p of [a, b]) if (p instanceof Promise) p.catch(() => undefined);
      return false;
    }
    this.trim(k);
    const u = this.mesh.material.uniforms;
    u.uOld0.value = a;
    u.uOld1.value = b;
    u.uLayer.value = k;
    u.uS.value = s;
    this.layer = k;
    // Land plants from about 470 million years ago; forests by 385; grass and flowers fill in after.
    u.uGreen.value = 0.92 * MathUtils.smoothstep(-age, -468, -360) + 0.08 * MathUtils.smoothstep(-age, -120, -30);
    u.uTemp.value = this.climate(age)?.t ?? 25;
    return true;
  }

  get shown(): boolean {
    return this.layer >= 0;
  }

  set fade(v: number) {
    this.mesh.material.uniforms.uFade.value = v;
    this.mesh.visible = v > 0.003 && this.layer >= 0;
  }

  /** Where a place of today lay, between the maps (°). */
  where(id: string, age: number): [number, number] | null {
    const list = this.data?.places[id];
    if (!list) return null;
    const [k, s] = this.span(age);
    const [a, b] = [list[k], list[k + 1]];
    if (!a || !b) return a && s < 0.5 ? a : null;
    const v = (p: [number, number]) => {
      const [la, lo] = p.map(MathUtils.degToRad);
      return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    };
    const [p, q] = [v(a), v(b)];
    const m = p.map((x, i) => x + (q[i] - x) * s);
    return [MathUtils.radToDeg(Math.atan2(m[2], Math.hypot(m[0], m[1]))), MathUtils.radToDeg(Math.atan2(m[1], m[0]))];
  }

  /** Mean temperature and CO₂ of that age with their likely range; null before the record begins. */
  climate(age: number): { t: number; tLow: number; tHigh: number; co2: number; co2Low: number; co2High: number } | null {
    const c = this.data?.climate;
    if (!c || age > c[c.length - 1][1]) return null;
    const mid = (r: (typeof c)[number]) => (r[0] + r[1]) / 2;
    // The last few thousand years against the ice ages before them: today is today.
    let i = c.findIndex((r) => mid(r) >= age);
    if (i < 0) i = c.length - 1;
    const [a, b] = [c[Math.max(0, i - 1)], c[i]];
    const k = a === b ? 0 : MathUtils.clamp((age - mid(a)) / (mid(b) - mid(a)), 0, 1);
    const at = (j: number) => a[j] + (b[j] - a[j]) * k;
    return { tLow: at(2), t: at(3), tHigh: at(4), co2Low: at(5), co2: at(6), co2High: at(7) };
  }

  /** Length of the day (h) and distance of the Moon (km) then. */
  sky(age: number): { day: number; moon: number } {
    const m = this.data!.moon;
    const i = Math.min(m.length - 2, Math.max(0, Math.floor(age / 10)));
    const k = MathUtils.clamp((age - m[i][0]) / (m[i + 1][0] - m[i][0]), 0, 1);
    return { day: m[i][1] + (m[i + 1][1] - m[i][1]) * k, moon: m[i][2] + (m[i + 1][2] - m[i][2]) * k };
  }
}
