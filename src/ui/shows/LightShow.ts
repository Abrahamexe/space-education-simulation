import { Vector3 } from 'three';
import { PC_PER_LY } from '../../config/galaxy';
import { LightSphere, RINGS, type NearbyStar } from '../../galaxy/shows/LightSphere';
import { locale, tx } from '../../i18n/core.ts';
import { equatorialToScene } from '../../physics/frames';
import type { DrillRow, DrillSection } from '../DrillMenu';
import type { SearchItem } from '../Search';
import type { Show, ShowHost } from './ShowStage';
import { ShowLabels, type ShowLabel } from './ShowLabels';
import { esc } from './ConstellationShow';

const YEAR = 365.25 * 86400_000;
const KEY = 'kosmos.birth';
/** How far the star list goes (light years); the time slider ends there. */
const REACH = 150;
const PLAY_S = 14;
const NORTH = equatorialToScene(0, 90);

interface Day {
  id: string;
  name: string;
  date: string;
  text: string;
  words: string;
}

const DAYS: readonly Day[] = [
  { id: 'marconi', name: tx('İlk okyanus aşırı radyo'), date: '1901-12-12', text: tx('Marconi’nin sinyali Cornwall’dan Newfoundland’a ulaştı: “S” harfinin üç noktası.'), words: 'marconi radio' },
  { id: 'republic', name: tx('Cumhuriyet’in ilanı'), date: '1923-10-29', text: tx('O akşam Ankara’da atılan topların ışığı da bu kürenin yüzeyinde.'), words: 'türkiye turkey republic 29 ekim atatürk' },
  { id: 'berlin', name: tx('Berlin’den televizyon yayını'), date: '1936-08-01', text: tx('Olimpiyatların açılışı, düzenli televizyonun ilk büyük olaylarından biriydi.'), words: 'olympics tv 1936' },
  { id: 'sputnik', name: tx('Sputnik 1'), date: '1957-10-04', text: tx('İnsanın uzaya gönderdiği ilk uydunun fırlatıldığı gün.'), words: 'satellite uydu' },
  { id: 'gagarin', name: tx('Uzaydaki ilk insan'), date: '1961-04-12', text: tx('Yuri Gagarin Dünya’nın çevresinde bir tur attı.'), words: 'gagarin vostok' },
  { id: 'apollo', name: tx('Ay’a iniş'), date: '1969-07-20', text: tx('Apollo 11’in Ay’dan yaptığı yayının radyo dalgaları da ışıktır ve hâlâ yolda.'), words: 'moon landing armstrong apollo 11' },
  { id: 'voyager', name: tx('Voyager 1’in fırlatılışı'), date: '1977-09-05', text: tx('Araç bugün yaklaşık bir ışık günü uzakta; fırlatıldığı günün ışığı ise onu çoktan geçti.'), words: 'launch' },
  { id: 'dot', name: tx('Soluk Mavi Nokta'), date: '1990-02-14', text: tx('Voyager 1 dönüp Dünya’nın fotoğrafını çekti.'), words: 'pale blue dot sagan' },
];

const num = (x: number, d = 0) => x.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const day = (t: number) => new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "Işık küren": how far the light of a day has gone, and whom it has reached. */
export class LightShow implements Show {
  private readonly model = new LightSphere();
  private readonly labels: ShowLabels;
  private on: Day | 'mine' | null = null;
  private from = 0;
  /** Years since that day at the moment shown. */
  private age = 0;
  private playing = false;
  private token = 0;
  private el: HTMLElement | null = null;
  private marks: ShowLabel[] = [];

  constructor(private readonly host: ShowHost) {
    this.labels = new ShowLabels(host.view);
    host.view.scene.add(this.model.group);
  }

  readonly section: DrillSection = {
    id: 'light',
    title: tx('Işık küren'),
    hint: tx('Doğduğun gün Dünya’dan çıkan ışık bugün hangi yıldızlara vardı?'),
    live: true,
    fill: () => [
      { rows: [{ id: 'light-mine', name: tx('Doğduğun gün'), swatch: '#8fd0ff', meta: this.birth ? String(new Date(this.birth).getUTCFullYear()) : tx('tarih gir'), run: () => void this.start('mine') }] },
      { title: tx('Bilinen günler'), rows: DAYS.map((d): DrillRow => ({ id: `light-${d.id}`, name: d.name, swatch: '#ffd98a', meta: d.date.slice(0, 4), words: d.words, run: () => void this.start(d) })) },
    ],
    has: (id) => id.startsWith('light-'),
    onOpen: (open) => {
      if (!open && this.host.stage.current === this) this.host.leave();
    },
  };

  searchItems(): SearchItem[] {
    const group = tx('Işık küren');
    return [
      { id: 'light-mine', name: tx('Işık küren'), group, words: 'light sphere cone birthday doğum günü ışık küresi', go: () => void this.start('mine') },
      ...DAYS.map((d) => ({ id: `light-${d.id}`, name: d.name, group, words: `${d.words} ${d.date} light sphere ışık küresi`, quiet: true, go: () => void this.start(d) })),
    ];
  }

  /** The viewer's own day never goes into a link. */
  get currentId(): string | null {
    return this.on && this.on !== 'mine' ? `light-${this.on.id}` : null;
  }

  open(id: string): boolean {
    const d = id === 'light-mine' ? 'mine' : DAYS.find((x) => `light-${x.id}` === id);
    if (d) void this.start(d);
    return !!d;
  }

  /** The day the viewer gave, kept on this device alone. */
  private get birth(): number | null {
    try {
      return parse(localStorage.getItem(KEY) ?? '');
    } catch {
      return null;
    }
  }

  private async start(d: Day | 'mine'): Promise<void> {
    const { host } = this;
    await this.model.ready();
    host.stage.begin(this);
    host.openList('light');
    this.token++;
    this.on = d;
    this.model.show(true);
    const at = d === 'mine' ? this.birth : parse(d.date);
    this.el = host.card(this.card(d, at), (what, el) => this.act(what, el));
    host.mark(d === 'mine' ? 'light-mine' : `light-${d.id}`);
    this.run(at);
  }

  /** Lets the light of that day go out, up to today. */
  private run(at: number | null): void {
    this.from = at ?? 0;
    this.age = 0;
    this.playing = at !== null;
    this.wrote = '';
    this.model.setRadius(0);
    this.el!.querySelector<HTMLElement>('[data-when]')!.hidden = at === null;
    this.name();
    const now = at === null ? 25 : Math.max(this.now, 8);
    const { view, stage } = this.host;
    const r = now * PC_PER_LY;
    stage.fov = 45;
    stage.drift(false);
    const token = this.token;
    const wide = Math.min(1, view.camera.aspect * 0.86);
    void view.flyToPose(equatorialToScene(300, 24).multiplyScalar((r * 3.5) / wide), NORTH.clone(), new Vector3()).then(() => {
      if (token === this.token) stage.drift(true);
    });
  }

  /** Years from that day to today. */
  private get now(): number {
    return Math.max(0, (Date.now() - this.from) / YEAR);
  }

  private name(): void {
    const { stars } = this.model;
    const bright = stars.filter((s) => s.vmag < 3.6 || s.temperate.length);
    this.marks = [
      { text: tx('Güneş'), at: new Vector3(), rank: -2 },
      ...RINGS.map((ly) => ({ text: tx`${ly} ışık yılı`, at: equatorialToScene(300, 0).multiplyScalar(ly * PC_PER_LY), rank: 900 })),
      // Two stars of one pair would write their names over each other: the brighter speaks.
      ...bright
        .sort((a, b) => a.vmag - (a.temperate.length ? 9 : 0) - (b.vmag - (b.temperate.length ? 9 : 0)))
        .filter((s, i, all) => !all.slice(0, i).some((o) => o.at.distanceTo(s.at) < 0.1))
        .map((s, i) => ({ text: s.name, note: s.temperate.length ? tx('ılık gezegen') : undefined, at: s.at, rank: i, when: () => this.from !== 0 && s.ly <= this.age, run: () => this.host.visitStar(s.at, s.vmag, s.planets) })),
    ];
    this.labels.set(this.marks);
  }

  private card(d: Day | 'mine', at: number | null): string {
    const mine = d === 'mine';
    const max = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    return `
      <p class="galaxy-card-type">${esc(mine ? tx('Işık küren') : tx('Işık küresi'))}</p><h3>${esc(mine ? tx('Doğduğun gün') : d.name)}</h3>
      <p class="ct-lead">${esc(mine ? tx('O gün Dünya’dan çıkan ışık, her yıl bir ışık yılı büyüyen bir küre oldu. İçindeki yıldızlar senin doğduğun günü artık görebilir.') : d.text)}</p>
      ${mine ? `<label class="show-date"><span>${esc(tx('Doğum tarihin'))}</span><input type="date" min="1880-01-01" max="${max}" value="${at === null ? '' : new Date(at).toISOString().slice(0, 10)}" data-act="date"></label><p class="show-priv" data-wrong role="status" hidden>${esc(tx('1880 ile bugün arasında bir gün seç.'))}</p><p class="show-priv">${esc(tx('Tarih yalnızca bu cihazda kalır.'))}</p>` : ''}
      <div data-when>
        <div class="show-dial">
          <button type="button" class="btn-icon" data-act="play" aria-label="${esc(tx('Zamanı oynat'))}"></button>
          <label><span>${esc(tx('Zaman'))}</span><input type="range" min="0" max="${REACH}" step="0.1" value="0" data-act="time"><output></output></label>
        </div>
        <dl class="ct-main" data-figures></dl>
        <div data-lists></div>
      </div>
      <p class="galaxy-card-note">${esc(tx('Yıldızlar: Hipparcos (HYG v4.1); gezegenler: NASA Exoplanet Archive. Uzaklıklardaki hata, varış yılını birkaç ay, uzaklarda bir iki yıl oynatır. Çok sönük yakın yıldızların bir bölümü listede yok.'))}</p>`;
  }

  private act(what: string, el: HTMLElement): void {
    if (what === 'star') {
      const s = this.model.stars[Number(el.dataset.star)];
      this.host.visitStar(s.at, s.vmag, s.planets);
    } else if (what === 'date') {
      const t = parse((el as HTMLInputElement).value);
      // While a year is being typed it is some year of the first centuries.
      const wrong = this.el!.querySelector<HTMLElement>('[data-wrong]')!;
      wrong.hidden = t !== null;
      if (t === null) {
        // The old sphere would stand under a day it does not belong to.
        if (this.from) this.run(null);
        return;
      }
      if (t === this.from) return;
      try {
        localStorage.setItem(KEY, (el as HTMLInputElement).value);
      } catch {
        /* Private mode: it holds for this visit. */
      }
      this.token++;
      this.host.refresh('light');
      this.run(t);
    } else if (what === 'time') {
      this.playing = false;
      this.age = Number((el as HTMLInputElement).value);
    } else if (what === 'play') {
      this.playing = !this.playing;
      if (this.playing && this.age >= Math.min(this.now, REACH) - 0.01) this.age = 0;
    }
  }

  update(dt: number): void {
    if (this.from) {
      if (this.playing) {
        const end = Math.min(this.now, REACH);
        this.age += (end / PLAY_S) * dt;
        if (this.age >= end) {
          this.age = end;
          this.playing = false;
        }
      }
      this.write();
    }
    this.model.setRadius(this.age);
    this.labels.update();
  }

  private wrote = '';
  private lists = '';

  private write(): void {
    const el = this.el;
    if (!el) return;
    const today = Math.abs(this.age - this.now) < 0.06;
    const key = `${this.from} ${this.age.toFixed(2)} ${this.playing}`;
    if (key === this.wrote && el.querySelector('output')!.textContent) return;
    this.wrote = key;
    const t = this.from + this.age * YEAR;
    el.querySelector('output')!.textContent = today ? tx('bugün') : day(t);
    const input = el.querySelector<HTMLInputElement>('[data-act="time"]')!;
    if (document.activeElement !== input || this.playing) input.value = String(this.age);
    el.querySelector<HTMLElement>('[data-act="play"]')!.dataset.icon = this.playing ? 'pause' : 'play';
    const { stars } = this.model;
    const n = this.model.within(this.age);
    const inside = stars.slice(0, n);
    const planets = inside.reduce((a, s) => a + s.planets, 0);
    const lists = `${this.from} ${n}`;
    el.querySelector('[data-figures]')!.innerHTML = [
      [tx('Kürenin yarıçapı'), tx`${num(this.age, 1)} ışık yılı`],
      [this.age > this.now + 0.06 ? tx('Ulaşacağı yıldız') : tx('Ulaştığı yıldız'), num(n)],
      [tx('Bilinen gezegen'), num(planets)],
      [tx('Yanıt gelebilecekler'), num(this.model.within(this.age / 2))],
    ].map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
    if (lists === this.lists && el.querySelector('[data-lists]')!.childElementCount) return;
    this.lists = lists;
    const year = (s: NearbyStar) => String(new Date(this.from + s.ly * YEAR).getUTCFullYear());
    // Only stars with a name people use, or a planet worth the visit.
    const known = (s: NearbyStar) => !!s.name && (s.vmag < 5 || s.temperate.length > 0 || s.ly < 12);
    const one = (l: NearbyStar[]) => l.filter((s, i) => l.findIndex((o) => o.at.distanceTo(s.at) < 0.1) === i);
    const last = one(inside.filter(known).reverse()).slice(0, 4);
    const next = one(stars.slice(n).filter(known)).slice(0, 5);
    const li = (s: NearbyStar) => `<li style="--swatch:#${s.color.getHexString()};--k:${Math.min(1, s.ly / REACH).toFixed(3)}"><button type="button" data-act="star" data-star="${stars.indexOf(s)}" title="${esc(tx('Yıldıza git'))}"><b>${esc(s.name)}</b><i>${year(s)}</i></button></li>`;
    const sky = [...stars].filter((s) => s.vmag < 4.6 && Math.abs(s.ly - this.now) < 1.6).sort((a, b) => a.vmag - b.vmag)[0];
    const temperate = inside.filter((s) => s.temperate.length);
    el.querySelector('[data-lists]')!.innerHTML = `
      ${temperate.length ? `<p class="galaxy-card-text">${esc(tx`Işığın, Dünya kadar ısınan ve kayalık olabilecek ${num(temperate.reduce((a, s) => a + s.temperate.length, 0))} gezegene ulaştı; en yakını ${temperate[0].temperate[0]}.`)}</p>` : ''}
      ${sky && this.now > 4 ? `<p class="galaxy-card-text">${esc(tx`Bu gece ${sky.name} yıldızına bakan, aşağı yukarı o yıl yola çıkmış ışığı görür: ${num(sky.ly, 1)} ışık yılı uzakta.`)}</p>` : ''}
      ${last.length ? `<section class="show-list"><h4>${esc(tx('Son varılanlar'))}</h4><ol>${last.map(li).join('')}</ol></section>` : ''}
      ${next.length ? `<section class="show-list"><h4>${esc(tx('Sıradakiler'))}</h4><ol>${next.map(li).join('')}</ol></section>` : ''}`;
  }

  stop(): void {
    this.token++;
    this.on = null;
    this.playing = false;
    this.from = 0;
    this.model.show(false);
    this.labels.set([]);
  }
}

/** A calendar day as UTC noon, or null when it isn't one this scene can show. */
function parse(v: string): number | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || Number(v.slice(0, 4)) < 1880) return null;
  const t = Date.parse(`${v}T12:00:00Z`);
  return Number.isFinite(t) && t < Date.now() + 14 * 3600_000 ? t : null;
}
