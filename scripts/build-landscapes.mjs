// Landscapes for the surface (planetarium) sky: real 360° panoramas with the sky cut out.
//
// Source: Poly Haven HDRIs (CC0), 8K equirectangular Radiance .hdr (linear light). The sky is found by
// colour (blue or grey, never the green and brown of leaves and ground) and brightness (against the
// median sky), above the horizon only, so gaps between leaves open onto the stars too; its edge is
// softened by one pixel. The ground keeps its daylight colours, normalised so its median is mid-grey: the app lights it
// with the night's own light (moonlight, the glow of towns), as Stellarium does.
//
// Outputs: public/textures/surface/landscapes/<id>_8k.webp and <id>_4k.webp, from `top` to −45° (rows
// linear in altitude; below that the app fades to dark), alpha = ground.
//
// Run: node scripts/build-landscapes.mjs [id …]   (npm run landscapes)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets-src', 'landscapes');
const OUT = join(ROOT, 'public', 'textures', 'surface', 'landscapes');
export const LANDSCAPES = [
  // id, Poly Haven asset, sky threshold (fraction of the column's sky brightness), top altitude (config in Landscape.ts)
  ['meadow', 'immenstadter_horn', 0.45, 60],
  ['forest', 'forest_slope', 0.4, 90],
  ['mountain', 'alps_field', 0.5, 60],
  ['plateau', 'drakensberg_solitary_mountain', 0.5, 60],
  ['lake', 'lakeside', 0.45, 60],
];
const BOTTOM = -45;
const OUT_W = 8192;

async function cached(asset) {
  const p = join(SRC, `${asset}_8k.hdr`);
  if (!existsSync(p)) {
    mkdirSync(SRC, { recursive: true });
    const url = `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/8k/${asset}_8k.hdr`;
    console.log('download', url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${asset}: HTTP ${r.status}`);
    writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  return readFileSync(p);
}

/** Radiance RGBE (new-style RLE) → Float32 RGB, width, height. */
function readHdr(buf) {
  let pos = 0;
  const line = () => {
    let s = '';
    while (buf[pos] !== 0x0a) s += String.fromCharCode(buf[pos++]);
    pos++;
    return s;
  };
  while (line() !== '');
  const m = /-Y (\d+) \+X (\d+)/.exec(line());
  if (!m) throw new Error('unsupported HDR orientation');
  const h = Number(m[1]);
  const w = Number(m[2]);
  const out = new Float32Array(w * h * 3);
  const scan = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (buf[pos] !== 2 || buf[pos + 1] !== 2) throw new Error('old-style RLE not supported');
    pos += 4;
    for (let c = 0; c < 4; c++) {
      let x = 0;
      while (x < w) {
        let n = buf[pos++];
        if (n > 128) {
          n -= 128;
          const v = buf[pos++];
          for (let k = 0; k < n; k++) scan[(x++) * 4 + c] = v;
        } else for (let k = 0; k < n; k++) scan[(x++) * 4 + c] = buf[pos++];
      }
    }
    for (let x = 0; x < w; x++) {
      const e = scan[x * 4 + 3];
      const f = e ? Math.pow(2, e - 136) : 0;
      const o = (y * w + x) * 3;
      out[o] = scan[x * 4] * f;
      out[o + 1] = scan[x * 4 + 1] * f;
      out[o + 2] = scan[x * 4 + 2] * f;
    }
  }
  return { w, h, rgb: out };
}

const lum = (rgb, i) => 0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2];
const toSrgb = (x) => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));

mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
for (const [id, asset, thr, TOP] of LANDSCAPES) {
  if (only.length && !only.includes(id)) continue;
  const { w, h, rgb } = readHdr(await cached(asset));
  const rowOf = (alt) => Math.round(((90 - alt) / 180) * (h - 1));
  // Sky colour test: blue or grey, not the green and brown of sunlit leaves, bark and ground.
  const skyColoured = (j) => {
    const r = rgb[j * 3];
    const g = rgb[j * 3 + 1];
    const b = rgb[j * 3 + 2];
    return b >= 0.93 * g && b >= 0.75 * r;
  };
  // Sky brightness: the median of sky-coloured pixels above 20° (canopy gaps included).
  const samples = [];
  for (let y = 0; y <= rowOf(20); y += 3) for (let x = 0; x < w; x += 3) {
    const j = y * w + x;
    if (skyColoured(j)) samples.push(lum(rgb, j));
  }
  samples.sort((p, q) => p - q);
  const ref = samples[samples.length >> 1] ?? 1;
  // Every pixel above the horizon (the eye is ~1.7 m up, so never below it) that is sky-coloured and
  // sky-bright, or far brighter than the sky (the Sun and its glare), is sky; gaps between leaves too.
  const horizonRow = rowOf(-0.5);
  const sky = new Uint8Array(w * h);
  for (let j = 0; j < horizonRow * w; j++) {
    const L = lum(rgb, j);
    if (L >= 2.5 * ref || (skyColoured(j) && L >= thr * ref)) sky[j] = 1;
  }
  // Exposure: the ground's median to mid-grey.
  const g = [];
  for (let y = rowOf(-2); y < rowOf(-40); y += 4) for (let x = 0; x < w; x += 4) if (!sky[y * w + x]) g.push(lum(rgb, y * w + x));
  g.sort((a, b) => a - b);
  const k = 0.18 / Math.max(1e-6, g[g.length >> 1] ?? 1);
  // Resample to the output strip (nearest column, linear rows in altitude), alpha softened by 3×3 mean.
  const outH = Math.round(((TOP - BOTTOM) / 360) * OUT_W);
  const px = Buffer.alloc(OUT_W * outH * 4);
  for (let oy = 0; oy < outH; oy++) {
    const alt = TOP - ((TOP - BOTTOM) * oy) / (outH - 1);
    const y = Math.min(h - 1, rowOf(alt));
    for (let ox = 0; ox < OUT_W; ox++) {
      const x = Math.floor((ox / OUT_W) * w);
      const i = y * w + x;
      let a = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        a += sky[yy * w + ((x + dx + w) % w)] ? 0 : 1;
      }
      const o = (oy * OUT_W + ox) * 4;
      px[o] = toSrgb(Math.min(1, rgb[i * 3] * k));
      px[o + 1] = toSrgb(Math.min(1, rgb[i * 3 + 1] * k));
      px[o + 2] = toSrgb(Math.min(1, rgb[i * 3 + 2] * k));
      px[o + 3] = Math.round((a / 9) * 255);
    }
  }
  const raw = { raw: { width: OUT_W, height: outH, channels: 4 } };
  await sharp(px, raw).webp({ quality: 80, alphaQuality: 90 }).toFile(join(OUT, `${id}_8k.webp`));
  await sharp(px, raw).resize(OUT_W / 2).webp({ quality: 82, alphaQuality: 90 }).toFile(join(OUT, `${id}_4k.webp`));
  console.log(`${id}: ${asset} → ${OUT_W}×${outH}`);
}
