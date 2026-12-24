/**
 * Positions of the moons and small bodies as JPL Horizons computes them, for the orbits of the app.
 * One request at a time, as JPL asks; answers are kept in assets-src/ephemeris (not in git).
 * usage: node scripts/fetch-ephemeris.mjs   then   node scripts/build-orbits.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const DIR = 'assets-src/ephemeris';
mkdirSync(DIR, { recursive: true });
const J = (f) => JSON.parse(readFileSync(`src/data/${f}`, 'utf8'));
const JD = (y) => 2451544.5 + (y - 2000) * 365.25;

async function ask(id, params) {
  const file = `${DIR}/${id}.txt`;
  if (existsSync(file)) return;
  const q = new URLSearchParams({ format: 'text', OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", REF_PLANE: "'ECLIPTIC'", CSV_FORMAT: "'YES'", ...params });
  for (let i = 0; i < 4; i++) {
    const t = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`, { signal: AbortSignal.timeout(40_000) }).then((r) => r.text()).catch(String);
    if (t.includes('$$SOE')) return writeFileSync(file, t);
    const span = t.match(/No ephemeris for target .* (after|prior to) A\.D\. (\d{4})/);
    if (span) return console.log(id, span[0].slice(0, 120));
    if (!t.includes('<html')) return console.log(id, t.slice(0, 300).replace(/\s+/g, ' '));
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.log('no answer', id);
}

const PLANET = { mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999, didymos: 920065803, haumea: 920136108, eris: 920136199 };
/** Moons of small bodies: Horizons' own numbers. */
const CODE = { dimorphos: 120065803, dysnomia: 120136199 };
/** The small moons of Pluto circle the point between Pluto and Charon. */
const AROUND = { styx: 9, nix: 9, kerberos: 9, hydra: 9 };
const sats = J('generated/satellites.json').satellites;
/** Uneven steps, so that no orbit is always caught at the same place: some years apart, some hours. */
const times = [];
for (let y = 1990; y <= 2050; y += 1.5) for (const k of [0, 0.137, 0.71]) times.push(JD(y) + y * 0.37 + k);
for (let k = 0; k < 40; k++) times.push(JD(2026.98) + k * 0.731);
times.sort((a, b) => a - b);
/** Shorter ephemerides: their own samples (years; the dense month sits near the end). Dimorphos: after the DART impact. */
const SHORT = { dimorphos: [2022.8, 2026.9], daphnis: [2004, 2018], dysnomia: [2001, 2029.5] };
const shortTimes = ([a, b]) => { const t = []; for (let k = 0; k < 40; k++) t.push(JD(b) - 1 - k * 0.731); for (let i = 0; i < 48; i++) t.push(JD(a + ((b - a) * i) / 48) + i * 0.137); return t.sort((x, y) => x - y); };

for (const m of J('moons.json').moons) {
  const code = CODE[m.id] ?? sats.find((s) => s.name === m.jplName)?.code;
  if (!code || !PLANET[m.parent]) continue;
  // The address must stay short: in parts.
  const list = SHORT[m.id] ? shortTimes(SHORT[m.id]) : times;
  for (let p = 0; p * 45 < list.length; p++)
    await ask(`${m.id}-${p}`, { COMMAND: `'${code}'`, EPHEM_TYPE: "'VECTORS'", CENTER: `'500@${AROUND[m.id] ?? PLANET[m.parent]}'`, TLIST: list.slice(p * 45, p * 45 + 45).map((t) => `'${t.toFixed(4)}'`).join(' '), VEC_TABLE: "'1'" });
}

/** Epimetheus and Janus trade orbits every four years: the longitude is followed step by step. */
await ask('epimetheus-steps', { COMMAND: "'611'", EPHEM_TYPE: "'VECTORS'", CENTER: "'500@699'", START_TIME: "'1990-Jan-01'", STOP_TIME: "'2049-Dec-01'", STEP_SIZE: "'20 d'", VEC_TABLE: "'1'" });

/** Orbits round the Sun every 2 years, for bodies that the planets pull about; Tempel 1 passed Jupiter in 2024: every half year. */
for (const b of J('generated/small-bodies.json').bodies) {
  if (b.e >= 0.99 || b.aAu > 40) continue;
  const n = b.designation.match(/^(\d+) /)?.[1];
  const c = b.designation.match(/^(\d+P)\//)?.[1];
  const d = b.designation.match(/(\d{4} [A-Z]+\d*)/)?.[1];
  await ask(b.id, { COMMAND: n ? `'${n};'` : c ? `'DES=${c};CAP;NOFRAG'` : `'DES=${d};'`, EPHEM_TYPE: "'ELEMENTS'", CENTER: "'500@10'", START_TIME: "'JD2444239.5'", STOP_TIME: "'JD2470539.5'", STEP_SIZE: b.id === 'tempel1' ? "'183 d'" : "'731 d'", OUT_UNITS: "'AU-D'" });
}
