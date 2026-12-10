// Real sky for the surface (planetarium) view.
//
// Inputs (downloaded once into assets-src/stars, gitignored):
//   hyg.csv                      HYG v4.1 (astronexus, CC BY-SA 4.0) — Hipparcos + Yale BSC + Gliese
//   constellations.lines.json    d3-celestial (Olaf Frohn, BSD-3) — stick figures, RA/Dec J2000
//   constellations.bounds.json   d3-celestial — IAU boundaries (Delporte 1930, precessed to J2000)
//   constellations.json          d3-celestial — names (Latin, English, Turkish) and label positions
//
// Outputs:
//   public/data/stars/stars.bin  Float32 × 6 per star, brightest first:
//                                [raRad, decRad, Vmag, B−V, pmRA·cosδ mas/yr, pmDec mas/yr]
//   public/data/stars/stars.json names for stars that carry one (index into stars.bin), constellation of each
//   public/data/stars/constellations.json  lines / bounds (RA,Dec deg pairs) + names + label point
//
// Run: node scripts/build-stars.mjs   (npm run stars)

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets-src', 'stars');
const OUT = join(ROOT, 'public', 'data', 'stars');
const MAG_LIMIT = 8.0;

const URLS = {
  'hyg.csv': 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv',
  'constellations.lines.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json',
  'constellations.bounds.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.bounds.json',
  'constellations.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.json',
};

async function cached(name) {
  const p = join(SRC, name);
  if (!existsSync(p)) {
    mkdirSync(SRC, { recursive: true });
    console.log('download', URLS[name]);
    const r = await fetch(URLS[name]);
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  return readFileSync(p, 'utf8');
}

/** Minimal CSV line split (HYG quotes strings, no embedded commas in the fields we use). */
function splitCsv(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === ',' && !q) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const GREEK = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ',
  Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω',
};

async function stars() {
  const lines = (await cached('hyg.csv')).split(/\r?\n/);
  const head = splitCsv(lines[0]);
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const f = splitCsv(lines[i]);
    if (f[col.proper] === 'Sol') continue;
    const mag = Number(f[col.mag]);
    if (!(mag <= MAG_LIMIT)) continue;
    const ra = Number(f[col.ra]); // hours
    const dec = Number(f[col.dec]);
    const ci = f[col.ci] === '' ? 0.6 : Number(f[col.ci]);
    const bayer = f[col.bayer];
    const flam = f[col.flam];
    const con = f[col.con];
    const designation = bayer
      ? `${GREEK[bayer.replace(/-?\d+$/, '')] ?? bayer}${bayer.match(/-(\d+)$/)?.[1] ?? ''} ${con}`
      : flam
        ? `${flam} ${con}`
        : '';
    rows.push({
      ra: (ra * 15 * Math.PI) / 180,
      dec: (dec * Math.PI) / 180,
      mag,
      ci: Number.isFinite(ci) ? ci : 0.6,
      pmra: Number(f[col.pmra]) || 0,
      pmdec: Number(f[col.pmdec]) || 0,
      name: f[col.proper],
      designation,
      hip: f[col.hip] ? Number(f[col.hip]) : 0,
      dist: Number(f[col.dist]) || 0,
      spect: f[col.spect],
      con,
    });
  }
  rows.sort((a, b) => a.mag - b.mag);
  const buf = new Float32Array(rows.length * 6);
  rows.forEach((r, i) => buf.set([r.ra, r.dec, r.mag, r.ci, r.pmra, r.pmdec], i * 6));
  // Per-star metadata only where a card has something to say (named, designated or bright).
  const meta = [];
  rows.forEach((r, i) => {
    if (r.name || r.designation || r.mag < 6) {
      // HYG uses 100000 pc for "unknown distance".
      meta.push([i, r.name, r.designation, r.hip, r.dist > 0 && r.dist < 99999 ? +r.dist.toFixed(2) : 0, r.spect, r.con]);
    }
  });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'stars.bin'), Buffer.from(buf.buffer));
  writeFileSync(join(OUT, 'stars.json'), JSON.stringify({ fields: ['i', 'name', 'designation', 'hip', 'distPc', 'spect', 'con'], count: rows.length, meta }));
  console.log(`stars: ${rows.length} (V ≤ ${MAG_LIMIT}), ${meta.length} with metadata`);
  // The same stars in 3-D for the galaxy view (Gaia's fainter ones come from gaia-*.bin):
  // Float32 × 5 per star with a known distance: x, y, z (pc, J2000 equatorial), absolute V, B−V.
  const near = [];
  for (const r of rows) {
    if (!(r.dist > 0 && r.dist < 99999)) continue;
    const cd = Math.cos(r.dec);
    near.push(r.dist * cd * Math.cos(r.ra), r.dist * cd * Math.sin(r.ra), r.dist * Math.sin(r.dec), r.mag - 5 * Math.log10(r.dist / 10), r.ci);
  }
  writeFileSync(join(OUT, 'stars-3d.bin'), Buffer.from(new Float32Array(near).buffer));
  console.log(`stars-3d: ${near.length / 5} with distances`);
}

const round = (x) => Math.round(x * 1e4) / 1e4;
/** d3-celestial stores RA as −180…180 degrees; keep 0…360. */
const ra360 = (x) => round(x < 0 ? x + 360 : x);

async function constellations() {
  const lines = JSON.parse(await cached('constellations.lines.json'));
  const bounds = JSON.parse(await cached('constellations.bounds.json'));
  const names = JSON.parse(await cached('constellations.json'));
  const byId = new Map();
  for (const f of names.features) {
    const p = f.properties;
    byId.set(f.id, {
      id: f.id,
      la: p.la || p.name,
      en: p.en,
      tr: p.tr || p.name,
      gen: p.gen,
      rank: Number(p.rank),
      label: [ra360(f.geometry.coordinates[0]), round(f.geometry.coordinates[1])],
      lines: [],
      bounds: [],
    });
  }
  for (const f of lines.features) {
    const c = byId.get(f.id);
    if (c) c.lines = f.geometry.coordinates.map((l) => l.map(([a, d]) => [ra360(a), round(d)]));
  }
  for (const f of bounds.features) {
    // Serpens has two parts sharing one id; boundaries are closed polygons.
    const c = byId.get(f.id);
    if (!c) continue;
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map((p) => p[0]) : [f.geometry.coordinates[0]];
    for (const ring of polys) c.bounds.push(ring.map(([a, d]) => [ra360(a), round(d)]));
  }
  const out = [...byId.values()].filter((c) => c.lines.length || c.bounds.length);
  writeFileSync(join(OUT, 'constellations.json'), JSON.stringify(out));
  console.log(`constellations: ${out.length}`);
}

await stars();
await constellations();
