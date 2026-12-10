// Faint stars for the surface (planetarium) sky: Gaia DR3, from where HYG (stars.bin, V ≤ 8) stops
// down to G = 11.5 — about 1.9 million stars, in two tiers loaded as you zoom in.
//
// Source: ESA Gaia archive TAP (gaiadr3.gaia_source; Gaia Collaboration 2023, ESA/Gaia/DPAC, CC BY-SA
// 3.0 IGO), asynchronous queries over source_id slices, cached in assets-src/gaia. Stars HYG already has (within
// 6″ and 1.5 mag) are dropped. Positions are Gaia's (epoch 2016.0; proper motion over 16 years is far
// below what the view shows).
//
// Output: public/data/stars/gaia-<tier>.bin, 10 bytes a star, brightest first:
//   int16 × 3   unit vector (J2000 equatorial) × 32767
//   uint8       G magnitude: (G − 6) × 20
//   int8        BP − RP colour × 40 (−128 = unknown)
//   uint16      parallax in units of 0.01 mas (0 = none or not significant)
// Tiers: a = G ≤ 10, b = 10 < G ≤ 11.5.
//
// Run: node scripts/build-gaia-stars.mjs   (npm run gaia; run npm run stars first)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets-src', 'gaia');
const OUT = join(ROOT, 'public', 'data', 'stars');
const TAP = 'https://gea.esac.esa.int/tap-server/tap';
const G_MIN = 8.2;
const G_MAX = 11.5;
const DEG = Math.PI / 180;

/**
 * Asynchronous TAP jobs over slices of source_id, one at a time. Synchronous answers stop at 50 000 rows
 * and anonymous jobs are stopped after 60 s; a cut on dec or magnitude alone scans the whole table, but
 * source_id is the primary key and runs in HEALPix order (source_id / 2^35 = level-12 pixel), so each
 * slice is a patch of sky read through the index. Results are cached as CSV.
 */
async function band(where, name) {
  const p = join(SRC, name);
  if (existsSync(p)) return readFileSync(p, 'utf8');
  mkdirSync(SRC, { recursive: true });
  const QUERY = `SELECT ra, dec, phot_g_mean_mag, bp_rp, parallax, parallax_over_error FROM gaiadr3.gaia_source WHERE phot_g_mean_mag > ${G_MIN} AND phot_g_mean_mag <= ${G_MAX} AND ${where}`;
  const body = new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', PHASE: 'RUN', MAXREC: '3000000', QUERY });
  const r = await fetch(`${TAP}/async`, { method: 'POST', body, redirect: 'manual' });
  const job = r.headers.get('location');
  if (!job) throw new Error(`${name}: no job (HTTP ${r.status})`);
  for (;;) {
    const phase = await fetch(`${job}/phase`).then((x) => x.text());
    if (phase === 'COMPLETED') break;
    if (phase === 'ERROR' || phase === 'ABORTED') throw new Error(`${name}: ${phase}`);
    await new Promise((res) => setTimeout(res, 5000));
  }
  const text = await fetch(`${job}/results/result`).then((x) => x.text());
  writeFileSync(p, text);
  return text;
}

// HYG stars (V ≤ 8) for de-duplication: a 0.5° grid of unit vectors.
const hyg = new Float32Array(readFileSync(join(OUT, 'stars.bin')).buffer.slice(0));
const cell = (ra, dec) => `${Math.floor(dec / 0.5)}:${Math.floor(((ra % 360) * Math.cos(dec * DEG)) / 0.5)}`;
const grid = new Map();
for (let i = 0; i < hyg.length / 6; i++) {
  const ra = hyg[i * 6] / DEG;
  const dec = hyg[i * 6 + 1] / DEG;
  const k = cell(ra, dec);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push([ra, dec, hyg[i * 6 + 2]]);
}
function inHyg(ra, dec, g) {
  const cd = Math.cos(dec * DEG);
  for (const [dd, dr] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const k = `${Math.floor(dec / 0.5) + dd}:${Math.floor(((ra % 360) * cd) / 0.5) + dr}`;
    for (const [r2, d2, v] of grid.get(k) ?? []) {
      let dra = Math.abs(ra - r2);
      if (dra > 180) dra = 360 - dra;
      if (Math.hypot(dra * cd, dec - d2) < 6 / 3600 && Math.abs(v - g) < 1.5) return true;
    }
  }
  return false;
}

const rows = [];
let dropped = 0;
const texts = [];
const ID_MAX = 2n ** 35n * 12n * 4n ** 12n;
/** A slice that runs out of time is split in two and asked again. */
async function slice(a, b, tries = 0) {
  try {
    texts.push(await band(`source_id >= ${a} AND source_id < ${b}`, `id_${a}_${b}.csv`));
  } catch (e) {
    if (!String(e).includes('ABORTED')) {
      // Network trouble: wait and ask again (a few times).
      if (tries >= 4) throw e;
      await new Promise((res) => setTimeout(res, 10000));
      return slice(a, b, tries + 1);
    }
    const m = (a + b) / 2n;
    await slice(a, m);
    await slice(m, b);
  }
}
const SLICES = 16;
for (let k = 0; k < SLICES; k++) {
  await slice((ID_MAX * BigInt(k)) / BigInt(SLICES), (ID_MAX * BigInt(k + 1)) / BigInt(SLICES));
  console.log(`slice ${k + 1}/${SLICES}`);
}
for (const text of texts) {
  const lines = text.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const [ra, dec, g, bprp, plx, poe] = lines[i].split(',').map((x) => (x === '' ? NaN : Number(x)));
    if (!Number.isFinite(ra) || !Number.isFinite(g)) continue;
    if (g < 8.6 && inHyg(ra, dec, g)) {
      dropped++;
      continue;
    }
    rows.push([ra, dec, g, bprp, poe > 5 && plx > 0 ? plx : 0]);
  }
}
rows.sort((a, b) => a[2] - b[2]);

function write(tier, list) {
  const buf = Buffer.alloc(list.length * 10);
  list.forEach(([ra, dec, g, bprp, plx], i) => {
    const o = i * 10;
    const cd = Math.cos(dec * DEG);
    buf.writeInt16LE(Math.round(cd * Math.cos(ra * DEG) * 32767), o);
    buf.writeInt16LE(Math.round(cd * Math.sin(ra * DEG) * 32767), o + 2);
    buf.writeInt16LE(Math.round(Math.sin(dec * DEG) * 32767), o + 4);
    buf.writeUInt8(Math.max(0, Math.min(255, Math.round((g - 6) * 20))), o + 6);
    buf.writeInt8(Number.isFinite(bprp) ? Math.max(-127, Math.min(127, Math.round(bprp * 40))) : -128, o + 7);
    buf.writeUInt16LE(Math.min(65535, Math.round(plx * 100)), o + 8);
  });
  writeFileSync(join(OUT, `gaia-${tier}.bin`), buf);
  console.log(`gaia-${tier}: ${list.length} stars, ${(buf.length / 1e6).toFixed(1)} MB`);
}
const split = rows.findIndex((r) => r[2] > 10);
write('a', rows.slice(0, split));
write('b', rows.slice(split));
console.log(`dropped ${dropped} already in HYG`);
