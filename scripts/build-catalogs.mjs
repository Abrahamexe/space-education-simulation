// The Milky Way's full catalogues: every object of a kind whose distance is known, for the galaxy view's
// menu, search and map (read by src/galaxy/catalog/). One deflated JSON file per kind in public/data/catalog.
//
//   holes        BlackCAT, Corral-Santana et al. 2016 (VizieR J/A+A/587/A61)
//   globulars    Harris 1996, 2010 edition (physics.mcmaster.ca/~harris/mwgc.dat)
//   remnants     Green 2025 (VII/297); distances Ranasinghe & Leahy 2022 (J/ApJ/940/63)
//   planetaries  Chornay & Walton 2021 (J/A+A/656/A110), Gaia EDR3
//   hii          WISE catalogue, Anderson et al. 2014 (J/ApJS/212/1); stellar distances Foster & Brunt 2015 (J/AJ/150/147)
//   pulsars      ATNF Pulsar Catalogue, Manchester et al. 2005 (atnf.csiro.au/research/pulsar/psrcat)
//   open         Hunt & Reffert 2024 (J/A+A/686/A42), their high-quality sample
//   systems      NASA Exoplanet Archive, composite parameters (pscomppars)
//
// An object with no measured distance has no place in a 3-D map: it is left out, and counted in `left`.
// Run: node scripts/build-catalogs.mjs   (downloads once into assets-src/catalogs)

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SRC = 'assets-src/catalogs';
const OUT = 'public/data/catalog';
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT, { recursive: true });

const V = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-out.max=unlimited&-out.all&-source=';
const EXO = 'pl_name,hostname,ra,dec,sy_dist,sy_snum,sy_pnum,discoverymethod,disc_year,pl_orbper,pl_orbsmax,pl_rade,pl_bmasse,pl_bmassprov,pl_orbeccen,pl_orbincl,pl_eqt,pl_insol,st_teff,st_rad,st_mass,st_lum,st_spectype,sy_vmag,cb_flag';
const FILES = {
  'bh.tsv': `${V}J/A%2BA/587/A61`,
  'harris.dat': 'https://physics.mcmaster.ca/~harris/mwgc.dat',
  'snr.tsv': `${V}VII/297`,
  'snrdist.tsv': `${V}J/ApJ/940/63`,
  'pn2.tsv': `${V}J/A%2BA/656/A110`,
  'hii14.tsv': `${V}J/ApJS/212/1`,
  'sh.tsv': `${V}J/AJ/150/147`,
  'psr.tgz': 'https://www.atnf.csiro.au/research/pulsar/psrcat/downloads/psrcat_pkg.tar.gz',
  'oc.tsv': `${V}J/A%2BA/686/A42/clusters`,
  'exo.csv': `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=select+${EXO}+from+pscomppars&format=csv`,
};
for (const [f, url] of Object.entries(FILES)) {
  const at = `${SRC}/${f}`;
  if (!existsSync(at)) execFileSync('curl', ['-sSfL', '--retry', '3', '-m', '300', '-o', at, url]);
  if (f.endsWith('.tsv') && readFileSync(at, 'utf8').includes('#INFO\tError=')) throw new Error(`VizieR error in ${at}: delete it and run again`);
}
const PSR = `${SRC}/psr/psrcat_tar/psrcat.db`;
if (!existsSync(PSR)) {
  mkdirSync(`${SRC}/psr`, { recursive: true });
  execFileSync('tar', ['xzf', 'psr.tgz', '-C', 'psr'], { cwd: SRC });
}

const read = (f) => readFileSync(`${SRC}/${f}`, 'utf8');
const num = (s) => (s !== undefined && s !== null && String(s).trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : null);
/** Rounded to n significant digits. */
const sig = (x, n = 4) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toPrecision(n)));
const deg = (x) => Math.round(x * 1e5) / 1e5;
/** "hh mm ss.s" or "hh:mm:ss" → degrees (`k` 15 for right ascension). */
const sexa = (s, k) => {
  const p = s.trim().split(/[\s:]+/);
  const neg = p[0].startsWith('-');
  const v = Math.abs(Number(p[0])) + Number(p[1] ?? 0) / 60 + Number(p[2] ?? 0) / 3600;
  return (neg ? -v : v) * k;
};
const D = Math.PI / 180;
/** Galactic → equatorial J2000 (degrees). */
const galEq = (l, b) => {
  const [gr, gd, ln] = [192.85948 * D, 27.12825 * D, 122.93192 * D];
  const sd = Math.sin(gd) * Math.sin(b * D) + Math.cos(gd) * Math.cos(b * D) * Math.cos(ln - l * D);
  const y = Math.cos(b * D) * Math.sin(ln - l * D);
  const x = Math.cos(gd) * Math.sin(b * D) - Math.sin(gd) * Math.cos(b * D) * Math.cos(ln - l * D);
  return [((gr + Math.atan2(y, x)) / D + 720) % 360, Math.asin(sd) / D];
};

/** The tables of a VizieR tab-separated file, by name; rows as objects. */
function vizier(f) {
  const out = {};
  let cur = null;
  let head = null;
  let skip = 0;
  for (const line of read(f).split('\n')) {
    if (line.startsWith('#Name:')) {
      cur = line.split(/\s+/)[1];
      head = null;
      continue;
    }
    if (line.startsWith('#') || !line.trim()) continue;
    const p = line.split('\t').map((s) => s.trim());
    if (!head) {
      head = p;
      skip = 2;
      out[cur] = [];
    } else if (skip) skip--;
    else out[cur].push(Object.fromEntries(head.map((h, i) => [h, p[i] ?? ''])));
  }
  return out;
}

function write(kind, cols, rows, left) {
  rows.sort((a, b) => a[cols.indexOf('dist')] - b[cols.indexOf('dist')]);
  const names = new Set();
  for (const r of rows) {
    if (names.has(r[0])) throw new Error(`${kind}: ${r[0]} twice`);
    names.add(r[0]);
    if (!(r[cols.indexOf('dist')] > 0) || !Number.isFinite(r[1]) || !Number.isFinite(r[2])) throw new Error(`${kind}: ${r[0]} has no place`);
  }
  const z = deflateSync(JSON.stringify({ cols, rows, left }), { level: 9 });
  writeFileSync(`${OUT}/${kind}.json.z`, z);
  console.log(kind.padEnd(12), String(rows.length).padStart(5), 'without a distance or set aside', String(left).padStart(5), `${(z.length / 1024).toFixed(0)} KB`);
  return rows.length;
}
const counts = {};

// ---- Black holes ---------------------------------------------------------------------------------
{
  const t = vizier('bh.tsv');
  const key = 'J/A+A/587/A61/';
  const phot = new Map(t[`${key}tablea2`].map((r) => [r.Name, r]));
  const dyn = new Map(t[`${key}tablea4`].map((r) => [r.Name, r]));
  let left = 0;
  const rows = [];
  for (const r of t[`${key}tablea1`]) {
    if (!r.Name) continue;
    if (!num(r.Dist)) {
      left++;
      continue;
    }
    const d = dyn.get(r.Name);
    const p = phot.get(r.Name);
    const per = num(d?.Porb) ?? num(p?.Porb);
    const mid = (a, b) => (num(a) === null ? null : num(b) === null ? num(a) : (num(a) + num(b)) / 2);
    rows.push([r.Name, deg(sexa(r.RAJ2000, 15)), deg(sexa(r.DEJ2000, 1)), sig(num(r.Dist) * 1000), r.l_Dist, r.Ctp.replace(/[()]/g, ''), num(r.Year), r.f_Name === '*' ? 1 : 0, sig(per, 6), d?.SpType ?? '', sig(mid(d?.M1, d?.M1u), 3), d?.l_M1 ?? '', sig(mid(d?.q, d?.qu), 3), sig(mid(d?.i, d?.iu), 3)]);
  }
  counts.holes = write('holes', ['name', 'ra', 'dec', 'dist', 'lim', 'alt', 'year', 'dyn', 'porbH', 'spt', 'mass', 'massLim', 'q', 'inc'], rows, left);
}

// ---- Globular clusters ---------------------------------------------------------------------------
{
  const lines = read('harris.dat').split(/\r?\n/);
  const heads = lines.flatMap((l, i) => (/^\s+ID\s/.test(l) ? [i] : []));
  const part = (n) => {
    const m = new Map();
    for (const l of lines.slice(heads[n] + 1, heads[n + 1] ?? lines.length)) {
      if (!/^ \S/.test(l) || l.trim().startsWith('_')) {
        if (/^_+/.test(l)) break;
        continue;
      }
      m.set(l.slice(0, 12).trim(), l);
    }
    return m;
  };
  const [a, b, c] = [part(0), part(1), part(2)];
  const rows = [];
  let left = 0;
  for (const [id, l] of a) {
    const ra = sexa(l.slice(25, 36), 15);
    const dec = sexa(l.slice(37, 49), 1);
    const dist = num(l.slice(66, 73));
    if (!dist) {
      left++;
      continue;
    }
    const B = b.get(id) ?? '';
    const C = c.get(id) ?? '';
    rows.push([id, deg(ra), deg(dec), sig(dist * 1000), l.slice(12, 25).trim(), num(B.slice(13, 18)), num(B.slice(41, 46)), num(B.slice(47, 53)), num(C.slice(49, 54)), /c/.test(C.slice(54, 58)) ? 1 : 0, num(C.slice(59, 64)), num(C.slice(65, 70))]);
  }
  counts.globulars = write('globulars', ['name', 'ra', 'dec', 'dist', 'alt', 'feh', 'vt', 'mv', 'conc', 'collapsed', 'rcMin', 'rhMin'], rows, left);
}

// ---- Supernova remnants --------------------------------------------------------------------------
{
  const dist = [];
  for (const r of vizier('snrdist.tsv')['J/ApJ/940/63/table1']) {
    const m = /G?\s*(\d+\.?\d*)([+-]\d+\.?\d*)/.exec(r.SNR);
    if (!m) continue;
    const lit = num(r.Distl1) === null ? null : num(r.Distl2) === null ? num(r.Distl1) : (num(r.Distl1) + num(r.Distl2)) / 2;
    const d = num(r.Dist) ?? lit;
    if (d) dist.push({ l: Number(m[1]), b: Number(m[2]), d, lim: num(r.Dist) !== null ? r.l_Dist : r.l_Distl1, how: r.Method });
  }
  const rows = [];
  let left = 0;
  for (const r of vizier('snr.tsv')['VII/297/snrs']) {
    const m = /G(\d+\.\d+)([+-]\d+\.\d+)/.exec(r.SNR);
    const near = dist.map((x) => ({ x, off: Math.hypot(x.l - Number(m[1]), x.b - Number(m[2])) })).sort((p, q) => p.off - q.off)[0];
    // The same remnant: names are rounded to 0.1°.
    if (!near || near.off > 0.11) {
      left++;
      continue;
    }
    rows.push([`G${Number(m[1]).toFixed(1)}${m[2]}`, deg(sexa(r.RAJ2000, 15)), deg(sexa(r.DEJ2000, 1)), sig(near.x.d * 1000), near.x.lim, r.Names, num(r.MajDiam), num(r.MinDiam), r.type.replace('?', ''), num(r['S(1GHz)']), near.x.how]);
  }
  counts.remnants = write('remnants', ['name', 'ra', 'dec', 'dist', 'lim', 'alt', 'majMin', 'minMin', 'type', 'flux', 'how'], rows, left);
}

// ---- Planetary nebulae ---------------------------------------------------------------------------
{
  const rows = [];
  let left = 0;
  const seen = new Set();
  for (const r of vizier('pn2.tsv')['J/A+A/656/A110/tablea1']) {
    const d = num(r.rcomb);
    const rad = num(r.pnRad);
    const name = r.Name || `PN G${r.PNG}`;
    // Set aside: unsure central stars (the distance is the star's), "possible" nebulae, no measured size, and
    // distances that run past the Galaxy (their upper bound would mean another galaxy).
    if (!d || !rad || Number(r.Rel) < 0.8 || r.pnStat === 'P' || d > 25_000 || seen.has(name)) {
      left++;
      continue;
    }
    seen.add(name);
    rows.push([name, deg(num(r.pnRAdeg)), deg(num(r.pnDEdeg)), sig(d), sig(num(r.b_rcomb)), sig(num(r.B_rcomb)), r.PNG, rad, r.pnStat, num(r.Gmag) === null ? null : sig(num(r.Gmag), 3)]);
  }
  counts.planetaries = write('planetaries', ['name', 'ra', 'dec', 'dist', 'lo', 'hi', 'png', 'radSec', 'stat', 'gmag'], rows, left);
}

// ---- H II regions --------------------------------------------------------------------------------
{
  const stellar = new Map();
  const norm = (s) => s.replace(/^S(h?)\s*-?2?-?\s*(\d+)$/i, 'Sh2-$2').replace(/\s+/g, '');
  for (const r of vizier('sh.tsv')['J/AJ/150/147/table2']) stellar.set(norm(r.HII), { d: num(r.r), e: num(r.dr) });
  const rows = [];
  let left = 0;
  const seen = new Set();
  for (const r of vizier('hii14.tsv')['J/ApJS/212/1/wisecat']) {
    // "K": seen to be ionised gas (the rest are candidates by their infrared look).
    const names = r.HIIName.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    const sh = names.map((n) => /^S(?:h2?-?)?\s*(\d+)$/i.exec(n)).find(Boolean);
    const st = sh ? stellar.get(`Sh2-${sh[1]}`) : undefined;
    const d = st?.d ?? num(r.Dist);
    // A velocity distance smaller than its own error says nothing (gas near the Sun has no velocity of its own).
    if (!d || r.Cl !== 'K' || (!st && num(r.e_Dist) >= d)) {
      left++;
      continue;
    }
    const name = sh && !seen.has(`Sh2-${sh[1]}`) ? `Sh2-${sh[1]}` : r.WISE;
    seen.add(name);
    rows.push([name, deg(num(r['_RA.icrs'])), deg(num(r['_DE.icrs'])), sig(d * 1000), sig((st ? st.e : num(r.e_Dist)) * 1000, 2), r.WISE, num(r.Rad), st ? 'star' : (r.Meth || ''), names.filter((n) => !/^S\d+$/.test(n)).slice(0, 2).join(', ')]);
  }
  counts.hii = write('hii', ['name', 'ra', 'dec', 'dist', 'err', 'wise', 'radSec', 'how', 'alt'], rows, left);
}

// ---- Pulsars -------------------------------------------------------------------------------------
{
  const rows = [];
  let left = 0;
  for (const block of readFileSync(PSR, 'utf8').split(/^@-+.*$/m)) {
    const o = {};
    for (const l of block.split('\n')) {
      if (l.startsWith('#')) continue;
      const m = /^(\S+)\s+(\S+)(?:\s+(\d+)(?=\s))?/.exec(l);
      if (!m || m[1] in o) continue;
      o[m[1]] = m[2];
      if (m[1] === 'PX' && m[3]) o.PXERR = Number(m[3]) * 10 ** -(m[2].split('.')[1]?.length ?? 0);
    }
    if (!o.PSRJ) continue;
    let ra = o.RAJ ? sexa(o.RAJ, 15) : null;
    let dec = o.DECJ ? sexa(o.DECJ, 1) : null;
    if (ra === null && o.ELONG) {
      // Some timing positions are given on the ecliptic.
      const [lam, be, ob] = [Number(o.ELONG) * D, Number(o.ELAT) * D, 23.4392911 * D];
      dec = Math.asin(Math.sin(be) * Math.cos(ob) + Math.cos(be) * Math.sin(ob) * Math.sin(lam)) / D;
      ra = (Math.atan2(Math.sin(lam) * Math.cos(ob) - Math.tan(be) * Math.sin(ob), Math.cos(lam)) / D + 360) % 360;
    }
    // A parallax counts from five times its error.
    const px = num(o.PX) > 0 && o.PXERR && num(o.PX) > 5 * o.PXERR ? num(o.PX) : null;
    const [mn, mx] = [num(o.DIST_AMN), num(o.DIST_AMX)];
    // The catalogue's own order: independent distance, then a good parallax, then dispersion.
    const kpc = num(o.DIST_A) ?? (mn !== null && mx !== null ? (mn + mx) / 2 : (mn ?? mx)) ?? (px !== null ? 1 / px : null) ?? num(o.DIST_DM);
    const how = o.DIST_A || o.DIST_AMN || o.DIST_AMX ? 'A' : px !== null ? 'P' : 'D';
    const p = num(o.P0) ?? (num(o.F0) ? 1 / num(o.F0) : null);
    const f1 = num(o.F1);
    const p1 = num(o.P1) ?? (f1 !== null && p ? -f1 * p * p : null);
    // 25 kpc is where the electron model stops: such a pulsar is "at least" there, no place at all.
    if (ra === null || !kpc || !p || kpc >= 24.9 || /EXGAL/.test(o.ASSOC ?? '')) {
      left++;
      continue;
    }
    const gc = /GC:([^[(,:]+)/.exec(o.ASSOC ?? '');
    const snr = /SNR:([^[(,:]+)/.exec(o.ASSOC ?? '');
    const magnetar = /AXP|MAGNETAR|SGR/i.test(o.TYPE ?? '') ? 1 : 0;
    const pb = num(o.PB) ?? (num(o.FB0) ? 1 / num(o.FB0) / 86400 : null);
    rows.push([o.PSRB ?? o.PSRJ, deg(ra), deg(dec), sig(kpc * 1000), how, o.PSRB ? o.PSRJ : '', sig(p, 7), sig(p1, 3), sig(num(o.DM), 5), sig(pb, 5), sig(num(o.A1), 5), sig(num(o.ECC), 3), (o.BINCOMP ?? '').replace(/\[.*/, ''), magnetar, gc?.[1] ?? '', snr?.[1] ?? '', sig(num(o.MAGINC), 3), sig(num(o.IMPANG), 3), o.DATE ? num(o.DATE) : null]);
  }
  counts.pulsars = write('pulsars', ['name', 'ra', 'dec', 'dist', 'how', 'alt', 'p', 'p1', 'dm', 'pb', 'a1', 'ecc', 'comp', 'magnetar', 'gc', 'snr', 'maginc', 'impang', 'year'], rows, left);
}

// ---- Open clusters -------------------------------------------------------------------------------
{
  const rows = [];
  let left = 0;
  const all = vizier('oc.tsv')['J/A+A/686/A42/clusters'];
  for (const r of all) {
    if (r.Type !== 'o' && r.Type !== 'm') {
      // Globulars have their own list; the rest the authors rejected.
      if (r.Type !== 'g') left++;
      continue;
    }
    // The authors' high-quality sample: a clear overdensity and a colour–magnitude diagram that fits one age.
    if (Number(r.CST) < 5 || Number(r['CMDCl50']) < 0.5) {
      left++;
      continue;
    }
    const name = r.Name.replace(/_/g, ' ');
    const alt = r.AllNames.split(',').map((s) => s.trim().replace(/_/g, ' ')).filter((s) => /^(NGC|IC|M|Melotte|Messier|Collinder|Trumpler|Blanco|h Per|chi Per)\b/i.test(s) && s !== name).slice(0, 2).join(', ');
    rows.push([name, deg(num(r.RA_ICRS)), deg(num(r.DE_ICRS)), sig(num(r.dist50)), alt, r.Type, num(r.N), sig(num(r.r50pc), 3), sig(num(r.rcpc), 3), sig(num(r.logAge50), 3), sig(num(r.MassJ) ?? num(r.MassTot), 3), sig(num(r.AV50), 2)]);
  }
  counts.open = write('open', ['name', 'ra', 'dec', 'dist', 'alt', 'type', 'n', 'r50', 'rc', 'logAge', 'mass', 'av'], rows, left);
}

// ---- Planet systems ------------------------------------------------------------------------------
{
  const split = (l) => [...l.matchAll(/("([^"]*)"|[^,]*)(?:,|$)/g)].map((m) => m[2] ?? m[1]);
  const lines = read('exo.csv').split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(',');
  const hosts = new Map();
  for (const l of lines.slice(1)) {
    const p = split(l);
    const o = Object.fromEntries(head.map((h, i) => [h, p[i] ?? '']));
    (hosts.get(o.hostname) ?? hosts.set(o.hostname, []).get(o.hostname)).push(o);
  }
  const rows = [];
  let left = 0;
  for (const [host, ps] of hosts) {
    const s = ps[0];
    const [teff, rad, mass] = [num(s.st_teff), num(s.st_rad), num(s.st_mass)];
    if (!num(s.sy_dist)) {
      left++;
      continue;
    }
    const planets = ps
      .map((o) => [/^[a-z]$/i.test(o.pl_name.split(' ').at(-1)) ? o.pl_name.split(' ').at(-1) : o.pl_name.startsWith(host) ? o.pl_name.slice(host.length).trim() : o.pl_name, sig(num(o.pl_orbsmax), 4), sig(num(o.pl_orbper), 6), sig(num(o.pl_rade), 3), sig(num(o.pl_bmasse), 3), /Msini/i.test(o.pl_bmassprov) ? 1 : 0, sig(num(o.pl_orbeccen), 3), num(o.pl_eqt), o.discoverymethod, num(o.disc_year)])
      .sort((a, b) => (a[1] ?? a[2] ?? 1e9) - (b[1] ?? b[2] ?? 1e9));
    const inc = ps.map((o) => num(o.pl_orbincl)).find((x) => x !== null) ?? null;
    rows.push([host, deg(num(s.ra)), deg(num(s.dec)), sig(num(s.sy_dist)), teff, sig(rad, 3), sig(mass, 3), sig(num(s.st_lum), 3), s.st_spectype, sig(num(s.sy_vmag), 3), num(s.sy_snum), sig(inc, 4), planets]);
  }
  counts.systems = write('systems', ['name', 'ra', 'dec', 'dist', 'teff', 'rad', 'mass', 'logLum', 'spt', 'vmag', 'nstar', 'inc', 'planets'], rows, left);
}

// How many of each, for the menu before a file is loaded.
writeFileSync('src/data/generated/catalogs.json', `${JSON.stringify({ made: statSync(`${SRC}/exo.csv`).mtime.toISOString().slice(0, 10), counts })}\n`);
