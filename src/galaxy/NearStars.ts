import { Color, Matrix4, Vector3, type BufferGeometry, type Camera, type PerspectiveCamera, type Points, type ShaderMaterial } from 'three';
import { blackbodyLinear, saturate } from '../utils/color';
import { equatorialToScene, sceneToEquatorial } from '../physics/frames';
import { bvToKelvin } from '../surface/astro';
import { GAIA_STRIDE } from '../surface/FaintStars';
import type { GalaxyModel } from './GalaxyModel';
import { makePoints } from './GalaxyModel';

/**
 * The Sun's neighbourhood star by star: every catalogue star with a measured distance, placed in 3-D
 * round the Sun — the bright ones from Hipparcos (HYG, stars-3d.bin) and the faint ones from Gaia DR3
 * parallaxes (the same gaia-*.bin files the surface sky uses, so nothing is fetched twice). Sizes
 * follow each star's true luminosity, colours its temperature. About a million points within a few
 * thousand light years; off by default (N), loaded the first time it is turned on.
 */

const MAS_TO_PC = 1000;
/** The layer's point brightness, and the backdrop's share of it (layer off). */
const LAYER_BRIGHTNESS = 1.4;
const BACKDROP_GAIN = 0.7;
const BACKDROP_EXPOSURE = 40;
/** Points fade out within this distance of the camera (makePoints nearFade, pc). */
const NEAR_FADE_PC = 0.05;

/** A star point's physical size from its luminosity (pc): the Sun 0.012; giants larger, dwarfs smaller. */
function pointSize(absMag: number): number {
  return Math.min(0.3, Math.max(0.004, 0.012 * Math.pow(10, -0.2 * (absMag - 4.8))));
}
/** Gaia parallaxes past this distance are too uncertain to place a star (pc). */
const MAX_PC = 4000;

/** Main-sequence absolute V by B − V (rough, for telling dwarfs from giants). */
const MAIN_SEQ: readonly (readonly [number, number])[] = [
  [-0.3, -4], [0, 0.6], [0.3, 2.7], [0.6, 4.4], [0.8, 5.9], [1.0, 6.7], [1.2, 7.5], [1.4, 9.0], [1.6, 11.5],
];

function mainSeqMag(bv: number): number {
  if (bv <= MAIN_SEQ[0][0]) return MAIN_SEQ[0][1];
  for (let i = 1; i < MAIN_SEQ.length; i++) {
    const [b1, m1] = MAIN_SEQ[i];
    const [b0, m0] = MAIN_SEQ[i - 1];
    if (bv <= b1) return m0 + ((bv - b0) / (b1 - b0)) * (m1 - m0);
  }
  return MAIN_SEQ[MAIN_SEQ.length - 1][1];
}

/** Stars without a name: how many there are, and the nearest of them. */
export interface UnnamedStars {
  total: number;
  nearest: number[];
}
export type UnnamedType = 'all' | 'supergiant' | 'giant' | 'main' | 'red';
/** As many of a type as a list is any use for; the map has them all. */
const UNNAMED_MOST = 1000;

export type StarLum = 'dwarf' | 'giant' | 'supergiant' | 'white';

/** Standard B − V upper edges of the spectral classes (main sequence). */
const CLASS_BV: readonly (readonly [string, number])[] = [
  ['O', -0.3], ['B', -0.02], ['A', 0.3], ['F', 0.58], ['G', 0.81], ['K', 1.4],
];

/**
 * A star's spectral letter and luminosity class. The catalogue's spectral type wins where it gives
 * them (MK class: Ia/Ib supergiant, II/III giant, IV/V dwarf, D… white dwarf); otherwise the letter
 * comes from B − V and the class from how far the star sits off the main sequence.
 */
export function starClass(absMag: number, bv: number, spect = ''): { cls: string; lum: StarLum } {
  const sp = /^(D|[OBAFGKM])(\d(?:\.\d)?)?\s*(Iab|Ia|Ib|III|II|IV|V|I)?/.exec(spect.trim());
  if (sp?.[1] === 'D') return { cls: 'D', lum: 'white' };
  let cls = 'M';
  for (const [c, edge] of CLASS_BV) {
    if (bv < edge) {
      cls = c;
      break;
    }
  }
  // Trust the catalogue letter only with a luminosity class (HYG has odd entries like "M1: comp").
  if (sp?.[3]) cls = sp[1];
  const mk = sp?.[3];
  if (mk) {
    const lum: StarLum = mk.startsWith('I') && !/^I[IV]/.test(mk) ? 'supergiant' : mk === 'II' || mk === 'III' ? 'giant' : 'dwarf';
    return { cls, lum };
  }
  const ms = mainSeqMag(bv);
  // White dwarfs are M ≳ 10; a hot star only a little under the main sequence is more likely a subdwarf
  // or a bad parallax.
  const lum: StarLum = absMag > Math.max(10, ms + 4) && bv < 0.6 ? 'white' : absMag < -5 ? 'supergiant' : absMag < ms - 2.5 ? 'giant' : 'dwarf';
  return { cls, lum };
}

/** Bolometric correction BC_V for an effective temperature (Flower 1996, as corrected by Torres 2010). */
export function bolometricCorrection(tempK: number): number {
  const t = Math.log10(Math.min(Math.max(tempK, 2400), 50_000));
  if (t < 3.7) return -0.190537291496456e5 + 0.155144866764412e5 * t - 0.421278819301717e4 * t ** 2 + 0.381476328422343e3 * t ** 3;
  if (t < 3.9)
    return -0.370510203809015e5 + 0.385672629965804e5 * t - 0.150651486316025e5 * t ** 2 + 0.261724637119416e4 * t ** 3 - 0.170623810323864e3 * t ** 4;
  return (
    -0.118115450538963e6 +
    0.137145973583929e6 * t -
    0.636233812100225e5 * t ** 2 +
    0.147412923562646e5 * t ** 3 -
    0.170587278406872e4 * t ** 4 +
    0.78873172180499e2 * t ** 5
  );
}

/**
 * A catalogue star's physical make-up from its absolute magnitude and colour: temperature from B − V,
 * luminosity from M_V and the bolometric correction (M_bol,☉ = 4.74), radius from Stefan–Boltzmann
 * (R ∝ √L / T², T☉ = 5772 K), mass from the mass–luminosity relation (main sequence, L ∝ M^3.5),
 * a typical value for giants and white dwarfs. Estimates: good to tens of per cent.
 */
export function starPhysics(absMag: number, bv: number, lum: StarLum): { tempK: number; lumSun: number; radiusSun: number; massSun: number } {
  const tempK = bvToKelvin(bv);
  const lumSun = Math.pow(10, -0.4 * (absMag + bolometricCorrection(tempK) - 4.74));
  const radiusSun = Math.sqrt(lumSun) / (tempK / 5772) ** 2;
  const massSun =
    lum === 'white' ? 0.6 : lum === 'giant' ? Math.min(8, Math.max(1, lumSun ** 0.25 / 2.5)) : lum === 'supergiant' ? Math.min(40, Math.max(8, lumSun ** 0.4 / 12)) : Math.min(60, Math.max(0.08, lumSun ** (1 / 3.5)));
  return { tempK, lumSun, radiusSun, massSun };
}

/** Catalogue names of a Hipparcos (HYG) star, from the sky view's stars.json. */
export interface StarName {
  name: string;
  designation: string;
  hip: number;
  spect: string;
  con: string;
}

export interface NearStar {
  position: Vector3;
  distPc: number;
  absMag: number;
  /** Apparent V from the Earth. */
  vmag: number;
  bv: number;
  gaia: boolean;
  names?: StarName;
}

export class NearStars {
  on = false;
  count = 0;
  private loading: Promise<void> | null = null;
  private readonly names: string[] = [];
  /** Per star, for picking and the card: scene position (pc), absolute V, B − V, source (0 Hipparcos, 1 Gaia). */
  private pos = new Float32Array(0);
  private absMag = new Float32Array(0);
  private bv = new Float32Array(0);
  private src = new Uint8Array(0);
  /** Star index → its catalogue names (named or designated Hipparcos stars). */
  private readonly starNames = new Map<number, StarName>();
  private data: Promise<void> | null = null;
  private readonly m = new Matrix4();

  constructor(private readonly model: GalaxyModel) {}

  setOn(on: boolean): Promise<void> {
    this.on = on;
    this.apply();
    if (!on) return Promise.resolve();
    return this.ensureShown();
  }

  /** Load the stars and build their points (once), whether the layer or the backdrop asked first. */
  private ensureShown(): Promise<void> {
    this.loading ??= this.ready().then(() => this.addPoints());
    return this.loading;
  }

  /**
   * Near the Sun the same stars are the backdrop even with the layer off: the painted sky is too coarse
   * at narrow fields of view, so behind a nearby nebula (the Horsehead) it showed as plain black.
   * `k` (0–1) is how much of the backdrop the camera's place calls for; dimmer than the layer, and
   * neither clickable nor built into bodies (those follow `on`).
   */
  private backdrop = 0;
  setBackdrop(k: number): void {
    if (k > 0.01 && !this.loading) void this.ensureShown();
    if (Math.abs(k - this.backdrop) < 0.01 && !(k === 0 && this.backdrop !== 0)) return;
    this.backdrop = k;
    this.apply();
  }

  /** Fetch and decode the stars (once) without showing them: the lists and the random pick need them. */
  ready(): Promise<void> {
    this.data ??= this.load();
    return this.data;
  }

  private pending: { pos: number[]; col: number[]; size: number[] } | null = null;

  private addPoints(): void {
    const p = this.pending;
    if (p) {
      const pts = makePoints(p.pos, p.col, p.size, { brightness: LAYER_BRIGHTNESS, nearFade: NEAR_FADE_PC, minPx: 0, maxPx: 12 });
      this.model.addPoints(pts, 'galaxy-near-stars');
      this.names.push('galaxy-near-stars');
      this.pending = null;
    }
    this.apply();
  }

  private apply(): void {
    for (const n of this.names) {
      const o = this.model.group.getObjectByName(n) as Points<BufferGeometry, ShaderMaterial> | undefined;
      if (!o) continue;
      o.visible = this.on || this.backdrop > 0.01;
      o.material.uniforms.uBrightness.value = this.on ? LAYER_BRIGHTNESS : LAYER_BRIGHTNESS * BACKDROP_GAIN * this.backdrop;
      // The backdrop as a long exposure would show it: the field down to ~12th magnitude, as in the
      // telescope pictures of the nebulae in front of it (true brightness would leave it black).
      o.material.uniforms.uExposure.value = this.on ? 0 : BACKDROP_EXPOSURE;
    }
  }

  private async load(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}data/stars/`;
    const [hyg, a, b, sky, meta] = await Promise.all(
      ['stars-3d.bin', 'gaia-a.bin', 'gaia-b.bin', 'stars.bin', 'stars.json'].map((f) =>
        fetch(base + f)
          .then((r) => (r.ok ? r.arrayBuffer() : new ArrayBuffer(0)))
          .catch(() => new ArrayBuffer(0)),
      ),
    );
    const pos: number[] = [];
    const col: number[] = [];
    const size: number[] = [];
    const absMags: number[] = [];
    const bvs: number[] = [];
    const srcs: number[] = [];
    let source = 0;
    const c = new Color();
    const v = new Vector3();
    const push = (x: number, y: number, z: number, absMag: number, bv: number) => {
      // J2000 equatorial → scene (the frame helper works on directions).
      const r = Math.hypot(x, y, z);
      if (!(r > 0)) return;
      const ra = (Math.atan2(y, x) * 180) / Math.PI;
      const dec = (Math.asin(z / r) * 180) / Math.PI;
      equatorialToScene(ra, dec, v).multiplyScalar(r);
      pos.push(v.x, v.y, v.z);
      absMags.push(absMag);
      bvs.push(bv);
      srcs.push(source);
      blackbodyLinear(bvToKelvin(bv), c);
      saturate(c, 0.85);
      col.push(c.r, c.g, c.b);
      size.push(pointSize(absMag));
    };
    const h = new Float32Array(hyg);
    // stars-3d.bin is stars.bin's rows that have a distance, in the same order (scripts/build-stars.mjs):
    // walk both to hand each named star its 3-D index.
    const named = this.matchNames(h, new Float32Array(sky), meta);
    // A few milliseconds at a time: in one go these stars hold up a flight for a quarter of a second.
    let since = performance.now();
    const breathe = async () => {
      if (performance.now() - since < 5) return;
      await new Promise((ok) => setTimeout(ok, 0));
      since = performance.now();
    };
    for (let i = 0; i + 4 < h.length; i += 5) {
      if (i % 2000 === 0) await breathe();
      const nm = named.get(i / 5);
      if (nm) this.starNames.set(pos.length / 3, nm);
      push(h[i], h[i + 1], h[i + 2], h[i + 3], h[i + 4]);
    }
    source = 1;
    for (const buf of [a, b]) {
      const dv = new DataView(buf);
      const n = buf.byteLength / GAIA_STRIDE;
      for (let i = 0; i < n; i++) {
        if (i % 400 === 0) await breathe();
        const o = i * GAIA_STRIDE;
        const plx = dv.getUint16(o + 8, true) / 100;
        if (!(plx > 0)) continue;
        const d = MAS_TO_PC / plx;
        if (d > MAX_PC) continue;
        const ux = dv.getInt16(o, true) / 32767;
        const uy = dv.getInt16(o + 2, true) / 32767;
        const uz = dv.getInt16(o + 4, true) / 32767;
        const l = Math.hypot(ux, uy, uz) || 1;
        const g = dv.getUint8(o + 6) / 20 + 6;
        const raw = dv.getInt8(o + 7);
        const xc = raw === -128 ? 0.8 : raw / 40;
        const V = g + 0.0176 + 0.00686 * xc + 0.1732 * xc * xc;
        push((ux / l) * d, (uy / l) * d, (uz / l) * d, V - 5 * Math.log10(d / 10), Math.max(-0.4, Math.min(2.2, (xc - 0.05) / 1.25)));
      }
    }
    this.count = pos.length / 3;
    this.pos = Float32Array.from(pos);
    this.absMag = Float32Array.from(absMags);
    this.bv = Float32Array.from(bvs);
    this.src = Uint8Array.from(srcs);
    this.pending = { pos, col, size };
  }

  /** Row of stars-3d.bin → names, matched by position against stars.bin + stars.json. */
  private matchNames(h: Float32Array, sky: Float32Array, metaBuf: ArrayBuffer): Map<number, StarName> {
    const out = new Map<number, StarName>();
    let meta: (string | number)[][];
    try {
      meta = (JSON.parse(new TextDecoder().decode(metaBuf)) as { meta: (string | number)[][] }).meta;
    } catch {
      return out;
    }
    const rows = h.length / 5;
    let k = 0;
    for (const m of meta) {
      const [i, name, designation, hip, distPc, spect, con] = m as [number, string, string, number, number, string, string];
      if (!(distPc > 0) || !(name || designation || hip)) continue;
      const ra = sky[i * 6];
      const dec = sky[i * 6 + 1];
      const x = Math.cos(dec) * Math.cos(ra);
      const y = Math.cos(dec) * Math.sin(ra);
      const z = Math.sin(dec);
      // Same order in both files: look a little ahead of the last match.
      for (let j = k; j < Math.min(rows, k + 3000); j++) {
        const hx = h[j * 5];
        const hy = h[j * 5 + 1];
        const hz = h[j * 5 + 2];
        const r = Math.hypot(hx, hy, hz);
        if (Math.abs(r - distPc) > 0.006 + distPc * 1e-5) continue;
        if ((hx * x + hy * y + hz * z) / r < 0.99999) continue;
        out.set(j, { name, designation, hip, spect, con });
        k = j + 1;
        break;
      }
    }
    return out;
  }

  /** Places (pc), absolute magnitudes and colours of all of them, for a view that draws them its own way. */
  get table(): { pos: Float32Array; absMag: Float32Array; bv: Float32Array } {
    return { pos: this.pos, absMag: this.absMag, bv: this.bv };
  }

  /** Stars loaded (the lists and the random pick work once this is true). */
  get loaded(): boolean {
    return this.count > 0;
  }

  /** The `n` stars with the lowest `score` among those `keep` accepts (a single pass, small n). */
  best(n: number, score: (i: number) => number, keep: (i: number) => boolean = () => true): number[] {
    const idx: number[] = [];
    const val: number[] = [];
    for (let i = 0; i < this.count; i++) {
      const v = score(i);
      if (idx.length === n && v >= val[n - 1]) continue;
      if (!keep(i)) continue;
      let j = idx.length === n ? n - 1 : idx.length;
      while (j > 0 && val[j - 1] > v) {
        idx[j] = idx[j - 1];
        val[j] = val[j - 1];
        j--;
      }
      idx[j] = i;
      val[j] = v;
    }
    return idx;
  }

  /** Every star with a catalogue name, by index. */
  named(): number[] {
    return [...this.starNames.keys()];
  }

  /** The stars without a name in the catalogue, by type; null until `sortUnnamed` is done. */
  unnamed: Record<UnnamedType, UnnamedStars> | null = null;
  private sorting: Promise<void> | null = null;

  /** Goes through them all once, some at a time so that no frame waits. */
  sortUnnamed(): Promise<void> {
    return (this.sorting ??= (async () => {
      await this.ready();
      const make = (): UnnamedStars & { reach: number } => ({ total: 0, nearest: [], reach: Infinity });
      const out = { all: make(), supergiant: make(), giant: make(), main: make(), red: make() };
      const byDist = (x: number, y: number) => this.distOf(x) - this.distOf(y);
      const trim = (l: UnnamedStars & { reach: number }) => {
        l.nearest.sort(byDist).splice(UNNAMED_MOST);
        if (l.nearest.length === UNNAMED_MOST) l.reach = this.distOf(l.nearest[UNNAMED_MOST - 1]);
      };
      const add = (l: UnnamedStars & { reach: number }, i: number, d: number) => {
        l.total++;
        if (d >= l.reach) return;
        l.nearest.push(i);
        if (l.nearest.length >= UNNAMED_MOST * 4) trim(l);
      };
      for (let i = 0; i < this.absMag.length; i++) {
        if (i % 20_000 === 19_999) await new Promise((ok) => setTimeout(ok));
        if (this.starNames.has(i)) continue;
        const d = this.distOf(i);
        add(out.all, i, d);
        const { cls, lum } = starClass(this.absMag[i], this.bv[i]);
        if (lum === 'supergiant' || lum === 'giant') add(out[lum], i, d);
        // A "red dwarf" brighter than any is a star of odd measurements: in no list.
        else if (lum === 'dwarf' && (cls !== 'M' || this.absMag[i] >= 7)) add(cls === 'M' ? out.red : out.main, i, d);
      }
      for (const l of Object.values(out)) trim(l);
      this.unnamed = out;
    })());
  }

  /** Distance from the Sun (pc), absolute V, B − V and apparent V of star i, for list scores. */
  distOf(i: number): number {
    return Math.hypot(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
  }
  absMagOf(i: number): number {
    return this.absMag[i];
  }
  bvOf(i: number): number {
    return this.bv[i];
  }
  /** J2000 position on the sky of star i (degrees). */
  equatorial(i: number): { ra: number; dec: number } {
    return sceneToEquatorial(new Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]));
  }
  spectOf(i: number): string {
    return this.starNames.get(i)?.spect ?? '';
  }
  vmagOf(i: number): number {
    return this.absMag[i] + 5 * Math.log10(Math.max(this.distOf(i), 1e-3) / 10);
  }

  /** Stars within `r` pc of a point, nearest first (at most `max`). */
  within(p: Vector3, r: number, max: number): { i: number; d: number }[] {
    const out: { i: number; d: number }[] = [];
    const r2 = r * r;
    const a = this.pos;
    for (let i = 0; i < this.count; i++) {
      const dx = a[i * 3] - p.x;
      if (dx > r || dx < -r) continue;
      const dy = a[i * 3 + 1] - p.y;
      if (dy > r || dy < -r) continue;
      const dz = a[i * 3 + 2] - p.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2) out.push({ i, d: Math.sqrt(d2) });
    }
    out.sort((x, y) => x.d - y.d);
    return out.slice(0, max);
  }

  /** The star standing at a place known to about a hundredth of a parsec, the one of that brightness first (−1: none). */
  at(p: Vector3, vmag: number): number {
    let best = -1;
    let off = Infinity;
    for (const { i } of this.within(p, 0.02 + p.length() * 0.003, 40)) {
      const e = Math.abs(this.vmagOf(i) - vmag);
      if (e < off) [best, off] = [i, e];
    }
    return best;
  }

  /** A random star (−1 before loading). */
  random(skip: (i: number) => boolean = () => false): number {
    if (!this.count) return -1;
    for (let k = 0; k < 50; k++) {
      const i = Math.floor(Math.random() * this.count);
      if (!skip(i)) return i;
    }
    return -1;
  }

  /**
   * The star under a click (CSS px), or -1: of the points within `radius` px of it, the one that
   * looks brightest from the camera. Runs only on a click, so a plain pass over every star is fine.
   */
  pick(camera: Camera, x: number, y: number, w: number, h: number, radius = 10): number {
    if (!this.on || !this.count) return -1;
    const e = this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const r2 = radius * radius;
    const p = this.pos;
    // CSS px per unit at distance 1 (the points' uScale, in CSS rather than device px).
    const fov = (camera as PerspectiveCamera).fov ?? 50;
    const focal = h / (2 * Math.tan(((fov * Math.PI) / 180) / 2));
    let best = -1;
    let bestFlux = -Infinity;
    for (let i = 0; i < this.count; i++) {
      const px = p[i * 3];
      const py = p[i * 3 + 1];
      const pz = p[i * 3 + 2];
      const cw = e[3] * px + e[7] * py + e[11] * pz + e[15];
      if (cw <= 0) continue;
      const sx = ((e[0] * px + e[4] * py + e[8] * pz + e[12]) / cw + 1) * 0.5 * w;
      const sy = (1 - (e[1] * px + e[5] * py + e[9] * pz + e[13]) / cw) * 0.5 * h;
      const dx = sx - x;
      const dy = sy - y;
      if (dx * dx + dy * dy > r2) continue;
      const d2 = (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2;
      // Only points that are really drawn: not the ones next to the camera (faded out, shown as
      // bodies) and not those under half a pixel (a quarter of their brightness or less).
      if (d2 < NEAR_FADE_PC * NEAR_FADE_PC) continue;
      if ((pointSize(this.absMag[i]) * focal) / Math.sqrt(d2) < 0.5) continue;
      // log flux: −0.4 M − log10 d² (the points' own brightness rule).
      const flux = -0.4 * this.absMag[i] - Math.log10(Math.max(d2, 1e-12));
      if (flux > bestFlux) {
        bestFlux = flux;
        best = i;
      }
    }
    return best;
  }

  /** A star's data for the card: a fresh position vector (the camera may follow it). */
  star(i: number): NearStar {
    const position = new Vector3(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
    return {
      position,
      distPc: position.length(),
      absMag: this.absMag[i],
      vmag: this.vmagOf(i),
      bv: this.bv[i],
      gaia: this.src[i] === 1,
      names: this.starNames.get(i),
    };
  }
}
