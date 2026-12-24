import { dateToJulian } from '../core/Time';
import type { ScaleMode } from '../core/scale';
import { tx } from '../i18n/core.ts';
import type { UiContext } from './context';

/** What a staged view (an event, the Earth's satellites) changes, kept to be put back on leaving it. */
export class Stage {
  private before: { jd: number | null; rate: number; paused: boolean; scale: ScaleMode; galaxy: boolean; belts: boolean } | null = null;

  constructor(private readonly ctx: UiContext) {}

  get set(): boolean {
    return !!this.before;
  }

  /** The date it was before (JD, UTC), if the stage is set. */
  get dateBefore(): number | null {
    return this.before && (this.before.jd ?? dateToJulian(new Date()));
  }

  /** Clears the view of what would cross the picture, and brings the true scale: what is shown is real. */
  enter(): void {
    const { ctx } = this;
    const { time, rig } = ctx.engine;
    if (!this.before) ctx.notice?.(tx('Gerçek ölçek, gerçek yerler. Listeden çıkınca önceki görünüme dönersin.'));
    this.before ??= {
      jd: Math.abs(time.jd - dateToJulian(new Date())) < 1e-3 ? null : time.jd,
      rate: time.rate,
      paused: time.paused,
      scale: ctx.scaleTransition.mode,
      galaxy: ctx.galactic.enabled,
      belts: ctx.system.showBelts,
    };
    rig.keepFocus = true;
    ctx.galactic.enabled = false;
    ctx.system.showBelts = false;
    ctx.scaleTransition.set('real');
  }

  /** Everything as it was; false if nothing had been changed. */
  leave(): boolean {
    const b = this.before;
    if (!b) return false;
    this.before = null;
    const { ctx } = this;
    const { time, rig } = ctx.engine;
    rig.keepFocus = false;
    if (b.jd === null) time.setNow();
    else time.setJd(b.jd);
    time.setRate(b.rate);
    time.paused = b.paused;
    ctx.scaleTransition.set(b.scale);
    if (b.galaxy) ctx.galactic.enabled = true;
    ctx.system.showBelts = b.belts;
    return true;
  }
}

/**
 * Holds the true scale while something that only makes sense in it is on (regions, habitable zones,
 * a comet's passage). The mode before comes back when the last of them ends, unless the user changed it.
 */
export class TrueScale {
  private readonly holders = new Set<string>();
  private before: { scale: ScaleMode; galaxy: boolean } | null = null;

  constructor(private readonly ctx: UiContext) {}

  /** Resolves once the bodies stand at their true places. */
  async hold(who: string): Promise<void> {
    const st = this.ctx.scaleTransition;
    const { galactic, engine } = this.ctx;
    if (!this.holders.size) this.before = { scale: st.mode, galaxy: galactic.enabled };
    this.holders.add(who);
    // The trails of the way through the galaxy would cross the picture; a Sun this small still holds the camera.
    galactic.enabled = false;
    engine.rig.keepFocus = true;
    if (st.mode !== 'real') {
      this.ctx.notice?.(tx('Gerçek ölçek, gerçek yerler. İşin bitince önceki görünüme dönersin.'));
      st.set('real');
    }
    await st.settled();
  }

  /** True if the mode went back. */
  release(who: string): boolean {
    if (!this.holders.delete(who) || this.holders.size) return false;
    const st = this.ctx.scaleTransition;
    const back = this.before;
    this.before = null;
    // Not before the way home has begun: a Sun this small would let go of the camera.
    const { engine } = this.ctx;
    const free = () => engine.nextFrame(() => {
      if (!this.holders.size) engine.rig.keepFocus = false;
    });
    if (back?.galaxy) this.ctx.galactic.enabled = true;
    if (!back || back.scale === st.mode || st.mode !== 'real') {
      void free();
      return false;
    }
    st.set(back.scale);
    void st.settled().then(free);
    return true;
  }
}
