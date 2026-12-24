// One-off: download extragalactic images (Wikimedia Commons; NASA/ESA/CSA
// public domain, ESA/Hubble and ESO CC BY 4.0, a few CC BY 2.0 / 4.0
// amateur mosaics, see docs/CREDITS.md) and make a 4K (long side) texture
// plus a 1K copy used for sampling/preview.
// Run: node scripts/fetch-extragalactic.mjs [id ...]
import sharp from 'sharp';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

// FETCH_UA overrides the client name sent to Wikimedia / ESA.
const UA = { 'User-Agent': process.env.FETCH_UA ?? 'space-education-simulation/1.0 (https://github.com/Abrahamexe/space-education-simulation)' };
const SRC = 'assets-src/extragalactic';
const OUT = 'public/textures/extragalactic';
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT, { recursive: true });

const FILES = {
  m31: 'File:Andromeda Galaxy (with h-alpha).jpg',
  m51: 'File:Messier51 sRGB.jpg',
  m101: 'File:M101 hires STScI-PRC2006-10a.jpg',
  m104: 'File:M104 ngc4594 sombrero galaxy hi-res.jpg',
  m87: 'File:M87 jet.jpg',
  cena: "File:Composite of Centaurus A revealing lobes and jets from galaxy's black hole (eso0903a-h).jpg",
  ngc1300: 'File:Hubble2005-01-barred-spiral-galaxy-NGC1300.jpg',
  cartwheel: 'File:Cartwheel Galaxy (NIRCam and MIRI Composite Image) (weic2211a).jpeg',
  stephan: "File:Stephan's Quintet taken by James Webb Space Telescope.jpg",
  antennae: 'File:Antennae galaxies xl.jpg',
  m82: 'File:M82 HST ACS 2006-14-a-large web.jpg',
  hoag: "File:Hoag's object.jpg",
  smacs: "File:Webb's First Deep Field.jpg",
  q3c273: 'File:Best image of bright quasar 3C 273 (10953173335).jpg',
  // 2026-12-07 additions.
  perseus: 'File:Euclid’s view of the Perseus cluster of galaxies ESA25170535.jpg',
  malin1: 'File:Malin 1 Legacy Survey DR10.png',
};

/** Straight from ESA/Hubble (CC BY 4.0, credit ESA/Hubble & NASA): id → esahubble.org image id. */
const ESA_HUBBLE = {
  tadpole: 'heic0206a',
  mice: 'heic0206b',
  arp220: 'heic0810bf',
  abell2744: 'heic1401a',
  abell370: 'heic1711a',
  horseshoe: 'potw1151a',
  // 2026-12-07 additions.
  m81: 'heic0710a',
  earendel: 'heic2203a',
  gw170817: 'heic1717c',
  // 2026-12-07 second round.
  m64: 'opo0404a',
  voorwerp: 'heic1102a',
  herculesa: 'opo1247a',
  phoenix: 'opo1944a',
  df2: 'heic1806a',
};

/**
 * Straight from the observatories' archives (CC BY 4.0 unless noted, docs/CREDITS.md): id → full
 * image URL. ESA/Webb, ESO, NOIRLab and ESA (Euclid: CC BY-SA 3.0 IGO).
 */
const DIRECT = {
  m33: 'https://cdn.eso.org/images/large/eso1424a.jpg',
  ngc1365: 'https://cdn.esawebb.org/archives/images/large/weic2403f.jpg',
  momz14: 'https://cdn.esawebb.org/archives/images/large/weic2603c.jpg',
  sculptor: 'https://cdn.eso.org/images/large/eso1007b.jpg',
  virgo: 'https://noirlab.edu/public/media/archives/images/large/noao-02346.jpg',
  elgordo: 'https://cdn.esawebb.org/archives/images/large/elgordo1.jpg',
  ngc253: 'https://cdn.eso.org/images/large/eso1152a.jpg',
};

/**
 * The galaxies of src/config/laniakea.ts: id → image URL, who made it, and the part round the galaxy that is
 * kept ([x, y, width, height] in pixels of the picture at most 8192 px long).
 */
const LANIAKEA = JSON.parse(readFileSync('scripts/laniakea-pictures.json', 'utf8'));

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

const sizes = {};
const only = process.argv.slice(2);
for (const [id, title] of [
  ...Object.entries(FILES),
  ...Object.entries(ESA_HUBBLE).map(([k, v]) => [k, `esahubble:${v}`]),
  ...Object.entries(DIRECT).map(([k, v]) => [k, `url:${v}`]),
  ...Object.entries(LANIAKEA).map(([k, v]) => [k, `url:${v.url}`]),
]) {
  if (only.length && !only.includes(id)) continue;
  const src = `${SRC}/${id}_src.jpg`;
  if (!existsSync(src) && title.startsWith('url:')) {
    const buf = await download(title.slice(4));
    await sharp(buf, { limitInputPixels: false }).resize({ width: 8192, height: 8192, fit: 'inside', withoutEnlargement: true }).flatten().jpeg({ quality: 95 }).toFile(src);
  } else if (!existsSync(src) && title.startsWith('esahubble:')) {
    const buf = await download(`https://cdn.esahubble.org/archives/images/large/${title.slice(10)}.jpg`);
    await sharp(buf, { limitInputPixels: false }).resize({ width: 8192, height: 8192, fit: 'inside', withoutEnlargement: true }).flatten().jpeg({ quality: 95 }).toFile(src);
  } else if (!existsSync(src)) {
    const d = await api({ titles: title, prop: 'imageinfo', iiprop: 'url|size' });
    const { width, height } = Object.values(d.query.pages)[0].imageinfo[0];
    const long = Math.max(width, height);
    const w = Math.round((Math.min(4096, long) * width) / long);
    const t = await api({ titles: title, prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(w) });
    const info = Object.values(t.query.pages)[0].imageinfo[0];
    const buf = await download(w < width ? info.thumburl : info.url);
    await sharp(buf, { limitInputPixels: false }).resize({ width: 8192, height: 8192, fit: 'inside', withoutEnlargement: true }).flatten().jpeg({ quality: 95 }).toFile(src);
    await sleep(1500);
  }
  const crop = LANIAKEA[id]?.crop;
  const picture = () => (crop ? sharp(src).extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[3] }) : sharp(src));
  const meta = crop ? { width: crop[2], height: crop[3] } : await sharp(src).metadata();
  const long = Math.max(meta.width, meta.height);
  const hi = await picture().resize({ width: Math.round((Math.min(4096, long) * meta.width) / long) }).jpeg({ quality: id in LANIAKEA ? 87 : 90, mozjpeg: true }).toFile(`${OUT}/${id}_4k.jpg`);
  const lo = await picture().resize({ width: Math.round((1024 * meta.width) / long) }).jpeg({ quality: 88, mozjpeg: true }).toFile(`${OUT}/${id}_1k.jpg`);
  sizes[id] = [hi.width, hi.height];
  console.log(id.padEnd(10), `${hi.width}x${hi.height}`, `${(hi.size / 1024).toFixed(0)} KB`, `1k ${lo.width}x${lo.height}`);
}
writeFileSync(`${SRC}/sizes${only.length ? '-' + only.join('-') : ''}.json`, JSON.stringify(sizes, null, 1));
