// Constellation illustrations for the surface (planetarium) sky.
//
// Source: Stellarium's "modern" sky culture (github.com/Stellarium/stellarium, skycultures/modern):
// illustrations by Johan Meuris, Free Art License 1.3; index.json (CC BY-SA 4.0) pins each picture to
// the sky with three anchor stars (pixel position ↔ Hipparcos number).
//
// The anchors' Hipparcos numbers are resolved to J2000 RA/Dec from HYG (assets-src/stars/hyg.csv, see
// build-stars.mjs), so the app needs no extra star lookups. Pictures are drawn white-on-black and
// shown additively, so they are stored as greyscale JPEG, longest side ≤ 512 px.
//
// Outputs:
//   public/textures/surface/conart/<name>.jpg
//   public/data/stars/conart.json   [{ id, file, w, h, anchors: [[x, y, raDeg, decDeg] × 3] }]
//
// Run: node scripts/build-conart.mjs   (npm run conart; run npm run stars first for hyg.csv)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets-src', 'conart');
const HYG = join(ROOT, 'assets-src', 'stars', 'hyg.csv');
const OUT_IMG = join(ROOT, 'public', 'textures', 'surface', 'conart');
const OUT_JSON = join(ROOT, 'public', 'data', 'stars', 'conart.json');
const BASE = 'https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern/';
const MAX = 512;

async function cached(name) {
  const p = join(SRC, name);
  if (!existsSync(p)) {
    mkdirSync(dirname(p), { recursive: true });
    const r = await fetch(BASE + name);
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  return p;
}

// Hipparcos number → [RA deg, Dec deg].
const hip = new Map();
{
  const lines = readFileSync(HYG, 'utf8').split(/\r?\n/);
  const head = lines[0].replace(/"/g, '').split(',');
  const c = Object.fromEntries(head.map((h, i) => [h, i]));
  for (let i = 1; i < lines.length; i++) {
    const f = lines[i].replace(/"/g, '').split(',');
    if (f[c.hip]) hip.set(Number(f[c.hip]), [Number(f[c.ra]) * 15, Number(f[c.dec])]);
  }
}

const index = JSON.parse(readFileSync(await cached('index.json'), 'utf8'));
mkdirSync(OUT_IMG, { recursive: true });
const out = [];
for (const c of index.constellations) {
  const im = c.image;
  if (!im) continue;
  const id = c.id.split(' ').pop();
  const anchors = im.anchors.map((a) => {
    const rd = hip.get(a.hip);
    if (!rd) throw new Error(`${id}: HIP ${a.hip} not in HYG`);
    return [a.pos[0] / im.size[0], a.pos[1] / im.size[1], +rd[0].toFixed(5), +rd[1].toFixed(5)];
  });
  const name = im.file.split('/').pop().replace(/\.\w+$/, '');
  const src = await cached(im.file);
  const meta = await sharp(src).metadata();
  const k = Math.min(1, MAX / Math.max(meta.width, meta.height));
  const w = Math.round(meta.width * k);
  const h = Math.round(meta.height * k);
  // Transparent pixels are black (the picture is added onto the sky).
  await sharp(src).flatten({ background: '#000' }).resize(w, h).greyscale().jpeg({ quality: 82 }).toFile(join(OUT_IMG, `${name}.jpg`));
  out.push({ id, file: `${name}.jpg`, w, h, anchors });
}
writeFileSync(OUT_JSON, JSON.stringify(out));
console.log(`constellation art: ${out.length} pictures`);
