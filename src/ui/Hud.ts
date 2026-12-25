import { strings } from '../i18n';
import { science } from '../core/Science';
import { CelestialBody } from '../bodies/CelestialBody';
import { KM_PER_AU } from '../config/astro';
import { au, lightTime } from './format';
import { Hint } from './Hint';
import { InfoPanel } from './InfoPanel';
import { Labels } from './Labels';
import { lessonsButton } from './lessons/lessons';
import { MainMenu } from './MainMenu';
import { TrueScale } from './stage';
import { SolarMenu } from './SolarMenu';
import { TimeControls } from './TimeControls';
import { Search } from './Search';
import { Layers, Toolbar, isTypingOrChord } from './Toolbar';
import type { ScaleMode } from '../core/scale';
import { tx } from '../i18n/core.ts';
import { closePops } from './popButton';
import { uiScale } from './UiScale';
import { ScalePathBar } from './ScalePathBar';
import { TargetFrame } from './TargetFrame';
import type { UiContext } from './context';

const READOUT_REFRESH_MS = 250;
const NOTICE_MS = 5000;
/** Must match the bottom-sheet breakpoint (vw-760) in hud.css; interface pixels. */
const MOBILE_MAX_WIDTH = 760;

/**
 * The overlay shell: brand, live distance readout, search, layers and
 * the menu on top; the left menu; time controls / navigation / scale
 * along the bottom, the info panel,
 * floating labels and the first-run hint. Elements arrive with a short
 * stagger once the opening shot is under way.
 */
export class Hud {
  readonly root: HTMLElement;
  readonly labels: Labels;
  /** Find anything in the view on screen; the other views add their own places. */
  readonly search: Search;
  private readonly readout: HTMLElement;
  private readonly path: ScalePathBar;
  private readonly hint = new Hint();
  beforeTour: () => void = () => undefined;
  private readonly notice: HTMLElement;
  private lastReadout = 0;
  private noticeTimer = 0;
  private freeNoticeShown = false;

  constructor(readonly ctx: UiContext) {
    const t = strings();
    const root = document.createElement('div');
    root.className = 'hud';

    // ---- Top ------------------------------------------------------------------
    const top = document.createElement('header');
    top.className = 'hud-top';
    const brand = document.createElement('h1');
    brand.className = 'brand';
    brand.textContent = t.app.title;
    brand.dataset.reveal = '';
    brand.style.setProperty('--i', '0');
    const right = document.createElement('div');
    right.className = 'top-right';
    this.readout = document.createElement('p');
    this.readout.className = 'readout';
    this.readout.dataset.reveal = '';
    this.readout.style.setProperty('--i', '1');
    this.readout.setAttribute('aria-live', 'off');
    this.labels = new Labels(ctx);
    const sys = ctx.system;
    // Orbit lines (Y) cover both frames: the ellipses, or the galactic trails while G is on.
    const setOrbits = (v: boolean) => {
      sys.showOrbits = v;
      ctx.galactic.showTrails = v;
    };
    // Spacecraft mode (its list in the left menu, U): everything at its true size and place, the craft
    // with their trails among the planets' orbits. Leaving it brings back what was on before.
    // Scale and overview together: the flight already ends at the distance of the new scale.
    const homeAt = (mode: ScaleMode) => {
      ctx.scaleTransition.set(mode);
      ctx.engine.rig.holdFraming = true;
      void ctx.scaleTransition.settled().then(() => (ctx.engine.rig.holdFraming = false));
      void ctx.nav.home();
    };
    let beforeCraft: { orbits: boolean; labels: boolean; belts: boolean; galaxy: boolean; scale: ScaleMode } | null = null;
    const setCraftMode = (v: boolean) => {
      if (!ctx.spacecraft || ctx.spacecraft.visible === v) return;
      ctx.spacecraft.visible = v;
      if (v) {
        beforeCraft = { orbits: sys.showOrbits, labels: this.labels.show, belts: sys.showBelts, galaxy: ctx.galactic.enabled, scale: ctx.scaleTransition.mode };
        if (ctx.galactic.enabled) ctx.galactic.enabled = false;
        setOrbits(true);
        sys.showBelts = false;
        this.labels.show = true;
        ctx.nav.wide = true;
        homeAt('real');
        this.showNotice(tx('Uzay araçları: gerçek ölçek, gerçek yerler. Listeden çıkınca önceki görünüme dönersin.'));
      } else if (beforeCraft) {
        setOrbits(beforeCraft.orbits);
        sys.showBelts = beforeCraft.belts;
        this.labels.show = beforeCraft.labels;
        ctx.nav.wide = false;
        if (beforeCraft.galaxy) ctx.galactic.enabled = true;
        homeAt(beforeCraft.scale);
        beforeCraft = null;
      }
      layers.sync();
    };
    ctx.trueScale = new TrueScale(ctx);
    const layers = new Layers({
      // In spacecraft mode the craft's paths go with the planets' lines.
      orbits: {
        get: () => sys.showOrbits,
        set: (v) => {
          setOrbits(v);
          if (ctx.spacecraft) ctx.spacecraft.showPaths = v || !ctx.spacecraft.visible;
        },
      },
      labels: { get: () => this.labels.show, set: (v) => (this.labels.show = v) },
      belts: { get: () => sys.showBelts, set: (v) => (sys.showBelts = v) },
      galaxy: { get: () => ctx.galactic.enabled, set: (v) => (ctx.galactic.enabled = v) },
      habitable: {
        get: () => science.habitableZones,
        set: (v) => {
          science.habitableZones = v;
          // Where the zone lies between the planets: only true distances say it.
          ctx.nav.wide = v;
          if (v) void ctx.trueScale?.hold('habitable').then(() => ctx.nav.home());
          else if (ctx.trueScale?.release('habitable')) void ctx.scaleTransition.settled().then(() => ctx.nav.home());
          if (v) this.showNotice(t.tools.habitableNotice);
        },
      },
    });
    ctx.galactic.onChange((on) => {
      layers.sync();
      if (on) this.showNotice(t.tools.galaxyNotice);
    });
    this.search = new Search(ctx);
    right.append(this.search.el, lessonsButton(), layers.el, new MainMenu(ctx).el);
    // The other views put their own "Katmanlar" in the same place.
    for (const el of ctx.viewLayers) layers.el.after(el);
    const id = document.createElement('div');
    id.className = 'hud-id';
    id.append(brand, this.readout);
    const rule = document.createElement('span');
    rule.className = 'hud-rule';
    rule.setAttribute('aria-hidden', 'true');
    top.append(id, rule, right);

    // ---- Bottom ------------------------------------------------------------------
    const bottom = document.createElement('div');
    bottom.className = 'hud-bottom';
    // Left column: the bodies (and spacecraft). Bottom band: time · scale path · view tools.
    const left = document.createElement('div');
    left.className = 'hud-left';
    const menu = new SolarMenu(ctx, setCraftMode);
    left.append(menu.el);
    ctx.nav.scaleMode = () => ctx.scaleTransition.mode;
    ctx.openCraft = (id) => void menu.openCraft(id);
    ctx.openRegion = (id) => void menu.openRegion(id);
    ctx.events = menu.events;
    // The tour starts from the headings: a list's own scene is put away first.
    this.beforeTour = () => menu.close();
    // Esc puts a list's scene away first, whatever has the focus.
    ctx.nav.beforeBack = () => menu.leaveScene();
    ctx.staged = [menu.orbiters, menu.flybys, menu.weather, menu.interiors, menu.frames, menu.deep, menu.sunLife, menu.sunsets, menu.dives, menu.events, { searchItems: () => [{ id: 'tour', name: tx('Açılış turu'), group: tx('Menü'), words: 'tour intro tanıtım tur', quiet: true, go: () => ctx.tour?.() }], currentId: null, currentTitle: null, open: () => false }];
    ctx.pin = (id, pin) => this.labels.pin(id, pin);
    ctx.nameOnly = (ids) => (this.labels.only = ids && new Set(ids));
    ctx.viewLift = (px) => {
      this.lift = px;
      this.updateViewShift(document.querySelector<HTMLElement>('.panel')?.dataset.open === 'true');
    };
    ctx.notice = (text) => this.showNotice(text);
    // The sandbox's bodies leave their real orbits: the craft have no place there.
    ctx.playground?.onChange(() => {
      if (ctx.playground?.active) menu.close();
    });
    window.addEventListener('keydown', (e) => {
      const other = ['mode-galaxy', 'mode-surface', 'mode-universe'].some((c) => document.body.classList.contains(c));
      if (other || isTypingOrChord(e)) return;
      if (e.code === 'KeyU') menu.toggleCraft();
      else if (e.code === 'KeyO' && !ctx.playground?.active) menu.toggleEvents();
      else if (e.code === 'KeyI' && !ctx.playground?.active) menu.toggle('orbiters');
      else if (e.code === 'KeyN' && !ctx.playground?.active) menu.toggle('flybys');
      else if (e.code === 'KeyL' && !ctx.playground?.active) menu.toggle('interiors');
      else if (e.code === 'KeyV' && !ctx.playground?.active) menu.toggle('weather');
      else if (e.code === 'KeyT' && !ctx.playground?.active) menu.toggle('frames');
      else if (e.code === 'KeyZ' && !ctx.playground?.active) menu.toggle('deep');
      else if (e.code === 'KeyX' && !ctx.playground?.active) menu.sunLife.toggle();
      else if (e.code === 'KeyC' && !ctx.playground?.active) menu.sunsets.toggle();
      else if (e.code === 'KeyQ' && !ctx.playground?.active) menu.dives.toggle();
    });
    this.path = new ScalePathBar((level) => ctx.views.navigateTo(level));
    this.path.el.dataset.reveal = '';
    this.path.el.style.setProperty('--i', '3');
    this.path.set('solar');
    bottom.append(new TimeControls(ctx).el, this.path.el, new Toolbar(ctx).el);
    // Capture phase: a focused field that keeps Esc for itself still stops the trip.
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') ctx.views.cancelRoute();
      },
      true,
    );

    const vignette = document.createElement('div');
    vignette.className = 'vignette';
    vignette.setAttribute('aria-hidden', 'true');
    document.body.append(vignette);
    new TargetFrame(ctx);
    root.append(top, left, bottom);

    this.notice = document.createElement('div');
    this.notice.className = 'notice';
    this.notice.setAttribute('role', 'status');

    const panel = new InfoPanel(ctx);
    ctx.showEvent = (card) => panel.showEvent(card);
    document.body.append(this.labels.el, root, panel.el, this.hint.el, this.notice);
    this.root = root;
    uiScale.fit();
    let mode = '';
    new MutationObserver(() => {
      const now = document.body.className.split(' ').filter((c) => c.startsWith('mode-')).join(' ');
      if (now === mode) return;
      mode = now;
      closePops();
      uiScale.fit();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    ctx.engine.onFrame(() => this.updateReadout());
    // Keep the focused body in the open part of the screen while the panel shows.
    ctx.selection.onSelect((e) => requestAnimationFrame(() => this.updateViewShift(!!e)));
    window.addEventListener('resize', () => this.updateViewShift(!!ctx.selection.selected));
    uiScale.onChange(() => requestAnimationFrame(() => this.updateViewShift(!!ctx.selection.selected)));
    // Free camera: the panel describes the body we just left, so close it,
    // and explain the new controls once per visit.
    ctx.engine.rig.onRelease(() => {
      ctx.selection.select(null);
      if (!this.freeNoticeShown && !ctx.spacecraft?.visible) {
        this.freeNoticeShown = true;
        this.showNotice(t.errors.freeCamera);
      }
    });
    ctx.quality.onChange((_level, reason) => {
      if (reason === 'auto') this.showNotice(t.errors.slow);
    });
  }

  /** Staggered entrance and the first-run hint. */
  reveal(): void {
    this.root.classList.add('is-ready');
    uiScale.fit();
    window.setTimeout(() => this.hint.show(), 1200);
  }

  private lift = 0;
  private updateViewShift(open: boolean): void {
    const panel = document.querySelector('.panel') as HTMLElement | null;
    if (!open || !panel) {
      this.ctx.engine.setViewShift(0, this.lift);
      return;
    }
    const sheet = uiScale.width <= MOBILE_MAX_WIDTH;
    // Window pixels: the panel's own size is in zoomed interface pixels.
    const box = panel.getBoundingClientRect();
    if (sheet) this.ctx.engine.setViewShift(0, box.height / 2 + this.lift);
    else this.ctx.engine.setViewShift((box.width + 16 * uiScale.zoom) / 2, this.lift);
  }

  showNotice(text: string): void {
    this.notice.textContent = text;
    this.notice.dataset.visible = 'true';
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => (this.notice.dataset.visible = 'false'), NOTICE_MS);
  }

  /** "Güneş'e 5,31 AU · ışıkla 44 dk 10 sn" for the focused body (real distance). */
  private updateReadout(): void {
    const now = performance.now();
    if (now - this.lastReadout < READOUT_REFRESH_MS) return;
    this.lastReadout = now;
    const r = strings().readout;
    const focus = this.ctx.engine.rig.focusTarget;
    const entry = this.ctx.system.focusables.find((f) => f.body === focus);
    let text = '';
    if (entry && focus instanceof CelestialBody) {
      const d = focus.heliocentricDistanceKm;
      text = `<b>${entry.name}</b>${r.toSun} ${au(d / KM_PER_AU)} · ${r.byLight} ${lightTime(d)}`;
    } else if (entry) {
      text = `<b>${r.focus}</b>${entry.name}`;
    } else if (!focus) {
      // The keys are long: they go in the tooltip (and the notice), not cut off on the line.
      text = `<b>${r.free}</b>`;
    }
    const tip = !focus && !entry ? (this.ctx.engine.rig.mapMode ? r.mapKeys : r.freeKeys) : '';
    if (this.readout.title !== tip) this.readout.title = tip;
    if (this.readout.innerHTML !== text) this.readout.innerHTML = text;
  }
}
