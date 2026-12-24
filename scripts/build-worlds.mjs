/**
 * The ground round a landing site as seen by someone standing there, from the windows fetched by
 * scripts/fetch-worlds.mjs. Two maps for each site, both by compass direction (across, from north through
 * east) and the logarithm of the distance (down, near to far), so that detail is the same at every range:
 *
 *   public/data/worlds/<site>.bin    heights, Deflate over the residuals of a plane predictor (16 bits, low bytes then high):
 *                                    slope t = (height − height here − the globe's curving away) / distance
 *   public/data/worlds/<site>.webp   the ground's own shade, from the orthophotos and the global map
 *
 * Added, not measured (the card says so): rocks, small craters and unevenness finer than the photographs
 * show, within a few hundred metres, scattered by the sizes counted at such places.
 *
 *   node scripts/build-worlds.mjs [site …]
 */
import fs from 'node:fs';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { SITES } from './fetch-worlds.mjs';

const SRC = 'assets-src/worlds';
const OUT = 'public/data/worlds';
fs.mkdirSync(OUT, { recursive: true });
/** Also in src/surface/Terrain.ts. */
export const W = 4096, H = 2048, D0 = 0.8, D1 = 160000, STEP = 1 / 32768;
const PW = 8192, PH = 2048;
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const RADIUS = { moon: 1737400, mars: 3396190 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function load(site, name) {
  const f = `${SRC}/${site}_${name}`;
  if (!fs.existsSync(`${f}.json`)) return null;
  const m = JSON.parse(fs.readFileSync(`${f}.json`, 'utf8'));
  const b = fs.readFileSync(`${f}.f32`);
  const l = { ...m, data: new Float32Array(b.buffer, b.byteOffset, b.length / 4) };
  if (m.fix !== 1) for (let i = 0; i < l.data.length; i++) l.data[i] *= m.fix;
  // How far each spot is from the window's edge or a gap, in blocks: a finer layer fades in over it.
  const B = 16, bw = Math.ceil(l.w / B), bh = Math.ceil(l.h / B);
  const dist = new Float32Array(bw * bh).fill(1e6);
  for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (l.data[y * l.w + x] !== l.data[y * l.w + x]) dist[Math.floor(y / B) * bw + Math.floor(x / B)] = 0;
  const pass = (y, x, ...n) => {
    let d = dist[y * bw + x];
    for (const [dy, dx, c] of n) { const [yy, xx] = [y + dy, x + dx]; d = Math.min(d, (yy < 0 || xx < 0 || yy >= bh || xx >= bw ? 0 : dist[yy * bw + xx]) + c); }
    dist[y * bw + x] = d;
  };
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) pass(y, x, [0, -1, 1], [-1, 0, 1], [-1, -1, 1.41], [-1, 1, 1.41]);
  for (let y = bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--) pass(y, x, [0, 1, 1], [1, 0, 1], [1, 1, 1.41], [1, -1, 1.41]);
  return { ...l, B, bw, bh, dist, fade: Math.min(24, Math.min(bw, bh) / 5), shift: 0, gain: 1 };
}

/** Pixel of a layer for a latitude and longitude. */
function pixel(l, lat, lon, out) {
  const g = l.grid;
  let x, y;
  if (g.kind === 'deg') {
    x = (lon - g.lon0) * g.ppd;
    y = (g.lat0 - lat) * g.ppd;
  } else {
    let d = lon - g.lon0;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    x = (g.R * d * RAD * g.k - g.tx) / g.res;
    y = (g.ty - g.R * lat * RAD) / g.res;
  }
  out[0] = (x - l.x) / l.step - 0.5;
  out[1] = (y - l.y) / l.step - 0.5;
}

function weight(l, x, y) {
  const fx = clamp(x / l.B - 0.5, 0, l.bw - 1.001), fy = clamp(y / l.B - 0.5, 0, l.bh - 1.001);
  if (x < 2 || y < 2 || x > l.w - 4 || y > l.h - 4) return 0;
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - ix, fy - iy];
  const at = (a, b) => l.dist[b * l.bw + a];
  const d = (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
  return smooth(1.6, l.fade, d);
}

const spline = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
/** Smooth (cubic B-spline) value; NaN next to a gap. */
function cubic(l, x, y) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  if (ix < 1 || iy < 1 || ix > l.w - 3 || iy > l.h - 3) return NaN;
  const [a, b] = [spline(x - ix), spline(y - iy)];
  let s = 0;
  for (let j = 0; j < 4; j++) { const o = (iy + j - 1) * l.w + ix - 1; s += b[j] * (a[0] * l.data[o] + a[1] * l.data[o + 1] + a[2] * l.data[o + 2] + a[3] * l.data[o + 3]); }
  return s;
}

const px = [0, 0];
/** Coarse to fine: each layer over the ones before it where it has data. */
function compose(layers, lat, lon) {
  let h = NaN;
  for (const l of layers) {
    pixel(l, lat, lon, px);
    const w = weight(l, px[0], px[1]);
    if (w <= 0 && h === h) continue;
    const v = cubic(l, px[0], px[1]) * l.gain + l.shift;
    if (v !== v) continue;
    h = h === h ? h + (v - h) * w : v;
  }
  return h;
}

/** Point at a bearing (rad) and distance (m) from the site. */
function away(site, R, az, d) {
  const [p, l, c] = [site.lat * RAD, site.lon * RAD, d / R];
  const lat = Math.asin(Math.sin(p) * Math.cos(c) + Math.cos(p) * Math.sin(c) * Math.cos(az));
  const lon = l + Math.atan2(Math.sin(az) * Math.sin(c) * Math.cos(p), Math.cos(c) - Math.sin(p) * Math.sin(lat));
  return [lat / RAD, lon / RAD];
}

const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];

/** Each finer layer brought to the level (or the brightness) of those under it. */
function match(layers, site, R, ratio) {
  const rnd = random(5);
  for (let i = 1; i < layers.length; i++) {
    const l = layers[i];
    const res = (l.grid.kind === 'deg' ? (R * RAD) / l.grid.ppd : l.grid.res) * l.step;
    const reach = (Math.min(l.w, l.h) / 2) * res * 0.8;
    const diff = [];
    for (let k = 0; k < 6000; k++) {
      const [la, lo] = away(site, R, rnd() * TAU, reach * Math.sqrt(rnd()));
      pixel(l, la, lo, px);
      if (weight(l, px[0], px[1]) < 0.5) continue;
      const v = cubic(l, px[0], px[1]);
      const u = compose(layers.slice(0, i), la, lo);
      if (v === v && u === u) diff.push(ratio ? u / Math.max(v, 1e-6) : u - v);
    }
    if (diff.length < 50) console.log('  layer', i, 'little overlap', diff.length);
    if (ratio) l.gain = median(diff) || 1;
    else l.shift = median(diff) || 0;
  }
}

// Value noise with a period-free hash.
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  let [u, v] = [x - ix, y - iy];
  u = u * u * u * (u * (u * 6 - 15) + 10);
  v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v - 0.5;
}

/** Rocks and little craters: sizes by a power law, as counted on the ground; no smaller than the map can hold. */
function scatter(world, seed, add, rock) {
  const rnd = random(seed);
  const LOG = Math.log(D1 / D0);
  const rowOf = (d) => (Math.log(d / D0) / LOG) * H - 0.5;
  const each = (x, y, r, put) => {
    const D = Math.hypot(x, y);
    if (D < r * 1.3 + D0) return;
    const az = Math.atan2(x, y), half = Math.asin(Math.min(1, r / D));
    const [r0, r1] = [Math.max(0, Math.floor(rowOf(D - r))), Math.min(H - 1, Math.ceil(rowOf(D + r)))];
    const [c0, c1] = [Math.floor(((az - half) / TAU) * W), Math.ceil(((az + half) / TAU) * W)];
    for (let j = r0; j <= r1; j++) {
      const d = D0 * Math.exp(((j + 0.5) / H) * LOG);
      for (let c = c0; c <= c1; c++) {
        const a = ((c + 0.5) / W) * TAU;
        put(j * W + (((c % W) + W) % W), d * Math.sin(a) - x, d * Math.cos(a) - y, d);
      }
    }
  };
  /** `per`: objects over 1 m across per m²; sizes between, and the smallest angle worth drawing. */
  const spread = (per, min, max, angle, far, one) => {
    let D = 2.2;
    while (D < far) {
      const next = Math.min(far, D * 1.12);
      const smin = Math.max(min, angle * D);
      if (smin >= max) break;
      const mean = Math.PI * (next * next - D * D) * per * (smin ** -2 - max ** -2);
      const n = Math.floor(mean + rnd());
      for (let k = 0; k < n; k++) {
        const s = (smin ** -2 - rnd() * (smin ** -2 - max ** -2)) ** -0.5;
        const d = Math.sqrt(D * D + rnd() * (next * next - D * D)), a = rnd() * TAU;
        if (s > d * 0.12) continue;
        one(d * Math.sin(a), d * Math.cos(a), s, 1 - smooth(far * 0.6, far, d));
      }
      D = next;
    }
  };
  const moon = world === 'moon';
  spread(moon ? 0.011 : 0.0009, 0.35, moon ? 14 : 5, 0.006, 700, (x, y, D, f) => {
    const R = D / 2, depth = D * 0.17 * (0.12 + 0.88 * rnd() ** 2) * f;
    each(x, y, R * 2.2, (i, dx, dy) => {
      const r = Math.hypot(dx, dy) / R;
      add[i] += r < 1 ? depth * (r * r - 1) + depth * 0.2 * r ** 4 : depth * 0.2 * Math.max(0, 1 - (r - 1) / 1.2) ** 3;
    });
  });
  spread(moon ? 0.0005 : 0.0016, 0.05, moon ? 1.3 : 1.1, 0.0022, 500, (x, y, s, f) => {
    // A convex block: the lowest of some tilted planes; the top flatter than the sides.
    const n = 9, planes = [];
    const tall = s * (0.22 + 0.3 * rnd()) * f, turn = rnd() * TAU, wide = 0.6 + 0.4 * rnd();
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * TAU + (rnd() - 0.5) * 0.7;
      const steep = 1.6 + 3.2 * rnd() ** 1.5, reach = s * 0.5 * (Math.abs(Math.cos(a - turn)) * (1 - wide) + wide) * (0.8 + 0.2 * rnd());
      planes.push([Math.sin(a) * steep, Math.cos(a) * steep, reach * steep]);
    }
    planes.push([(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, tall], [(rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.1, tall * 1.12]);
    const shade = 0.75 + 0.4 * rnd();
    each(x, y, s * 0.6, (i, dx, dy, d) => {
      let z = tall * 1.2;
      for (const [a, b, c] of planes) z = Math.min(z, c - a * dx - b * dy);
      if (z <= 0) return;
      z += noise(dx / (s * 0.12) + x * 7, dy / (s * 0.12) + y * 7) * s * 0.03;
      if (z > rock.z[i]) { rock.z[i] = z; rock.shade[i] = shade; }
    });
  });
}

async function build(id) {
  const t0 = Date.now();
  const site = SITES[id];
  const R = RADIUS[site.world];
  const heights = ['far', 'mid', 'near'].map((n) => load(id, n)).filter(Boolean);
  match(heights, site, R, false);
  const LOG = Math.log(D1 / D0);
  let h0 = 0;
  for (let k = 0; k < 16; k++) h0 += compose(heights, ...away(site, R, (k / 16) * TAU, 2)) / 16;

  const add = new Float32Array(W * H);
  const rock = { z: new Float32Array(W * H), shade: new Float32Array(W * H) };
  scatter(site.world, [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7), add, rock);

  const t = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const d = D0 * Math.exp(((j + 0.5) / H) * LOG);
    const drop = R - R * Math.cos(d / R);
    const uneven = [[0.35, 0.013], [1.1, 0.028], [3.7, 0.05]].map(([l, a]) => [l, a * (1 - smooth(l * 40, l * 90, d)) * smooth(0, 3, d)]).filter((n) => n[1] > 0);
    for (let c = 0; c < W; c++) {
      const az = ((c + 0.5) / W) * TAU;
      const i = j * W + c;
      const [la, lo] = away(site, R, az, d);
      let h = compose(heights, la, lo) - h0;
      const [x, y] = [d * Math.sin(az), d * Math.cos(az)];
      for (const [l, a] of uneven) h += a * noise(x / l + 100, y / l + 100);
      h += add[i] + rock.z[i];
      // Farther than the drop is felt, the globe curves down; what stands there is lowered with it.
      t[i] = (h * Math.cos(d / R) - drop) / d;
    }
  }
  // Plane predictor from the left, the row above and the corner; the residual's low and high bytes apart.
  const q = Int32Array.from(t, (v) => Math.round(clamp(v / STEP, -32767, 32767)));
  const raw = Buffer.alloc(W * H * 2);
  for (let j = 0; j < H; j++) for (let c = 0; c < W; c++) {
    const i = j * W + c;
    const a = c ? q[i - 1] : 0, b = j ? q[i - W] : 0, e = c && j ? q[i - W - 1] : 0;
    const p = j === 0 ? a : c === 0 ? b : a + b - e;
    const z = (q[i] - p) << 16 >> 16;
    const u = ((z << 1) ^ (z >> 31)) & 0xffff;
    raw[i] = u & 255;
    raw[W * H + i] = u >> 8;
  }
  const packed = deflateSync(raw, { level: 9 });
  fs.writeFileSync(`${OUT}/${id}.bin`, packed);

  // The ground's own shade.
  const map = await sharp(site.world === 'moon' ? 'public/textures/moon/8k_moon.webp' : 'public/textures/mars/8k_mars.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [mw, mh] = [map.info.width, map.info.height];
  const lin = (v) => (v / 255) ** 2.2;
  const globe = (la, lo, out) => {
    const x = (((lo + 180) / 360) % 1) * mw - 0.5, y = clamp(((90 - la) / 180) * mh - 0.5, 0, mh - 1.01);
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    for (let k = 0; k < 3; k++) {
      const v = (a, b) => lin(map.data[((iy + b) * mw + (((ix + a) % mw) + mw) % mw) * 3 + k]);
      out[k] = (v(0, 0) * (1 - x + ix) + v(1, 0) * (x - ix)) * (1 - y + iy) + (v(0, 1) * (1 - x + ix) + v(1, 1) * (x - ix)) * (y - iy);
    }
  };
  const photos = ['photo', 'photoNear'].map((n) => load(id, n)).filter(Boolean);
  // Taken in one light: how each spot stands out from its photograph's middle tone, held back, since its slopes are in it too.
  for (const p of photos) { const s = []; for (let k = 0; k < p.data.length; k += 997) if (p.data[k] > 0) s.push(p.data[k]); p.gain = 1 / median(s); }
  for (let i = 1; i < photos.length; i++) { const own = photos[i].gain; photos[i].gain = 1; match([photos[0], photos[i]], site, R, true); photos[i].gain = photos[i].gain || own; }
  const mean = [0, 0, 0], g = [0, 0, 0];
  for (let k = 0; k < 64; k++) { globe(...away(site, R, (k / 64) * TAU, 1500 * (1 + (k % 5))), g); for (let c = 0; c < 3; c++) mean[c] += g[c] / 64; }
  const pic = Buffer.alloc(PW * PH * 3);
  for (let j = 0; j < PH; j++) {
    const d = D0 * Math.exp(((j + 0.5) / PH) * LOG);
    for (let c = 0; c < PW; c++) {
      const az = ((c + 0.5) / PW) * TAU;
      const [la, lo] = away(site, R, az, d);
      globe(la, lo, g);
      let v = 1, w = 0;
      for (const p of photos) {
        pixel(p, la, lo, px);
        const k = weight(p, px[0], px[1]);
        const s = k > 0 ? cubic(p, px[0], px[1]) * p.gain : NaN;
        if (s === s && s > 0) { v = w ? v + (s - v) * k : s; w = Math.max(w, k); }
      }
      // Underfoot a pixel of the photograph would be a blurred patch metres across: only its broad tone stays.
      v = clamp(v, 0.25, 3) ** (0.7 * (0.3 + 0.7 * smooth(6, 70, d)));
      const r = Math.min(H - 1, Math.floor(((j + 0.5) / PH) * H)) * W + Math.min(W - 1, c >> 1);
      if (rock.z[r] > 0.015) v = rock.shade[r] * (site.world === 'mars' ? 0.72 : 1.12);
      const o = (j * PW + c) * 3;
      const grey = rock.z[r] > 0.015 && site.world === 'mars' ? 0.45 : 0;
      const m = (mean[0] + mean[1] + mean[2]) / 3;
      for (let k = 0; k < 3; k++) {
        const base = g[k] + (mean[k] * v - g[k]) * w;
        pic[o + k] = Math.round(255 * clamp(base + (m * v - base) * grey, 0, 1) ** (1 / 2.2));
      }
    }
  }
  await sharp(pic, { raw: { width: PW, height: PH, channels: 3 } }).webp({ quality: 90, smartSubsample: true, effort: 5 }).toFile(`${OUT}/${id}.webp`);
  let top = -1;
  for (const v of t) if (v > top) top = v;
  console.log(id, 'layers', heights.map((l) => l.shift.toFixed(1)).join(), 'photos', photos.map((p) => p.gain.toExponential(2)).join(), 'horizon up to', (Math.atan(top) / RAD).toFixed(1) + '°', (packed.length / 1e6).toFixed(1), 'MB +', (fs.statSync(`${OUT}/${id}.webp`).size / 1e6).toFixed(1), 'MB', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}

const only = process.argv.slice(2);
for (const id of Object.keys(SITES)) if (!only.length || only.includes(id)) await build(id);
