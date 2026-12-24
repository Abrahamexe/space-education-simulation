/**
 * The Sun's life for "Güneş'in ömrü": the evolutionary track of a star of one solar mass and the Sun's make-up, from its
 * birth to a young white dwarf. MIST v1.2 (Choi et al. 2016; Dotter 2016; MESA, Paxton et al.), [Fe/H] = 0, not rotating:
 * https://mist.science/data/tarballs_v1.2/MIST_v1.2_feh_p0.00_afe_p0.0_vvcrit0.0_EEPS.txz, its 00100M.track.eep unpacked
 * into assets-src/sunlife. Run: node scripts/build-sunlife.mjs → public/data/sunlife.json
 * { parts: [[id, first share of the line]], rows: [[age (yr), mass, log L, log T, log R]] }, solar units; the rows are
 * evenly spaced along the line of time shown, which gives the short last stages more room than their years.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';

const DIR = 'assets-src/sunlife/';
const sub = readdirSync(DIR).find((d) => d.startsWith('MIST') && statSync(DIR + d).isDirectory());
const lines = readFileSync(`${DIR}${sub}/00100M.track.eep`, 'utf8').trim().split(/\r?\n/);
const names = lines[11].slice(1).trim().split(/\s+/);
const col = ['star_age', 'star_mass', 'log_L', 'log_Teff', 'log_R'].map((n) => names.indexOf(n));
const track = lines.slice(12).map((l) => l.trim().split(/\s+/).map(Number)).map((r) => col.map((c) => r[c]));

/** Along the track by a (fractional) row number. */
const at = (x) => {
  const i = Math.min(track.length - 2, Math.max(0, Math.floor(x)));
  return track[i].map((v, k) => v + (track[i + 1][k] - v) * (x - i));
};
const rowOfAge = (age) => {
  const i = track.findIndex((r) => r[0] > age) - 1;
  return i + (age - track[i][0]) / (track[i + 1][0] - track[i][0]);
};

// The model is a star like the Sun, not the Sun itself: at the Sun's age it is a tenth too bright and 2 % too large.
// Every value is given in proportion to that day's, so that today reads 1.
const NOW = 4.568e9;
const now = at(rowOfAge(NOW));
const T0 = Math.log10(5772);

// The line of time: [id, first row, last row, share, spacing by age (true) or by the model's own steps (false)].
const E = [1, 202, 353, 454, 605, 631, 707, 808, 1409, 1710].map((n) => n - 1);
const PARTS = [
  ['birth', rowOfAge(1e5), E[1], 0.07, false],
  ['main', E[1], E[3], 0.3, true],
  ['sub', E[3], E[4], 0.23, false],
  ['helium', E[4], E[6], 0.09, false],
  ['second', E[6], E[8], 0.18, false],
  ['end', E[8], E[9], 0.13, false],
];
const N = 900;
const rows = [];
const parts = [];
let from = 0;
for (const [id, a, b, share, byAge] of PARTS) {
  parts.push([id, Number(from.toFixed(4))]);
  const n = Math.round(share * N);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const x = byAge ? rowOfAge(at(a)[0] + (at(b)[0] - at(a)[0]) * k) : a + (b - a) * k;
    rows.push(at(x));
  }
  from += share;
}
rows.push(at(track.length - 1));
const out = rows.map(([age, m, l, t, r]) => [Math.round(age), Number(m.toFixed(4)), Number((l - now[2]).toFixed(4)), Number((t - now[3] + T0).toFixed(4)), Number((r - now[4]).toFixed(4))]);
writeFileSync('public/data/sunlife.json', JSON.stringify({ now: NOW, parts, rows: out }));

const AU = 215.032;
const show = (r) => `${(r[0] / 1e9).toFixed(6)} Gyr (${((r[0] - NOW) / 1e9).toFixed(4)}) M ${r[1]} L ${(10 ** r[2]).toPrecision(4)} T ${(10 ** r[3]).toFixed(0)} R ${(10 ** r[4]).toPrecision(4)} = ${(10 ** r[4] / AU).toFixed(3)} AU`;
console.log('bytes', statSync('public/data/sunlife.json').size, 'rows', out.length, 'offsets', now.slice(2));
for (const [id, s] of parts) console.log(id, s, show(out[Math.round(s * (out.length - 1))]));
console.log('end', show(out.at(-1)));
for (const [p, a] of [['mercury', 0.387], ['venus', 0.7233], ['earth', 1], ['mars', 1.5237]]) {
  const i = out.findIndex((r) => 10 ** r[4] / AU >= a / r[1]);
  console.log(p, i < 0 ? 'stays' : `${i / (out.length - 1)} ${show(out[i])}`);
}
const top = (a, b) => out.slice(a, b).reduce((x, r) => (r[4] > x[4] ? r : x));
console.log('first tip', show(top(0, 560)), '\nsecond tip', show(top(560, 901)));
console.log('L 1.1', show(out.find((r) => r[0] > NOW && r[2] > Math.log10(1.1))));
for (const T of [1e4, 3e4, 1e5]) console.log('T', T, out.findIndex((r, i) => i > 780 && 10 ** r[3] > T) / 900, show(out.find((r, i) => i > 780 && 10 ** r[3] > T) ?? out.at(-1)));
