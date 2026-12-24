import type { At } from './chart';

/** Visible light: 380 to 760 nm, as the lessons' spectra are sampled (every half nanometre). */
export const NM: readonly [number, number] = [380, 760];

/** How a wavelength looks (after Bruton 1996), dimmed towards the ends of what the eye sees. */
export function colorOf(nm: number, light = 1): string {
  const s = (a: number, b: number) => (nm - a) / (b - a);
  const [r, g, b] =
    nm < 440 ? [1 - s(380, 440), 0, 1] : nm < 490 ? [0, s(440, 490), 1] : nm < 510 ? [0, 1, 1 - s(490, 510)] : nm < 580 ? [s(510, 580), 1, 0] : nm < 645 ? [1, 1 - s(580, 645), 0] : [1, 0, 0];
  const eye = nm < 420 ? 0.35 + 0.65 * s(380, 420) : nm > 700 ? 0.3 + 0.7 * (1 - s(700, 760)) : 1;
  const v = (x: number) => Math.round(255 * (x * eye * light) ** 0.8);
  return `rgb(${v(r)},${v(g)},${v(b)})`;
}

/** A spectrum's value between its samples. */
export function fluxAt(f: readonly number[], nm: number): number {
  const x = (nm - NM[0]) * 2;
  const i = Math.max(0, Math.min(f.length - 2, Math.floor(x)));
  return f[i] + (f[i + 1] - f[i]) * Math.min(1, Math.max(0, x - i));
}

/** The light spread out by a prism: a strip above the chart, dark where light is missing, and the area under the curve. */
export function rainbow(c: CanvasRenderingContext2D, at: At, f: readonly number[], to = NM[1], show: (nm: number) => number = (nm) => fluxAt(f, nm)): void {
  const [l, floor] = at(NM[0], 0);
  const [r, top] = at(NM[1], 1);
  const end = at(to, 0)[0];
  const high = Math.min(44, (floor - top) * 0.45);
  // Above the chart's box: its heading stands between the axis and the edge.
  const y = at(NM[0], 1.08)[1] - 26 - high - 8;
  for (let x = l; x < Math.min(r, end); x++) {
    const nm = NM[0] + ((x - l) / (r - l)) * (NM[1] - NM[0]);
    const v = show(nm);
    // Contrast against the light just beside it: the lines stay dark in the dim ends too.
    const near = Math.max(show(nm - 6), show(nm + 6), v, 0.02);
    c.fillStyle = colorOf(nm, Math.max(0, Math.min(1, (v / near) ** 1.6)) * (0.35 + 0.65 * Math.min(1, near)));
    c.fillRect(x, y, 1.2, high);
    c.globalAlpha = 0.5;
    c.fillStyle = colorOf(nm);
    c.fillRect(x, at(nm, v)[1], 1.2, floor - at(nm, v)[1]);
    c.globalAlpha = 1;
  }
  c.strokeStyle = 'rgba(255,255,255,0.25)';
  c.lineWidth = 1;
  c.strokeRect(l + 0.5, y + 0.5, r - l, high);
}
