import { MoonPhase } from 'astronomy-engine';
import type { Engine } from '../core/Engine';
import { dateToJulian, TIME_RATE_PRESETS } from '../core/Time';
import { SECONDS_PER_DAY } from '../config/astro';
import { WORLD_NOTE, WORLD_SITES } from '../surface/worlds';
import { solarHour, worldPassage, type Passage } from '../surface/worldSky';
import { altAz, constellationAt, fromAltAz, radecToVec, mulMat3Vec, refract, riseTransitSet, starRiseSet, bvToKelvin, type SkyBodyId, type Vec3 } from '../surface/astro';
import { CITIES, type City } from '../surface/cities';
import type { SurfaceLayers, SurfaceTarget, SurfaceView } from '../surface/SurfaceView';
import { STAR_STRIDE } from '../surface/StarLayer';
import { PROJECTIONS, type Projection } from '../surface/projection';
import { LANDSCAPES, type LandscapeId } from '../surface/Landscape';
import { Meteors, SHOWERS, showerZhr } from '../surface/Meteors';
import type { DsoKind } from '../surface/deepSkyCatalog';
import { icon } from './icons';
import { onMenu } from './labelFloor';
import { SurfaceMenu } from './SurfaceMenu';
import { directionShort, moonPhaseName, planetLook, starKind } from '../surface/skyGuide';
import { homeButton, isTypingOrChord, layersPop, viewPop } from './Toolbar';
import { layerRow, popGroup, type PopButton } from './popButton';
import type { SearchItem } from './Search';
import { ScalePathBar } from './ScalePathBar';
import type { Level } from './scalePath';
import { lang, locale, tx } from '../i18n/core.ts';

/**
 * Overlay of the surface view: where and when (site, local time, date), what is drawn (layers,
 * light pollution), the time controls, labels on the sky (planets, bright stars, constellations,
 * the cardinal points) and a card for whatever is clicked, with its coordinates and rise / set.
 * The solar HUD is hidden meanwhile (body.mode-surface).
 */

const DEG = Math.PI / 180;
const LY_PER_PC = 3.261563777;

const BODY_NAMES: Record<SkyBodyId, string> = {
  Sun: tx('Güneş'),
  Moon: tx('Ay'),
  Mercury: tx('Merkür'),
  Venus: tx('Venüs'),
  Mars: 'Mars',
  Jupiter: tx('Jüpiter'),
  Saturn: tx('Satürn'),
  Uranus: tx('Uranüs'),
  Neptune: tx('Neptün'),
  Earth: tx('Dünya'),
};

const CARDINALS: [string, number][] = [
  [tx('K'), 0],
  [tx('KD'), 45],
  [tx('D'), 90],
  [tx('GD'), 135],
  [tx('G'), 180],
  [tx('GB'), 225],
  [tx('B'), 270],
  [tx('KB'), 315],
];

/** IANA zone per city country (the US and a few others by city). */
const TZ_BY_COUNTRY: Record<string, string> = {
  TR: 'Europe/Istanbul', GB: 'Europe/London', FR: 'Europe/Paris', DE: 'Europe/Berlin', IT: 'Europe/Rome', ES: 'Europe/Madrid',
  IS: 'Atlantic/Reykjavik', NO: 'Europe/Oslo', RU: 'Europe/Moscow', EG: 'Africa/Cairo', KE: 'Africa/Nairobi', ZA: 'Africa/Johannesburg',
  AE: 'Asia/Dubai', IR: 'Asia/Tehran', IN: 'Asia/Kolkata', CN: 'Asia/Shanghai', JP: 'Asia/Tokyo', SG: 'Asia/Singapore',
  AU: 'Australia/Sydney', NZ: 'Pacific/Auckland', MX: 'America/Mexico_City', EC: 'America/Guayaquil', BR: 'America/Sao_Paulo',
  AR: 'America/Argentina/Buenos_Aires', CL: 'America/Santiago', AQ: 'Antarctica/McMurdo',
};
const TZ_BY_CITY: Record<string, string> = {
  'New York': 'America/New_York',
  'Los Angeles': 'America/Los_Angeles',
  'Mauna Kea': 'Pacific/Honolulu',
};
function tzFor(c: City | undefined): string | null {
  if (!c) return null;
  return TZ_BY_CITY[c.name] ?? TZ_BY_COUNTRY[c.country] ?? null;
}

/** Offset (minutes) of an IANA zone at an instant. */
function tzOffsetMin(tz: string, date: Date): number {
  // Far from today (precession, history) zones are not defined: use today's rules on that calendar day.
  const y = date.getUTCFullYear();
  const d = y < 1900 || y > 2100 ? (() => { const c = new Date(date.getTime()); c.setUTCFullYear(2025); return c; })() : date;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - d.getTime()) / 60000);
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function fmtRa(h: number): string {
  const t = Math.round((((h % 24) + 24) % 24) * 3600);
  const hh = Math.floor(t / 3600);
  const mm = Math.floor((t % 3600) / 60);
  const ss = t % 60;
  return `${hh}h ${String(mm).padStart(2, '0')}m ${String(ss).padStart(2, '0')}s`;
}
function fmtDeg(d: number, signed = true): string {
  const s = d < 0 ? '−' : signed ? '+' : '';
  const t = Math.round(Math.abs(d) * 3600);
  const dd = Math.floor(t / 3600);
  const mm = Math.floor((t % 3600) / 60);
  const ss = t % 60;
  return `${s}${dd}° ${String(mm).padStart(2, '0')}′ ${String(ss).padStart(2, '0')}″`;
}
function dsoKindName(k: DsoKind): string {
  switch (k) {
    case 'nebula': return tx('Bulutsu');
    case 'remnant': return tx('Süpernova kalıntısı');
    case 'planetary': return tx('Gezegenimsi bulutsu');
    case 'galaxy': return tx('Galaksi');
    case 'cluster': return tx('Açık küme');
    default: return tx('Küresel küme');
  }
}
const num = (x: number, d = 1) => x.toLocaleString(locale, { maximumFractionDigits: d, minimumFractionDigits: d });

interface LabelItem {
  key: string;
  el: HTMLButtonElement;
  w: number;
  sub: string;
}

export class SurfaceHud {
  private barEl!: HTMLElement;
  private readonly root: HTMLElement;
  private readonly labelsEl: HTMLElement;
  private readonly card: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly pool = new Map<string, LabelItem>();
  private lastCard = 0;
  private lastReadout = 0;
  private city: City | undefined = CITIES.find((c) => c.name === 'Ankara');
  private conNames = new Map<string, string>();
  private readonly menu: SurfaceMenu;
  /** "Katmanlar", shown on the top line in this view. */
  readonly layers: PopButton;
  /** Cursor over the sky (null: away), and the constellation last seen under it. */
  private cursor: { x: number; y: number } | null = null;
  private focusAt = 0;
  private focusSeen: string | null = null;
  private readonly tip: HTMLElement;
  private tipAt = 0;

  constructor(
    private readonly engine: Engine,
    private readonly view: SurfaceView,
    onPath: (level: Level) => void,
    showInSpace: (id: string) => void,
    showInGalaxy: (id: string) => void = () => undefined,
  ) {
    this.city = CITIES.find((c) => c.name === view.siteName);

    this.labelsEl = document.createElement('div');
    this.labelsEl.className = 'labels surface-labels';
    this.labelsEl.setAttribute('aria-hidden', 'true');
    this.labelsEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-target]');
      if (!b) return;
      const [kind, id] = b.dataset.target!.split(':');
      const t = parseTarget(b.dataset.target!);
      if (kind === 'dso') {
        const it = view.dso.get(id);
        return view.select(t, { look: true, fov: it ? Math.max(1.5, Math.min(40, view.dso.radiusDeg(it) * 6)) : 8 });
      }
      view.select(t, { look: true });
    });

    // Bottom bar: time, direction, path.
    const bar = document.createElement('div');
    this.barEl = bar;
    bar.className = 'galaxy-bar cluster surface-bar';
    bar.innerHTML = tx`
      <div class="sf-time" role="group" aria-label="Zaman">
        <button type="button" class="btn-icon" data-pause title="Durdur / oynat (Boşluk)">${icon('pause')}</button>
        <select class="sf-rate" data-rate aria-label="Zaman hızı">
          <option value="${1 / SECONDS_PER_DAY}">Gerçek zaman</option>
          <option value="${1 / 1440}">1 dk/sn</option>
          <option value="${1 / 144}">10 dk/sn</option>
          <option value="${1 / 24}">1 sa/sn</option>
          <option value="${1}">1 gün/sn</option>
          <option value="${0.99726957}">1 yıldız günü/sn</option>
          <option value="${-1 / 24}">−1 sa/sn</option>
        </select>
        <button type="button" class="btn-icon" data-now title="Şimdiki zamana dön">${icon('now')}</button>
        <input type="datetime-local" class="sf-date" data-date step="60" aria-label="Tarih ve yerel saat" />
      </div>`;
    // Where to look: a compass point (exact degrees are in the settings).
    const dirGroup = document.createElement('div');
    dirGroup.className = 'sf-time sf-dir';
    dirGroup.setAttribute('role', 'group');
    dirGroup.setAttribute('aria-label', tx('Bakış yönü'));
    dirGroup.innerHTML = `<select class="sf-rate" data-dir aria-label="${tx('Yön')}" title="${tx('Bakış yönü')}">
        <option value="" hidden>${tx('Yön')}</option>
        ${COMPASS.map(([short, name, az]) => `<option value="${az}" title="${name}">${short} ${az}°</option>`).join('')}
      </select>`;
    const bandLeft = document.createElement('div');
    bandLeft.className = 'gb-left';
    bandLeft.append(...bar.children, dirGroup);
    bar.append(bandLeft);
    const path = new ScalePathBar((level) => onPath(level));
    path.set('surface');
    bar.append(path.el);
    const right = document.createElement('div');
    right.className = 'gb-right';
    bar.append(right);

    const top = document.createElement('div');
    top.className = 'gx-top surface-top';
    this.readout = document.createElement('p');
    this.readout.className = 'galaxy-readout';
    this.timeEl = document.createElement('p');
    this.timeEl.className = 'galaxy-readout sf-clock';
    const rule = document.createElement('span');
    rule.className = 'hud-rule';
    rule.setAttribute('aria-hidden', 'true');
    const rows = [
      ['lines', tx('Takımyıldız çizgileri'), 'C'],
      ['names', tx('Takımyıldız adları'), 'N'],
      ['art', tx('Bakılan takımyıldızın çizimi'), 'R'],
      ['bounds', tx('Takımyıldız sınırları (IAU)'), 'S'],
      ['labels', tx('Gezegen ve yıldız adları'), 'E'],
      ['deepsky', tx('Derin gökyüzü'), 'X', tx('Derin gökyüzü: bulutsular, galaksiler, kümeler')],
      ['satellites', tx('Yapay uydular'), 'U', tx('Uydular (ISS, Tiangong ve en parlak 150 uydu)')],
      ['meteors', tx('Meteorlar'), 'Y', tx('Meteorlar ve meteor yağmurları')],
      ['atmosphere', tx('Atmosfer'), 'A', tx('Atmosfer (kırılma, sönümleme, Ay ışığı)')],
      ['ground', tx('Zemin'), 'G', tx('Zemin (ufkun altını gizle)')],
      ['altaz', tx('Yükseklik–azimut ızgarası'), 'Z'],
      ['equatorial', tx('Ekvatoral ızgara'), 'Q', tx('Ekvatoral ızgara ve gök ekvatoru')],
      ['ecliptic', 'Ekliptik', 'K'],
      ['meridian', 'Meridyen', 'M'],
      ['galactic', 'Galaktik ekvator', 'W'],
    ] as const;
    this.layers = layersPop('lay-surface', rows.map(([k, name, key, title]) => layerRow(`data-layer="${k}"`, tx(name), key, { title })).join(''));
    top.append(this.readout, this.timeEl, rule);

    // Location / layers panel (left).
    this.panel = document.createElement('section');
    this.panel.className = 'galaxy-card sf-panel';
    this.panel.dataset.open = 'false';
    this.panel.setAttribute('aria-label', tx('Konum ve ayarlar'));
    const cityOpts = CITIES.map((c, i) => `<option value="${i}">${esc(c.name)}${c.country === 'TR' || c.country === '—' ? '' : ` · ${c.country}`}</option>`).join('');
    const worldOpts = WORLD_SITES.map((w) => `<option value="${w.id}">${w.name} · ${esc(w.region)}</option>`).join('');
    this.panel.innerHTML = tx`
      <div class="galaxy-card-head"><p class="galaxy-card-type">Gözlem yeri</p><button type="button" class="btn-icon" data-close aria-label="Kapat">${icon('close')}</button></div>
      <label class="sf-field"><span>Şehir veya gözlemevi</span><select data-city><option value="">—</option>${cityOpts}</select></label>
      <label class="sf-field"><span>Ay'da ve Mars'ta</span><select data-world><option value="">—</option>${worldOpts}</select></label>
      <div class="sf-row" data-earth>
        <label class="sf-field"><span>Enlem (°K)</span><input type="number" step="0.01" min="-90" max="90" data-lat /></label>
        <label class="sf-field"><span>Boylam (°D)</span><input type="number" step="0.01" min="-180" max="180" data-lon /></label>
        <button type="button" class="pill" data-apply>Uygula</button>
      </div>
      <button type="button" class="pill" data-geo data-earth>${icon('mapPin')}Konumumu kullan</button>
      <p class="sf-note" data-geo-note hidden></p>
      <p class="galaxy-card-type sf-sub">Bakış yönü</p>
      <div class="sf-row sf-row-2">
        <label class="sf-field" title="Azimut: kuzeyden doğuya doğru derece (0–360)"><span>Azimut (derece)</span><input type="number" data-az min="0" max="360" step="1" /></label>
        <label class="sf-field" title="Yükseklik: ufuktan derece (−10 ile 90 arası)"><span>Yükseklik (derece)</span><input type="number" data-alt min="-10" max="90" step="1" /></label>
      </div>
      <p class="sf-note" data-view-note></p>
      <div data-earth><p class="galaxy-card-type sf-sub">Işık kirliliği</p>
      <label class="sf-field"><span>Bortle ölçeği: <b data-bortle-val></b></span><input type="range" min="1" max="9" step="1" data-bortle /></label>
      <p class="sf-note" data-bortle-note></p></div>
`;
    // "Görünüm": how the sky is drawn, in the bottom band as in the other views.
    const drawn = document.createElement('div');
    drawn.className = 'sf-drawn';
    drawn.innerHTML = tx`<label class="sf-field"><span>Projeksiyon <kbd>P</kbd></span><select data-proj>
        <option value="stereographic">Stereografik (planetaryum, 200°)</option>
        <option value="perspective">Perspektif (kamera, 120°)</option>
        <option value="fisheye">Balıkgözü (tüm gök, 220°)</option>
      </select></label>
      <label class="sf-field" data-earth><span>Manzara</span><select data-landscape>${LANDSCAPES.map((l) => `<option value="${l.id}">${l.name}</option>`).join('')}</select></label>`;
    right.append(viewPop(popGroup(tx('Çizim'), drawn)), homeButton(tx('Uzaya çık'), () => view.leave(), 'Esc'));

    this.card = document.createElement('div');
    this.card.className = 'galaxy-card sf-card';
    this.card.setAttribute('role', 'status');
    this.card.dataset.open = 'false';

    this.root = document.createElement('div');
    this.root.className = 'galaxy-hud surface-hud';
    this.menu = new SurfaceMenu(engine, view, (d) => this.fmtTime(d), {
      settings: () => this.setPanel(this.panel.dataset.open !== 'true'),
      leave: () => view.leave(),
    });
    this.tip = document.createElement('div');
    this.tip.className = 'sf-tip';
    this.tip.setAttribute('aria-hidden', 'true');
    this.root.append(top, bar, this.menu.el, this.panel, this.card);
    // Outside the zoomed HUD root: positioned in window pixels, like the cursor.
    document.body.append(this.tip);
    document.body.append(this.labelsEl, this.root);

    // ---- Wiring ----------------------------------------------------------------------
    const q = <T extends HTMLElement>(el: HTMLElement, s: string) => el.querySelector(s) as T;
    // Hover: name and one line under the cursor (Stellarium-like), not while dragging.
    engine.canvas.addEventListener('pointermove', (e) => {
      this.cursor = view.active && !e.buttons ? { x: e.clientX, y: e.clientY } : null;
      if (!view.active || e.buttons) return this.hideTip();
      const now = performance.now();
      if (now - this.tipAt < 60) return;
      this.tipAt = now;
      const hit = view.pick(e.clientX, e.clientY, 10);
      if (!hit) return this.hideTip();
      this.showTip(hit, e.clientX, e.clientY);
    });
    engine.canvas.addEventListener('pointerleave', () => {
      this.cursor = null;
      this.hideTip();
    });
    q<HTMLButtonElement>(this.panel, '[data-close]').addEventListener('click', () => this.setPanel(false));

    const time = engine.time;
    const pauseBtn = q<HTMLButtonElement>(bar, '[data-pause]');
    const rateSel = q<HTMLSelectElement>(bar, '[data-rate]');
    const dateIn = q<HTMLInputElement>(bar, '[data-date]');
    pauseBtn.addEventListener('click', () => {
      time.togglePause();
      this.syncTime();
    });
    rateSel.addEventListener('change', () => {
      time.setRate(Number(rateSel.value));
      if (time.paused) time.togglePause();
      this.syncTime();
    });
    q<HTMLButtonElement>(bar, '[data-now]').addEventListener('click', () => {
      time.setNow();
      time.setRate(1 / SECONDS_PER_DAY);
      if (time.paused) time.togglePause();
      this.syncTime();
    });
    dateIn.addEventListener('change', () => {
      const v = dateIn.value; // site-local wall time
      if (!v) return;
      const [d, t] = v.split('T');
      const [y, mo, da] = d.split('-').map(Number);
      const [hh, mi] = t.split(':').map(Number);
      const wall = Date.UTC(y, mo - 1, da, hh, mi);
      const off = this.offsetMin(new Date(wall));
      time.setJd(dateToJulian(new Date(wall - off * 60000)));
    });

    const dirSel = q<HTMLSelectElement>(bar, '[data-dir]');
    const azIn = q<HTMLInputElement>(this.panel, '[data-az]');
    const altIn = q<HTMLInputElement>(this.panel, '[data-alt]');
    const lookTo = (az: number, alt: number) => {
      if (!Number.isFinite(az) || !Number.isFinite(alt)) return;
      view.select(null);
      view.setMount('altaz');
      view.look.lookAt(fromAltAz(Math.max(-10, Math.min(89.9, alt)), ((az % 360) + 360) % 360));
    };
    // A compass point keeps the current height (or 20° up when looking at the ground or the zenith).
    dirSel.addEventListener('change', () => {
      const alt = view.look.alt < 5 || view.look.alt > 80 ? 20 : view.look.alt;
      lookTo(Number(dirSel.value), alt);
    });
    azIn.addEventListener('change', () => lookTo(Number(azIn.value), Number(altIn.value)));
    altIn.addEventListener('change', () => lookTo(Number(azIn.value), Number(altIn.value)));
    const citySel = q<HTMLSelectElement>(this.panel, '[data-city]');
    const latIn = q<HTMLInputElement>(this.panel, '[data-lat]');
    const lonIn = q<HTMLInputElement>(this.panel, '[data-lon]');
    citySel.addEventListener('change', () => {
      const c = CITIES[Number(citySel.value)];
      if (!c) return;
      this.city = c;
      view.setCity(c);
    });
    const worldSel = q<HTMLSelectElement>(this.panel, '[data-world]');
    worldSel.addEventListener('change', () => (worldSel.value ? void this.menu.toWorld(worldSel.value) : view.leaveWorld()));
    q<HTMLButtonElement>(this.panel, '[data-apply]').addEventListener('click', () => {
      const lat = Number(latIn.value);
      const lon = Number(lonIn.value);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      this.city = undefined;
      view.setSite(lat, lon, `${num(lat, 2)}°, ${num(lon, 2)}°`);
    });
    const geoNote = q<HTMLElement>(this.panel, '[data-geo-note]');
    q<HTMLButtonElement>(this.panel, '[data-geo]').addEventListener('click', () => {
      if (!navigator.geolocation) return;
      geoNote.hidden = false;
      geoNote.textContent = tx('Konum soruluyor… (yalnızca bu cihazda kullanılır, hiçbir yere gönderilmez)');
      navigator.geolocation.getCurrentPosition(
        (p) => {
          this.city = undefined;
          view.setSite(p.coords.latitude, p.coords.longitude, tx('Konumum'), p.coords.altitude ?? 0);
          geoNote.hidden = true;
        },
        () => (geoNote.textContent = tx('Konum alınamadı. Şehir seçebilir ya da enlem/boylam girebilirsiniz.')),
        { maximumAge: 600_000, timeout: 15_000 },
      );
    });
    const projSel = q<HTMLSelectElement>(bar, '[data-proj]');
    projSel.addEventListener('change', () => view.setProjection(projSel.value as Projection));
    const landSel = q<HTMLSelectElement>(bar, '[data-landscape]');
    landSel.addEventListener('change', () => view.setLandscape(landSel.value as LandscapeId));
    const bortleIn = q<HTMLInputElement>(this.panel, '[data-bortle]');
    bortleIn.addEventListener('input', () => view.setBortle(Number(bortleIn.value)));
    this.layers.pop.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.layer as keyof SurfaceLayers;
        view.setLayer(k, !view.layers[k]);
      }),
    );

    this.card.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-close]')) return view.select(null);
      if (t.closest('[data-track]')) return view.select(view.selected, { look: true, track: !view.tracking });
      if (t.closest('[data-zoom]')) {
        const s = view.selected;
        if (!s) return;
        const r = s.kind === 'body' ? view.sky?.bodies[s.id].radius ?? 0 : 0;
        const it = s.kind === 'dso' ? view.dso.get(s.id) : undefined;
        const fov = s.kind === 'body' ? Math.max(0.3, Math.min(60, (r / DEG) * 2 * 8)) : it ? Math.max(1.5, Math.min(40, view.dso.radiusDeg(it) * 6)) : 8;
        return view.select(s, { look: true, track: view.tracking, fov });
      }
      const sp = t.closest<HTMLElement>('[data-space]');
      if (sp) showInSpace(sp.dataset.space!);
      const gx = t.closest<HTMLElement>('[data-galaxy]');
      if (gx) showInGalaxy(gx.dataset.galaxy!);
    });

    // Picking: a click (not a drag) on the sky.
    engine.canvas.addEventListener('click', (e) => {
      if (!view.active || view.look.dragged) return;
      const hit = view.pick(e.clientX, e.clientY);
      view.select(hit);
    });
    engine.canvas.addEventListener('dblclick', (e) => {
      if (!view.active) return;
      const hit = view.pick(e.clientX, e.clientY);
      if (hit) view.select(hit, { look: true, track: true });
    });

    window.addEventListener('keydown', (e) => {
      if (!view.active || isTypingOrChord(e)) return;
      const keys: Record<string, keyof SurfaceLayers> = {
        KeyC: 'lines',
        KeyR: 'art',
        KeyN: 'names',
        KeyS: 'bounds',
        KeyE: 'labels',
        KeyZ: 'altaz',
        KeyQ: 'equatorial',
        KeyK: 'ecliptic',
        KeyM: 'meridian',
        KeyW: 'galactic',
        KeyX: 'deepsky',
        KeyU: 'satellites',
        KeyY: 'meteors',
        KeyA: 'atmosphere',
        KeyG: 'ground',
      };
      if (e.key === 'Escape') {
        if (this.panel.dataset.open === 'true') this.setPanel(false);
        else if (view.selected) view.select(null);
        else view.leave();
      } else if (e.code === 'Space') {
        if ((e.target as HTMLElement)?.tagName === 'BUTTON') return;
        e.preventDefault();
        time.togglePause();
        this.syncTime();
      } else if (e.code === 'KeyL') this.setPanel(this.panel.dataset.open !== 'true');
      else if (e.code === 'KeyT') this.menu.setHidden(!this.menu.hidden);
      else if (e.code === 'KeyP') view.setProjection(PROJECTIONS[(PROJECTIONS.indexOf(view.projection) + 1) % PROJECTIONS.length]);
      else if (keys[e.code]) view.setLayer(keys[e.code], !view.layers[keys[e.code]]);
      else return;
    });

    view.onChange(() => this.sync());
    view.onActiveChange((on) => {
      if (!on) {
        this.setPanel(false);
        this.hideTip();
        this.labelsEl.replaceChildren();
        this.pool.clear();
      }
      this.sync();
    });
    engine.onFrame(() => this.frame());
    this.sync();
  }

  /** What the search box finds here. */
  searchItems(): SearchItem[] {
    return this.menu.searchItems();
  }

  private hideTip(): void {
    this.tip.dataset.show = 'false';
  }

  private showTip(t: SurfaceTarget, x: number, y: number): void {
    const v = this.view;
    const s = v.sky;
    if (!s) return;
    let title = '';
    let line = '';
    if (t.kind === 'body') {
      const b = s.bodies[t.id];
      title = BODY_NAMES[t.id];
      line = t.id === 'Sun' ? tx('Yıldız · bize en yakın') : t.id === 'Moon' ? tx`Uydu · %${Math.round(b.phase * 100)} aydınlık` : tx`Gezegen · ${num(b.mag, 1)} kadir`;
    } else if (t.kind === 'dso') {
      const o = v.dso.get(t.id)!.obj;
      title = o.name;
      line = `${dsoKindName(o.kind)}${o.mag < 90 ? ` · ${num(o.mag, 1)} ${tx('kadir')}` : ''}`;
    } else if (t.kind === 'sat') {
      const sat = v.satellites.get(t.id);
      if (!sat) return;
      title = sat.name;
      line = `${tx('Uydu')} · ${num(sat.mag, 1)} ${tx('kadir')} · ${Math.round(sat.heightKm).toLocaleString(locale)} km`;
    } else if (t.kind === 'shower') {
      const a = v.meteors.active.find((x) => x.s.id === t.id);
      if (!a) return;
      title = tx`${a.s.name} radyantı`;
      line = tx`Meteor yağmuru · saatte ≈${Math.round(a.zhr)} (ZHR)`;
    } else if (t.kind === 'gaia') {
      const tier = v.faint.get(t.tier);
      if (!tier) return;
      const plx = tier.plx[t.i];
      title = tx('Sönük yıldız (Gaia DR3)');
      line = `${tx('Yıldız')} · ${num(tier.vmag[t.i], 1)} ${tx('kadir')}${plx > 0 ? ` · ${Math.round((1000 / plx) * LY_PER_PC).toLocaleString(locale)} ${tx('ışık yılı')}` : ''}`;
    } else if (t.kind === 'star') {
      const m = v.starMeta.get(t.i);
      const mag = v.stars!.data[t.i * STAR_STRIDE + 2];
      title = m?.name || m?.designation || (m?.hip ? `HIP ${m.hip}` : tx('Yıldız'));
      const con = m?.con ? this.conName(m.con) : '';
      const ly = m?.distPc ? ` · ${Math.round(m.distPc * LY_PER_PC).toLocaleString(locale)} ${tx('ışık yılı')}` : '';
      line = `${tx('Yıldız')} · ${num(mag, 1)} ${tx('kadir')}${con ? ` · ${con}` : ''}${ly}`;
    }
    this.tip.innerHTML = `<b>${esc(title)}</b><span>${esc(line)}</span>`;
    this.tip.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 12)}px)`;
    this.tip.dataset.show = 'true';
  }

  private setPanel(open: boolean): void {
    this.panel.dataset.open = String(open);
    this.root.querySelector('[data-panel]')?.setAttribute('aria-expanded', String(open));
  }

  /** Moon waxing (between new and full), from the Sun–Moon elongation's sign. */
  private waxing(d: Date): boolean {
    return MoonPhase(d) < 180;
  }

  /** The place's clock ahead of UTC (min). */
  offsetMin(d: Date): number {
    if (this.view.world) return 0;
    const tz = tzFor(this.city);
    if (tz) return tzOffsetMin(tz, d);
    // A free site: the nearest whole-hour zone by longitude (marked "≈").
    const byLon = Math.round(this.view.site.lonDeg / 15) * 60;
    // Clocks keep a country's zone, not the meridian's: near enough to this computer's, it is that one.
    const own = -d.getTimezoneOffset();
    return Math.abs(own - byLon) <= 90 ? own : byLon;
  }

  private sync(): void {
    const v = this.view;
    if (this.city?.name !== v.siteName) this.city = CITIES.find((c) => c.name === v.siteName);
    this.layers.pop.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((b) => b.setAttribute('aria-pressed', String(v.layers[b.dataset.layer as keyof SurfaceLayers])));
    const citySel = this.panel.querySelector('[data-city]') as HTMLSelectElement;
    const idx = this.city ? CITIES.indexOf(this.city) : -1;
    citySel.value = idx >= 0 ? String(idx) : '';
    (this.panel.querySelector('[data-world]') as HTMLSelectElement).value = v.world?.id ?? '';
    // What only the Earth has: cities, light pollution, photographed surroundings, satellites.
    this.root.querySelectorAll<HTMLElement>('[data-earth]').forEach((e) => (e.hidden = !!v.world));
    for (const k of ['satellites', 'meteors', 'atmosphere']) this.layers.pop.querySelector<HTMLElement>(`[data-layer="${k}"]`)!.hidden = !!v.world && !(k === 'atmosphere' && v.world.world === 'Mars');
    (this.panel.querySelector('[data-lat]') as HTMLInputElement).value = v.site.latDeg.toFixed(3);
    (this.panel.querySelector('[data-lon]') as HTMLInputElement).value = v.site.lonDeg.toFixed(3);
    (this.panel.querySelector('[data-bortle]') as HTMLInputElement).value = String(v.bortle);
    (this.barEl.querySelector('[data-proj]') as HTMLSelectElement).value = v.projection;
    (this.barEl.querySelector('[data-landscape]') as HTMLSelectElement).value = v.landscapeChoice;
    (this.panel.querySelector('[data-bortle-val]') as HTMLElement).textContent = String(v.bortle);
    (this.panel.querySelector('[data-bortle-note]') as HTMLElement).textContent = BORTLE_NOTES[v.bortle - 1] ?? '';
    this.syncTime();
    this.renderCard();
  }

  private syncTime(): void {
    const time = this.engine.time;
    const pauseBtn = this.root.querySelector('[data-pause]') as HTMLButtonElement;
    pauseBtn.innerHTML = icon(time.paused ? 'play' : 'pause');
    pauseBtn.setAttribute('aria-pressed', String(time.paused));
    const rateSel = this.root.querySelector('[data-rate]') as HTMLSelectElement;
    const match = [...rateSel.options].find((o) => Math.abs(Number(o.value) - time.rate) < 1e-9);
    if (match) rateSel.value = match.value;
    else {
      // The solar view's rate (e.g. a month a second) stays as it is but shows its own label.
      const p = TIME_RATE_PRESETS.find((r) => Math.abs(r.daysPerSecond - time.rate) < 1e-9);
      let o = rateSel.querySelector<HTMLOptionElement>('[data-other]');
      if (!o) {
        o = document.createElement('option');
        o.dataset.other = '';
        rateSel.append(o);
      }
      o.value = String(time.rate);
      o.textContent = p ? `${num(time.rate, time.rate < 1 ? 3 : 0)} ${tx('gün/sn')}` : `${num(time.rate, 3)} ${tx('gün/sn')}`;
      rateSel.value = o.value;
    }
  }

  // ---- Per frame ------------------------------------------------------------------------------

  private frame(): void {
    const v = this.view;
    if (!v.active || !v.sky) return;
    const now = performance.now();
    if (now - this.lastReadout > 250) {
      this.lastReadout = now;
      this.updateReadout();
    }
    this.updateFocus(now);
    this.updateLabels();
    if (now - this.lastCard > 500 && this.card.dataset.open === 'true') {
      this.lastCard = now;
      this.renderCard();
    }
  }

  /**
   * The constellation to bring forward: the selected star's, else the one under the cursor, else the one
   * in the middle of the view. It has to stay the same for two looks, so passing over a corner of one
   * does not flash it.
   */
  private updateFocus(now: number): void {
    if (now - this.focusAt < 140) return;
    this.focusAt = now;
    const v = this.view;
    const c = this.engine.canvas;
    const sel = v.selected?.kind === 'star' ? v.starMeta.get(v.selected.i)?.con : undefined;
    const p = this.cursor ?? { x: c.clientWidth / 2, y: c.clientHeight * 0.45 };
    const id = sel || v.constellationUnder(p.x, p.y);
    if (id === this.focusSeen) v.suggestFocus(id);
    this.focusSeen = id;
  }

  private updateReadout(): void {
    const v = this.view;
    const s = v.sky!;
    const d = s.date;
    const off = this.offsetMin(d);
    const local = new Date(d.getTime() + off * 60000);
    // Before 1 CE the era is shown (astronomical year 0 = 1 BCE).
    const bce = local.getUTCFullYear() < 1;
    const date = local.toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', ...(bce ? { era: 'short' } : {}) });
    const clock = local.toLocaleTimeString(locale, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
    const sign = off >= 0 ? '+' : '−';
    const offH = Math.abs(off) / 60;
    const approx = tzFor(this.city) || v.world ? '' : '≈';
    this.timeEl.textContent = v.world ? `${date} · ${clock} UTC` : `${date} · ${clock}`;
    this.timeEl.title = `${approx}UTC${sign}${Number.isInteger(offH) ? offH : num(offH, 1)}`;
    const fov = v.look.fov;
    this.readout.title = `${num(Math.abs(v.site.latDeg), 2)}°${v.site.latDeg >= 0 ? tx('K') : tx('G')} ${num(Math.abs(v.site.lonDeg), 2)}°${v.site.lonDeg >= 0 ? tx('D') : tx('B')}`;
    this.readout.textContent = `${v.siteName.replace(/ \(.*\)$/, '')} · ${directionShort(v.look.az)} ${Math.round(v.look.alt)}°`;
    (this.panel.querySelector('[data-view-note]') as HTMLElement).textContent = `${v.mount === 'equatorial' ? tx('ekvatoral kurgu') + ' · ' : ''}${tx('görüş')} ${fov >= 10 ? Math.round(fov) : num(fov, fov < 1 ? 2 : 1)}° · ${tx('sınır kadir')} ${num(v.limit, 1)}`;
    const dateIn = this.root.querySelector('[data-date]') as HTMLInputElement;
    if (document.activeElement !== dateIn) dateIn.value = local.toISOString().slice(0, 16);
    // The direction controls follow the view (unless being typed in).
    const azIn = this.root.querySelector('[data-az]') as HTMLInputElement;
    const altIn = this.root.querySelector('[data-alt]') as HTMLInputElement;
    const dirSel = this.root.querySelector('[data-dir]') as HTMLSelectElement;
    const goal = v.look.goal;
    if (document.activeElement !== azIn) azIn.value = String(Math.round(goal.az) % 360);
    if (document.activeElement !== altIn) altIn.value = String(Math.round(goal.alt));
    if (document.activeElement !== dirSel) {
      const near = COMPASS.find(([, , az]) => Math.abs(((goal.az - az + 540) % 360) - 180) < 1);
      dirSel.value = near ? String(near[2]) : '';
    }
  }

  /** A label per visible planet, bright named star, constellation and cardinal point; the rest stay hidden. */
  private updateLabels(): void {
    const v = this.view;
    const s = v.sky!;
    const W = this.engine.canvas.clientWidth;
    const H = this.engine.canvas.clientHeight;
    const want: { key: string; text: string; sub?: string; kind: string; x: number; y: number; prio: number; target?: string }[] = [];
    const tmp = { x: 0, y: 0 };
    // Scene labels stay above the bottom band (time, scale path).
    const barRect = this.barEl.getBoundingClientRect();
    const bandTop = barRect.height > 0 ? Math.min(H + 20, barRect.top - 26) : H + 20;
    const place = (d: Vec3, off = 0) => {
      const p = v.project(d);
      if (!p || p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > bandTop) return null;
      tmp.x = p.x + off;
      tmp.y = p.y;
      return tmp;
    };
    const atm = v.air;
    // Cardinal points on the horizon.
    for (const [name, az] of CARDINALS) {
      const d: Vec3 = [Math.sin(az * DEG), 0.004, -Math.cos(az * DEG)];
      const p = place(d);
      if (p) want.push({ key: `c:${name}`, text: name, kind: 'cardinal', x: p.x, y: p.y, prio: 0 });
    }
    if (v.layers.labels) {
      for (const id of Object.keys(s.bodies) as SkyBodyId[]) {
        if (id === s.home || (id === 'Sun' && !v.world)) continue;
        const b = s.bodies[id];
        if (v.world ? v.behindGround(b.geomDir) : v.layers.ground && b.alt < -1) continue;
        if ((atm || v.world) && id !== 'Moon' && b.mag > v.limit) continue;
        const rpx = b.radius / v.look.radPerPx;
        const p = place(atm ? b.dir : b.geomDir, Math.max(10, rpx + 8));
        const sub = id === 'Sun' ? tx('yıldız') : v.world && (id === 'Moon' || id === 'Earth') ? tx`%${Math.round(b.phase * 100)} aydınlık` : id === 'Moon' ? `${moonPhaseName(b.phase, this.waxing(s.date))} · %${Math.round(b.phase * 100)}` : `${tx('gezegen')} · ${num(b.mag, 1)} ${tx('kadir')}`;
        if (p) want.push({ key: `b:${id}`, text: BODY_NAMES[id], sub, kind: 'body', x: p.x, y: p.y, prio: 1, target: `body:${id}` });
      }
      const st = v.stars;
      if (st) {
        // More names as you zoom in; each says what kind of star it is.
        const zoom = Math.max(0, Math.log2(60 / v.look.fov));
        // Outside the constellation looked at only the brightest are named; inside it, its main stars.
        const nameLimit = Math.min(v.limit, 1.3 + zoom * 1.4);
        const focusLimit = Math.min(v.limit, 3 + zoom * 1.4);
        for (const m of v.starMeta.values()) {
          if (!m.name) continue;
          const mag = st.data[m.i * STAR_STRIDE + 2];
          const inFocus = m.con === v.focusCon;
          if (mag > (inFocus ? focusLimit : nameLimit)) continue;
          const d = mulMat3Vec(s.eqjToView, st.dirEqj(m.i));
          if (v.behindGround(d)) continue;
          if (atm) refract(d);
          const p = place(d, 8);
          const sub = inFocus || zoom > 1 ? starKind(m.spect, m.name) : undefined;
          if (p) want.push({ key: `s:${m.i}`, text: m.name, sub, kind: 'star', x: p.x, y: p.y, prio: 2 + mag, target: `star:${m.i}` });
        }
      }
    }
    if (v.layers.labels && v.layers.satellites && !v.world) {
      // Stations always; other satellites when bright enough to catch the eye.
      for (const sat of v.satellites.sats) {
        if (!sat.up || !sat.lit || sat.mag > Math.min(v.limit, sat.stdMag < 0 ? 9 : 3.5)) continue;
        const p = place(sat.dir, 8);
        if (p) want.push({ key: `u:${sat.norad}`, text: sat.name, sub: `${tx('uydu')} · ${num(sat.mag, 1)} ${tx('kadir')}`, kind: 'sat', x: p.x, y: p.y, prio: 1.5 + sat.mag * 0.1, target: `sat:${sat.norad}` });
      }
    }
    if (v.layers.labels && v.layers.meteors && !v.world) {
      for (const a of v.meteors.active) {
        const d = mulMat3Vec(s.eqjToView, Meteors.radiant(a.s));
        if (v.behindGround(d)) continue;
        if (atm) refract(d);
        const p = place(d, 8);
        if (p) want.push({ key: `m:${a.s.id}`, text: a.s.name, sub: tx`radyant · saatte ≈${Math.round(a.zhr)}`, kind: 'shower', x: p.x, y: p.y, prio: 1.8, target: `shower:${a.s.id}` });
      }
    }
    if (v.layers.labels && v.layers.deepsky) {
      for (const it of v.dso.items) {
        const o = it.obj;
        // Named while it can be seen (as a smudge or a picture), or when it is the selection.
        const picked = v.selected?.kind === 'dso' && v.selected.id === o.id;
        if (it.vis < 0.12 && !picked) continue;
        const d = mulMat3Vec(s.eqjToView, [it.c.x, it.c.y, it.c.z]);
        if (v.behindGround(d)) continue;
        if (atm) refract(d);
        const rpx = (v.dso.radiusDeg(it) * DEG) / v.look.radPerPx;
        const p = place(d, Math.min(80, Math.max(8, rpx * 0.5 + 6)));
        if (p) want.push({ key: `d:${o.id}`, text: o.name, kind: 'dso', x: p.x, y: p.y, prio: 2.5, target: `dso:${o.id}` });
      }
    }
    if (v.layers.names) {
      for (const c of v.constellations) {
        const d = mulMat3Vec(s.eqjToView, radecToVec(c.label[0] * DEG, c.label[1] * DEG));
        if (v.behindGround([d[0], d[1] - 0.02, d[2]])) continue;
        const p = place(d);
        const name = lang === 'tr' ? c.tr : c.la;
        // The Latin name under the Turkish one (the one star atlases use).
        const sub = lang === 'tr' && c.la !== c.tr ? c.la : undefined;
        if (p) want.push({ key: `k:${c.id}`, text: name.toLocaleUpperCase(locale), sub, kind: 'constellation', x: p.x, y: p.y, prio: c.id === v.focusCon ? 1.4 : 10 + c.rank });
      }
    }
    const focusKey = `k:${v.focusCon}`;
    // Greedy overlap removal by priority.
    want.sort((a, b) => a.prio - b.prio);
    const boxes: [number, number, number, number][] = [];
    const shown = new Set<string>();
    const sel = v.selected ? labelKey(v.selected) : '';
    for (const w of want) {
      // Widths of the spaced capitals as drawn (≈ 9 px a letter; the dim sub-line ≈ 6).
      const wpx = Math.max(w.text.length * 9.2, (w.sub?.length ?? 0) * 6.2) + 8;
      const x0 = w.kind === 'cardinal' || w.kind === 'constellation' ? w.x - wpx / 2 : w.x;
      const box: [number, number, number, number] = [x0, w.y - 10, x0 + wpx, w.y + (w.sub ? 22 : 10)];
      if (w.key !== sel && boxes.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue;
      // Never over the interface: the top line (readout, layer switches), the side panels and the credits.
      if (w.key !== sel && (box[2] > W || box[0] < 0 || onMenu(box[0], box[1], box[2] - box[0], box[3] - box[1]))) continue;
      boxes.push(box);
      shown.add(w.key);
      let item = this.pool.get(w.key);
      if (!item) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'label sf-label';
        el.tabIndex = -1;
        el.dataset.kind = w.kind;
        el.innerHTML = '<span class="sf-l-name"></span><span class="sf-l-sub"></span>';
        (el.firstElementChild as HTMLElement).textContent = w.text;
        if (w.target) el.dataset.target = w.target;
        this.labelsEl.append(el);
        item = { key: w.key, el, w: wpx, sub: '' };
        this.pool.set(w.key, item);
      }
      const sub = w.sub ?? '';
      if (item.sub !== sub) {
        item.sub = sub;
        (item.el.lastElementChild as HTMLElement).textContent = sub;
        item.el.dataset.sub = String(!!sub);
      }
      item.el.dataset.visible = 'true';
      item.el.dataset.state = w.key === sel ? 'selected' : '';
      if (w.kind === 'constellation') item.el.dataset.focus = String(w.key === focusKey);
      item.el.style.transform = `translate3d(${Math.round(x0)}px, ${Math.round(w.y - 10)}px, 0)`;
    }
    for (const [k, item] of this.pool) {
      if (!shown.has(k)) item.el.dataset.visible = 'false';
    }
  }

  // ---- Card -------------------------------------------------------------------------------

  private fmtTime(d: Date | null): string {
    if (!d) return '—';
    // A day of the Moon lasts a month: the date says more there than the hour.
    if (this.view.world) return d.toLocaleString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const off = this.offsetMin(d);
    return new Date(d.getTime() + off * 60000).toLocaleTimeString(locale, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
  }

  private conName(id: string): string {
    if (!this.conNames.size) for (const c of this.view.constellations) this.conNames.set(c.id, lang === 'tr' ? c.tr : c.la);
    return this.conNames.get(id) ?? id;
  }

  private passages = new Map<string, { at: number; p: Passage }>();

  /** Rising, highest point and setting on the world stood on; worked out again every twenty minutes of its clock. */
  private passageRows(what: SkyBodyId | Vec3, alt: number): [string, string][] {
    const v = this.view;
    const key = `${v.world!.id} ${String(what)}`;
    const now = v.sky!.date.getTime();
    let c = this.passages.get(key);
    if (!c || Math.abs(now - c.at) > 20 * 60_000) {
      c = { at: now, p: worldPassage(v.world!.world, what, v.sky!.date, v.site) };
      if (this.passages.size > 50) this.passages.clear();
      this.passages.set(key, c);
    }
    const { rise, transit, set } = c.p;
    if (!rise && !set) return [[tx('Doğuş · batış'), alt > 0 ? tx('Buradan hiç batmaz') : tx('Buradan hiç doğmaz')]];
    return [
      [tx('Doğuş'), `${this.fmtTime(rise)} UTC`],
      [tx('En yüksek'), `${this.fmtTime(transit)} UTC`],
      [tx('Batış'), `${this.fmtTime(set)} UTC`],
    ];
  }

  /** The ground stood on, on the Moon and Mars. */
  private renderPlace(): void {
    const v = this.view;
    const w = v.world;
    if (!w) {
      this.card.dataset.open = 'false';
      return;
    }
    const s = v.sky!;
    const h = solarHour(s);
    const m = Math.floor(h * 60);
    const rows: [string, string][] = [
      [tx('Enlem · boylam'), `${num(Math.abs(w.site.latDeg), 3)}° ${w.site.latDeg >= 0 ? tx('K') : tx('G')} · ${num(w.site.lonDeg, 3)}° ${tx('D')}`],
      [tx('İniş'), new Date(w.landed).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })],
      [tx('Güneş saati'), `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`],
      [tx('Güneş\'in yüksekliği'), fmtDeg(s.bodies.Sun.alt)],
      [tx('Dünya\'nın yüksekliği'), fmtDeg(s.bodies.Earth.alt)],
    ];
    this.card.innerHTML = `
      <div class="galaxy-card-head"><p class="galaxy-card-type">${esc(`${BODY_NAMES[w.world]} · ${w.region}`)}</p><button type="button" class="btn-icon" data-close aria-label="${tx('Kapat')}">${icon('close')}</button></div>
      <h3>${esc(w.name)}</h3>
      <dl class="galaxy-card-stats">${rows.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>
      <p class="sf-note">${esc(w.text)}</p>
      <p class="sf-note">${esc(w.source)}</p>
      <p class="sf-note">${esc(WORLD_NOTE[w.world])}</p>
      <div class="sf-actions"><button type="button" class="pill" data-space="${w.world.toLowerCase()}">${icon('planet')}${tx('Uzayda göster')}</button></div>`;
    this.card.dataset.open = 'true';
  }

  private renderCard(): void {
    const v = this.view;
    const t = v.selected;
    if (!t || !v.sky) {
      this.card.dataset.open = 'false';
      return;
    }
    if (t.kind === 'place') return this.renderPlace();
    const s = v.sky;
    const rows: [string, string][] = [];
    let title = '';
    let type = '';
    let note = '';
    let blurb = '';
    let actions = '';
    const dir = v.dirOf(t)!;
    const aa = altAz(dir);
    if (t.kind === 'body') {
      const b = s.bodies[t.id];
      title = BODY_NAMES[t.id];
      type = t.id === 'Sun' ? tx('Yıldız · G2V') : t.id === 'Moon' ? tx('Uydu') : tx('Gezegen');
      const diam = (2 * b.radius) / DEG;
      rows.push([tx('Parlaklık'), `${num(b.mag, 1)} ${tx('kadir')}`]);
      rows.push([tx('Görünen çap'), diam >= 1 / 60 ? `${num(diam * 60, 1)}′` : `${num(diam * 3600, 1)}″`]);
      rows.push([tx('Uzaklık'), b.distKm > 5e6 ? `${num(b.distKm / 149_597_870.7, 3)} AU` : `${Math.round(b.distKm).toLocaleString(locale)} km`]);
      if (t.id !== 'Sun') rows.push([tx('Aydınlanan kısım'), `%${Math.round(b.phase * 100)}`]);
      if (v.world) rows.push(...this.passageRows(t.id, b.alt));
      else {
        const rts = riseTransitSet(t.id, s.date, v.site);
        rows.push([tx('Doğuş · geçiş · batış'), `${this.fmtTime(rts.rise)} · ${this.fmtTime(rts.transit)} · ${this.fmtTime(rts.set)}`]);
      }
      rows.push([tx('Takımyıldız'), this.conName(constellationAt(b.ra, b.dec))]);
      rows.push([tx('Sağ açıklık (J2000)'), fmtRa(b.ra)]);
      rows.push([tx('Dik açıklık (J2000)'), fmtDeg(b.dec)]);
      if (!v.world && t.id !== 'Sun' && t.id !== 'Moon') blurb = `${planetLook(t.id, b.mag)}.`;
      if (t.id === 'Sun') note = tx('Güneş\'e asla doğrudan veya filtresiz bir aletle bakmayın.');
      actions = `<button type="button" class="pill" data-space="${t.id.toLowerCase()}">${icon('planet')}${tx('Uzayda göster')}</button>`;
    } else if (t.kind === 'dso') {
      const it = v.dso.get(t.id)!;
      const o = it.obj;
      title = o.name;
      type = o.facts?.type ?? dsoKindName(o.kind);
      const ra = o.ra / 15;
      if (o.mag < 90) rows.push([tx('Parlaklık (toplam)'), `${num(o.mag, 1)} ${tx('kadir')}`]);
      if (o.majArcmin > 0) {
        const f = (a: number) => (a >= 60 ? `${num(a / 60, 1)}°` : `${num(a, a < 10 ? 1 : 0)}′`);
        rows.push([tx('Görünen boyut'), o.minArcmin && Math.abs(o.minArcmin - o.majArcmin) > 0.5 ? `${f(o.majArcmin)} × ${f(o.minArcmin)}` : f(o.majArcmin)]);
      }
      const ly = o.distPc * LY_PER_PC;
      rows.push([tx('Uzaklık'), ly >= 1e6 ? `${num(ly / 1e6, ly >= 1e7 ? 0 : 1)} ${tx('milyon ışık yılı')}` : `${Math.round(ly).toLocaleString(locale)} ${tx('ışık yılı')}`]);
      rows.push([tx('Takımyıldız'), this.conName(constellationAt(ra, o.dec))]);
      const rs = starRiseSet(ra, o.dec, v.site);
      if (v.world) rows.push(...this.passageRows(radecToVec(o.ra * DEG, o.dec * DEG), aa.alt));
      else if (rs.circumpolar) rows.push([tx('Doğuş · batış'), tx('Hiç batmaz (kutup çevresi)')]);
      else if (rs.neverRises) rows.push([tx('Doğuş · batış'), tx('Bu enlemden hiç doğmaz')]);
      else {
        let dh = (ra - s.lst) % 24;
        if (dh < -12) dh += 24;
        if (dh > 12) dh -= 24;
        const ms = (h: number) => new Date(s.date.getTime() + h * 0.99726957 * 3600e3);
        rows.push([tx('Doğuş · geçiş · batış'), `${this.fmtTime(ms(dh - rs.semiArcH))} · ${this.fmtTime(ms(dh))} · ${this.fmtTime(ms(dh + rs.semiArcH))}`]);
      }
      rows.push([tx('Sağ açıklık (J2000)'), fmtRa(ra)]);
      rows.push([tx('Dik açıklık (J2000)'), fmtDeg(o.dec)]);
      const seen = o.mag >= 90 ? tx('Çıplak gözle görünmez; fotoğraf teleskopla veya uzun pozlamayla çekilmiş.') : it.glow > 0.3 ? tx('Bu gökte çıplak gözle seçilir.') : tx('Bu gökte çıplak gözle seçilmez; karanlık bir yerde ve Ay yokken daha iyi görünür.');
      note = `${seen}${o.photo ? ' ' + (o.photo.measured ? tx('Fotoğrafın yönü, boyu ve yeri gökyüzü taramasıyla eşleştirildi.') : tx('Fotoğrafın yönü ölçülemedi, kuzeyi yukarıda varsayıldı.')) : ''}`;
      blurb = o.facts?.text ?? '';
      if (o.space !== false) actions = `<button type="button" class="pill" data-galaxy="${o.id}">${icon('planet')}${tx('Uzayda göster')}</button>`;
    } else if (t.kind === 'sat') {
      const sat = v.satellites.get(t.id);
      if (!sat) return;
      title = sat.name;
      type = tx('Yapay uydu');
      rows.push([tx('Parlaklık'), sat.lit ? `${num(sat.mag, 1)} ${tx('kadir')}` : tx("Dünya'nın gölgesinde (görünmez)")]);
      rows.push([tx('Yerden yükseklik'), `${Math.round(sat.heightKm).toLocaleString(locale)} km`]);
      rows.push([tx('Bize uzaklık'), `${Math.round(sat.rangeKm).toLocaleString(locale)} km`]);
      rows.push([tx('Yörünge süresi'), `${Math.round((2 * Math.PI) / sat.el.n / 60)} ${tx('dakika')}`]);
      rows.push([tx('Eğiklik'), fmtDeg(sat.el.i / DEG)]);
      rows.push(['NORAD', String(sat.norad)]);
      note = tx("Konum CelesTrak'ın güncel yörünge öğelerinden hesaplanır; uydular gün batımından sonraki bir iki saat Güneş ışığını yansıtırken görünür, Dünya'nın gölgesine girince söner.");
    } else if (t.kind === 'shower') {
      const sh = SHOWERS.find((x) => x.id === t.id)!;
      const zhr = showerZhr(sh, v.meteors.sunLon);
      title = sh.name;
      type = tx('Meteor yağmuru · radyant');
      rows.push([tx('Şu anki etkinlik (ZHR)'), tx`saatte ≈${Math.round(zhr)} (zirvede ${sh.zhr})`]);
      rows.push([tx('Zirve'), sh.peak]);
      rows.push([tx('Giriş hızı'), `${sh.v} km/s`]);
      rows.push([tx('Ana gök cismi'), sh.parent]);
      rows.push([tx('Takımyıldız'), this.conName(constellationAt(sh.raDeg / 15, sh.decDeg))]);
      rows.push([tx('Sağ açıklık (J2000)'), fmtRa(sh.raDeg / 15)]);
      rows.push([tx('Dik açıklık (J2000)'), fmtDeg(sh.decDeg)]);
      note = tx('ZHR, radyant tam tepedeyken kusursuz karanlık gökte bir saatte görülecek meteor sayısıdır. Radyant alçaldıkça ve gök aydınlandıkça daha azı görülür. Meteorlar radyanttan dışarı doğru uçar; gökyüzünün her yerinde görünebilir.');
    } else if (t.kind === 'gaia') {
      const tier = v.faint.get(t.tier);
      if (!tier) return;
      const i = t.i;
      const dx = tier.dir[i * 3];
      const dy = tier.dir[i * 3 + 1];
      const dz = tier.dir[i * 3 + 2];
      const ra = ((Math.atan2(dy, dx) / DEG / 15) % 24 + 24) % 24;
      const dec = Math.asin(Math.max(-1, Math.min(1, dz))) / DEG;
      const bv = tier.bv[i];
      const plx = tier.plx[i];
      title = tx('Sönük yıldız');
      type = tx('Yıldız · Gaia DR3 kataloğu');
      rows.push([tx('Parlaklık (V)'), `${num(tier.vmag[i], 2)} ${tx('kadir')}`]);
      if (plx > 0) rows.push([tx('Uzaklık'), `${Math.round((1000 / plx) * LY_PER_PC).toLocaleString(locale)} ${tx('ışık yılı')}`]);
      rows.push([tx('Renk (B−V) · sıcaklık'), `${num(bv, 2)} · ≈${Math.round(bvToKelvin(bv) / 100) * 100} K`]);
      rows.push([tx('Takımyıldız'), this.conName(constellationAt(ra, dec))]);
      rows.push([tx('Sağ açıklık (J2000)'), fmtRa(ra)]);
      rows.push([tx('Dik açıklık (J2000)'), fmtDeg(dec)]);
      note = tx('Çıplak gözle görülemeyecek kadar sönük; dürbün veya küçük bir teleskopla görünür. Konum ve uzaklık ESA Gaia uydusunun ölçümlerinden.');
    } else if (t.kind === 'star') {
      const m = v.starMeta.get(t.i);
      const st = v.stars!;
      const o = t.i * STAR_STRIDE;
      const mag = st.data[o + 2];
      const bv = st.data[o + 3];
      const ra = (st.data[o] / DEG / 15 + 24) % 24;
      const dec = st.data[o + 1] / DEG;
      title = m?.name || m?.designation || (m?.hip ? `HIP ${m.hip}` : tx('Yıldız'));
      type = [tx('Yıldız'), m?.spect].filter(Boolean).join(' · ');
      if (m?.name && m.designation) rows.push([tx('Bayer / Flamsteed'), m.designation]);
      rows.push([tx('Parlaklık (V)'), `${num(mag, 2)} ${tx('kadir')}`]);
      if (m?.distPc) rows.push([tx('Uzaklık'), `${num(m.distPc * LY_PER_PC, m.distPc * LY_PER_PC < 100 ? 1 : 0)} ${tx('ışık yılı')}`]);
      rows.push([tx('Renk (B−V) · sıcaklık'), `${num(bv, 2)} · ≈${Math.round(bvToKelvin(bv) / 100) * 100} K`]);
      rows.push([tx('Takımyıldız'), this.conName(m?.con || constellationAt(ra, dec))]);
      const rs = starRiseSet(ra, dec, v.site);
      if (v.world) rows.push(...this.passageRows(radecToVec(ra * 15 * DEG, dec * DEG), aa.alt));
      else if (rs.circumpolar) rows.push([tx('Doğuş · batış'), tx('Hiç batmaz (kutup çevresi)')]);
      else if (rs.neverRises) rows.push([tx('Doğuş · batış'), tx('Bu enlemden hiç doğmaz')]);
      else {
        // Transit when the local sidereal time equals the RA; sidereal → solar hours × 0.99727.
        let dh = (ra - s.lst) % 24;
        if (dh < -12) dh += 24;
        if (dh > 12) dh -= 24;
        const ms = (h: number) => new Date(s.date.getTime() + h * 0.99726957 * 3600e3);
        rows.push([tx('Doğuş · geçiş · batış'), `${this.fmtTime(ms(dh - rs.semiArcH))} · ${this.fmtTime(ms(dh))} · ${this.fmtTime(ms(dh + rs.semiArcH))}`]);
      }
      rows.push([tx('Sağ açıklık (J2000)'), fmtRa(ra)]);
      rows.push([tx('Dik açıklık (J2000)'), fmtDeg(dec)]);
      if (m?.hip) rows.push(['Hipparcos', `HIP ${m.hip}`]);
    }
    rows.splice(1, 0, [tx('Yükseklik · azimut'), `${fmtDeg(aa.alt)} · ${fmtDeg(aa.az, false)}`]);
    const track = `<button type="button" class="pill" data-track aria-pressed="${v.tracking}">${icon('target')}${v.tracking ? tx('Takibi bırak') : tx('Takip et')}</button>`;
    const zoom = `<button type="button" class="pill" data-zoom>${icon('search')}${tx('Yakınlaştır')}</button>`;
    this.card.innerHTML = `
      <div class="galaxy-card-head"><p class="galaxy-card-type">${esc(type)}</p><button type="button" class="btn-icon" data-close aria-label="${tx('Kapat')}">${icon('close')}</button></div>
      <h3>${esc(title)}</h3>
      <dl class="galaxy-card-stats">${rows.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>
      ${blurb ? `<p class="sf-note">${esc(blurb)}</p>` : ''}
      ${note ? `<p class="${t.kind === 'body' ? 'sf-warn' : 'sf-note'}">${esc(note)}</p>` : ''}
      <div class="sf-actions">${track}${zoom}${actions}</div>`;
    this.card.dataset.open = 'true';
  }
}

/** Label key of a selection (matches the keys updateLabels uses). */
function labelKey(t: SurfaceTarget): string {
  switch (t.kind) {
    case 'body':
      return `b:${t.id}`;
    case 'dso':
      return `d:${t.id}`;
    case 'sat':
      return `u:${t.id}`;
    case 'shower':
      return `m:${t.id}`;
    case 'gaia':
      return `g:${t.tier}:${t.i}`;
    case 'place':
      return 'place';
    default:
      return `s:${t.i}`;
  }
}

/** "kind:id" (label and guide rows) → a target. */
export function parseTarget(s: string): SurfaceTarget {
  const [kind, id] = s.split(':');
  if (kind === 'body') return { kind: 'body', id: id as SkyBodyId };
  if (kind === 'dso') return { kind: 'dso', id };
  if (kind === 'sat') return { kind: 'sat', id: Number(id) };
  if (kind === 'shower') return { kind: 'shower', id };
  return { kind: 'star', i: Number(id) };
}

/** Compass points for the direction picker: short name, full name, azimuth. */
const COMPASS: [string, string, number][] = [
  [tx('K'), tx('Kuzey'), 0],
  [tx('KD'), tx('Kuzeydoğu'), 45],
  [tx('D'), tx('Doğu'), 90],
  [tx('GD'), tx('Güneydoğu'), 135],
  [tx('G'), tx('Güney'), 180],
  [tx('GB'), tx('Güneybatı'), 225],
  [tx('B'), tx('Batı'), 270],
  [tx('KB'), tx('Kuzeybatı'), 315],
];

const BORTLE_NOTES = [
  tx('1 — Kusursuz karanlık gök: Samanyolu gölge düşürür, zodyak ışığı belirgin.'),
  tx('2 — Gerçekten karanlık: Samanyolu yapılı, bulutlar yalnızca siluet.'),
  tx('3 — Kırsal: ufukta hafif ışık kubbeleri, Samanyolu hâlâ ayrıntılı.'),
  tx('4 — Kırsal–banliyö geçişi: Samanyolu tepe noktasında belirgin, ufukta soluk.'),
  tx('5 — Banliyö: Samanyolu zayıf, ufuk boyunca ışık kirliliği.'),
  tx('6 — Parlak banliyö: Samanyolu yalnızca tepede ve güçlükle seçilir.'),
  tx('7 — Banliyö–şehir geçişi: gökyüzü grimsi beyaz, Samanyolu görünmez.'),
  tx('8 — Şehir: yalnızca parlak takımyıldızlar seçilir.'),
  tx('9 — Şehir merkezi: yalnızca en parlak yıldızlar, Ay ve gezegenler.'),
];

