import gsap from 'gsap';
import { Color, Vector3 } from 'three';
import { decodeBake, groupRange, type Baked } from '../ui/darkmatter/bake/format';
import { ParticleLayer } from '../ui/darkmatter/render/ParticleLayer';
import type { LocalGroupScene } from './LocalGroupScene';
import { tx, locale } from '../i18n/core.ts';

const BASE = import.meta.env.BASE_URL;

export type TimeRun = 'lmc' | 'm31';

interface Look {
  color: string;
  size: number;
  opacity: number;
  kind: 'dm' | 'star';
}

/** How each baked group is drawn: dark matter blue (the LMC's a lighter cyan), stars white-gold. */
const LOOKS: Record<string, Look> = {
  mwHalo: { color: '#3d7bff', size: 2.2, opacity: 0.5, kind: 'dm' },
  lmc: { color: '#59d8ff', size: 1.6, opacity: 0.55, kind: 'dm' },
  mw: { color: '#3d7bff', size: 3, opacity: 0.32, kind: 'dm' },
  m31: { color: '#5b6dff', size: 3, opacity: 0.32, kind: 'dm' },
  m33: { color: '#59d8ff', size: 2, opacity: 0.35, kind: 'dm' },
  mwStars: { color: '#fff0d8', size: 0.5, opacity: 0.8, kind: 'star' },
  m31Stars: { color: '#ffe2b0', size: 0.5, opacity: 0.8, kind: 'star' },
};

/** Seconds the clouds take to gather (dark matter) and bloom (stars) when a run opens. */
const FORM_S = 3.2;
/** The camera starts this many times farther out and glides in while they form. */
const APPROACH = 2.6;

/** Seconds of playback for the whole run. */
const PLAY_S: Record<TimeRun, number> = { lmc: 22, m31: 40 };

/**
 * Simulation layer: plays a baked N-body run (public/data/localgroup/<run>.bin) with a time slider,
 * replacing the observation layer while it is on. A missing or broken file leaves a Turkish error
 * line and the observation layer untouched.
 */
export class TimeMode {
  run: TimeRun | null = null;
  baked: Baked | null = null;
  t = 0;
  playing = true;
  /** Told every frame with the current time (Gyr). */
  onTime: ((t: number) => void) | null = null;
  private layers: { name: string; layer: ParticleLayer; from: number; to: number; opacity: number; star: boolean; centre: Vector3; buf: [Float32Array, Float32Array] }[] = [];
  /** Formation progress 0 → 1 (playback waits for it). */
  private form = 1;
  private flip = 0;
  private approach: gsap.core.Tween | null = null;
  private offStart: () => void = () => {};
  private bar: HTMLElement | null = null;
  private unsub: (() => void) | null = null;
  private frames = new Map<number, Float32Array>();
  private rhoFrames = new Map<number, Float32Array>();
  private loadId = 0;
  private readonly cache = new Map<TimeRun, Promise<Baked>>();

  constructor(private readonly scene: LocalGroupScene) {}

  private fetchRun(run: TimeRun): Promise<Baked> {
    let p = this.cache.get(run);
    if (!p) {
      p = fetch(`${BASE}data/localgroup/${run}.bin`)
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.arrayBuffer();
        })
        .then((b) => decodeBake(b));
      // A failed load may be retried later.
      p.catch(() => this.cache.delete(run));
      this.cache.set(run, p);
    }
    return p;
  }

  async enter(run: TimeRun): Promise<boolean> {
    this.exit();
    const id = ++this.loadId;
    this.scene.status(tx('Simülasyon yükleniyor…'));
    let baked: Baked;
    try {
      baked = await this.fetchRun(run);
    } catch {
      if (id !== this.loadId) return false;
      this.scene.status(tx('Simülasyon verisi yüklenemedi. Gözlem katmanı ve canlı duraklar çalışmaya devam ediyor.'));
      window.setTimeout(() => this.scene.status(''), 6000);
      return false;
    }
    if (id !== this.loadId || !this.scene.stage) return false;
    this.scene.status('');
    this.run = run;
    this.baked = baked;
    this.t = baked.header.times[0];
    this.playing = true;
    this.scene.setObservationVisible(false);
    this.scene.setLayerLabel('simülasyon');
    for (const g of baked.header.groups) {
      const look = LOOKS[g.name] ?? LOOKS.mw;
      const [from, to] = groupRange(baked.header, g.name);
      const layer = new ParticleLayer({ count: g.count, color: new Color(look.color), size: look.size, opacity: 0, kind: look.kind, maxPx: look.kind === 'dm' ? 40 : 6 });
      this.scene.stage.scene.add(layer.points);
      // Centroid of the group in the first frame: what it gathers towards / blooms from.
      const p0 = baked.positions(0);
      const c = new Vector3();
      for (let k = from; k < to; k++) c.x += p0[3 * k] / g.count, c.y += p0[3 * k + 1] / g.count, c.z += p0[3 * k + 2] / g.count;
      const n3 = 3 * g.count;
      this.layers.push({ name: g.name, layer, from, to, opacity: look.opacity, star: look.kind === 'star', centre: c, buf: [new Float32Array(n3), new Float32Array(n3)] });
    }
    this.mountBar();
    this.form = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    this.unsub = this.scene.stage.onUpdate((dt) => this.tick(dt));
    this.apply();
    if (this.form < 1) this.approachCamera();
    return true;
  }

  /** Start farther out and glide in to the current pose while the clouds form; a drag stops it. */
  private approachCamera(): void {
    const st = this.scene.stage;
    if (!st) return;
    const target = st.controls.target.clone();
    const end = st.camera.position.clone();
    const start = target.clone().add(end.clone().sub(target).multiplyScalar(APPROACH));
    st.camera.position.copy(start);
    const k = { e: 0 };
    this.approach?.kill();
    this.approach = gsap.to(k, {
      e: 1,
      duration: FORM_S + 0.6,
      ease: 'power2.out',
      onUpdate: () => st.camera.position.lerpVectors(start, end, k.e),
    });
    const stop = () => this.approach?.kill();
    st.controls.addEventListener('start', stop);
    this.offStart = () => st.controls.removeEventListener('start', stop);
  }

  exit(): void {
    this.approach?.kill();
    this.approach = null;
    this.offStart();
    this.loadId++;
    this.unsub?.();
    this.unsub = null;
    for (const l of this.layers) {
      l.layer.points.removeFromParent();
      l.layer.dispose();
    }
    this.layers = [];
    this.frames.clear();
    this.rhoFrames.clear();
    this.bar?.remove();
    this.bar = null;
    if (this.run) {
      this.scene.setObservationVisible(true);
      this.scene.setLayerLabel('gözlem');
    }
    this.run = null;
    this.baked = null;
  }

  private positions(i: number): Float32Array {
    let f = this.frames.get(i);
    if (!f) {
      f = this.baked!.positions(i);
      if (this.frames.size > 8) this.frames.delete(this.frames.keys().next().value!);
      this.frames.set(i, f);
    }
    return f;
  }

  /** Wake contrast of the Milky Way halo particles: ratio to the run without the LMC, mapped to visibility. */
  private wake(i: number): Float32Array | null {
    let v = this.rhoFrames.get(i);
    if (!v) {
      const r = this.baked!.rho(i);
      if (!r) return null;
      v = new Float32Array(r.length);
      for (let k = 0; k < r.length; k++) v[k] = Math.min(1, Math.max(0.06, (r[k] - 0.9) / 0.5));
      if (this.rhoFrames.size > 8) this.rhoFrames.delete(this.rhoFrames.keys().next().value!);
      this.rhoFrames.set(i, v);
    }
    return v;
  }

  /** Density excess (ratio − 1) that the densest 2% of the Milky Way halo particles reach at the current frame. */
  peakExcess(): number | null {
    if (!this.baked?.header.rho) return null;
    const { i } = this.baked.locate(this.t);
    const r = this.baked.rho(i);
    if (!r) return null;
    const s = Array.from(r).sort((a, b) => a - b);
    return s[Math.floor(s.length * 0.98)] - 1;
  }

  private apply(): void {
    const b = this.baked;
    if (!b) return;
    const { i, j, mix } = b.locate(this.t);
    const A = this.positions(i);
    const B = this.positions(j);
    const wa = this.run === 'lmc' ? this.wake(i) : null;
    const wb = this.run === 'lmc' ? this.wake(j) : null;
    const forming = this.form < 1;
    // Ease: dark matter gathers in from 2.2× its size, stars bloom out from the centre, both with a
    // swirl that unwinds; brightness comes up with them.
    const e = 1 - (1 - this.form) ** 3;
    this.flip ^= 1;
    for (const l of this.layers) {
      let a = A.subarray(3 * l.from, 3 * l.to);
      let bb = B.subarray(3 * l.from, 3 * l.to);
      if (forming) {
        const out = l.buf[this.flip];
        const sc = l.star ? 0.15 + 0.85 * e : 2.2 - 1.2 * e;
        const th = (1 - e) * (l.star ? 2.2 : 1.2);
        const cs = Math.cos(th), sn = Math.sin(th);
        const c = l.centre;
        for (let k = 0; k < a.length; k += 3) {
          const x = (a[k] - c.x) * sc, y = (a[k + 1] - c.y) * sc, z = (a[k + 2] - c.z) * sc;
          out[k] = c.x + cs * x - sn * y;
          out[k + 1] = c.y + sn * x + cs * y;
          out[k + 2] = c.z + z;
        }
        a = out;
        bb = out;
      }
      l.layer.setFrames(a, bb, forming ? 0 : mix);
      l.layer.setOpacity(l.opacity * (forming ? Math.min(1, this.form * 1.6) : 1));
      if (l.name === 'mwHalo' && wa && wb) l.layer.setVisibility(wa, wb);
    }
    this.onTime?.(this.t);
    if (this.bar) {
      const times = b.header.times;
      const input = this.bar.querySelector('input')!;
      if (document.activeElement !== input) input.value = String(this.t);
      this.bar.querySelector('output')!.textContent = `${this.t >= 0 ? '+' : '−'}${Math.abs(this.t).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Gyr`;
      input.min = String(times[0]);
      input.max = String(times[times.length - 1]);
    }
  }

  private tick(dt: number): void {
    const b = this.baked;
    if (!b) return;
    if (this.form < 1) {
      // Playback waits until the clouds have formed.
      this.form = Math.min(1, this.form + dt / FORM_S);
      this.apply();
      return;
    }
    if (!this.playing) return;
    const times = b.header.times;
    const span = times[times.length - 1] - times[0];
    this.t += (dt * span) / PLAY_S[this.run!];
    if (this.t >= times[times.length - 1]) {
      this.t = times[times.length - 1];
      this.setPlaying(false);
    }
    this.apply();
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    const btn = this.bar?.querySelector<HTMLButtonElement>('[data-tm-play]');
    if (btn) btn.textContent = on ? tx('Durdur') : tx('Oynat');
  }

  private mountBar(): void {
    const b = this.baked!;
    const times = b.header.times;
    const bar = document.createElement('div');
    bar.className = 'lg-timebar';
    bar.innerHTML = tx`
      <button type="button" class="pill" data-tm-play>Durdur</button>
      <input type="range" min="${times[0]}" max="${times[times.length - 1]}" step="0.001" value="${times[0]}" aria-label="Zaman (Gyr)">
      <output></output>
      <span class="lg-tm-note">Simülasyon · ${this.run === 'lmc' ? tx('bugüne 2 Gyr') : tx('bugünden 10 Gyr')}</span>`;
    const input = bar.querySelector('input')!;
    input.addEventListener('input', () => {
      this.t = Number(input.value);
      this.setPlaying(false);
      this.apply();
    });
    bar.querySelector('[data-tm-play]')!.addEventListener('click', () => {
      if (!this.playing && this.t >= times[times.length - 1] - 1e-6) this.t = times[0];
      this.setPlaying(!this.playing);
    });
    this.scene.root!.appendChild(bar);
    this.bar = bar;
    this.scene.keys.set('Space', () => this.bar && this.setPlaying(!this.playing));
  }

  dispose(): void {
    this.exit();
    this.scene.keys.delete('Space');
  }
}
