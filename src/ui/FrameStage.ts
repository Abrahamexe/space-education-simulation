import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { Frame } from '../config/frames';
import { framePose, type FramePose, type V3 } from '../core/framePose';
import { tx } from '../i18n/core.ts';
import type { Spacecraft } from '../spacecraft/Spacecraft';
import type { UiContext } from './context';

const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const triple = (v: Vector3): V3 => [v.x, v.y, v.z];
/** Room round the photograph, and under it for its line and buttons (CSS px). */
const EDGE = 26;
const FOOT = 64;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A photograph laid over the scene exactly where it was taken: the camera stands where the spacecraft stood, turned
 * and zoomed as its own was, so that wiping the photograph aside shows the same things in the same places.
 */
export class FrameStage {
  readonly el = document.createElement('div');
  private readonly img = document.createElement('img');
  private readonly photo: HTMLElement;
  private readonly handle: HTMLElement;
  private frame: Frame | null = null;
  /** 0: the scene's own camera; 1: the photograph's. */
  private weight = 0;
  private goal = 0;
  private started = 0;
  private from = 0;
  private span = 1;
  private arrived: (() => void) | null = null;
  private wipe = 1;
  private wipeTo = 1;
  private wipeRate = 3;
  private box: Box = { x: 0, y: 0, w: 1, h: 1 };
  private measured = 0;
  private last = performance.now();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly at = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly up = new Vector3();
  private readonly back = new Vector3();
  /** Mean distance between the photograph and the scene (px of the measured picture). */
  error = 0;

  constructor(
    private readonly ctx: UiContext,
    private readonly step: (by: number) => void,
  ) {
    const { el } = this;
    el.className = 'frame';
    el.dataset.on = 'false';
    el.innerHTML = `
      <div class="frame-photo"></div>
      <div class="frame-handle" role="slider" tabindex="0" aria-label="${tx('Fotoğraf ile canlı görüntü arasındaki sınır')}" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <span class="frame-tag" data-tag="photo">${tx('Fotoğraf')}</span><span class="frame-tag" data-tag="live">${tx('Canlı')}</span>
      <footer><p></p><div>
        <button type="button" class="pill" data-to="1">${tx('Fotoğraf')}</button><button type="button" class="pill" data-to="0.5">${tx('İkisi')}</button><button type="button" class="pill" data-to="0">${tx('Canlı')}</button>
        <button type="button" class="pill" data-by="-1" aria-label="${tx('Önceki')}">←</button><button type="button" class="pill" data-by="1" aria-label="${tx('Sonraki')}">→</button>
      </div></footer>`;
    this.photo = el.querySelector('.frame-photo')!;
    this.handle = el.querySelector('.frame-handle')!;
    this.photo.append(this.img);
    this.img.draggable = false;
    document.body.append(el);
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.to) this.slide(Number(b.dataset.to), 4);
      else if (b?.dataset.by) this.step(Number(b.dataset.by));
    });
    this.handle.addEventListener('pointerdown', (e) => {
      this.handle.setPointerCapture(e.pointerId);
      e.preventDefault();
      this.handle.focus({ preventScroll: true });
    });
    this.handle.addEventListener('pointermove', (e) => {
      if (this.handle.hasPointerCapture(e.pointerId)) this.slide((e.clientX - this.box.x) / this.box.w, 40);
    });
    this.handle.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -0.05, ArrowRight: 0.05, Home: -1, End: 1 }[e.key];
      if (d === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      this.slide(this.wipeTo + d, 12);
    });
    // Turning or zooming the scene steps out of the photograph's place.
    const canvas = ctx.engine.canvas;
    let down: [number, number] | null = null;
    canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    canvas.addEventListener('pointerup', () => (down = null));
    canvas.addEventListener('pointermove', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) this.leave();
    });
    canvas.addEventListener('wheel', () => this.leave(), { passive: true });
  }

  /** Called as the camera steps out of the photograph's place (true) or is back in it (false). */
  onAway: (away: boolean) => void = () => undefined;

  get inside(): boolean {
    return !!this.frame && this.goal === 1;
  }

  /** The picture is fetched while the camera is still on its way. */
  load(f: Frame): Promise<void> {
    this.img.src = `${import.meta.env.BASE_URL}data/frames/${f.id}.webp`;
    this.img.alt = f.title;
    return this.img.decode().catch(() => undefined);
  }

  set line(text: string) {
    this.el.querySelector('p')!.textContent = text;
  }

  /** Into the photograph's place; resolves there. */
  enter(f: Frame, seconds = 3.4): Promise<void> {
    if (this.frame !== f) this.weight = 0;
    this.frame = f;
    this.measured = 0;
    this.fit(1);
    this.ctx.engine.pose = (camera, shift) => this.look(camera, shift);
    this.wipe = this.wipeTo = 0;
    return new Promise((done) => {
      this.arrived = done;
      this.run(1, seconds);
    });
  }

  /** The photograph comes over the scene, stays a while, and opens half way. */
  develop(): void {
    const f = this.frame;
    this.el.dataset.on = 'true';
    this.slide(1, 2.2);
    window.setTimeout(() => {
      if (this.frame === f && this.inside && this.wipeTo === 1) this.slide(0.5, 2.6);
    }, 4200);
  }

  slide(to: number, rate: number): void {
    this.wipeTo = MathUtils.clamp(to, 0, 1);
    this.wipeRate = calm() ? 1e3 : rate;
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-to]')) b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.to) - this.wipeTo) < 0.01));
  }

  private leave(): void {
    if (!this.inside) return;
    this.el.dataset.on = 'false';
    this.run(0, 1.1);
    this.onAway(true);
  }

  /** Everything put away at once. */
  clear(): void {
    this.el.dataset.on = 'false';
    this.arrived = null;
    this.goal = 0;
    this.weight = 0;
    if (this.frame) this.free();
    this.frame = null;
  }

  private free(): void {
    const { engine } = this.ctx;
    engine.pose = null;
    engine.camera.fov = engine.rig.fov;
    engine.camera.updateProjectionMatrix();
    engine.reshift();
  }

  private run(goal: number, seconds: number): void {
    this.from = this.weight;
    this.goal = goal;
    this.span = calm() ? 0.01 : seconds;
    this.started = performance.now();
  }

  /** Where the photograph lies: as large as the room between the menu, the card and the bars lets it. */
  private fit(k: number): void {
    const now = performance.now();
    if (now - this.measured < 250 && k < 1) return;
    this.measured = now;
    const { innerWidth: W, innerHeight: H } = window;
    const rect = (s: string) => document.querySelector<HTMLElement>(s)?.getBoundingClientRect();
    const panel = document.querySelector<HTMLElement>('.panel[data-open="true"]');
    const p = panel && { w: panel.offsetWidth, r: panel.getBoundingClientRect() };
    const sheet = W < 760;
    const low = H < 480 && !sheet;
    const menu = rect(low ? '.hud-left .dm-back' : '.hud-left');
    // On a phone on its side only the way back is left of the menu, above the picture.
    const top = low ? (menu?.bottom ?? 0) : Math.max(rect('.hud-top')?.bottom ?? 0, 0) + (sheet ? 10 : 0);
    const left = sheet || low || !menu ? 0 : menu.right;
    const right = sheet || !p ? W : p.r.left;
    const bottom = sheet && p ? p.r.top : (rect('.hud-bottom')?.top || H);
    const edge = sheet ? 12 : EDGE;
    const foot = sheet ? 54 : FOOT;
    const [w, h] = this.frame!.size;
    const room = { w: Math.max(120, right - left - edge * 2), h: Math.max(90, bottom - top - foot - edge) };
    const s = Math.min(room.w / w, room.h / h);
    this.room = { x: left + edge + (room.w - w * s) / 2, y: top + edge / 2 + (room.h - h * s) / 2, w: w * s, h: h * s };
  }

  private room: Box = { x: 0, y: 0, w: 1, h: 1 };

  /** The last word on the camera of this frame. */
  private look(camera: PerspectiveCamera, shift: { readonly x: number; readonly y: number }): void {
    const f = this.frame!;
    const { nav, engine } = this.ctx;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const t = Math.min(1, (now - this.started) / 1000 / this.span);
    this.weight = MathUtils.lerp(this.from, this.goal, ease(t));
    if (t >= 1 && this.goal === 0) {
      this.free();
      return;
    }
    this.fit(0);
    // The room changes as the card opens: the photograph follows it smoothly.
    const k = this.weight < 0.02 || calm() ? 1 : 1 - Math.exp(-dt * 7);
    for (const key of ['x', 'y', 'w', 'h'] as const) this.box[key] += (this.room[key] - this.box[key]) * k;

    // Where the spacecraft was, and which way its camera looked from there.
    const craft = nav.entry(f.craft)!.body as Spacecraft;
    craft.locate(engine.time.jdTdb);
    craft.getAbsolutePosition(this.at);
    const sights = f.sights.map((s) => {
      nav.entry(s.body)!.body.getAbsolutePosition(this.a).sub(this.at);
      return { dir: triple(this.a.normalize()), px: s.px };
    });
    let north: { pole: V3; deg: number } | undefined;
    if (f.north !== undefined) {
      const body = nav.entry(f.sights[0].body)!.body as unknown as { atmoBody: { getWorldQuaternion(q: Quaternion): Quaternion } };
      north = { pole: triple(this.b.set(0, 1, 0).applyQuaternion(body.atmoBody.getWorldQuaternion(this.q))), deg: f.north };
    }
    const pose: FramePose = framePose(sights, f.focal, [f.size[0] / 2, f.size[1] / 2], north);
    this.error = pose.error;
    this.m.makeBasis(this.a.set(...pose.right), this.up.set(...pose.up), this.back.set(...pose.back));
    this.q.setFromRotationMatrix(this.m);

    const { width: W, height: H } = engine.viewSize;
    const w = this.weight;
    engine.origin.toRender(this.at, this.a);
    camera.position.lerp(this.a, w >= 1 ? 1 : w * w);
    camera.quaternion.slerp(this.q, MathUtils.smoothstep(w, 0, 0.7));
    // Zooming runs at an even pace when the angle shrinks by equal parts.
    const focal = (f.focal * this.box.w) / f.size[0];
    const own = H / 2 / Math.tan(MathUtils.degToRad(engine.rig.fov) / 2);
    const px = Math.exp(MathUtils.lerp(Math.log(own), Math.log(focal), w));
    camera.fov = MathUtils.radToDeg(2 * Math.atan(H / 2 / px));
    const sx = MathUtils.lerp(shift.x, W / 2 - (this.box.x + this.box.w / 2), w);
    const sy = MathUtils.lerp(shift.y, H / 2 - (this.box.y + this.box.h / 2), w);
    camera.setViewOffset(W, H, sx, sy, W, H);
    camera.updateProjectionMatrix();

    this.wipe += (this.wipeTo - this.wipe) * (1 - Math.exp(-dt * this.wipeRate));
    if (Math.abs(this.wipeTo - this.wipe) < 0.0005) this.wipe = this.wipeTo;
    this.draw();
    if (t >= 1 && this.arrived) {
      const done = this.arrived;
      this.arrived = null;
      done();
    }
  }

  private draw(): void {
    const { x, y, w, h } = this.box;
    const s = this.el.style;
    s.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    s.width = `${w.toFixed(2)}px`;
    s.height = `${h.toFixed(2)}px`;
    this.photo.style.clipPath = `inset(0 ${((1 - this.wipe) * 100).toFixed(2)}% 0 0)`;
    this.handle.style.transform = `translate3d(${(this.wipe * w).toFixed(2)}px, 0, 0)`;
    this.handle.setAttribute('aria-valuenow', String(Math.round(this.wipe * 100)));
    this.el.dataset.sides = this.wipe > 0.86 ? 'photo' : this.wipe < 0.14 ? 'live' : 'both';
  }
}
