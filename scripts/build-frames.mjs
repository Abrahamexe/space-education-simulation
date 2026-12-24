/**
 * The photographs of "Ünlü kareler" (public/data/frames/*.webp), from NASA's image library.
 * Usage: node scripts/build-frames.mjs
 */
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';

const PICTURES = {
  crescents77: 'PIA00013',
  jupiter79: 'PIA00144',
  neptune89: 'PIA01492',
  triton89: 'PIA02215',
  dot90: 'PIA23645',
  mars07: 'PIA10244',
  saturn13: 'PIA17172',
  pluto15: 'PIA19952',
  epic15: 'GSFC_20171208_Archive_e000670',
  earthset26: 'art002e009287',
  eclipse26: 'art002e009301',
};
const OUT = 'public/data/frames';
const MAX = 2400;

mkdirSync(OUT, { recursive: true });
for (const [name, id] of Object.entries(PICTURES)) {
  const list = await fetch(`https://images-api.nasa.gov/asset/${id}`).then((r) => r.json());
  const links = list.collection.items.map((x) => x.href.replace('http:', 'https:'));
  const link = links.find((x) => /~orig\.(jpe?g|png)$/i.test(x)) ?? links.find((x) => /~large\.jpg$/.test(x)) ?? links.find((x) => /~orig/.test(x));
  const data = Buffer.from(await fetch(encodeURI(link)).then((r) => r.arrayBuffer()));
  const img = sharp(data, { limitInputPixels: false }).rotate();
  const meta = await img.metadata();
  const file = `${OUT}/${name}.webp`;
  await img.resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88, effort: 5 }).toFile(file);
  console.log(name, id, `${meta.width}x${meta.height}`, `${(statSync(file).size / 1024).toFixed(0)} KB`);
}
