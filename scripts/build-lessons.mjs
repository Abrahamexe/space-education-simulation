// The measurements behind the lessons (src/ui/lessons), as published.
//
//   spectra   Vega, the Sun, lambda Leporis (B0.5 IV) and VB 8 (M7 V): HST CALSPEC (Bohlin et al. 2014 and later);
//             3C 273: Brown et al. 2019 (MNRAS 489, 3351; MAST hlsp agnsedatlas). [nm, flux, strongest = 1]
//   transit   HD 189733 b: TESS sector 41, 2-minute cadence, folded and averaged. [hours, light]
//   rv        51 Pegasi: Lick, Butler et al. 2006 (NASA Exoplanet Archive). [day, m/s, error]
//   s2        S2 round Sgr A*, VLT positions: Gillessen et al. 2017 (arXiv 1611.09144), figure 2. [arcsec east, north]
//   m33       Rotation of M33: Corbelli et al. 2014 (arXiv 1409.2665), figure of the NFW fit.
//             v: [kpc, km/s, error]; stars, gas: [kpc, km/s]
//   bao       Galaxy correlation xi0 s² after reconstruction, 0.2 < z < 0.5 and 0.5 < z < 0.75: Ross et al. 2017
//             (arXiv 1607.03145). [Mpc/h, value, error]
//   sne       Pantheon+ (Scolnic et al. 2022, Brout et al. 2022). [z, distance modulus, error]
//   tracks    PARSEC 1.2S, Z = 0.017 (Bressan et al. 2012; Chen et al. 2015). [Myr, log L, log T, log R]
//
// Figures are vector drawings: their points are read back from the PDF of the arXiv source.
// Run: node scripts/build-lessons.mjs   (sources in assets-src/science/lessons)

import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const SRC = 'assets-src/science/lessons';
const raw = (f) => readFileSync(`${SRC}/${f}`);
const text = (f) => raw(f).toString('latin1');
const r = (v, n = 3) => Number(v.toFixed(n));

// ---- FITS binary tables ----------------------------------------------------------------------------
function fits(file, wanted) {
  const b = raw(file);
  let at = 0;
  for (;;) {
    const h = {};
    for (let end = false; !end; at += 2880)
      for (let i = 0; i < 36; i++) {
        const card = b.toString('latin1', at + i * 80, at + i * 80 + 80);
        const key = card.slice(0, 8).trim();
        if (key === 'END') end = true;
        else if (card[8] === '=') h[key] ??= card.slice(10).split(' /')[0].replace(/'/g, '').trim();
      }
    const naxis = Number(h.NAXIS);
    if (h.XTENSION === 'BINTABLE') {
      const size = { D: 8, E: 4, J: 4, I: 2, K: 8, B: 1, L: 1, A: 1 };
      const cols = {};
      let off = 0;
      for (let i = 1; i <= Number(h.TFIELDS); i++) {
        const [, n, t] = h[`TFORM${i}`].match(/^(\d*)([A-Z])/);
        cols[h[`TTYPE${i}`].toUpperCase()] = [off, t];
        off += (n === '' ? 1 : Number(n)) * size[t];
      }
      const get = { D: (o) => b.readDoubleBE(o), E: (o) => b.readFloatBE(o), J: (o) => b.readInt32BE(o), I: (o) => b.readInt16BE(o) };
      return Array.from({ length: Number(h.NAXIS2) }, (_, k) => wanted.map((w) => get[cols[w][1]](at + k * Number(h.NAXIS1) + cols[w][0])));
    }
    let bytes = naxis ? Math.abs(Number(h.BITPIX)) / 8 : 0;
    for (let i = 1; i <= naxis; i++) bytes *= Number(h[`NAXIS${i}`]);
    at += Math.ceil(bytes / 2880) * 2880;
  }
}

/** 380–760 nm in steps of 0.5 nm. */
function spectrum(points) {
  const out = [];
  for (let nm = 380; nm <= 760; nm += 0.5) {
    const near = points.filter(([w]) => Math.abs(w - nm) <= 0.25);
    if (near.length) out.push(near.reduce((s, p) => s + p[1], 0) / near.length);
    else {
      const i = points.findIndex(([w]) => w > nm);
      const [[a, u], [c, v]] = [points[i - 1], points[i]];
      out.push(u + ((v - u) * (nm - a)) / (c - a));
    }
  }
  const top = Math.max(...out);
  return out.map((v) => r(v / top, 4));
}
const calspec = (f) => spectrum(fits(f, ['WAVELENGTH', 'FLUX']).map(([w, v]) => [w / 10, v]).filter(([w]) => w > 370 && w < 770));
const spectra = {
  vega: calspec('alpha_lyr_stis_012.fits'),
  sun: calspec('sun_reference_stis_002.fits'),
  lamlep: calspec('lamlep_stis_008.fits'),
  vb8: calspec('vb8_stiswfcnic_004.fits'),
  q3c273: spectrum(text('3c273.txt').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.trim().split(/\s+/).map(Number)).map((c) => [c[0] * 1000, c[2]]).filter(([w]) => w > 370 && w < 770)),
};

// ---- Transit -------------------------------------------------------------------------------------------
// Period and mid-transit (BJD): Agol et al. 2010 (ApJ 721, 1861).
const P = 2.21857567;
const T0 = 2_454_279.436714;
const lc = fits('tess-hd189733-s41.fits', ['TIME', 'PDCSAP_FLUX', 'QUALITY']).filter((x) => x[2] === 0 && x[0] > 0 && x[1] > 0);
// 14 years after that date the sum of a tiny error in the period is about two minutes: the middle is found again.
const near = lc.map(([t, f]) => [((((t + 2_457_000 - T0) / P + 0.5) % 1) - 0.5) * P * 24, f]).filter(([h]) => Math.abs(h) < 1.6);
let LATE = 0;
let least = Infinity;
for (let shift = -0.12; shift <= 0.12; shift += 0.002) {
  // Where the falling and the rising side mirror each other best.
  const sum = new Map();
  for (const [h, f] of near) {
    const b = Math.round((h - shift) * 15);
    const [n, v] = sum.get(b) ?? [0, 0];
    sum.set(b, [n + 1, v + f]);
  }
  let miss = 0;
  for (let b = 1; b <= 20; b++) if (sum.has(b) && sum.has(-b)) miss += (sum.get(b)[1] / sum.get(b)[0] - sum.get(-b)[1] / sum.get(-b)[0]) ** 2;
  if (miss < least) [least, LATE] = [miss, shift];
}
const orbits = new Map();
for (const [t, f] of lc) {
  const n = Math.round((t + 2_457_000 - T0) / P);
  const h = (t + 2_457_000 - T0 - n * P) * 24 - LATE;
  if (Math.abs(h) <= 3) orbits.set(n, [...(orbits.get(n) ?? []), [h, f]]);
}
const bins = new Map();
for (const pts of orbits.values()) {
  // Each transit against its own straight line outside: the star's spots change slowly.
  const out = pts.filter(([h]) => Math.abs(h) > 1.2);
  if (out.length < 60 || pts.length < 150) continue;
  const n = out.length;
  const [sx, sy, sxx, sxy] = out.reduce((s, [x, y]) => [s[0] + x, s[1] + y, s[2] + x * x, s[3] + x * y], [0, 0, 0, 0]);
  const k = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const c = (sy - k * sx) / n;
  for (const [h, f] of pts) {
    const b = Math.round((h * 60) / 3);
    bins.set(b, [...(bins.get(b) ?? []), f / (c + k * h)]);
  }
}
const transit = [...bins].sort((a, b) => a[0] - b[0]).map(([b, v]) => [r((b * 3) / 60, 3), r(v.reduce((s, x) => s + x, 0) / v.length, 5)]);

const rv = [...text('rv51.tbl').matchAll(/^\s+(24\d{5}\.\d+)\s+(-?[\d.]+)\s+([\d.]+)/gm)].map((m) => [r(m[1] - 2_450_000, 3), Number(m[2]), Number(m[3])]);

// ---- Figures ---------------------------------------------------------------------------------------------
function drawing(file) {
  const s = text(file);
  let best = '';
  for (const m of s.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try {
      const t = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1');
      if (t.split(' l').length > best.split(' l').length) best = t;
    } catch {
      // Not a compressed stream (fonts, images).
    }
  }
  return best.replace(/\s+/g, ' ');
}
const N = '(-?[\\d.]+)';

const s2 = [];
{
  const d = drawing('gillessen2017-f2a.pdf');
  // Filled circles; the first point of the outline is the rightmost, at the centre's height.
  let ink = '';
  for (const m of d.matchAll(new RegExp(`([\\d.]+ [\\d.]+ [\\d.]+) rg|${N} ${N} m ((?:${N} ${N} ${N} ${N} ${N} ${N} c )+)h`, 'g'))) {
    if (m[1]) ink = m[1];
    else if (ink === '0 0 0.999985') {
      const xs = [...m[4].matchAll(new RegExp(`${N} ${N} c`, 'g'))].map((q) => Number(q[1]));
      const x = (Math.min(...xs) + Math.max(...xs)) / 2;
      s2.push([r(-((x - 192.945) / 60.787) * 0.025, 4), r(((Number(m[3]) - 99.27) / 58.888) * 0.025, 4)]);
    }
  }
}
const places = new Map(s2.map((p) => [p.join(), p]));

const m33 = {};
{
  const d = drawing('corbelli2014-cdm.pdf');
  const kpc = (x) => ((x - 106.32) / 420) * 25;
  const kms = (y) => ((y - 70.08) / 245.04) * 150;
  // The lower panel is drawn first; the upper one's points would read above 150 km/s.
  const low = d;
  const tri = [...low.matchAll(new RegExp(`${N} ${N} m ${N} ${N} l ${N} ${N} l ${N} ${N} l (?:h )?(?:f|b|B)`, 'g'))].map((m) => m.slice(1).map(Number)).map((q) => [q[2], (q[1] * 2 + q[3]) / 3]);
  const bars = [...low.matchAll(new RegExp(`${N} ${N} m ${N} ${N} l`, 'g'))].map((m) => m.slice(1).map(Number)).filter((q) => q[0] === q[2] && q[1] !== q[3]);
  const seen = new Set();
  m33.v = tri.filter(([x, y]) => kms(y) < 150 && !seen.has(x) && seen.add(x)).map(([x, y]) => {
    const near = bars.filter((q) => Math.abs(q[0] - x) < 0.3 && Math.min(q[1], q[3]) < y && Math.max(q[1], q[3]) > y);
    const err = Math.max(0, ...near.map((q) => Math.abs(q[1] - q[3])));
    return [r(kpc(x), 2), r(kms(y), 1), r((err / 245.04) * 150, 1)];
  });
  // The upper panel's first curve of each kind: the halo most likely with the measured stellar mass.
  const line = (dash) => {
    const m = [...low.matchAll(new RegExp(`\\[ ?${dash} ?\\] 0 d ((?:${N} ${N} [ml] )+)`, 'g'))].map((q) => [...q[1].matchAll(new RegExp(`${N} ${N} [ml]`, 'g'))]);
    const up = m.find((q) => Number(q[0][2]) > 315);
    return up.map((q) => [r(kpc(Number(q[1])), 2), r(kms(Number(q[2]) - 245.04), 1)]);
  };
  m33.gas = line('7.68 5.76');
  m33.stars = line('19.2 5.76');
}

const bao = {};
{
  const d = drawing('ross2017-xi.pdf');
  // Two panels, 30–155 Mpc/h across; error bars in the monopole's blue.
  const blue = '0.2745098 0.5098039 0.7058824';
  const at = [...d.matchAll(new RegExp(`2 w 1 j /Cs1 CS ${blue} SC (.*?) Q`, 'g'))].map((m) => m[1]);
  const panel = (s, y0, perUnit) =>
    [...s.matchAll(new RegExp(`${N} ${N} m ${N} ${N} l S`, 'g'))]
      .map((m) => m.slice(1).map(Number))
      .map(([x, a, , b]) => [r(30 + ((x - 72) / 446.4) * 125, 1), r(((a + b) / 2 - y0) / perUnit - 20, 1), r((b - a) / 2 / perUnit, 1)])
      .filter(([x]) => x > 30 && x < 155);
  bao.far = panel(at[0], 396, 316.8 / 100);
  bao.near = panel(at[1], 79.2, 316.8 / 99);
}

const sne = text('pantheon.dat').split('\n').slice(1).filter(Boolean).map((l) => l.split(' ')).filter((c) => c[13] === '0' && Number(c[2]) > 0.01).map((c) => [r(Number(c[2]), 4), r(Number(c[10]), 3), r(Number(c[11]), 3)]);

const tracks = {};
for (const m of ['001', '002', '005', '009', '020', '040']) {
  const [head, ...rows] = text(`parsec-${m}.dat`).trim().split('\n').map((l) => l.trim().split(/\s+/));
  const col = (n) => head.indexOf(n);
  const all = rows.map((q) => ({ t: Number(q[col('AGE')]) / 1e6, L: Number(q[col('LOG_L')]), T: Number(q[col('LOG_TE')]), R: Number(q[col('LOG_R')]) - Math.log10(6.957e10), H: Number(q[col('H_CEN')]) }));
  // From the main sequence on (the first hydrogen burnt in the centre); points spaced evenly along the diagram.
  const from = all.slice(all.findIndex((q) => q.H < all[0].H - 0.004));
  const out = [from[0]];
  let way = 0;
  for (let i = 1; i < from.length; i++) {
    way += Math.hypot((from[i].T - from[i - 1].T) * 4, from[i].L - from[i - 1].L);
    // The long, quiet main sequence too: a step at least every 40 million years or 1 % of the life.
    if (way > 0.03 || from[i].t - out.at(-1).t > Math.max(from.at(-1).t * 0.01, 0.02) || i === from.length - 1) {
      out.push(from[i]);
      way = 0;
    }
  }
  tracks[Number(m)] = out.map((q) => [r(q.t, 4), r(q.L), r(q.T, 4), r(q.R)]);
}

console.log({ late: r(LATE * 60, 1), transit: [transit.length, Math.min(...transit.map((x) => x[1]))], orbits: orbits.size, rv: rv.length, s2: places.size, m33: [m33.v.length, m33.v.at(-1), m33.gas.length, m33.stars.length], bao: [bao.near.length, bao.far.length, bao.near[1], bao.far[1], bao.near[14], bao.far[14]], sne: sne.length, tracks: Object.entries(tracks).map(([k, v]) => [k, v.length, v[0], v.at(-1)].join(' ')) });
console.log(m33.v.slice(0, 4), [...places.values()].slice(0, 4), Object.values(spectra).map((s) => s.length));
writeFileSync('public/data/lessons.json', JSON.stringify({ spectra, transit, rv, s2: [...places.values()], m33, bao, sne, tracks }));
