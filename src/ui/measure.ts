import { type PerspectiveCamera, Vector3 } from 'three';
import { between, LY_PER_PC } from '../physics/formulas';
import { tx } from '../i18n/core.ts';
import { au, km, lightTime, num, sig } from './format';

/** One end of a measurement. */
export interface End {
  id: string;
  name: string;
  /** Where it is drawn now, in the camera's scene. */
  at(out: Vector3): Vector3;
  /** Where it truly is, in the unit of the view (kept apart: the Solar System's scene is not to scale). */
  real(out: Vector3): Vector3;
  /** Error of its distance, same unit. */
  error?: number;
}

export interface MeasureView {
  camera: PerspectiveCamera;
  /** Element that holds the card: its [data-measure] row is filled in. */
  card: HTMLElement;
  unit: 'km' | 'pc' | 'Mpc';
  /** Whom the angle is seen by (default: the origin, the Sun). */
  eye?: (out: Vector3) => Vector3;
  eyeName: string;
  active(): boolean;
}

const KM_PER_LY = 9.460_730_472_58e12;
const KM_PER_AU = 149_597_870.7;
/** Beyond this the universe grows while the light travels (Mpc). */
const EXPANDS = 100;

const NS = 'http://www.w3.org/2000/svg';

/**
 * "Buradan ölç" in the card's Bilimsel tab: press it, pick a second thing in any way (its label, the
 * thing itself, the menu, the search), and the same card says how far apart they are, at what angle
 * and how long light takes. The line between them lives as long as the card.
 */
export class Measure {
  private from: End | null = null;
  private to: End | null = null;
  private armed = false;
  private readonly svg = document.createElementNS(NS, 'svg');
  private readonly line = document.createElementNS(NS, 'line');
  private readonly tag = document.createElement('div');
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private lastText = 0;

  constructor(private readonly view: MeasureView) {
    this.svg.setAttribute('class', 'measure-line');
    this.svg.setAttribute('aria-hidden', 'true');
    this.svg.append(this.line);
    this.tag.className = 'measure-tag';
    this.tag.setAttribute('aria-hidden', 'true');
    this.hide();
    document.body.append(this.svg, this.tag);
    view.card.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-measure-from]')) this.arm(true);
      else if (t.closest('[data-measure-stop]')) this.arm(false);
      else if (t.closest('[data-measure-clear]')) this.arm(false);
    });
  }

  /** The thing the card is about now (null: none). A card drawn again keeps its measurement. */
  subject(end: End | null): void {
    if (end?.id !== this.from?.id || !end) {
      this.to = null;
      this.armed = false;
      this.hide();
    }
    this.from = end;
    this.render();
  }

  /** A thing was picked: true when it was the second end (the view then stays where it is). */
  take(end: End | null): boolean {
    if (!this.armed || !this.from || !end) return false;
    this.armed = false;
    this.to = end.id === this.from.id ? null : end;
    this.render();
    return true;
  }

  private arm(on: boolean): void {
    this.armed = on;
    this.to = null;
    this.hide();
    this.render();
  }

  private hide(): void {
    this.svg.style.display = 'none';
    this.tag.hidden = true;
  }

  private render(): void {
    const el = this.view.card.querySelector<HTMLElement>('[data-measure]');
    document.body.classList.toggle('measuring', this.armed);
    if (!el || !this.from) return;
    el.replaceChildren();
    const button = (label: string, key: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sci-btn';
      b.textContent = label;
      b.setAttribute(key, '');
      el.append(b);
    };
    const line = (text: string, live = false) => {
      const p = document.createElement('p');
      p.textContent = text;
      if (live) p.setAttribute('role', 'status');
      el.append(p);
    };
    if (this.armed) {
      line(tx`${this.from.name} seçildi. Şimdi ikinci cisme dokunun; menüden de seçebilirsiniz.`, true);
      button(tx('Vazgeç'), 'data-measure-stop');
    } else if (this.to) {
      const r = this.result();
      const dl = document.createElement('dl');
      dl.className = 'sci';
      dl.setAttribute('role', 'status');
      for (const [k, v] of r) {
        const d = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = k;
        const dd = document.createElement('dd');
        dd.textContent = v;
        d.append(dt, dd);
        dl.append(d);
      }
      line(`${this.from.name} → ${this.to.name}`);
      el.append(dl);
      button(tx('Yeniden ölç'), 'data-measure-from');
      button(tx('Sil'), 'data-measure-clear');
    } else button(tx('Buradan ölç'), 'data-measure-from');
  }

  private distance(): { d: number; angle: number; error?: number } {
    const [from, to] = [this.from!, this.to!];
    const a = from.real(new Vector3()).toArray();
    const b = to.real(new Vector3()).toArray();
    const eye = (this.view.eye?.(new Vector3()) ?? new Vector3()).toArray();
    const m = between(a, b, eye);
    let error: number | undefined;
    if (from.error && to.error && m.distance > 0) {
      // Both errors lie along the line of sight: d² = r₁² + r₂² − 2 r₁ r₂ cos θ.
      const [r1, r2] = [Math.hypot(...a), Math.hypot(...b)];
      const c = Math.cos((m.angleDeg * Math.PI) / 180);
      error = Math.hypot(((r1 - r2 * c) / m.distance) * from.error, ((r2 - r1 * c) / m.distance) * to.error);
    }
    return { d: m.distance, angle: m.angleDeg, error };
  }

  private result(): [string, string][] {
    const { d, angle, error } = this.distance();
    const out: [string, string][] = [[tx('Aralarındaki uzaklık'), this.text(d, error)]];
    const atEye = [this.from!, this.to!].some((x) => x.real(new Vector3()).distanceTo(this.view.eye?.(new Vector3()) ?? new Vector3()) < 1e-12);
    if (!atEye) out.push([tx`Gökyüzündeki açı (${this.view.eyeName})`, angle >= 1 ? `${num(angle, 1)}°` : angle >= 1 / 60 ? `${num(angle * 60, 1)}′` : `${sig(angle * 3600, 3)}″`]);
    if (this.view.unit === 'Mpc' && d > EXPANDS) out.push([tx('Işık'), tx('Evren genişlediği için ışığın yolu bu uzaklıktan farklı sürer')]);
    else out.push([tx('Işığın bu yolda geçirdiği süre'), this.light(d)]);
    return out;
  }

  private text(d: number, error?: number): string {
    if (this.view.unit === 'km') return d > 2e7 ? `${au(d / KM_PER_AU)} · ${km(d)}` : km(d);
    const pc = this.view.unit === 'Mpc' ? d * 1e6 : d;
    const e = error === undefined ? undefined : this.view.unit === 'Mpc' ? error * 1e6 : error;
    if (pc < 0.05) return `${au(pc * 206_264.806)} · ${km(pc * 3.085_677_581e13)}`;
    const ly = pc * LY_PER_PC;
    const [k, words] = ly >= 1e9 ? [1e9, (v: string) => tx`${v} milyar ışık yılı`] : ly >= 1e6 ? [1e6, (v: string) => tx`${v} milyon ışık yılı`] : [1, (v: string) => tx`${v} ışık yılı`];
    const v = ly / k;
    const shown = e === undefined ? sig(v, 3) : `${sig(v, 3)} ± ${sig((e * LY_PER_PC) / k, 2)}`;
    const [pk, unit] = pc >= 1e6 ? [1e6, 'Mpc'] : pc >= 1e4 ? [1e3, 'kpc'] : [1, 'pc'];
    return `${words(shown)} · ${sig(pc / pk, 3)} ${unit}`;
  }

  private light(d: number): string {
    const kms = this.view.unit === 'km' ? d : d * (this.view.unit === 'Mpc' ? 1e6 : 1) * LY_PER_PC * KM_PER_LY;
    const years = kms / KM_PER_LY;
    if (years < 0.05) return lightTime(kms);
    if (years < 2) return tx`${num(years * 365.25, 0)} gün`;
    return years >= 1e9 ? tx`${sig(years / 1e9, 3)} milyar yıl` : years >= 1e6 ? tx`${sig(years / 1e6, 3)} milyon yıl` : tx`${sig(years, 3)} yıl`;
  }

  /** Every frame: the line on the screen, cut where it passes behind the camera. */
  update(): void {
    if (!this.from || !this.to || !this.view.active()) return void (this.svg.style.display !== 'none' && this.hide());
    const cam = this.view.camera;
    const a = this.from.at(this.a).applyMatrix4(cam.matrixWorldInverse);
    const b = this.to.at(this.b).applyMatrix4(cam.matrixWorldInverse);
    const near = -Math.max(cam.near, 1e-12);
    if (a.z > near && b.z > near) return this.hide();
    if (a.z > near) a.lerp(b, (near - a.z) / (b.z - a.z));
    else if (b.z > near) b.lerp(a, (near - b.z) / (a.z - b.z));
    a.applyMatrix4(cam.projectionMatrix);
    b.applyMatrix4(cam.projectionMatrix);
    const [w, h] = [window.innerWidth, window.innerHeight];
    const seg = clip([(a.x * 0.5 + 0.5) * w, (-a.y * 0.5 + 0.5) * h], [(b.x * 0.5 + 0.5) * w, (-b.y * 0.5 + 0.5) * h], w, h);
    if (!seg) return this.hide();
    this.svg.style.display = '';
    const [p, q] = seg;
    this.line.setAttribute('x1', p[0].toFixed(1));
    this.line.setAttribute('y1', p[1].toFixed(1));
    this.line.setAttribute('x2', q[0].toFixed(1));
    this.line.setAttribute('y2', q[1].toFixed(1));
    this.tag.hidden = Math.hypot(q[0] - p[0], q[1] - p[1]) < 60;
    this.tag.style.transform = `translate3d(${((p[0] + q[0]) / 2).toFixed(1)}px, ${((p[1] + q[1]) / 2).toFixed(1)}px, 0)`;
    // Planets move: the numbers follow twice a second.
    const now = performance.now();
    if (now - this.lastText > 500) {
      this.lastText = now;
      this.tag.textContent = this.text(this.distance().d).split(' · ')[0];
      const dd = this.view.card.querySelectorAll('[data-measure] dd');
      this.result().forEach(([, v], i) => dd[i] && dd[i].textContent !== v && (dd[i].textContent = v));
    }
  }
}

/** The part of a segment inside the window (Liang–Barsky). */
function clip(p: [number, number], q: [number, number], w: number, h: number): [[number, number], [number, number]] | null {
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  let [t0, t1] = [0, 1];
  for (const [d, r] of [[-dx, p[0]], [dx, w - p[0]], [-dy, p[1]], [dy, h - p[1]]]) {
    if (d === 0) {
      if (r < 0) return null;
    } else if (d < 0) t0 = Math.max(t0, r / d);
    else t1 = Math.min(t1, r / d);
  }
  return t0 >= t1 ? null : [[p[0] + dx * t0, p[1] + dy * t0], [p[0] + dx * t1, p[1] + dy * t1]];
}
