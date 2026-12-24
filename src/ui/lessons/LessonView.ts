import './lesson.css';
import type { PerspectiveCamera, Vector3 } from 'three';
import { tx } from '../../i18n/core.ts';
import { icon } from '../icons';

/** A lesson: one scene that runs in time, and steps that explain it with the numbers put in. */
export interface LessonDef {
  build(host: HTMLElement): Promise<LessonScene>;
  /** Plays in the app's own view, which moves into the lesson's frame. */
  live?: boolean;
  steps: readonly LessonStep[];
  /** What is calculated, what is made up. */
  method: string;
  sources: readonly { label: string; url: string }[];
}

/** Where a lesson is drawn: a canvas of its own (darkmatter/render/Stage) or the app's view. */
export interface LessonStage {
  readonly camera: PerspectiveCamera;
  readonly renderer: { domElement: HTMLElement };
  onUpdate(fn: (dt: number) => void): unknown;
  start(): void;
}

export interface LessonScene {
  readonly stage: LessonStage;
  /** First and last moment, and those named on the time line. */
  readonly span: readonly [number, number];
  readonly marks: readonly { at: number; label: string }[];
  readonly layers: readonly { id: string; label: string; title?: string }[];
  readonly key?: { label: string; css: string; from: string; to: string };
  time: number;
  timeText(t: number): string;
  setLayer(id: string, on: boolean): void;
  /** Live figures of the moment on screen. */
  readout(): readonly (readonly [string, string])[];
  /** Names over the scene; null: not at this moment. */
  tags(): readonly { label: string; at: Vector3 | null; below?: boolean }[];
  /** Goes to where step `i` plays; span, marks and layers are that step's from here on. */
  enter?(i: number): Promise<void>;
  /** The step's dial moved. */
  dial?(v: number): void;
  /** Drawn over the scene each frame (CSS px). */
  draw?(c: CanvasRenderingContext2D, w: number, h: number): void;
  dispose(): void;
}

export interface LessonStep {
  title: string;
  text: string;
  /** Plays from one moment to the other when the step opens. */
  play: readonly [number, number];
  /** Seconds that takes on screen. */
  seconds?: number;
  law: { title: string; law: string; worked: string; note?: string };
  /** A value to change, and what follows from it. */
  dial?: { label: string; min: number; max: number; value: number; step?: number; read: (v: number) => string };
  quiz: { q: string; options: readonly string[]; right: number; why: string };
}

/** Seconds a step's stretch of time takes on screen. */
const PLAY_S = 9;

export class LessonView {
  private readonly root = document.createElement('section');
  private readonly back = document.activeElement as HTMLElement | null;
  private scene: LessonScene | null = null;
  private step = 0;
  private playing = false;
  private to = 0;
  private closed = false;
  private readonly names: HTMLElement[] = [];
  private lastRead = 0;
  /** On the way to the step's place. */
  private going = false;
  private frame: ResizeObserver | null = null;
  private readonly over = document.createElement('canvas');

  constructor(
    title: string,
    private readonly def: LessonDef,
  ) {
    const r = this.root;
    r.className = 'lesson';
    r.setAttribute('role', 'dialog');
    r.setAttribute('aria-modal', 'true');
    r.setAttribute('aria-label', title);
    r.innerHTML = `
      <header class="lesson-top"><p>${tx('Dersler')}</p><h2></h2><button type="button" class="btn-icon" data-close aria-label="${tx('Kapat')}">${icon('close')}</button></header>
      <div class="lesson-stage"><p class="lesson-status" role="status">${tx('Yükleniyor…')}</p></div>
      <div class="lesson-bar" hidden>
        <button type="button" class="btn-icon" data-play></button>
        <div class="lesson-time"><input type="range" step="any" aria-label="${tx('Zaman')}"><div class="lesson-marks"></div></div>
        <output></output>
        <div class="lesson-layers" role="group" aria-label="${tx('Katmanlar')}"></div>
        <div class="lesson-key"><span></span><i></i><span></span></div>
      </div>
      <article class="lesson-side"><div class="lesson-step"></div>
        <nav class="lesson-nav"><button type="button" class="sci-btn" data-prev>${tx('Geri')}</button><span></span><button type="button" class="sci-btn" data-next>${tx('İleri')}</button></nav>
      </article>`;
    this.$('h2').textContent = title;
    document.body.append(r);
    if (def.live) this.moveIn();
    document.addEventListener('keydown', this.onKey, true);
    r.addEventListener('click', this.onClick);
    this.range.addEventListener('input', () => {
      this.setPlaying(false);
      if (this.scene) this.scene.time = Number(this.range.value);
    });
    this.$<HTMLButtonElement>('[data-close]').focus();
    this.showStep(0);
    def.build(this.$('.lesson-stage')).then(
      (s) => (this.closed ? s.dispose() : this.begin(s)),
      (err) => {
        console.warn('[lesson]', err);
        this.$('.lesson-status').textContent = tx('Sahne yüklenemedi. İnternet bağlantınızı denetleyip dersi yeniden açın.');
      },
    );
  }

  private $<T extends HTMLElement = HTMLElement>(q: string): T {
    return this.root.querySelector<T>(q)!;
  }
  private get range(): HTMLInputElement {
    return this.$<HTMLInputElement>('.lesson-time input');
  }

  /** The app's canvas takes the place of the lesson's stage. */
  private moveIn(): void {
    this.root.dataset.live = 'true';
    document.body.classList.add('lesson-live');
    const stage = this.$('.lesson-stage');
    const host = document.getElementById('app')!;
    this.frame = new ResizeObserver(() => {
      const { left, top, width, height } = stage.getBoundingClientRect();
      Object.assign(host.style, { inset: `${top}px auto auto ${left}px`, width: `${width}px`, height: `${height}px` });
      this.thinMarks();
    });
    this.frame.observe(stage);
  }

  private begin(s: LessonScene): void {
    this.scene = s;
    this.$('.lesson-status').hidden = true;
    this.$('.lesson-bar').hidden = false;
    if (s.draw) this.$('.lesson-stage').append(this.over);
    s.stage.onUpdate((dt) => this.tick(dt));
    s.stage.start();
    this.arrive();
  }

  /** To the step's place, and then its stretch of time. */
  private arrive(): void {
    const s = this.scene;
    if (!s) return;
    const i = this.step;
    this.setPlaying(false);
    const way = s.enter?.(i);
    this.fillBar(s);
    const dial = this.def.steps[i].dial;
    if (dial) s.dial?.(dial.value);
    if (!way) return this.play();
    this.going = true;
    s.time = this.def.steps[i].play[0];
    const there = () => {
      if (this.closed || this.step !== i) return;
      this.going = false;
      this.play();
    };
    way.then(there, (err) => {
      console.warn('[lesson]', err);
      there();
    });
  }

  /** Of time marks that would run into each other only some are named; the last always is. */
  private thinMarks(): void {
    const all = [...this.$('.lesson-marks').children] as HTMLElement[];
    let next = Infinity;
    for (const el of all.reverse()) {
      const { left, right, width } = el.getBoundingClientRect();
      const free = !width || right + 6 <= next;
      el.style.visibility = free ? '' : 'hidden';
      if (free && width) next = left;
    }
  }

  private fillBar(s: LessonScene): void {
    this.names.splice(0).forEach((el) => el.remove());
    this.$('.lesson-marks').replaceChildren();
    this.$('.lesson-layers').replaceChildren();
    const [a, b] = s.span;
    [this.range.min, this.range.max] = [String(a), String(b)];
    for (const m of s.marks) {
      const el = document.createElement('button');
      el.type = 'button';
      el.dataset.mark = String(m.at);
      el.textContent = m.label;
      const share = (m.at - a) / (b - a);
      el.style.left = `${100 * share}%`;
      // The first and last stay inside the bar.
      if (share < 0.03 || share > 0.97) el.style.translate = share < 0.5 ? '-8px' : 'calc(-100% + 8px)';
      this.$('.lesson-marks').append(el);
    }
    this.thinMarks();
    for (const l of s.layers) {
      const el = document.createElement('button');
      el.type = 'button';
      el.dataset.layer = l.id;
      el.setAttribute('aria-pressed', 'true');
      el.textContent = l.label;
      if (l.title) el.title = l.title;
      this.$('.lesson-layers').append(el);
    }
    const key = this.$('.lesson-key');
    key.hidden = !s.key;
    if (s.key) {
    key.setAttribute('aria-label', s.key.label);
    key.title = s.key.label;
    key.querySelector('i')!.style.background = s.key.css;
    [key.firstElementChild!.textContent, key.lastElementChild!.textContent] = [s.key.from, s.key.to];
    }
    for (const t of s.tags()) {
      const el = document.createElement('span');
      el.className = 'lesson-tag';
      el.dataset.below = String(!!t.below);
      el.textContent = t.label;
      this.$('.lesson-stage').append(el);
      this.names.push(el);
    }
  }

  private play(): void {
    const s = this.scene;
    if (!s || this.going) return;
    const [a, b] = this.def.steps[this.step].play;
    this.to = b;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    s.time = still ? b : a;
    this.setPlaying(!still);
  }

  private setPlaying(on: boolean): void {
    this.playing = on;
    const b = this.$('[data-play]');
    b.innerHTML = icon(on ? 'pause' : 'play');
    b.setAttribute('aria-label', on ? tx('Duraklat') : tx('Oynat'));
  }

  private tick(dt: number): void {
    const s = this.scene!;
    if (this.playing) {
      const [a, b] = this.def.steps[this.step].play;
      // At one pace, slowing down into the last moment.
      const left = this.to - s.time;
      s.time = Math.min(this.to, s.time + Math.max(0.12, Math.min(1, left / (0.25 * (b - a)))) * ((b - a) / (this.def.steps[this.step].seconds ?? PLAY_S)) * dt);
      if (this.to - s.time < 1e-4) this.setPlaying(false);
    }
    if (document.activeElement !== this.range || this.playing) this.range.value = String(s.time);
    const cam = s.stage.camera;
    const { clientWidth: w, clientHeight: h } = s.stage.renderer.domElement;
    s.tags().forEach((t, i) => {
      const el = this.names[i];
      const p = t.at?.project(cam);
      el.hidden = !p || p.z > 1;
      if (p) el.style.transform = `translate3d(${((p.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((0.5 - p.y * 0.5) * h).toFixed(1)}px, 0)`;
    });
    if (s.draw) this.paint(s, w, h);
    const now = performance.now();
    if (now - this.lastRead < 100) return;
    this.lastRead = now;
    const text = this.going ? tx('yolda…') : s.timeText(s.time);
    const out = this.$('.lesson-bar output');
    if (out.textContent !== text) {
      out.textContent = text;
      this.range.setAttribute('aria-valuetext', text);
    }
    const dl = this.$('.lesson-live');
    const rows = s.readout();
    if (dl.childElementCount !== rows.length) dl.replaceChildren(...rows.map(([k]) => Object.assign(document.createElement('div'), { innerHTML: `<dt>${k}</dt><dd></dd>` })));
    dl.querySelectorAll('dd').forEach((dd, i) => dd.textContent !== rows[i][1] && (dd.textContent = rows[i][1]));
  }

  private paint(s: LessonScene, w: number, h: number): void {
    const c = this.over.getContext('2d')!;
    const k = Math.min(2, window.devicePixelRatio);
    if (this.over.width !== Math.round(w * k) || this.over.height !== Math.round(h * k)) [this.over.width, this.over.height] = [Math.round(w * k), Math.round(h * k)];
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, w, h);
    s.draw!(c, w, h);
  }

  private showStep(i: number): void {
    this.step = i;
    const { steps, method, sources } = this.def;
    const s = steps[i];
    // The texts are the app's own (bullet.ts), none from outside.
    this.$('.lesson-step').innerHTML = `
      <h3><span>${i + 1}</span>${s.title}</h3>
      <p class="lesson-text">${s.text}</p>
      <dl class="lesson-live"></dl>
      <div class="sci-eq"><h4>${s.law.title}</h4><p class="sci-law">${s.law.law}</p><p class="sci-num">${s.law.worked}</p>${s.law.note ? `<p class="sci-note">${s.law.note}</p>` : ''}</div>
      ${s.dial ? `<label class="lesson-dial"><span>${s.dial.label}</span><input type="range" ${s.dial.step ? `min="${s.dial.min}" max="${s.dial.max}" step="${s.dial.step}" value="${s.dial.value}"` : `min="0" max="1" step="any" value="${Math.log(s.dial.value / s.dial.min) / Math.log(s.dial.max / s.dial.min)}"`}><output></output></label>` : ''}
      <fieldset class="lesson-quiz"><legend>${tx('Kendini dene')}</legend><p>${s.quiz.q}</p>${s.quiz.options.map((o, k) => `<button type="button" data-answer="${k}">${o}</button>`).join('')}<p class="lesson-why" role="status"></p></fieldset>
      <details><summary>${tx('Bu sahne ne kadar gerçek?')}</summary><p>${method}</p><ul>${sources.map((x) => `<li><a href="${x.url}" target="_blank" rel="noopener noreferrer">${x.label}</a></li>`).join('')}</ul></details>`;
    if (s.dial) {
      const d = s.dial;
      const input = this.$<HTMLInputElement>('.lesson-dial input');
      const read = () => {
        const v = d.step ? Number(input.value) : d.min * (d.max / d.min) ** Number(input.value);
        const text = d.read(v);
        this.scene?.dial?.(v);
        this.$('.lesson-dial output').textContent = text;
        input.setAttribute('aria-valuetext', text);
      };
      input.addEventListener('input', read);
      read();
    }
    this.$('.lesson-side').scrollTop = 0;
    this.$('.lesson-nav span').textContent = `${i + 1} / ${steps.length}`;
    this.$<HTMLButtonElement>('[data-prev]').disabled = i === 0;
    this.$('[data-next]').textContent = i === steps.length - 1 ? tx('Bitir') : tx('İleri');
    this.arrive();
  }

  private readonly onClick = (e: MouseEvent): void => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if ('close' in d) this.close();
    else if ('prev' in d) this.showStep(this.step - 1);
    else if ('next' in d) this.step === this.def.steps.length - 1 ? this.close() : this.showStep(this.step + 1);
    else if ('play' in d) this.toggle();
    else if (d.mark && this.scene) {
      this.setPlaying(false);
      this.scene.time = Number(d.mark);
    } else if (d.layer) {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      this.scene?.setLayer(d.layer, on);
    } else if (d.answer) {
      const { right, why } = this.def.steps[this.step].quiz;
      const good = Number(d.answer) === right;
      this.root.querySelectorAll<HTMLElement>('[data-answer]').forEach((x) => delete x.dataset.state);
      b.dataset.state = good ? 'right' : 'wrong';
      this.$('.lesson-why').textContent = good ? `${tx('Doğru.')} ${why}` : tx('Değil. Sahneye bir daha bakıp yeniden deneyin.');
    }
  };

  /** Runs on to the step's last moment; from there, again from its first. */
  private toggle(): void {
    const s = this.scene;
    if (!s || this.going) return;
    if (this.playing) return this.setPlaying(false);
    if (s.time >= this.to - 1e-3) return this.play();
    this.setPlaying(true);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    // The app's shortcuts behind the lesson stay quiet.
    e.stopPropagation();
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    } else if (e.key === 'Tab') {
      const all = [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled),input,a[href],summary')].filter((x) => x.offsetParent);
      const [first, last] = [all[0], all[all.length - 1]];
      const out = !this.root.contains(document.activeElement);
      if (e.shiftKey ? out || document.activeElement === first : out || document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    } else if (t.tagName === 'INPUT') return;
    else if (e.key === 'ArrowRight' && this.step < this.def.steps.length - 1) this.showStep(this.step + 1);
    else if (e.key === 'ArrowLeft' && this.step > 0) this.showStep(this.step - 1);
    else if (e.code === 'Space' && !/^(BUTTON|A|SUMMARY)$/.test(t.tagName)) {
      e.preventDefault();
      this.toggle();
    }
  };

  private close(): void {
    if (this.closed) return;
    this.closed = true;
    document.removeEventListener('keydown', this.onKey, true);
    this.scene?.dispose();
    if (this.frame) {
      this.frame.disconnect();
      document.body.classList.remove('lesson-live');
      document.getElementById('app')!.removeAttribute('style');
    }
    this.root.remove();
    this.back?.focus?.();
  }
}
