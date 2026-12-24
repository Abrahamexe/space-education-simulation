/**
 * The fourteen pulsars of the Pioneer plaques and the Voyager record's cover: ATNF Pulsar Catalogue (psrcat.db, fetched by
 * build-catalogs.mjs) for the period, how it slows and the pulse's width; places from the app's own pulsar list.
 * Run: node scripts/build-plaque.mjs → public/data/stars/plaque.json
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { join } from 'node:path';

const NAMES = ['B0329+54', 'B0525+21', 'B0531+21', 'B0823+26', 'B0833-45', 'B0950+08', 'B1240-64', 'B1451-68', 'B1642-03', 'B1727-47', 'B1929+10', 'B1933+16', 'B2016+28', 'B2217+47'];
const find = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? find(join(d, f)) : f === 'psrcat.db' ? [join(d, f)] : []));
const blocks = readFileSync(find('assets-src/catalogs/psr')[0], 'utf8').split(/^@-+$/m).map((b) => {
  const o = {};
  for (const l of b.split(/\r?\n/)) {
    const [k, v] = l.split(/\s+/);
    if (k && v && !(k in o)) o[k] = v;
  }
  return o;
});
const raw = readFileSync('public/data/catalog/pulsars.json.z');
const list = JSON.parse((() => { try { return inflateSync(raw); } catch { return inflateRawSync(raw); } })());
const C = Object.fromEntries(list.cols.map((c, i) => [c, i]));
const DAY = 86400;
const out = NAMES.map((name) => {
  const b = blocks.find((x) => x.PSRB === name);
  const r = list.rows.find((x) => x[C.name] === name || x[C.alt] === name || x[C.name] === b.PSRJ);
  let p = Number(b.P0);
  let p1 = Number(b.P1);
  if (!p) {
    const f = Number(b.F0);
    p = 1 / f;
    p1 = -Number(b.F1) / (f * f);
  }
  const epoch = Number(b.PEPOCH);
  // MJD 41379: 3 March 1972, Pioneer 10's launch.
  const at = (mjd) => p + p1 * (mjd - epoch) * DAY;
  return { name, j: b.PSRJ, ra: r?.[C.ra], dec: r?.[C.dec], dist: r?.[C.dist], how: r?.[C.how], p72: at(41379), p1, w50: b.W50 ? Number(b.W50) / 1000 : null };
});
writeFileSync('public/data/stars/plaque.json', JSON.stringify(out));
console.table(out);
