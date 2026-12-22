import type { WebGLRenderer } from 'three';
import { flying } from './calm';
import { Pace } from './pace';

/** Share of a screen refresh the graphics card may be busy before soft things are drawn coarser, and below which finer again. */
const TOO_MUCH = 0.8;
const ROOM = 0.6;
const COARSEST = 0.75;
/** …and on a flight (nobody sees the difference in passing), or where even that leaves fewer than 60 frames a second (weak cards). */
const COARSEST_SLOW = 0.55;
/** Both at once: a weak card in the middle of a flight. Finer again on arrival. */
const COARSEST_PASSING = 0.4;
const SLOW_MS = 16;
/** Frames measured before each decision. */
const SAMPLES = 8;
const EVERY = 2;

/**
 * Keeps frames inside the screen's refresh interval: a view that takes a little longer than that shows
 * every second refresh now and then, felt as a wavering frame rate. The card's own time is measured
 * (EXT_disjoint_timer_query_webgl2), and ray-marched gas, which has no detail to lose, follows it.
 * Photographs, stars and bodies keep their resolution.
 */
export const gpuBudget = {
  /** Resolution of ray-marched gas relative to the quality preset's. */
  detail: 1,
  /** Time a frame has (ms): the screen's refresh interval, or a multiple where that is out of reach (pace.ts). */
  refresh: 1000 / 60,
  /** Size of the work done a piece a frame (the sky behind the nebulae): shrinks when frames are full. */
  piece: 1,
};

interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export class GpuMeter {
  readonly budget = gpuBudget;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerExt | null;
  private readonly pending: WebGLQuery[] = [];
  private readonly times: number[] = [];
  private readonly pace = new Pace();
  private frame = 0;
  private started = 0;
  private cpu = 0;
  private measuring = false;

  constructor(renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
  }

  /** Every screen refresh: draw this one? */
  due(now: number): boolean {
    const due = this.pace.due(now);
    gpuBudget.refresh = this.pace.interval;
    return due;
  }

  begin(): void {
    if (!this.ext) return;
    this.started = performance.now();
    if (++this.frame % EVERY || this.pending.length > 3) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.pending.push(q);
    this.measuring = true;
  }

  end(): void {
    if (!this.ext) return;
    this.cpu += (performance.now() - this.started - this.cpu) * 0.05;
    const gl = this.gl;
    if (this.measuring) {
      this.measuring = false;
      gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      return; // the newest is never ready yet
    }
    const q = this.pending[0];
    if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
    this.pending.shift();
    if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.times.push((gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6);
    gl.deleteQuery(q);
    if (this.times.length >= SAMPLES) this.decide();
  }

  private decide(): void {
    this.times.sort((a, b) => a - b);
    const ms = this.times[SAMPLES >> 1];
    const share = ms / gpuBudget.refresh;
    this.times.length = 0;
    const slow = ms > SLOW_MS;
    // Mid-flight on a weak card it nearly rests: it is for the place where the flight ends.
    gpuBudget.piece = Math.min(2, Math.max(slow && flying() ? 0.06 : 0.25, gpuBudget.piece * (share > 0.62 ? 0.75 : share < 0.5 ? 1.2 : 1)));
    const least = slow && flying() ? COARSEST_PASSING : slow || flying() ? COARSEST_SLOW : Math.min(COARSEST, gpuBudget.detail);
    this.pace.decide(Math.max(ms, this.cpu), gpuBudget.detail < least + 0.01);
    const { detail } = gpuBudget;
    // Landed: back up over a few decisions, unseen.
    if (detail < least) gpuBudget.detail = Math.min(least, detail * 1.12);
    // Far over: at once, not in small steps while frames are missed (cost goes with the square).
    else if (share > TOO_MUCH) gpuBudget.detail = Math.max(least, detail * Math.min(0.9, Math.max(0.65, Math.sqrt(0.7 / share))));
    else if (share < ROOM) gpuBudget.detail = Math.min(1, detail * 1.06);
  }
}
