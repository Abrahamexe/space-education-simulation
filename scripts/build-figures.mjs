/**
 * The constellation figures' stars in space: place, true velocity and brightness of every star a figure's line
 * passes through. Lines: d3-celestial; stars: HYG v4.1 (Hipparcos places, proper motions, radial velocities).
 * Run: node scripts/build-figures.mjs   (sources in assets-src/stars, fetched by build-stars.mjs)
 * Writes public/data/stars/figures.json: { stars: [[x, y, z, vx, vy, vz, V, B−V, name, hip, rvKnown]], figures: [{ id, lines }] },
 * pc and pc per million years, J2000 equatorial.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const cons = JSON.parse(readFileSync('public/data/stars/constellations.json', 'utf8'));
const GREEK = { Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω' };
const D = Math.PI / 180;
const split = (l) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]);
const [head, ...lines] = readFileSync('assets-src/stars/hyg.csv', 'utf8').split(/\r?\n/);
const col = Object.fromEntries(split(head).map((h, i) => [h, i]));
const rows = [];
for (const l of lines) {
  if (!l) continue;
  const f = split(l);
  const n = (k) => Number(f[col[k]]);
  if (f[col.proper] === 'Sol' || !(n('mag') <= 7.2)) continue;
  rows.push({ ra: n('ra') * 15 * D, dec: n('dec') * D, dist: n('dist'), pmra: n('pmra'), pmdec: n('pmdec'), rv: n('rv'), mag: n('mag'), ci: f[col.ci] === '' ? 0.6 : n('ci'), name: f[col.proper], hip: n('hip'), bayer: f[col.bayer], flam: f[col.flam], con: f[col.con] });
}
const unit = (ra, dec) => [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
for (const r of rows) r.u = unit(r.ra, r.dec);
const KM_S_PC_MYR = 1.0227121650537;
const round = (x, k) => Number(x.toFixed(k));
const stars = [];
const index = new Map();
const missed = [];
function starAt([raDeg, decDeg]) {
  const u = unit(raDeg * D, decDeg * D);
  // The brightest within a quarter degree: a figure's star is never the faint one of a close pair.
  let best = null;
  for (const r of rows) {
    const c = u[0] * r.u[0] + u[1] * r.u[1] + u[2] * r.u[2];
    if (c < Math.cos(0.25 * D)) continue;
    if (!best || r.mag < best.mag) best = r;
  }
  if (!best) return void missed.push([raDeg, decDeg]) ?? -1;
  if (index.has(best)) return index.get(best);
  const r = best;
  // HYG writes 100000 pc for a distance it does not know: such a star is not drawn in space.
  const known = r.dist > 0 && r.dist < 99999;
  const d = known ? r.dist : 0;
  const east = [-Math.sin(r.ra), Math.cos(r.ra), 0];
  const north = [-Math.sin(r.dec) * Math.cos(r.ra), -Math.sin(r.dec) * Math.sin(r.ra), Math.cos(r.dec)];
  const [ve, vn, vr] = [4.74047e-3 * r.pmra * d, 4.74047e-3 * r.pmdec * d, r.rv].map((v) => v * KM_S_PC_MYR);
  const v = [0, 1, 2].map((i) => round(ve * east[i] + vn * north[i] + vr * r.u[i], 3));
  const letter = r.bayer ? `${GREEK[r.bayer.replace(/-?\d+$/, '')] ?? r.bayer}${r.bayer.match(/-(\d+)$/)?.[1] ?? ''}` : r.flam;
  stars.push([...r.u.map((x) => round(x * d, 3)), ...v, r.mag, round(r.ci, 2), r.name || (letter ? `${letter} ${r.con}` : `HIP ${r.hip}`), r.hip, known ? 1 : 0]);
  index.set(best, stars.length - 1);
  return stars.length - 1;
}
const figures = cons.map((c) => ({ id: c.id, lines: c.lines.map((l) => l.map(starAt).filter((i) => i >= 0)) }));
writeFileSync('public/data/stars/figures.json', JSON.stringify({ stars, figures }));
console.log(`${stars.length} stars, ${figures.length} figures, ${missed.length} points without a star`, missed.slice(0, 8), stars.filter((s) => !s[10]).map((s) => s[8]));
