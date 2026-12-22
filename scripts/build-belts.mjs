// The belts' real bodies: NASA/JPL Small-Body Database (ssd-api.jpl.nasa.gov/sbdb_query.api), the
// largest of each class with a well-measured orbit. Writes public/data/belts.bin (read by bodies/beltData.ts):
// Uint32 counts of the main belt (with Hildas and Trojans) and of the trans-Neptunian bodies, then
// per body, largest first, 9 Uint16: ln a, e, i, node, argument of perihelion, mean anomaly at J2000,
// ln diameter, albedo (0: not measured), kind (0 main belt, 1 Trojan, 2 trans-Neptunian).
// Run: node scripts/build-belts.mjs

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SRC = 'assets-src/belts';
mkdirSync(SRC, { recursive: true });
const FIELDS = 'pdes,epoch,a,e,i,om,w,ma,H,diameter,albedo,condition_code';
const J2000 = 2451545;
/** Gaussian constant (degrees per day at 1 AU). */
const K = (0.01720209895 * 180) / Math.PI;
const JUPITER_A = 5.202887;

async function rows(cls, hMax) {
  const file = `${SRC}/${cls}_${hMax}.json`;
  if (!existsSync(file)) {
    const cdata = encodeURIComponent(JSON.stringify({ AND: [`H|LT|${hMax}`] }));
    const r = await fetch(`https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=${FIELDS}&sb-class=${cls}&sb-cdata=${cdata}`);
    if (!r.ok) throw new Error(`${r.status} ${cls}`);
    writeFileSync(file, await r.text());
  }
  const j = JSON.parse(readFileSync(file, 'utf8'));
  return j.data.map((d) => Object.fromEntries(j.fields.map((f, k) => [f, d[k]])));
}

/** Drawn by the app as bodies of their own (scripts/fetch-data.mjs). */
const OWN = new Set(['1', '2', '4', '16', '21', '50000', '90377', '90482', '134340', '136108', '136199', '136472', '225088', '243', '253', '486958', '541132', '617', '624', '3548', '11351', '2018 AG37']);

/** Diameter (km) from the absolute magnitude, where none is measured. */
const sizeOf = (H, albedo) => (1329 / Math.sqrt(albedo)) * 10 ** (-H / 5);

function body(r, kind) {
  const [a, e, i, om, w, ma, H] = ['a', 'e', 'i', 'om', 'w', 'ma', 'H'].map((k) => Number(r[k]));
  if (OWN.has(r.pdes)) return null;
  if (!(a > 0) || !(e < 0.95) || r.ma === null || Number(r.condition_code) > (kind === 2 ? 5 : 3)) return null;
  const albedo = Number(r.albedo) || 0;
  const guess = kind === 1 ? 0.07 : kind === 2 ? 0.1 : a < 2.5 ? 0.2 : a < 2.82 ? 0.12 : 0.08;
  // A Trojan keeps Jupiter's pace on average: its own momentary rate would carry it out of the swarm.
  const n = K / (kind === 1 ? JUPITER_A : a) ** 1.5;
  const M0 = (((ma - n * (Number(r.epoch) - J2000)) % 360) + 360) % 360;
  return { a, e, i, om, w, M0, d: Number(r.diameter) || sizeOf(H, albedo || guess), albedo, kind };
}

const [inner, main, outer, trojans, tno] = await Promise.all([rows('IMB', 15.5), rows('MBA', 14.4), rows('OMB', 14.8), rows('TJN', 14), rows('TNO', 9.5)]);
const pick = (list, kind) => list.map((r) => body(r, kind)).filter(Boolean);
const bySize = (x) => x.sort((p, q) => q.d - p.d);
const near = bySize([...pick([...inner, ...main, ...outer], 0), ...pick(trojans, 1)]).slice(0, 24_000);
const far = bySize(pick(tno, 2).filter((b) => b.a < 120)).slice(0, 7000);

const u16 = (x) => Math.max(0, Math.min(65535, Math.round(x)));
const all = [...near, ...far];
const data = new Uint16Array(all.length * 9);
all.forEach((b, k) => {
  data.set([u16(Math.log(b.a) * 12_000), u16(b.e * 65535), u16((b.i / 180) * 65535), u16((b.om / 360) * 65535), u16((b.w / 360) * 65535), u16((b.M0 / 360) * 65535), u16(Math.log(b.d) * 7000), u16(b.albedo * 65535), b.kind], k * 9);
});
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/belts.bin', Buffer.concat([Buffer.from(Uint32Array.of(near.length, far.length).buffer), Buffer.from(data.buffer)]));
const sizes = (l) => `${l.length} (${l[0].d.toFixed(0)}–${l.at(-1).d.toFixed(1)} km)`;
console.log('main belt', sizes(near), 'Trojans', near.filter((b) => b.kind === 1).length, 'albedo measured', near.filter((b) => b.albedo).length, 'trans-Neptunian', sizes(far));
