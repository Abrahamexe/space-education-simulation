// One-off: download deep-sky images (public domain, Wikimedia Commons) and
// make a 4K (long side) texture plus a 1K copy used for sampling/preview.
// Run: node scripts/fetch-deepsky.mjs [id ...]
import sharp from 'sharp';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';

// FETCH_UA overrides the client name sent to Wikimedia / ESA.
const UA = { 'User-Agent': process.env.FETCH_UA ?? 'space-education-simulation/1.0 (https://github.com/Abrahamexe/space-education-simulation)' };
const SRC = 'assets-src/deepsky';
const OUT = 'public/textures/deepsky';
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT, { recursive: true });

const FILES = {
  crab: 'File:Crab_Nebula.jpg',
  orion: 'File:Orion_Nebula_-_Hubble_2006_mosaic_18000.jpg',
  pillars: 'File:Pillars_of_Creation_(NIRCam_Image).jpg',
  ring: 'File:Ring_Nebula_(NIRCam_Image).png',
  carina: 'File:NASA’s Webb Reveals Cosmic Cliffs, Glittering Landscape of Star Birth.jpg',
  southernring: 'File:Southern Ring Nebula (NIRCam Image).png',
  helix: 'File:NGC7293 (2004).jpg',
  catseye: 'File:NGC6543.jpg',
  butterfly: 'File:NGC 6302 Hubble 2009.full.jpg',
  horsehead: 'File:Horsehead-Hubble.jpg',
  casa: 'File:Cassiopeia A (MIRI Image).jpg',
  etacar: 'File:Eta Carinae.jpg',
  westerlund2: 'File:NASA Unveils Celestial Fireworks as Official Hubble 25th Anniversary Image.jpg',
  lagoon: 'File:Lagoon Nebula (Visible-light View) (2018-21-4150).png',
  veil: 'File:Ultraviolet image of the Cygnus Loop Nebula crop.jpg',
  trifid: 'File:The Day of the Trifid Nebula.png',
  // 2026-11-25 additions (public domain or CC BY 4.0; see docs/CREDITS.md).
  rosette: 'File:Rosette Nebula Captured with DECam (noirlab2424a).jpg',
  crescent: 'File:Crescent, NGC 6888 (noao-04494).jpg',
  bubble: 'File:The Bubble Nebula - NGC 7635 - Heic1608a.jpg',
  dumbbell: 'File:M27, NGC 6853, Dumbbell Nebula (noao-02674).jpg',
  eskimo: 'File:Ngc2392.jpg',
  hourglass: 'File:Planetary Nebula MyCn18- An Hourglass Pattern Around a Dying Star (1996-07-397).jpg',
  heart: 'File:Heart Nebula -IC 1805, Sh2-190.jpg',
  northamerica: 'File:NGC 7000- The North America Nebula and the Pelican Nebula (noao-n7000mosblock).jpg',
  tycho: 'File:Tycho-supernova-xray.jpg',
  kepler: "File:Kepler's Supernova Remnant- A Star's Death Comes to Life (2007-kepler - kepler).tiff",
  // 2026-12-07 additions: variable, runaway and star-forming (public domain, CC0 or CC BY 4.0).
  rspup: 'File:RS Puppis.jpg',
  zetaoph: 'File:Zeta Oph Runaway Star.jpg',
  aeaur: 'File:Flaming Star Nebula, IC 405.png',
  carinaneb: 'File:The spectacular star-forming Carina Nebula imaged by the VLT Survey Telescope.jpg',
  eagle: 'File:Eagle Nebula from ESO.jpg',
  rhooph: 'File:Rho Ophiuchi (NIRCam Image) (2023-128).png',
  taurus: 'File:Taurus molecular cloud (eso1209ec).jpg',
  // 2026-12-08 third round (CC BY 4.0: ESO, NOIRLab, ESA/Webb).
  coalsack: 'File:Part of the Coalsack Nebula.jpg',
  ttauri: 'File:T Tauri in NGC 1555 (noao-ttau).jpg',
  westerlund1: 'File:Westerlund 1 Star Cluster as Seen by the James Webb Space Telescope (JWST).jpg',
};

/** Straight from ESA/Hubble (CC BY 4.0, credit ESA/Hubble & NASA): id → esahubble.org image id. */
const ESA_HUBBLE = {
  boomerang: 'heic0301a',
  redrectangle: 'potw1007a',
  sn1987a: 'heic1704a',
  egg: 'heic2604a',
};

/** Straight from ESO's archive (CC BY 4.0, credit ESO): id → full image URL. */
const DIRECT = {
  barnard68: 'https://cdn.eso.org/images/large/eso0102b.jpg',
  fomalhaut: 'https://cdn.esawebb.org/archives/images/large/weic2312a.jpg',
  tarantula: 'https://cdn.esawebb.org/archives/images/large/weic2212a.jpg',
  hltau: 'https://cdn.eso.org/images/large/eso1436a.jpg',
};

/** Source crops [left, top, width, height] in source pixels: drop captions and frames. */
const CROP = {
  hourglass: [30, 10, 1993, 2012],
};

/** Published mirror-reversed (found by matching the stars to DSS2): turned back. */
const MIRRORED = new Set(['crescent']);

async function info(title) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  u.search = new URLSearchParams({ action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|size', format: 'json' });
  const d = await (await fetch(u, { headers: UA })).json();
  return Object.values(d.query.pages)[0].imageinfo[0];
}

async function thumb(title, width) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  u.search = new URLSearchParams({ action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(width), format: 'json' });
  const d = await (await fetch(u, { headers: UA })).json();
  const i = Object.values(d.query.pages)[0].imageinfo[0];
  return i.thumburl ?? i.url;
}

const sizes = {};
const only = process.argv.slice(2);
for (const [id, title] of [
  ...Object.entries(FILES),
  ...Object.entries(ESA_HUBBLE).map(([k, v]) => [k, `esahubble:${v}`]),
  ...Object.entries(DIRECT).map(([k, v]) => [k, `url:${v}`]),
]) {
  if (only.length && !only.includes(id)) continue;
  const src = `${SRC}/${id}_src.jpg`;
  if (!existsSync(src) && title.startsWith('url:')) {
    const r = await fetch(title.slice(4), { headers: UA });
    if (!r.ok) throw new Error(`${r.status} ${title}`);
    await sharp(Buffer.from(await r.arrayBuffer()), { limitInputPixels: false }).resize({ width: 8192, height: 8192, fit: 'inside', withoutEnlargement: true }).flatten().jpeg({ quality: 95 }).toFile(src);
  } else if (!existsSync(src) && title.startsWith('esahubble:')) {
    const r = await fetch(`https://cdn.esahubble.org/archives/images/large/${title.slice(10)}.jpg`, { headers: UA });
    if (!r.ok) throw new Error(`${r.status} ${title}`);
    await sharp(Buffer.from(await r.arrayBuffer()), { limitInputPixels: false }).resize({ width: 8192, height: 8192, fit: 'inside', withoutEnlargement: true }).flatten().jpeg({ quality: 95 }).toFile(src);
  } else if (!existsSync(src)) {
    await new Promise((r) => setTimeout(r, 2500)); // Commons API rate limit
    const { width, height } = await info(title);
    // Long side 4096 (or the original if smaller).
    const long = Math.max(width, height);
    const w = Math.round((Math.min(4096, long) * width) / long);
    const url = await thumb(title, w);
    const buf = Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer());
    let img = sharp(buf, { limitInputPixels: false });
    if (CROP[id]) {
      const [left, top, width, height] = CROP[id];
      img = img.extract({ left, top, width, height });
    }
    await img.jpeg({ quality: 95 }).toFile(src);
  }
  const meta = await sharp(src).metadata();
  const long = Math.max(meta.width, meta.height);
  const hi = await sharp(src).flop(MIRRORED.has(id)).resize({ width: Math.round((Math.min(4096, long) * meta.width) / long) }).jpeg({ quality: 90, mozjpeg: true }).toFile(`${OUT}/${id}_4k.jpg`);
  const lo = await sharp(src).flop(MIRRORED.has(id)).resize({ width: Math.round((1024 * meta.width) / long) }).jpeg({ quality: 88, mozjpeg: true }).toFile(`${OUT}/${id}_1k.jpg`);
  sizes[id] = [hi.width, hi.height];
  console.log(id.padEnd(13), `${hi.width}x${hi.height}`, `${(hi.size / 1024).toFixed(0)} KB`, `1k ${lo.width}x${lo.height}`);
}
writeFileSync(`${SRC}/sizes${only.length ? '-' + only.join('-') : ''}.json`, JSON.stringify(sizes, null, 1));
