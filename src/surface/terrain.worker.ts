import { TERRAIN } from './terrainMap';

/**
 * Unpacks a site's heights (scripts/build-worlds.mjs) and works out the ground's slopes from them:
 * `t` height over distance, `slope` its gradient (outwards, and clockwise) as half floats.
 */
const { W, H, STEP, LOG } = TERRAIN;

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** Half float bits of a small number (no infinities here). */
function half(v: number): number {
  f32[0] = v;
  const x = u32[0];
  const e = ((x >> 23) & 255) - 112;
  const s = (x >> 16) & 0x8000;
  if (e <= 0) return e < -10 ? s : s | (((x & 0x7fffff) | 0x800000) >> (14 - e));
  return s | ((e << 10) + ((x & 0x7fffff) >> 13) + ((x >> 12) & 1));
}

self.onmessage = async (e: MessageEvent<string>) => {
  const post = (self as unknown as Worker).postMessage.bind(self) as Worker['postMessage'];
  try {
    const r = await fetch(e.data);
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
    const raw = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const N = W * H;
    if (raw.length !== N * 2) throw new Error('size');
    const q = new Int16Array(N);
    for (let j = 0, i = 0; j < H; j++) {
      for (let c = 0; c < W; c++, i++) {
        const u = raw[i] | (raw[N + i] << 8);
        const z = (u >> 1) ^ -(u & 1);
        const p = j === 0 ? (c ? q[i - 1] : 0) : c === 0 ? q[i - W] : q[i - 1] + q[i - W] - q[i - W - 1];
        q[i] = p + z;
      }
    }
    const t = new Float32Array(N);
    for (let i = 0; i < N; i++) t[i] = q[i] * STEP;
    const slope = new Uint16Array(N * 2);
    const ka = W / (2 * Math.PI) / 8;
    const kd = H / LOG / 8;
    for (let j = 0; j < H; j++) {
      const up = Math.max(0, j - 1) * W;
      const dn = Math.min(H - 1, j + 1) * W;
      const o = j * W;
      const ends = j === 0 || j === H - 1 ? 2 : 1;
      for (let c = 0; c < W; c++) {
        const l = c ? c - 1 : W - 1;
        const r2 = c === W - 1 ? 0 : c + 1;
        const dA = t[up + r2] - t[up + l] + 2 * (t[o + r2] - t[o + l]) + t[dn + r2] - t[dn + l];
        const dD = t[dn + l] - t[up + l] + 2 * (t[dn + c] - t[up + c]) + t[dn + r2] - t[up + r2];
        slope[(o + c) * 2] = half(t[o + c] + dD * kd * ends);
        slope[(o + c) * 2 + 1] = half(dA * ka);
      }
    }
    // The skyline: the steepest thing in each direction.
    const skyline = new Float32Array(W).fill(-1);
    for (let i = 0; i < N; i++) if (t[i] > skyline[i % W]) skyline[i % W] = t[i];
    post({ t, slope, skyline }, [t.buffer, slope.buffer, skyline.buffer]);
  } catch (err) {
    post({ error: String(err) });
  }
};
