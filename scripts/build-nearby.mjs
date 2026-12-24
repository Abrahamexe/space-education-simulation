/**
 * The stars within 150 light years, for the light sphere: HYG v4.1 places, and the planets known round them
 * (NASA Exoplanet Archive, pscomppars). Run: node scripts/build-nearby.mjs   (hyg.csv fetched by build-stars.mjs)
 * Writes public/data/stars/nearby.json: { made, stars: [[x, y, z, V, B−V, name, planets, [names of small temperate ones]]] }
 * pc, J2000 equatorial, nearest first.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const MAX = 46;
const cache = 'assets-src/stars/exo-near.json';
if (!existsSync(cache)) {
  const q = `select hostname,ra,dec,sy_dist,sy_pnum,sy_vmag,st_teff,pl_name,pl_rade,pl_bmasse,pl_insol,pl_eqt,hip_name from pscomppars where sy_dist < ${MAX}`;
  const r = await fetch(`https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=json&query=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(`exoplanets: ${r.status}`);
  writeFileSync(cache, await r.text());
}
const D = Math.PI / 180;
const GREEK = { Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω' };
const split = (l) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]);
const [head, ...lines] = readFileSync('assets-src/stars/hyg.csv', 'utf8').split(/\r?\n/);
const col = Object.fromEntries(split(head).map((h, i) => [h, i]));
const at = (ra, dec, d) => [Math.cos(dec * D) * Math.cos(ra * D) * d, Math.cos(dec * D) * Math.sin(ra * D) * d, Math.sin(dec * D) * d];
const out = [];
for (const l of lines) {
  if (!l) continue;
  const f = split(l);
  const n = (k) => Number(f[col[k]]);
  const d = n('dist');
  if (f[col.proper] === 'Sol' || !(d > 0 && d < MAX)) continue;
  const b = f[col.bayer];
  const letter = b ? `${GREEK[b.replace(/-?\d+$/, '')] ?? b}${b.match(/-(\d+)$/)?.[1] ?? ''}` : f[col.flam];
  const name = f[col.proper] || (letter ? `${letter} ${f[col.con]}` : f[col.gl] || (f[col.hip] ? `HIP ${f[col.hip]}` : ''));
  out.push({ p: at(n('ra') * 15, n('dec'), d), d, v: n('mag'), bv: f[col.ci] === '' ? 1.2 : n('ci'), name, hip: f[col.hip], gl: f[col.gl], n: 0, hz: [] });
}
const byHip = new Map(out.filter((s) => s.hip).map((s) => [s.hip, s]));
const hosts = new Map();
for (const p of JSON.parse(readFileSync(cache, 'utf8'))) {
  const h = hosts.get(p.hostname) ?? { ...p, hz: [] };
  hosts.set(p.hostname, h);
  // Small (rocky or so) and lit about as much as the Earth: Kopparapu et al. (2013), wide limits.
  if (p.pl_insol > 0.2 && p.pl_insol < 1.78 && (p.pl_rade ? p.pl_rade < 1.8 : p.pl_bmasse < 6)) h.hz.push(p.pl_name);
}
let joined = 0;
for (const h of hosts.values()) {
  const q = at(h.ra, h.dec, h.sy_dist);
  let s = byHip.get((h.hip_name ?? '').match(/\d+/)?.[0]);
  if (!s) {
    // The same star under another name: within a quarter light year or so across, and alike in distance.
    let best = 0.12;
    for (const o of out) {
      const k = o.d / h.sy_dist;
      if (k < 0.85 || k > 1.15) continue;
      const m = Math.hypot(...o.p.map((x, i) => x / k - q[i]));
      if (m < best && Math.abs(o.v - (h.sy_vmag ?? o.v)) < 1.5) [best, s] = [m, o];
    }
  }
  if (s) joined++;
  else {
    // B − V from the temperature (Ballesteros 2012, turned round by table).
    const t = h.st_teff ?? 3200;
    const bv = t < 3000 ? 1.9 : t < 3500 ? 1.55 : t < 4500 ? 1.25 : t < 5500 ? 0.8 : 0.55;
    out.push((s = { p: q, d: h.sy_dist, v: h.sy_vmag ?? 15, bv, name: h.hostname, hip: '', gl: '', n: 0, hz: [] }));
  }
  // The planets' measured distance (Gaia) is the better one.
  s.p = q;
  s.d = h.sy_dist;
  s.n = h.sy_pnum;
  s.hz = h.hz;
  if (/^HIP |^NN |^$/.test(s.name)) s.name = h.hostname;
}
out.sort((a, b) => a.d - b.d);
const r = (x, k) => Number(x.toFixed(k));
writeFileSync('public/data/stars/nearby.json', JSON.stringify({ made: new Date().toISOString().slice(0, 10), stars: out.map((s) => [...s.p.map((x) => r(x, 2)), r(s.v, 1), r(s.bv, 1), s.name, ...(s.n ? [s.n, s.hz] : [])]) }));
console.log(out.length, 'stars', hosts.size, 'hosts', joined, 'joined', out.slice(0, 12).map((s) => `${s.name} ${s.d.toFixed(2)} ${s.n}`).join('; '));
