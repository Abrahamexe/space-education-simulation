/**
 * When each planet of another star last stood between its star and us → src/data/generated/exo-phases.json.
 * Source: NASA Exoplanet Archive, table `ps`; for every planet the measurement that tells today's place best.
 * Radial-velocity planets do not transit: for them the moment comes from the passage of periastron.
 * usage: node scripts/build-exo-phases.mjs
 */
import { writeFileSync } from 'node:fs';

const HOST = { tauceti: 'tau Cet', epseri: 'eps Eri', kepler22: 'Kepler-22', hd189733: 'HD 189733', proxima: 'Proxima Cen', trappist1: 'TRAPPIST-1', barnard: "Barnard's star", '51peg': '51 Peg', kepler186: 'Kepler-186', kepler452: 'Kepler-452', toi700: 'TOI-700', '55cnc': '55 Cnc', kelt9: 'KELT-9', wasp12: 'WASP-12', kepler16: 'Kepler-16', betapic: 'bet Pic', teegarden: "Teegarden's Star", gj581: 'GJ 581', kepler90: 'KOI-351', psrb1257: 'PSR B1257+12' };
/** Phase uncertainty today above which the place is not claimed (turns). */
const MAX_TURNS = 0.2;
const cols = 'hostname,pl_letter,pl_refname,pl_orbper,pl_orbpererr1,pl_tranmid,pl_tranmiderr1,pl_orbtper,pl_orbtpererr1,pl_orblper,pl_orbeccen'.split(',');
const names = Object.values(HOST).map((h) => `'${h.replace(/'/g, "''")}'`).join(',');
const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?${new URLSearchParams({ format: 'json', query: `select ${cols} from ps where hostname in (${names})` })}`;
const rows = await (await fetch(url, { signal: AbortSignal.timeout(60_000) })).json();
const now = Date.now() / 86_400_000 + 2_440_587.5;
const out = {};
for (const [id, host] of Object.entries(HOST)) {
  for (const r of rows.filter((x) => x.hostname === host)) {
    const P = r.pl_orbper;
    if (!P) continue;
    const eP = r.pl_orbpererr1 ?? P * 0.01;
    const add = (t, eT, kind) => {
      const turns = Math.hypot((eP * (now - t)) / P, eT ?? P * 0.05) / P;
      const key = `${id}/${r.pl_letter}`;
      if (turns < MAX_TURNS && !(out[key]?.turns <= turns)) out[key] = { jd: +t.toFixed(5), days: P, turns: +turns.toFixed(3), kind, ref: r.pl_refname.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace('Gajdo&scaron;', 'Gajdoš').trim() };
    };
    if (r.pl_tranmid) add(r.pl_tranmid, r.pl_tranmiderr1, 'conjunction');
    if (r.pl_orbtper && r.pl_orblper != null) {
      const e = r.pl_orbeccen ?? 0, nu = ((90 - r.pl_orblper) * Math.PI) / 180;
      const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
      add(r.pl_orbtper + ((E - e * Math.sin(E)) / (2 * Math.PI)) * P, r.pl_orbtpererr1, 'periastron');
    }
  }
}
writeFileSync('src/data/generated/exo-phases.json', JSON.stringify({ _source: 'NASA Exoplanet Archive (table ps) by scripts/build-exo-phases.mjs. jd: conjunction (between star and Earth); days: period; turns: uncertainty of the place today.', planets: out }, null, 1) + '\n');
console.log(Object.keys(out).length, 'planets');
