import { Vector3 } from 'three';
import { PC_PER_LY } from '../../config/galaxy';
import { Figures, type Figure, type FigureStar } from '../../galaxy/shows/Figures';
import { lang, locale, tx } from '../../i18n/core.ts';
import { equatorialToScene } from '../../physics/frames';
import type { DrillGroup, DrillRow, DrillSection } from '../DrillMenu';
import type { SearchItem } from '../Search';
import type { Show, ShowHost } from './ShowStage';
import { ShowLabels } from './ShowLabels';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const lyText = (pc: number) => {
  const ly = pc / PC_PER_LY;
  return tx`${ly.toLocaleString(locale, { maximumFractionDigits: ly < 100 ? 1 : 0 })} ışık yılı`;
};
const css = (s: FigureStar) => `#${s.color.getHexString()}`;
const NORTH = equatorialToScene(0, 90);
/** The span of the time slider (thousand years), and the seconds it takes to play. */
const SPAN = 100;
const PLAY_S = 16;
/** The eye beside the Sun, not in it (pc). */
const EYE = 0.06;

/** "Takımyıldızlar": the figures of the sky as they stand in space, seen from the Earth and from the side, and moving. */
export class ConstellationShow implements Show {
  private readonly model = new Figures();
  private readonly labels: ShowLabels;
  private on: Figure | 'all' | null = null;
  private token = 0;
  private kyr = 0;
  private playing = false;
  private el: HTMLElement | null = null;

  constructor(private readonly host: ShowHost) {
    this.labels = new ShowLabels(host.view);
    host.view.scene.add(this.model.group);
  }

  readonly section: DrillSection = {
    id: 'figures',
    title: tx('Takımyıldızlar'),
    hint: tx('Gökteki şekiller uzayda gerçekte nasıl durur?'),
    count: 88,
    live: true,
    fill: () => this.groups(),
    has: (id) => id.startsWith('fig-'),
    onOpen: (open) => {
      if (!open) this.leave();
      else if (!this.model.figures.length) void this.model.ready().then(() => this.host.refresh('figures'), () => undefined);
    },
    empty: tx('Yükleniyor…'),
  };

  private groups(): DrillGroup[] {
    const { figures, stars } = this.model;
    if (!figures.length) return [];
    const row = (f: Figure): DrillRow => ({
      id: `fig-${f.id}`,
      name: f.name,
      swatch: css(stars[f.stars[0]]),
      meta: tx`${f.stars.length} yıldız`,
      title: f.other,
      words: `${f.other} ${f.id}`,
      run: () => void this.start(f),
    });
    const by = (a: Figure, b: Figure) => a.name.localeCompare(b.name, locale);
    return [
      { rows: [{ id: 'fig-all', name: tx('Bütün gökyüzü birden'), swatch: '#9fc3ff', meta: '88', run: () => void this.start('all') }] },
      { title: tx('En tanınmışlar'), rows: figures.filter((f) => f.rank === 1).sort(by).map(row) },
      { title: tx('Ötekiler'), rows: figures.filter((f) => f.rank !== 1).sort(by).map(row) },
    ];
  }

  searchItems(): SearchItem[] {
    if (!this.model.figures.length) void this.model.ready().catch(() => undefined);
    return this.model.figures.map((f) => ({ id: `fig-${f.id}`, name: f.name, group: tx('Takımyıldızlar'), words: `${f.other} constellation takımyıldız 3b`, quiet: true, go: () => void this.start(f) }));
  }

  get currentId(): string | null {
    return this.on && `fig-${this.on === 'all' ? 'all' : this.on.id}`;
  }

  open(id: string): boolean {
    if (!id.startsWith('fig-')) return false;
    void this.model.ready().then(() => {
      const f = id === 'fig-all' ? 'all' : this.model.figures.find((x) => `fig-${x.id}` === id);
      if (f) void this.start(f);
    });
    return true;
  }

  private async start(f: Figure | 'all'): Promise<void> {
    const { host } = this;
    await this.model.ready();
    host.stage.begin(this);
    host.openList('figures');
    const token = ++this.token;
    this.on = f;
    this.kyr = 0;
    this.playing = false;
    this.model.show(f);
    this.name(f);
    this.el = host.card(f === 'all' ? this.allCard() : this.card(f), (what, el) => this.act(what, el));
    host.mark(this.currentId);
    if (f === 'all') {
      await this.fly(new Vector3().addScaledVector(NORTH, 0.45).addScaledVector(equatorialToScene(20, 0), 1), 900, new Vector3(), 45);
      if (token === this.token) host.stage.drift(true);
      return;
    }
    await this.fromEarth();
    // The figure as everybody knows it, long enough to be recognised.
    await new Promise((r) => window.setTimeout(r, 2600));
    if (token !== this.token || this.playing || this.touched) return;
    await this.fromSide();
  }

  /** The viewer has chosen a side already. */
  private touched = false;

  private fly(dir: Vector3, dist: number, at: Vector3, fov: number): Promise<void> {
    const { stage, view } = this.host;
    stage.drift(false);
    stage.fov = fov;
    return view.flyToPose(dir.clone().normalize().multiplyScalar(dist), NORTH.clone(), at);
  }

  private fromEarth(): Promise<void> {
    this.touched = false;
    const f = this.on as Figure;
    const { dir, angle } = this.model.aim(f);
    const d = this.reach(f, 0.5);
    this.press('earth');
    const narrow = Math.min(1, this.host.view.camera.aspect);
    return this.fly(dir.clone().negate(), d + EYE, dir.multiplyScalar(d), Math.min(100, Math.max(30, ((angle * 2 * 180) / Math.PI) * 1.25 + 8) / Math.max(0.55, narrow)));
  }

  private async fromSide(): Promise<void> {
    const f = this.on as Figure;
    const token = this.token;
    const { dir } = this.model.aim(f);
    // One star far behind the others may run out of the picture rather than shrink them all.
    const far = Math.min(this.reach(f, 1), this.reach(f, 0.75) * 2.2);
    this.press('side');
    const side = new Vector3().crossVectors(dir, NORTH).normalize();
    await this.fly(side.addScaledVector(NORTH, 0.34), (far * 1.32) / Math.min(1, this.host.view.camera.aspect * 0.8), dir.multiplyScalar(far * 0.52), 45);
    if (token === this.token) this.host.stage.drift(true);
  }

  /** The distance that this share of a figure's stars lies within (pc). */
  private reach(f: Figure, share: number): number {
    const d = f.stars.map((i) => this.model.stars[i].at.length()).sort((a, b) => a - b);
    return d[Math.min(d.length - 1, Math.round((d.length - 1) * share))];
  }

  private press(which: string): void {
    this.el?.querySelectorAll<HTMLElement>('[data-act="earth"], [data-act="side"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === which)));
  }

  private name(f: Figure | 'all'): void {
    const { stars } = this.model;
    const sun = { text: tx('Güneş'), at: new Vector3(), rank: -1, when: () => this.host.view.sunDistance > 6 };
    if (f === 'all') {
      this.labels.set([sun, ...this.model.figures.filter((x) => x.rank === 1).map((x, i) => ({ text: x.name, at: stars[x.stars[0]].now, rank: i, run: () => void this.start(x) }))]);
      return;
    }
    this.labels.set([sun, ...f.stars.map((i, k) => ({ text: stars[i].name, note: lyText(stars[i].at.length()), at: stars[i].now, rank: k }))]);
  }

  private allCard(): string {
    const known = this.model.stars.filter((s) => s.known).length;
    return `
      <p class="galaxy-card-type">${esc(tx('Takımyıldızlar'))}</p><h3>${esc(tx('Bütün gökyüzü birden'))}</h3>
      <p class="ct-lead">${esc(tx('88 takımyıldızın çizgileri, yıldızların gerçek yerlerinde. Yalnızca ortadan, Güneş’in yanından bakınca tanıdık şekillere dönüşürler.'))}</p>
      ${this.dial()}
      <p class="galaxy-card-text">${esc(tx`Çizgilerin geçtiği ${known} yıldızın uzaklığı ölçülmüş. Bir ada tıklayınca o takımyıldıza gidilir.`)}</p>
      <p class="galaxy-card-note">${esc(this.source())}</p>`;
  }

  private card(f: Figure): string {
    const { stars } = this.model;
    const list = [...f.stars].sort((a, b) => stars[a].at.length() - stars[b].at.length());
    const [near, far] = [stars[list[0]], stars[list[list.length - 1]]];
    const times = far.at.length() / near.at.length();
    const top = far.at.length();
    const missing = [...new Set(f.lines.flat())].filter((i) => !stars[i].known).map((i) => stars[i].name);
    return `
      <p class="galaxy-card-type">${esc(tx('Takımyıldız'))} · <span lang="${lang === 'tr' ? 'la' : 'en'}">${esc(f.other)}</span></p><h3>${esc(f.name)}</h3>
      <p class="ct-lead">${esc(times > 1.6 ? tx`Yan yana görünen bu yıldızlar komşu değil: ${far.name}, ${near.name} yıldızından ${times.toLocaleString(locale, { maximumFractionDigits: times < 10 ? 1 : 0 })} kat uzakta.` : tx('Bu takımyıldızın yıldızları birbirine yakın uzaklıkta: şekil uzayda da pek dağılmaz.'))}</p>
      <div class="panel-actions show-acts">
        <button type="button" class="pill" data-act="earth">${esc(tx('Dünya’dan bak'))}</button>
        <button type="button" class="pill" data-act="side">${esc(tx('Yandan bak'))}</button>
      </div>
      ${this.dial()}
      <section class="show-list"><h4>${esc(tx('Yakından uzağa'))}</h4><ol>${list
        .map((i) => `<li style="--swatch:${css(stars[i])};--k:${(stars[i].at.length() / top).toFixed(4)}"><b>${esc(stars[i].name)}</b><i>${esc(lyText(stars[i].at.length()))}</i></li>`)
        .join('')}</ol></section>
      <p class="galaxy-card-note">${esc(this.source())}${missing.length ? ` ${esc(tx`Uzaklığı bilinmediği için çizilmeyenler: ${missing.join(', ')}.`)}` : ''}</p>`;
  }

  private dial(): string {
    return `
      <div class="show-dial">
        <button type="button" class="btn-icon" data-act="play" aria-label="${esc(tx('Zamanı oynat'))}"></button>
        <label><span>${esc(tx('Zaman'))}</span><input type="range" min="${-SPAN}" max="${SPAN}" step="0.5" value="0" data-act="time"><output></output></label>
      </div>`;
  }

  private source(): string {
    return tx('Yer ve hızlar: Hipparcos (HYG v4.1); hızı eksik ölçülmüş yıldızda ölçülen kadarı kullanıldı. Çok uzak yıldızların uzaklığı yüzde onlarca belirsizdir. Yıldızlar düz yolda ilerletildi; arkadaki yıldızlar yerinde durur.');
  }

  private act(what: string, el: HTMLElement): void {
    if (what === 'earth' || what === 'side') {
      this.token++;
      this.touched = true;
      void (what === 'earth' ? this.fromEarth() : this.fromSide());
      this.touched = true;
    } else if (what === 'time') {
      this.playing = false;
      this.touched = true;
      this.setTime(Number((el as HTMLInputElement).value));
    } else if (what === 'play') {
      this.playing = !this.playing;
      this.touched = true;
      if (this.playing && this.kyr >= SPAN) this.setTime(-SPAN);
      this.setTime(this.kyr);
    }
  }

  private setTime(kyr: number): void {
    this.kyr = kyr;
    this.model.setTime(kyr);
    this.write();
  }

  private written = '';
  private write(): void {
    const el = this.el;
    if (!el) return;
    const n = Math.abs(Math.round(this.kyr * 1000)).toLocaleString(locale);
    const text = Math.abs(this.kyr) < 0.05 ? tx('bugün') : this.kyr > 0 ? tx`${n} yıl sonra` : tx`${n} yıl önce`;
    const key = `${text}${this.playing}`;
    if (key === this.written && el.querySelector('output')?.textContent) return;
    this.written = key;
    const input = el.querySelector<HTMLInputElement>('[data-act="time"]');
    if (input) input.value = String(this.kyr);
    const out = el.querySelector('output');
    if (out) out.textContent = text;
    const b = el.querySelector<HTMLElement>('[data-act="play"]');
    if (b) b.dataset.icon = this.playing ? 'pause' : 'play';
  }

  update(dt: number): void {
    if (this.playing) {
      const next = this.kyr + (dt * SPAN * 2) / PLAY_S;
      if (next >= SPAN) this.playing = false;
      this.setTime(Math.min(SPAN, next));
    } else this.write();
    this.model.seenFrom(this.host.view.sunDistance);
    this.labels.update();
  }

  stop(): void {
    this.token++;
    this.on = null;
    this.playing = false;
    this.model.show(null);
    this.labels.set([]);
  }

  private leave(): void {
    if (this.host.stage.current === this) this.host.stage.end(true);
  }
}
