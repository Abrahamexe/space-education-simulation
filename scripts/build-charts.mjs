// The clouds of points behind "Grafikte göster" in the cards (src/ui/charts.ts).
//
//   planets    mass and radius, both measured (not worked out from each other) and to 30 % or better
//   stars      temperature and radius of stars with planets, both with an error margin
//              (NASA Exoplanet Archive, pscomppars)
//   galaxies   distance by a method that needs no redshift, and velocity in the CMB frame
//              (Cosmicflows-4, Tully et al. 2023, J/ApJ/944/94; the table of build-science.mjs)
//
// Run: node scripts/build-charts.mjs   (downloads once into assets-src/science)

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/science';
const sig = (v, n = 4) => Number(v.toPrecision(n));

const COLS = 'pl_name,hostname,pl_rade,pl_radeerr1,pl_radeerr2,pl_rade_reflink,pl_bmasse,pl_bmasseerr1,pl_bmasseerr2,pl_bmassprov,st_teff,st_tefferr1,st_rad,st_raderr1';
const at = `${SRC}/chart-planets.json`;
if (!existsSync(at)) {
  const r = await fetch(`https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(`select ${COLS} from pscomppars`)}&format=json`, { signal: AbortSignal.timeout(90_000) });
  if (!r.ok) throw new Error(`${r.status} exoplanetarchive`);
  writeFileSync(at, Buffer.from(await r.arrayBuffer()));
}
const all = JSON.parse(readFileSync(at, 'utf8'));
const good = (v, a, b) => v > 0 && a && b && Math.max(Math.abs(a), Math.abs(b)) / v <= 0.3;
const planets = all
  .filter((p) => p.pl_bmassprov === 'Mass' && !/calculated/i.test(p.pl_rade_reflink ?? '') && good(p.pl_rade, p.pl_radeerr1, p.pl_radeerr2) && good(p.pl_bmasse, p.pl_bmasseerr1, p.pl_bmasseerr2))
  .map((p) => [p.pl_name, sig(p.pl_bmasse, 3), sig(p.pl_rade, 3)]);
const stars = [...new Map(all.filter((p) => p.st_teff > 0 && p.st_tefferr1 && p.st_rad > 0 && p.st_raderr1).map((p) => [p.hostname, [p.hostname, Math.round(p.st_teff), sig(p.st_rad, 3)]])).values()];

const lines = readFileSync(`${SRC}/cf4.tsv`, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
const head = lines[0].split('\t');
const galaxies = [];
for (const l of lines.slice(3)) {
  const r = Object.fromEntries(l.split('\t').map((v, i) => [head[i], v.trim()]));
  if (!['DMsnIa', 'DMsbf', 'DMtrgb', 'DMceph', 'DMmas'].some((k) => r[k])) continue;
  const [dm, v] = [Number(r.DM), Number(r.Vcmb)];
  if (!(dm > 0) || !(v > 0)) continue;
  galaxies.push([`PGC ${r.PGC}`, sig(10 ** (dm / 5 - 5)), Math.round(v)]);
}
const made = statSync(at).mtime.toISOString().slice(0, 10);
writeFileSync('public/data/charts.json', JSON.stringify({ made, planets, stars, galaxies }));
console.log({ planets: planets.length, stars: stars.length, galaxies: galaxies.length });
