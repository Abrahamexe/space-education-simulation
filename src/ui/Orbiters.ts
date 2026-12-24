import { Vector3 } from 'three';
import type { CelestialBody } from '../bodies/CelestialBody';
import { EarthSwarm, SWARM_COLOR, SWARM_GROUPS, type SwarmGroup, type SwarmObject } from '../bodies/EarthSwarm';
import { SECONDS_PER_DAY } from '../config/astro';
import { visiblePasses, type Pass } from '../core/passes.ts';
import { dateToJulian, julianToDate } from '../core/Time';
import { locale, tx } from '../i18n/core.ts';
import { fetchTle, type TleElements } from '../spacecraft/LiveTle';
import type { UiContext } from './context';
import type { DrillGroup, DrillRow, DrillSection } from './DrillMenu';
import type { EventCard } from './Events';
import { fixed, num } from './format';
import type { SearchItem } from './Search';
import { Stage } from './stage';

const REAL = 1 / SECONDS_PER_DAY;
/** A minute a second: a low satellite goes round in an hour and a half of it. */
const RATE = 1 / 1440;
const PASS_DAYS = 10;
/** Elements older than this place a low satellite minutes off its time. */
const PASS_ELEMENT_DAYS = 5;

const GROUP: Record<SwarmGroup, { name: string; text: string; reach: number }> = {
  starlink: { name: 'Starlink', reach: 3.4, text: tx('SpaceX’in internet uyduları; yörüngedeki en büyük filo. Yeni fırlatılanlar gökte tren gibi dizili görünür, sonra kendi yörüngelerine dağılır.') },
  constellation: { name: tx('Öteki filolar'), reach: 4, text: tx('OneWeb, Kuiper, Iridium, Globalstar, Planet gibi, aynı işi birlikte yapan uydu filoları.') },
  navigation: { name: tx('Konum uyduları'), reach: 13, text: tx('GPS, Galileo, GLONASS, BeiDou, QZSS ve NavIC. Telefon, en az dördünün sinyalinin ne kadar yolda kaldığını ölçerek yerini bulur.') },
  geo: { name: tx('Yer sabit kuşak'), reach: 20, text: tx('Burada bir tur tam bir gün sürer; uydu yerdeki hep aynı noktanın üzerinde durur. Televizyon, haberleşme ve hava durumu uyduları bu halkadadır.') },
  station: { name: tx('Uzay istasyonları'), reach: 3, text: tx('İçinde sürekli insan yaşayan iki yer: ISS ve Tiangong.') },
  other: { name: tx('Öteki uydular'), reach: 5, text: tx('Gözlem, bilim ve haberleşme uyduları; aralarında çoktan susmuş olanlar da vardır.') },
  rocket: { name: tx('Roket gövdeleri'), reach: 5, text: tx('Uyduları taşıyıp yörüngede kalan boş üst kademeler: izlenen en büyük çöpler.') },
  debris: { name: tx('Enkaz'), reach: 4, text: tx('Çarpışma, patlama ve uydu vurma denemelerinin parçaları. Yalnızca yerden izlenebilen, yaklaşık 10 cm’den büyük olanlar burada; daha küçükleri çok daha fazladır.') },
};

/** Those people look for by name; brightness at 1000 km and half phase, for the passes. */
const KNOWN: readonly { norad: number; name: string; std: number; text: string }[] = [
  { norad: 25544, name: 'ISS', std: -1.8, text: tx('Uluslararası Uzay İstasyonu; 2000’den beri içinde hep insan var. Futbol sahası büyüklüğündedir, gökte uçaktan parlak, yanıp sönmeyen bir nokta olarak geçer.') },
  { norad: 48274, name: 'Tiangong', std: -0.8, text: tx('Çin’in üç modüllü uzay istasyonu; 2021’de kurulmaya başlandı.') },
  { norad: 20580, name: 'Hubble', std: 2.2, text: tx('1990’da fırlatılan uzay teleskobu. Yörüngesi az eğik olduğu için kuzey ülkelerinden ya çok alçakta görünür ya da hiç görünmez.') },
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dayFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const passDay = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
const POINTS = [tx('K'), tx('KD'), tx('D'), tx('GD'), tx('G'), tx('GB'), tx('B'), tx('KB')];
const point = (az: number) => POINTS[Math.round(az / 45) % 8];
const count = (n: number) => n.toLocaleString(locale);
const heightKm = (v: number) => `${count(Math.round(v / 10) * 10)} km`;

function around(minutes: number): string {
  return minutes < 100 ? tx`${num(minutes, 0)} dk` : tx`${num(minutes / 60, 1)} sa`;
}

/**
 * "Dünya çevresi": everything followed in orbit, group by group, at its true place and size of orbit;
 * any point can be clicked. For the stations: when they pass over the observer's place.
 */
export class Orbiters {
  private readonly swarm: EarthSwarm;
  private readonly stage: Stage;
  private on = false;
  private shown: string | null = null;
  private token = 0;
  private readonly elements = new Map<number, Promise<TleElements | null>>();
  private passes: Pass[] = [];

  constructor(
    private readonly ctx: UiContext,
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    this.stage = new Stage(ctx);
    this.swarm = new EarthSwarm(this.earth, ctx.engine.world);
    ctx.engine.add(this.swarm, 3, true);
    ctx.engine.addLate({ update: (f) => this.swarm.updateView(f) }, 1, true);
    ctx.nav.interceptAt = (x, y) => this.pick(x, y);
    ctx.selection.onSelect((e) => {
      if (this.shown && e && e.id !== 'earth') this.dropCard();
    });
  }

  private get earth(): CelestialBody {
    return this.ctx.nav.entry('earth')!.body as CelestialBody;
  }

  readonly section: DrillSection = {
    id: 'orbiters',
    title: tx('Dünya çevresi'),
    hint: tx('Uydular, istasyonlar ve enkaz gerçek yerlerinde; ISS’in üzerinden geçeceği saatler (I)'),
    live: true,
    fill: () => this.groups(),
    has: (id) => id.startsWith('or:'),
    onOpen: (open) => {
      if (open) void this.enter();
      else this.leave();
    },
  };

  private groups(): DrillGroup[] {
    const { counts, count: all } = this.swarm;
    const row = (id: string, name: string, swatch: string, n: number, run: () => void): DrillRow => ({ id: `or:${id}`, name, swatch, meta: n ? count(n) : '', run });
    return [
      { rows: [row('all', tx('Tümü'), '#dfe6ee', all, () => void this.showGroup(null)), ...SWARM_GROUPS.map((g) => row(g, GROUP[g].name, SWARM_COLOR[g], counts[g], () => void this.showGroup(g)))] },
      { title: tx('Üzerimden ne zaman geçer?'), rows: KNOWN.map((k) => ({ id: `or:${k.norad}`, name: k.name, swatch: SWARM_COLOR.station, meta: tx('geçişler'), run: () => void this.showKnown(k.norad) })) },
    ];
  }

  searchItems(): SearchItem[] {
    const group = tx('Dünya çevresi');
    return [
      { id: 'or:all', name: tx('Dünya çevresindeki uydular ve enkaz'), group, words: 'starlink gps satellite debris uydu', quiet: true, go: () => void this.showGroup(null) },
      ...SWARM_GROUPS.map((g) => ({ id: `or:${g}`, name: GROUP[g].name, group, quiet: true, go: () => void this.showGroup(g) })),
      ...KNOWN.map((k) => ({ id: `or:${k.norad}`, name: tx`${k.name} üzerimden ne zaman geçer?`, group, quiet: true, go: () => void this.showKnown(k.norad) })),
    ];
  }

  /** What is shown, for a link to it. */
  get currentId(): string | null {
    return this.on && this.shown ? `or-${this.shown}` : null;
  }

  get currentTitle(): string | null {
    return this.currentId && tx('Dünya çevresi');
  }

  open(id: string): boolean {
    const what = /^or-(\w+)$/.exec(id)?.[1];
    if (!what) return false;
    if (what === 'all') void this.showGroup(null);
    else if (what in GROUP) void this.showGroup(what as SwarmGroup);
    else if (KNOWN.some((k) => String(k.norad) === what)) void this.showKnown(Number(what));
    else return false;
    return true;
  }

  // ---- In and out ----------------------------------------------------------------------------

  /** The list was opened: the whole cloud, unless something of it was asked for. */
  private async enter(): Promise<void> {
    if (this.on) return;
    this.on = true;
    await this.showGroup(null);
  }

  private leave(): void {
    if (!this.on) return;
    this.on = false;
    this.token++;
    this.swarm.visible = false;
    this.dropCard();
    if (this.stage.leave() && !this.ctx.views.moving) void this.ctx.nav.home();
  }

  private dropCard(): void {
    if (!this.shown) return;
    this.shown = null;
    this.swarm.choose(null);
    this.ctx.engine.rig.keepFocus = false;
    this.ctx.showEvent?.(null);
  }

  /** Clock, scale and cloud ready; false if something else was chosen meanwhile. */
  private async ready(): Promise<boolean> {
    const { ctx } = this;
    if (ctx.playground?.active) ctx.playground.exit();
    const first = !this.stage.set;
    this.on = true;
    this.openList();
    const token = ++this.token;
    this.stage.enter();
    const time = ctx.engine.time;
    if (first) {
      time.setRate(RATE);
      if (time.paused) time.togglePause();
    }
    try {
      const fresh = !this.swarm.count;
      await this.swarm.load();
      // The counts are known now: the list is written again.
      if (fresh && this.on) this.refresh();
    } catch {
      ctx.notice?.(tx('Uydu listesi yüklenemedi.'));
      return false;
    }
    if (token !== this.token || !this.on) return false;
    this.swarm.visible = true;
    return true;
  }

  /** Set by the menu: writes the open list again. */
  refresh: () => void = () => undefined;

  private async showGroup(g: SwarmGroup | null): Promise<void> {
    if (!(await this.ready())) return;
    const token = this.token;
    this.swarm.show(g);
    this.swarm.choose(null);
    this.present(g ?? 'all', this.groupCard(g));
    await this.fly(g ? GROUP[g].reach : 5, token);
  }

  private async showKnown(norad: number): Promise<void> {
    if (!(await this.ready())) return;
    const token = this.token;
    this.swarm.show(null);
    const o = this.swarm.find(norad);
    this.swarm.choose(o);
    this.passes = [];
    this.present(String(norad), this.objectCard(o, norad));
    void this.findPasses(norad, token);
    await this.ctx.scaleTransition.settled();
    await this.ctx.engine.nextFrame(() => undefined);
    const at = this.swarm.chosenAt(this.ctx.engine.time.jd, new Vector3());
    await this.fly(3.2, token, at?.sub(this.earth.getRenderPosition(new Vector3())));
  }

  private present(id: string, card: EventCard): void {
    this.shown = id;
    this.ctx.engine.rig.keepFocus = true;
    this.ctx.showEvent?.(card);
    this.ctx.selection.select(this.ctx.nav.entry('earth')!);
    this.mark(`or:${id}`);
  }

  private async fly(radii: number, token: number, direction?: Vector3): Promise<void> {
    const { rig, camera } = this.ctx.engine;
    await this.ctx.scaleTransition.settled();
    await this.ctx.engine.nextFrame(() => undefined);
    if (token !== this.token) return;
    const narrow = camera.aspect < 1 ? Math.min(1 / camera.aspect, 2.2) * 0.9 : 1;
    await rig.flyTo(this.earth, { distance: this.earth.getRadius() * radii * narrow, direction: direction ?? camera.position.clone().sub(this.earth.getRenderPosition(new Vector3())) });
  }

  private pick(x: number, y: number): boolean {
    if (!this.on || !this.swarm.visible) return false;
    const { engine } = this.ctx;
    const o = this.swarm.pick(x, y, { jd: engine.time.jd, camera: engine.camera, width: window.innerWidth, height: window.innerHeight });
    if (!o) return false;
    const known = KNOWN.find((k) => k.norad === o.norad);
    const token = ++this.token;
    this.swarm.choose(o);
    this.passes = [];
    this.present(String(o.norad), this.objectCard(o, o.norad));
    if (known) void this.findPasses(o.norad, token);
    return true;
  }

  // ---- Passes --------------------------------------------------------------------------------

  private async findPasses(norad: number, token: number): Promise<void> {
    const k = KNOWN.find((x) => x.norad === norad)!;
    if (!this.elements.has(norad)) this.elements.set(norad, fetchTle(norad));
    const el = await this.elements.get(norad)!;
    if (!el) this.elements.delete(norad);
    // A frame for the card before the search takes its moment.
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
    if (token !== this.token) return;
    const slot = document.querySelector<HTMLElement>('[data-passes]');
    if (!slot) return;
    const now = new Date();
    if (!el || Math.abs(dateToJulian(now) - el.epochJd) > PASS_ELEMENT_DAYS) {
      slot.innerHTML = `<p>${esc(tx('Güncel yörünge verisine şu an ulaşılamıyor; geçiş saatleri eski veriyle dakikalarca kayardı, bu yüzden verilmiyor.'))}</p>`;
      return;
    }
    const { site, name, offsetMin } = this.ctx.place();
    // By the clock of that place.
    const there = (d: Date) => new Date(d.getTime() + offsetMin(d) * 60_000);
    this.passes = visiblePasses(el, site, k.std, now, PASS_DAYS, 8);
    if (!this.passes.length) {
      slot.innerHTML = `<p>${esc(tx`Önümüzdeki ${PASS_DAYS} günde ${name} göğünde görünen bir geçişi yok.`)}</p>`;
      return;
    }
    slot.innerHTML = this.passes
      .map((p, i) => `<button type="button" class="pass" data-event-act="pass:${i}"><b>${esc(passDay.format(there(p.start)))}</b><b>${clock.format(there(p.start))}–${clock.format(there(p.end))}</b><span>${esc(tx`${point(p.from.az)} yönünden ${point(p.to.az)} yönüne, en çok ${Math.round(p.top.alt)}° yüksekte`)}</span><i>${fixed(p.top.mag, 1)}</i></button>`)
      .join('');
  }

  // ---- Cards ---------------------------------------------------------------------------------

  private html(type: string, title: string, lead: string, stats: [string, string][], more: string, extra = ''): string {
    const off = Math.abs(this.ctx.engine.time.jd - this.swarm.epoch) > 30;
    return `
      <header>
        <p class="panel-type">${esc(type)}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(title)}</h2>
        <p class="panel-sub" data-event-live></p>
        ${lead ? `<p class="ct-lead">${esc(lead)}</p>` : ''}
      </header>
      <dl class="ct-main ev-stats">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${extra}
      ${more ? `<div class="prose"><p>${esc(more)}</p></div>` : ''}
      <p class="panel-src">${esc(tx`Yörünge öğeleri: ${dayFmt.format(julianToDate(this.swarm.epoch))}, ABD Uzay Kuvvetleri kataloğu (CelesTrak; tle.ivanstanojevic.me kopyası). Yerler bu tarihten hesaplanır; noktalar gerçek boyda değildir.`)}${off ? ` ${esc(tx('Saat bu tarihten uzakta: genel dağılım doğru, tek tek yerler değil.'))}` : ''}</p>`;
  }

  private card(html: string): EventCard {
    return {
      body: 'earth',
      html,
      act: (what) => {
        const p = this.passes[Number(/^pass:(\d+)$/.exec(what)?.[1] ?? Number.NaN)];
        if (!p || !this.shown) return;
        // Half a minute early, looking to where it comes up.
        this.ctx.views.goToSurface({ jd: dateToJulian(p.start) - 30 / SECONDS_PER_DAY, target: { kind: 'sat', id: Number(this.shown) }, fov: 75, look: { az: p.from.az, alt: 28 } });
      },
      live: () => (Math.abs(this.ctx.engine.time.rate - REAL) < 1e-12 ? tx('Gerçek hızda') : ''),
    };
  }

  private groupCard(g: SwarmGroup | null): EventCard {
    const s = this.swarm;
    if (!g) {
      return this.card(
        this.html(tx('Yörüngedekiler'), tx('Dünya çevresi'), tx('Yerden izlenen uydular, boş roket gövdeleri ve enkaz parçaları; her nokta gerçek bir nesnenin yeridir.'), [
          [tx('Gösterilen'), count(s.count)],
          [tx('Uydu ve istasyon'), count(s.count - s.counts.debris - s.counts.rocket)],
          [tx('Roket gövdesi ve enkaz'), count(s.counts.debris + s.counts.rocket)],
        ], tx('Dünya’ya sarılı kalabalık kabuk alçak yörüngedir; dıştaki ince halka, 35.786 km yükseklikteki yer sabit kuşaktır. Sönük noktalar Dünya’nın gölgesindedir. Bir noktaya tıklayınca adı ve yörüngesi çıkar. Askeri uyduların bir bölümünün yörüngesi yayımlanmaz.')),
      );
    }
    const [low, high] = s.heights(g);
    return this.card(
      this.html(tx('Yörüngedekiler'), GROUP[g].name, GROUP[g].text, [
        [tx('Gösterilen'), count(s.counts[g])],
        [tx('Çoğunun yüksekliği'), Math.round(low / 10) === Math.round(high / 10) ? heightKm(low) : `${heightKm(low)} – ${heightKm(high)}`],
      ], tx('Bir noktaya tıklayınca adı ve yörüngesi çıkar.')),
    );
  }

  private objectCard(o: SwarmObject | null, norad: number): EventCard {
    const known = KNOWN.find((k) => k.norad === norad);
    const stats: [string, string][] = o
      ? [
          [tx('Yüksekliği'), Math.abs(o.high - o.low) < 20 ? heightKm(o.low) : `${heightKm(o.low)} – ${heightKm(o.high)}`],
          [tx('Bir turu'), around(o.period)],
          [tx('Yörüngesinin eğikliği'), `${num(o.tilt, 1)}°`],
          ...(o.year ? [[tx('Fırlatıldığı yıl'), String(o.year)] as [string, string]] : []),
          [tx('Katalog numarası'), String(norad)],
        ]
      : [[tx('Katalog numarası'), String(norad)]];
    const passes = known
      ? `<section class="passes"><h3>${esc(tx`${this.ctx.place().name} göğünden geçişleri`)}</h3><div data-passes><p>${esc(tx('Hesaplanıyor…'))}</p></div><p class="panel-src">${esc(tx`Çıplak gözle görülebilenler: gökte 10°’den yüksek, istasyon Güneş’te, yer karanlıkta. Sağdaki sayı kestirilen parlaklıktır (küçük olan parlak). Saatler o yerin saatidir. Birine dokununca o ana, gökyüzüne gidilir. Yer, Gökyüzü görünümünden değiştirilir.`)}</p></section>`
      : '';
    return this.card(this.html(o ? GROUP[o.group].name : tx('Yörüngedekiler'), known?.name ?? o!.name, known?.text ?? '', stats, '', passes));
  }
}
