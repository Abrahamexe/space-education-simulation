import { labelFloor, labelWidth, onMenu } from './labelFloor';
import { Color, Vector3 } from 'three';
import { CelestialBody } from '../bodies/CelestialBody';
import { Moon } from '../bodies/Moon';
import type { FocusEntry } from '../bodies/SolarSystem';
import type { Pin, UiContext } from './context';
import { uiScale } from './UiScale';

/** Labels hide once a body's disk is this many px in radius (the body speaks for itself). */
const MAX_RADIUS_PX = 48;
/** An asteroid is named when the camera is this much closer to it than to the Sun. */
const ASTEROID_NEAR = 0.5;
/** Approximate glyph advance for collision boxes (px per character at 11px caps). */
const CHAR_PX = 8.2;
const LABEL_H = 18;
const PAD = 6;

const PRIORITY: Record<FocusEntry['kind'], number> = { star: 0, planet: 1, dwarf: 2, region: 2.5, comet: 3, asteroid: 3.5, moon: 4, craft: 5 };

/** What is named in the spacecraft mode. */
const CRAFT_VIEW = new Set<FocusEntry['kind']>(['star', 'planet', 'moon', 'craft']);

/** A spacecraft: colour swatch and, for voyages, where its path carries the name. */
interface PathNamed {
  swatch: string;
  pathLabelAnchor(out: Vector3): Vector3 | null;
}

interface Item {
  entry: FocusEntry;
  /** Unique per label (a craft has two: at the craft and on its path). */
  key: string;
  /** The label on the craft's path, not at the craft. */
  path?: boolean;
  el: HTMLButtonElement;
  name: string;
  visible: boolean;
  x: number;
  y: number;
}

/**
 * Names floating next to bodies. HTML labels positioned with
 * transforms each frame: hidden behind the camera, behind a nearer disk,
 * when the disk is already large, for moons whose system is out of view,
 * and when they would collide with a more important label. Clicking a
 * label flies to its body, like clicking the body itself.
 */
export class Labels {
  readonly el: HTMLElement;
  private readonly items: Item[] = [];
  private enabled = true;
  private readonly p = new Vector3();
  private readonly q = new Vector3();
  private placed: { x: number; y: number; w: number }[] = [];

  constructor(private readonly ctx: UiContext) {
    const el = document.createElement('div');
    el.className = 'labels';
    el.setAttribute('aria-hidden', 'true'); // the nav bar is the accessible route
    for (const entry of ctx.system.focusables) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'label';
      b.tabIndex = -1;
      b.dataset.kind = entry.kind;
      b.textContent = entry.name;
      b.addEventListener('click', () => this.onClick(entry));
      b.addEventListener('pointerenter', () => ctx.selection.hover(entry));
      b.addEventListener('pointerleave', () => ctx.selection.hover(null));
      el.appendChild(b);
      this.items.push({ entry, el: b, name: entry.name, visible: false, x: 0, y: 0, key: entry.id });
      // A craft's colour marks its label, and a second label names its path.
      if (entry.kind === 'planet' && entry.body instanceof CelestialBody) b.style.setProperty('--swatch', `#${new Color(...entry.body.desc.render.orbitColor).getHexString()}`);
      const craft = entry.body as Partial<PathNamed>;
      if (entry.kind === 'craft' && craft.swatch) {
        b.style.setProperty('--swatch', craft.swatch);
        if (craft.pathLabelAnchor) {
          const p = b.cloneNode(true) as HTMLButtonElement;
          p.dataset.kind = 'path';
          p.addEventListener('click', () => this.onClick(entry));
          p.addEventListener('pointerenter', () => ctx.selection.hover(entry));
          p.addEventListener('pointerleave', () => ctx.selection.hover(null));
          el.appendChild(p);
          this.items.push({ entry, el: p, name: entry.name, visible: false, x: 0, y: 0, key: `${entry.id}:path`, path: true });
        }
      }
    }
    // Important labels claim space first.
    // (Names on a path come after the crafts' own: they are the first to give way.)
    const rank = (i: Item) => PRIORITY[i.entry.kind] + (i.path ? 0.5 : 0);
    this.items.sort((a, b) => rank(a) - rank(b));
    this.el = el;
    ctx.engine.addLate({ update: () => this.update() }, 10, true);
    ctx.selection.onSelect(() => this.restyle());
    ctx.selection.onHover(() => this.restyle());
  }

  get show(): boolean {
    return this.enabled;
  }

  set show(v: boolean) {
    this.enabled = v;
    if (!v) {
      for (const it of this.items) this.setVisible(it, false);
      for (const p of this.pins.values()) p.el.dataset.visible = 'false';
    }
  }

  /** While set, only these bodies are named, the chosen one too only if it is among them. */
  only: ReadonlySet<string> | null = null;

  private readonly pins = new Map<string, Pin & { el: HTMLElement }>();

  /** A name for something that is no body of the system (an asteroid passing by); null takes it away. */
  pin(id: string, pin: Pin | null): void {
    this.pins.get(id)?.el.remove();
    this.pins.delete(id);
    if (!pin) return;
    const el = document.createElement(pin.go ? 'button' : 'span');
    el.className = 'label';
    el.dataset.kind = 'pin';
    if (pin.go) {
      (el as HTMLButtonElement).type = 'button';
      el.tabIndex = -1;
      el.addEventListener('click', pin.go);
    }
    el.style.setProperty('--swatch', pin.color);
    el.textContent = pin.name;
    this.el.append(el);
    this.pins.set(id, { ...pin, el });
  }

  /** Pinned names are what the scene is about: they give way to the menus only. */
  private updatePins(w: number, h: number, floor: number): void {
    for (const pin of this.pins.values()) {
      let on = false;
      const at = pin.at(this.p);
      if (at) {
        const { engine } = this.ctx;
        engine.origin.toRender(at, this.p);
        this.q.copy(this.p).applyMatrix4(engine.camera.matrixWorldInverse);
        this.p.project(engine.camera);
        const lh = LABEL_H * uiScale.zoom;
        const x = (this.p.x * 0.5 + 0.5) * w + 10;
        const y = (-this.p.y * 0.5 + 0.5) * h - lh / 2;
        const box = { x, y, w: labelWidth(pin.el, pin.name.length * CHAR_PX + 22) * uiScale.zoom };
        on = this.q.z < 0 && x > 0 && x < w && y > 0 && y < floor && !onMenu(x, y, box.w, lh);
        if (on) {
          this.placed.push(box);
          pin.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      }
      pin.el.dataset.visible = String(on);
    }
  }

  private onClick(entry: FocusEntry): void {
    void this.ctx.nav.flyTo(entry);
  }

  private restyle(): void {
    const sel = this.ctx.selection.selected?.id;
    const hov = this.ctx.selection.hovered?.id;
    for (const it of this.items) {
      const state = it.entry.id === sel ? 'selected' : it.entry.id === hov ? 'hover' : '';
      if ((it.el.dataset.state ?? '') !== state) it.el.dataset.state = state;
    }
  }

  private setVisible(it: Item, v: boolean): void {
    if (it.visible === v) return;
    it.visible = v;
    it.el.dataset.visible = String(v);
  }

  private update(): void {
    if (!this.enabled) return;
    const { engine } = this.ctx;
    const cam = engine.camera;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const floor = labelFloor(h);
    const focal = h / 2 / Math.tan((cam.fov * Math.PI) / 360);
    const sel = this.ctx.selection.selected?.id;
    const craftOnly = !!this.ctx.spacecraft?.active;
    if (this.el.classList.contains('is-craft') !== craftOnly) this.el.classList.toggle('is-craft', craftOnly);
    this.placed = [];

    // Big, near disks that can hide labels behind them.
    const blockers: { x: number; y: number; r: number; depth: number }[] = [];
    const projected = new Map<string, { x: number; y: number; r: number; depth: number }>();
    let sunDist = Infinity;
    for (const it of this.items) {
      const body = it.entry.body;
      // Destroyed in the playground: no label.
      if ((body as { simGone?: boolean }).simGone) continue;
      // Spacecraft without data for the date.
      if ((body as { hidden?: boolean }).hidden || (body as { unnamed?: boolean }).unnamed) continue;
      if (it.path) {
        if (!(body as unknown as PathNamed).pathLabelAnchor(this.p)) continue;
        engine.origin.toRender(this.p, this.p);
      } else engine.origin.toRender(body.getAbsolutePosition(this.p), this.p);
      this.q.copy(this.p).applyMatrix4(cam.matrixWorldInverse);
      const depth = -this.q.z;
      if (it.entry.id === 'sun') sunDist = this.q.length();
      if (depth <= 0) continue;
      const ndc = this.p.project(cam);
      const sx = (ndc.x * 0.5 + 0.5) * w;
      const sy = (-ndc.y * 0.5 + 0.5) * h;
      const r = it.path ? 0 : (body.getRadius() / depth) * focal;
      projected.set(it.key, { x: sx, y: sy, r, depth });
      if (r > 6) blockers.push({ x: sx, y: sy, r, depth });
    }

    this.updatePins(w, h, floor);

    // Selected first, then by kind priority (items are pre-sorted).
    const order = [...this.items].sort((a, b) => Number(b.entry.id === sel) - Number(a.entry.id === sel));
    const hov = this.ctx.selection.hovered?.id;
    for (const it of order) {
      const pr = projected.get(it.key);
      let show = !!pr && pr.r < MAX_RADIUS_PX;
      const body = it.entry.body;
      if (this.only && !this.only.has(it.entry.id)) show = false;
      if (show && body instanceof Moon && body.relevanceWeight < 0.35) show = false;
      // Asteroids crowd the inner system: named only up close, or when picked.
      if (show && pr && it.entry.kind === 'asteroid' && it.entry.id !== sel && it.entry.id !== hov && pr.depth > ASTEROID_NEAR * sunDist) show = false;
      // Spacecraft mode: the craft among the Sun, the planets and (near them) their moons.
      if (show && craftOnly && !CRAFT_VIEW.has(it.entry.kind) && it.entry.id !== sel) show = false;
      // The ring round a planet's dot gives way to its disc.
      if (show && craftOnly && pr) it.el.dataset.disc = String(pr.r > 5);
      if (show && pr) {
        // Off screen?
        if (pr.x < -40 || pr.x > w + 40 || pr.y < -20 || pr.y > floor) show = false;
        // Behind a nearer, bigger disk?
        for (const b of blockers) {
          if (b.depth >= pr.depth) continue;
          if (Math.hypot(pr.x - b.x, pr.y - b.y) < b.r) {
            show = false;
            break;
          }
        }
      }
      if (show && pr) {
        // Type scales with the interface size (hud.css); so does the room a name takes.
        const z = uiScale.zoom;
        const lh = LABEL_H * z;
        const x = pr.x + Math.max(pr.r, 3) + PAD;
        const y = pr.y - lh / 2;
        const box = { x, y, w: labelWidth(it.el, it.name.length * CHAR_PX + 22) * z };
        // In the spacecraft mode a marker stands before the name.
        const mark = craftOnly ? 14 : 0;
        const hit = this.placed.some((o) => x - mark < o.x + o.w && x + box.w > o.x - mark && Math.abs(y - o.y) < lh);
        if ((hit || onMenu(x, y, box.w, lh)) && it.entry.id !== sel) show = false;
        else {
          this.placed.push(box);
          if (Math.abs(x - it.x) > 0.25 || Math.abs(y - it.y) > 0.25) {
            it.x = x;
            it.y = y;
            it.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
          }
        }
      }
      this.setVisible(it, show);
    }
  }
}
