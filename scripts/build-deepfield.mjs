// The far galaxies behind the Local Group on the universe map: the Hubble Ultra Deep Field
// (ESA/Hubble heic0611b, CC BY 4.0) as a tile with an empty border, so copies of it can be
// laid side by side and turned without a seam. The sky level is taken out and whatever
// touches the border is removed whole.
// Output: public/textures/universe/deepfield.webp
// Run: npm run deepfield
import sharp from 'sharp';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const UA = { 'User-Agent': process.env.FETCH_UA ?? 'image-fetch/1.0' };
const SRC = 'assets-src/universe/hudf.jpg';
const N = 2048;
mkdirSync('assets-src/universe', { recursive: true });
if (!existsSync(SRC)) {
  const r = await fetch('https://cdn.esahubble.org/archives/images/large/heic0611b.jpg', { headers: UA });
  if (!r.ok) throw new Error(`${r.status} heic0611b`);
  writeFileSync(SRC, Buffer.from(await r.arrayBuffer()));
}
const px = await sharp(SRC, { limitInputPixels: false }).resize(N, N, { fit: 'cover' }).removeAlpha().raw().toBuffer();
const SKY = 26;
const lum = new Uint8Array(N * N);
for (let i = 0; i < N * N; i++) lum[i] = Math.max(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]);
// Flood from the border through everything above the sky.
const gone = new Uint8Array(N * N);
const stack = [];
const push = (x, y) => {
  if (x < 0 || y < 0 || x >= N || y >= N) return;
  const i = y * N + x;
  if (!gone[i] && lum[i] > SKY + 8) {
    gone[i] = 1;
    stack.push(i);
  }
};
for (let k = 0; k < N; k++) for (let b = 0; b < 6; b++) push(k, b), push(k, N - 1 - b), push(b, k), push(N - 1 - b, k);
while (stack.length) {
  const i = stack.pop();
  const x = i % N;
  const y = (i / N) | 0;
  push(x - 1, y);
  push(x + 1, y);
  push(x, y - 1);
  push(x, y + 1);
}
const out = Buffer.alloc(N * N * 3);
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const i = y * N + x;
    let near = 0;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) if (gone[Math.min(N - 1, Math.max(0, y + dy)) * N + Math.min(N - 1, Math.max(0, x + dx))]) near = 1;
    const e = Math.min(x, y, N - 1 - x, N - 1 - y);
    const k = near ? 0 : Math.min(1, e / 12);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(((Math.max(0, px[i * 3 + c] - SKY) * 255) / (255 - SKY)) * k);
  }
const r = await sharp(out, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 82 }).toFile('public/textures/universe/deepfield.webp');
console.log('deepfield.webp', (r.size / 1024).toFixed(0), 'KB');
