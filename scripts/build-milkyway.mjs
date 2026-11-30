// The Milky Way's glow for the surface (planetarium) sky, from ESO's all-sky panorama.
//
// Source: ESO/S. Brunier, "The Milky Way panorama" (eso0932a), CC BY 4.0, 6000×3000, equirectangular
// in galactic coordinates, centred on the Galactic Centre, longitude increasing to the left (the same
// layout as the solar view's panorama: u = 0.5 − l/2π, v = 0.5 − b/π).
//
// The catalogue draws the stars, so the photo's own stars are taken out with a median filter (point
// sources a few pixels wide vanish, the band's clouds and dust lanes stay), then the image is scaled to
// 4096×2048 for the GPU.
//
// Run: node scripts/build-milkyway.mjs   (npm run milkyway)

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'assets-src', 'milkyway');
const SRC = join(SRC_DIR, 'eso0932a.jpg');
const OUT_DIR = join(ROOT, 'public', 'textures', 'surface');
const URL = 'https://cdn.eso.org/images/large/eso0932a.jpg';

if (!existsSync(SRC)) {
  mkdirSync(SRC_DIR, { recursive: true });
  console.log('download', URL);
  const r = await fetch(URL);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  writeFileSync(SRC, Buffer.from(await r.arrayBuffer()));
}

mkdirSync(OUT_DIR, { recursive: true });
const MEDIAN = Number(process.env.MEDIAN ?? 7);
await sharp(SRC)
  .median(MEDIAN)
  .resize(4096, 2048, { kernel: 'lanczos3' })
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(join(OUT_DIR, 'milkyway-eso-4k.jpg'));
console.log(`public/textures/surface/milkyway-eso-4k.jpg (median ${MEDIAN})`);
