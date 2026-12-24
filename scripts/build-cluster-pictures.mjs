// Pictures of three clusters for the universe map (Wikimedia Commons: NASA public domain,
// NOIRLab CC BY 4.0): sky-subtracted, with alpha, laid in the map at their places.
// Output: public/textures/universe/<id>.webp
// Run: node scripts/build-cluster-pictures.mjs
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';

const UA = { 'User-Agent': 'space-education-simulation/1.0 (https://github.com/Abrahamexe/space-education-simulation)' };
const SRC = 'assets-src/evidence';
const OUT = 'public/textures/universe';
for (const d of [SRC, OUT]) mkdirSync(d, { recursive: true });

const IMAGES = {
  bullet: 'File:Bullet Cluster (Webb and Chandra Image) (2025-128).png',
  a1689: 'File:Abell 1689 (captured by the Hubble Space Telescope).jpg',
  coma: 'File:Coma Cluster (noirlab2420a).jpg',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, json) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return json ? r.json() : Buffer.from(await r.arrayBuffer());
    if (i > 4) throw new Error(`${r.status} ${url}`);
    await sleep(4000);
  }
}

for (const [id, title] of Object.entries(IMAGES)) {
  const src = `${SRC}/${id}.jpg`;
  if (!existsSync(src)) {
    const u = new URL('https://commons.wikimedia.org/w/api.php');
    u.search = new URLSearchParams({ action: 'query', format: 'json', titles: title, prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '2400' });
    const info = Object.values((await get(u, true)).query.pages)[0].imageinfo[0];
    console.log('downloading', id);
    await sharp(await get(info.width > 2400 ? info.thumburl : info.url, false)).flatten({ background: '#000' }).jpeg({ quality: 92 }).toFile(src);
    await sleep(800);
  }
  // In-map picture: sky level subtracted, alpha from brightness, soft edges.
  const { data, info } = await sharp(src).resize(1600, 1600, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  const sorted = Float32Array.from(lum).sort();
  const sky = sorted[Math.floor(sorted.length * 0.3)];
  const rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // No frame to be seen: it goes out in the round, from far inside, along a wandering line.
      const u = (x + 0.5) / W, v = (y + 0.5) / H;
      const wander = 0.09 * Math.sin(8.3 * u + 2.6 * Math.sin(6.1 * v + 1)) * Math.sin(7.4 * v + 2.2 * Math.sin(5.3 * u + 2));
      const t = Math.min(1, Math.max(0, (0.95 - Math.hypot(u * 2 - 1, v * 2 - 1) - wander) / 0.5));
      const vig = t * t * (3 - 2 * t);
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(Math.max(0, data[i * 3 + c] - sky) * vig);
      rgba[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, lum[i] - sky) / 30) * vig * 255);
    }
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 82 }).toFile(`${OUT}/${id}.webp`);
  console.log(id, W, 'x', H);
}
