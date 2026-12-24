// Wide-field surroundings for the nebula and galaxy photographs, so a picture continues into the
// real gas and dust round it instead of ending in empty space (the way sky atlases inset a deep
// image into a survey).
//
// Source: CDS hips2fits cut-outs of the DSS2 colour survey (CDS/P/DSS2/color), TAN projection, north
// up, east left, centred on the object's RA/Dec. Field: nebulae 6 photo widths (at least 1.5°, so a
// close-up crop sits inside its whole nebula), galaxies 3 widths.
//
// Each cut-out is split in two, so it never lays a grey patch over the Milky Way's disc behind:
//  - {id}.jpg: the gas light only. Stars are filtered out (median) and the smooth floor under the
//    gas (sky, star fields, the Milky Way's own glow) is taken off: a low quantile in coarse blocks.
//  - {id}-dust.jpg: where the field is darker than its surroundings, i.e. dust in front, which then
//    dims whatever the scene draws behind it.
//
// Run: node scripts/fetch-context.mjs [id ...]   (npm run context)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'assets-src', 'context');
const OUT_DIR = join(ROOT, 'public', 'textures', 'context');
const SIZE = 2048;
const OUT = 1024;

/** Must match contextFieldRad() in src/galaxy/objects/SlicedNebula.ts. */
function fieldDeg(o) {
  const w = (o.widthPc / o.distPc) * (180 / Math.PI);
  return o.galaxy ? w * 3 : Math.max(1.5, w * 6);
}

const num = (block, k) => {
  const m = new RegExp(`\\b${k}: (-?[\\d_.]+)`).exec(block);
  return m ? Number(m[1].replace(/_/g, '')) : NaN;
};

/** Objects with a photograph, from the catalogue sources (no TS build step needed). */
function catalogue() {
  const out = [];
  const deep = readFileSync(join(ROOT, 'src', 'config', 'deepsky.ts'), 'utf8');
  for (const m of deep.matchAll(/kind: 'nebula',\s*\n\s*id: '([\w-]+)'/g)) {
    const block = deep.slice(m.index, m.index + 1500);
    out.push({ id: m[1], ra: num(block, 'ra'), dec: num(block, 'dec'), distPc: num(block, 'distPc'), widthPc: num(block, 'widthPc'), galaxy: /category: 'galaxy'/.test(block) });
  }
  const extra = ['extragalactic.ts', 'laniakea.ts'].map((f) => readFileSync(join(ROOT, 'src', 'config', f), 'utf8')).join('\n');
  const ids = [...extra.matchAll(/\n {4}id: '([\w-]+)'/g)];
  ids.forEach((m, i) => {
    const block = extra.slice(m.index, ids[i + 1]?.index ?? extra.length);
    const img = /image: \{[^\n]*/.exec(block);
    if (!img) return;
    out.push({ id: m[1], ra: num(block, 'ra'), dec: num(block, 'dec'), distPc: num(block, 'distPc'), widthPc: num(img[0], 'widthPc'), galaxy: true });
  });
  return out.filter((o) => [o.ra, o.dec, o.distPc, o.widthPc].every(Number.isFinite));
}

async function download(o, file) {
  const fov = fieldDeg(o);
  const url = `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor&ra=${o.ra}&dec=${o.dec}&fov=${fov.toFixed(4)}&width=${SIZE}&height=${SIZE}&projection=TAN&format=jpg`;
  // This machine's DNS is flaky: retry.
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) {
      if (attempt === 5) throw e;
      await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
    }
  }
}

/** Per-block quantile of luminance, bilinearly upsampled: the smooth floor under the gas. */
function floor(lum, N, blocks, q) {
  const B = N / blocks;
  const grid = new Float32Array(blocks * blocks);
  const tmp = [];
  for (let by = 0; by < blocks; by++) {
    for (let bx = 0; bx < blocks; bx++) {
      tmp.length = 0;
      for (let y = by * B; y < (by + 1) * B; y += 2) for (let x = bx * B; x < (bx + 1) * B; x += 2) tmp.push(lum[y * N + x]);
      tmp.sort((a, b) => a - b);
      grid[by * blocks + bx] = tmp[Math.floor(q * (tmp.length - 1))];
    }
  }
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const gy = Math.min(blocks - 1.001, Math.max(0, (y + 0.5) / B - 0.5));
    const y0 = Math.floor(gy);
    const fy = gy - y0;
    for (let x = 0; x < N; x++) {
      const gx = Math.min(blocks - 1.001, Math.max(0, (x + 0.5) / B - 0.5));
      const x0 = Math.floor(gx);
      const fx = gx - x0;
      const g = (i, j) => grid[j * blocks + i];
      out[y * N + x] = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
    }
  }
  return out;
}

async function process(o) {
  const src = join(SRC_DIR, `${o.id}-dss2.jpg`);
  if (!existsSync(src)) await download(o, src);
  const { data } = await sharp(src).median(7).resize(OUT, OUT, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const N = OUT;
  const lum = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) lum[k] = (0.2126 * data[k * 3] + 0.7152 * data[k * 3 + 1] + 0.0722 * data[k * 3 + 2]) / 255;
  // The floor: the field's general level (a smooth Milky Way glow behind, say), never more than its
  // own darker quarter, so a bright nebula filling a block is not taken for floor.
  const sorted = Float32Array.from(lum).sort();
  const q25 = sorted[Math.floor(0.25 * sorted.length)];
  const low = floor(lum, N, 4, 0.1).map((v) => Math.min(v, q25));
  // Dust is judged on a blurred field (single dark pixels between stars are not dust).
  const blurred = new Float32Array(N * N);
  {
    const b = await sharp(Buffer.from(lum.map((v) => Math.round(v * 255))), { raw: { width: N, height: N, channels: 1 } }).blur(4).extractChannel(0).raw().toBuffer();
    for (let k = 0; k < N * N; k++) blurred[k] = b[k] / 255;
  }
  const mid = floor(blurred, N, 8, 0.5);
  const gas = Buffer.alloc(N * N * 3);
  const dust = Buffer.alloc(N * N);
  for (let k = 0; k < N * N; k++) {
    // Gas: what rises above the floor, in the pixel's own colour.
    const l = lum[k];
    const s = l > 1e-4 ? Math.max(0, l - low[k] * 1.05) / l : 0;
    for (let c = 0; c < 3; c++) gas[k * 3 + c] = Math.round(Math.min(255, data[k * 3 + c] * s));
    // Dust: how much darker than the field's typical level (only where there is light to block).
    const d = mid[k] > 0.05 ? Math.max(0, (mid[k] - blurred[k]) / mid[k]) : 0;
    const t = Math.min(1, Math.max(0, (d - 0.2) / 0.4));
    dust[k] = Math.round(255 * t * t * (3 - 2 * t));
  }
  await sharp(gas, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 86, mozjpeg: true }).toFile(join(OUT_DIR, `${o.id}.jpg`));
  await sharp(dust, { raw: { width: N, height: N, channels: 1 } }).blur(2).resize(512, 512).jpeg({ quality: 85, mozjpeg: true }).toFile(join(OUT_DIR, `${o.id}-dust.jpg`));
}

const want = new Set(globalThis.process.argv.slice(2));
const list = catalogue().filter((o) => !want.size || want.has(o.id));
mkdirSync(SRC_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });
let done = 0;
const failed = [];
const queue = [...list];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let o = queue.shift(); o; o = queue.shift()) {
      try {
        await process(o);
        console.log(`${++done}/${list.length} ${o.id} (${fieldDeg(o).toFixed(2)}°)`);
      } catch (e) {
        failed.push(o.id);
        console.log(`FAILED ${o.id}: ${e.cause?.code ?? e.message}`);
      }
    }
  }),
);
if (failed.length) console.log(`failed: ${failed.join(' ')} (run again with these ids)`);
