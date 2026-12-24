/**
 * What circles the Earth: every object with a current two-line element set, as one small binary
 * (public/data/earthsats.bin) and their names (public/data/earthsats.txt, one a line, same order).
 *
 * Source: tle.ivanstanojevic.me, a public copy of CelesTrak's catalogue (US Space Force data).
 * Sets older than FRESH_DAYS are left out: those objects have come down, or are no longer followed.
 *
 *   node scripts/fetch-earthsats.mjs
 *
 * File: uint32 count, float64 epoch (JD, UTC); then for each object uint32 catalogue number and group << 24,
 * float32 mean motion (rad/day), and uint16 ×5: eccentricity, inclination, node, perigee, mean anomaly
 * (each of its full range), uint16 launch year. All brought to the one epoch.
 */
import fs from 'node:fs';
import { parseTle, STATION_MODULE } from '../src/spacecraft/tle.ts';

const API = 'https://tle.ivanstanojevic.me/api/tle/?sort=id&sort-dir=asc&page-size=100&page=';
const CACHE = 'assets-src/earthsats';
const FRESH_DAYS = 21;
const PARALLEL = 5;
fs.mkdirSync(CACHE, { recursive: true });

async function page(n) {
  const file = `${CACHE}/${n}.json`;
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(API + n, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      fs.writeFileSync(file, JSON.stringify(j));
      return j;
    } catch (e) {
      if (k > 4) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 * 2 ** k));
    }
  }
}

const first = await page(1);
const pages = Math.ceil(first.totalItems / 100);
const all = new Map();
let next = 1;
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  while (next <= pages) for (const m of (await page(next++)).member) all.set(m.satelliteId, m);
}));

/** Groups, in the order of src/bodies/EarthSwarm.ts. */
const G = { starlink: 0, constellation: 1, navigation: 2, geo: 3, station: 4, other: 5, rocket: 6, debris: 7 };
const NAV = /^(GPS |NAVSTAR|GSAT0|COSMOS .*\((7|8|9)\d\d[KM]?\)|GALILEO|BEIDOU|QZS|IRNSS|NVS-)/;
const BIG = /^(ONEWEB|IRIDIUM|GLOBALSTAR|ORBCOMM|FLOCK|LEMUR|KUIPER|QIANFAN|HULIANWANG|JILIN|GEELY|SPACEBEE|O3B|SKYSAT|ICEYE|CAPELLA|PLANET|DOVE|STARSHIELD|GUOWANG|YINHE|TIANQI|KINEIS|HAWK|AST )/;
const DAY = 86400;
const groupOf = (name, id, revs, e) => {
  if (/\bDEB\b|DEBRIS|COOLANT|FRAGMENT/.test(name)) return G.debris;
  if (/R\/B|ROCKET|AKM|PKM|\bPLAT\b/.test(name)) return G.rocket;
  if (/^STARLINK/.test(name)) return G.starlink;
  if (id === 25544 || id === 48274) return G.station;
  if (NAV.test(name) && revs < 3) return G.navigation;
  if (BIG.test(name)) return G.constellation;
  if (revs > 0.98 && revs < 1.02 && e < 0.02) return G.geo;
  return G.other;
};

// A station's own set may be one computed for days ahead: its module's, from tracking, is the better one.
const NAMED = { 25544: 'ISS', 48274: 'TIANGONG' };
for (const [id, module] of Object.entries(STATION_MODULE)) {
  const [s, m] = [all.get(Number(id)), all.get(module)];
  if (m) all.set(Number(id), { ...m, satelliteId: Number(id), name: NAMED[id], line1: m.line1.slice(0, 9) + (s ?? m).line1.slice(9, 17) + m.line1.slice(17) });
}

const newest = Math.min(Date.now(), Math.max(...[...all.values()].map((m) => Date.parse(m.date))));
const epoch = Math.floor(newest / 86400000) + 2440587.5;
const RE = 6378.137, MU = 398600.4418, J2 = 1.08262668e-3, TAU = Math.PI * 2;
const turn = (a) => (((a / TAU) % 1) + 1) % 1;
const list = [];
for (const m of all.values()) {
  const el = parseTle(m.line1, m.line2);
  if (!el || Math.abs(el.epochJd - epoch) > FRESH_DAYS) continue;
  const dt = (epoch - el.epochJd) * DAY;
  const a = Math.cbrt(MU / el.n ** 2);
  // Perigee under the ground: a broken set.
  if (a * (1 - el.e) < RE + 80) continue;
  const k = 1.5 * J2 * (RE / (a * (1 - el.e ** 2))) ** 2 * el.n;
  const year = Number(m.line1.slice(9, 11));
  list.push({
    id: m.satelliteId, name: m.name.trim(), group: groupOf(m.name.toUpperCase(), m.satelliteId, (el.n * DAY) / TAU, el.e),
    n: el.n * DAY, e: el.e, i: el.i / Math.PI, node: turn(el.raan - k * Math.cos(el.i) * dt),
    peri: turn(el.argp + k * (2 - 2.5 * Math.sin(el.i) ** 2) * dt), m: turn(el.m0 + el.n * dt + el.ndot2 * dt * dt),
    year: Number.isFinite(year) ? (year < 57 ? 2000 : 1900) + year : 0,
  });
}
list.sort((a, b) => a.group - b.group || a.id - b.id);
const buf = Buffer.alloc(12 + list.length * 20);
buf.writeUInt32LE(list.length, 0);
buf.writeDoubleLE(epoch, 4);
const u16 = (v) => Math.min(65535, Math.round(v * 65536) % 65536);
list.forEach((s, k) => {
  const o = 12 + k * 20;
  buf.writeUInt32LE(((s.group << 24) | s.id) >>> 0, o);
  buf.writeFloatLE(s.n, o + 4);
  [s.e, s.i, s.node, s.peri, s.m].forEach((v, j) => buf.writeUInt16LE(u16(v), o + 8 + j * 2));
  buf.writeUInt16LE(s.year, o + 18);
});
fs.writeFileSync('public/data/earthsats.bin', buf);
fs.writeFileSync('public/data/earthsats.txt', list.map((s) => s.name).join('\n'));
const counts = Object.fromEntries(Object.entries(G).map(([k, g]) => [k, list.filter((s) => s.group === g).length]));
console.log(all.size, 'read,', list.length, 'kept', counts, 'epoch', new Date((epoch - 2440587.5) * 86400000).toISOString(), buf.length, 'bytes');
for (const g of [2, 3, 4, 5]) console.log(g, list.filter((s) => s.group === g).slice(0, 400).filter((_, i) => i % 25 === 0).map((s) => s.name).join(' | '));
