// Galaxy shapes for the catalogue galaxies seen from close by: five spirals cut from the project's own
// photographs (public/textures/extragalactic), sky removed, side by side. The map picks one for every
// late-type galaxy (type is catalogued, the individual look is representative).
import sharp from 'sharp';

const IDS = ['m101', 'm51', 'm81', 'ngc1300', 'ngc1365'];
const N = 256;
const out = Buffer.alloc(N * IDS.length * N * 3);
for (const [s, id] of IDS.entries()) {
  const b = await sharp(`public/textures/extragalactic/${id}_1k.jpg`).resize(N, N, { fit: 'cover' }).removeAlpha().raw().toBuffer();
  const rim = [];
  const at = (i) => [(i % N) - N / 2 + 0.5, Math.floor(i / N) - N / 2 + 0.5];
  for (let i = 0; i < N * N; i++) if (Math.hypot(...at(i)) > N * 0.47) rim.push((b[i * 3] + b[i * 3 + 1] + b[i * 3 + 2]) / 3);
  rim.sort((x, y) => x - y);
  const sky = rim[rim.length >> 1] * 1.15;
  for (let i = 0; i < N * N; i++) {
    const r = Math.hypot(...at(i)) / (N / 2);
    const m = Math.max(0, Math.min(1, (0.94 - r) / 0.4));
    const o = (Math.floor(i / N) * N * IDS.length + s * N + (i % N)) * 3;
    for (let k = 0; k < 3; k++) out[o + k] = 255 * ((Math.max(0, b[i * 3 + k] - sky) / (255 - sky)) * Math.sqrt(m * m * (3 - 2 * m)));
  }
}
await sharp(out, { raw: { width: N * IDS.length, height: N, channels: 3 } }).webp({ quality: 88 }).toFile('public/textures/universe/galaxies.webp');
