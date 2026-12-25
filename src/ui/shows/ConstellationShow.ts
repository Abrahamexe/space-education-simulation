import { MathUtils, Vector3 } from 'three';
import { PC_PER_LY } from '../../config/galaxy';
import { Figures, type Figure, type FigureStar } from '../../galaxy/shows/Figures';
import { lang, locale, tx } from '../../i18n/core.ts';
import { equatorialToScene } from '../../physics/frames';
import type { DrillGroup, DrillRow, DrillSection } from '../DrillMenu';
import type { SearchItem } from '../Search';
import type { Show, ShowHost } from './ShowStage';
import { distanceFor, freeRoom, gaze, middleOf, reachOf } from './room';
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
/** Seen from the side through a long lens: near and far stars keep their proportions. */
const SIDE_FOV = 30;

/** "Takımyıldızlar": the figures of the sky as they stand in space, seen from the Earth and from the side, and moving. */
export class ConstellationShow implements Show {
  readonly roomy = true;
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
    this.earth = null;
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
    // It stays seen from the Earth until the viewer asks for the side.
    await this.fromEarth();
  }

  private fly(dir: Vector3, dist: number, at: Vector3, fov: number): Promise<void> {
    const { stage, view } = this.host;
    stage.drift(false);
    // What is left of the slow turn would carry the eye off the Earth once it has arrived.
    const damped = view.controls.enableDamping;
    view.controls.enableDamping = false;
    view.controls.update();
    view.controls.enableDamping = damped;
    stage.fov = fov;
    return view.flyToPose(dir.clone().normalize().multiplyScalar(dist), NORTH.clone(), at);
  }

  /** Seen from the Earth now: the way it looked there, and how far off the eye stands for it and for the side. */
  private earth: { dir: Vector3; near: number; far: number; fov: number; k: number } | null = null;

  private async fromEarth(): Promise<void> {
    const f = this.on as Figure;
    const token = this.token;
    this.earth = null;
    this.press('earth');
    const at = this.places(f);
    const { dir, tan } = gaze(at.slice(1).map((p) => p.clone().normalize()), this.model.aim(f).dir, NORTH, reachOf(freeRoom()));
    // The point it turns about by hand is the figure's middle in space.
    const pivot = dir.clone().multiplyScalar(Math.max(1, middleOf(at).dot(dir)));
    const fov = Math.min(125, Math.max(30, (Math.atan(tan) * 360) / Math.PI));
    const back = dir.clone().negate();
    const near = pivot.length() + EYE;
    await this.fly(back, near, pivot, fov);
    if (token === this.token) this.earth = { dir: back, near, far: Math.max(near, this.around(at, pivot, back)), fov, k: 0 };
  }

  private async fromSide(): Promise<void> {
    const f = this.on as Figure;
    const token = this.token;
    this.earth = null;
    this.press('side');
    const at = this.places(f);
    const pivot = middleOf(at);
    const dir = new Vector3().crossVectors(this.model.aim(f).dir, NORTH).normalize().addScaledVector(NORTH, 0.34).normalize();
    await this.fly(dir, this.around(at, pivot, dir), pivot, SIDE_FOV);
    if (token === this.token) this.host.stage.drift(true);
  }

  /** The Sun, then the figure's stars: all that has to be in the picture. */
  private places(f: Figure): Vector3[] {
    return [new Vector3(), ...f.stars.map((i) => this.model.stars[i].at)];
  }

  /** The distance at which nothing leaves the free part of the window while the view turns once round. */
  private around(at: readonly Vector3[], pivot: Vector3, from: Vector3): number {
    const reach = reachOf(freeRoom());
    const tan = Math.tan((SIDE_FOV * Math.PI) / 360);
    const dir = from.clone();
    dir.addScaledVector(NORTH, Math.sign(dir.dot(NORTH) || 1) * 0.34 - dir.dot(NORTH)).normalize();
    let d = 0;
    for (let i = 0; i < 24; i++) d = Math.max(d, distanceFor(at, pivot, dir.applyAxisAngle(NORTH, Math.PI / 12), NORTH, tan, reach));
    return d;
  }

  /** Turned away from the Earth's view by hand: the eye draws back as it goes, so the depth opens up inside the picture. */
  private turn(): void {
    const e = this.earth;
    if (!e) return;
    const { view, stage } = this.host;
    const off = view.camera.position.clone().sub(view.controls.target);
    const k = MathUtils.smoothstep(off.angleTo(e.dir), 0.06, 0.8);
    if (Math.abs(k - e.k) < 1e-4) return;
    view.camera.position.copy(view.controls.target).addScaledVector(off, (e.far / e.near) ** (k - e.k));
    stage.fov = MathUtils.lerp(e.fov, SIDE_FOV, k);
    e.k = k;
    this.press(k < 0.15 ? 'earth' : 'side');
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
    this.labels.set([sun, ...f.stars.map((i, k) => ({ text: stars[i].name, note: lyText(stars[i].at.length()), at: stars[i].now, rank: k, run: () => this.visit(i) }))]);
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
        .map((i) => `<li style="--swatch:${css(stars[i])};--k:${(stars[i].at.length() / top).toFixed(4)}"><button type="button" data-act="star" data-star="${i}" title="${esc(tx('Yıldıza git'))}"><b>${esc(stars[i].name)}</b><i>${esc(lyText(stars[i].at.length()))}</i></button></li>`)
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

  /** Out of the scene, to one of its stars. */
  private visit(i: number): void {
    const s = this.model.stars[i];
    this.host.visitStar(s.at, s.vmag);
  }

  private act(what: string, el: HTMLElement): void {
    if (what === 'star') return this.visit(Number(el.dataset.star));
    if (what === 'earth' || what === 'side') {
      this.token++;
      void (what === 'earth' ? this.fromEarth() : this.fromSide());
    } else if (what === 'time') {
      this.playing = false;
      this.setTime(Number((el as HTMLInputElement).value));
    } else if (what === 'play') {
      this.playing = !this.playing;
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
    this.turn();
    this.model.seenFrom(this.host.view.sunDistance);
    this.labels.update();
  }

  stop(): void {
    this.token++;
    this.earth = null;
    this.on = null;
    this.playing = false;
    this.model.show(null);
    this.labels.set([]);
  }

  private leave(): void {
    if (this.host.stage.current === this) this.host.leave();
  }
}
