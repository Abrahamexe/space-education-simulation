// Local Group galaxy pictures for the universe map: real photos (Wikimedia
// Commons: ESO / NOIRLab / ESA CC BY, NASA public domain, G. Donatiello CC0),
// sky background removed, saved with alpha, and scaled from the measured
// half-light radius of the picture to the catalogue's (McConnachie 2012 R_h,
// pc) so every galaxy is drawn at its true size.
// Output: public/textures/localgroup/<id>.webp, src/data/generated/localgroup.json
// Run: node scripts/build-localgroup.mjs
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const UA = { 'User-Agent': process.env.FETCH_UA ?? 'space-education-simulation/1.0 (https://github.com/Abrahamexe/space-education-simulation)' };
const SRC = 'assets-src/localgroup';
const OUT = 'public/textures/localgroup';
const OUT_JSON = 'src/data/generated/localgroup.json';
for (const d of [SRC, OUT]) mkdirSync(d, { recursive: true });

/**
 * name: as in universe.json; rh: half-light radius (pc), catalogue or (big ones) literature; px: output size.
 * M31/M33/LMC: the photos' light is bulge-dominated, so rh is set from the visible disc instead.
 */
const LEGACY = 'CDS/P/DESI-Legacy-Surveys/DR10/color';
const DSS2 = 'CDS/P/DSS2/color';
const PS1 = 'CDS/P/PanSTARRS/DR1/color-i-r-g';

const GALAXIES = [
  { id: 'm31', name: 'Andromeda (M31)', file: 'File:Andromeda Galaxy (with h-alpha).jpg', rh: 9000, wPc: 50_000, px: 1536, big: true, credit: 'Adam Evans (CC BY 2.0)' },
  // The VST field is 66.7' wide: its scale is known.
  { id: 'm33', name: 'Üçgen (M33)', url: 'https://cdn.eso.org/images/large/eso1424a.jpg', rh: 5000, wPc: 16_300, px: 1536, big: true, credit: 'ESO (CC BY 4.0)' },
  { id: 'lmc', name: 'Büyük Macellan Bulutu', file: 'File:LMC snapped by the ESO 1-metre Schmidt telescope.jpg', rh: 2800, px: 1536, big: true, credit: 'ESO (CC BY 4.0)' },
  { id: 'smc', name: 'Küçük Macellan Bulutu', file: 'File:SMC - Noirlab2030b.jpg', rh: 1100, px: 1536, big: true, credit: 'CTIO/NOIRLab/NSF/AURA/SMASH (CC BY 4.0)' },
  { id: 'm32', name: 'M32', file: 'File:Messier 32 from Hubble.jpg', rh: 110, px: 768, even: [1, 0.86, 0.68], credit: 'NASA/ESA' },
  { id: 'ngc205', name: 'NGC 205', file: 'File:NGC 205 (M110) (noao-n205block).jpg', rh: 590, px: 768, credit: 'KPNO/NOIRLab/NSF/AURA/Adam Block (CC BY 4.0)' },
  // `even`: the survey's colour is patchy over a bright faint-edged body; its light is kept, coloured
  // evenly like the old stars it comes from.
  { id: 'ngc185', name: 'NGC 185', hips: { survey: PS1, ra: 9.7415, dec: 48.3374, fovDeg: 0.27, px: 2400 }, even: [1, 0.88, 0.72], dMpc: 0.617, px: 768, credit: 'Pan-STARRS1 (STScI) via CDS hips2fits' },
  { id: 'ngc147', name: 'NGC 147', hips: { survey: PS1, ra: 8.3005, dec: 48.5089, fovDeg: 0.27, px: 1600 }, even: [1, 0.88, 0.72], dMpc: 0.676, px: 768, credit: 'Pan-STARRS1 (STScI) via CDS hips2fits' },
  { id: 'ngc6822', name: 'NGC 6822', file: 'File:Euclid’s view of irregular galaxy NGC 6822 ESA25170768.tiff', rh: 354, px: 768, credit: 'ESA/Euclid/Euclid Consortium/NASA (CC BY-SA 3.0 IGO)' },
  { id: 'ic1613', name: 'IC 1613', file: 'File:Dwarf galaxy IC 1613.jpg', rh: 1496, px: 768, credit: 'ESO (CC BY 4.0)' },
  { id: 'ic10', name: 'IC 10', file: 'File:The Local Group dwarf galaxy IC 10 (noao-IC10).jpg', rh: 612, px: 768, credit: 'P. Massey/Lowell, K. Olsen/NOIRLab (CC BY 4.0)' },
  { id: 'wlm', name: 'WLM (Wolf-Lundmark-Melotte)', file: 'File:Wolf-Lundmark-Melotte - Noao-wlm.jpg', rh: 2111, px: 768, credit: 'Local Group Survey Team, T.A. Rector/NOIRLab (CC BY 4.0)' },
  { id: 'ngc55', name: 'NGC 55', file: 'File:Irregular Galaxy NGC 55 (ESO 0914a).jpg', rh: 2900, px: 768, credit: 'ESO (CC BY 4.0)' },
  { id: 'ngc300', name: 'NGC 300', file: 'File:View of the southern spiral NGC 300.jpg', rh: 3025, px: 768, credit: 'ESO (CC BY 4.0)' },
  { id: 'sexa', name: 'Sextans A', file: 'File:The Local Group dwarf galaxy Sextans A (noao-sexa).jpg', rh: 1029, px: 768, credit: 'P. Massey/Lowell, K. Olsen/NOIRLab (CC BY 4.0)' },
  { id: 'sexb', name: 'Sextans B', file: 'File:The Local Group dwarf galaxy Sextans B (noao-sexb).jpg', rh: 440, px: 768, credit: 'P. Massey/Lowell, K. Olsen/NOIRLab (CC BY 4.0)' },
  { id: 'fornax', name: 'Fornax', file: 'File:Fornax dwarf galaxy.jpg', rh: 710, px: 768, credit: 'ESO/Digitized Sky Survey 2 (CC BY 4.0)' },
  { id: 'sculptor', name: 'Sculptor', file: 'File:Sculptor Dwarf Galaxy ESO.jpg', rh: 283, px: 768, credit: 'ESO (CC BY 4.0)' },
  { id: 'ngc3109', name: 'NGC 3109', file: 'File:NGC 3109 imaged by the Dark Energy Camera.jpg', rh: 1626, px: 768, credit: 'DES/DOE/FNAL/DECam/CTIO/NOIRLab/NSF/AURA (CC BY 4.0)' },
  { id: 'ic5152', name: 'IC 5152', file: 'File:IC 5152 imaged by Legacy Surveys.jpg', rh: 550, px: 768, credit: 'Legacy Surveys/D. Lang (CC BY 4.0)' },
  // No usable photograph on Commons: survey cut-outs (CDS hips2fits, TAN, north up, east left).
  // The field is known, so the scale is exact: wPc = field × distance (McConnachie 2012).
  { id: 'ddo125', name: 'DDO 125', hips: { survey: LEGACY, ra: 186.9204, dec: 43.4956, fovDeg: 0.09, px: 2048 }, dMpc: 2.582, px: 768, credit: 'DESI Legacy Imaging Surveys (CC BY 4.0) via CDS hips2fits' },
  { id: 'ddo190', name: 'DDO 190', hips: { survey: LEGACY, ra: 216.1808, dec: 44.5258, fovDeg: 0.1, px: 2048 }, dMpc: 2.793, px: 768, credit: 'DESI Legacy Imaging Surveys (CC BY 4.0) via CDS hips2fits' },
  { id: 'ngc4163', name: 'NGC 4163', hips: { survey: LEGACY, ra: 183.0379, dec: 36.1692, fovDeg: 0.1, px: 2048 }, dMpc: 2.858, px: 768, credit: 'DESI Legacy Imaging Surveys (CC BY 4.0) via CDS hips2fits' },
  // South of the Legacy footprint: DSS2.
  { id: 'ic4662', name: 'IC 4662', hips: { survey: DSS2, ra: 266.7867, dec: -64.6417, fovDeg: 0.1, px: 1024 }, dMpc: 2.443, px: 768, credit: 'DSS2 (STScI/NASA/AURA, Caltech/Palomar, UKSTU) via CDS hips2fits' },
  { id: 'ic3104', name: 'IC 3104', hips: { survey: DSS2, ra: 184.6917, dec: -79.7261, fovDeg: 0.12, px: 1024 }, dMpc: 2.27, px: 768, credit: 'DSS2 (STScI/NASA/AURA, Caltech/Palomar, UKSTU) via CDS hips2fits' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(params) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  u.search = new URLSearchParams({ action: 'query', format: 'json', ...params });
  for (let i = 0; ; i++) {
    const r = await fetch(u, { headers: UA });
    if (r.ok) return r.json();
    if (i > 4) throw new Error(`${r.status} ${u}`);
    await sleep(4000);
  }
}

async function download(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if (i > 4) throw new Error(`${r.status} ${url}`);
    await sleep(5000);
  }
}

/** One colour for the whole picture (rgb), its brightness kept; the Milky Way's own stars in front dimmed. */
async function even(img, rgb) {
  if (!rgb) return img;
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: info.width, height: info.height, channels: 3 } };
  const small = await sharp(data, raw).resize({ width: Math.round(info.width / 3) }).median(21).blur(2).toBuffer({ resolveWithObject: true });
  const body = await sharp(small.data, { raw: { width: small.info.width, height: small.info.height, channels: 3 } }).resize(info.width, info.height, { fit: 'fill' }).raw().toBuffer();
  for (let i = 0; i < data.length; i++) data[i] = Math.min(data[i], body[i] * 1.2 + 14);
  for (let i = 0; i < data.length; i += 3) {
    const l = Math.max(0, (data[i] + data[i + 1] + data[i + 2]) / 3 - 14) * 1.3;
    for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, l * (rgb[c] + (1 - rgb[c]) * Math.min(1, l / 255)));
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
}

const out = [];
const only = process.argv.slice(2);
const before = only.length ? JSON.parse(readFileSync(OUT_JSON, 'utf8')).galaxies : [];
for (const g of GALAXIES) {
  // node scripts/build-localgroup.mjs m32 …: only these; the others keep what they have.
  const kept = only.length && !only.includes(g.id) && before.find((x) => x.id === g.id);
  if (kept) {
    out.push(kept);
    continue;
  }
  const src = `${SRC}/${g.id}.jpg`;
  if (!existsSync(src) && g.hips) {
    const h = g.hips;
    const u = new URL('https://alasky.cds.unistra.fr/hips-image-services/hips2fits');
    u.search = new URLSearchParams({ hips: h.survey, ra: String(h.ra), dec: String(h.dec), fov: String(h.fovDeg), width: String(h.px), height: String(h.px), projection: 'TAN', format: 'jpg' });
    console.log('downloading', g.id);
    await even(sharp(await download(u)), g.even).then((s) => s.jpeg({ quality: 92 }).toFile(src));
    await sleep(1500);
  } else if (!existsSync(src) && g.url) {
    console.log('downloading', g.id);
    await sharp(await download(g.url), { limitInputPixels: false }).resize({ width: 4096 }).jpeg({ quality: 94 }).toFile(src);
  } else if (!existsSync(src)) {
    // A 3000 px rendering from Commons (originals reach 30k px).
    const d = await api({ titles: g.file, prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '3000' });
    const info = Object.values(d.query.pages)[0].imageinfo?.[0];
    if (!info) throw new Error(`no image ${g.file}`);
    const url = info.width > 3000 ? info.thumburl : info.url;
    console.log('downloading', g.id);
    const buf = await download(url);
    // M32's picture was taken in ultraviolet: shown in the yellow its old stars have.
    await even(sharp(buf), g.even).then((s) => s.jpeg({ quality: 92 }).toFile(src));
    await sleep(800);
  }
  // Square, centred working copy.
  const meta = await sharp(src).metadata();
  const side = Math.min(meta.width, meta.height);
  const left = Math.floor((meta.width - side) / 2);
  const top = Math.floor((meta.height - side) / 2);
  // Never upscaled: a small original stays its own size.
  const N = Math.min(g.px, side);
  const { data } = await sharp(src)
    .extract({ left, top, width: side, height: side })
    .resize(N, N)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sky level: a low percentile of luminance per channel.
  const lum = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) lum[i] = 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  const sorted = Float32Array.from(lum).sort();
  const sky = sorted[Math.floor(sorted.length * 0.35)];
  const noise = Math.max(sorted[Math.floor(sorted.length * 0.6)] - sky, 2);
  const rgba = Buffer.alloc(N * N * 4);
  const w = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      // Edge vignette: the frame's border never shows.
      const r = Math.hypot((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5) * 2;
      const vig = 1 - Math.min(1, Math.max(0, (r - 0.7) / 0.28));
      const v = Math.max(0, lum[i] - sky);
      const a = Math.min(1, v / (noise * 6)) * vig;
      // Colour with the sky taken out, premultiplied by alpha.
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(Math.max(0, data[i * 3 + c] - sky) * vig);
      rgba[i * 4 + 3] = Math.round(a * 255);
      w[i] = v * vig;
    }
  // Half-light radius (fraction of the width) about the light-weighted centre.
  let sw = 0;
  let cx = 0;
  let cy = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = w[y * N + x];
      sw += v;
      cx += v * x;
      cy += v * y;
    }
  cx /= sw;
  cy /= sw;
  const rs = [];
  for (let y = 0; y < N; y += 2)
    for (let x = 0; x < N; x += 2) {
      const v = w[y * N + x];
      if (v > 0) rs.push([Math.hypot(x - cx, y - cy), v]);
    }
  rs.sort((a, b) => a[0] - b[0]);
  const total = rs.reduce((s, r) => s + r[1], 0);
  let acc = 0;
  let r50 = 0;
  for (const [r, v] of rs) {
    acc += v;
    if (acc >= total / 2) {
      r50 = r;
      break;
    }
  }
  let r90 = r50;
  acc = 0;
  for (const [r, v] of rs) {
    acc += v;
    if (acc >= total * 0.9) {
      r90 = r;
      break;
    }
  }
  // Shape from the light's second moments (the brightest pixels only: sky noise and halo light
  // would round it off). Major axis angle CCW from +x with y up, axis ratio b/a.
  const sortedW = Float32Array.from(w).sort();
  const wCut = sortedW[Math.floor(sortedW.length * 0.9)];
  let mxx = 0;
  let myy = 0;
  let mxy = 0;
  let mw = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = w[y * N + x];
      if (v < wCut) continue;
      const dx = x - cx;
      const dy = cy - y;
      mxx += v * dx * dx;
      myy += v * dy * dy;
      mxy += v * dx * dy;
      mw += v;
    }
  mxx /= mw;
  myy /= mw;
  mxy /= mw;
  const tr = (mxx + myy) / 2;
  const det = Math.sqrt(((mxx - myy) / 2) ** 2 + mxy * mxy);
  const majorDeg = (0.5 * Math.atan2(2 * mxy, mxx - myy) * 180) / Math.PI;
  const q = Math.sqrt(Math.max(tr - det, 0) / Math.max(tr + det, 1e-9));

  const r50frac = r50 / N;
  // Pc across the square: from the published width of the whole picture (galaxy view), else
  // from the catalogue half-light radius.
  if (g.hips) g.wPc = (g.hips.fovDeg * Math.PI / 180) * g.dMpc * 1e6;
  const widthPc = g.wPc ? (g.wPc * side) / meta.width : g.rh / Math.max(r50frac, 0.02);
  await sharp(rgba, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 76, alphaQuality: 80 }).toFile(`${OUT}/${g.id}.webp`);
  // The whole picture for the 3-D version up close (universe map): 1K and up to 4K, never upscaled.
  // Dense star fields compress badly: the dwarfs' close-up picture stops at 2.5K.
  for (const [suffix, max] of [['1k', 1024], ['4k', g.big ? 4096 : 2560]]) {
    await sharp(src)
      .resize({ width: Math.min(max, meta.width), height: Math.min(max, meta.height), fit: 'inside' })
      .jpeg({ quality: suffix === '1k' ? 88 : 80, mozjpeg: true })
      .toFile(`${OUT}/${g.id}_${suffix}.jpg`);
  }
  const fullW = (widthPc * meta.width) / side;
  out.push({
    id: g.id,
    name: g.name,
    file: `${g.id}.webp`,
    widthPc: Math.round(widthPc),
    centre: [+(cx / N).toFixed(3), +(cy / N).toFixed(3)],
    // The whole picture: its width (pc), aspect and the light centre (fractions, y down).
    full: {
      widthPc: Math.round(fullW),
      aspect: +(meta.width / meta.height).toFixed(4),
      anchor: [+((left + (cx / N) * side) / meta.width).toFixed(4), +((top + (cy / N) * side) / meta.height).toFixed(4)],
    },
    majorDeg: +majorDeg.toFixed(1),
    axisRatio: +q.toFixed(3),
    // Radius holding 90% of the light, in widths of the whole picture.
    r90: +((r90 / N) * (side / meta.width)).toFixed(4),
    credit: g.credit,
  });
  console.log(g.id.padEnd(9), 'r50', r50frac.toFixed(3), 'width kpc', (widthPc / 1000).toFixed(1), 'PA', majorDeg.toFixed(0), 'q', q.toFixed(2));
}
writeFileSync(OUT_JSON, JSON.stringify({ note: 'Generated by scripts/build-localgroup.mjs', galaxies: out }, null, 1));
console.log('wrote', OUT_JSON);
