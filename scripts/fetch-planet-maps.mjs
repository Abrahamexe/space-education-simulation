// Source maps of the Solar System's surfaces → assets-src/planets (not committed).
//   - 8K maps by Solar System Scope (CC BY 4.0), as hosted on Wikimedia Commons.
//   - Global mosaics of moons and dwarf planets by USGS Astrogeology / NASA (public domain), over WMS.
// Then `node scripts/build-planet-maps.mjs`. Files already there are kept.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'assets-src/planets';
const UA = process.env.FETCH_UA ?? 'image-fetch/1.0';
mkdirSync(OUT, { recursive: true });

const commons = (name) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}`;
const COMMONS = [
  ...['earth daymap', 'earth nightmap', 'earth clouds', 'moon', 'mars', 'mercury', 'jupiter', 'saturn'].map((n) => [`sss_${n.replace(/ /g, '_')}.jpg`, `Solarsystemscope texture 8k ${n}.jpg`]),
  ['sss_saturn_ring.png', 'Solarsystemscope texture 8k saturn ring alpha.png'],
  ['enceladus_c.jpg', 'Enceladus Color Map.jpg'],
  ['dione_c.jpg', 'Dione Color Map.jpg'],
  ['rhea_c.jpg', 'Rhea Color Map.jpg'],
  ['tethys_c.jpg', 'Tethys Color Map.jpg'],
  ['mimas_c.jpg', 'Mimas Color Map.jpg'],
  ['iapetus_c.jpg', 'Iapetus Color Map.jpg'],
  ['triton_c.jpg', 'Triton Map.jpg'],
  ['charon_c.jpg', 'Cpmap cyl PS717 HR 180.jpg'],
];
const USGS = [
  ['io', 'jupiter/io', 'SSI_VGR_color'],
  ['europa', 'jupiter/europa', 'GALILEO_VOYAGER'],
  ['ganymede', 'jupiter/ganymede', 'GALILEO_VOYAGER'],
  ['callisto', 'jupiter/callisto', 'GALILEO_VOYAGER'],
  ['titan', 'saturn/titan', 'CASSINI'],
  ['mimas', 'saturn/mimas', 'CASSINI_MIMAS_MOSAIC'],
  ['tethys', 'saturn/tethys', 'CASSINI'],
  ['iapetus', 'saturn/iapetus', 'CASSINI_VOYAGER'],
  ['rhea', 'saturn/rhea', 'CASSINI_VOYAGER'],
  ['phoebe', 'saturn/phoebe', 'CASSINI'],
  ['triton', 'neptune/triton', 'TRITON_VOYAGER2'],
  ['pluto', 'pluto/pluto', 'NEWHORIZONS_PLUTO_MOSAIC'],
  ['charon', 'pluto/charon', 'NEWHORIZONS_CHARON_MOSAIC'],
  ['phobos', 'mars/phobos', 'VIKING'],
  ['deimos', 'mars/deimos', 'VIKING'],
];
const usgs = (map, layer) =>
  `https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/${map}_simp_cyl.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${layer}&STYLES=&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=4096&HEIGHT=2048&FORMAT=image/png`;

async function get(file, url, tries = 4) {
  const out = `${OUT}/${file}`;
  if (existsSync(out)) return console.log('kept', file);
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(150_000) });
      if (r.status === 404) return console.log('missing', file);
      const type = r.headers.get('content-type') ?? '';
      if (r.ok && type.startsWith('image/')) {
        const b = Buffer.from(await r.arrayBuffer());
        writeFileSync(out, b);
        return console.log('ok', file, (b.length / 1e6).toFixed(1), 'MB');
      }
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
  }
  console.log('FAILED', file);
}

await Promise.all([
  (async () => {
    for (const [f, n] of COMMONS) {
      await get(f, commons(n));
      await new Promise((r) => setTimeout(r, 1200));
    }
  })(),
  (async () => {
    for (let i = 0; i < USGS.length; i += 3) await Promise.all(USGS.slice(i, i + 3).map(([id, m, l]) => get(`${id}.png`, usgs(m, l))));
  })(),
]);
