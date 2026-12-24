import { num } from '../format';

/** Charts over a lesson's scene, in its lower left: a frame with axes, points, lines. */

export type Pair = readonly [number, number];
export const INK = '#fff';
export const DIM = 'rgba(255,255,255,0.45)';
export const LINE = 'rgba(255,255,255,0.16)';
export const FAINT = 'rgba(255,255,255,0.6)';
/** The curve or point that is about the moment on screen. */
export const NOW = '#ffd27a';

export interface Plot {
  x: Pair;
  y: Pair;
  title: string;
  xLabel: string;
  xTicks: readonly number[];
  yTicks: readonly number[];
  /** Taller: a chart to read a slope from. */
  tall?: boolean;
  /** Powers of ten along the axis (the values given are their logarithms). */
  xText?: (v: number) => string;
  yText?: (v: number) => string;
}

export type At = (x: number, y: number) => Pair;

export const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export function font(c: CanvasRenderingContext2D, size = 11): void {
  c.font = `${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--f-num') || 'monospace'}`;
}

/** The frame of a chart in the scene's lower left; returns where a value stands. */
export function frame(c: CanvasRenderingContext2D, w: number, h: number, p: Plot): At {
  const small = w < 600;
  const W = small ? w - 16 : Math.min(620, w - 48);
  const H = small ? Math.min(p.tall ? 150 : 118, h * 0.42) : p.tall ? Math.min(300, h * 0.44) : Math.min(190, h * 0.3);
  const L = small ? 8 : 24;
  const T = h - H - L;
  c.fillStyle = 'rgba(0,0,0,0.78)';
  c.fillRect(L, T, W, H);
  c.strokeStyle = LINE;
  c.lineWidth = 1;
  c.strokeRect(L + 0.5, T + 0.5, W - 1, H - 1);
  font(c);
  // Two names too long for one line take two.
  const two = c.measureText(p.title).width + c.measureText(p.xLabel).width + 40 > W;
  const box = { l: L + 46, r: L + W - 14, t: T + (two ? 40 : 26), b: T + H - 24 };
  const at: At = (x, y) => [box.l + ((x - p.x[0]) / (p.x[1] - p.x[0])) * (box.r - box.l), box.b - ((y - p.y[0]) / (p.y[1] - p.y[0])) * (box.b - box.t)];
  c.fillStyle = DIM;
  c.textAlign = 'left';
  c.fillText(p.title, L + 12, T + 16);
  c.textAlign = 'right';
  c.fillText(p.xLabel, box.r, T + (two ? 30 : 16));
  for (const y of p.yTicks) {
    const [, py] = at(0, y);
    c.strokeStyle = LINE;
    c.beginPath();
    c.moveTo(box.l, Math.round(py) + 0.5);
    c.lineTo(box.r, Math.round(py) + 0.5);
    c.stroke();
    c.fillText(p.yText?.(y) ?? num(y, 1), box.l - 6, py + 4);
  }
  c.textAlign = 'center';
  for (const x of p.xTicks) c.fillText(p.xText?.(x) ?? num(x, 1), at(x, 0)[0], box.b + 16);
  return at;
}

/** Draws only inside the chart's axes. */
export function clip(c: CanvasRenderingContext2D, at: At, p: Pick<Plot, 'x' | 'y'>, fn: () => void): void {
  const [l, b] = at(p.x[0], p.y[0]);
  const [r, t] = at(p.x[1], p.y[1]);
  c.save();
  c.beginPath();
  c.rect(Math.min(l, r), Math.min(t, b), Math.abs(r - l), Math.abs(b - t));
  c.clip();
  fn();
  c.restore();
}

export function dots(c: CanvasRenderingContext2D, points: readonly Pair[], r: number, color: string): void {
  c.fillStyle = color;
  for (const [x, y] of points) {
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
}

export function path(c: CanvasRenderingContext2D, points: readonly Pair[], color: string, width = 1, dash: number[] = []): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
  c.setLineDash([]);
}

/** Error bars: value ± error at x. */
export function bars(c: CanvasRenderingContext2D, at: At, points: readonly (readonly [number, number, number])[], color: string): void {
  c.strokeStyle = color;
  c.lineWidth = 1;
  c.beginPath();
  for (const [x, y, e] of points) {
    c.moveTo(...at(x, y - e));
    c.lineTo(...at(x, y + e));
  }
  c.stroke();
}

/** A word beside a point or a curve. */
export function say(c: CanvasRenderingContext2D, [x, y]: Pair, text: string, color: string = INK, align: CanvasTextAlign = 'left'): void {
  font(c);
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(text, x, y);
}
