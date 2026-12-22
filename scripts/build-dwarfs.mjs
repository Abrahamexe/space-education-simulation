// Shapes of the Local Group's dwarf galaxies that have no photograph of their own in the app:
// McConnachie 2012 (AJ 144, 4; VizieR J/AJ/144/4): half-light radius, ellipticity, position angle,
// luminosity and metallicity. Writes src/data/generated/dwarfs.json (read by galaxy/objects/DwarfStars.ts).
// Run after build-universe.mjs and build-localgroup.mjs: node scripts/build-dwarfs.mjs

import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/universe/dwarfshapes.tsv';
const GEN = 'src/data/generated';
const URL_ = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/AJ/144/4/catalog&-out.max=unlimited&-out=Name,MType,D,VMag,R2,Ell,PA,%5BFe/H%5D';

if (!existsSync(SRC)) {
  const r = await fetch(URL_);
  const text = await r.text();
  if (!r.ok || text.includes('#INFO	Error=')) throw new Error(`VizieR: ${r.status}`);
  writeFileSync(SRC, text);
}
const json = (f) => JSON.parse(readFileSync(`${GEN}/${f}.json`, 'utf8'));
const photos = new Set(json('localgroup').galaxies.map((g) => g.name));
const onMap = new Set(json('universe').localGroup.map((g) => g.name));
const measured = json('lgevidence').dwarfs;

const num = (s) => (s?.trim() ? Number(s) : null);
const out = [];
for (const line of readFileSync(SRC, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).slice(3)) {
  const [name, type, d, mv, rh, ell, pa, feh] = line.split('\t').map((s) => s.trim());
  if (photos.has(name) || !onMap.has(name) || !num(rh) || num(mv) === null) continue;
  // The same galaxy in the Local Group scene's list (its names are spelled differently).
  const same = measured.filter((m) => m.rhPc === num(rh) && m.mv === num(mv) && m.distKpc === num(d));
  out.push({ name, type, mv: num(mv), rhPc: num(rh), ell: num(ell), pa: num(pa), feh: num(feh), ...(same.length === 1 ? { id: same[0].id } : {}) });
}
writeFileSync(`${GEN}/dwarfs.json`, `[\n${out.map((o) => `  ${JSON.stringify(o)}`).join(',\n')}\n]\n`);
console.log('dwarfs', out.length, 'also in the Local Group scene', out.filter((o) => o.id).length);
