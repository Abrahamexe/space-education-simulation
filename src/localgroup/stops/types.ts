import type { LocalGroupScene, StopId } from '../LocalGroupScene';
import { locale } from '../../i18n/core.ts';

export interface Source {
  ref: string;
  arxiv?: string;
}

/** One evidence stop of the Local Group scene. */
export interface Stop {
  id: StopId;
  title: string;
  label: 'gözlem' | 'simülasyon';
  /** Camera pose: target (kpc), distance (kpc) and direction from the target towards the camera. */
  camera: { target: [number, number, number]; distKpc: number; dir: [number, number, number] };
  /** What is measured (HTML). */
  obs: string;
  /** The equation(s) (HTML). */
  eq: string;
  sources: Source[];
  /** Title of the last calculation section (default: visible vs required mass). */
  barTitle?: string;
  /** Fills the "calculate" and "mass" sections; returns a cleanup. */
  mount(ctx: { calc: HTMLElement; bar: HTMLElement; scene: LocalGroupScene }): () => void;
}

/** A labelled range input; log sliders work on log10 of the value. */
export function slider(o: { label: string; min: number; max: number; value: number; log?: boolean; step?: number; fmt: (v: number) => string; onInput: (v: number) => void }): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'lg-slider';
  const toS = (v: number) => (o.log ? Math.log10(v) : v);
  const fromS = (s: number) => (o.log ? 10 ** s : s);
  wrap.innerHTML = `<span>${o.label}</span><input type="range" min="${toS(o.min)}" max="${toS(o.max)}" step="${o.step ?? (o.log ? 0.005 : (o.max - o.min) / 400)}" value="${toS(o.value)}"><output></output>`;
  const input = wrap.querySelector('input')!;
  const out = wrap.querySelector('output')!;
  const fire = () => {
    const v = fromS(Number(input.value));
    out.textContent = o.fmt(v);
    o.onInput(v);
  };
  input.addEventListener('input', fire);
  queueMicrotask(fire);
  return wrap;
}

export const msun = (m: number): string => {
  const e = Math.floor(Math.log10(m));
  const sup = String(e).replace(/[-0-9]/g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
  return `${(m / 10 ** e).toLocaleString(locale, { maximumFractionDigits: 2 })} × 10${sup} M☉`;
};

export const num = (x: number, d = 0): string => x.toLocaleString(locale, { maximumFractionDigits: d, minimumFractionDigits: d });
