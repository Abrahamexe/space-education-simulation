// Measured values with their error margins and papers, for the "Bilimsel" tab of the object cards
// (src/config/science.ts). Every value keeps the paper it comes from; an object that no table below
// covers gets none.
//
//   stars, black holes   Gaia DR3 (VizieR I/355), Hipparcos 2007 (I/311) for those too bright for Gaia
//   galaxies             Cosmicflows-4, Tully et al. 2023 (J/ApJ/944/94)
//   Local Group          McConnachie 2012 (J/AJ/144/4)
//   globular clusters    Baumgardt & Vasiliev 2021 (people.smp.uq.edu.au/HolgerBaumgardt/globular)
//   open clusters        Hunt & Reffert 2024 (J/A+A/686/A42)
//   planetary nebulae    Chornay & Walton 2021 (J/A+A/656/A110)
//   supernova remnants   Ranasinghe & Leahy 2022 (J/ApJ/940/63)
//   galaxy clusters      MCXC, Piffaretti et al. 2011 (J/A+A/534/A109)
//   quasars              Véron-Cetty & Véron 2010 (VII/258)
//   planets              NASA Exoplanet Archive (pscomppars), each value with its own paper
//
//   the rest             single papers, each value read from its abstract (PAPERS below)
//
// A match has to agree with the distance the app draws the object at (AGREE), else it is another
// object or a disputed distance: it is left out and listed at the end.
// Run: node scripts/build-science.mjs   (downloads once into assets-src/science)

import { inflateSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DEEP_SKY } from '../src/config/deepsky.ts';
import { EXTRAGALACTIC } from '../src/config/extragalactic.ts';
import { LANDMARKS } from '../src/config/universe.ts';

const SRC = 'assets-src/science';
const CAT = 'assets-src/catalogs';
const OUT = 'src/data/generated/science.json';
mkdirSync(SRC, { recursive: true });
const AGREE = 0.25;

const V = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-out.max=unlimited&-source=';
async function get(file, url) {
  const at = `${SRC}/${file}`;
  if (!existsSync(at)) {
    const r = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    writeFileSync(at, Buffer.from(await r.arrayBuffer()));
  }
  return readFileSync(at, 'utf8');
}
/** Rows of a VizieR TSV (first table), as objects of strings. */
function rows(text) {
  const lines = text.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  if (lines.length < 4) return [];
  const head = lines[0].split('\t');
  return lines.slice(3).filter((l) => l.includes('\t')).map((l) => Object.fromEntries(l.split('\t').map((v, i) => [head[i], v.trim()])));
}
const num = (s) => (s === undefined || s === '' || s === '---' ? NaN : Number(s));
const hms = (s) => { const [a, b, c = 0] = s.split(/\s+/).map(Number); return (a + b / 60 + c / 3600) * 15; };
const dms = (s) => { const n = s.trim().startsWith('-') ? -1 : 1; const [a, b, c = 0] = s.replace(/[-+]/, '').trim().split(/\s+/).map(Number); return n * (a + b / 60 + c / 3600); };
const R = Math.PI / 180;
const sep = (a1, d1, a2, d2) => Math.hypot((((a1 - a2 + 540) % 360) - 180) * Math.cos(((d1 + d2) / 2) * R), d1 - d2);
const sig = (v, n = 4) => Number(v.toPrecision(n));
const pcOf = (dm) => 10 ** (dm / 5 + 1);
const closest = (list, o, deg, ra, dec) => list.map((r) => ({ r, s: sep(o.ra, o.dec, ra(r), dec(r)) })).filter((x) => x.s < deg).sort((a, b) => a.s - b.s).map((x) => x.r);
const ok = (d, o) => Math.abs(d / o.distPc - 1) <= AGREE;

const ads = (label, bib) => ({ label, url: `https://ui.adsabs.harvard.edu/abs/${encodeURIComponent(bib)}` });
const refs = {
  gaia: ads('Gaia DR3 (2023)', '2023A&A...674A...1G'),
  hip: ads('Hipparcos, van Leeuwen 2007', '2007A&A...474..653V'),
  cf4: ads('Cosmicflows-4, Tully+ 2023', '2023ApJ...944...94T'),
  cf3: ads('Cosmicflows-3, Tully+ 2016', '2016AJ....152...50T'),
  phangs: ads('PHANGS–ALMA, Leroy+ 2021', '2021ApJS..257...43L'),
  mcc: ads('McConnachie 2012', '2012AJ....144....4M'),
  bv21: ads('Baumgardt & Vasiliev 2021', '2021MNRAS.505.5957B'),
  hr24: ads('Hunt & Reffert 2024', '2024A&A...686A..42H'),
  cw21: ads('Chornay & Walton 2021', '2021A&A...656A.110C'),
  rl22: ads('Ranasinghe & Leahy 2022', '2022ApJ...940...63R'),
  mcxc: ads('MCXC, Piffaretti+ 2011', '2011A&A...534A.109P'),
  vv10: ads('Véron-Cetty & Véron 2010', '2010A&A...518A..10V'),
};
const objects = {};
const of = (id) => (objects[id] ??= {});
const left = [];

// ---- Downloads: whole tables, three at a time -----------------------------------------------------
const stars = DEEP_SKY.filter((d) => d.kind === 'system' || ['zetaoph', 'aeaur', 'fomalhaut', 'hltau', 'ttauri', 'rspup'].includes(d.id));
const pos = (o) => encodeURIComponent(`${o.ra.toFixed(5)}${o.dec < 0 ? '' : '+'}${o.dec.toFixed(5)}`);
/** Near stars have moved since J2000 (Gaia: 2016). */
const cone = (o) => (o.distPc < 10 ? 200 : o.distPc < 30 ? 40 : 8);
const hosts = "'Kepler-22','HD 189733','Proxima Cen','TRAPPIST-1','51 Peg','Kepler-186','Kepler-452','TOI-700','55 Cnc','KELT-9','WASP-12','Kepler-16','bet Pic','tau Cet','eps Eri','Barnard''s star','Teegarden''s Star','GJ 581','HR 8799','KOI-351','PSR B1257+12'";
const EXO = 'pl_name,hostname,pl_orbper,pl_orbpererr1,pl_orbper_reflink,pl_bmasse,pl_bmasseerr1,pl_bmasseerr2,pl_bmassprov,pl_bmasse_reflink,pl_rade,pl_radeerr1,pl_radeerr2,pl_rade_reflink';
const jobs = {
  lg: ['localgroup.tsv', `${V}J/AJ/144/4&-out.all`],
  cf4: ['cf4.tsv', `${V}J/ApJ/944/94/table2&-out=PGC,Vcmb,DM,e_DM,DMsnIa,DMtf,DMfp,DMsbf,DMtrgb,DMceph,DMmas,RAJ2000,DEJ2000`],
  gc: ['globulars.txt', 'https://people.smp.uq.edu.au/HolgerBaumgardt/globular/orbits_table.txt'],
  mcxc: ['mcxc.tsv', `${V}J/A%2BA/534/A109/mcxc&-out=MCXC,OName,AName,RAJ2000,DEJ2000,z,M500`],
  exo: ['planets.json', `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(`select ${EXO} from pscomppars where hostname in (${hosts})`)}&format=json`],
  ...Object.fromEntries(['q3c273', 'ton618'].map((id) => { const o = EXTRAGALACTIC.find((x) => x.id === id); return [id, [`vv-${id}.tsv`, `${V}VII/258/vv10&-c=${pos(o)}&-c.rs=20&-out=Name,z`]]; })),
  ...Object.fromEntries(stars.flatMap((o) => [
    [`g-${o.id}`, [`gaia-${o.id}.tsv`, `${V}I/355/gaiadr3&-c=${pos(o)}&-c.rs=${cone(o)}&-out=Source,Plx,e_Plx,RV,e_RV,Gmag`]],
    [`h-${o.id}`, [`hip-${o.id}.tsv`, `${V}I/311/hip2&-c=${pos(o)}&-c.rs=${Math.max(20, cone(o))}&-out=HIP,Plx,e_Plx,Hpmag`]],
  ])),
};
const text = {};
const queue = Object.entries(jobs);
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    try { text[j[0]] = await get(...j[1]); } catch (e) { console.log('no answer:', j[0], e.message); }
  }
}));

// ---- Stars: the parallax ---------------------------------------------------------------------------
for (const o of stars) {
  const list = [
    ...rows(text[`g-${o.id}`] ?? '').map((r) => ({ p: num(r.Plx), e: num(r.e_Plx), m: num(r.Gmag), rv: num(r.RV), erv: num(r.e_RV), ref: 'gaia' })),
    ...rows(text[`h-${o.id}`] ?? '').map((r) => ({ p: num(r.Plx), e: num(r.e_Plx), m: num(r.Hpmag), ref: 'hip' })),
  ].filter((x) => x.p > 0 && x.p / x.e > 4);
  const fit = list.filter((x) => ok(1000 / x.p, o)).sort((a, b) => Math.round(a.m - b.m) || a.e - b.e);
  if (!fit.length) { left.push(`${o.id}: ${o.distPc} pc, ${list.map((x) => `${(1000 / x.p).toFixed(0)} (${x.ref})`).join(' ') || 'no parallax'}`); continue; }
  const s = fit[0];
  const at = 1000 / s.p;
  of(o.id).plx = [s.p, sig(s.e, 2), s.ref];
  of(o.id).dist = [sig(at), sig(at - 1000 / (s.p + s.e), 2), sig(1000 / (s.p - s.e) - at, 2), s.ref, 'plx'];
  if (Number.isFinite(s.rv)) of(o.id).rv = [s.rv, s.erv, s.ref];
}

// ---- The catalogues on disk already (build-catalogs.mjs) ---------------------------------------------
const oc = rows(readFileSync(`${CAT}/oc.tsv`, 'utf8'));
const pn = rows(readFileSync(`${CAT}/pn2.tsv`, 'utf8'));
const snr = rows(readFileSync(`${CAT}/snrdist.tsv`, 'utf8'));
const gc = (text.gc ?? '').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
const set = (o, list, make) => {
  const hit = list.map(make).find((x) => x && ok(x[0], o));
  if (hit) of(o.id).dist = [sig(hit[0]), sig(hit[1], 2), sig(hit[2], 2), hit[3], hit[4]];
  else if (list.length) left.push(`${o.id}: ${o.distPc} pc, ${list.slice(0, 3).map((x) => sig(make(x)?.[0] ?? NaN)).join(' ')}`);
  return hit;
};
for (const o of DEEP_SKY) {
  if (o.kind === 'cluster' && o.globular) {
    const l = closest(gc, o, 0.2, (r) => +r[1], (r) => +r[2]);
    if (set(o, l, (r) => [r[5] * 1000, r[6] * 1000, r[6] * 1000, 'bv21', 'fit'])) of(o.id).rv = [+l[0][8], +l[0][9], 'bv21'];
  } else if (o.kind === 'cluster') {
    set(o, closest(oc, o, 1.5, (r) => +r.RA_ICRS, (r) => +r.DE_ICRS).filter((r) => r.N > 150).slice(0, 2), (r) => [+r.dist50, r.dist50 - r.dist16, r.dist84 - r.dist50, 'hr24', 'plx']);
  } else if (o.kind === 'nebula' && o.category === 'nebula') {
    const p = closest(pn, o, 0.02, (r) => num(r.RA_ICRS), (r) => num(r.DE_ICRS)).filter((r) => num(r.plx) / num(r.e_plx) > 4);
    if (p.length) set(o, p, (r) => [1000 / r.plx, 1000 / r.plx - 1000 / (+r.plx + +r.e_plx), 1000 / (r.plx - r.e_plx) - 1000 / r.plx, 'cw21', 'plx']) && (of(o.id).plx = [+p[0].plx, sig(+p[0].e_plx, 2), 'cw21']);
    else set(o, closest(snr, o, o.id === 'veil' ? 1 : 0.15, (r) => +r._RA, (r) => +r._DE).filter((r) => num(r.Dist) > 0 && num(r.e_Dist) > 0), (r) => [r.Dist * 1000, r.e_Dist * 1000, r.e_Dist * 1000, 'rl22', 'kin']);
  }
}

// ---- Galaxies ------------------------------------------------------------------------------------------
const METHOD = { DMceph: 'ceph', DMtrgb: 'trgb', DMmas: 'maser', DMsbf: 'sbf', DMsnIa: 'sn', DMtf: 'tf', DMfp: 'fp' };
const cf4 = rows(text.cf4 ?? '');
const fromDm = (dm, lo, hi) => [pcOf(dm), pcOf(dm) - pcOf(dm - lo), pcOf(dm + hi) - pcOf(dm)];
for (const o of EXTRAGALACTIC) {
  if (o.id === 'sculptor' || o.id === 'virgo' || o.id === 'perseuscl' || o.distPc > 3e8) continue;
  const l = closest(cf4, o, 0.03, (r) => +r.RAJ2000, (r) => +r.DEJ2000);
  if (!l.length) { left.push(`${o.id}: not in CF4`); continue; }
  const m = Object.keys(METHOD).filter((k) => l[0][k]);
  if (set(o, l, (r) => [...fromDm(+r.DM, +r.e_DM, +r.e_DM), 'cf4', m.length === 1 ? METHOD[m[0]] : 'mean'])) of(o.id).vcmb = [+l[0].Vcmb, 'cf4'];
}
// Not measured there, or only roughly: what the list of Laniakea's galaxies goes by (build-galaxy-list.mjs).
const LISTED = JSON.parse(inflateSync(readFileSync('public/data/universe/galaxies.json.z'))).rows.map(([name, ra, dec, mpc, err, how]) => ({ name, ra, dec, mpc, err, how }));
for (const o of EXTRAGALACTIC) {
  if (objects[o.id]?.dist || o.distPc > 3e8) continue;
  const l = closest(LISTED, o, 0.01, (r) => r.ra, (r) => r.dec).filter((r) => r.err && { N: 1, P: 1, M: 1 }[r.how]);
  if (l.length) set(o, l, (r) => [r.mpc * 1e6, r.err * 1e6, r.err * 1e6, { M: 'cf4', N: 'cf3', P: 'phangs' }[r.how], 'mean']);
}
/** Named in Turkish in universe.json (build-universe.mjs). */
const LG = { LMC: 'Büyük Macellan Bulutu', SMC: 'Küçük Macellan Bulutu', Andromeda: 'Andromeda (M31)', Triangulum: 'Üçgen (M33)' };
for (const r of rows(text.lg ?? '')) {
  const dm = num(r['(m-M)']);
  if (!(dm > 0)) continue;
  const o = of(`lg-${LG[r.Name] ?? r.Name}`);
  const d = fromDm(dm, num(r['e_(m-M)']) || 0, num(r['E_(m-M)']) || 0);
  o.dist = [sig(d[0]), sig(d[1], 2), sig(d[2], 2), 'mcc', 'mean'];
  if (Number.isFinite(num(r.HRV))) o.rv = [num(r.HRV), num(r.e_HRV) || 0, 'mcc'];
}
// Clusters: the redshift.
const mcxc = rows(text.mcxc ?? '');
const clusters = [...LANDMARKS.filter((x) => ['cluster', 'evidence', 'supercluster', 'attractor'].includes(x.kind)), ...EXTRAGALACTIC.filter((x) => x.menu === 'cluster' || ['smacs', 'elgordo', 'phoenix', 'holm15a', 'ic1101', 'herculesa'].includes(x.id))];
for (const o of clusters) {
  const [r] = closest(mcxc, o, 0.12, (x) => hms(x.RAJ2000), (x) => dms(x.DEJ2000));
  if (r) Object.assign(of(o.id), { z: [+r.z, 'mcxc'], m500: [sig(r.M500 * 1e14, 3), 'mcxc'], as: `${r.MCXC} ${r.AName || r.OName}`.trim() });
  else left.push(`${o.id}: not in MCXC`);
}
for (const id of ['q3c273', 'ton618']) {
  const r = rows(text[id] ?? '')[0];
  if (r) of(id).z = [+r.z, 'vv10'];
}

// ---- Single papers: [value, minus, plus], as in the abstract ------------------------------------------------
const PAPERS = [
  ['cygx1', { hole: [21.2, 2.2, 2.2] }, 'Miller-Jones+ 2021', '2102.09091'],
  ['gaiabh1', { hole: [9.62, 0.18, 0.18] }, 'El-Badry+ 2023', '2209.06833'],
  ['gaiabh2', { hole: [8.9, 0.3, 0.3] }, 'El-Badry+ 2023', '2302.07880'],
  ['v404cyg', { hole: [9.0, 0.6, 0.2] }, 'Khargharia+ 2010', '1004.5358'],
  ['v404cyg', { plx: [0.418, 0.024], dist: [2390, 140, 140, , 'plx'] }, 'Miller-Jones+ 2009', '0910.5253'],
  // Statistical and systematic errors added in quadrature.
  ['m87', { hole: [6.5e9, 0.7e9, 0.7e9] }, 'Event Horizon Telescope 2019', '1906.11243'],
  ['sgr-a', { hole: [4.3e6, 0.011e6, 0.011e6] }, 'GRAVITY 2022', '2112.07478'],
  // Three-sigma errors in the paper.
  ['cena', { hole: [5.5e7, 1e7, 1e7] }, 'Cappellari+ 2009', '0812.1000'],
  ['m104', { hole: [6.6e8, 0.4e8, 0.4e8] }, 'Jardel+ 2011', '1107.1238'],
  ['holm15a', { hole: [4.0e10, 0.8e10, 0.8e10] }, 'Mehrgan+ 2019', '1907.10608'],
  ['m31', { hole: [1.4e8] }, 'Bender+ 2005', 'astro-ph/0509839'],
  ['gnz11', { z: [10.603] }, 'Bunker+ 2023', '2302.07256'],
  ['jades14', { z: [14.32, 0.2, 0.08] }, 'Carniani+ 2024', '2405.18485'],
  ['momz14', { z: [14.44, 0.02, 0.02] }, 'Naidu+ 2025', '2505.11263'],
  ['uhz1', { z: [10.073, 0.002, 0.002] }, 'Goulding+ 2023', '2308.02750'],
  ['macs0647jd', { z: [10.17] }, 'Hsiao+ 2023', '2305.03042'],
  ['elgordo', { z: [0.87] }, 'Menanteau+ 2012', '1109.0953'],
  ['phoenix', { z: [0.596] }, 'McDonald+ 2012', '1208.2962'],
  ['smacs', { z: [0.388] }, 'Mahler+ 2023', '2207.07101'],
  ['abell370', { z: [0.375] }, 'Lagattuta+ 2017', '1611.01513'],
];
for (const [id, values, label, arxiv] of PAPERS) {
  refs[arxiv] = { label, url: `https://arxiv.org/abs/${arxiv}` };
  for (const [k, v] of Object.entries(values)) of(id)[k] = k === 'dist' ? [v[0], v[1], v[2], arxiv, v[4]] : [...v, arxiv];
}

// ---- Planets -------------------------------------------------------------------------------------------
const link = (h) => { const m = /href=([^ >]+)[^>]*>([^<]*)/.exec(h ?? ''); return m ? { label: m[2].replace(/&([a-z])(acute|grave|circ|tilde|uml|cedil);/gi, (_, c, k) => (c + { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327' }[k.toLowerCase()]).normalize('NFC')).replace(/&amp;/g, '&').trim(), url: m[1].replace(/["']/g, '') } : null; };
const planets = {};
const cite = (h) => { const l = link(h); if (!l || !/^https:\/\/(ui\.adsabs|exoplanetarchive)/.test(l.url)) return null; const k = l.url.split('/abs/')[1]?.split('/')[0] ?? l.label; refs[k] ??= l; return k; };
/** The app's id of a planet (StarSystem's targets), by its letter. */
const HOST = { 'Proxima Cen': 'proxima', 'bet Pic': 'betapic', 'tau Cet': 'tauceti', 'eps Eri': 'epseri', "Barnard's star": 'barnard', "Teegarden's Star": 'teegarden', 'KOI-351': 'kepler90', 'PSR B1257+12': 'psrb1257' };
const letter = (n) => n.split(' (')[0].split(/[ -]/).pop();
const appId = (p) => {
  const host = HOST[p.hostname] ?? p.hostname.toLowerCase().replace(/[^a-z0-9]/g, '');
  const pl = DEEP_SKY.find((d) => d.id === host)?.planets?.find((x) => letter(x.name) === letter(p.pl_name));
  return pl && `${host}-planet-${pl.name}`;
};
for (const p of JSON.parse(text.exo ?? '[]')) {
  const id = appId(p);
  if (!id) { left.push(`planet ${p.pl_name}`); continue; }
  const o = (planets[id] = {});
  const put = (k, v, hi, lo, h) => { const c = cite(h); if (v !== null && c && hi !== null) o[k] = [v, Math.abs(lo ?? hi), hi, c]; };
  put('period', p.pl_orbper, p.pl_orbpererr1, null, p.pl_orbper_reflink);
  put('radius', p.pl_rade, p.pl_radeerr1, p.pl_radeerr2, p.pl_rade_reflink);
  put(p.pl_bmassprov === 'Msini' ? 'msini' : 'mass', p.pl_bmasse, p.pl_bmasseerr1, p.pl_bmasseerr2, p.pl_bmasse_reflink);
  if (!Object.keys(o).length) delete planets[id];
}

for (const k of Object.keys(objects)) if (!Object.keys(objects[k]).length) delete objects[k];
writeFileSync(OUT, `${JSON.stringify({ note: 'Generated by scripts/build-science.mjs. Distances in parsecs: value, minus, plus, paper, method.', refs, objects, planets }, null, 0).replace(/("(?:lg-)?[^"]+":\{"(?:plx|dist|z|rv))/g, '\n$1')}\n`);
console.log(Object.keys(objects).length, 'objects,', Object.keys(planets).length, 'planets,', Object.keys(refs).length, 'papers');
console.log(`left out:\n  ${left.join('\n  ')}`);
