import { WORLD_SITES } from '../surface/worlds';
import { strings } from '../i18n';
import { CelestialBody } from '../bodies/CelestialBody';
import type { FocusEntry } from '../bodies/SolarSystem';
import { Vector3 } from 'three';
import { KM_PER_AU } from '../config/astro';
import { equatorialToScene } from '../physics/frames';
import { fetchRecentImages, fetchRoverImages, fetchTargetImages, type LiveImage, type Rover } from '../spacecraft/LiveImages';
import { SKY_FOVS, fetchObservation, formatDec, formatRa, skyCutoutUrl, type Observation, type Telescope } from '../spacecraft/LiveObservation';
import { TIME_RATE_PRESETS, julianToDate } from '../core/Time';
import { buildInfo, solarFigures, type BodyInfo, type Comparison } from './bodyInfo';
import { au, km, lightTime } from './format';
import { icon } from './icons';
import { Measure, type End } from './measure';
import { sheetHtml, solarSheet } from './science';
import { Interiors } from './Interiors';
import { firstSentence, statsHtml, tabsHtml, wireTabs } from './cardTabs';
import { uiScale } from './UiScale';
import type { UiContext } from './context';
import type { EventCard } from './Events';
import { tx, locale } from '../i18n/core.ts';

/** True heliocentric position (km), whatever the scale on screen. */
function trueKm(e: FocusEntry, out: Vector3): Vector3 {
  const b = e.body as { trueHelioKm?: (out: Vector3) => Vector3 };
  return b.trueHelioKm ? b.trueHelioKm(out) : out.set(0, 0, 0);
}

/** Bars span ±3 decades (0.001× … 1000× Earth) on a log scale. */
const LOG_SPAN = 3;
const LIVE_REFRESH_MS = 250;
/** "Watch the passage" starts this many days before perihelion, as the tail grows. */
const PASSAGE_LEAD_DAYS = 30;
/** …and plays at a day per second, so the approach unfolds in about a minute. */
const PASSAGE_RATE_ID = 'dayPerSecond';

/** Live observation: refetched this often while on. */
const LIVE_POLL_MS = 60_000;
/** Rover raw images: the feeds update every few hours. */
const ROVER_POLL_MS = 10 * 60_000;

/** A list of real pictures shown one at a time. */
interface Gallery {
  items: LiveImage[] | null;
  state: 'loading' | 'ready' | 'error';
  index: number;
  /** What the list was fetched for (target position), to refetch when it changes. */
  key?: string;
}
const gallery = (): Gallery => ({ items: null, state: 'loading', index: 0 });
type ObsView = 'recent' | 'target' | 'sky';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function compareRow(c: Comparison): string {
  const lg = Math.max(-LOG_SPAN, Math.min(LOG_SPAN, Math.log10(c.ratio)));
  const width = (Math.abs(lg) / LOG_SPAN) * 50;
  const dir = lg >= 0 ? 'up' : 'down';
  const origin = dir === 'up' ? 'left center' : 'right center';
  return `
    <div class="compare-row">
      <span class="compare-label">${esc(c.label)}</span>
      <div class="compare-track" aria-hidden="true">
        <span class="compare-bar" data-dir="${dir}" style="width:${width.toFixed(2)}%;--origin:${origin}"></span>
      </div>
      <span class="compare-value">${esc(c.text)}</span>
    </div>`;
}

/**
 * Right-hand info panel. Slides in when something is
 * selected; switching bodies cross-fades the content with a short stagger
 * instead of re-sliding. Everything shown comes from bodyInfo (sourced data).
 */
export class InfoPanel {
  readonly el: HTMLElement;
  private readonly scroll: HTMLElement;
  private current: FocusEntry | null = null;
  private liveEl: HTMLElement | null = null;
  private lastLive = 0;
  /** Live observation of the shown telescope (Hubble, Webb), when switched on. */
  private info: BodyInfo | null = null;
  private obs: {
    telescope: Telescope;
    craftId: string;
    data: Observation | null;
    state: 'loading' | 'ready' | 'error';
    timer: number;
    token: number;
    fov: number;
    view: ObsView;
    recent: Gallery;
    target: Gallery;
  } | null = null;
  /** Newest raw frames of the shown Mars rover, when switched on. */
  private rov: { rover: Rover; gallery: Gallery; timer: number; token: number } | null = null;
  private obsEl: HTMLElement | null = null;
  private obsToken = 0;

  constructor(private readonly ctx: UiContext) {
    const p = strings().panel;
    const el = document.createElement('aside');
    el.className = 'panel';
    el.dataset.open = 'false';
    el.setAttribute('aria-label', p.label);
    el.innerHTML = `
      <button type="button" class="btn-icon panel-close" aria-label="${p.close}">${icon('close')}</button>
      <div class="panel-scroll"></div>`;
    this.scroll = el.querySelector('.panel-scroll') as HTMLElement;
    (el.querySelector('.panel-close') as HTMLElement).addEventListener('click', () => ctx.selection.select(null));
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const act = t.closest<HTMLElement>('[data-event-act]');
      if (act) return this.event?.act(act.dataset.eventAct as string);
      if (t.closest('[data-live-toggle]')) return this.toggleObservation();
      if (t.closest('[data-live-retry]')) return this.pollObservation();
      if (t.closest('[data-live-look]')) return this.lookAtTarget();
      if (t.closest('[data-rover-toggle]')) return this.toggleRover();
      const view = t.closest<HTMLElement>('[data-live-view]');
      if (view && this.obs) {
        this.obs.view = view.dataset.liveView as ObsView;
        return this.renderObservation();
      }
      const step = t.closest<HTMLElement>('[data-gallery-step]');
      if (step) return this.stepGallery(Number(step.dataset.galleryStep));
      if (t.closest('[data-gallery-retry]')) return this.retryGallery();
      const fov = t.closest<HTMLElement>('[data-live-fov]');
      if (fov && this.obs) {
        this.obs.fov = Number(fov.dataset.liveFov);
        return this.renderObservation();
      }
      const ground = t.closest<HTMLElement>('[data-surface]');
      if (ground) return ctx.views.goToSurface(ground.dataset.surface ? { world: ground.dataset.surface } : undefined);
      if (t.closest('[data-interior]') && this.current) return void ctx.staged?.some((l) => l.open(`in-${this.current!.id}`));
      const passage = t.closest('[data-passage]') as HTMLElement | null;
      if (passage && this.current) {
        const time = ctx.engine.time;
        time.setJd(Number(passage.dataset.passage) - Number(passage.dataset.lead ?? PASSAGE_LEAD_DAYS));
        const rate = TIME_RATE_PRESETS.find((r) => r.id === (passage.dataset.rate ?? PASSAGE_RATE_ID));
        if (rate) time.setRate(rate.daysPerSecond);
        if (time.paused) time.togglePause();
        // Fly one frame later: the comet must first update its activity at
        // the new date, or the framing would still be the bare nucleus.
        const entry = this.current;
        // How near it comes to what: true distances, until another body is chosen.
        void ctx.trueScale?.hold('passage').then(() => {
          const off = ctx.engine.onFrame(() => {
            off();
            void ctx.nav.flyTo(entry);
          });
        });
        return;
      }
      const b = (e.target as HTMLElement).closest('[data-fly]') as HTMLElement | null;
      if (!b) return;
      const entry = ctx.nav.entry(b.dataset.fly as string);
      if (entry) void ctx.nav.flyTo(entry);
    });
    wireTabs(this.scroll);
    this.el = el;

    ctx.selection.onSelect((e) => this.show(e));
    this.enableSheetDrag();
    const earth = ctx.nav.entry('earth');
    this.measure = new Measure({
      camera: ctx.engine.camera,
      card: this.scroll,
      unit: 'km',
      eye: earth ? (out) => trueKm(earth, out) : undefined,
      eyeName: tx('Dünya’dan'),
      active: () => ctx.engine.rig.active,
    });
    ctx.nav.intercept = (e) => this.measure.take(this.endOf(e));
    ctx.engine.onFrame(() => {
      this.updateLive();
      this.measure.update();
    });
  }

  private readonly measure: Measure;

  private endOf(e: FocusEntry): End | null {
    if (e.kind === 'region') return null;
    const { origin } = this.ctx.engine;
    return { id: e.id, name: e.name, at: (out) => origin.toRender(e.body.getAbsolutePosition(out), out), real: (out) => trueKm(e, out) };
  }

  /** What is happening stands in the place of its body's card. */
  private event: EventCard | null = null;

  showEvent(card: EventCard | null): void {
    if (!card && !this.event) return;
    this.event = card;
    const e = this.ctx.selection.selected;
    // Written again even when the same body stays selected.
    this.current = null;
    if (e && (card ? card.body === e.id : true)) this.show(e);
  }

  private show(e: FocusEntry | null): void {
    if (!e) {
      this.measure.subject(null);
      this.el.dataset.open = 'false';
      this.current = null;
      this.stopObservation();
      this.stopRover();
      return;
    }
    if (e.id === this.current?.id) return;
    this.ctx.trueScale?.release('passage');
    this.stopObservation();
    this.stopRover();
    const wasOpen = this.el.dataset.open === 'true';
    this.current = e;
    this.el.dataset.entering = String(!wasOpen);
    this.el.dataset.swapping = 'true';
    if (this.event?.body === e.id) this.renderEvent(this.event);
    else this.render(buildInfo(e, this.ctx.system));
    this.scroll.scrollTop = 0;
    this.el.dataset.open = 'true';
    // Force the "hidden" state to apply, then release it so the content
    // staggers in (on first open it rides in with the panel).
    void this.el.offsetWidth;
    requestAnimationFrame(() => (this.el.dataset.swapping = 'false'));
    if (!wasOpen) this.el.setAttribute('aria-hidden', 'false');
  }

  /**
   * Mobile bottom sheet: drag down from the top part to dismiss. Follows the
   * finger; a long or fast enough drag closes (velocity check so a flick
   * is enough), otherwise it springs back with the drawer curve.
   */
  private enableSheetDrag(): void {
    const DISMISS_PX = 90;
    const DISMISS_VELOCITY = 0.11; // px/ms
    const HANDLE_ZONE_PX = 120;
    let start: { y: number; t: number; id: number } | null = null;
    let dy = 0;
    const isSheet = () => uiScale.width <= 760;
    this.el.addEventListener('pointerdown', (e) => {
      if (!isSheet() || e.pointerType === 'mouse') return;
      const top = this.el.getBoundingClientRect().top;
      // Only from the header zone, and only when the content is scrolled to the top.
      if (e.clientY - top > HANDLE_ZONE_PX || this.scroll.scrollTop > 0) return;
      if ((e.target as HTMLElement).closest('button')) return;
      start = { y: e.clientY, t: performance.now(), id: e.pointerId };
      dy = 0;
    });
    this.el.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      dy = Math.max(0, e.clientY - start.y);
      if (dy > 4) {
        this.el.dataset.dragging = 'true';
        this.el.setPointerCapture(e.pointerId);
        this.el.style.transform = `translateY(${dy / uiScale.zoom}px)`;
      }
    });
    const end = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const v = dy / Math.max(performance.now() - start.t, 1);
      start = null;
      this.el.dataset.dragging = 'false';
      this.el.style.transform = '';
      if (dy > DISMISS_PX || v > DISMISS_VELOCITY) this.ctx.selection.select(null);
    };
    this.el.addEventListener('pointerup', end);
    this.el.addEventListener('pointercancel', end);
  }

  private renderEvent(card: EventCard): void {
    this.scroll.innerHTML = card.html;
    [...this.scroll.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(i)));
    this.el.setAttribute('aria-labelledby', 'panel-title');
    this.measure.subject(null);
    this.liveEl = this.obsEl = this.info = null;
    this.lastLive = 0;
    this.updateLive();
  }

  private render(info: BodyInfo): void {
    const p = strings().panel;
    const parts: string[] = [];
    // One sentence up front; the rest of the text is under "Hikâye".
    const [lead, restOfFirst] = firstSentence(info.text[0] ?? '');
    const story = [restOfFirst, ...info.text.slice(1)].filter(Boolean);
    const back = info.parent
      ? `<button type="button" class="panel-back" data-fly="${info.parent.id}" aria-label="${esc(p.backTo(info.parent.name))}">${icon('back')}${esc(info.parent.name)}</button>`
      : '';
    parts.push(`
      <header>
        ${back}
        <p class="panel-type">${esc(info.typeLabel)}</p>
        <h2 class="panel-title" id="panel-title"${info.name.split(/[\s-]/).some((w) => w.length > 12) ? ' data-long' : ''}>${esc(info.name)}</h2>
        ${info.subtitle ? `<p class="panel-sub">${esc(info.subtitle)}</p>` : ''}
        ${lead ? `<p class="ct-lead">${esc(lead)}</p>` : ''}
        <div class="panel-actions"><button type="button" class="pill" data-fly="${info.id}">${icon('target')}${p.flyTo}</button>${
          info.live
            ? `<button type="button" class="pill pill-live" data-live-toggle aria-pressed="false"><span class="live-dot" aria-hidden="true"></span>${p.live.button}</button>`
            : ''
        }${
          info.rover
            ? `<button type="button" class="pill pill-live" data-rover-toggle aria-pressed="false"><span class="live-dot" aria-hidden="true"></span>${p.images.roverButton}</button>`
            : ''
        }${
          info.perihelionJd !== null
            ? `<button type="button" class="pill" data-passage="${info.perihelionJd}"${info.passageLeadDays !== undefined ? ` data-lead="${info.passageLeadDays}" data-rate="hourPerSecond"` : ''} title="${esc(info.passageNote ?? p.watchPassageNote)}">${icon('now')}${p.watchPassage(julianToDate(info.perihelionJd).getUTCFullYear())}</button>`
            : ''
        }${
          info.id === 'earth'
            ? tx`<button type="button" class="pill" data-surface title="Dünya'nın yüzeyinden gökyüzü: yıldızlar, takımyıldızlar, Ay ve gezegenler">${icon('horizon')}Gökyüzüne bak</button>`
            : ''
        }${
          Interiors.has(info.id)
            ? `<button type="button" class="pill" data-interior title="${esc(tx('Katmanlarını gösteren kesit'))}">${icon('layers')}${esc(tx('İçini göster'))}</button>`
            : ''
        }${WORLD_SITES.filter((w) => w.world.toLowerCase() === info.id)
          .map((w) => `<button type="button" class="pill" data-surface="${w.id}" title="${esc(tx`Yüzeye in: ${w.region}, gerçek yükseklik verisiyle`)}">${icon('horizon')}${w.name}</button>`)
          .join('')}</div>
        ${info.perihelionJd !== null ? `<p class="panel-note">${esc(info.passageNote ?? p.watchPassageNote)}</p>` : ''}
      </header>`);
    if (info.live || info.rover) parts.push('<section class="live-obs" aria-live="polite" hidden></section>');
    const stats = info.stats.map((x) => [x.label, x.value] as const);
    const live = (key: string, d: string, t: string) =>
      `<div class="panel-live"><span class="k">${key}</span><span class="v" data-live="${d}"></span><span class="v2" data-live="${t}"></span></div>`;
    const summary = [
      statsHtml(stats.slice(0, 4), true),
      info.id !== 'sun' && !info.region ? live(p.toSun, 'd', 't') : '',
      info.craft || info.earthLive ? live(p.toEarth, 'e', 'et') : '',
      info.fact ? `<aside class="fact"><h3>${p.fact}</h3><p>${esc(info.fact)}</p></aside>` : '',
    ].join('');
    const compare =
      info.compare.length && info.id !== 'earth'
        ? `<section class="compare" aria-labelledby="cmp-title"><h3 id="cmp-title">${p.compare}</h3>${info.compare.map(compareRow).join('')}<p class="compare-note">${p.compareNote}</p></section>`
        : '';
    const moons = info.moons.length
      ? `<div class="ct-list">${info.moons.map((m) => `<button type="button" data-fly="${m.id}"><span>${esc(m.name)}</span>${icon('next')}</button>`).join('')}</div>`
      : '';
    const look = info.lookNote ? `<aside class="ct-look"><h3>${tx('Görüntü hakkında')}</h3><p>${esc(info.lookNote)}</p></aside>` : '';
    const prose = story.length || look ? `<div class="prose">${story.map((t) => `<p>${esc(t)}</p>`).join('')}</div>${look}` : '';
    parts.push(
      `<div class="ct">${tabsHtml([
        ['summary', summary],
        ['numbers', stats.length > 4 ? statsHtml(stats) : ''],
        ['moons', moons],
        ['compare', compare],
        ['story', prose],
        ['science', this.sciencePane()],
      ])}</div>`,
    );
    parts.push(`<p class="panel-src">${info.source ?? p.sources}</p>`);
    this.scroll.innerHTML = parts.join('');
    [...this.scroll.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(i)));
    this.el.setAttribute('aria-labelledby', 'panel-title');
    this.measure.subject(this.current && this.endOf(this.current));
    this.liveEl = this.scroll.querySelector('.panel-live');
    this.obsEl = this.scroll.querySelector('.live-obs');
    this.info = info;
    this.lastLive = 0;
    this.updateLive();
  }

  private sciencePane(): string {
    const e = this.current;
    if (!e || e.kind === 'region') return '';
    const figures = solarFigures(e);
    return sheetHtml(figures ? solarSheet(figures) : { rows: [], equations: [] });
  }

  // ---- Live observation (Hubble, Webb) -----------------------------------------------

  private toggleObservation(): void {
    if (this.obs) return this.stopObservation();
    const telescope = this.info?.live;
    const entry = this.current;
    if (!telescope || !entry) return;
    this.obs = {
      telescope,
      craftId: entry.id,
      data: null,
      state: 'loading',
      timer: window.setInterval(() => this.pollObservation(), LIVE_POLL_MS),
      token: ++this.obsToken,
      fov: SKY_FOVS[1],
      view: 'recent',
      recent: gallery(),
      target: gallery(),
    };
    this.scroll.querySelector('[data-live-toggle]')?.setAttribute('aria-pressed', 'true');
    this.renderObservation();
    this.pollObservation();
    this.loadRecent();
  }

  /** The telescope's newest public images: fetched once per switch-on. */
  private loadRecent(): void {
    const o = this.obs;
    if (!o) return;
    const token = o.token;
    o.recent = gallery();
    void fetchRecentImages(o.telescope).then((items) => {
      if (this.obs?.token !== token) return;
      o.recent = { items, state: items ? 'ready' : 'error', index: 0 };
      if (o.view === 'recent') this.renderGallery();
    });
  }

  /** Earlier public images of the current target, fetched when it is first shown or the pointing changes. */
  private loadTarget(): void {
    const o = this.obs;
    const d = o?.data;
    if (!o || !d) return;
    const key = `${d.raDeg.toFixed(3)},${d.decDeg.toFixed(3)}`;
    if (o.target.key === key && o.target.state !== 'error') return;
    const token = o.token;
    o.target = { ...gallery(), key };
    void fetchTargetImages(o.telescope, d.raDeg, d.decDeg).then((items) => {
      if (this.obs?.token !== token || o.target.key !== key) return;
      o.target = { items, state: items ? 'ready' : 'error', index: 0, key };
      if (o.view === 'target') this.renderGallery();
    });
  }

  // ---- Rover raw images (Curiosity, Perseverance) --------------------------------------

  private toggleRover(): void {
    if (this.rov) return this.stopRover();
    const rover = this.info?.rover;
    if (!rover) return;
    this.rov = { rover, gallery: gallery(), timer: window.setInterval(() => this.pollRover(), ROVER_POLL_MS), token: ++this.obsToken };
    this.scroll.querySelector('[data-rover-toggle]')?.setAttribute('aria-pressed', 'true');
    this.renderRover();
    this.pollRover();
  }

  private stopRover(): void {
    const r = this.rov;
    if (!r) return;
    window.clearInterval(r.timer);
    this.rov = null;
    this.scroll.querySelector('[data-rover-toggle]')?.setAttribute('aria-pressed', 'false');
    if (this.obsEl) this.obsEl.hidden = true;
  }

  private pollRover(): void {
    const r = this.rov;
    if (!r) return;
    const token = r.token;
    void fetchRoverImages(r.rover).then((items) => {
      if (this.rov?.token !== token) return;
      const g = r.gallery;
      if (!items) {
        if (!g.items) r.gallery = { items: null, state: 'error', index: 0 };
      } else {
        // Keep the shown frame when the list grows.
        const shown = g.items?.[g.index]?.src;
        const i = shown ? items.findIndex((x) => x.src === shown) : -1;
        if (g.items && i >= 0 && items[0].src === g.items[0].src) return;
        r.gallery = { items, state: 'ready', index: Math.max(0, i) };
      }
      this.renderRover();
    });
  }

  private renderRover(): void {
    const el = this.obsEl;
    const r = this.rov;
    if (!el || !r) return;
    const I = strings().panel.images;
    el.hidden = false;
    const items = r.gallery.items ?? [];
    const newest = items.reduce<LiveImage | null>((a, x) => (!a || +x.taken > +a.taken ? x : a), null);
    const head = newest
      ? `<p class="live-status" data-state="now"><span class="live-dot" aria-hidden="true"></span>${esc(I.sol(newest.sol ?? 0))} · ${esc(I.newest(this.ago(newest.taken)))}</p>`
      : '';
    el.innerHTML = `${head}<div class="live-gallery"></div><p class="panel-note">${I.roverNote}</p>`;
    this.renderGallery();
  }

  // ---- Picture viewer shared by telescopes and rovers ----------------------------------

  private activeGallery(): Gallery | null {
    if (this.rov) return this.rov.gallery;
    const o = this.obs;
    if (!o || o.view === 'sky') return null;
    return o.view === 'recent' ? o.recent : o.target;
  }

  private stepGallery(by: number): void {
    const g = this.activeGallery();
    if (!g?.items?.length) return;
    g.index = (g.index + by + g.items.length) % g.items.length;
    this.renderGallery();
  }

  private retryGallery(): void {
    if (this.rov) {
      this.rov.gallery = gallery();
      this.renderRover();
      return this.pollRover();
    }
    if (this.obs?.view === 'recent') this.loadRecent();
    else if (this.obs) this.obs.target.state = 'error'; // forces loadTarget to refetch
    this.renderObservation();
  }

  private ago(t: Date): string {
    const A = strings().panel.images.ago;
    const min = Math.max(0, Math.round((Date.now() - +t) / 60_000));
    if (min < 90) return A.min(min);
    const h = Math.round(min / 60);
    return h < 48 ? A.hour(h) : A.day(Math.round(h / 24));
  }

  private renderGallery(): void {
    const el = this.obsEl?.querySelector<HTMLElement>('.live-gallery');
    const g = this.activeGallery();
    if (!el || !g) return;
    const I = strings().panel.images;
    const L = strings().panel.live;
    if (g.state === 'loading') {
      el.innerHTML = `<p class="live-msg">${I.loading}</p>`;
      return;
    }
    if (g.state === 'error' || !g.items) {
      el.innerHTML = `<p class="live-msg">${I.error}</p><button type="button" class="pill" data-gallery-retry>${L.retry}</button>`;
      return;
    }
    if (!g.items.length) {
      el.innerHTML = `<p class="live-msg">${this.rov ? I.empty : this.obs?.view === 'target' ? L.noTarget : L.noRecent}</p>`;
      return;
    }
    const it = g.items[g.index];
    const when = (t: Date) => t.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const row = (k: string, v: string) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
    const n = g.items.length;
    el.innerHTML = `
      <figure class="live-shot" data-state="loading">
        <a href="${esc(it.href)}" target="_blank" rel="noopener" title="${esc(I.open)}"><img alt="${esc(it.title)}" src="${esc(it.src)}" decoding="async"></a>
        <p class="live-sky-error">${I.imgError}</p>
      </figure>
      <div class="live-shot-nav">
        <button type="button" class="btn-icon" data-gallery-step="-1" aria-label="${esc(I.prev)}"${n < 2 ? ' disabled' : ''}>${icon('back')}</button>
        <span class="live-shot-count">${g.index + 1} / ${n}</span>
        <button type="button" class="btn-icon" data-gallery-step="1" aria-label="${esc(I.next)}"${n < 2 ? ' disabled' : ''}>${icon('next')}</button>
        <a class="btn-icon" href="${esc(it.href)}" target="_blank" rel="noopener" aria-label="${esc(I.open)}" title="${esc(I.open)}">${icon('external')}</a>
      </div>
      <h3 class="live-shot-title">${esc(it.title)}</h3>
      <dl class="stats live-stats">
        ${it.detail && it.detail !== it.title ? row(L.instrument, esc(it.detail)) : ''}
        ${it.sol !== undefined ? row('Sol', String(it.sol)) : ''}
        ${row(I.taken, `${esc(when(it.taken))}<br><span class="live-ago">${esc(this.ago(it.taken))}</span>`)}
        ${it.arrived ? row(this.rov ? I.received : I.released, `${esc(when(it.arrived))}<br><span class="live-ago">${esc(this.ago(it.arrived))}</span>`) : ''}
      </dl>
      ${it.program ? `<p class="live-meta">${esc(it.program)}</p>` : ''}`;
    const fig = el.querySelector('.live-shot') as HTMLElement;
    const img = fig.querySelector('img') as HTMLImageElement;
    img.addEventListener('load', () => (fig.dataset.state = img.naturalWidth > 8 ? 'ready' : 'error'));
    img.addEventListener('error', () => (fig.dataset.state = 'error'));
  }

  private stopObservation(): void {
    const o = this.obs;
    if (!o) return;
    window.clearInterval(o.timer);
    this.ctx.spacecraft?.craft(o.craftId)?.setPointing(null);
    this.obs = null;
    this.scroll.querySelector('[data-live-toggle]')?.setAttribute('aria-pressed', 'false');
    if (this.obsEl) this.obsEl.hidden = true;
  }

  private pollObservation(): void {
    const o = this.obs;
    if (!o) return;
    const token = o.token;
    if (!o.data) {
      o.state = 'loading';
      this.renderObservation();
    }
    void fetchObservation(o.telescope).then((data) => {
      if (this.obs?.token !== token) return;
      // Same observation as shown: leave the card (and its sky image) alone.
      const same = !!o.data && !!data && o.state === 'ready' && +o.data.start === +data.start && o.data.raDeg === data.raDeg && o.data.decDeg === data.decDeg;
      if (data) {
        o.data = data;
        o.state = 'ready';
        this.ctx.spacecraft?.craft(o.craftId)?.setPointing(equatorialToScene(data.raDeg, data.decDeg));
      } else if (!o.data) o.state = 'error';
      if (!same) this.renderObservation();
    });
  }

  /** The camera behind and beside the telescope, so the beam runs away ahead of it. */
  private lookAtTarget(): void {
    const d = this.obs?.data;
    const entry = this.current;
    if (!d || !entry) return;
    const to = equatorialToScene(d.raDeg, d.decDeg);
    const up = new Vector3(0, 1, 0);
    const side = new Vector3().crossVectors(to, up);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const direction = to.clone().multiplyScalar(-0.8).addScaledVector(side, 0.5).addScaledVector(up, 0.25).normalize();
    void this.ctx.engine.rig.flyTo(entry.body, { distance: this.ctx.nav.framingDistance(entry), direction });
  }

  private renderObservation(): void {
    const el = this.obsEl;
    const o = this.obs;
    if (!el || !o) return;
    const L = strings().panel.live;
    el.hidden = false;
    if (!o.data) {
      // The schedule feed is down or slow: the newest released pictures still show.
      o.view = 'recent';
      el.innerHTML =
        (o.state === 'error'
          ? `<p class="live-msg">${L.error}</p><button type="button" class="pill" data-live-retry>${L.retry}</button>`
          : `<p class="live-msg">${L.loading}</p>`) + `<h3 class="live-views-title">${L.views.recent}</h3><div class="live-gallery"></div>`;
      this.renderGallery();
      return;
    }
    const d = o.data;
    const now = Date.now();
    const status = now < +d.start ? 'next' : now > +d.end ? 'last' : 'now';
    const hm = (t: Date) => t.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const day = d.start.toLocaleDateString(locale, { day: 'numeric', month: 'long' });
    const kind = d.targetCategory ? (L.categories[d.targetCategory] ?? d.targetCategory) : null;
    const row = (k: string, v: string, attr = '') => `<div><dt>${esc(k)}</dt><dd${attr}>${v}</dd></div>`;
    el.innerHTML = `
      <p class="live-status" data-state="${status}"><span class="live-dot" aria-hidden="true"></span>${L.status[status]}</p>
      ${d.targetName ? `<h3 class="live-target">${esc(d.targetName)}</h3>` : ''}
      <dl class="stats live-stats">
        ${kind ? row(L.kind, esc(kind)) : ''}
        ${d.instruments.length ? row(L.instrument, esc(d.instruments.join(', '))) : ''}
        ${row(L.coords, `${formatRa(d.raDeg)}<br>${formatDec(d.decDeg)}`)}
        ${row(L.time, `${esc(day)}<br>${hm(d.start)} – ${hm(d.end)}`)}
        ${row(status === 'next' ? L.remainNext : L.remain, '', ' data-lo="remain"')}
      </dl>
      ${d.title ? `<p class="live-title">${esc(d.title)}</p>` : ''}
      <p class="live-meta">${[d.programType, d.programId ? `#${d.programId}` : null, d.science, d.investigator].filter(Boolean).map((s) => esc(String(s))).join(' · ')}</p>
      <div class="panel-actions"><button type="button" class="pill" data-live-look>${icon('target')}${L.lookAt}</button></div>
      <div class="live-pictures">
      <div class="live-views" role="group">
        ${(['recent', 'target', 'sky'] as const).map((v) => `<button type="button" class="pill" data-live-view="${v}" aria-pressed="${v === o.view}">${L.views[v]}</button>`).join('')}
      </div>
      ${
        o.view === 'sky'
          ? `<figure class="live-sky" data-state="loading">
        <img alt="${esc(L.sky.alt)}" src="${skyCutoutUrl(d.raDeg, d.decDeg, o.fov)}" width="480" height="480" decoding="async">
        <span class="live-reticle" aria-hidden="true"></span>
        <p class="live-sky-error">${L.sky.error}</p>
      </figure>
      <div class="live-fov" role="group" aria-label="${esc(L.sky.fov)}">
        <span>${L.sky.fov}</span>
        ${SKY_FOVS.map((f) => `<button type="button" class="pill" data-live-fov="${f}" aria-pressed="${f === o.fov}">${f >= 1 ? `${f}°` : `${Math.round(f * 60)}′`}</button>`).join('')}
      </div>`
          : '<div class="live-gallery"></div>'
      }
      </div>
      <p class="panel-note">${L.note}</p>`;
    const sky = el.querySelector<HTMLElement>('.live-sky');
    const img = sky?.querySelector('img');
    if (sky && img) {
      img.addEventListener('load', () => (sky.dataset.state = 'ready'));
      img.addEventListener('error', () => (sky.dataset.state = 'error'));
    }
    if (o.view === 'target') this.loadTarget();
    this.renderGallery();
    this.updateObservation();
  }

  /** Countdown to the end of the exposure (or to its start). */
  private updateObservation(): void {
    const d = this.obs?.data;
    const el = this.obsEl?.querySelector('[data-lo="remain"]');
    if (!d || !el) return;
    const now = Date.now();
    // The exposure began (or ended) while the card stayed: redraw it in its new state.
    const status = now < +d.start ? 'next' : now > +d.end ? 'last' : 'now';
    if (this.obsEl?.querySelector('.live-status')?.getAttribute('data-state') !== status) return this.renderObservation();
    const s = Math.round(((now < +d.start ? +d.start : +d.end) - now) / 1000);
    if (s <= 0 && now > +d.end) {
      el.textContent = strings().panel.live.done;
      return;
    }
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    el.textContent = h > 0 ? tx`${h} sa ${m} dk` : tx`${m} dk ${String(s % 60).padStart(2, '0')} sn`;
  }

  /** Real heliocentric distance and light time, refreshed a few times a second. */
  private updateLive(): void {
    if (!this.current) return;
    const now = performance.now();
    if (now - this.lastLive < LIVE_REFRESH_MS) return;
    const evLive = this.scroll.querySelector('[data-event-live]');
    if (evLive && this.event) {
      this.lastLive = now;
      evLive.textContent = this.event.live();
      return;
    }
    if (!this.liveEl) return;
    this.lastLive = now;
    if (this.obs) this.updateObservation();
    const body = this.current.body as Partial<CelestialBody> & { earthDistanceKm?: number };
    const d = body.heliocentricDistanceKm;
    if (typeof d !== 'number') return;
    if (typeof body.earthDistanceKm === 'number') {
      const e = body.earthDistanceKm;
      const el = this.scroll.querySelector('[data-live="e"]');
      if (el) {
        el.textContent = e < KM_PER_AU * 0.01 ? km(e) : au(e / KM_PER_AU);
        const s = e / 299792.458;
        const delay = s < 1 ? `${Math.max(1, Math.round(s * 1000))} ms` : lightTime(e);
        (this.scroll.querySelector('[data-live="et"]') as HTMLElement).textContent = `${this.current.kind === 'craft' ? strings().panel.signal : strings().panel.byLight} ${delay}`;
      }
    }
    (this.liveEl.querySelector('[data-live="d"]') as HTMLElement).textContent = `${au(d / KM_PER_AU)}`;
    (this.liveEl.querySelector('[data-live="t"]') as HTMLElement).textContent =
      `${km(d)} · ${strings().panel.byLight} ${lightTime(d)}`;
  }
}
