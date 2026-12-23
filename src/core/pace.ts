/** Slower than this (ms) frames are not paced: a steady 30 is worse than a wavering 45. */
const SLOWEST = 21;
/** Decisions in a row (~16 frames each) before frames are given more, or less, time. */
const SLOWER_AFTER = 3;
const FASTER_AFTER = 5;

/**
 * An even frame rate. A view that needs a little more than one refresh of the screen shows for one now,
 * for two then, which looks worse than showing for two always. When frames keep missing, every second
 * (or third) refresh is drawn; when they would fit again, every one is.
 */
export class Pace {
  /** The screen's refresh interval (ms). */
  screen = 1000 / 60;
  /** A frame every so many refreshes. */
  every = 1;
  private readonly gaps: number[] = [];
  private last = 0;
  /** What a frame cost at the last decision (ms). */
  private cost = 0;
  private drawn = 0;
  private over = 0;
  private under = 0;
  /** Decisions left before a quicker pace is tried though it looks tight: an idling card clocks down and measures slow. */
  private retry = 40;
  private patience = 40;
  private trying = 0;

  /** Time a frame has (ms). */
  get interval(): number {
    return this.screen * this.every;
  }

  /** Every refresh: is a frame due? */
  due(now: number): boolean {
    this.watch(now - this.last);
    this.last = now;
    if (this.every > 1 && now - this.drawn < (this.every - 0.5) * this.screen) return false;
    this.drawn = now;
    return true;
  }

  private watch(gap: number): void {
    if (gap < 3 || gap > 40) return;
    this.gaps.push(gap);
    if (this.gaps.length < 40) return;
    this.gaps.sort((a, b) => a - b);
    // Among the shortest: a view that misses refreshes does not make the screen look slow.
    const short = this.gaps[8];
    this.gaps.length = 0;
    const times = short / this.screen;
    // Shorter, or no multiple of the old one (the window moved to another screen). Longer gaps say nothing
    // about the screen while frames themselves take longer than its refresh.
    const busy = this.cost > this.screen * 0.9;
    if (times < 0.9 || (!busy && Math.abs(times - Math.round(times)) > 0.12)) {
      this.screen = Math.max(4, short);
      this.every = 1;
      this.over = this.under = 0;
    }
  }

  /** What a frame costs now (ms), with everything that can be drawn coarser already so (`least`). */
  decide(cost: number, least: boolean): void {
    this.cost = cost;
    if (this.trying > 0) this.trying--;
    this.over = least && cost > this.interval * 1.05 ? this.over + 1 : 0;
    if (this.over >= SLOWER_AFTER && (this.every + 1) * this.screen <= SLOWEST) {
      this.every++;
      this.over = this.under = 0;
      // The quicker pace did not hold: longer until the next try.
      this.patience = this.trying > 0 ? Math.min(this.patience * 2, 640) : 40;
      this.retry = this.patience;
      return;
    }
    if (this.every === 1) return;
    const quicker = (this.every - 1) * this.screen;
    this.under = cost < quicker * 0.8 ? this.under + 1 : 0;
    if (this.under < FASTER_AFTER && --this.retry > 0) return;
    this.every--;
    this.under = 0;
    this.retry = this.patience;
    this.trying = 12;
  }
}
