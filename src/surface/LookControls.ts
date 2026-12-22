import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { altAz, fromAltAz, type Vec3 } from './astro';
import { PROJ_MAX_FOV, PROJ_MODE, projScale, projUniforms, pxPerRadCentre, unprojectNdc, type Projection } from './projection';

/**
 * Looking around from one spot: drag to turn (the sky stays under the cursor), wheel to zoom
 * towards the cursor (field of view 0.25° up to 120°–220° by projection), arrow keys to turn, + / − to zoom. The camera
 * never moves; only its direction and field of view change.
 */
export class LookControls {
  az = 180;
  alt = 25;
  fov = 70;
  enabled = false;
  /** A drag moved more than a few pixels (the click that ends it is not a pick). */
  dragged = false;
  /** Screen "up": the zenith (alt-az mount) or the celestial pole (equatorial mount, no field rotation). */
  readonly up = new Vector3(0, 1, 0);
  private lastWheel = 0;
  private down: { x: number; y: number; az: number; alt: number } | null = null;
  private target: { az: number; alt: number; fov: number; rate: number } | null = null;
  private readonly onInteract = new Set<() => void>();

  static readonly MIN_FOV = 0.25;
  /** How the sky is laid on the screen (sets the widest field of view). */
  projection: Projection = 'stereographic';

  get maxFov(): number {
    return PROJ_MAX_FOV[this.projection];
  }

  setProjection(p: Projection): void {
    this.projection = p;
    projUniforms.uProjMode.value = PROJ_MODE[p];
    this.setFov(this.fov);
    if (this.target) this.target.fov = Math.min(this.target.fov, this.maxFov);
    this.apply();
  }

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly el: HTMLElement,
  ) {
    el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKey);
  }

  /** The user turned or zoomed (cancels tracking). */
  onUserInput(fn: () => void): () => void {
    this.onInteract.add(fn);
    return () => this.onInteract.delete(fn);
  }

  private notify(): void {
    this.target = null;
    this.onInteract.forEach((f) => f());
  }

  /** Radians per CSS pixel at the current field of view. */
  get radPerPx(): number {
    return 1 / pxPerRadCentre(this.projection, this.fov, Math.max(1, this.el.clientHeight));
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.enabled || e.button !== 0) return;
    this.down = { x: e.clientX, y: e.clientY, az: this.az, alt: this.alt };
    this.dragged = false;
  };

  private onMove = (e: PointerEvent): void => {
    const d = this.down;
    if (!d || !this.enabled) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!this.dragged && Math.hypot(dx, dy) < 4) return;
    if (!this.dragged) this.notify();
    this.dragged = true;
    const k = MathUtils.radToDeg(this.radPerPx);
    // Azimuth changes faster near the zenith for the same screen distance.
    const stretch = 1 / Math.max(0.2, Math.cos(MathUtils.degToRad(this.alt)));
    this.az = (((d.az - dx * k * stretch) % 360) + 360) % 360;
    this.alt = MathUtils.clamp(d.alt + dy * k, -89.9, 89.9);
  };

  private onUp = (): void => {
    this.down = null;
  };

  /** View-frame direction under a CSS pixel. */
  dirAt(x: number, y: number, out = new Vector3()): Vector3 {
    const r = this.el.getBoundingClientRect();
    const ndcX = ((x - r.left) / r.width) * 2 - 1;
    const ndcY = -((y - r.top) / r.height) * 2 + 1;
    this.camera.updateMatrixWorld();
    return unprojectNdc(this.projection, this.camera, ndcX, ndcY, out);
  }

  private onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.notify();
    this.lastWheel = performance.now();
    const before = this.dirAt(e.clientX, e.clientY);
    const f = Math.pow(1.0015, e.deltaY * (e.deltaMode === 1 ? 33 : 1));
    this.setFov(this.fov * f);
    this.apply();
    const after = this.dirAt(e.clientX, e.clientY);
    // Keep the point under the cursor where it was.
    const a = altAz([before.x, before.y, before.z]);
    const b = altAz([after.x, after.y, after.z]);
    let dAz = a.az - b.az;
    if (dAz > 180) dAz -= 360;
    if (dAz < -180) dAz += 360;
    this.az = (((this.az + dAz) % 360) + 360) % 360;
    this.alt = MathUtils.clamp(this.alt + (a.alt - b.alt), -89.9, 89.9);
  };

  private onKey = (e: KeyboardEvent): void => {
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const step = this.fov * 0.08;
    if (e.key === 'ArrowLeft') this.az = (this.az - step + 360) % 360;
    else if (e.key === 'ArrowRight') this.az = (this.az + step) % 360;
    else if (e.key === 'ArrowUp') this.alt = Math.min(89.9, this.alt + step);
    else if (e.key === 'ArrowDown') this.alt = Math.max(-89.9, this.alt - step);
    else if (e.key === '+' || e.key === '=') this.setFov(this.fov / 1.25);
    else if (e.key === '-') this.setFov(this.fov * 1.25);
    else return;
    e.preventDefault();
    this.notify();
  };

  /** Where the view is heading: the glide's end, or where it is now. */
  get goal(): { az: number; alt: number } {
    return this.target ?? { az: this.az, alt: this.alt };
  }

  /** The user is turning or zooming right now. */
  get interacting(): boolean {
    return !!this.down || performance.now() - this.lastWheel < 250;
  }

  setFov(f: number): void {
    this.fov = MathUtils.clamp(f, LookControls.MIN_FOV, this.maxFov);
  }

  /** Glide to a direction (and optionally a field of view). */
  lookAt(dir: Vec3, fov?: number, rate = 5): void {
    const { alt, az } = altAz(dir);
    this.target = { az, alt, fov: fov ?? this.fov, rate };
  }

  /** Follow a moving direction: keep a running glide (and its zoom) aimed at it, or point at it. */
  retarget(dir: Vec3): void {
    if (!this.target) return this.snap(dir);
    const { alt, az } = altAz(dir);
    this.target.az = az;
    this.target.alt = alt;
  }

  /** Point at a direction at once (tracking). */
  snap(dir: Vec3): void {
    const { alt, az } = altAz(dir);
    this.az = az;
    this.alt = MathUtils.clamp(alt, -89.9, 89.9);
  }

  update(dt: number): void {
    const t = this.target;
    if (t) {
      const k = 1 - Math.exp(-dt * t.rate);
      let dAz = t.az - this.az;
      if (dAz > 180) dAz -= 360;
      if (dAz < -180) dAz += 360;
      this.az = (((this.az + dAz * k) % 360) + 360) % 360;
      this.alt += (t.alt - this.alt) * k;
      this.fov *= Math.pow(t.fov / this.fov, k);
      if (Math.abs(dAz) < 0.01 && Math.abs(t.alt - this.alt) < 0.01 && Math.abs(Math.log(t.fov / this.fov)) < 0.002) this.target = null;
    }
    this.apply();
  }

  apply(): void {
    const c = this.camera;
    // The camera keeps a perspective matrix (perspective mode, three's own maths); the wider
    // projections draw through skyProject with their own scale.
    const camFov = Math.min(this.fov, 150);
    if (c.fov !== camFov) {
      c.fov = camFov;
      c.updateProjectionMatrix();
    }
    projUniforms.uProjK.value = projScale(this.projection, this.fov);
    projUniforms.uProjAspect.value = c.aspect;
    const d = fromAltAz(this.alt, this.az);
    c.position.set(0, 0, 0);
    // Looking straight along the mount's axis has no "up": fall back to the zenith / north.
    const dot = d[0] * this.up.x + d[1] * this.up.y + d[2] * this.up.z;
    if (Math.abs(dot) < 0.995) c.up.copy(this.up);
    else c.up.set(0, 1, 0);
    if (Math.abs(d[1]) > 0.995 && Math.abs(dot) >= 0.995) c.up.set(0, 0, -1);
    c.lookAt(d[0], d[1], d[2]);
    c.updateMatrixWorld();
  }
}
