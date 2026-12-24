import {
  DAYS_PER_JULIAN_YEAR,
  JD_J2000,
  JD_UNIX_EPOCH,
  SECONDS_PER_DAY,
} from '../config/astro.ts';

/**
 * Simulation clock.
 *
 * Two clocks run side by side:
 *  - real time: wall-clock seconds, used for purely visual motion that must
 *    keep moving even when the simulation is paused (sun granulation, star
 *    twinkle, UI).
 *  - simulation time: a Julian Date in double precision. Every orbital and
 *    rotational motion derives from it.
 */

export interface TimeRatePreset {
  id: string;
  /** Simulated days per real second. */
  daysPerSecond: number;
}

const HOUR = 1 / 24;
const MINUTE = HOUR / 60;

export const TIME_RATE_PRESETS: readonly TimeRatePreset[] = [
  { id: 'realtime', daysPerSecond: 1 / SECONDS_PER_DAY },
  { id: 'minutePerSecond', daysPerSecond: MINUTE },
  { id: 'hourPerSecond', daysPerSecond: HOUR },
  { id: 'dayPerSecond', daysPerSecond: 1 },
  { id: 'tenDaysPerSecond', daysPerSecond: 10 },
  { id: 'monthPerSecond', daysPerSecond: DAYS_PER_JULIAN_YEAR / 12 },
  { id: 'yearPerSecond', daysPerSecond: DAYS_PER_JULIAN_YEAR },
];

const DEFAULT_TIME_RATE_ID = 'realtime';

/** Orbits are computed in dynamical time (TDB), which runs ahead of UTC: 37 leap seconds + 32.184 s. */
export const TDB_MINUS_UTC_S = 69.184;

/** Frame deltas above this are clamped (tab switches, breakpoints). */
const MAX_FRAME_DELTA_S = 0.1;

export function dateToJulian(date: Date): number {
  return date.getTime() / 1000 / SECONDS_PER_DAY + JD_UNIX_EPOCH;
}

export function julianToDate(jd: number): Date {
  return new Date((jd - JD_UNIX_EPOCH) * SECONDS_PER_DAY * 1000);
}

export class Time {
  /** Simulation instant as a Julian Date, UTC. */
  jd: number;
  /** Simulated days per real second; sign allowed for reverse playback. */
  rate: number;
  paused = false;

  /** Real seconds since the clock started (never paused). */
  elapsed = 0;
  /** Real seconds since the previous frame (clamped). */
  delta = 0;
  /** Simulated days advanced during the last frame. */
  simDelta = 0;

  /** From the start, so that the seconds of loading are not lost to the clock. */
  private lastNow = performance.now();

  constructor() {
    this.jd = dateToJulian(new Date());
    this.rate = TIME_RATE_PRESETS.find((p) => p.id === DEFAULT_TIME_RATE_ID)!.daysPerSecond;
  }

  /** The same instant in dynamical time (TDB), as orbits and JPL's tables count it. */
  get jdTdb(): number {
    return this.jd + TDB_MINUS_UTC_S / SECONDS_PER_DAY;
  }

  /** Days since J2000.0 in TDB — the argument orbits and rotations want. */
  get daysSinceJ2000(): number {
    return this.jdTdb - JD_J2000;
  }

  get date(): Date {
    return julianToDate(this.jd);
  }

  tick(nowMs: number): void {
    const wall = Math.max(0, (nowMs - this.lastNow) / 1000);
    const dt = Math.min(wall, MAX_FRAME_DELTA_S);
    this.lastNow = nowMs;
    this.delta = Math.max(0, dt);
    this.elapsed += this.delta;
    this.simDelta = this.paused ? 0 : (this.realtime ? wall : this.delta) * this.rate;
    this.jd += this.simDelta;
  }

  /** One second per second: then long frames and hidden tabs are not cut short, so the clock stays right. */
  get realtime(): boolean {
    return Math.abs(this.rate * SECONDS_PER_DAY - 1) < 1e-9;
  }

  togglePause(): void {
    this.paused = !this.paused;
  }

  setRate(daysPerSecond: number): void {
    this.rate = daysPerSecond;
  }

  setNow(): void {
    this.jd = dateToJulian(new Date());
  }

  /** Jump to a Julian date (e.g. a comet's perihelion passage). */
  setJd(jd: number): void {
    this.jd = jd;
  }

  setJ2000(): void {
    this.jd = JD_J2000;
  }
}
