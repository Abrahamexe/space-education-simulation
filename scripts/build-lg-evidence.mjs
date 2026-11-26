// Local Group evidence data (docs/superpowers/specs/2026-11-26-yerel-grup-kanit-design.md).
//
//  - Dwarf kinematics: McConnachie 2012 (VizieR J/AJ/144/4, full table): stellar velocity
//    dispersion σ*, half-light radius R_h (pc), M_V, heliocentric distance, Galactic l/b.
//  - Sagittarius stream members: Vasiliev & Belokurov 2021 (VizieR J/MNRAS/501/2279), Gaia stars
//    with distances (~55 000).
//  - Magellanic Stream: H I track in Magellanic Stream coordinates (Nidever et al. 2008, 2010:
//    pole at Galactic (l, b) = (188.5°, −7.5°), LMC at L = 0; trailing stream to L ≈ −140°,
//    N_HI falling from ~10²⁰ to ~10¹⁸ cm⁻²; Leading Arm to L ≈ +60°). The stream's distance is
//    not measured: an assumed distance is used and written into the json note.
//
// Output: src/data/generated/lgevidence.json, public/data/localgroup/{sgr,ms}.bin.
// Coordinates: Galactocentric kpc, Sun at x = −8.18 kpc (as src/config/localgroup.ts).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/localgroup-evidence';
const OUT_BIN = 'public/data/localgroup';
const SUN_X = -8.18;
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT_BIN, { recursive: true });

async function cached(file, url) {
  const path = `${SRC}/${file}`;
  if (existsSync(path)) return readFileSync(path);
  console.log('downloading', file);
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      const b = Buffer.from(await r.arrayBuffer());
      if (b.includes('#INFO	Error=')) throw new Error(`VizieR error for ${file}`);
      writeFileSync(path, b);
      return b;
    } catch (e) {
      if (i >= 3) throw e;
      await new Promise((res) => setTimeout(res, 3000 * (i + 1)));
    }
  }
}

const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
const vizier = (source, cols) => `${VIZIER}?-source=${encodeURIComponent(source)}&-out.max=unlimited&-out=${cols.map(encodeURIComponent).join(',')}`;

function tsv(buf) {
  const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  const head = lines[0].split('\t').map((s) => s.trim());
  return lines.slice(3).map((l) => {
    const c = l.split('\t');
    return Object.fromEntries(head.map((h, i) => [h, (c[i] ?? '').trim()]));
  });
}

const RAD = Math.PI / 180;
/** Heliocentric Galactic (l, b in degrees, d kpc) → Galactocentric xyz. */
function galacto(l, b, d) {
  return [d * Math.cos(b * RAD) * Math.cos(l * RAD) + SUN_X, d * Math.cos(b * RAD) * Math.sin(l * RAD), d * Math.sin(b * RAD)];
}
/** ICRS unit vector → Galactic unit vector. */
const T = [
  [-0.0548755604, -0.873437090, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];
function radecToLb(ra, dec) {
  const u = [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
  const g = T.map((row) => row[0] * u[0] + row[1] * u[1] + row[2] * u[2]);
  let l = Math.atan2(g[1], g[0]) / RAD;
  if (l < 0) l += 360;
  return [l, Math.asin(Math.max(-1, Math.min(1, g[2]))) / RAD];
}
const r3 = (v) => v.map((x) => +x.toFixed(3));

// ---- Dwarfs ------------------------------------------------------------------------------------

const NAMES = { 'Segue (I)': 'Segue 1', 'Segue II': 'Segue 2', 'Bootes (I)': 'Boötes I', 'Bootes II': 'Boötes II', 'Bootes III': 'Boötes III' };
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16 };
/** 'Segue (I)' → segue1, 'Andromeda XIV' → andromeda14, 'WLM (Wolf-…)' → wlm. */
const slug = (n) =>
  n
    .replace(/\(([IVX]+)\)/g, ' $1')
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .map((t) => (ROMAN[t] ? String(ROMAN[t]) : t))
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const mcc = tsv(await cached('mcc_all.tsv', vizier('J/AJ/144/4/catalog', ['Name', 'SubG', 'GLON', 'GLAT', 'D', 'VMag', 'R2', 'sigma*', 'E_sigma*', 'e_sigma*', 'V(MW)', 'D(MW)'])));
const dwarfs = [];
let mwSatellites = 0;
for (const r of mcc) {
  if (!r.Name) continue;
  if (r.SubG === 'MW') mwSatellites++;
  const sigma = Number(r['sigma*']);
  const rh = Number(r.R2);
  const d = Number(r.D);
  if (!(sigma > 0 && rh > 0 && d > 0)) continue;
  const name = NAMES[r.Name] ?? r.Name;
  dwarfs.push({
    id: slug(r.Name),
    name,
    sigma,
    eSigma: +((Number(r['E_sigma*']) + Number(r['e_sigma*'])) / 2 || 0).toFixed(2),
    rhPc: rh,
    mv: Number(r.VMag),
    distKpc: d,
    vGsrKms: r['V(MW)'] === '' ? null : Number(r['V(MW)']),
    posKpc: r3(galacto(Number(r.GLON), Number(r.GLAT), d)),
    host: r.SubG === 'MW' ? 'mw' : r.SubG === 'M31' ? 'm31' : 'none',
    ref: 'McConnachie 2012 (J/AJ/144/4)',
  });
}
console.log('dwarfs with σ*:', dwarfs.length, '· MW satellites in catalogue:', mwSatellites);

// ---- Sagittarius members -----------------------------------------------------------------------

const sgrRows = tsv(await cached('sgr_vb21.tsv', vizier('J/MNRAS/501/2279', ['RAJ2000', 'DEJ2000', 'Dist', 'e_Dist', 'vLOS', 'Lambda', 'Beta'])));
const sgr = [];
for (const r of sgrRows) {
  const d = Number(r.Dist);
  if (!(d > 0)) continue;
  const [l, b] = radecToLb(Number(r.RAJ2000), Number(r.DEJ2000));
  sgr.push(...galacto(l, b, d));
}
writeFileSync(`${OUT_BIN}/sgr.bin`, Buffer.from(new Float32Array(sgr).buffer));
console.log('Sgr members:', sgr.length / 3, `(${(sgr.length * 4 / 1e6).toFixed(2)} MB)`);

// ---- Magellanic Stream -------------------------------------------------------------------------

const unit = (l, b) => [Math.cos(b * RAD) * Math.cos(l * RAD), Math.cos(b * RAD) * Math.sin(l * RAD), Math.sin(b * RAD)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const n = Math.hypot(...a);
  return a.map((x) => x / n);
};
const pole = unit(188.5, -7.5);
const lmc = unit(280.47, -32.75);
const e1 = norm(lmc.map((x, i) => x - dot(lmc, pole) * pole[i]));
const e2 = cross(pole, e1);
const dirMs = (L, B) => [0, 1, 2].map((i) => Math.cos(B * RAD) * Math.cos(L * RAD) * e1[i] + Math.cos(B * RAD) * Math.sin(L * RAD) * e2[i] + Math.sin(B * RAD) * pole[i]);
// The trailing stream runs through the south Galactic pole: pick the sign of L that goes there.
const sign = dirMs(-70, 0)[2] < dirMs(70, 0)[2] ? 1 : -1;

let seed = 12345;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
const ms = [];
const put = (L, B, dKpc, logN) => {
  const u = dirMs(sign * L, B);
  ms.push(u[0] * dKpc + SUN_X, u[1] * dKpc, u[2] * dKpc, logN);
};
for (let i = 0; i < 4000; i++) {
  const t = rand();
  const L = -150 * t;
  put(L, 3 * gauss(), 55 + 45 * t, 20 - 2 * t + 0.2 * gauss());
}
for (let i = 0; i < 1000; i++) {
  const t = rand();
  put(60 * t, 4 * gauss(), 50, 19.5 - t + 0.2 * gauss());
}
writeFileSync(`${OUT_BIN}/ms.bin`, Buffer.from(new Float32Array(ms).buffer));
console.log('Magellanic Stream points:', ms.length / 4);

writeFileSync(
  'src/data/generated/lgevidence.json',
  JSON.stringify(
    {
      note: 'Generated by scripts/build-lg-evidence.mjs',
      dwarfs,
      mwSatellites,
      msDistanceNote:
        'Magellan Akıntısı’nın uzaklığı ölçülmedi. Burada Bulutlar’ın yanında 55 kpc’den ucuna doğru 100 kpc’ye artan bir varsayım kullanıldı; modeller 50–150 kpc arası verir. İz ve yoğunluk Nidever ve ark. 2008, 2010’a dayanır.',
      sources: [
        'McConnachie 2012, AJ 144, 4 (arXiv:1204.1562)',
        'Vasiliev & Belokurov 2021, MNRAS 501, 2279 (arXiv:2006.02929)',
        'Nidever ve ark. 2008, ApJ 679, 432 (arXiv:0706.1578); Nidever ve ark. 2010, ApJ 723, 1618 (arXiv:1009.4675)',
      ],
    },
    null,
    1,
  ),
);
