import { Color, Group, Vector3 } from 'three';
import { binary, HYDROGEN_S, periodAfter, type MapPulsar } from '../../core/pulsarMap';
import { tick } from '../../core/sound';
import { GAL } from '../../galaxy/GalaxyModel';
import { Lights } from '../../galaxy/shows/Lights';
import { SpaceLines } from '../../galaxy/shows/SpaceLines';
import { locale, tx } from '../../i18n/core.ts';
import { equatorialToScene } from '../../physics/frames';
import type { DrillSection } from '../DrillMenu';
import type { SearchItem } from '../Search';
import { esc, lyText } from './ConstellationShow';
import { ShowLabels } from './ShowLabels';
import type { Show, ShowHost } from './ShowStage';

const GOLD = '#e8c27a';
const COOL = '#8fd0ff';
/** Since 1972 today, and the end of the slider (years, on a logarithmic scale). */
const TODAY = (Date.now() - Date.UTC(1972, 2, 3)) / (365.25 * 86400_000);
const LAST = 1_000_000;

interface Pulsar extends MapPulsar {
  at: Vector3;
  /** Its galactic longitude (rad), as the map's line turns. */
  l: number;
  /** Known by another name (the two in famous remnants). */
  alias?: string;
}

const num = (x: number, d: number) => x.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });

/** "Voyager'ın haritası": the way to the Sun by fourteen pulsars, as sent out with Pioneer and Voyager, in space and to be heard. */
export class PlaqueShow implements Show {
  private readonly group = new Group();
  private readonly lines = new SpaceLines(20);
  private readonly labels: ShowLabels;
  private lights: Lights | null = null;
  private list: Pulsar[] = [];
  private loading: Promise<void> | null = null;
  private on: Pulsar | 'map' | null = null;
  private years = TODAY;
  private clock = 0;
  private silence: (() => void) | null = null;
  private token = 0;
  private el: HTMLElement | null = null;

  constructor(private readonly host: ShowHost) {
    this.labels = new ShowLabels(host.view);
    this.group.visible = false;
    this.group.add(this.lines.mesh);
    host.view.scene.add(this.group);
  }

  private ready(): Promise<void> {
    return (this.loading ??= fetch(`${import.meta.env.BASE_URL}data/stars/plaque.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} plaque.json`);
        return r.json() as Promise<MapPulsar[]>;
      })
      .then((list) => {
        const centre = GAL.centre.clone().normalize();
        this.list = list.map((p) => {
          const at = equatorialToScene(p.ra, p.dec).multiplyScalar(p.dist);
          const alias = p.name === 'B0531+21' ? tx('Yengeç') : p.name === 'B0833-45' ? 'Vela' : undefined;
          return { ...p, at, l: Math.atan2(at.dot(GAL.ys), at.dot(centre)), alias };
        });
        this.lights = new Lights(this.list.length + 1);
        this.group.add(this.lights.points);
      })
      .catch((e) => {
        this.loading = null;
        throw e;
      }));
  }

  readonly section: DrillSection = {
    id: 'plaque',
    title: tx('Voyager’ın haritası'),
    hint: tx('Uzaya yolladığımız adres: 14 pulsar, yerleri ve atımları'),
    count: 14,
    live: true,
    empty: tx('Yükleniyor…'),
    fill: () =>
      this.list.length
        ? [
            { rows: [{ id: 'plaque-map', name: tx('Haritanın tamamı'), swatch: GOLD, meta: tx`${14} pulsar`, run: () => void this.start('map') }] },
            {
              title: tx('Pulsarlar'),
              rows: this.list.map((p) => ({ id: `plaque-${p.name}`, name: p.alias ? `${p.alias} · ${p.name}` : p.name, swatch: COOL, meta: tx`${num(p.p72, 3)} sn`, run: () => void this.start(p) })),
            },
          ]
        : [],
    has: (id) => id.startsWith('plaque-'),
    onOpen: (open) => {
      if (!open && this.host.stage.current === this) this.host.leave();
      else if (open && !this.list.length) void this.ready().then(() => this.host.refresh('plaque'), () => undefined);
    },
  };

  searchItems(): SearchItem[] {
    if (!this.list.length) void this.ready().catch(() => undefined);
    const group = tx('Voyager’ın haritası');
    return [{ id: 'plaque-map', name: tx('Voyager’ın haritası'), group, words: 'pioneer plaque golden record altın plak pulsar map harita ses sound', go: () => void this.start('map') },
      ...this.list.map((p) => ({ id: `plaque-${p.name}`, name: p.alias ? `${p.alias} · ${p.name}` : `PSR ${p.name}`, group, words: `${p.name} pulsar voyager pioneer`, quiet: true, go: () => void this.start(p) }))];
  }

  get currentId(): string | null {
    return this.on && `plaque-${this.on === 'map' ? 'map' : this.on.name}`;
  }

  open(id: string): boolean {
    if (!id.startsWith('plaque-')) return false;
    void this.ready().then(() => {
      const p = id === 'plaque-map' ? 'map' : this.list.find((x) => `plaque-${x.name}` === id);
      if (p) void this.start(p);
    });
    return true;
  }

  private async start(p: Pulsar | 'map'): Promise<void> {
    const { host } = this;
    await this.ready();
    host.stage.begin(this);
    host.openList('plaque');
    const token = ++this.token;
    this.quiet();
    this.on = p;
    this.years = TODAY;
    this.group.visible = true;
    this.draw();
    this.el = host.card(p === 'map' ? this.mapCard() : this.card(p), (what, el) => this.act(what, el));
    this.el.addEventListener('click', (e) => {
      const g = (e.target as Element).closest('[data-pulsar]');
      if (g) void this.start(this.list[Number((g as SVGElement).dataset.pulsar)]);
    });
    this.write();
    host.mark(this.currentId);
    const { view, stage } = host;
    stage.fov = 45;
    stage.drift(false);
    const wide = Math.min(1, view.camera.aspect * 0.8);
    const centre = GAL.centre.clone().normalize();
    if (p === 'map') {
      // From the galaxy's north, a little aslant, its middle to the right: turned as the plaque is.
      await view.flyToPose(GAL.n.clone().addScaledVector(GAL.ys, -0.42).normalize().multiplyScalar(9400 / wide), GAL.ys.clone(), centre.clone().multiplyScalar(300));
    } else {
      const side = new Vector3().crossVectors(p.at, GAL.n).normalize().addScaledVector(GAL.n, 0.55).normalize();
      await view.flyToPose(side.multiplyScalar((p.dist * 1.75) / wide), GAL.n.clone(), p.at.clone().multiplyScalar(0.5));
    }
    if (token === this.token) stage.drift(true);
  }

  private draw(): void {
    const { on, lines } = this;
    const sun = new Vector3();
    lines.clear();
    for (const p of this.list) lines.add(sun, p.at, { color: on === p ? '#ffffff' : GOLD, alpha: on === 'map' ? 0.62 : on === p ? 0.9 : 0.16, width: on === p ? 1.8 : 1.3, gap: 8 });
    // The fifteenth line of the plaque: to the middle of the Galaxy.
    lines.add(sun, GAL.centre, { color: '#9aa7ba', alpha: on === 'map' ? 0.4 : 0.12, width: 1, dash: 5, gap: 8 });
    lines.commit();
    this.labels.set([
      { text: tx('Güneş'), at: sun, rank: -2 },
      { text: tx('Gökada merkezi'), at: GAL.centre, rank: -1 },
      ...this.list.map((p, i) => ({ text: p.alias ?? p.name, note: tx`${num(p.p72, 3)} sn`, at: p.at, rank: on === p ? -3 : i, run: () => void this.start(p) })),
    ]);
  }

  /** The map redrawn as on the plaque: direction from the Sun, the period in binary along each line. */
  private drawing(): string {
    const R = 150;
    const far = Math.max(...this.list.map((p) => p.dist));
    const f = (x: number) => x.toFixed(1);
    const rays = this.list
      .map((p, i) => {
        const [c, s] = [Math.cos(p.l), -Math.sin(p.l)];
        const len = 34 + (R - 34) * Math.sqrt(p.dist / far);
        const bits = [...binary(p.p72)];
        // A one stands across the line, a nought lies along it.
        const marks = bits
          .map((b, k) => {
            const r = 14 + (k + 0.5) * ((len - 16) / bits.length);
            const [x, y] = [c * r - s * 3.2, s * r + c * 3.2];
            return b === '1' ? `M${f(x + s * 1.7)} ${f(y - c * 1.7)}L${f(x - s * 1.7)} ${f(y + c * 1.7)}` : `M${f(x - c * 0.9)} ${f(y - s * 0.9)}L${f(x + c * 0.9)} ${f(y + s * 0.9)}`;
          })
          .join('');
        return `<g data-pulsar="${i}"${this.on === p ? ' data-on' : ''}><title>${esc(p.alias ? `${p.alias} · ${p.name}` : p.name)}</title><path class="hit" d="M0 0L${f(c * len)} ${f(s * len)}"/><path d="M0 0L${f(c * len)} ${f(s * len)}"/><path class="bits" d="${marks}"/></g>`;
      })
      .join('');
    return `<svg class="plaque" viewBox="-160 -160 345 320" role="img" aria-label="${esc(tx('Pulsar haritası'))}"><path class="centre" d="M0 0H182"/>${rays}<circle r="2.4"/></svg>`;
  }

  private mapCard(): string {
    return `
      <p class="galaxy-card-type">${esc(tx('Pioneer 10 ve 11, Voyager 1 ve 2'))}</p><h3>${esc(tx('Voyager’ın haritası'))}</h3>
      <p class="ct-lead">${esc(tx('Bulan biri Güneş’i nasıl bulsun? Plaktaki 14 çizgi 14 pulsara gider; üzerlerindeki çentikler her birinin atım süresidir.'))}</p>
      ${this.listen(tx('Hepsini birlikte dinle'))}
      ${this.drawing()}
      <p class="galaxy-card-text">${esc(tx('Uzun çizgi gökada merkezine gider. Süreler ikilik sayıyla, hidrojenin 0,704 nanosaniyelik titreşimi birim alınarak yazılır: bu, evrenin her yerinde aynıdır.'))}</p>
      ${this.dial()}
      <p class="galaxy-card-note">${esc(tx('Bu çizim plağın kopyası değil: bugün ölçülen yerlerden yeniden hesaplandı, uzaklıklar karekökle kısaltıldı. 1972’de uzaklıkların çoğu bugünkünden farklı biliniyordu.'))} ${esc(this.source())}</p>`;
  }

  private card(p: Pulsar): string {
    const bits = binary(p.p72);
    return `
      <p class="galaxy-card-type">${esc(tx('Haritadaki pulsar'))}</p><h3>${esc(p.alias ? `${p.alias} · ${p.name}` : p.name)}</h3>
      <p class="ct-lead">${esc(tx`Şehir büyüklüğünde bir yıldız artığı, ${p.p72 < 0.5 ? tx`saniyede ${num(1 / p.p72, 1)} kez` : tx`${num(p.p72, 2)} saniyede bir`} dönüyor.`)}</p>
      ${this.listen(tx('Atımını dinle'), `<button type="button" class="pill" data-act="visit">${esc(tx('Yakından bak'))}</button>`)}
      <dl class="ct-main">
        <div><dt>${esc(tx('Uzaklık'))}</dt><dd>${esc(p.how === 'D' ? tx`yaklaşık ${lyText(p.dist)}` : lyText(p.dist))}</dd></div>
        <div><dt>${esc(tx('Dönme süresi, 1972'))}</dt><dd>${esc(tx`${num(p.p72, 6)} sn`)}</dd></div>
        <div><dt>${esc(tx('Hidrojen birimiyle'))}</dt><dd>${esc(Math.round(p.p72 / HYDROGEN_S).toLocaleString(locale))}</dd></div>
        <div><dt>${esc(tx('Yılda yavaşlaması'))}</dt><dd>${esc(tx`${num(p.p1 * 365.25 * 86400 * 1e9, 0)} nanosaniye`)}</dd></div>
      </dl>
      <p class="plaque-bits" aria-label="${bits}">${[...bits].map((b) => `<i data-b="${b}"></i>`).join('')}</p>
      ${this.dial()}
      ${this.drawing()}
      <p class="galaxy-card-note">${esc(this.source())}</p>`;
  }

  private listen(text: string, more = ''): string {
    return `<div class="panel-actions show-acts"><button type="button" class="pill" data-act="listen" aria-pressed="false">${esc(text)}</button>${more}</div>`;
  }

  private dial(): string {
    return `
      <div class="show-dial" data-plain>
        <label><span>${esc(tx('Plak bulunduğunda'))}</span><input type="range" min="0" max="1" step="0.001" value="${toDial(TODAY)}" data-act="years"><output></output></label>
      </div>
      <p class="galaxy-card-text" data-then></p>`;
  }

  private source(): string {
    return tx('Süreler, atım genişlikleri ve uzaklıklar: ATNF Pulsar Kataloğu. Ritim gerçek, sesin tınısı temsilîdir. Yavaşlama, dönen bir mıknatısın kuralıyla ileri götürüldü.');
  }

  private act(what: string, el: HTMLElement): void {
    if (what === 'years') {
      this.years = fromDial(Number((el as HTMLInputElement).value));
      this.write();
      if (this.silence) this.play();
    } else if (what === 'visit') {
      if (this.on && this.on !== 'map') this.host.visitPulsar(this.on.name);
    } else if (what === 'listen') {
      if (this.silence) this.quiet();
      else this.play();
    }
  }

  private write(): void {
    const { el, on, years } = this;
    if (!el || !on) return;
    const now = Math.abs(years - TODAY) < 0.6;
    const y = years < 100 ? Math.round(years) : Number(years.toPrecision(2));
    el.querySelector('output')!.textContent = now ? tx('bugün') : years < 0.5 ? '1972' : tx`${y.toLocaleString(locale)} yıl sonra`;
    const crab = this.list.find((p) => p.name === 'B0531+21')!;
    const p = on === 'map' ? crab : on;
    const later = periodAfter(p, years);
    const grown = (later / p.p72 - 1) * 100;
    const share = num(grown, grown < 0.001 ? 6 : grown < 1 ? 3 : 0);
    el.querySelector('[data-then]')!.textContent = years < 0.5 ? tx`Plak yola çıktığında ${p.alias ?? p.name} ${num(later, 6)} saniyede bir atıyordu. Bulan, bunu kendi ölçtüğüyle karşılaştırıp aracın ne zaman yola çıktığını bulur.` : tx`Bulan, atımları ölçüp plaktakiyle karşılaştırınca aracın ne zaman yola çıktığını da bulur: ${p.alias ?? p.name} o gün ${num(later, 6)} saniyede bir atar, 1972’dekinden yüzde ${share} yavaş.`;
  }

  private play(): void {
    this.silence?.();
    const one = this.on;
    const list = one === 'map' ? this.list : one ? [one] : [];
    const n = list.length;
    this.silence = tick(
      list.map((p) => {
        const i = this.list.indexOf(p);
        return { period: periodAfter(p, this.years), width: p.w50 ?? 0.01, pitch: n > 1 ? 180 * 2 ** ((i * 5) / 24) : 420, gain: n > 1 ? 0.5 : 1, pan: n > 1 ? Math.sin(p.l) * -0.8 : 0 };
      }),
    );
    this.el?.querySelector('[data-act="listen"]')?.setAttribute('aria-pressed', 'true');
  }

  private quiet(): void {
    this.silence?.();
    this.silence = null;
    this.el?.querySelector('[data-act="listen"]')?.setAttribute('aria-pressed', 'false');
  }

  update(dt: number): void {
    this.clock += dt;
    const { lights, on } = this;
    if (lights) {
      this.list.forEach((p, i) => {
        const period = periodAfter(p, this.years);
        const phase = (this.clock / period) % 1;
        // Faster than three a second would only flicker: those glow, with a mild tremble.
        const deep = period > 0.33 ? 1 : 0.25;
        const beat = Math.exp(-phase * 6);
        const mine = on === 'map' || on === p;
        lights.set(i, p.at, BLUE, (mine ? 26 : 13) * (1 + 0.7 * beat * deep), (mine ? 1 : 0.35) * (1 - deep + deep * (0.35 + beat)));
      });
      lights.set(this.list.length, ORIGIN, SUN, 28, 1);
      lights.commit();
    }
    this.labels.update();
  }

  stop(): void {
    this.token++;
    this.quiet();
    this.on = null;
    this.group.visible = false;
    this.labels.set([]);
  }
}

const BLUE = new Color(COOL);
const SUN = new Color('#ffd98a');
const ORIGIN = new Vector3();

const toDial = (years: number) => Math.log10(1 + years) / Math.log10(1 + LAST);
const fromDial = (k: number) => 10 ** (k * Math.log10(1 + LAST)) - 1;
