/**
 * Every merger with measured masses in the gravitational-wave catalogues of LIGO, Virgo and KAGRA (GWTC, latest release
 * of each event), from the Gravitational Wave Open Science Center: gwosc.org, CC BY 4.0.
 * Run: node scripts/build-mergers.mjs → public/data/universe/mergers.json
 * Masses in Suns as they were there (source frame), distances in Mpc (luminosity distance), [value, minus, plus].
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const cache = 'assets-src/universe/gwtc.json';
if (!existsSync(cache)) {
  const r = await fetch('https://gwosc.org/eventapi/json/GWTC/');
  if (!r.ok) throw new Error(`GWOSC: ${r.status}`);
  writeFileSync(cache, await r.text());
}
const events = Object.values(JSON.parse(readFileSync(cache, 'utf8')).events);
const GPS_EPOCH = Date.UTC(1980, 0, 6);
const LEAP = 18; // since 2017; the first catalogue events of 2015–16 were 17, less than the shown precision
const range = (e, k) => [e[k], Math.abs(e[`${k}_lower`] ?? 0), Math.abs(e[`${k}_upper`] ?? 0)];
const out = events
  .filter((e) => e.mass_1_source && e.mass_2_source && e.luminosity_distance && e.redshift != null && !(e.p_astro != null && e.p_astro < 0.5))
  .map((e) => ({
    name: e.commonName.replace(/_\d+$/, ''),
    full: e.commonName,
    t: new Date(GPS_EPOCH + (e.GPS - LEAP) * 1000).toISOString().slice(0, 16),
    m1: range(e, 'mass_1_source'),
    m2: range(e, 'mass_2_source'),
    mf: e.final_mass_source ? range(e, 'final_mass_source') : null,
    d: range(e, 'luminosity_distance'),
    z: e.redshift,
    snr: e.network_matched_filter_snr,
    cat: e['catalog.shortName'],
  }))
  .sort((a, b) => (a.t < b.t ? 1 : -1));
const names = new Map();
for (const e of out) names.set(e.name, (names.get(e.name) ?? 0) + 1);
// Two in one day keep the time in their names.
for (const e of out) if (names.get(e.name) > 1) e.name = e.full;
writeFileSync('public/data/universe/mergers.json', JSON.stringify({ made: new Date().toISOString().slice(0, 10), events: out.map(({ full, ...e }) => (full === e.name ? e : { ...e, full })) }));
console.log(out.length, 'mergers', out[0].name, '…', out[out.length - 1].name, out[out.length - 1].t);
