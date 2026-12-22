import './scene.css';
import { Vector3 } from 'three';
import { icon } from '../ui/icons';
import { Stage } from '../ui/darkmatter/render/Stage';
import { Galaxies } from './render/Galaxies';
import { HaloVolume } from './render/HaloVolume';
import { XRayLens } from './render/XRayLens';
import { mainQuality } from '../ui/darkmatter/gate';
import { Streams } from './render/Streams';
import { LgCompute } from './compute';
import { Panel } from './stops/Panel';
import { STOPS } from './stops/index';
import { TimeMode } from './TimeMode';
import { SMALL_SCALE } from './stops/smallScale';
import { tx, locale } from '../i18n/core.ts';

export type StopId = 'timing' | 'dwarfs' | 'leo1' | 'sgr' | 'lmcwake' | 'm31future';
export type LayerLabel = 'gözlem' | 'simülasyon';

/** Per-frame hook of a scene part: dt and time (s). */
export type SceneUpdate = (dt: number, t: number) => void;

/**
 * The Local Group as its own full-screen scene (kpc, Galactocentric, Milky Way centre at the origin)
 * on the dark-matter Stage engine. Entered from the universe map; Esc or "Evrene dön" leaves.
 */
export class LocalGroupScene {
  stage: Stage | null = null;
  galaxies: Galaxies | null = null;
  root: HTMLElement | null = null;
  /** Told after the scene closed (the map stays at the Local Group). */
  onClose: (() => void) | null = null;
  /** Side panel host (evidence stops) and overlay host (labels, lens ring). */
  panel: HTMLElement | null = null;
  overlay: HTMLElement | null = null;
  private labelEls: { el: HTMLElement; pos: Vector3 }[] = [];
  private readonly parts = new Set<{ dispose(): void }>();
  private readonly v = new Vector3();
  halos: HaloVolume | null = null;
  streams: Streams | null = null;
  /** Live calculations (worker); created with the scene, terminated when it closes. */
  compute!: LgCompute;
  panelCtl: Panel | null = null;
  time: TimeMode | null = null;
  lens: XRayLens | null = null;
  /** Extra keys (KeyboardEvent.code → action) registered by scene parts. */
  readonly keys = new Map<string, () => void>();

  get isOpen(): boolean {
    return this.root !== null;
  }

  async open(opts: { stop?: StopId; mode?: 'now' | 'time' } = {}): Promise<void> {
    if (!this.root) await this.mount();
    if (opts.stop) this.panelCtl?.show(opts.stop);
  }

  /** A temporary label on a scene point (highlighted or plain); returns its remover. */
  addLabel(name: string, pos: Vector3, hl = false): () => void {
    if (!this.overlay) return () => {};
    const el = document.createElement('span');
    el.className = 'lg-label';
    el.textContent = name;
    if (hl) el.dataset.hl = 'true';
    this.overlay.appendChild(el);
    const entry = { el, pos: pos.clone() };
    this.labelEls.push(entry);
    return () => {
      el.remove();
      this.labelEls = this.labelEls.filter((x) => x !== entry);
    };
  }

  /** Registers something to dispose when the scene closes. */
  own<T extends { dispose(): void }>(part: T): T {
    this.parts.add(part);
    return part;
  }

  setLayerLabel(l: LayerLabel): void {
    const el = this.root?.querySelector<HTMLElement>('[data-lg-layer]');
    if (!el) return;
    el.textContent = l === 'gözlem' ? tx('Gözlem') : tx('Simülasyon');
    el.dataset.kind = l === 'gözlem' ? 'obs' : 'sim';
  }

  close(): void {
    if (!this.root) return;
    // Newest first: the panel lets go of the streams before they are freed.
    for (const p of [...this.parts].reverse()) p.dispose();
    this.parts.clear();
    this.keys.clear();
    this.halos = null;
    this.streams = null;
    this.panelCtl = null;
    this.time = null;
    this.lens = null;
    this.galaxies?.dispose();
    this.galaxies = null;
    this.stage?.dispose();
    this.stage = null;
    this.root.remove();
    this.root = null;
    this.panel = null;
    this.overlay = null;
    this.labelEls = [];
    document.removeEventListener('keydown', this.onKey, true);
    this.onClose?.();
  }

  private async mount(): Promise<void> {
    const root = document.createElement('section');
    root.className = 'lg-scene';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', tx('Yerel Grup: karanlık maddenin dinamik kanıtları'));
    root.innerHTML = tx`
      <div class="lg-stage"></div>
      <div class="lg-overlay" aria-hidden="true"></div>
      <header class="lg-top">
        <p class="lg-title">Yerel Grup</p>
        <span class="lg-layer" data-lg-layer data-kind="obs">Gözlem</span>
        <span class="lg-size" data-lg-size hidden></span>
        <span class="hud-rule" aria-hidden="true"></span>
        <div class="lg-tools"></div>
        <button type="button" class="pill" data-lg-close>${icon('close')}<span>Evrene dön</span></button>
      </header>
      <aside class="lg-panel" aria-live="polite"></aside>
      <p class="lg-status" hidden></p>`;
    document.body.appendChild(root);
    this.root = root;
    this.panel = root.querySelector('.lg-panel');
    this.overlay = root.querySelector('.lg-overlay');
    root.querySelector('[data-lg-close]')!.addEventListener('click', () => this.close());
    document.addEventListener('keydown', this.onKey, true);

    const stage = new Stage(root.querySelector('.lg-stage')!, { fov: 40 });
    stage.camera.near = 0.1;
    stage.camera.far = 8000;
    stage.camera.updateProjectionMatrix();
    stage.camera.position.set(-180, -260, 140);
    stage.camera.up.set(0, 0, 1);
    stage.controls.target.set(0, 0, 0);
    stage.controls.minDistance = 15;
    stage.controls.maxDistance = 2600;
    this.stage = stage;

    const galaxies = new Galaxies();
    stage.scene.add(galaxies.group);
    this.galaxies = galaxies;
    for (const t of galaxies.labels) {
      const el = document.createElement('span');
      el.className = 'lg-label';
      el.textContent = t.name;
      if (t.id === 'mw') el.dataset.keep = 'true';
      this.overlay!.appendChild(el);
      this.labelEls.push({ el, pos: t.pos });
    }
    const halos = this.own(new HaloVolume(mainQuality()));
    stage.scene.add(halos.group);
    this.halos = halos;
    const lens = this.own(new XRayLens(stage, this.overlay!, halos, galaxies));
    this.lens = lens;
    const lensBtn = this.tool(tx('Röntgen'), tx('Röntgen merceği: yalnız karanlık madde (X)'), () => lens.toggle());
    lens.onToggle = (on) => lensBtn.setAttribute('aria-pressed', String(on));
    this.keys.set('KeyX', () => lens.toggle());

    const streams = this.own(new Streams());
    stage.scene.add(streams.group);
    this.streams = streams;
    this.compute = this.own(new LgCompute());
    const panel = this.own(new Panel(this, this.panel!));
    this.panelCtl = panel;
    const menu = document.createElement('div');
    menu.className = 'lg-menu';
    menu.innerHTML = tx`<button type="button" class="pill" aria-haspopup="true" aria-expanded="false" title="Kanıt durakları">Kanıtlar</button>
      <div class="lg-menu-pop" role="group" aria-label="Kanıt durakları" hidden>${STOPS.map((st, i) => `<button type="button" class="ul-row" data-stop="${st.id}"><span class="ev-n">${i + 1}</span>${st.title}</button>`).join('')}<button type="button" class="ul-row" data-card="small"><span class="ev-n">?</span>${SMALL_SCALE.title}</button></div>`;
    const menuBtn = menu.querySelector('button')!;
    const pop = menu.querySelector<HTMLElement>('.lg-menu-pop')!;
    const setMenu = (o: boolean) => {
      pop.hidden = !o;
      menuBtn.setAttribute('aria-expanded', String(o));
    };
    menuBtn.addEventListener('click', () => setMenu(pop.hidden));
    for (const b of pop.querySelectorAll<HTMLButtonElement>('[data-stop]'))
      b.addEventListener('click', () => {
        setMenu(false);
        panel.show(b.dataset.stop as StopId);
      });
    pop.querySelector('[data-card]')!.addEventListener('click', () => {
      setMenu(false);
      panel.showCard(SMALL_SCALE.title, SMALL_SCALE.html);
    });
    this.root!.querySelector('.lg-tools')!.prepend(menu);
    this.time = this.own(new TimeMode(this));

    stage.onUpdate(() => {
      this.frameBesidePanel();
      this.noteSize(galaxies.enlarge(stage.camera.position.distanceTo(stage.controls.target)));
      galaxies.update(stage.camera, stage.renderer.getContext().drawingBufferHeight);
      this.placeLabels();
    });
    stage.start();
    const [g, st] = await Promise.allSettled([galaxies.load(), streams.load()]);
    if (g.status === 'rejected') this.status(tx('Galaksi fotoğrafları yüklenemedi.'));
    else if (st.status === 'rejected') this.status(tx('Akıntı verisi yüklenemedi.'));
  }

  private shownSize = '';

  /** Says when the galaxies are drawn larger than they are. */
  private noteSize(k: number): void {
    const text = k > 1.05 ? tx`Galaksiler ${k.toLocaleString(locale, { maximumFractionDigits: 1 })} kat büyük çizildi` : '';
    if (text === this.shownSize) return;
    this.shownSize = text;
    const el = this.root?.querySelector<HTMLElement>('[data-lg-size]');
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  /** Observation layer on/off (the simulation layer replaces it). */
  setObservationVisible(on: boolean): void {
    if (this.halos) this.halos.group.visible = on;
    if (this.streams) this.streams.group.visible = on;
    this.galaxies?.setPhotosVisible(on);
    for (const l of this.labelEls) l.el.hidden = !on && !l.el.dataset.keep;
    this.lens?.toggle(false);
  }

  /** Adds a toggle/action button to the top bar. */
  tool(label: string, title: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill';
    b.title = title;
    b.textContent = label;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', fn);
    this.root!.querySelector('.lg-tools')!.appendChild(b);
    return b;
  }

  /** A line in the middle of the screen (errors, loading); empty hides it. */
  status(text: string): void {
    const el = this.root?.querySelector<HTMLElement>('.lg-status');
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  /** Projects a scene point to CSS pixels; null when behind the camera. */
  toScreen(p: Vector3): [number, number] | null {
    const s = this.stage;
    if (!s || !this.root) return null;
    this.v.copy(p).project(s.camera);
    if (this.v.z > 1) return null;
    const r = this.root.getBoundingClientRect();
    return [((this.v.x + 1) / 2) * r.width, ((1 - this.v.y) / 2) * r.height];
  }

  private viewShift = -1;

  /** With the side panel open on a wide screen, shift the frustum so the subject sits in the free part. */
  private frameBesidePanel(): void {
    const s = this.stage;
    if (!s || !this.root || !this.panel) return;
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    const open = this.panel.dataset.open === 'true' && W > 760;
    const shift = open ? Math.round(this.panel.offsetWidth / 2) : 0;
    if (shift === this.viewShift && s.camera.view?.fullWidth === W) return;
    this.viewShift = shift;
    if (shift) s.camera.setViewOffset(W, H, shift, 0, W, H);
    else s.camera.clearViewOffset();
  }

  private placeLabels(): void {
    for (const l of this.labelEls) {
      const p = this.toScreen(l.pos);
      l.el.style.opacity = p ? '1' : '0';
      if (p) l.el.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
    }
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.root) return;
    // The scene covers the map: keys must not reach its shortcuts (Tab still moves focus).
    if (e.key !== 'Tab') e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    const fn = this.keys.get(e.code);
    if (fn && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      fn();
    }
  };
}
