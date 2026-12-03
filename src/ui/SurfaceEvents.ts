import type { Engine } from '../core/Engine';
import { dateToJulian } from '../core/Time';
import { findEvents, type SkyEvent } from '../surface/events';
import type { SurfaceView } from '../surface/SurfaceView';
import { icon } from './icons';
import { locale, tx } from '../i18n/core.ts';

/**
 * "Olaylar": what is coming up in the sky from the simulation's date — eclipses (with how they look
 * from this site, or where to go for the ones that miss it), transits, oppositions, greatest
 * elongations and the seasons. A row jumps there: the clock moves to just before the action and
 * slows down, the camera turns to the Sun / Moon / planet and keeps it in view.
 * The search runs a year at a time between frames so the view never stalls.
 */

type Tab = 'eclipses' | 'planets' | 'seasons';

const YEARS = 12;
const BODY: Record<string, string> = {
  Mercury: tx('Merkür'),
  Venus: tx('Venüs'),
  Mars: 'Mars',
  Jupiter: tx('Jüpiter'),
  Saturn: tx('Satürn'),
  Uranus: tx('Uranüs'),
  Neptune: tx('Neptün'),
};
const SOLAR: Record<string, string> = {
  total: tx('Tam Güneş tutulması'),
  annular: tx('Halkalı Güneş tutulması'),
  partial: tx('Parçalı Güneş tutulması'),
};
const LUNAR: Record<string, string> = {
  total: tx('Tam Ay tutulması'),
  partial: tx('Parçalı Ay tutulması'),
  penumbral: tx('Yarı gölge Ay tutulması'),
};
const SEASON: Record<string, string> = {
  marEquinox: tx('Mart ekinoksu'),
  junSolstice: tx('Haziran gündönümü'),
  sepEquinox: tx('Eylül ekinoksu'),
  decSolstice: tx('Aralık gündönümü'),
};

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
const pct = (x: number) => `%${Math.round(x * 100)}`;
const deg = (x: number) => `${Math.round(x)}°`;
function dur(min: number): string {
  if (min < 60) {
    const m = Math.floor(min);
    const s = Math.round((min - m) * 60);
    return m ? tx`${m} dk ${s} sn` : tx`${s} sn`;
  }
  return tx`${Math.floor(min / 60)} sa ${Math.round(min % 60)} dk`;
}
function latLon(lat: number, lon: number): string {
  const f = (x: number) => Math.abs(x).toLocaleString(locale, { maximumFractionDigits: 1 });
  return `${f(lat)}°${lat >= 0 ? tx('K') : tx('G')} ${f(lon)}°${lon >= 0 ? tx('D') : tx('B')}`;
}

export class SurfaceEvents {
  readonly el: HTMLElement;
  private readonly list: HTMLElement;
  private readonly status: HTMLElement;
  private events: SkyEvent[] = [];
  private tab: Tab = 'eclipses';
  private token = 0;
  private key = '';

  constructor(
    private readonly engine: Engine,
    private readonly view: SurfaceView,
    private readonly localTime: (d: Date) => string,
  ) {
    const el = document.createElement('section');
    el.className = 'galaxy-card sf-panel sf-events';
    el.dataset.open = 'false';
    el.setAttribute('aria-label', tx('Gökyüzü olayları'));
    el.innerHTML = tx`
      <div class="galaxy-card-head"><p class="galaxy-card-type">Gökyüzü olayları</p><button type="button" class="btn-icon" data-close aria-label="Kapat">${icon('close')}</button></div>
      <div class="segmented sf-tabs" role="tablist">
        <button type="button" role="tab" data-tab="eclipses">Tutulmalar</button>
        <button type="button" role="tab" data-tab="planets">Gezegenler</button>
        <button type="button" role="tab" data-tab="seasons">Mevsimler</button>
      </div>
      <p class="sf-note" data-status></p>
      <ol class="sf-events-list" data-list></ol>`;
    this.list = el.querySelector('[data-list]') as HTMLElement;
    this.status = el.querySelector('[data-status]') as HTMLElement;
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab as Tab;
        this.render();
      }),
    );
    this.list.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const go = t.closest<HTMLElement>('[data-where]');
      const row = t.closest<HTMLElement>('[data-i]');
      if (!row) return;
      const ev = this.events[Number(row.dataset.i)];
      if (!ev) return;
      if (go && ev.where) {
        this.view.setSite(ev.where.lat, ev.where.lon, latLon(ev.where.lat, ev.where.lon));
      }
      this.jump(ev);
    });
    this.el = el;
  }

  get open(): boolean {
    return this.el.dataset.open === 'true';
  }

  setOpen(open: boolean): void {
    this.el.dataset.open = String(open);
    if (open) this.refresh();
  }

  /** Search again when the place or the year changed. */
  refresh(): void {
    const v = this.view;
    const from = new Date(Date.UTC(this.engine.time.date.getUTCFullYear(), this.engine.time.date.getUTCMonth(), 1));
    const key = `${v.site.latDeg.toFixed(2)},${v.site.lonDeg.toFixed(2)},${from.toISOString().slice(0, 7)}`;
    if (key === this.key) return this.render();
    this.key = key;
    this.events = [];
    const token = ++this.token;
    let year = 0;
    const step = () => {
      if (token !== this.token) return;
      const start = new Date(from.getTime() + year * 365.25 * 86_400_000);
      try {
        this.events.push(...findEvents(start, 1, { ...v.site }));
      } catch {
        /* a search that fails for an extreme site (the poles) only shortens the list */
      }
      year++;
      this.render(year < YEARS);
      if (year < YEARS) window.setTimeout(step, 0);
    };
    this.render(true);
    window.setTimeout(step, 0);
  }

  private jump(ev: SkyEvent): void {
    const time = this.engine.time;
    time.setJd(dateToJulian(ev.startTime));
    time.setRate(ev.rate);
    if (time.paused) time.togglePause();
    // One frame later, so the sky is computed for the new moment.
    const off = this.engine.onFrame(() => {
      off();
      const track = ev.kind !== 'season';
      this.view.select({ kind: 'body', id: ev.look }, { look: true, track, fov: ev.fov });
    });
  }

  private title(e: SkyEvent): string {
    switch (e.kind) {
      case 'solarLocal':
      case 'solarGlobal':
        return SOLAR[e.sub] ?? tx('Güneş tutulması');
      case 'lunar':
        return LUNAR[e.sub] ?? tx('Ay tutulması');
      case 'transit':
        return tx`${BODY[e.sub]} Güneş'in önünden geçiyor`;
      case 'opposition':
        return tx`${BODY[e.sub]} karşı konumda`;
      case 'elongation':
        return tx`${BODY[e.body ?? '']} en büyük uzanımda`;
      case 'season':
        return SEASON[e.sub] ?? e.sub;
    }
  }

  private detail(e: SkyEvent): string {
    switch (e.kind) {
      case 'solarLocal': {
        const parts = [tx`Buradan: ${pct(e.obscuration ?? 0)} örtülme`, tx`Güneş ${deg(e.altitude ?? 0)} yükseklikte`];
        if (e.minutes) parts.push(tx`tam evre ${dur(e.minutes)}`);
        if ((e.altitude ?? 0) <= 0) parts.push(tx`doruk ufkun altında`);
        return parts.join(' · ');
      }
      case 'solarGlobal':
        return e.where ? tx`Buradan görünmez · en iyi yer ${latLon(e.where.lat, e.where.lon)}` : tx`Buradan görünmez · kutup bölgelerinde`;
      case 'lunar':
        return [e.visible ? tx`Ay ${deg(e.altitude ?? 0)} yükseklikte, buradan görülür` : tx`Ay ufkun altında, buradan görülmez`, e.minutes ? tx`${e.sub === 'total' ? 'tam evre' : tx('süre')} ${dur(e.minutes)}` : ''].filter(Boolean).join(' · ');
      case 'transit':
        return [tx`süre ${dur(e.minutes ?? 0)}`, e.visible ? tx`Güneş ufkun üstünde` : tx`doruğunda Güneş ufkun altında`, tx`yalnızca güneş filtresiyle`].join(' · ');
      case 'opposition':
        return e.visible ? tx`Bütün gece gökte, yılın en parlak ve en yakın hâli` : tx`Bütün gece gökte, en parlak hâli (şu an ufkun altında)`;
      case 'elongation':
        return tx`Güneş'ten ${deg(e.elongation ?? 0)} uzakta · ${e.visibility === 'morning' ? tx('sabah, doğudan önce') : tx('akşam, batıda')}`;
      case 'season':
        return e.sub.endsWith('Equinox') ? tx`Gece ve gündüz eşit; Güneş tam doğudan doğar` : e.sub === 'junSolstice' ? tx`Kuzeyde en uzun gün` : tx`Kuzeyde en kısa gün`;
    }
  }

  private inTab(e: SkyEvent): boolean {
    if (this.tab === 'eclipses') return e.kind === 'solarLocal' || e.kind === 'solarGlobal' || e.kind === 'lunar' || e.kind === 'transit';
    if (this.tab === 'planets') return e.kind === 'opposition' || e.kind === 'elongation';
    return e.kind === 'season';
  }

  private render(searching = false): void {
    this.el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === this.tab)));
    const rows: string[] = [];
    let lastYear = -1;
    this.events.forEach((e, i) => {
      if (!this.inTab(e)) return;
      const y = e.time.getUTCFullYear();
      if (y !== lastYear) {
        rows.push(`<li class="sf-ev-year">${y}</li>`);
        lastYear = y;
      }
      const seen = e.kind === 'solarGlobal' || (e.kind === 'lunar' && !e.visible) ? 'false' : 'true';
      rows.push(`
        <li class="sf-ev" data-i="${i}" data-seen="${seen}">
          <button type="button" class="sf-ev-main">
            <span class="sf-ev-date">${esc(this.localTime(e.time))}</span>
            <span class="sf-ev-title">${esc(this.title(e))}</span>
            <span class="sf-ev-detail">${esc(this.detail(e))}</span>
          </button>
          ${e.where ? `<button type="button" class="pill sf-ev-go" data-where>${icon('mapPin')}${tx('Oraya git ve izle')}</button>` : ''}
        </li>`);
    });
    this.list.innerHTML = rows.join('');
    const v = this.view;
    this.status.textContent = searching
      ? tx`${v.siteName} için aranıyor…`
      : tx`${v.siteName} · önümüzdeki ${YEARS} yıl · bir satıra tıklayın: zaman oraya gider, gökyüzü olaya döner.`;
  }
}
