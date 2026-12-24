/**
 * Organic edge for photographs drawn in space (nebulae, galaxies): the photo's sky level is measured
 * and removed, and the picture fades out along the object's own structure instead of along its
 * rectangular frame. Bright gas reaches further towards the frame, dark gaps fade first, and a thin
 * fade guarantees nothing is left at the picture border.
 */

/** Box blur, `passes` times (≈ Gaussian), in place on an N×N field. */
function blur(a: Float32Array, N: number, r: number, passes = 3): Float32Array {
  const t = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < N; y++) {
      let s = 0;
      for (let x = -r; x <= r; x++) s += a[y * N + Math.min(N - 1, Math.max(0, x))];
      for (let x = 0; x < N; x++) {
        t[y * N + x] = s / (2 * r + 1);
        s += a[y * N + Math.min(N - 1, x + r + 1)] - a[y * N + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < N; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += t[Math.min(N - 1, Math.max(0, y)) * N + x];
      for (let y = 0; y < N; y++) {
        a[y * N + x] = s / (2 * r + 1);
        s += t[Math.min(N - 1, y + r + 1) * N + x] - t[Math.max(0, y - r) * N + x];
      }
    }
  }
  return a;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function quantile(a: Float32Array, q: number): number {
  const s = Float32Array.from(a).sort();
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/**
 * Per-pixel alpha (row 0 = top, like the input) and the sky colour to subtract, both linear.
 * `lin`: N×N linear RGB triplets. `wide`: a nebula whose gas goes on round the picture (Surround):
 * its faint parts stay, and the fade wanders instead of following the frame.
 * `field`: a picture filled with stars from side to side has no outline to fade along: it goes in the
 * round, from far inside.
 */
export function edgeAlpha(lin: Float32Array, N: number, wide = false, field = false): { alpha: Float32Array; cover: Float32Array; sky: [number, number, number] } {
  wide ||= field;
  const lum = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) lum[k] = 0.3 * lin[3 * k] + 0.55 * lin[3 * k + 1] + 0.15 * lin[3 * k + 2];
  const B = blur(lum.slice(), N, Math.max(2, Math.round(N * 0.015)));
  const skyL = quantile(B, 0.2);
  const topL = quantile(B, 0.995);
  const sky: [number, number, number] = [0, 0, 0];
  let n = 0;
  for (let k = 0; k < N * N; k++) {
    if (B[k] > skyL) continue;
    sky[0] += lin[3 * k];
    sky[1] += lin[3 * k + 1];
    sky[2] += lin[3 * k + 2];
    n++;
  }
  for (let c = 0; c < 3; c++) sky[c] /= Math.max(1, n);

  const span = Math.max(1e-6, topL - skyL);
  const obj = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) obj[k] = smooth(0.02, 0.22, (B[k] - skyL) / span);
  blur(obj, N, Math.max(2, Math.round(N * 0.02)));

  const S = blur(lum.slice(), N, Math.max(3, Math.round(N * 0.04)));
  const s10 = quantile(S, 0.1);
  const s95 = quantile(S, 0.95);
  const sSpan = Math.max(1e-6, s95 - s10);

  // Dark clouds: the picture's surroundings (its frame margin) set the level of the
  // sky behind; where the picture is much darker than that, dust blocks the light
  // from behind. A photo with plain dark margins (a planetary nebula, say) has
  // nothing darker than its margin, so nothing reads as dust there.
  const ring: number[] = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const m = Math.min(x, N - 1 - x, y, N - 1 - y);
      if (m >= N * 0.02 && m < N * 0.08) ring.push(S[y * N + x]);
    }
  }
  ring.sort((a, b) => a - b);
  const margin = ring.length ? ring[Math.floor(ring.length * 0.5)] : 0;
  const hasField = margin > skyL * 1.2 && margin > topL * 0.04;

  // Light that reaches the frame would show the frame's own outline: the more of it, the rounder and the
  // farther inside the picture ends. An object with sky all round it keeps every bit of itself.
  let lit = 0;
  let rim = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const m = Math.min(x, N - 1 - x, y, N - 1 - y);
      if (m < N * 0.02 || m >= N * 0.09) continue;
      lit += smooth(0.05, 0.3, (S[y * N + x] - skyL) / span);
      rim++;
    }
  }
  const full = wide ? 0 : smooth(0.1, 0.45, lit / Math.max(1, rim));
  const power = 4 - 1.9 * full;

  const alpha = new Float32Array(N * N);
  const cover = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      const u = (x + 0.5) / N;
      const v = (y + 0.5) / N;
      const ex = u * 2 - 1;
      const ey = v * 2 - 1;
      // Squircle distance: follows the frame more closely than a circle, so less is cut away.
      // Gas that goes on round the picture may reach its frame: there the corners go first, as in a cloud.
      const r = field ? Math.hypot(ex, ey) : wide ? Math.pow(Math.abs(ex) ** 2.6 + Math.abs(ey) ** 2.6, 1 / 2.6) : Math.pow(Math.abs(ex) ** power + Math.abs(ey) ** power, 1 / power);
      const s = Math.min(1, Math.max(0, (S[k] - s10) / sSpan));
      const fine = wide ? 0.05 * Math.sin(21 * u + 3 * Math.sin(13 * v)) * Math.sin(19 * v + 3 * Math.sin(15 * u + 1)) : 0;
      const wander = wide ? fine + 0.13 * Math.sin(8.3 * u + 2.6 * Math.sin(6.1 * v + 1)) * Math.sin(7.4 * v + 2.2 * Math.sin(5.3 * u + 2)) : 0;
      // Never later than the frame itself, however bright the gas there.
      const f = wide ? r + wander + (field ? 0.07 : Math.max(-0.06, 0.2 * (0.45 - s)) + 0.1) : r + 0.38 * (0.55 - s) * (1 - full) + full * (0.06 + 0.07 * Math.sin(8.3 * u + 2.6 * Math.sin(6.1 * v + 1)) * Math.sin(7.4 * v + 2.2 * Math.sin(5.3 * u + 2)));
      const border = smooth(0, 0.04, Math.min(u, 1 - u, v, 1 - v));
      alpha[k] = smooth(1.0, field ? 0.5 : 0.55, f) * border * (wide ? 0.72 + 0.28 * obj[k] : 0.35 + 0.65 * obj[k]);
      // How much of what lies behind the picture it hides: the picture already
      // holds its own background stars where it is drawn, and dark dust blocks
      // the rest inside the frame.
      // Dust only well inside the frame: near the picture's edge it would show as dark blots.
      const frame = (field ? smooth(0.8, 0.3, r + wander) : smooth(0.85, 0.55, r + wander)) * border;
      const dust = hasField ? smooth(0.25, 0.75, 1 - S[k] / margin) : 0;
      cover[k] = Math.max(alpha[k] * 0.75, dust * frame);
    }
  }
  return { alpha, cover, sky };
}
