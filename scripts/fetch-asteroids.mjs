/**
 * Asteroids passing near the Earth, for the "Asteroit yaklaşmaları" list: public/data/asteroids.json.
 *
 * Which and when: JPL's close-approach table (ssd-api.jpl.nasa.gov/cad.api). The way past the Earth: JPL Horizons,
 * geocentric positions in the ecliptic of J2000 (km), thinned to the points a drawn line needs.
 * New ones are found every night: run it again now and then (the card says from when the list is).
 *
 *   node scripts/fetch-asteroids.mjs
 *
 * One entry: id (designation), name, jd (closest, TDB), km (closest), v (km/s, relative to the Earth), h (absolute
 * magnitude), d (measured diameter, m), sigma (uncertainty of the time, minutes), t (hours from closest), p (km ×3).
 */
import fs from 'node:fs';

const KM_PER_AU = 149597870.7;
const DAY = 86400000;
/** Days of the way shown on each side of the closest point. */
const SPAN = 4;
/** Nothing is asked of JPL twice in one day. */
const CACHE = 'assets-src/asteroids';
fs.mkdirSync(CACHE, { recursive: true });

const iso = (t) => new Date(t).toISOString().slice(0, 10);
const now = Date.now();
async function get(url) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.json();
    } catch (e) {
      if (k > 3) throw e;
      await new Promise((ok) => setTimeout(ok, 1500 * 2 ** k));
    }
  }
}
async function near(from, to, distAu, hMax) {
  const j = await get(`https://ssd-api.jpl.nasa.gov/cad.api?date-min=${iso(from)}&date-max=${iso(to)}&dist-max=${distAu}&fullname=true&diameter=true${hMax ? `&h-max=${hMax}` : ''}`);
  return (j.data ?? []).map((r) => Object.fromEntries(j.fields.map((f, i) => [f, r[i]])));
}

const past = (await near(now - 30 * DAY, now, 0.013)).sort((a, b) => a.dist - b.dist).slice(0, 25);
const year = await near(now, now + 365 * DAY, 0.05);
const far = [...(await near(now, Date.UTC(2041, 0, 1), 0.02, 21.5)), ...(await near(now, Date.UTC(2041, 0, 1), 0.05, 18.5))];
const wanted = new Map([...past, ...year, ...far].map((r) => [`${r.des}@${r.cd.slice(0, 11)}`, r]));

/** "3.4e-05", "< 00:01" or "2_03:15" (days_hours:minutes) → minutes. */
function minutes(s) {
  const m = /(?:(\d+)_)?(\d+):(\d+)/.exec(s ?? '');
  return m ? Number(m[1] ?? 0) * 1440 + Number(m[2]) * 60 + Number(m[3]) : null;
}

async function track(des, jd, from, to, step) {
  const file = `${CACHE}/${des.replace(/\W/g, '_')}_${jd.toFixed(1)}_${step.replace(' ', '')}_${iso(now)}.json`;
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const q = new URLSearchParams({
    format: 'json', COMMAND: /^\d+$/.test(des) ? `'${des};'` : `'DES=${des};'`, OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', CENTER: "'500@399'",
    REF_PLANE: 'ECLIPTIC', OUT_UNITS: 'KM-S', VEC_TABLE: '1', CSV_FORMAT: 'YES', START_TIME: `'JD ${from}'`, STOP_TIME: `'JD ${to}'`, STEP_SIZE: `'${step}'`,
  });
  const { result } = await get(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`);
  const body = /\$\$SOE([\s\S]*)\$\$EOE/.exec(result ?? '')?.[1];
  if (!body) throw new Error(`${des}: ${String(result).slice(0, 300)}`);
  const rows = body.trim().split('\n').map((l) => l.split(',')).map((c) => [Number(c[0]), Number(c[2]), Number(c[3]), Number(c[4])]);
  fs.writeFileSync(file, JSON.stringify(rows));
  return rows;
}

/** Leaves out the points a straight line between their neighbours would pass within `tol` of the distance. */
function thin(rows) {
  const keep = new Uint8Array(rows.length);
  keep[0] = keep[rows.length - 1] = 1;
  const go = (a, b) => {
    let [worst, at] = [0, -1];
    for (let i = a + 1; i < b; i++) {
      const f = (rows[i][0] - rows[a][0]) / (rows[b][0] - rows[a][0]);
      const e = Math.hypot(...[1, 2, 3].map((k) => rows[a][k] + (rows[b][k] - rows[a][k]) * f - rows[i][k])) / Math.hypot(rows[i][1], rows[i][2], rows[i][3]);
      if (e > worst) [worst, at] = [e, i];
    }
    if (worst > 0.0015) { keep[at] = 1; go(a, at); go(at, b); }
  };
  go(0, rows.length - 1);
  return rows.filter((_, i) => keep[i]);
}

const items = [];
for (const [key, r] of wanted) {
  const jd = Number(r.jd);
  try {
    let rows = await track(r.des, jd, jd - SPAN, jd + SPAN, '1h');
    if (Number(r.dist) < 0.0026) {
      const close = await track(r.des, jd, jd - 0.25, jd + 0.25, '5m');
      rows = [...rows.filter((x) => Math.abs(x[0] - jd) > 0.2501), ...close].sort((a, b) => a[0] - b[0]);
    }
    rows = thin(rows);
    const least = Math.min(...rows.map((x) => Math.hypot(x[1], x[2], x[3])));
    const km = Number(r.dist) * KM_PER_AU;
    if (least > km * 1.1 + 40000 || least < km * 0.85) console.log('  distance differs', key, km.toFixed(0), least.toFixed(0));
    const full = r.fullname.trim();
    items.push({
      id: r.des, name: /^\d+ (?!\()(.+?) \(/.exec(full)?.[1] ?? full.replace(/^\d+ (?=\()/, '').replace(/[()]/g, ''),
      jd: +jd.toFixed(5), km: Math.round(km), v: +Number(r.v_rel).toFixed(1), h: +Number(r.h).toFixed(1),
      ...(r.diameter ? { d: Math.round(Number(r.diameter) * 1000) } : {}), sigma: minutes(r.t_sigma_f),
      t: rows.map((x) => +((x[0] - jd) * 24).toFixed(3)), p: rows.flatMap((x) => [Math.round(x[1]), Math.round(x[2]), Math.round(x[3])]),
    });
  } catch (e) { console.log('  left out', key, String(e).slice(0, 200)); }
}
items.sort((a, b) => a.jd - b.jd);
const out = 'public/data/asteroids.json';
fs.writeFileSync(out, JSON.stringify({ date: iso(now), until: iso(now + 365 * DAY), items }));
console.log(items.length, 'asteroids', (fs.statSync(out).size / 1e3).toFixed(0), 'kB, points', items.reduce((s, x) => s + x.t.length, 0));
