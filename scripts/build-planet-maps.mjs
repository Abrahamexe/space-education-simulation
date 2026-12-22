// assets-src/planets (fetch-planet-maps.mjs) → public/textures: the surfaces of the Solar System.
//   - moons and dwarf planets: a small map for afar (<id>_low.webp) and a 4K one (<id>_4k.webp);
//   - planets: 8K maps for close up (8k_*.webp).
// Most mosaics are grey: their colour comes from a ramp per world (dark, middle, bright), set by its
// published colour. Parts no spacecraft has photographed are filled: the tone from their surroundings,
// the texture from the mirrored latitude. They are estimates, and the cards say so.
//   node scripts/build-planet-maps.mjs [id …]
import { existsSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const SRC = 'assets-src/planets';
const OUT = 'public/textures';
const W = 4096;
const H = 2048;

/** src: files in order of preference; ramp: sRGB of dark, middle, bright; none: 'white' | 'black' where nothing was seen. */
const MOONS = {
  io: { src: ['io.png'], sat: 0.95, gain: 1.12 },
  europa: { src: ['europa.png'], none: 'black', ramp: [[128, 94, 70], [198, 182, 158], [246, 241, 230]] },
  ganymede: { src: ['ganymede.png'], none: 'black', ramp: [[62, 52, 44], [128, 116, 102], [232, 226, 214]] },
  callisto: { src: ['callisto.png'], none: 'black', ramp: [[40, 33, 28], [94, 82, 70], [206, 196, 180]] },
  mimas: { src: ['mimas.png'], ramp: [[84, 82, 80], [158, 156, 152], [226, 224, 220]] },
  enceladus: { src: ['enceladus_c.jpg'], sat: 0.45, gain: 1.05, lift: 0.25 },
  tethys: { src: ['tethys_c.jpg', 'tethys.png'], ramp: [[104, 100, 94], [184, 180, 172], [238, 236, 230]] },
  dione: { src: ['dione_c.jpg'], sat: 0.45, gain: 1 },
  rhea: { src: ['rhea_c.jpg', 'rhea.png'], sat: 0.45, gain: 1, ramp: [[96, 92, 88], [160, 156, 150], [226, 222, 214]] },
  titan: { src: ['titan.png'], none: 'black', ramp: [[122, 80, 34], [168, 114, 50], [204, 146, 72]], flat: 0.45 },
  iapetus: { src: ['iapetus_c.jpg', 'iapetus.png'], ramp: [[46, 32, 22], [128, 112, 94], [232, 226, 212]] },
  phoebe: { src: ['phoebe.png'], none: 'black', ramp: [[28, 26, 24], [64, 60, 56], [150, 144, 136]] },
  triton: { src: ['triton_c.jpg', 'triton.png'], none: 'both', sat: 0.12, gain: 1.02, warm: [1.06, 0.98, 0.95] },
  pluto: { src: ['pluto.png'], none: 'white', ramp: [[58, 30, 20], [164, 130, 100], [240, 226, 204]] },
  charon: { src: ['charon_c.jpg', 'charon.png'], none: 'both', sat: 0.6, gain: 1.1 },
  phobos: { src: ['phobos.png'], ramp: [[42, 36, 32], [92, 82, 74], [150, 138, 126]] },
  deimos: { src: ['deimos.png'], ramp: [[70, 62, 54], [118, 106, 94], [168, 154, 140]] },
};
const PLANETS = [
  ['sss_earth_daymap.jpg', 'earth/8k_earth_daymap.webp', 84],
  ['sss_earth_nightmap.jpg', 'earth/8k_earth_nightmap.webp', 82],
  ['sss_earth_clouds.jpg', 'earth/8k_earth_clouds.webp', 80],
  ['sss_moon.jpg', 'moon/8k_moon.webp', 80],
  ['sss_mars.jpg', 'mars/8k_mars.webp', 82],
  ['sss_mercury.jpg', 'mercury/8k_mercury.webp', 78],
];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Fill holes by averaging outwards over a pyramid (longitude wraps). img: n channels, w: 0..1 weight. */
function pullPush(img, w, n, iw, ih) {
  if (iw <= 2 || ih <= 2) {
    for (let k = 0; k < n; k++) {
      let s = 0;
      let t = 0;
      for (let i = 0; i < iw * ih; i++) (s += img[i * n + k] * w[i]), (t += w[i]);
      for (let i = 0; i < iw * ih; i++) if (w[i] <= 0) img[i * n + k] = t ? s / t : 0.5;
    }
    return;
  }
  const lw = iw >> 1;
  const lh = ih >> 1;
  const li = new Float32Array(lw * lh * n);
  const lo = new Float32Array(lw * lh);
  for (let y = 0; y < lh; y++)
    for (let x = 0; x < lw; x++) {
      const o = y * lw + x;
      let t = 0;
      for (const j of [0, 1])
        for (const i of [0, 1]) {
          const p = (y * 2 + j) * iw + x * 2 + i;
          t += w[p];
          for (let k = 0; k < n; k++) li[o * n + k] += img[p * n + k] * w[p];
        }
      if (t > 0) for (let k = 0; k < n; k++) li[o * n + k] /= t;
      lo[o] = Math.min(1, t);
    }
  pullPush(li, lo, n, lw, lh);
  for (let y = 0; y < ih; y++)
    for (let x = 0; x < iw; x++) {
      const p = y * iw + x;
      if (w[p] >= 1) continue;
      const fx = x / 2 - 0.25;
      const fy = clamp(y / 2 - 0.25, 0, lh - 1);
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const ax = fx - x0;
      const ay = fy - y0;
      const X0 = (x0 + lw) % lw;
      const X1 = (x0 + 1) % lw;
      const Y1 = Math.min(lh - 1, y0 + 1);
      for (let k = 0; k < n; k++) {
        const v = (li[(y0 * lw + X0) * n + k] * (1 - ax) + li[(y0 * lw + X1) * n + k] * ax) * (1 - ay) + (li[(Y1 * lw + X0) * n + k] * (1 - ax) + li[(Y1 * lw + X1) * n + k] * ax) * ay;
        img[p * n + k] = img[p * n + k] * w[p] + v * (1 - w[p]);
      }
    }
}

async function blur(a, sigma) {
  // Through 8 bits at a quarter of the size: only low frequencies are wanted.
  const b = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) b[i] = clamp(a[i]) * 255;
  const s = await sharp(b, { raw: { width: W, height: H, channels: 1 } }).resize(W / 4, H / 4).blur(sigma / 4).resize(W, H, { kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer();
  const o = new Float32Array(a.length);
  for (let i = 0; i < o.length; i++) o[i] = s[i] / 255;
  return o;
}

async function moon(id, c) {
  const file = c.src.map((f) => `${SRC}/${f}`).find((f) => existsSync(f));
  if (!file) return console.log('no source', id);
  const colour = file.includes('_c.') || !c.ramp;
  const px = await sharp(file, { limitInputPixels: false }).resize(W, H, { fit: 'fill' }).flatten({ background: '#000' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const N = W * H;
  const lum = new Float32Array(N);
  const seen = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
    lum[i] = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    const white = r > 250 && g > 250 && b > 250;
    const black = r < 5 && g < 5 && b < 5;
    seen[i] = (c.none === 'white' && white) || (c.none === 'black' && black) || (c.none === 'both' && (white || black)) ? 0 : 1;
  }
  let share = 1;
  let w = seen;
  if (c.none) {
    // Single dark or bright pixels are surface, not gaps; the edge of the gaps is feathered.
    const m = await blur(seen, 9);
    w = new Float32Array(N);
    let t = 0;
    for (let i = 0; i < N; i++) {
      w[i] = smooth(0.62, 0.95, m[i]) * (seen[i] || m[i] > 0.97 ? 1 : 0);
      t += w[i];
    }
    share = t / N;
  }
  // Stretch between the 1st and 99th percentile of what was seen.
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < N; i += 3) if (w[i] > 0.9) (hist[Math.round(lum[i] * 255)]++, n++);
  const q = (f) => {
    let s = 0;
    for (let i = 0; i < 256; i++) if ((s += hist[i]) > f * n) return i / 255;
    return 1;
  };
  const lo = q(0.01);
  const hi = q(0.99);

  const img = new Float32Array(N * 3);
  if (colour) {
    const sat = c.sat ?? 1;
    const gain = (c.gain ?? 1) * 1;
    const lift = c.lift ?? 0;
    for (let i = 0; i < N; i++)
      for (let k = 0; k < 3; k++) {
        const v = lum[i] + (px[i * 3 + k] / 255 - lum[i]) * sat;
        img[i * 3 + k] = clamp((v * (1 - lift) + lift) * gain * (c.warm?.[k] ?? 1));
      }
  } else {
    const [d, m, b] = c.ramp;
    for (let i = 0; i < N; i++) {
      let t = clamp((lum[i] - lo) / (hi - lo), 0, 1.06);
      if (c.flat) t = 0.5 + (t - 0.5) * c.flat;
      for (let k = 0; k < 3; k++) img[i * 3 + k] = clamp((t < 0.5 ? d[k] + (m[k] - d[k]) * t * 2 : m[k] + (b[k] - m[k]) * (t - 0.5) * 2) / 255);
    }
  }
  if (share < 0.9995) {
    // Texture for the gaps: what the mirrored latitude (turned by a third of the way round) has around its mean.
    const y = new Float32Array(N);
    for (let i = 0; i < N; i++) y[i] = 0.3 * img[i * 3] + 0.59 * img[i * 3 + 1] + 0.11 * img[i * 3 + 2];
    const flat = new Float32Array(N);
    for (let i = 0; i < N; i++) flat[i] = w[i] > 0 ? y[i] : 0.5;
    const mean = await blur(flat, 40);
    pullPush(img, w, 3, W, H);
    for (let r = 0; r < H; r++)
      for (let x = 0; x < W; x++) {
        const i = r * W + x;
        if (w[i] >= 1) continue;
        for (const shift of [0, W / 3, W / 2, (2 * W) / 3]) {
          const j = (H - 1 - r) * W + ((x + Math.round(shift)) % W);
          if (w[j] < 0.95) continue;
          const det = clamp(y[j] / Math.max(mean[j], 0.05), 0.6, 1.5);
          for (let k = 0; k < 3; k++) img[i * 3 + k] = clamp(img[i * 3 + k] * (1 + (det - 1) * 1.5 * (1 - w[i])));
          break;
        }
      }
  }
  const out = Buffer.alloc(N * 3);
  for (let i = 0; i < out.length; i++) out[i] = img[i] * 255 + 0.5;
  const s = () => sharp(out, { raw: { width: W, height: H, channels: 3 } });
  await s().webp({ quality: 80, effort: 5 }).toFile(`${OUT}/moons/${id}_4k.webp`);
  await s().resize(512, 256).webp({ quality: 82 }).toFile(`${OUT}/moons/${id}_low.webp`);
  console.log(id, 'seen', (share * 100).toFixed(0) + '%', file);
}

const only = process.argv.slice(2);
mkdirSync(`${OUT}/moons`, { recursive: true });
for (const [id, c] of Object.entries(MOONS)) if (!only.length || only.includes(id)) await moon(id, c);
if (!only.length || only.includes('planets')) {
  for (const [f, o, quality] of PLANETS) {
    if (!existsSync(`${SRC}/${f}`)) {
      console.log('no source', f);
      continue;
    }
    await sharp(`${SRC}/${f}`, { limitInputPixels: false }).webp({ quality, effort: 4 }).toFile(`${OUT}/${o}`);
    console.log(o);
  }
  if (existsSync(`${SRC}/sss_saturn_ring.png`)) await sharp(`${SRC}/sss_saturn_ring.png`).resize(8192, 4, { fit: 'fill' }).png().toFile(`${OUT}/saturn/8k_saturn_ring_alpha.png`);
}
