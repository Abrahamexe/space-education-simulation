/**
 * Reads a window out of a large (Big)TIFF on a web server by byte ranges, without fetching the whole file.
 * Strips or tiles; no compression, PackBits, LZW or Deflate; one band; 8, 16 or 32 bits.
 */
import { inflateSync } from 'node:zlib';

const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 8: 2, 9: 4, 11: 4, 12: 8, 13: 4, 16: 8, 17: 8, 18: 8 };

/** At most this many requests at a time to one server; it is asked to wait, everything to it waits. */
const PER_HOST = (host) => (host.endsWith('nasa.gov') ? 2 : host.endsWith('wustl.edu') ? 4 : 16);
const hosts = new Map();

async function turn(host) {
  const h = hosts.get(host) ?? { busy: 0, queue: [], until: 0 };
  hosts.set(host, h);
  if (h.busy >= PER_HOST(host)) await new Promise((ok) => h.queue.push(ok));
  else h.busy++;
  while (h.until > Date.now()) await new Promise((ok) => setTimeout(ok, h.until - Date.now()));
  return h;
}

export async function range(url, from, length) {
  const host = new URL(url).host;
  for (let k = 0; ; k++) {
    const h = await turn(host);
    try {
      const r = await fetch(url, { headers: { range: `bytes=${from}-${from + length - 1}` }, signal: AbortSignal.timeout(60000) });
      if (r.status === 429 || r.status === 503) h.until = Date.now() + 1000 * Math.min(60, Number(r.headers.get('retry-after')) || 8 * 2 ** k);
      if (r.status !== 206) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (k > 7 || /HTTP 4(04|16)/.test(e.message)) throw e;
      await new Promise((ok) => setTimeout(ok, 700 * 2 ** k));
    } finally {
      const next = h.queue.shift();
      if (next) next();
      else h.busy--;
    }
  }
}

/** Runs `work` over the items, at most `n` at a time. */
export async function pool(items, n, work) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await work(items[i++]);
  }));
}

function lzw(src, size) {
  const out = Buffer.alloc(size);
  let o = 0, bits = 0, acc = 0, p = 0, w = 9, prev = null;
  let table = [];
  const reset = () => {
    table = Array.from({ length: 258 }, (_, i) => (i < 256 ? Buffer.from([i]) : null));
    w = 9;
    prev = null;
  };
  reset();
  while (o < size) {
    while (bits < w && p < src.length) { acc = ((acc << 8) | src[p++]) >>> 0; bits += 8; }
    if (bits < w) break;
    const code = (acc >>> (bits - w)) & ((1 << w) - 1);
    bits -= w;
    acc &= (1 << bits) - 1;
    if (code === 257) break;
    if (code === 256) { reset(); continue; }
    const s = code < table.length && table[code] ? table[code] : Buffer.concat([prev, prev.subarray(0, 1)]);
    s.copy(out, o);
    o += s.length;
    if (prev) table.push(Buffer.concat([prev, s.subarray(0, 1)]));
    prev = s;
    const n = table.length + 1;
    w = n > 2047 ? 12 : n > 1023 ? 11 : n > 511 ? 10 : 9;
  }
  return out;
}

function packBits(src, size) {
  const out = Buffer.alloc(size);
  let p = 0, o = 0;
  while (p < src.length && o < size) {
    const n = src.readInt8(p++);
    if (n >= 0) {
      src.copy(out, o, p, p + n + 1);
      p += n + 1;
      o += n + 1;
    } else if (n > -128) {
      out.fill(src[p++], o, o + 1 - n);
      o += 1 - n;
    }
  }
  return out;
}

/** `level`: 0 the picture itself, 1… the smaller copies kept behind it in the file. */
export async function openTiff(url, level = 0) {
  const h = await range(url, 0, 16);
  const le = h[0] === 0x49;
  if (!le) throw new Error('big-endian TIFF');
  const big = h.readUInt16LE(2) === 43;
  let at = big ? Number(h.readBigUInt64LE(8)) : h.readUInt32LE(4);
  let dir, n;
  for (let l = 0; ; l++) {
    dir = await range(url, at, 4096);
    n = big ? Number(dir.readBigUInt64LE(0)) : dir.readUInt16LE(0);
    if (l === level) break;
    const e = big ? 8 + n * 20 : 2 + n * 12;
    at = big ? Number(dir.readBigUInt64LE(e)) : dir.readUInt32LE(e);
    if (!at) throw new Error(`no level ${level}`);
  }
  const tags = {};
  for (let i = 0; i < n; i++) {
    const e = (big ? 8 : 2) + i * (big ? 20 : 12);
    const [t, ty] = [dir.readUInt16LE(e), dir.readUInt16LE(e + 2)];
    const c = big ? Number(dir.readBigUInt64LE(e + 4)) : dir.readUInt32LE(e + 4);
    const v = e + (big ? 12 : 8);
    const len = SIZE[ty] * c;
    const inline = len <= (big ? 8 : 4);
    tags[t] = { ty, c, len, buf: inline ? dir.subarray(v, v + len) : null, at: inline ? 0 : big ? Number(dir.readBigUInt64LE(v)) : dir.readUInt32LE(v) };
  }
  const num = (ty, b, o) => (ty === 3 ? b.readUInt16LE(o) : ty === 4 || ty === 13 ? b.readUInt32LE(o) : ty === 12 ? b.readDoubleLE(o) : ty === 16 ? Number(b.readBigUInt64LE(o)) : ty === 11 ? b.readFloatLE(o) : b[o]);
  const get = async (t, from = 0, count) => {
    const g = tags[t];
    if (!g) return undefined;
    const c = count ?? g.c;
    const s = SIZE[g.ty];
    const b = g.buf ? g.buf.subarray(from * s) : await range(url, g.at + from * s, c * s);
    return g.ty === 2 ? b.toString('latin1').replace(/\0.*$/s, '') : Array.from({ length: c }, (_, i) => num(g.ty, b, i * s));
  };
  const one = async (t, d) => (await get(t))?.[0] ?? d;
  const [w, hgt, bits, comp, rows, pred, fmt, tw, th, spp] = await Promise.all([one(256), one(257), one(258), one(259, 1), one(278), one(317, 1), one(339, 1), one(322), one(323), one(277, 1)]);
  const [scale, tie, geo, names, nodata] = await Promise.all([get(33550), get(33922), get(34736), get(34737), get(42113)]);
  const tiled = !!tw;
  const [bw, bh] = tiled ? [tw, th] : [w, Math.min(rows ?? hgt, hgt)];
  const B = bits / 8;

  /** Window [x, x+W) × [y, y+H), every `step`-th row and column averaged over step×step (nodata left out), as Float32. `skip`: one row in `step`, to fetch less. */
  async function read(x, y, W, H, step = 1, skip = false) {
    const oW = Math.floor(W / step), oH = Math.floor(H / step);
    const sum = new Float64Array(oW * oH), cnt = new Uint32Array(oW * oH);
    const nd = nodata === undefined ? NaN : Number(nodata);
    const put = (px, py, b, o) => {
      const v = fmt === 3 ? b.readFloatLE(o) : B === 1 ? b[o] : fmt === 2 ? b.readInt16LE(o) : b.readUInt16LE(o);
      const [ox, oy] = [Math.floor((px - x) / step), Math.floor((py - y) / step)];
      if (ox < 0 || oy < 0 || ox >= oW || oy >= oH || v === nd || !Number.isFinite(v) || v < -1e30) return;
      sum[oy * oW + ox] += v;
      cnt[oy * oW + ox]++;
    };
    const across = tiled ? Math.ceil(w / bw) : 1;
    const jobs = [];
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(w, x + W), y1 = Math.min(hgt, y + H);
    if (comp === 1 && !tiled && rows === 1) {
      // Rows one after the other in the file: several in one request, when most of each is wanted.
      const first = (await get(273, y0, 1))[0] - y0 * w * B * spp;
      const rowLen = w * B * spp;
      const many = Math.max(1, Math.floor(4e6 / rowLen));
      const whole = !skip && ((x1 - x0) * 6 > w || rowLen < 40000);
      if (skip) for (let r = y0; r < y1; r += step) jobs.push([r, 1]);
      else for (let r = y0; r < y1; r += whole ? many : 1) jobs.push([r, Math.min(whole ? many : 1, y1 - r)]);
      await pool(jobs, 24, async ([r, k]) => {
        const lead = whole ? 0 : x0 * B * spp;
        const b = await range(url, first + r * rowLen + lead, whole ? k * rowLen : (x1 - x0) * B * spp);
        for (let q = 0; q < k; q++) for (let c = x0; c < x1; c++) put(c, r + q, b, q * rowLen + c * B * spp - lead);
      });
    } else {
      const [to, tc] = tiled ? [324, 325] : [273, 279];
      for (let ty = Math.floor(y0 / bh); ty * bh < y1; ty += skip && !tiled ? Math.max(1, Math.round(step / bh)) : 1) for (let tx = tiled ? Math.floor(x0 / bw) : 0; tx * bw < x1; tx++) jobs.push([tx, ty]);
      const a = Math.min(...jobs.map((j) => j[1] * across + j[0])), z = Math.max(...jobs.map((j) => j[1] * across + j[0]));
      const [offs, lens] = await Promise.all([get(to, a, z - a + 1), get(tc, a, z - a + 1)]);
      await pool(jobs, 16, async ([tx, ty]) => {
        const i = ty * across + tx - a;
        if (!lens[i]) return;
        let b = await range(url, offs[i], lens[i]);
        const hh = tiled ? bh : Math.min(bh, hgt - ty * bh);
        if (comp === 5) b = lzw(b, bw * hh * B * spp);
        else if (comp === 8 || comp === 32946) b = inflateSync(b);
        else if (comp === 32773) b = packBits(b, bw * hh * B * spp);
        else if (comp !== 1) throw new Error(`compression ${comp}`);
        if (pred === 2) for (let r = 0; r < hh; r++) for (let c = spp; c < bw * spp; c++) {
          const o = (r * bw * spp + c) * B;
          if (B === 1) b[o] = (b[o] + b[o - spp]) & 255;
          else if (B === 2) b.writeUInt16LE((b.readUInt16LE(o) + b.readUInt16LE(o - 2 * spp)) & 65535, o);
          else b.writeUInt32LE((b.readUInt32LE(o) + b.readUInt32LE(o - 4 * spp)) >>> 0, o);
        } else if (pred === 3) throw new Error('float predictor');
        for (let r = 0; r < hh; r++) for (let c = 0; c < bw; c++) put(tx * bw + c, ty * bh + r, b, (r * bw + c) * B * spp);
      });
    }
    return { w: oW, h: oH, data: Float32Array.from(sum, (v, i) => (cnt[i] ? v / cnt[i] : NaN)) };
  }
  return { url, w, h: hgt, bits, fmt, comp, pred, tiled, bw, bh, spp, scale, tie, geo, names, nodata, read };
}

/** A plain raster (PDS .IMG, rows one after the other) as if it were one of the above. */
export function openRaw(url, { w, h, offset, bits, float = false, signed = true, bigEndian = false, scale = 1, nodata }) {
  const B = bits / 8;
  async function read(x, y, W, H, step = 1, skip = false) {
    const oW = Math.floor(W / step), oH = Math.floor(H / step);
    const sum = new Float64Array(oW * oH), cnt = new Uint32Array(oW * oH);
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(w, x + W), y1 = Math.min(h, y + H);
    const many = skip ? 1 : Math.max(1, Math.floor(4e6 / (w * B)));
    const rows = [];
    for (let r = y0; r < y1; r += skip ? step : many) rows.push(r);
    await pool(rows, 8, async (from) => {
      const n = Math.min(many, y1 - from);
      const all = await range(url, offset + (from * w + x0) * B, ((n - 1) * w + x1 - x0) * B);
      for (let r = from; r < from + n; r++) {
      const b = all.subarray((r - from) * w * B);
      const oy = Math.floor((r - y) / step);
      if (oy >= oH) continue;
      for (let c = x0; c < x1; c++) {
        const o = (c - x0) * B;
        const v = float ? b.readFloatLE(o) : B === 1 ? b[o] : bigEndian ? b.readInt16BE(o) : signed ? b.readInt16LE(o) : b.readUInt16LE(o);
        const ox = Math.floor((c - x) / step);
        if (ox >= oW || v === nodata || !Number.isFinite(v) || v < -1e30) continue;
        sum[oy * oW + ox] += v * scale;
        cnt[oy * oW + ox]++;
      }
      }
    });
    return { w: oW, h: oH, data: Float32Array.from(sum, (v, i) => (cnt[i] ? v / cnt[i] : NaN)) };
  }
  return { url, w, h, read };
}
