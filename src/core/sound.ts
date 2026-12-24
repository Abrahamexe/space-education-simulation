/**
 * The app's sounds: none until something is asked to be heard. Each sound is a source with a way to stop it; all of
 * them rest while the page is out of sight.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** Must first be called from a click: browsers keep a page silent until then. */
export function audio(): { ctx: AudioContext; out: GainNode } {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    master.connect(limit).connect(ctx.destination);
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx!.suspend() : ctx!.resume()));
  }
  void ctx.resume();
  return { ctx, out: master! };
}

export interface Ticker {
  /** Seconds between two pulses. */
  period: number;
  /** Seconds a pulse lasts (at half its height). */
  width: number;
  /** The pitch it is given (Hz), its loudness (0–1) and side (−1 left … 1 right). */
  pitch: number;
  gain: number;
  pan: number;
}

const AHEAD = 0.25;

/** Pulses at exact intervals, written ahead on the audio clock. Returns the way to stop them. */
export function tick(list: readonly Ticker[]): () => void {
  const { ctx, out } = audio();
  const bus = ctx.createGain();
  bus.connect(out);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const lanes = list.map((t) => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = t.pan;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = t.pitch;
    band.Q.value = 1.6;
    band.connect(pan).connect(bus);
    return { t, band, next: ctx.currentTime + 0.05 };
  });
  const write = () => {
    for (const l of lanes) {
      const { t } = l;
      // After a rest (the page was hidden) it goes on in step rather than catching up.
      if (l.next < ctx.currentTime) l.next += Math.ceil((ctx.currentTime - l.next) / t.period) * t.period;
      while (l.next < ctx.currentTime + AHEAD) {
        const long = Math.max(t.width, 0.003);
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, l.next);
        g.gain.linearRampToValueAtTime(t.gain, l.next + long * 0.5);
        g.gain.exponentialRampToValueAtTime(t.gain * 0.02, l.next + long * 1.8);
        g.gain.linearRampToValueAtTime(0, l.next + long * 2);
        src.connect(g).connect(l.band);
        src.start(l.next, Math.random() * 0.5, long * 2.1);
        src.onended = () => g.disconnect();
        l.next += t.period;
      }
    }
  };
  write();
  const timer = window.setInterval(write, 60);
  return () => {
    window.clearInterval(timer);
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    window.setTimeout(() => bus.disconnect(), 300);
  };
}
