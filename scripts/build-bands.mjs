// One-off: the same nebula in visible light, infrared and X-rays, on one frame, for the "Dalga boyları" view.
// Chandra's photo album publishes each telescope's picture on a common frame; Hubble's Pillars are brought to
// Webb's by a turn and a scale found from the stars the two share.
// Run: node scripts/build-bands.mjs   (sources are kept in assets-src/bands, git-ignored)
import sharp from 'sharp';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/bands';
const OUT = 'public/textures/bands';
const CXC = 'https://chandra.harvard.edu/photo/';
const LONG = 1800;
const raw = { limitInputPixels: false };
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT, { recursive: true });

const FILES = {
  crab_v: `${CXC}2017/crab/crab_optical.tif`,
  crab_i: `${CXC}2017/crab/crab_ir.tif`,
  crab_x: `${CXC}2017/crab/crab_xray.tif`,
  casa_v: `${CXC}2024/casa/casa_optical.tif`,
  casa_i: `${CXC}2024/casa/casa_ir.tif`,
  casa_x: `${CXC}2024/casa/casa_xray.tif`,
  tarantula_v: `${CXC}2012/30dor/30dor_optical.tif`,
  tarantula_i: `${CXC}2012/30dor/30dor_ir.tif`,
  tarantula_x: `${CXC}2012/30dor/30dor_xray.tif`,
  pillars_v: 'https://cdn.esahubble.org/archives/images/large/heic1501a.jpg',
  pillars_i: `${CXC}2023/chandrawebb2/chandrawebb2_m16_jwst.tif`,
  pillars_x: `${CXC}2023/chandrawebb2/chandrawebb2_m16_xray.tif`,
};
/** Share of each frame kept [left, top, width, height]. */
const CROP = {
  crab: [0.06, 0.06, 0.88, 0.88],
  casa: [0, 0, 1, 1],
  tarantula: [0, 0, 1, 1],
  pillars: [0.22, 0.03, 0.77, 0.82],
};
/** Published a little wider than the other two: the part they share. */
const PART = { casa_v: [0.001, 0.001, 0.972, 0.998] };

const path = (k) => `${SRC}/${k}${FILES[k].slice(-4)}`;
for (const [k, url] of Object.entries(FILES)) {
  if (existsSync(path(k))) continue;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  writeFileSync(path(k), Buffer.from(await r.arrayBuffer()));
}

const cut = (w, h, [l, t, cw, ch]) => ({ left: Math.round(l * w), top: Math.round(t * h), width: Math.min(w - Math.round(l * w), Math.round(cw * w)), height: Math.min(h - Math.round(t * h), Math.round(ch * h)) });

/** Hubble's Pillars on Webb's frame (both 1000 wide): turn (rad), scale, and where Hubble's (607, 275) falls. */
async function pillarsVisible() {
  const [a, k, tx, ty] = [(42.353 * Math.PI) / 180, 1.27919, 932.09, 397.16];
  const F = 2.7;
  const [W, H] = [2700, 2544];
  const S = 4;
  const { data, info } = await sharp(path('pillars_v'), raw).resize({ width: 1000 * S }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(W * H * 3);
  const [c, s] = [Math.cos(a) / k, Math.sin(a) / k];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [dx, dy] = [x / F - tx, y / F - ty];
      const u = (c * dx + s * dy + 607) * S;
      const v = (-s * dx + c * dy + 275) * S;
      const [i, j] = [Math.floor(u), Math.floor(v)];
      if (i < 0 || j < 0 || i >= info.width - 1 || j >= info.height - 1) continue;
      const [fu, fv] = [u - i, v - j];
      for (let ch = 0; ch < 3; ch++) {
        const at = (p, q) => data[(q * info.width + p) * 3 + ch];
        out[(y * W + x) * 3 + ch] = (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
      }
    }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

for (const id of Object.keys(CROP)) {
  let size;
  for (const b of ['i', 'x', 'v']) {
    const k = `${id}_${b}`;
    let img = k === 'pillars_v' ? await pillarsVisible() : path(k);
    if (PART[k]) {
      const m = await sharp(img, raw).metadata();
      img = await sharp(img, raw).extract(cut(m.width, m.height, PART[k])).png().toBuffer();
    }
    const m = await sharp(img, raw).metadata();
    const box = cut(m.width, m.height, CROP[id]);
    size ??= box.width >= box.height ? { width: LONG, height: Math.round((LONG * box.height) / box.width) } : { height: LONG, width: Math.round((LONG * box.width) / box.height) };
    const r = await sharp(img, raw).extract(box).resize({ ...size, fit: 'fill' }).flatten().toColourspace('srgb').jpeg({ quality: 86, mozjpeg: true }).toFile(`${OUT}/${id}_${b}.jpg`);
    console.log(k, `${r.width}×${r.height}`, `${Math.round(r.size / 1024)} kB`);
  }
}
