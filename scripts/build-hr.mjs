// The stars of the Hertzsprung–Russell scene ("Yıldızlar diziliyor"), each with its place, colour and brightness.
//
// Near ones: Gaia Catalogue of Nearby Stars (Gaia Collaboration, Smart et al. 2021; 100 pc), an even share of it.
// Clusters: members picked here from Gaia DR3 by place, parallax and proper motion about the known means.
// Reddening taken off with A_G = 2.7 E(B−V), E(BP−RP) = 1.33 E(B−V).
// Naked-eye ones: public/data/stars/stars-3d.bin (HYG v4.1) is read by the app itself.
//
// Output: public/data/stars/hr.bin.z (deflate) and hr.json with the counts and the clusters.
//   For each star, planar: int16 x, y, z (J2000 equatorial; pc × 300 for the near ones, offsets from the cluster's middle × 300),
//   int16 colour BP − RP × 5000, int16 M_G × 1500.
// Run: node scripts/build-hr.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const TAP = 'https://gea.esac.esa.int/tap-server/tap';
const D = Math.PI / 180;
async function ask(name, QUERY) {
  const p = `assets-src/stars/hr/${name}.csv`;
  if (existsSync(p)) return readFileSync(p, 'utf8');
  const r = await fetch(`${TAP}/async`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', PHASE: 'RUN', MAXREC: '400000', QUERY }) });
  const job = r.headers.get('location');
  if (!job) throw new Error(`${name}: ${r.status}`);
  for (;;) {
    const s = await fetch(`${job}/phase`).then((x) => x.text());
    if (s === 'COMPLETED') break;
    if (s === 'ERROR' || s === 'ABORTED') throw new Error(`${name}: ${s} ${(await fetch(`${job}/error`).then((x) => x.text())).slice(0, 400)}`);
    await new Promise((q) => setTimeout(q, 3000));
  }
  const text = await fetch(`${job}/results/result`).then((x) => x.text());
  writeFileSync(p, text);
  return text;
}
const rows = (t) => t.trim().split(/\r?\n/).slice(1).map((l) => l.split(',').map((v) => (v === '' ? NaN : Number(v))));

/** Middle (deg), radius (deg), parallax (mas) and its slack, proper motion (mas/yr) and its slack, distance (pc), E(B−V), age (million years). */
export const CLUSTERS = [
  { id: 'hper', at: [[34.74, 57.13], [35.58, 57.15]], r: 0.3, plx: 0.4, dp: 0.09, pm: [-0.68, -1.11], dpm: 0.25, pc: 2350, ebv: 0.55, myr: 14, bright: 16.5 },
  { id: 'pleiades', at: [[56.6, 24.11]], r: 5, plx: 7.36, dp: 0.45, pm: [19.95, -45.4], dpm: 4.5, pc: 136, ebv: 0.045, myr: 110, bright: 19 },
  { id: 'praesepe', at: [[130.05, 19.62]], r: 3.5, plx: 5.37, dp: 0.3, pm: [-36.05, -12.9], dpm: 2.8, pc: 186, ebv: 0.027, myr: 700, bright: 19 },
  { id: 'm67', at: [[132.85, 11.814]], r: 0.7, plx: 1.15, dp: 0.13, pm: [-10.97, -2.92], dpm: 0.55, pc: 860, ebv: 0.04, myr: 3500, bright: 18.5 },
  { id: 'n6397', at: [[265.175, -53.674]], r: 0.28, plx: 0.41, dp: 0.2, pm: [3.26, -17.66], dpm: 0.9, pc: 2480, ebv: 0.18, myr: 13000, bright: 19, core: 0.02 },
];

const near = rows(await ask('gcns', `SELECT xcoord_50, ycoord_50, zcoord_50, ra, dec, dist_50, phot_g_mean_mag, phot_bp_mean_mag, phot_rp_mean_mag, phot_bp_mean_flux_over_error, phot_rp_mean_flux_over_error, ruwe, wd_prob, source_id FROM external.gaiaedr3_gcns_main_1 WHERE gcns_prob > 0.5`));
console.log('gcns', near.length);
const groups = [];
const put = (list) => groups.push(list);
// Clean colours only; the same cut for all, so that the shares of the kinds stay as they are.
const ok = near.filter((s) => s[5] < 0.1 && s[9] > 12 && s[10] > 12 && Number.isFinite(s[6] + s[7] + s[8]));
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const SHARE = 0.28;
const kept = ok.filter(() => rnd() < SHARE);
put(kept.map((s) => {
  const d = s[5] * 1000, [a, e] = [s[3] * D, s[4] * D];
  return [d * Math.cos(e) * Math.cos(a), d * Math.cos(e) * Math.sin(a), d * Math.sin(e), s[7] - s[8], s[6] - 5 * Math.log10(d / 10)];
}));
console.log('clean', ok.length, 'kept', kept.length, 'white dwarfs', kept.filter((s) => s[12] > 0.5).length);
const meta = [];
for (const c of CLUSTERS) {
  const list = [];
  for (const [k, [ra, dec]] of c.at.entries()) {
    const t = await ask(`${c.id}${k}`, `SELECT ra, dec, parallax, pmra, pmdec, phot_g_mean_mag, bp_rp, phot_bp_rp_excess_factor FROM gaiadr3.gaia_source WHERE 1 = CONTAINS(POINT(ra, dec), CIRCLE(${ra}, ${dec}, ${c.r})) AND phot_g_mean_mag < ${c.bright} AND parallax BETWEEN ${c.plx - c.dp * 1.6} AND ${c.plx + c.dp * 1.6} AND pmra BETWEEN ${c.pm[0] - c.dpm} AND ${c.pm[0] + c.dpm} AND pmdec BETWEEN ${c.pm[1] - c.dpm} AND ${c.pm[1] + c.dpm} AND bp_rp IS NOT NULL AND visibility_periods_used > 7`);
    for (const [a, d, plx, mx, my, g, col] of rows(t)) {
      const off = Math.hypot((a - ra) * Math.cos(dec * D), d - dec);
      if (Math.abs(plx - c.plx) > c.dp * (g > 17 ? 1.6 : 1) || Math.hypot(mx - c.pm[0], my - c.pm[1]) > c.dpm || (c.core && off < c.core)) continue;
      // Across the sky as seen; along the line of sight Gaia cannot tell them apart, so as deep as it is wide.
      const [x, y] = [(a - c.at[0][0]) * Math.cos(dec * D) * D * c.pc, (d - c.at[0][1]) * D * c.pc];
      const deep = (rnd() + rnd() + rnd() - 1.5) * Math.max(1, Math.hypot(...[(a - ra) * Math.cos(dec * D), d - dec].map((q) => q * D * c.pc))) * 1.2;
      const [sa, ca, sd, cd] = [Math.sin(c.at[0][0] * D), Math.cos(c.at[0][0] * D), Math.sin(c.at[0][1] * D), Math.cos(c.at[0][1] * D)];
      list.push([-sa * x - ca * sd * y + ca * cd * deep, ca * x - sa * sd * y + sa * cd * deep, cd * y + sd * deep, col - 1.33 * c.ebv, g - 5 * Math.log10(c.pc / 10) - 2.7 * c.ebv]);
    }
  }
  console.log(c.id, list.length, 'brightest', Math.min(...list.map((s) => s[4])).toFixed(2));
  put(list);
  meta.push({ id: c.id, n: list.length, at: c.at[0], pc: c.pc, myr: c.myr });
}
const all = groups.flat();
const out = new Int16Array(all.length * 5);
const K = [300, 300, 300, 5000, 1500];
all.forEach((s, i) => s.forEach((v, q) => (out[q * all.length + i] = Math.max(-32767, Math.min(32767, Math.round(v * K[q]))))));
writeFileSync('public/data/stars/hr.bin.z', deflateSync(Buffer.from(out.buffer), { level: 9 }));
writeFileSync('public/data/stars/hr.json', JSON.stringify({ made: new Date().toISOString().slice(0, 10), near: groups[0].length, of: ok.length, clusters: meta }));
console.log(all.length, 'stars', deflateSync(Buffer.from(out.buffer), { level: 9 }).length, 'bytes');
