import { MathUtils, Vector3 } from 'three';
import type { Engine } from '../../core/Engine';
import { warm } from '../../core/warm';
import type { GalaxyView } from '../../galaxy/GalaxyView';
import { colourOf, HrScene, POWERS, SUN, TEMPS } from '../../galaxy/shows/HrScene';
import { locale, tx } from '../../i18n/core.ts';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';

interface Stop {
  id: string;
  /** Short, for the row of stops. */
  tab: string;
  title: string;
  lead: string;
  text: string;
  words: string;
  /** Which stars: the near ones, those the naked eye sees, or a cluster. */
  who: 'near' | 'eye' | string;
  /** How far they have been ordered: by colour, by light. */
  go: [number, number];
  /** Kinds that stay lit: main sequence, giants, white dwarfs. */
  kinds?: [number, number, number];
  /** Where a cluster's main sequence ends now (colour, brightness), and the mass there. */
  turn?: [number, number, string];
}

const STOPS: readonly Stop[] = [
  { id: 'space', tab: tx('Uzayda'), title: tx('Yıldızlar diziliyor'), lead: tx('Güneş’in 326 ışık yılı çevresi; her nokta Gaia’nın ölçtüğü gerçek bir yıldız.'), text: tx('Yerlerine bakınca bir düzen görünmez. Şimdi onları iki özelliklerine göre sıraya koyalım: renk ve ışık.'), words: 'gaia nearby yakın', who: 'near', go: [0, 0] },
  { id: 'colour', tab: tx('Renge göre'), title: tx('Önce renge göre'), lead: tx('Renk sıcaklıktır: mavi sıcak, kırmızı serindir.'), text: tx('Solda 30.000 derecelik yıldızlar, sağda 3.000 derecenin altındakiler. Kalabalık sağdadır: yıldızların çoğu küçük ve kırmızıdır.'), words: 'colour temperature sıcaklık renk', who: 'near', go: [1, 0] },
  { id: 'diagram', tab: tx('Işığa göre'), title: tx('Sonra ışığa göre'), lead: tx('Rastgele dağılmıyorlar: çizgiler ve adalar beliriyor.'), text: tx('Yukarıdakiler çok, aşağıdakiler az ışık verir. Hertzsprung ve Russell bu düzeni 1911 ile 1913 arasında birbirinden habersiz buldu. Yıldızların nasıl yaşadığı buradan okundu.'), words: 'hertzsprung russell hr diagram diyagram', who: 'near', go: [1, 1] },
  { id: 'main', tab: tx('Ana kol'), title: tx('Ana kol'), lead: tx('Merkezinde hidrojen yakan yıldızlar. Güneş de burada.'), text: tx('Yeri tek başına kütle belirler: ağır yıldız sıcak ve parlaktır, yakıtını da çabuk bitirir. Kolun üstünde ona koşut ince bir çizgi daha var; onlar tek nokta gibi görünen çift yıldızlardır, iki kat parlak.'), words: 'main sequence binary çift', who: 'near', go: [1, 1], kinds: [1, 0.06, 0.06] },
  { id: 'giants', tab: tx('Devler'), title: tx('Kırmızı devler'), lead: tx('Hidrojeni biten yıldız şişer: soğur ama çok daha parlaktır.'), text: tx('Kolun ortasındaki sık küme, merkezinde helyum yakanlardır; hepsi neredeyse aynı parlaklıkta olduğundan uzaklık ölçmeye yarar. Güneş yaklaşık beş milyar yıl sonra buraya gelecek.'), words: 'red giants clump dev', who: 'near', go: [1, 1], kinds: [0.07, 1.9, 0.06] },
  { id: 'white', tab: tx('Beyaz cüceler'), title: tx('Beyaz cüceler'), lead: tx('Sönmüş yıldızların çekirdekleri: Dünya boyunda, Güneş ağırlığında.'), text: tx('Artık hiçbir şey yakmazlar; soldan sağa ve aşağı doğru yavaş yavaş soğurlar. Sıcak ama küçücük oldukları için ışıkları azdır.'), words: 'white dwarfs beyaz cüce', who: 'near', go: [1, 1], kinds: [0.07, 0.06, 1.7] },
  { id: 'eye', tab: tx('Gözle gördüklerin'), title: tx('Çıplak gözle gördüklerin'), lead: tx('Gece gördüğün yıldızlar, yıldızların çoğuna benzemez.'), text: tx('Göz yalnız çok ışık verenleri seçer; komşumuz olan sönük kırmızı cücelerden bir tanesi bile çıplak gözle görünmez. Soluk noktalar gerçek komşularımızdır.'), words: 'naked eye bright betelgeuse rigel sirius parlak', who: 'eye', go: [1, 1] },
  { id: 'hper', tab: tx('14 milyon yıl'), title: tx('Perseus Çifte Kümesi'), lead: tx('Bir kümenin yıldızları birlikte doğar: aralarındaki fark yalnız kütledir.'), text: tx('Bu ikisi çok genç. Ağır mavi yıldızlar hâlâ ana kolda; birkaçı şimdiden kırmızı süperdev oldu.'), words: 'h chi persei double cluster ngc 869 884 supergiant süperdev', who: 'hper', go: [1, 1], turn: [-0.3, -3.9, '15'] },
  { id: 'pleiades', tab: tx('110 milyon yıl'), title: tx('Ülker'), lead: tx('En ağır yıldızlar ana koldan ayrıldı bile.'), text: tx('Kol yukarıdan aşağı doğru kısalır: ağır yıldız önce biter. Kolun bittiği yer kümenin yaşını söyler.'), words: 'pleiades m45 ülker age yaş', who: 'pleiades', go: [1, 1], turn: [-0.1, -1.3, '5'] },
  { id: 'praesepe', tab: tx('700 milyon yıl'), title: tx('Arı Kovanı'), lead: tx('Mavi yıldızlar gitti, ilk kırmızı devler belirdi.'), text: tx('Solda aşağıda, ölen ağır yıldızların bıraktığı birkaç beyaz cüce var.'), words: 'praesepe beehive m44 arı kovanı', who: 'praesepe', go: [1, 1], turn: [0.16, 0.9, '2,3'] },
  { id: 'm67', tab: tx('3,5 milyar yıl'), title: 'M67', lead: tx('Neredeyse Güneş kadar yaşlı bir küme.'), text: tx('Dönüş noktası Güneş’inkinin hemen üstüne indi. Oradan yukarı, devlere giden yol artık kesintisiz görünür: yıldızlar bu yolda birer birer yürür.'), words: 'm67 ngc 2682 subgiant', who: 'm67', go: [1, 1], turn: [0.68, 3.2, '1,3'] },
  { id: 'n6397', tab: tx('13 milyar yıl'), title: tx('NGC 6397, evrenin ilk yıldızlarından'), lead: tx('Bu küresel küme neredeyse evren kadar yaşlı.'), text: tx('Ana kolda yalnız Güneş’ten hafif olanlar kaldı. Soldaki mavi ada, dev evresini geçip helyum yakan yıldızlardır. Güneş bu kümede doğsaydı çoktan beyaz cüce olmuştu.'), words: 'ngc 6397 globular cluster küresel küme oldest', who: 'n6397', go: [1, 1], turn: [0.6, 3.6, '0,8'] },
];

/** Stars and regions written into the diagram: colour, brightness, and the stops they are for. */
const NAMES: readonly { text: string; c: number; m: number; on: readonly string[]; dot?: boolean }[] = [
  { text: tx('Güneş'), c: SUN.c, m: SUN.m, on: ['diagram', 'main', 'giants', 'white', 'eye', 'm67'], dot: true },
  { text: tx('Ana kol'), c: 2.4, m: 6.9, on: ['diagram'] },
  { text: tx('Kırmızı devler'), c: 1.75, m: -0.4, on: ['diagram'] },
  { text: tx('Beyaz cüceler'), c: 1.45, m: 14.9, on: ['diagram'] },
  { text: tx('0,1 Güneş kütlesi'), c: 3.95, m: 11.9, on: ['main'] },
  { text: tx('Yarım Güneş kütlesi'), c: 2.1, m: 7.3, on: ['main'] },
  { text: tx('2 Güneş kütlesi'), c: 0.3, m: 0.4, on: ['main'] },
  { text: tx('Çift yıldızlar'), c: 2.95, m: 8.9, on: ['main'] },
  { text: tx('Helyum yakanlar'), c: 1.45, m: 0.5, on: ['giants'] },
  { text: tx('Proxima'), c: 3.81, m: 13.4, on: ['eye'], dot: true },
  { text: tx('Sirius'), c: 0, m: 1.45, on: ['eye'], dot: true },
  { text: tx('Betelgeuse'), c: 2.9, m: -7.1, on: ['eye'], dot: true },
  { text: tx('Rigel'), c: -0.04, m: -7, on: ['eye'], dot: true },
  { text: tx('Kırmızı süperdevler'), c: 2.3, m: -5.6, on: ['hper'] },
  { text: tx('Helyum yakanlar'), c: 0.05, m: -0.6, on: ['n6397'] },
];

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
/** Each stop when playing (s). */
const STOP_S = 11;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SWATCH = ['#ff9c6b', '#ffd9a0', '#fff4e4', '#ffe9c8', '#ff9a55', '#bcd4ff', '#d8e4ff', '#a8c4ff', '#bcd2ff', '#e4ecff', '#ffe6bd', '#ffc98c'];

/** "Yıldızlar diziliyor": real stars leave their places and fall into the Hertzsprung–Russell diagram; clusters show how it ages. */
export class HrShow {
  private space: HrScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: Stop | null = null;
  private playing = false;
  private since = 0;
  private last = 0;
  private token = 0;
  private deep = 1;
  private zoom = 1;
  /** Another stop is framed afresh; a zoom of one's own ends that. */
  private reframe = false;
  private drag = false;
  private readonly tags: { el: HTMLElement; at: () => Vector3; when: () => boolean; tick?: 'x' | 'y'; under?: boolean }[] = [];
  private mark: (id: string | null) => void = () => undefined;

  constructor(private readonly engine: Engine, private readonly view: GalaxyView, private readonly notice: (text: string) => void) {
    view.onActiveChange((on) => {
      if (!on) this.close();
    });
  }

  attach(mark: (id: string | null) => void): void {
    this.mark = mark;
  }

  readonly section: DrillSection = {
    id: 'hr',
    title: tx('Yıldızlar diziliyor'),
    count: STOPS.length,
    hint: tx('74.717 gerçek yıldız sıraya girer; bir kümenin yaşı buradan okunur (D)'),
    fill: () => {
      const row = (s: Stop) => ({ id: `hr-${s.id}`, name: s.title === STOPS[0].title ? tx('Uzaydaki yerlerinde') : s.title, swatch: SWATCH[STOPS.indexOf(s)], meta: s.turn ? s.tab : undefined, words: s.words, run: () => void this.start(s) });
      return [
        { title: tx('Düzeni kurmak'), rows: STOPS.filter((s) => !s.turn).map(row) },
        { title: tx('Kümelerin yaşı'), rows: STOPS.filter((s) => s.turn).map(row) },
      ];
    },
    has: (id) => id.startsWith('hr-'),
  };

  searchItems(): SearchItem[] {
    const group = tx('Yıldızlar diziliyor');
    return STOPS.map((s) => ({ id: `hr-${s.id}`, name: s.title, group, words: `${s.words} hertzsprung russell`, quiet: s !== STOPS[0], go: () => void this.start(s) }));
  }

  get currentId(): string | null {
    return this.on && `hr-${this.on.id}`;
  }

  openId(id: string): boolean {
    const s = STOPS.find((x) => `hr-${x.id}` === id);
    if (s) void this.start(s);
    return !!s;
  }

  toggle(): void {
    if (this.on) this.close();
    else void this.start(STOPS[0]);
  }

  // ---- On and off ------------------------------------------------------------------------------

  private async start(s: Stop): Promise<void> {
    const { engine } = this;
    if (this.on) return this.arrive(s, false);
    const token = ++this.token;
    this.on = s;
    alone(this);
    this.build();
    this.el!.toggleAttribute('data-loading', true);
    this.space ??= new HrScene();
    const { space } = this;
    try {
      await space.ready();
    } catch {
      if (token !== this.token) return;
      this.close();
      this.notice(tx('Yıldız listesi yüklenemedi.'));
      return;
    }
    if (token !== this.token) return;
    await Promise.race([warm(space.scene), new Promise((r) => setTimeout(r, 2500))]);
    if (token !== this.token || !this.on) return;
    this.el!.toggleAttribute('data-loading', false);
    engine.rig.active = false;
    engine.postfx.dissolve.start(900, 1);
    this.last = performance.now();
    this.zoom = 1;
    space.yaw = space.pitch = 0;
    space.light.fill(0);
    space.go.forEach((g) => g.set(0, 0));
    this.names();
    this.deep = 1;
    this.arrive(this.on, this.on === STOPS[0] && !calm());
    this.off = engine.onFrame(() => this.frame());
    this.frame();
    engine.setView(space.scene, space.camera);
  }

  close(): void {
    if (!this.on) return;
    this.token++;
    this.on = null;
    this.playing = false;
    this.off?.();
    this.off = null;
    window.removeEventListener('keydown', this.keys, true);
    document.body.classList.remove('ship-on');
    this.el?.remove();
    this.el = null;
    this.tags.length = 0;
    this.mark(null);
    const { engine } = this;
    if (engine.shown === this.space?.scene) {
      engine.postfx.dissolve.start(700, 1);
      engine.setView(this.view.scene, this.view.camera);
    }
    this.space?.dispose();
    this.space = null;
  }

  private group(s: Stop): number {
    return s.who === 'near' ? 0 : s.who === 'eye' ? 1 : 2 + this.space!.meta!.clusters.findIndex((c) => c.id === s.who);
  }

  private arrive(s: Stop, play: boolean): void {
    if (!this.space?.meta) return void (this.on = s);
    const g = this.group(s);
    const { go, light } = this.space;
    // A cluster or the bright stars start from the sky each time, unless they are still there.
    if (g > 0 && light[g] < 0.05) go[g].set(0, 0);
    this.on = s;
    this.since = 0;
    this.playing = play;
    this.reframe = true;
    this.mark(`hr-${s.id}`);
    this.card(s);
    if (calm()) go[g].set(...s.go);
  }

  // ---- Each frame --------------------------------------------------------------------------------

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { space, engine, on: s, el } = this;
    if (!s || !space?.meta || !el) return;
    if (engine.shown !== space.scene && this.off) engine.setView(space.scene, space.camera);
    this.since += dt;
    if (this.playing && this.since > STOP_S) {
      const next = STOPS[STOPS.indexOf(s) + 1];
      if (next) return this.arrive(next, true);
      this.playing = false;
    }
    const g = this.group(s);
    const step = (from: number, to: number, rate: number) => (from < to ? Math.min(to, from + dt * rate) : Math.max(to, from - dt * rate));
    for (let i = 0; i < 7; i++) {
      // A crowd of ten thousand would burn into one white patch.
      const want = i === g ? Math.min(1, Math.max(0.26, (1900 / (i > 1 ? space.meta.clusters[i - 2].n : 1)) ** 0.8)) : i === 0 ? (s.turn ? 0.05 : 0.16) : 0;
      space.light[i] += (want - space.light[i]) * (1 - Math.exp(-dt * (i === g ? 2.2 : 3.2)));
      if (i !== g && i > 0) continue;
      // The new ones are looked at in the sky first; the near ones stay in their rows under them.
      const to = i === g ? s.go : [1, 1];
      if (i === g && g > 0 && this.since < 1.7) continue;
      const { x, y } = space.go[i];
      space.go[i].set(step(x, to[0], 0.27), step(y, to[1], 0.27));
    }
    const k = 1 - Math.exp(-dt * 3);
    const kinds = s.kinds ?? [1, 1, 1];
    space.kinds.x += (kinds[0] - space.kinds.x) * k;
    space.kinds.y += (kinds[1] - space.kinds.y) * k;
    space.kinds.z += (kinds[2] - space.kinds.z) * k;
    const smooth = (x: number) => MathUtils.smootherstep(x, 0, 1);
    space.axes.set(smooth((space.go[0].x - 0.45) * 2.2), smooth((space.go[0].y - 0.45) * 2.2));
    this.deep = 1 - smooth(space.go[0].x);
    if (!calm()) space.spin += dt * 0.055;
    if (!this.drag && this.deep < 0.5) {
      const back = Math.exp(-dt * 2.4);
      space.yaw *= back;
      space.pitch *= back;
    }
    if (this.reframe) {
      this.zoom = Math.exp(Math.log(this.zoom) * Math.exp(-dt * 3));
      this.reframe = Math.abs(this.zoom - 1) > 0.002;
    }
    space.ratio = engine.renderer.getPixelRatio();
    space.paint(this.room(), this.deep, this.zoom, dt);
    this.write(s);
    this.label();
  }

  /** The free part of the window. */
  private room(): { x0: number; y0: number; x1: number; y1: number } {
    const el = this.el!;
    const [W, H] = [window.innerWidth, window.innerHeight];
    const foot = H - el.querySelector('footer')!.getBoundingClientRect().height;
    if (W < 760) return { x0: 18, y0: Math.min(el.querySelector('header > div')!.getBoundingClientRect().bottom + 30, foot * 0.5), x1: W - 18, y1: foot - 34 };
    // The same place at every stop, beside the words.
    return { x0: Math.min(W * 0.24, 470) + 112, y0: 44, x1: W - 74, y1: foot - 40 };
  }

  // ---- Names and ticks -----------------------------------------------------------------------------

  private names(): void {
    const space = this.space!;
    const box = this.el!.querySelector<HTMLElement>('.sl-names')!;
    box.replaceChildren();
    this.tags.length = 0;
    const add = (html: string, cls: string, at: () => Vector3, when: () => boolean, more: { tick?: 'x' | 'y'; under?: boolean } = {}) => {
      const el = document.createElement('span');
      el.className = cls;
      el.innerHTML = html;
      box.append(el);
      this.tags.push({ el, at, when, ...more });
    };
    const edge = new Vector3();
    for (const t of TEMPS) add(esc(tx`${num(t)} K`), 'hr-tick', () => edge.set(space.spot(colourOf(t), 0).x, -space.half.y, 0).clone(), () => space.axes.x > 0.5, { tick: 'x' });
    for (const p of POWERS) add(p === 0 ? esc(tx('Güneş kadar')) : p > 0 ? esc(tx`${num(10 ** p)} kat`) : `1/${num(10 ** -p)}`, 'hr-tick', () => new Vector3(-space.half.x, space.spot(0, SUN.m - 2.5 * p).y, 0), () => space.axes.y > 0.5, { tick: 'y' });
    const there = (s: Stop) => {
      const g = this.group(s);
      return space.go[g].y > 0.9;
    };
    add(esc(tx('Güneş')), 'hr-dot', () => new Vector3(), () => this.on!.go[0] === 0 && space.go[0].x < 0.02);
    for (const n of NAMES) add(esc(n.text), n.c === SUN.c ? 'hr-dot hr-low' : n.dot ? 'hr-dot' : 'hr-area', () => space.spot(n.c, n.m), () => n.on.includes(this.on!.id) && there(this.on!));
    for (const s of STOPS) if (s.turn) add(`${esc(tx('Dönüş noktası'))}<small>${esc(tx`≈ ${s.turn[2].replace(',', (0.5).toLocaleString(locale)[1])} Güneş kütlesi`)}</small>`, 'hr-dot hr-low hr-turn', () => space.spot(s.turn![0], s.turn![1]), () => this.on === s && there(s));
  }

  private label(): void {
    const space = this.space!;
    const placed: { x: number; y: number; w: number }[] = [];
    const narrow = window.innerWidth < 760;
    let right = -99;
    for (const { el, at, when, tick } of this.tags) {
      let show = when();
      const q = show ? space.project(at()) : null;
      if (q) {
        const w = el.offsetWidth;
        const [x0, y] = tick === 'x' ? [q.x - w / 2, q.y + 8] : tick === 'y' ? (narrow ? [q.x + 3, q.y - 14] : [q.x - w - 9, q.y - 7]) : el.classList.contains('hr-low') ? [q.x - w - 13, q.y - 1] : el.classList.contains('hr-dot') ? [q.x + 13, q.y - 8] : [q.x + 8, q.y - 8];
        // Not cut by the window's edge, as long as what it names is within it.
        const x = tick === 'y' || q.x < 0 || q.x > window.innerWidth ? x0 : MathUtils.clamp(x0, 6, Math.max(6, window.innerWidth - w - 6));
        if (!tick) show = !placed.some((o) => Math.abs(y - o.y) < 16 && x < o.x + o.w + 6 && x + w + 6 > o.x);
        if (tick === 'x') {
          show = x > right + 8 && x + w < window.innerWidth;
          if (show) right = x + w;
        }
        if (show) {
          if (!tick) placed.push({ x, y, w });
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      }
      el.toggleAttribute('data-show', show && !!q);
    }
  }

  // ---- Its page ------------------------------------------------------------------------------------

  private build(): void {
    const el = document.createElement('div');
    el.className = 'ship sunlife hr';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', tx('Yıldızlar diziliyor'));
    const field = (k: string) => `<div><dt data-k="${k}"></dt><dd data-f="${k}"></dd></div>`;
    el.innerHTML = `
      <div class="sl-names" aria-hidden="true"></div>
      <header>
        <div><p class="panel-type">${esc(tx('Yıldızlar diziliyor'))}</p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <footer>
        <div class="hr-row"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button>
        <nav class="gb-worlds" aria-label="${esc(tx('Duraklar'))}">${STOPS.map((s, i) => `<button type="button" data-stop="${s.id}"><i style="background:${SWATCH[i]}"></i>${esc(s.tab)}</button>`).join('')}</nav></div>
        <i class="hr-line"><b></b></i>
        <dl>${['a', 'b', 'c', 'd'].map(field).join('')}</dl>
        <p data-src></p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private card(s: Stop): void {
    const el = this.el!;
    const { meta, naked, share } = this.space!;
    const text = (q: string, t: string) => (el.querySelector(q)!.textContent = t);
    text('h2', s.title);
    text('[data-say]', s.lead);
    text('[data-more]', s.text);
    for (const b of el.querySelectorAll<HTMLElement>('[data-stop]')) {
      const on = b.dataset.stop === s.id;
      b.toggleAttribute('data-on', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm() ? 'auto' : 'smooth' });
    }
    const c = meta!.clusters.find((x) => x.id === s.who);
    const pct = (x: number, d = 0) => (locale.startsWith('tr') ? `%${num(x * 100, d)}` : `${num(x * 100, d)}%`);
    const ly = (pc: number) => num(Number((pc * 3.26156).toPrecision(2)));
    const rows: [string, string][] = c
      ? [[tx('Yaş'), `≈ ${s.tab}`], [tx('Uzaklık'), tx`${ly(c.pc)} ışık yılı`], [tx('Buradaki üyeler'), num(c.n)], [tx('Ana kolda kalan en ağır'), tx`≈ ${s.turn![2].replace(',', (0.5).toLocaleString(locale)[1])} Güneş kütlesi`]]
      : s.who === 'eye'
        ? [[tx('Yıldız'), num(naked.n)], [tx('Güneş’ten parlak olanlar'), pct(naked.over)], [tx('Komşularımızda aynı pay'), pct(1 - share.faint)], [tx('En sönük'), tx('6,5 kadir')]]
        : [[tx('Yıldız'), num(meta!.near)], [tx('Güneş’ten sönük olanlar'), pct(share.faint)], [tx('Kırmızı cüceler'), pct(share.red)], [tx('En uzağı'), tx`${num(326)} ışık yılı`]];
    rows.forEach(([k, v], i) => {
      text(`[data-k="${'abcd'[i]}"]`, k);
      text(`[data-f="${'abcd'[i]}"]`, v);
    });
    text('[data-src]', c
      ? tx('Üyeler Gaia DR3’ten yerine, uzaklığına ve hareketine göre burada seçildi; kızarma düzeltildi, aralarına birkaç yabancı karışmış olabilir. En sönük üyeler ölçülemediği için kol aşağıda kesilir. Yaşlar: Currie ve ark. 2010, Gaia Collaboration 2018, Brown ve ark. 2018. Uzayda hepsi aynı boyda gösterilir; derinlikleri kestirimdir.')
      : s.who === 'eye'
        ? tx('Hipparcos (HYG v4.1), 6,5 kadire kadar; renk ve parlaklık Gaia’nınkine çevrildi (Pecaut ve Mamajek 2013, Evans ve ark. 2018). Uzaktakiler uçuş başlamadan önce yakına çekilerek çizilir. Tozun kızarttığı yıldızlar biraz sağda ve aşağıda kalır.')
        : tx`Gaia Yakın Yıldızlar Kataloğu (Smart ve ark. 2021): rengi iyi ölçülmüş ${num(meta!.of)} yıldızdan rastgele seçilmiş ${num(meta!.near)} tanesi, gerçek yerlerinde. Işık, Gaia’nın G bandında Güneş’e göredir; sıcaklıklar ana kol için (Pecaut ve Mamajek 2013). Renkler biraz doygunlaştırıldı.`);
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.hasAttribute('data-play')) this.play();
      else if (b.dataset.stop) this.arrive(STOPS.find((s) => s.id === b.dataset.stop)!, false);
    });
    const fingers = new Map<number, { x: number; y: number }>();
    const scale = (k: number) => {
      this.reframe = false;
      this.zoom = MathUtils.clamp(this.zoom * k, 0.25, 1.6);
    };
    el.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button, input, footer')) return;
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      this.drag = true;
      el.setPointerCapture(ev.pointerId);
    });
    el.addEventListener('pointermove', (ev) => {
      const was = fingers.get(ev.pointerId);
      const { space } = this;
      if (!was || !space) return;
      if (fingers.size === 2) {
        const o = [...fingers].find(([k]) => k !== ev.pointerId)![1];
        scale(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        // In space the stars are turned; the diagram only tilts, and falls back.
        const k = this.deep > 0.5 ? 0.005 : -0.0016;
        const most = this.deep > 0.5 ? Infinity : 0.6;
        space.yaw = MathUtils.clamp(space.yaw + (ev.clientX - was.x) * k, -most, most);
        space.pitch = MathUtils.clamp(space.pitch + (ev.clientY - was.y) * Math.abs(k), -1.2, 1.2);
      }
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    });
    const up = (ev: PointerEvent) => {
      fingers.delete(ev.pointerId);
      this.drag = fingers.size > 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (ev) => {
      if ((ev.target as HTMLElement).closest('footer')) return;
      ev.preventDefault();
      scale(Math.exp(ev.deltaY * 0.001));
    }, { passive: false });
    window.addEventListener('keydown', this.keys, true);
    // The page itself, not a button: the space bar plays.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  private play(): void {
    if (!this.on) return;
    if (this.playing) this.playing = false;
    else if (this.on === STOPS[STOPS.length - 1]) this.arrive(STOPS[0], true);
    else {
      this.playing = true;
      this.since = Math.max(this.since, STOP_S - 1.5);
    }
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el) return;
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' || e.code === 'KeyD') this.close();
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && this.on) {
      const s = STOPS[STOPS.indexOf(this.on) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (s) this.arrive(s, false);
    } else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button:focus-visible')) {
      e.preventDefault();
      this.play();
    } else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };

  private write(s: Stop): void {
    const el = this.el!;
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
    const k = (STOPS.indexOf(s) + (this.playing ? Math.min(1, this.since / STOP_S) : 1)) / STOPS.length;
    el.querySelector<HTMLElement>('.hr-line b')!.style.transform = `scaleX(${k.toFixed(4)})`;
  }
}
