// M87's Hubble picture (assets-src/extragalactic/m87_src.jpg) without the galaxy's own light: the jet and the
// globular clusters stay, the smooth glow of old stars (drawn as a body, StellarBody.ts) is taken away.
// node scripts/build-m87-jet.mjs  ->  public/textures/extragalactic/m87jet_1k.jpg, m87jet_4k.jpg
import sharp from 'sharp';

const src = sharp('assets-src/extragalactic/m87_src.jpg').removeAlpha();
const { width: w, height: h } = await src.metadata();
const img = Float32Array.from(await src.raw().toBuffer());
const smooth = async (a, sigma) => {
  const b = await sharp(Buffer.from(Uint8Array.from(a, (v) => Math.max(0, Math.min(255, Math.round(v))))), { raw: { width: w, height: h, channels: 3 } }).blur(sigma).raw().toBuffer();
  return Float32Array.from(b);
};
// The smooth part: what stands above it is cut to it and it is smoothed again, until only the slow slope is left.
const sigma = w / 34;
let base = await smooth(img, sigma);
for (let k = 0; k < 14; k++) base = await smooth(img.map((v, i) => Math.min(v, base[i] + 1.5)), sigma);
const [cx, cy] = [0.175 * w, 0.18 * h];
const out = Buffer.alloc(img.length);
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    // The nucleus itself is the body's centre; the picture's noise goes with the light it came from.
    const near = Math.min(1, Math.max(0, (Math.hypot(x - cx, y - cy) / w - 0.02) / 0.03));
    const i = (y * w + x) * 3;
    const over = [0, 1, 2].map((c) => Math.max(0, img[i + c] - base[i + c] - 9) * near);
    // Without the warm light before it the jet's blue comes out too deep: half way back to white.
    const mean = (over[0] + over[1] + over[2]) / 3;
    for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, (over[c] * 0.5 + mean * 0.5) * 2);
  }
const pic = () => sharp(out, { raw: { width: w, height: h, channels: 3 } });
await pic().jpeg({ quality: 92 }).toFile('public/textures/extragalactic/m87jet_4k.jpg');
await pic().resize({ height: 1024 }).jpeg({ quality: 88 }).toFile('public/textures/extragalactic/m87jet_1k.jpg');
