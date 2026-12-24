// The named galaxies of Laniakea for the universe map's catalogue: every NGC and IC galaxy that lies in
// the basin the map draws (public/data/universe/basin.bin).
//   names, places, types, sizes, tilts   OpenNGC (Mattia Verga, CC BY-SA 4.0; from NED, HyperLEDA, SIMBAD)
//   distances                            Cosmicflows-4 (Tully+ 2023, VizieR J/ApJ/944/94) where measured,
//                                        else Cosmicflows-3 (Tully+ 2016, J/AJ/152/50); PHANGS (Leroy+ 2021,
//                                        J/ApJS/257/43) where those are rough; else its cluster's (Virgo, Fornax),
//                                        its place on the map (2MRS) or its redshift
// Writes public/data/universe/galaxies.json.z. Run after build-universe.mjs: node scripts/build-galaxy-list.mjs

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SRC = 'assets-src/universe';
const cached = async (file, url) => {
  if (!existsSync(`${SRC}/${file}`)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    writeFileSync(`${SRC}/${file}`, await r.text());
  }
  return readFileSync(`${SRC}/${file}`, 'utf8');
};
const ngc = await cached('openngc.csv', 'https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/NGC.csv');
// Kept as PGC, Vcmb, DM, e_DM, RAJ2000, DEJ2000 in degrees (VizieR J/AJ/152/50/table3 gives h:m:s).
const cf3 = readFileSync(`${SRC}/cf3.tsv`, 'utf8');
const cf4 = await cached('cf4.tsv', 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/ApJ/944/94/table2&-out.max=unlimited&-out=PGC,Vcmb,DM,e_DM,RAJ2000,DEJ2000');

const RAD = Math.PI / 180;
const H0 = 70;
const C = 299_792.458;
const universe = JSON.parse(readFileSync('src/data/generated/universe.json', 'utf8'));
const basin = readFileSync('public/data/universe/basin.bin');
const { n: N, halfMpc: HALF } = universe.basin;
const unit = (ra, dec) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
const inside = (u, d) => {
  const [i, j, k] = u.map((x) => Math.floor(((x * d + HALF) / (2 * HALF)) * N));
  return [i, j, k].every((x) => x >= 0 && x < N) && basin[(k * N + j) * N + i] > 127;
};
/** Galactic → equatorial (J2000), degrees. */
function fromGalactic(l, b) {
  const [L, B, P] = [(122.932 - l) * RAD, b * RAD, 27.1283 * RAD];
  const dec = Math.asin(Math.sin(B) * Math.sin(P) + Math.cos(B) * Math.cos(P) * Math.cos(L));
  const ra = Math.atan2(Math.cos(B) * Math.sin(L), Math.sin(B) * Math.cos(P) - Math.cos(B) * Math.sin(P) * Math.cos(L));
  return [(ra / RAD + 192.8595 + 360) % 360, dec / RAD];
}
/** Heliocentric velocity → CMB frame (Planck 2018 dipole: 369.8 km/s towards RA 167.94°, Dec −6.94°). */
const APEX = unit(167.942, -6.944);
const toCmb = (v, u) => v + 369.82 * (u[0] * APEX[0] + u[1] * APEX[1] + u[2] * APEX[2]);

/** → the Local Group's frame (Karachentsev & Makarov 1996: 316 km/s towards l = 93°, b = −4°, i.e. RA 325°, Dec +47.5°). */
const GROUP = unit(...fromGalactic(93, -4));
const toGroup = (v, u) => v + 316 * (u[0] * GROUP[0] + u[1] * GROUP[1] + u[2] * GROUP[2]);

// Measured distances: Cosmicflows-4, and for the bright galaxies its table leaves out, Cosmicflows-3.
const cellOf = (ra, dec) => `${Math.floor(ra)},${Math.floor(dec)}`;
const readFlows = (text, how) => {
  const byPgc = new Map();
  const cells = new Map();
  const lines = text.split('\n').filter((l) => l && !l.startsWith('#'));
  const h = lines[0].split('\t').map((s) => s.trim());
  const at = (k) => h.indexOf(k);
  for (const l of lines.slice(3)) {
    const c = l.split('\t');
    const dm = Number(c[at('DM')]);
    if (!(dm > 0)) continue;
    const it = [10 ** (dm / 5 - 5), Number(c[at('e_DM')]), Number(c[at('RAJ2000')]), Number(c[at('DEJ2000')]), how];
    byPgc.set(Number(c[at('PGC')]), it);
    const k = cellOf(it[2], it[3]);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(it);
  }
  /** By number, else by place (OpenNGC gives some galaxies no PGC number). */
  return (pgc, ra, dec) => {
    if (byPgc.has(pgc)) return byPgc.get(pgc);
    for (const dr of [-1, 0, 1])
      for (const dd of [-1, 0, 1])
        for (const it of cells.get(cellOf((ra + dr + 360) % 360, dec + dd)) ?? []) if (Math.hypot((it[2] - ra) * Math.cos(dec * RAD), it[3] - dec) < 0.01) return it;
    return undefined;
  };
};
const flows4 = readFlows(cf4, 'M');
const flows3 = readFlows(cf3, 'N');
/** Spirals the PHANGS survey settled on a distance for (mostly Anand+ 2021): name → Mpc, error. */
const phangs = new Map(readFileSync(`${SRC}/phangs.tsv`, 'utf8').split('\n').slice(1).map((l) => l.split('\t')).map(([n, d, e]) => [n, [Number(d), Number(e)]]));
// The map's own points.
const meta = JSON.parse(readFileSync('public/data/universe/2mrs_meta.json', 'utf8'));
const pts = readFileSync('public/data/universe/2mrs.bin');
const P = new Float32Array(pts.buffer, pts.byteOffset, pts.length / 4);
const grid = new Map();
meta.ra.forEach((ra, i) => {
  const k = cellOf(ra, meta.dec[i]);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(i);
});
const nearest = (ra, dec) => {
  let best = -1;
  let bd = 40 / 3600;
  for (const dr of [-1, 0, 1])
    for (const dd of [-1, 0, 1])
      for (const i of grid.get(cellOf((ra + dr + 360) % 360, dec + dd)) ?? []) {
        const d = Math.hypot((meta.ra[i] - ra) * Math.cos(dec * RAD), meta.dec[i] - dec);
        if (d < bd) [best, bd] = [i, d];
      }
  return best;
};

/**
 * The two near clusters: their galaxies fly about at up to 1500 km/s, so one without a measured distance
 * stands at the cluster's own (Mei+ 2007; Blakeslee+ 2009).
 */
const CLUSTERS = [
  { ra: 187.7, dec: 12.4, deg: 6, vMax: 2800, dist: 16.5 },
  { ra: 54.62, dec: -35.45, deg: 3, vMax: 2600, dist: 20 },
];
const apart = (u, k) => Math.acos(Math.min(1, u.reduce((t, x, i) => t + x * unit(k.ra, k.dec)[i], 0))) / RAD;

const sexa = (s, k) => {
  const m = /([+-]?)(\d+):(\d+):([\d.]+)/.exec(s);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) + m[3] / 60 + m[4] / 3600) * k : NaN;
};
const num = (s) => (s?.trim() && Number.isFinite(Number(s)) ? Number(s) : null);
const [head, ...lines] = ngc.trim().split(/\r?\n/);
const H = head.split(';');
const cols = ['name', 'ra', 'dec', 'dist', 'err', 'how', 'type', 'maj', 'min', 'pa', 'v', 'cz', 'messier', 'common'];
const rows = [];
const why = { far: 0, noDistance: 0, outside: 0 };
const local = universe.localGroup;
const seen = new Set();
for (const l of lines) {
  const c = l.split(';');
  const o = Object.fromEntries(H.map((k, i) => [k, c[i]]));
  if (o.Type !== 'G') continue;
  const ra = sexa(o.RA, 15);
  const dec = sexa(o.Dec, 1);
  if (!Number.isFinite(ra)) continue;
  // The same galaxy under two numbers: the first stays.
  const spot = `${ra.toFixed(3)},${dec.toFixed(3)}`;
  if (seen.has(spot)) continue;
  const u = unit(ra, dec);
  const pgc = Number(/PGC 0*(\d+)/.exec(o.Identifiers)?.[1]);
  const m = flows4(pgc, ra, dec) ?? flows3(pgc, ra, dec);
  const on = nearest(ra, dec);
  const cz = num(o.RadVel) ?? (num(o.Redshift) !== null ? num(o.Redshift) * C : null) ?? (on >= 0 ? meta.cz[on] : null);
  let dist = null;
  let how = '';
  let home = null;
  // A rough measurement (Tully–Fisher on a galaxy seen face-on, say) that its speed contradicts is not taken.
  const rough = m && m[1] >= 0.3 && cz !== null && toGroup(cz, u) > 300 && Math.abs(Math.log2(m[0] / (toGroup(cz, u) / H0))) > 1 && !CLUSTERS.some((k) => apart(u, k) < k.deg);
  const ph = phangs.get(o.Name.replace(/^([A-Z]+)0*(\d.*)$/, '$1 $2'));
  if (ph && !(m && m[1] < 0.3)) [dist, how] = [ph[0], 'P'];
  else if (m && m[1] <= 0.55 && !rough) [dist, how] = [m[0], m[4]];
  else if (cz !== null && CLUSTERS.some((k) => (home = k) && cz < k.vMax && apart(u, k) < k.deg)) [dist, how] = [home.dist, 'C'];
  // Close by, the Local Group's own motion is as large as the expansion: speeds are counted from the Local Group.
  else if (cz !== null && toGroup(cz, u) < 1500) [dist, how] = toGroup(cz, u) > 150 ? [toGroup(cz, u) / H0, 'Z'] : [null, ''];
  else if (on >= 0) [dist, how] = [Math.hypot(P[on * 4], P[on * 4 + 1], P[on * 4 + 2]), 'K'];
  else if (cz !== null && toCmb(cz, u) > 300) [dist, how] = [toCmb(cz, u) / H0, 'Z'];
  if (!dist || !(dist > 0)) {
    why.noDistance++;
    continue;
  }
  if (dist > 215) {
    why.far++;
    continue;
  }
  // Members of the Local Group's list are drawn by the map itself.
  if (local.some((g) => Math.hypot((g.ra - ra) * Math.cos(dec * RAD), g.dec - dec) < 0.05)) continue;
  if (dist > 5 && !inside(u, dist)) {
    why.outside++;
    continue;
  }
  seen.add(spot);
  const r = (x, d) => (x === null ? null : Number(x.toFixed(d)));
  // OpenNGC files NGC 3190 under the number of its south-western half.
  if (o.Name === 'NGC3189') o.Name = 'NGC3190';
  rows.push([
    `${o.Name.replace(/^([A-Z]+)0*(\d.*)$/, '$1 $2')}`, r(ra, 4), r(dec, 4), Number(dist.toPrecision(4)), how === 'P' ? ph[1] : m && how === m[4] ? Number((0.4605 * m[1] * dist).toPrecision(2)) : null, how,
    o.Hubble || '', num(o.MajAx), num(o.MinAx), num(o.PosAng), num(o['V-Mag']) ?? num(o['B-Mag']), cz === null ? null : Math.round(cz), num(o.M), (o['Common names'] || '').split(',')[0],
  ]);
}
rows.sort((a, b) => a[3] - b[3]);
const text = JSON.stringify({ cols, rows });
writeFileSync('public/data/universe/galaxies.json.z', deflateSync(text, { level: 9 }));
const by = (i) => rows.reduce((t, r) => ({ ...t, [r[i]]: (t[r[i]] ?? 0) + 1 }), {});
console.log('group apex', fromGalactic(93, -4).map((x) => x.toFixed(1)));
console.log(rows.length, 'galaxies', by(5), why, 'no size', rows.filter((r) => !r[7]).length, 'no type', rows.filter((r) => !r[6]).length);
