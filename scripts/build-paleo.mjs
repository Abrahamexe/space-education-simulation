// The Earth's past for "Dünya'nın geçmişi": public/data/paleo/*.
//
// Sources, all in assets-src/paleo (not in the repository):
//  grids/<age>.nc    elevations 0–540 Ma, 0.2°: Scotese & Wright 2018, PALEOMAP PaleoDEMs (CC BY 4.0), earthbyte.org
//  atlas/<age>.jpg   PALEOMAP PaleoAtlas v3, Scotese 2016: where the ice lay
//  model/*           PALEOMAP plate model: rotations and plate outlines, Scotese 2016
//  phanda.csv        global temperature and CO₂: Judd et al. 2024, Science 385, eadk3705 (CC BY 4.0), github.com/EJJudd/PhanDA
//  astrogeo.txt      length of the day, distance of the Moon: Farhat et al. 2022, A&A 665, L1 (AstroGeo22)
//  tool/             `npm i h5wasm` there: reads the grids
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import sharp from 'sharp';

const SRC = 'assets-src/paleo';
const OUT = 'public/data/paleo';
const { default: h5 } = await import(pathToFileURL(resolve(`${SRC}/tool/node_modules/h5wasm/dist/node/hdf5_hl.js`)).href);
await h5.ready;
fs.mkdirSync(OUT, { recursive: true });

const RAD = Math.PI / 180;
const AGES = fs.readdirSync(`${SRC}/grids`).map((f) => Number(f.slice(0, -3))).sort((a, b) => a - b);

// ---- Rotations ------------------------------------------------------------------------------------
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qinv = (q) => [q[0], -q[1], -q[2], -q[3]];
const vec = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const ll = (v) => [Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD, Math.atan2(v[1], v[0]) / RAD];
const pole = (lat, lon, deg) => {
  const u = vec(lat, lon);
  const s = Math.sin((deg * RAD) / 2);
  return [Math.cos((deg * RAD) / 2), u[0] * s, u[1] * s, u[2] * s];
};
const turn = (q, v) => qmul(qmul(q, [0, ...v]), qinv(q)).slice(1);
const slerp = (a, b, t) => {
  let d = a.reduce((s, x, i) => s + x * b[i], 0);
  if (d < 0) (b = b.map((x) => -x)), (d = -d);
  if (d > 0.99999) return norm(a.map((x, i) => x + (b[i] - x) * t));
  const o = Math.acos(d);
  return a.map((x, i) => (x * Math.sin((1 - t) * o) + b[i] * Math.sin(t * o)) / Math.sin(o));
};
const norm = (q) => q.map((x) => x / Math.hypot(...q));
const rows = new Map();
for (const line of fs.readFileSync(`${SRC}/model/PALEOMAP_PlateModel.rot`, 'latin1').split(/\r?\n/)) {
  const m = line.trim().split(/\s+/);
  const [id, t, lat, lon, deg, fix] = m.slice(0, 6).map(Number);
  if (!(id < 999) || ![t, lat, lon, deg, fix].every(Number.isFinite)) continue;
  (rows.get(id) ?? rows.set(id, []).get(id)).push({ t, q: pole(lat, lon, deg), fix });
}
/** A plate's turn from today to its place at that age (null: the model doesn't go there). */
const cache = new Map();
function place(id, age, deep = 0) {
  if (id === 0) return [1, 0, 0, 0];
  const key = `${id} ${age}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  const list = (rows.get(id) ?? []).filter((r) => r.t >= 0);
  for (let i = 0; i + 1 < list.length && deep < 40; i++) {
    const [a, b] = [list[i], list[i + 1]];
    if (a.t > age || b.t < age || a.fix !== b.fix || a.t === b.t) continue;
    const up = place(a.fix, age, deep + 1);
    if (up) out = norm(qmul(up, slerp(a.q, b.q, (age - a.t) / (b.t - a.t))));
    break;
  }
  if (!out && list.length === 1 && age === 0) out = [1, 0, 0, 0];
  cache.set(key, out);
  return out;
}

// ---- Which plate each place of today belongs to ----------------------------------------------------
const PW = 1440;
const PH = 720;
const plate = new Int32Array(PW * PH);
const since = new Float32Array(PW * PH);
{
  const text = fs.readFileSync(`${SRC}/model/PALEOMAP_PlatePolygons.gpml`, 'utf8');
  for (const f of text.split('<gml:featureMember>').slice(1)) {
    const id = Number(f.match(/<gpml:reconstructionPlateId>[\s\S]*?<gpml:value>(\d+)</)?.[1]);
    const key = (k) => Number(f.match(new RegExp(`<gpml:key>${k}</gpml:key>[\\s\\S]*?<gpml:value>([^<]*)<`))?.[1] ?? 4500);
    if (!id) continue;
    const from = Math.max(key('APPEARANCE') || 0, key('FROMAGE') || 0) || 4500;
    for (const m of f.matchAll(/<gml:posList[^>]*>([^<]*)</g)) {
      const p = m[1].trim().split(/\s+/).map(Number);
      const n = p.length / 2;
      let [lo, hi] = [90, -90];
      for (let i = 0; i < n; i++) (lo = Math.min(lo, p[i * 2])), (hi = Math.max(hi, p[i * 2]));
      for (let y = Math.max(0, Math.floor((90 - hi) * 4)); y < Math.min(PH, Math.ceil((90 - lo) * 4)); y++) {
        const lat = 90 - (y + 0.5) / 4;
        const xs = [];
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const [a, b] = [p[i * 2], p[j * 2]];
          if (a > lat === b > lat) continue;
          if (Math.abs(p[j * 2 + 1] - p[i * 2 + 1]) > 180) continue;
          xs.push(p[i * 2 + 1] + ((lat - a) / (b - a)) * (p[j * 2 + 1] - p[i * 2 + 1]));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2)
          for (let x = Math.max(0, Math.ceil((xs[k] + 180) * 4 - 0.5)); x <= Math.min(PW - 1, (xs[k + 1] + 180) * 4 - 0.5); x++) {
            // Where outlines lie over each other, the older crust; plate 901 (the Pacific) is drawn round the whole globe, under all others.
            const o = y * PW + x;
            if (!plate[o] || (id !== 901 && (plate[o] === 901 || from > since[o]))) (plate[o] = id), (since[o] = from);
          }
      }
    }
  }
}
const plateAt = (lat, lon) => {
  const [y, x] = [Math.min(PH - 1, Math.floor((90 - lat) * 4)), Math.floor((lon + 180) * 4) % PW];
  for (let r = 0; r < 14; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const o = Math.max(0, Math.min(PH - 1, y + dy)) * PW + ((x + dx + PW) % PW);
        if (plate[o] && plate[o] !== 901 && since[o] > 540) return plate[o];
      }
  return plate[y * PW + x];
};
const land0 = (() => {
  const f = new h5.File(`${SRC}/grids/0.nc`, 'r');
  const z = f.get('z').value;
  f.close();
  return (lat, lon) => z[Math.round((lat + 90) * 5) * 1801 + Math.round((lon + 180) * 5)];
})();

// ---- Elevations -------------------------------------------------------------------------------------
const W = 720;
const H = 360;
const TOP = 7000;
let bytes = 0;
const check = [];
for (const [k, age] of AGES.entries()) {
  const f = new h5.File(`${SRC}/grids/${age}.nc`, 'r');
  const z = f.get('z').value;
  f.close();
  const px = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // The mean of the nodes round the cell's middle: rows run from the south.
      const [gy, gx] = [(H - 0.5 - y) * 2.5, (x + 0.5) * 2.5];
      let s = 0;
      for (const [dy, dx] of [[-0.6, -0.6], [-0.6, 0.6], [0.6, -0.6], [0.6, 0.6]]) {
        const [a, b] = [gy + dy, gx + dx];
        const [i, j] = [Math.max(0, Math.min(899, Math.floor(a))), Math.max(0, Math.min(1799, Math.floor(b)))];
        const [u, v] = [Math.min(1, Math.max(0, a - i)), b - j];
        s += (z[i * 1801 + j] * (1 - v) + z[i * 1801 + j + 1] * v) * (1 - u) + (z[(i + 1) * 1801 + j] * (1 - v) + z[(i + 1) * 1801 + j + 1] * v) * u;
      }
      const h = s / 4;
      px[y * W + x] = Math.round(127.5 + 127 * Math.sign(h) * Math.sqrt(Math.min(1, Math.abs(h) / TOP)));
    }
  const out = await sharp(px, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 88, effort: 6 }).toBuffer();
  bytes += out.length;
  fs.writeFileSync(`${OUT}/h${k}.webp`, out);
  if (age % 100 === 0 && age) {
    // Does today's old land, carried back by the plates, land on what these maps hold for continent?
    let [n, ok, any] = [0, 0, 0];
    for (let lat = -70; lat <= 72; lat += 2)
      for (let lon = -179; lon < 180; lon += 2) {
        const o = Math.floor((90 - lat) * 4) * PW + Math.floor((lon + 180) * 4);
        if (land0(lat, lon) < 50 || since[o] < Math.max(age, 541)) continue;
        const q = place(plate[o], age);
        if (!q) continue;
        const [a, b] = ll(turn(q, vec(lat, lon)));
        n++;
        if (z[Math.round((a + 90) * 5) * 1801 + Math.round((b + 180) * 5)] > -600) ok++;
      }
    let area = 0;
    for (let y = 0; y < 901; y += 5) for (let x = 0; x < 1800; x += 5) { const c = Math.cos((y / 5 - 90) * RAD); area += c; if (z[y * 1801 + x] > -600) any += c; }
    check.push(`${age}: ${((ok / n) * 100).toFixed(0)} % of ${n} (chance ${((any / area) * 100).toFixed(0)} %)`);
  }
}
console.log('elevations', (bytes / 1e6).toFixed(2), 'MB; continents on the maps:', check.join('; '));

// ---- Motion: the turn of the ground from each map to the next older one --------------------------------
const MW = 120;
const MH = 60;
const COLS = 10;
const LINES = Math.ceil(AGES.length / COLS);
const MOST = 16 * RAD;
const move = Buffer.alloc(COLS * MW * LINES * MH * 3, 128);
let top = 0;
for (let k = 0; k + 1 < AGES.length; k++) {
  const [a, b] = [AGES[k], AGES[k + 1]];
  const sum = new Float32Array(MW * MH * 4);
  const vecs = new Map();
  for (let y = 0; y < PH; y += 2)
    for (let x = 0; x < PW; x += 2) {
      const o = y * PW + x;
      if (!plate[o] || since[o] < b) continue;
      let r = vecs.get(plate[o]);
      if (r === undefined) {
        const [p, q] = [place(plate[o], a), place(plate[o], b)];
        if (p && q) {
          let d = qmul(q, qinv(p));
          if (d[0] < 0) d = d.map((v) => -v);
          const s = Math.hypot(d[1], d[2], d[3]);
          const g = s > 1e-9 ? (2 * Math.atan2(s, d[0])) / s : 2;
          r = { p, w: [d[1] * g, d[2] * g, d[3] * g] };
          const deg = Math.hypot(...r.w) / RAD;
          // A few splinters of crust turn faster than the picture holds (MOST); they are too small to show.
          top = Math.max(top, deg);
        } else r = null;
        vecs.set(plate[o], r);
      }
      if (!r) continue;
      const [lat, lon] = ll(turn(r.p, vec(90 - (y + 0.5) / 4, (x + 0.5) / 4 - 180)));
      const c = Math.min(MH - 1, Math.floor((90 - lat) / 3)) * MW + (Math.floor((lon + 180) / 3) % MW);
      // Continents lead; the sea floor between follows.
      const g = land0(90 - (y + 0.5) / 4, (x + 0.5) / 4 - 180) > -1500 ? 1 : 0.05;
      for (let i = 0; i < 3; i++) sum[c * 4 + i] += r.w[i] * g;
      sum[c * 4 + 3] += g;
    }
  let field = Array.from({ length: MW * MH }, (_, i) => (sum[i * 4 + 3] > 0.2 ? [0, 1, 2].map((j) => sum[i * 4 + j] / sum[i * 4 + 3]) : null));
  const known = field.map((v) => !!v);
  const near = (i, f) => {
    const [y, x] = [Math.floor(i / MW), i % MW];
    const wide = Math.min(MW / 2, Math.round(1 / Math.max(0.05, Math.cos((90 - (y + 0.5) * 3) * RAD))));
    const at = [];
    for (const [dy, dx] of [[0, -wide], [0, wide], [-1, 0], [1, 0]]) {
      let [u, v] = [y + dy, x + dx];
      if (u < 0 || u >= MH) (u = y), (v += MW / 2);
      const q = f[u * MW + ((v + MW * 2) % MW)];
      if (q) at.push(q);
    }
    return at;
  };
  const mean = (l) => [0, 1, 2].map((j) => l.reduce((s, v) => s + v[j], 0) / l.length);
  for (let n = 0; n < 200; n++) field = field.map((v, i) => { if (known[i]) return v; const l = near(i, field); return l.length ? mean(l) : v; });
  // A little blending, so that two plates' seam does not tear the picture.
  for (let n = 0; n < 2; n++) field = field.map((v, i) => { const l = near(i, field); const m = mean([v, v, ...l]); return m; });
  const [ox, oy] = [(k % COLS) * MW, Math.floor(k / COLS) * MH];
  field.forEach((v, i) => {
    const o = ((oy + Math.floor(i / MW)) * COLS * MW + ox + (i % MW)) * 3;
    for (let j = 0; j < 3; j++) move[o + j] = Math.max(0, Math.min(255, Math.round(127.5 + (127.5 * v[j]) / MOST)));
  });
}
await sharp(move, { raw: { width: COLS * MW, height: LINES * MH, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(`${OUT}/move.webp`);
console.log('motion', fs.statSync(`${OUT}/move.webp`).size, 'bytes; largest turn', top.toFixed(1), '°');

// ---- Ice, from the atlas ------------------------------------------------------------------------------
const IW = 180;
const IH = 90;
const atlas = fs.readdirSync(`${SRC}/atlas`).map((f) => Number(f.slice(0, 3))).filter((a) => a <= 540).sort((a, b) => a - b);
const seen = new Map();
for (const a of atlas) {
  const { data } = await sharp(`${SRC}/atlas/${String(a).padStart(3, '0')}.jpg`).resize(1440, 720, { kernel: 'nearest' }).raw().toBuffer({ resolveWithObject: true });
  const g = new Float32Array(IW * IH);
  for (let y = 0; y < IH; y++) {
    const lat = Math.abs(89 - y * 2);
    const high = Math.max(0, Math.min(1, (lat - 32) / 8));
    for (let x = 0; x < IW; x++) {
      let [white, dark] = [0, 0];
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const o = ((y * 8 + j) * 1440 + x * 8 + i) * 3;
          const [lo, hi] = [Math.min(data[o], data[o + 1], data[o + 2]), Math.max(data[o], data[o + 1], data[o + 2])];
          if (hi < 90) dark++;
          else if (lo > 172 && hi - lo < 34) white++;
        }
      // Drawn lines (dark) say nothing.
      g[y * IW + x] = (white / Math.max(12, 64 - dark)) * high;
    }
  }
  seen.set(a, g);
}
const ice = Buffer.alloc(COLS * IW * LINES * IH);
AGES.forEach((age, k) => {
  const hi = atlas.find((a) => a >= age) ?? atlas.at(-1);
  const lo = atlas.findLast((a) => a <= age) ?? 0;
  const t = hi === lo ? 0 : (age - lo) / (hi - lo);
  const [ox, oy] = [(k % COLS) * IW, Math.floor(k / COLS) * IH];
  for (let i = 0; i < IW * IH; i++) ice[(oy + Math.floor(i / IW)) * COLS * IW + ox + (i % IW)] = Math.round(255 * (seen.get(lo)[i] * (1 - t) + seen.get(hi)[i] * t));
});
await sharp(ice, { raw: { width: COLS * IW, height: LINES * IH, channels: 1 } }).webp({ quality: 80, effort: 6 }).toFile(`${OUT}/ice.webp`);
console.log('ice', fs.statSync(`${OUT}/ice.webp`).size, 'bytes');

// ---- Curves and places -----------------------------------------------------------------------------------
const csv = fs.readFileSync(`${SRC}/phanda.csv`, 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
const climate = csv.map((c) => [Number(c[3]), Number(c[4]), ...[7, 8, 9].map((i) => Number(Number(c[i]).toFixed(1))), ...[12, 13, 14].map((i) => Math.round(Number(c[i])))]);
// The model's distance today (60.1426 Earth radii, from Kepler's law alone) is 0.2 % under the measured mean of
// 384 399 km: all are given in proportion to that.
const moon = fs.readFileSync(`${SRC}/astrogeo.txt`, 'utf8').split(/\r?\n/).slice(1).map((l) => l.trim().split(/\s+/).map(Number)).filter((l) => l.length > 6 && l[0] <= 0.5401 && Math.round(l[0] * 1000) % 10 === 0).map((l) => [Math.round(l[0] * 1000), Number(l[4].toFixed(3)), Math.round((l[1] / 60.142611) * 384399)]);
const PLACES = { istanbul: [41.01, 28.98], ankara: [39.93, 32.86], antalya: [36.9, 30.7], erzurum: [39.9, 41.27], london: [51.5, -0.12], berlin: [52.52, 13.4], moscow: [55.75, 37.62], cairo: [30.04, 31.24], nairobi: [-1.29, 36.82], cape: [-33.92, 18.42], delhi: [28.61, 77.2], beijing: [39.9, 116.4], tokyo: [35.68, 139.69], newyork: [40.71, -74.0], losangeles: [34.05, -118.24], saopaulo: [-23.55, -46.63], sydney: [-33.87, 151.21], antarctica: [-75, 90],
  chicxulub: [21.3, -89.5], everest: [27.99, 86.93], cairony: [42.3, -74.0], siberia: [66, 95] };
const places = {};
for (const [id, [lat, lon]] of Object.entries(PLACES)) {
  const p = plateAt(lat, lon);
  places[id] = AGES.map((a) => {
    const q = place(p, a);
    return q && ll(turn(q, vec(lat, lon))).map((v) => Number(v.toFixed(2)));
  });
  console.log(id, 'plate', p, [100, 200, 300, 500].map((a) => `${a}: ${places[id][AGES.indexOf(a)]}`).join('  '));
}
fs.writeFileSync(`${OUT}/paleo.json`, JSON.stringify({ ages: AGES, climate, moon, places }));
console.log('json', fs.statSync(`${OUT}/paleo.json`).size, 'bytes', climate.length, moon.length);
