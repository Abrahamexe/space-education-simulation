/**
 * Orbits of the moons and small bodies, fitted to the positions of JPL Horizons
 * (scripts/fetch-ephemeris.mjs) → src/data/generated/orbits.json.
 *
 * Moons: JPL's mean elements are rounded, so after 25 years many of them stand on the wrong side of
 * their planet. Here the same kind of orbit (an ellipse whose node and apsis turn evenly) is fitted to
 * Horizons' positions of 1990–2050; slow swings of the longitude (resonances) are added as sines.
 * Small bodies: osculating elements every 2 years; the app blends between neighbours.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const DIR = 'assets-src/ephemeris';
const J = (f) => JSON.parse(readFileSync(`src/data/${f}`, 'utf8'));
const DEG = Math.PI / 180;
const J2000 = 2451545;
const EPS = 23.4392911 * DEG;
/** The fits count from here (days since J2000): the end of 2026. */
const REF = 9853.5;

const rows = (id) => {
  const f = `${DIR}/${id}.txt`;
  if (!existsSync(f)) return [];
  return readFileSync(f, 'utf8').split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map((l) => l.split(',').map((x) => x.trim()));
};

function kepler(M, e) {
  let E = M;
  for (let i = 0; i < 30; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
}
/** Frame matrix (rows of basis columns) → ecliptic J2000. */
function frameOf(sat, parent) {
  if (sat.frame.startsWith('ecliptic')) return null;
  let ra = sat.laplacePoleRaDeg, dec = sat.laplacePoleDecDeg;
  if (!sat.frame.startsWith('laplace') || ra == null) [ra, dec] = [parent.rotation.poleRaDeg?.[0], parent.rotation.poleDecDeg?.[0]];
  if (ra == null) return null;
  // Uranus: the IAU's north pole is the one its moons turn about backwards; turned over.
  if (parent.id === 'uranus') { ra += 180; dec = -dec; }
  ra *= DEG; dec *= DEG;
  const z = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  const x = [-Math.sin(ra), Math.cos(ra), 0];
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return [x, y, z];
}
const toEcl = (v) => [v[0], v[1] * Math.cos(EPS) + v[2] * Math.sin(EPS), -v[1] * Math.sin(EPS) + v[2] * Math.cos(EPS)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** q = [a, e cosϖ, e sinϖ, tan(i/2) cosΩ, tan(i/2) sinΩ, λ0, n, ϖ', Ω', (A, B, w)…]; t in days from REF. */
function place(q, t) {
  let [a, k0, h0, p0, r0, L, n, dw, dO] = q;
  L += n * t;
  for (let i = 9; i < q.length; i += 3) L += q[i] * Math.sin(q[i + 2] * t) + q[i + 1] * Math.cos(q[i + 2] * t);
  const e = Math.min(Math.hypot(k0, h0), 0.95);
  const w = Math.atan2(h0, k0) + dw * t;
  const O = Math.atan2(r0, p0) + dO * t;
  const I = 2 * Math.atan(Math.hypot(p0, r0));
  const E = kepler((L - w) % (2 * Math.PI), e);
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const o = w - O;
  const u = x * Math.cos(o) - y * Math.sin(o), v = x * Math.sin(o) + y * Math.cos(o);
  return [u * Math.cos(O) - v * Math.cos(I) * Math.sin(O), u * Math.sin(O) + v * Math.cos(I) * Math.cos(O), v * Math.sin(I)];
}
const rms = (q, pts) => Math.sqrt(pts.reduce((s, p) => { const c = place(q, p.t); return s + (c[0] - p.r[0]) ** 2 + (c[1] - p.r[1]) ** 2 + (c[2] - p.r[2]) ** 2; }, 0) / pts.length) / q[0];

/** Levenberg–Marquardt with numeric derivatives. */
function fit(q0, pts, free) {
  let q = [...q0], lam = 1e-3, best = rms(q, pts);
  const span = Math.max(30, ...pts.map((p) => Math.abs(p.t)));
  const step = q.map((_, i) => (i === 0 ? q[0] * 1e-6 : i < 6 ? 1e-6 : i < 9 || (i - 9) % 3 === 2 ? 1e-6 / span : 1e-6));
  for (let it = 0; it < 60; it++) {
    const m = free.length, A = Array.from({ length: m }, () => new Float64Array(m)), b = new Float64Array(m);
    for (const p of pts) {
      const c = place(q, p.t);
      const d = free.map((j) => { const s = [...q]; s[j] += step[j]; const v = place(s, p.t); return [0, 1, 2].map((x) => (v[x] - c[x]) / q[0]); });
      for (let x = 0; x < 3; x++) { const res = (p.r[x] - c[x]) / q[0]; for (let i = 0; i < m; i++) { b[i] += d[i][x] * res; for (let j = 0; j <= i; j++) A[i][j] += d[i][x] * d[j][x]; } }
    }
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) A[i][j] = A[j][i];
    let ok = false;
    for (let tr = 0; tr < 8 && !ok; tr++) {
      const M = A.map((r, i) => [...r.map((v, j) => (i === j ? v * (1 + lam) + 1e-30 : v)), b[i]]);
      for (let i = 0; i < m; i++) { let pv = i; for (let k = i; k < m; k++) if (Math.abs(M[k][i]) > Math.abs(M[pv][i])) pv = k; [M[i], M[pv]] = [M[pv], M[i]]; for (let k = 0; k < m; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= m; j++) M[k][j] -= f * M[i][j]; } }
      const s = [...q]; free.forEach((j, i) => (s[j] += (M[i][m] / M[i][i]) * step[j]));
      const e = rms(s, pts);
      if (e < best) { const gain = 1 - e / best; q = s; best = e; lam = Math.max(lam / 5, 1e-9); ok = true; if (gain < 1e-6) return q; } else lam *= 6;
    }
    if (!ok) break;
  }
  return q;
}
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** Along-orbit error of every point, radians (−π…π). */
const lag = (q, pts) => pts.map((p) => { const c = place(q, p.t), d = place(q, p.t + 1e-4 / q[6]); const v = [0, 1, 2].map((x) => d[x] - c[x]); const l = Math.hypot(...v); return { t: p.t, y: dot([0, 1, 2].map((x) => p.r[x] - c[x]), v) / l / q[0] }; });

/** Best sine for the residual: period from 60 days to 200 years. */
function sine(res) {
  let top = null;
  for (let P = 60; P < 73000; P *= 1.004) {
    const w = (2 * Math.PI) / P; let ss = 0, sc = 0, cc = 0, ys = 0, yc = 0;
    for (const { t, y } of res) { const s = Math.sin(w * t), c = Math.cos(w * t); ss += s * s; sc += s * c; cc += c * c; ys += y * s; yc += y * c; }
    const D = ss * cc - sc * sc; if (D < 1e-9 * ss * cc) continue;
    const A = (ys * cc - yc * sc) / D, B = (yc * ss - ys * sc) / D, g = A * ys + B * yc;
    if (Math.hypot(A, B) < 1.5 && (!top || g > top.g)) top = { g, A, B, w };
  }
  return top;
}

const sats = J('generated/satellites.json').satellites;
const parents = Object.fromEntries([...J('planets.json').planets, ...J('dwarf-planets.json').bodies, ...J('asteroids.json').bodies].map((b) => [b.id, b]));
const moons = {}, report = [];
for (const m of J('moons.json').moons) {
  const sat = sats.find((s) => s.name === m.jplName);
  const F = frameOf(sat, parents[m.parent]);
  const pts = [0, 1, 2, 3].flatMap((p) => rows(`${m.id}-${p}`)).map((c) => { const r = c.slice(2, 5).map(Number); return { t: Number(c[0]) - J2000 - REF, r: F ? F.map((ax) => dot(toEcl(ax), r)) : r }; }).sort((a, b) => a.t - b.t);
  if (pts.length < 40) { report.push(`${m.id}: no data (${pts.length})`); continue; }
  // Short ephemerides end early: their dense month stands in for the present, and the fit is moved back after.
  const shift = pts.at(-1).t < 3000 && pts.at(-1).t !== pts.find((p) => p.t > 34)?.t ? pts.at(-1).t - 30 : 0;
  for (const p of pts) p.t -= shift;
  const yr = 365.25, t0 = REF + shift; // JPL's elements are for J2000
  const node = (sat.nodeDeg - (sat.nodePeriodYears ? (360 * t0) / yr / sat.nodePeriodYears : 0)) * DEG;
  const peri = (sat.nodeDeg + sat.omegaDeg + (sat.apsisPeriodYears ? (360 * t0) / yr / sat.apsisPeriodYears : 0)) * DEG;
  const ti = Math.tan((sat.iDeg * DEG) / 2);
  const near = pts.filter((p) => p.t > -6 && p.t < 35);
  if (near.length < 10) { report.push(`${m.id}: no recent data`); continue; }
  let q = null, e0 = 9;
  // Where on its orbit now, and which way the ellipse and its plane lie: tried all round, then fitted.
  const tries = [];
  for (let w = 0; w < 10; w++) for (let o = 0; o < (sat.iDeg > 0.05 ? 6 : 1); o++) {
    const W = peri + w * 36 * DEG, O = node + o * 60 * DEG;
    let top = null, e1 = 9;
    for (let n = 0; n < 24; n++) for (const dn of [-0.004, -0.002, 0, 0.002, 0.004]) {
      const s = [sat.aKm, sat.e * Math.cos(W), sat.e * Math.sin(W), ti * Math.cos(O), ti * Math.sin(O), n * 15 * DEG, ((2 * Math.PI) / sat.periodDays) * (1 + (dn * sat.periodDays) / 3), sat.apsisPeriodYears ? (2 * Math.PI) / yr / sat.apsisPeriodYears : 0, sat.nodePeriodYears ? (-2 * Math.PI) / yr / sat.nodePeriodYears : 0];
      const e = rms(s, near); if (e < e1) { e1 = e; top = s; }
    }
    if (top) tries.push({ q: top, e: e1 });
  }
  for (const c of tries.sort((x, y) => x.e - y.e).slice(0, 14)) {
    let s = fit(c.q, near, [5, 6]);
    s = fit(s, near, sat.periodDays < 15 ? [0, 1, 2, 3, 4, 5, 6] : [5]);
    const e = rms(s, near); if (s[0] > 0 && e < e0) { e0 = e; q = s; }
  }
  // JPL's apsis period counts from the node for some moons and from a fixed direction for others, and
  // a resonance can turn the ellipse backwards: each is tried over the whole span.
  const start = q, wa = sat.apsisPeriodYears ? (2 * Math.PI) / yr / sat.apsisPeriodYears : 0, wn = sat.nodePeriodYears ? (2 * Math.PI) / yr / sat.nodePeriodYears : 0;
  let best = 9;
  for (const dw of new Set([wa, wa - wn, -wa, 0])) {
    let c = [...start]; c[7] = dw;
    for (let span = 1.6 * yr; ; span *= 1.45) {
      c = fit(c, pts.filter((p) => Math.abs(p.t) < span), span < 4 * yr ? [0, 1, 2, 3, 4, 5, 6] : ALL);
      if (span > 40 * yr) break;
    }
    for (let k = 0; k < 4; k++) {
      const e = rms(c, pts); if (e < 0.002) break;
      const s = sine(lag(c, pts)); if (!s) break;
      const t = fit([...c, s.A, s.B, s.w], pts, [...ALL, ...[0, 1, 2].map((i) => c.length + i)]);
      if (rms(t, pts) < e * 0.85) c = t; else break;
    }
    const e = rms(c, pts); if (c[0] > 0 && e < best) { best = e; q = c; }
  }
  if (shift) { q[5] -= q[6] * shift; for (const [x, y, w] of [[1, 2, q[7]], [3, 4, q[8]]]) { const l = Math.hypot(q[x], q[y]), g = Math.atan2(q[y], q[x]) - w * shift; q[x] = l * Math.cos(g); q[y] = l * Math.sin(g); } for (const l of [near, pts]) for (const p of l) if (!p.done) { p.t += shift; p.done = 1; } }
  let steps;
  if (m.id === 'epimetheus') {
    // Longitude followed through the swaps with Janus: lag behind an even motion, every 40 days.
    const all = rows('epimetheus-steps').map((c) => { const v = c.slice(2, 5).map(Number), r = F.map((ax) => dot(toEcl(ax), v)); return { t: Number(c[0]) - J2000 - REF, r }; });
    const n = (2 * Math.PI) / 0.6945; const c = [151415, 0, 0, 0, 0, 0, n, start[7], start[8]];
    let last = 0; const lags = all.map((p) => { let y = Math.atan2(p.r[1], p.r[0]) - ((n * p.t) % (2 * Math.PI)); y += 2 * Math.PI * Math.round((last - y) / 2 / Math.PI); return (last = y); });
    // 20 days between samples, 40 in the table: a gentle average takes out the ellipse's own swing.
    steps = { t0: all[1].t, step: 40, lag: [] };
    for (let i = 1; i + 1 < all.length; i += 2) steps.lag.push((lags[i - 1] + 2 * lags[i] + lags[i + 1]) / 4);
    const at = (t) => { const x = Math.min(Math.max((t - steps.t0) / 40, 0), steps.lag.length - 1.001), i = Math.floor(x); return steps.lag[i] + (steps.lag[i + 1] - steps.lag[i]) * (x - i); };
    // The rest of the ellipse, with that longitude taken off.
    q = c; q[5] = 0;
    const err = Math.sqrt(all.reduce((s, p) => { const d = place([...q.slice(0, 5), at(p.t), n, 0, 0], p.t); return s + (d[0] - p.r[0]) ** 2 + (d[1] - p.r[1]) ** 2 + (d[2] - p.r[2]) ** 2; }, 0) / all.length) / q[0];
    moons[m.id] = { q, err: +(err / DEG).toFixed(2), steps }; report.push(`${m.id}: steps ${steps.lag.length} err ${(err / DEG).toFixed(2)}°`);
    continue;
  }
  const nearErr = rms(q, near) / DEG, all = rms(q, pts) / DEG;
  report.push(`${m.id}: now ${nearErr.toFixed(2)}° all ${all.toFixed(2)}° terms ${(q.length - 9) / 3} a ${(q[0] / sat.aKm).toFixed(4)} e ${Math.hypot(q[1], q[2]).toFixed(4)}/${sat.e}`);
  moons[m.id] = { q, err: +all.toFixed(2), errNow: +nearErr.toFixed(2) };
}
console.log(report.join('\n'));
if (!process.argv.includes('--write')) process.exit(0);

const r = (x, d) => +x.toFixed(d);
const outMoons = Object.fromEntries(Object.entries(moons).map(([id, { q, err, steps }]) => [id, { aKm: r(q[0], 1), e: r(Math.hypot(q[1], q[2]), 6), iDeg: r((2 * Math.atan(Math.hypot(q[3], q[4]))) / DEG, 4), nodeDeg: r(Math.atan2(q[4], q[3]) / DEG, 4), periDeg: r(Math.atan2(q[2], q[1]) / DEG, 4), longDeg: r((q[5] / DEG) % 360, 4), n: q[6] / DEG, periRate: q[7] / DEG, nodeRate: q[8] / DEG, ...(q.length > 9 ? { swings: Array.from({ length: (q.length - 9) / 3 }, (_, i) => [r(q[9 + 3 * i] / DEG, 4), r(q[10 + 3 * i] / DEG, 4), q[11 + 3 * i]]) } : {}), ...(steps ? { lag: { t0: steps.t0, step: steps.step, deg: steps.lag.map((x) => r(x / DEG, 2)) } } : {}), errDeg: err }]));
const outSmall = {};
for (const b of J('generated/small-bodies.json').bodies) {
  const s = rows(b.id);
  // JDTDB, date, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR (AU, days, degrees)
  if (s.length) outSmall[b.id] = s.map((c) => [Number(c[0]) - J2000, r(Number(c[11]), 8), r(Number(c[2]), 9), r(Number(c[4]), 6), r(Number(c[5]), 6), r(Number(c[6]), 6), r(Number(c[9]), 6), r(Number(c[8]), 10)]);
}
writeFileSync('src/data/generated/orbits.json', JSON.stringify({ _source: 'Fitted to JPL Horizons (ssd.jpl.nasa.gov/horizons) by scripts/build-orbits.mjs. Moons: in the frame of satellites.json; errDeg = root mean square error 1990–2050. Small bodies: [days since J2000, a (AU), e, i, node, peri, M (deg), n (deg/day)].', refDays: REF, moons: outMoons, small: outSmall }).replace(/("[a-z0-9]+":[{[])/g, '\n$1') + '\n');
