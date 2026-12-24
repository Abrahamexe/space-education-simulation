// Spacecraft models from NASA 3D Resources (github.com/nasa/NASA-3D-Resources,
// free to use, no copyright) and science.nasa.gov (New Horizons). Expects the
// source .glb files, downloaded from there under their original names, in
// assets-src/spacecraft-src (see docs/CREDITS.md); welds,
// simplifies the heavy ones, resizes textures to ≤ 2048 px WebP, meshopt-
// compresses the geometry (three's MeshoptDecoder) and writes
// public/models/spacecraft/<id>.glb.
// Run: node scripts/prepare-spacecraft-models.mjs [id ...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/spacecraft-src';
const OUT = 'public/models/spacecraft';
mkdirSync(OUT, { recursive: true });

/** id → source file, vertex ratio to keep when simplifying (1 = as is). */
const MODELS = {
  hubble: ['Hubble Space Telescope (A).glb', 1],
  jwst: ['James Webb Space Telescope (A).glb', 0.3],
  chandra: ['Chandra X-ray Observatory.glb', 1],
  spitzer: ['Spitzer Space Telescope.glb', 1],
  kepler: ['Kepler (A).glb', 1],
  tess: ['Transiting Exoplanet Survey Satellite (TESS) (A).glb', 1],
  iss: ['International Space Station (ISS) (B).glb', 1],
  voyager: ['Voyager Probe (A).glb', 1],
  pioneer: ['Pioneer 10.glb', 1],
  newhorizons: ['New Horizons.glb', 1],
  parker: ['Parker Solar Probe.glb', 1],
  juno: ['Juno (A).glb', 1],
  cassini: ['Cassini-Huygens (A).glb', 1],
  dawn: ['Dawn.glb', 1],
  osirisrex: ['OSIRIS-REx.glb', 1],
  rosetta: ['Rosetta.glb', 1],
  messenger: ['MErcury Surface, Space ENvironment, GEochemistry, and Ranging (MESSENGER).glb', 1],
  galileo: ['Galileo.glb', 1],
  ulysses: ['Ulysses.glb', 1],
  perseverance: ['Mars 2020 Perseverance Rover.glb', 1],
  curiosity: ['Curiosity_static.glb', 0.4],
  ace: ['Advanced Composition Explorer.glb', 1],
  aqua: ['Aqua (C).glb', 1],
  aura: ['Aura (B).glb', 1],
  clementine: ['Clementine.glb', 1],
  deepimpact: ['EPOXI (without impactor).glb', 1],
  ds1: ['Deep Space 1.glb', 1],
  dscovr: ['Deep Space Climate Observatory (DSCOVR) (Triana).glb', 1],
  insight: ['InSight Cruise Lander (panels deployed).glb', 0.5],
  jason: ['Ocean Surface Topography Mission (OSTM Jason-2).glb', 1],
  lro: ['Lunar Reconnaissance Orbiter (B).glb', 1],
  mms: ['Magnetospheric Multiscale (MMS) (B).glb', 1],
  maven: ['Mars Atmosphere and Volatile EvolutioN (MAVEN) (A).glb', 1],
  odyssey: ['Mars Odyssey.glb', 0.5],
  mro: ['Mars Reconnaissance Orbiter (MRO) (A).glb', 1],
  mir: ['Mir.glb', 1],
  near: ['NEAR Shoemaker.glb', 1],
  roman: ['Nancy Grace Roman Space Telescope (A).glb', 1],
  oco2: ['Orbiting Carbon Observatory (OCO) 2.glb', 1],
  mer: ['Mars Exploration Rover - Opportunity (MER-B).glb', 1],
  stardust: ['Stardust.glb', 0.5],
  sdo: ['Solar Dynamics Observatory.glb', 1],
  stereo: ['Solar TErrestrial RElations Observatory (STEREO).glb', 1],
  soho: ['Solar and Heliospheric Observatory.glb', 1],
  swift: ['Swift.glb', 1],
  terra: ['Terra.glb', 1],
  wmap: ['Wilkinson Microwave Anisotropy Probe (WMAP).glb', 1],
  wind: ['Wind.glb', 1],
  ladee: ['Lunar Atmosphere and Dust Environment Explorer (LADEE).glb', 1],
};

const cli = (args) => execFileSync(process.execPath, ['node_modules/@gltf-transform/cli/bin/cli.js', ...args], { stdio: 'pipe' });
/** Pictures left outside the file (Terra) are not in NASA's repository: the materials keep their plain colours. */
function whole(src) {
  const d = readFileSync(src);
  const n = d.readUInt32LE(12);
  const j = JSON.parse(d.subarray(20, 20 + n).toString('utf8'));
  if (!j.images?.some((i) => i.uri && !i.uri.startsWith('data:'))) return src;
  for (const m of j.materials ?? []) delete m.pbrMetallicRoughness?.baseColorTexture;
  delete j.images;
  delete j.textures;
  delete j.samplers;
  let s = Buffer.from(JSON.stringify(j));
  s = Buffer.concat([s, Buffer.alloc((4 - (s.length % 4)) % 4, 32)]);
  const head = Buffer.from(d.subarray(0, 20));
  head.writeUInt32LE(20 + s.length + d.length - 20 - n, 8);
  head.writeUInt32LE(s.length, 12);
  const out = src.replace(/\.glb$/, '.plain.glb');
  writeFileSync(out, Buffer.concat([head, s, d.subarray(20 + n)]));
  return out;
}

/**
 * MAVEN is 1.7 million triangles with no pictures: every triangle has corners of its own, so nothing
 * can be merged. Without the normals the corners join, and three.js shades the flat faces itself.
 */
async function bare(src) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { weld, simplify, prune } = await import('@gltf-transform/functions');
  const { MeshoptSimplifier } = await import('meshoptimizer');
  const plain = `${SRC}/bare-in.glb`;
  cli(['copy', src, plain]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(plain);
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) for (const s of p.listSemantics()) if (s !== 'POSITION' && s !== 'COLOR_0') p.setAttribute(s, null);
  // It carries no colours either: a satellite's grey instead of plain white.
  for (const m of doc.getRoot().listMaterials()) m.setBaseColorFactor([0.42, 0.4, 0.36, 1]).setMetallicFactor(0.5).setRoughnessFactor(0.5);
  await MeshoptSimplifier.ready;
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.08, error: 0.004 }), prune());
  const out = `${SRC}/bare.glb`;
  await io.write(out, doc);
  return out;
}

const only = process.argv.slice(2);
for (const [id, [file, ratio]] of Object.entries(MODELS)) {
  if (only.length && !only.includes(id)) continue;
  const out = `${OUT}/${id}.glb`;
  cli([
    'optimize',
    id === 'maven' ? await bare(`${SRC}/${file}`) : whole(`${SRC}/${file}`),
    out,
    '--compress',
    'meshopt',
    '--texture-compress',
    'webp',
    '--texture-size',
    '2048',
    '--simplify',
    ratio < 1 ? 'true' : 'false',
    ...(ratio < 1 ? ['--simplify-ratio', String(ratio), '--simplify-error', '0.002'] : []),
    '--instance',
    'false',
  ]);
  console.log(id.padEnd(12), `${(statSync(`${SRC}/${file}`).size / 1e6).toFixed(1)} MB →`, `${(statSync(out).size / 1e6).toFixed(1)} MB`);
}
