import { Vector3 } from 'three';
import type { Earth } from '../bodies/Earth';
import { SECONDS_PER_DAY } from '../config/astro';
import { chanceAt, fetchKp, fetchOval, geomagneticLat, kpAt, kpDays, KP_HOURS, kpOverhead, stormLevel, type KpStep, type OvalMap } from '../core/spaceWeather';
import { bodyAltitude } from '../core/skyEvents';
import { locale, pct, tx } from '../i18n/core.ts';
import type { UiContext } from './context';
import type { DrillGroup, DrillSection } from './DrillMenu';
import type { EventCard } from './Events';
import { fixed, num } from './format';
import type { SearchItem } from './Search';
import { Stage } from './stage';

const HOUR = 3_600_000;
/** NOAA writes the map anew every five minutes; the index every three hours. */
const FRESH = 10 * 60_000;
/** The map is of now: with the clock further away it is not shown. */
const NEAR_NOW = 3 / 24;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dayFmt = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
const clockFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
const hourFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });

/** The index in a word: NOAA's storm scale from Kp 5 on. */
function word(kp: number): string {
  const g = stormLevel(kp);
  if (g) return tx`fırtına G${g}`;
  return kp >= 4 ? tx('hareketli') : tx('sakin');
}
const color = (kp: number) => (stormLevel(kp) >= 3 ? '#ff5a4a' : stormLevel(kp) ? '#ff9c52' : kp >= 4 ? '#f2d25e' : '#6fd58c');

/**
 * "Uzay havası": how stirred the Earth's magnetic field is now and is expected to be, where the polar lights
 * stand at this moment, and whether they can be seen from the observer's place. Live from NOAA.
 */
export class SpaceWeather {
  private readonly stage: Stage;
  private on = false;
  private token = 0;
  private kp: KpStep[] = [];
  private oval: OvalMap | null = null;
  private readAt = 0;
  private loading: Promise<boolean> | null = null;
  private failed = false;

  constructor(
    private readonly ctx: UiContext,
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    this.stage = new Stage(ctx);
    ctx.selection.onSelect((e) => {
      if (this.on && this.carded && e && e.id !== 'earth') this.dropCard();
    });
    ctx.engine.onFrame(() => this.follow());
  }

  private get earth(): Earth {
    return this.ctx.nav.entry('earth')!.body as Earth;
  }

  private carded = false;

  refresh: () => void = () => undefined;

  readonly section: DrillSection = {
    id: 'weather',
    title: tx('Uzay havası'),
    hint: tx('Kutup ışıkları şu an nerede, manyetik fırtına var mı, senin göğünden görünür mü (V)'),
    live: true,
    fill: () => this.groups(),
    has: (id) => id.startsWith('sw:'),
    empty: tx('NOAA’dan okunuyor…'),
    onOpen: (open) => {
      if (open) void this.enter();
      else this.leave();
    },
  };

  private groups(): DrillGroup[] {
    const now = Date.now();
    if (!this.kp.length && !this.oval) return this.failed ? [{ rows: [{ id: 'sw:retry', name: tx('NOAA’ya ulaşılamadı'), note: tx('Yeniden denemek için dokun'), run: () => void this.enter(true) }] }] : [];
    const cur = kpAt(this.kp, now);
    const { offsetMin } = this.ctx.place();
    const show = () => void this.enter(true);
    const today = new Date(now + offsetMin(new Date(now)) * 60_000).toISOString().slice(0, 10);
    return [
      {
        title: tx('Şu an'),
        rows: [
          ...(cur ? [{ id: 'sw:now', name: tx('Manyetik etkinlik'), swatch: color(cur.kp), meta: `Kp ${fixed(cur.kp, 1)}`, tag: word(cur.kp), run: show }] : []),
          ...(this.oval ? [{ id: 'sw:oval', name: tx('Kutup ışıkları haritası'), swatch: '#6fd58c', meta: hourFmt.format(new Date(this.oval.at.getTime() + offsetMin(this.oval.at) * 60_000)), run: show }] : []),
        ],
      },
      {
        title: tx('Beklenen en yüksek'),
        rows: kpDays(this.kp, now, offsetMin).map((d) => ({
          id: `sw:${d.day.toISOString().slice(0, 10)}`,
          name: d.day.toISOString().slice(0, 10) === today ? tx('Bugün') : dayFmt.format(d.day),
          swatch: color(d.kp),
          meta: `Kp ${fixed(d.kp, 1)}`,
          tag: word(d.kp),
          run: show,
        })),
      },
    ];
  }

  searchItems(): SearchItem[] {
    const group = tx('Uzay havası');
    const go = () => void this.enter(true);
    return [
      { id: 'sw:oval', name: tx('Kutup ışıkları şu an nerede?'), group, words: 'aurora borealis kuzey ışıkları northern lights', quiet: true, go },
      { id: 'sw:now', name: tx('Manyetik fırtına ve Kp'), group, words: 'space weather solar storm güneş fırtınası jeomanyetik geomagnetic', quiet: true, go },
    ];
  }

  get currentId(): string | null {
    return this.on ? 'weather' : null;
  }

  get currentTitle(): string | null {
    return this.on ? tx('Uzay havası') : null;
  }

  open(id: string): boolean {
    if (id !== 'weather') return false;
    void this.enter(true);
    return true;
  }

  // ---- In and out ----------------------------------------------------------------------------

  private read(): Promise<boolean> {
    if (Date.now() - this.readAt < FRESH && this.kp.length && this.oval) return Promise.resolve(true);
    this.loading ??= Promise.allSettled([fetchKp(), fetchOval()])
      .then(([kp, oval]) => {
        if (kp.status === 'fulfilled' && kp.value.length) this.kp = kp.value;
        if (oval.status === 'fulfilled' && oval.value) this.oval = oval.value;
        this.failed = !this.kp.length && !this.oval;
        if (!this.failed) this.readAt = Date.now();
        return !this.failed;
      })
      .finally(() => (this.loading = null));
    return this.loading;
  }

  /** Opened from the menu, or asked for by one of its rows. */
  private async enter(asked = false): Promise<void> {
    if (this.on && !asked) return;
    const { ctx } = this;
    if (ctx.playground?.active) ctx.playground.exit();
    const first = !this.on;
    this.on = true;
    this.openList();
    const token = ++this.token;
    if (first) {
      this.stage.enter();
      const time = ctx.engine.time;
      time.setNow();
      time.setRate(1 / SECONDS_PER_DAY);
      if (time.paused) time.togglePause();
    }
    const ok = await this.read();
    if (token !== this.token || !this.on) return;
    this.refresh();
    if (!ok) return void ctx.notice?.(tx('Uzay havası verisine şu an ulaşılamıyor.'));
    if (this.oval) this.earth.showOval(this.oval.chance);
    this.carded = true;
    ctx.engine.rig.keepFocus = true;
    ctx.showEvent?.(this.card());
    ctx.selection.select(ctx.nav.entry('earth')!);
    this.mark('sw:now');
    await ctx.scaleTransition.settled();
    await ctx.engine.nextFrame(() => undefined);
    if (token !== this.token) return;
    // Over the pole of the observer's half, with their side of the world towards the camera.
    const { site } = ctx.place();
    const south = site.latDeg < 0;
    const { rig, camera } = ctx.engine;
    const narrow = camera.aspect < 1 ? Math.min(1 / camera.aspect, 2.2) * 0.9 : 1;
    await rig.flyTo(this.earth, { distance: this.earth.getRadius() * 4.4 * narrow, direction: this.earth.surfaceDirection(south ? -58 : 58, site.lonDeg, new Vector3()) });
  }

  private dropCard(): void {
    this.carded = false;
    this.ctx.engine.rig.keepFocus = false;
    this.ctx.showEvent?.(null);
  }

  private leave(): void {
    if (!this.on) return;
    this.on = false;
    this.token++;
    this.earth.showOval(null);
    this.dropCard();
    if (this.stage.leave() && !this.ctx.views.moving) void this.ctx.nav.home();
  }

  /** The lights of now belong to now. */
  private follow(): void {
    if (!this.oval || this.ctx.engine.time === undefined) return;
    this.earth.ovalOfNow = Math.abs(this.ctx.engine.time.jd - (Date.now() / 86_400_000 + 2440587.5)) < NEAR_NOW;
  }

  // ---- The card ------------------------------------------------------------------------------

  private chart(now: number): string {
    const { offsetMin } = this.ctx.place();
    const from = now - 3 * 24 * HOUR;
    const steps = this.kp.filter((s) => s.time.getTime() + KP_HOURS * HOUR > from);
    const bars = steps
      .map((s) => {
        const t = s.time.getTime();
        const here = now >= t && now < t + KP_HOURS * HOUR;
        const label = `${clockFmt.format(new Date(t + offsetMin(s.time) * 60_000))} · Kp ${fixed(s.kp, 1)} · ${s.known ? tx('ölçüm') : tx('beklenen')}`;
        return `<i title="${esc(label)}" style="--h:${Math.max(3, (s.kp / 9) * 100).toFixed(0)}%;--c:${color(s.kp)}"${s.known ? '' : ' data-ahead'}${here ? ' data-now' : ''}></i>`;
      })
      .join('');
    return `<section class="kp"><h3>${esc(tx('Kp: son 3 gün ve beklenen'))}</h3><div class="kp-bars" role="img" aria-label="${esc(tx('Kp dizininin son üç günü ve önümüzdeki günler için beklenen değeri'))}">${bars}</div><p class="panel-src">${esc(tx('Her çubuk 3 saat; soluklar tahmindir, çerçeveli olan şu andır. Yatay çizgi Kp 5: fırtına sınırı.'))}</p></section>`;
  }

  private card(): EventCard {
    const now = Date.now();
    const cur = kpAt(this.kp, now);
    const { site, name, offsetMin } = this.ctx.place();
    const mag = geomagneticLat(site.latDeg, site.lonDeg);
    const need = kpOverhead(mag);
    const c = this.oval && chanceAt(this.oval, site.latDeg, site.lonDeg);
    const dark = bodyAltitude('Sun', site)(new Date(now)) < -8;
    const local = (d: Date) => hourFmt.format(new Date(d.getTime() + offsetMin(d) * 60_000));
    const lead = cur
      ? stormLevel(cur.kp)
        ? tx('Dünya’nın manyetik alanı şu an çalkantılı: kutup ışıkları alışılmış yerinden aşağı enlemlere iner.')
        : tx('Dünya’nın manyetik alanı şu an sakin: kutup ışıkları kutupların çevresindeki dar halkada kalır.')
      : '';
    let here: string;
    if (!c) here = '';
    else if (c.over >= 5) here = dark ? tx`${name} göğünde şu an kutup ışığı olabilir: hava açıksa dışarı çık, kutup yönüne bak.` : tx`${name} üzerinde kutup ışığı olabilir, ama gökyüzü şu an aydınlık.`;
    else if (c.near >= 10) here = dark ? tx`${name} göğünde tepede beklenmiyor; kutup yönünde, ufka yakın görünebilir.` : tx`${name} göğünde en çok ufka yakın görünebilirdi, ama gökyüzü şu an aydınlık.`;
    else here = tx`${name} göğünden şu an görünmesi beklenmiyor.`;
    const often = need > 9 ? tx`Oval, buranın tepesine Kp 9’da bile inmez. En güçlü fırtınalarda (Mayıs 2024’te Türkiye’de olduğu gibi) ufukta kızıllık görülebilir.` : tx`Ovalin kenarı buranın tepesine yaklaşık Kp ${fixed(need, 1)} olunca gelir.`;
    const stats: [string, string][] = [
      ...(cur ? [[tx('Kp şu an'), `${fixed(cur.kp, 1)} · ${word(cur.kp)}`] as [string, string]] : []),
      ...(this.kp.length ? [[tx('Beklenen en yüksek'), `Kp ${fixed(Math.max(...kpDays(this.kp, now, offsetMin).map((d) => d.kp)), 1)}`] as [string, string]] : []),
      ...(c ? [[tx`${name}, tepede`, pct(c.over)], [tx`${name}, ufka doğru`, pct(c.near)]] as [string, string][] : []),
      [tx('Manyetik enlemi'), `${num(mag, 0)}°`],
    ];
    return {
      body: 'earth',
      html: `
      <header>
        <p class="panel-type">${esc(tx('Uzay havası'))}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(tx('Kutup ışıkları'))}</h2>
        <p class="panel-sub" data-event-live></p>
        <p class="ct-lead">${esc(lead)}</p>
      </header>
      <dl class="ct-main ev-stats">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="prose"><p>${esc(here)} ${esc(often)}</p></div>
      ${this.kp.length ? this.chart(now) : ''}
      <div class="prose"><p>${esc(tx('Haritada yeşil düşük, sarı orta, kırmızı yüksek olasılıktır; ince çizgi %5 sınırıdır. Gece yarısındaki perdeler bu haritaya göre çizilir, kıvrımları temsilîdir. Kp, yer istasyonlarının ölçtüğü manyetik çalkantının 0–9 arası özetidir.'))}</p></div>
      <p class="panel-src">${esc(tx`Kaynak: NOAA Uzay Hava Durumu Tahmin Merkezi (Kp ve OVATION modeli). Olasılıklar modelin kestirimidir; bulutu ve ışık kirliliğini hesaba katmaz.`)}${this.oval ? ` ${esc(tx`Harita saat ${local(this.oval.at)} için; saatler ${name} saatidir.`)}` : ''}</p>`,
      act: () => undefined,
      live: () => (this.earth.ovalOfNow ? tx('Canlı veri, şu anın haritası') : tx('Saat şu andan uzakta: harita gizlendi')),
    };
  }
}
