import { MathUtils, SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { PC_PER_LY } from '../../config/galaxy';
import { moment, speedDigits, trip, type Moment, type Trip } from '../../core/relativity';
import { GAL } from '../../galaxy/GalaxyModel';
import { StarshipScene, type ShipEffects } from '../../galaxy/shows/StarshipScene';
import { locale, pct, tx } from '../../i18n/core.ts';
import { equatorialToScene } from '../../physics/frames';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { esc } from './ConstellationShow';
import type { Show, ShowHost } from './ShowStage';

interface Goal {
  id: string;
  name: string;
  /** Absolute magnitude and temperature of its light, for a star. */
  star?: { absMag: number; kelvin: number };
  color: string;
}

/** Places of this view's own list, within the reach of the star catalogue (and of the Milky Way seen from the Sun). */
const GOALS: readonly Goal[] = [
  { id: 'proxima', name: 'Proxima Centauri', star: { absMag: 15.6, kelvin: 2990 }, color: '#ff9c6b' },
  { id: 'sirius', name: 'Sirius', star: { absMag: 1.43, kelvin: 9850 }, color: '#cfe0ff' },
  { id: 'tauceti', name: 'Tau Ceti', star: { absMag: 5.69, kelvin: 5320 }, color: '#ffe2b0' },
  { id: 'vega', name: 'Vega', star: { absMag: 0.6, kelvin: 9600 }, color: '#cfe0ff' },
  { id: 'trappist1', name: 'TRAPPIST-1', star: { absMag: 18.3, kelvin: 2566 }, color: '#ff8a5c' },
  { id: 'aldebaran', name: 'Aldebaran', star: { absMag: -0.65, kelvin: 3900 }, color: '#ffb27a' },
  { id: 'pleiades', name: tx('Ülker'), color: '#a9c8ff' },
  { id: 'betelgeuse', name: 'Betelgeuse', star: { absMag: -5.6, kelvin: 3600 }, color: '#ff9c6b' },
  { id: 'rigel', name: 'Rigel', star: { absMag: -7, kelvin: 12100 }, color: '#bcd2ff' },
  { id: 'orion', name: tx('Orion Bulutsusu'), color: '#ff8fb0' },
];
/** Stars whose names stay on the way, by their ids in this view. */
const MARKS: Readonly<Record<string, string>> = { sirius: 'Sirius', vega: 'Vega', betelgeuse: 'Betelgeuse', rigel: 'Rigel', antares: 'Antares', deneb: 'Deneb', aldebaran: 'Aldebaran', arcturus: tx('Arktürüs'), polaris: tx('Kutup Yıldızı'), pleiades: tx('Ülker') };

const PLAY_S = 55;
/** How far short of a star, or of a nebula seen whole, the ship stops (light years). */
const SHORT = 0.012;
const SHORT_CLOUD = 24;
const short = (g: Goal) => (g.star ? SHORT : g.id === 'orion' ? SHORT_CLOUD : 0);
const num = (x: number, d = 0) => x.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });

/** "2,3 gün", "7,4 ay", "13,9 yıl": aboard, days matter near the end. */
function span(years: number): string {
  if (years < 0.0027 * 60) return tx`${num(years * 365.25, 0)} gün`;
  if (years < 1) return tx`${num(years * 12, 1)} ay`;
  return tx`${num(years, years < 100 ? 1 : 0)} yıl`;
}

/** "Yıldız gemisi": a flight at a steady 1 g to a real star, with the sky as those aboard would see it. */
export class ShipShow implements Show {
  private space: StarshipScene | null = null;
  private on: Goal | null = null;
  private el: HTMLElement | null = null;
  private way: Trip = trip(1);
  private now: Moment = moment(this.way, 0);
  private goal = new Vector3();
  private aboard = 0;
  private playing = false;
  private yaw = 0;
  private pitch = 0;
  private want: { yaw: number; pitch: number } | null = null;
  private zoom = 70;
  private token = 0;
  private marks: { at: Vector3; el: HTMLElement; main: boolean }[] = [];

  constructor(private readonly host: ShowHost) {}

  readonly section: DrillSection = {
    id: 'ship',
    title: tx('Yıldız gemisi'),
    hint: tx('Işık hızına yaklaşınca gökyüzü nasıl görünür?'),
    count: GOALS.length,
    fill: () => [
      {
        title: tx('Nereye? Gemide geçecek süre'),
        rows: GOALS.map((g) => ({ id: `ship-${g.id}`, name: g.name, swatch: g.color, meta: span(trip(this.placeOf(g).length() / PC_PER_LY).ship), run: () => void this.start(g) })),
      },
    ],
    has: (id) => id.startsWith('ship-'),
  };

  private placeOf(g: Goal): Vector3 {
    return this.host.view.targets.find((t) => t.id === g.id)!.position;
  }

  searchItems(): SearchItem[] {
    const group = tx('Yıldız gemisi');
    return GOALS.map((g) => ({ id: `ship-${g.id}`, name: tx`${g.name}: gemiyle git`, group, words: 'starship relativity ship travel light speed görelilik ışık hızı yolculuk gemi', quiet: true, go: () => void this.start(g) }));
  }

  get currentId(): string | null {
    return this.on && `ship-${this.on.id}`;
  }

  open(id: string): boolean {
    const g = GOALS.find((x) => `ship-${x.id}` === id);
    if (g) void this.start(g);
    return !!g;
  }

  private async start(g: Goal): Promise<void> {
    const { host } = this;
    host.stage.begin(this);
    host.openList('ship');
    const token = ++this.token;
    this.on = g;
    host.mark(this.currentId);
    this.build(g);
    const el = this.el!;
    try {
      this.space ??= new StarshipScene();
      const { space } = this;
      await Promise.all([host.view.nearStars.ready(), this.panorama(space), g.id === 'orion' ? this.photo() : null]);
      if (token !== this.token) return;
      this.goal = this.placeOf(g).clone();
      const ly = this.goal.length() / PC_PER_LY - short(g);
      this.way = trip(ly);
      space.way.copy(this.goal).normalize();
      space.setCloud(g.id === 'orion' && this.nebula ? { at: this.goal, photo: this.nebula, width: 7.3, north: equatorialToScene(0, 90) } : null);
      space.setStars(host.view.nearStars.table, g.star ? { at: this.goal, ...g.star } : null);
    } catch {
      el.querySelector('[data-say]')!.textContent = tx('Yıldızlar yüklenemedi.');
      return;
    }
    this.aboard = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.want = null;
    this.zoom = this.host.view.camera.aspect < 1 ? 82 : 70;
    this.playing = true;
    this.name(g);
    this.step(0);
    host.engine.setView(this.space.scene, this.space.camera);
    el.dataset.ready = 'true';
  }

  private nebula: Texture | null = null;
  private async photo(): Promise<void> {
    this.nebula ??= await new TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/deepsky/orion_4k.jpg`).then((t) => {
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }).catch(() => null);
  }

  private map: Promise<void> | null = null;
  private panorama(space: StarshipScene): Promise<void> {
    return (this.map ??= new TextureLoader()
      .loadAsync(`${import.meta.env.BASE_URL}textures/surface/milkyway-eso-4k.jpg`)
      .then((t) => {
        t.colorSpace = SRGBColorSpace;
        space.map = t;
      })
      .catch(() => {
        // The stars fly without it.
        this.map = null;
      }));
  }

  // ---- The bridge ----------------------------------------------------------------------------

  private build(g: Goal): void {
    this.el?.remove();
    const el = document.createElement('div');
    el.className = 'ship';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', tx('Yıldız gemisi'));
    const e = this.space?.effects ?? { aberration: true, colour: true, brightness: true, grid: false };
    const sw = (k: keyof ShipEffects, t: string, title: string) => `<button type="button" class="pill" data-fx="${k}" aria-pressed="${e[k]}" title="${esc(title)}">${esc(t)}</button>`;
    el.innerHTML = `
      <div class="ship-marks" aria-hidden="true"></div>
      <header>
        <div><p class="panel-type">${esc(tx('Yıldız gemisi'))} · 1 g</p><h2>${esc(tx`Güneş’ten ${g.name} hedefine`)}</h2><p data-say aria-live="polite">${esc(tx('Yıldızlar yükleniyor…'))}</p>
        <p class="ship-end" data-end hidden><button type="button" class="pill" data-near>${esc(tx('Yakından bak'))}</button><button type="button" class="pill" data-look="back">${esc(tx('Geri bak'))}</button><button type="button" class="pill" data-again>${esc(tx('Baştan'))}</button></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <aside>
        <div>${sw('aberration', tx('Işık sapması'), tx('Hızlandıkça yıldızların öne toplanması'))}${sw('colour', tx('Renk kayması'), tx('Önde maviye, arkada kırmızıya kayma'))}${sw('brightness', tx('Parlaklık'), tx('Önün aydınlanması, arkanın kararması'))}${sw('grid', tx('Izgara'), tx('Duran birine göre her 15 derecede bir çizgi'))}</div>
        <div><button type="button" class="pill" data-look="front">${esc(tx('İleri bak'))}</button><button type="button" class="pill" data-look="back">${esc(tx('Geri bak'))}</button></div>
      </aside>
      <footer>
        <dl>
          <div><dt>${esc(tx('Gemide geçen'))}</dt><dd data-f="ship"></dd></div>
          <div><dt>${esc(tx('Dünya’da geçen'))}</dt><dd data-f="home"></dd></div>
          <div><dt>${esc(tx('Hız, ışığınkinin'))}</dt><dd data-f="speed"></dd></div>
          <div><dt>${esc(tx('Zaman farkı'))}</dt><dd data-f="gamma"></dd></div>
          <div><dt>${esc(tx('Kalan yol'))}</dt><dd data-f="left"></dd></div>
        </dl>
        <div class="show-dial"><button type="button" class="btn-icon" data-play data-icon="pause" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><label><span>${esc(tx('Yolculuk'))}</span><input type="range" min="0" max="1" step="0.0005" value="0"><output></output></label></div>
        <p>${esc(tx('Yıldızların yeri, rengi ve parlaklığı ölçülmüş değerlerden, geminin hızına göre hesaplanır (HYG, Gaia DR3). Sönük uzak yıldızlar listede yok; Samanyolu, Güneş’ten görüldüğü gibidir (ESO/S. Brunier).'))}</p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      const { space } = this;
      if (b.hasAttribute('data-close')) this.host.leave();
      else if (b.dataset.fx && space) {
        const k = b.dataset.fx as keyof ShipEffects;
        space.effects = { ...space.effects, [k]: !space.effects[k] };
        b.setAttribute('aria-pressed', String(space.effects[k]));
      } else if (b.dataset.look) this.want = { yaw: b.dataset.look === 'back' ? Math.PI : 0, pitch: 0 };
      else if (b.hasAttribute('data-play')) this.toggle();
      else if (b.hasAttribute('data-again')) {
        this.aboard = 0;
        this.want = { yaw: 0, pitch: 0 };
        this.playing = true;
      } else if (b.hasAttribute('data-near') && this.on) {
        const { id } = this.on;
        this.host.stage.end(false);
        this.host.go(id);
      }
    });
    el.querySelector('input')!.addEventListener('input', (ev) => {
      this.playing = false;
      this.aboard = Number((ev.target as HTMLInputElement).value) * this.way.ship;
    });
    // Looking round: by dragging, as if turning one's head; the wheel or two fingers for a longer lens.
    const fingers = new Map<number, { x: number; y: number }>();
    el.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button, input, label')) return;
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      el.setPointerCapture(ev.pointerId);
      this.want = null;
    });
    el.addEventListener('pointermove', (ev) => {
      const was = fingers.get(ev.pointerId);
      if (!was) return;
      if (fingers.size === 2) {
        const o = [...fingers].find(([k]) => k !== ev.pointerId)![1];
        this.lens(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        const k = MathUtils.degToRad(this.zoom) / window.innerHeight;
        this.yaw -= (ev.clientX - was.x) * k;
        this.pitch = MathUtils.clamp(this.pitch + (ev.clientY - was.y) * k, -1.5, 1.5);
      }
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    });
    const up = (ev: PointerEvent) => void fingers.delete(ev.pointerId);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      this.lens(Math.exp(ev.deltaY * 0.001));
    }, { passive: false });
    window.addEventListener('keydown', this.keys, true);
    // The page itself, not a button: the space bar plays.
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  private lens(k: number): void {
    this.zoom = MathUtils.clamp(this.zoom * k, 2, 110);
  }

  private toggle(): void {
    if (!this.playing && this.aboard >= this.way.ship) this.aboard = 0;
    this.playing = !this.playing;
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const el = this.el;
    if (!el) return;
    // The galaxy behind keeps still.
    e.stopImmediatePropagation();
    if (e.key === 'Escape') this.host.leave();
    else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button:focus-visible')) {
      e.preventDefault();
      this.toggle();
    } else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button, input')].filter((b) => b.offsetParent);
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };

  // ---- Names -----------------------------------------------------------------------------------

  private name(g: Goal): void {
    const box = this.el!.querySelector('.ship-marks')!;
    const add = (at: Vector3, text: string, main: boolean) => {
      const s = document.createElement('span');
      s.textContent = text;
      s.toggleAttribute('data-main', main);
      box.append(s);
      this.marks.push({ at, el: s, main });
    };
    this.marks = [];
    box.replaceChildren();
    add(this.goal, g.name, true);
    add(new Vector3(), tx('Güneş'), true);
    for (const t of this.host.view.targets) if (t.id in MARKS && t.id !== g.id) add(t.position, MARKS[t.id], false);
  }

  private readonly v = new Vector3();
  private place(): void {
    const { space } = this;
    if (!space) return;
    const [w, h] = [window.innerWidth, window.innerHeight];
    const taken: { x: number; y: number }[] = [];
    for (const m of this.marks) {
      // At the start the Sun is where one stands, at the end the star flown to.
      const here = m.at.distanceTo(space.at) < 1e-4;
      space.seen(m.at, this.v).applyMatrix4(space.camera.matrixWorldInverse);
      const front = this.v.z < 0;
      this.v.applyMatrix4(space.camera.projectionMatrix);
      const x = (this.v.x * 0.5 + 0.5) * w;
      const y = (0.5 - this.v.y * 0.5) * h;
      // What has gone dark behind has no name to show.
      const lit = m.main || !space.effects.brightness || space.shift > 0.35;
      const show = !here && lit && front && x > 8 && x < w - 90 && y > 150 && y < h - 210 && !taken.some((o) => Math.abs(o.x - x) < 96 && Math.abs(o.y - y) < 16);
      if (show) {
        taken.push({ x, y });
        m.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
      m.el.toggleAttribute('data-show', show);
    }
  }

  // ---- The flight ------------------------------------------------------------------------------

  private step(dt: number): void {
    if (this.playing) {
      this.aboard += (this.way.ship / PLAY_S) * dt;
      if (this.aboard >= this.way.ship) {
        this.aboard = this.way.ship;
        this.playing = false;
      }
    }
    this.now = moment(this.way, this.aboard);
    const { space, now } = this;
    if (!space) return;
    space.set(now, this.v.copy(space.way).multiplyScalar(now.gone * PC_PER_LY));
    if (this.want) {
      const k = 1 - Math.exp(-dt * 3.2);
      // The shorter way round.
      const turn = Math.atan2(Math.sin(this.want.yaw - this.yaw), Math.cos(this.want.yaw - this.yaw));
      this.yaw += turn * k;
      this.pitch += (this.want.pitch - this.pitch) * k;
      if (Math.abs(turn) + Math.abs(this.pitch - this.want.pitch) < 1e-3) this.want = null;
    }
    const cam = space.camera;
    cam.fov += (this.zoom - cam.fov) * (dt ? 1 - Math.exp(-dt * 8) : 1);
    space.look(this.yaw, this.pitch, GAL.n);
    space.update(dt);
    cam.updateMatrixWorld();
  }

  update(dt: number): void {
    if (!this.on || this.el?.dataset.ready !== 'true') return;
    this.step(dt);
    this.place();
    this.write();
  }

  private write(): void {
    const { el, now, way } = this;
    if (!el) return;
    const set = (k: string, t: string) => {
      const d = el.querySelector(`[data-f="${k}"]`)!;
      if (d.textContent !== t) d.textContent = t;
    };
    set('ship', span(this.aboard));
    set('home', span(now.home));
    // Cut, not rounded: no speed here is ever 100 %.
    const d = speedDigits(now.slack);
    const share = Math.floor((100 - now.slack * 100) * 10 ** d) / 10 ** d;
    set('speed', pct(num(Math.max(0, share), now.beta < 0.001 ? 0 : d)));
    set('gamma', tx`${num(now.gamma, now.gamma < 100 ? 2 : 0)} kat`);
    set('left', tx`${num(now.left + (this.on && (now.left > 1 || this.on.id === 'orion') ? short(this.on) : 0), now.left < 100 ? 2 : 0)} ışık yılı`);
    const end = this.aboard >= way.ship;
    const input = el.querySelector('input')!;
    if (this.playing || document.activeElement !== input) input.value = String(this.aboard / way.ship);
    el.querySelector('output')!.textContent = end ? tx('vardın') : now.braking ? tx('yavaşlıyor') : tx('hızlanıyor');
    el.querySelector<HTMLElement>('[data-play]')!.dataset.icon = this.playing ? 'pause' : 'play';
    el.querySelector<HTMLElement>('[data-end]')!.hidden = !end;
    const say = this.say(end);
    const p = el.querySelector('[data-say]')!;
    if (p.textContent !== say) p.textContent = say;
  }

  /** What there is to notice just now. */
  private say(end: boolean): string {
    const { now, way } = this;
    if (end && Math.cos(this.yaw) < -0.5) {
      const m = 4.83 + 5 * Math.log10(this.goal.length() / 10);
      return m < 6 ? tx`Güneş buradan ${num(m, 1)} kadirden bir yıldız: çıplak gözle görünür.` : tx`Güneş buradan ${num(m, 1)} kadirden bir yıldız: çıplak gözle görünmez.`;
    }
    if (end && this.on?.id === 'orion') return tx`Vardın: bulutsu 24 ışık yılı önünde. Sen ${span(way.ship)} yaşlandın, Dünya’da ${span(way.home)} geçti. Hubble’ın fotoğrafı gerçek boyutunda duruyor; göz onu çok daha sönük görürdü.`;
    if (end) return tx`Vardın. Sen ${span(way.ship)} yaşlandın, Dünya’da ${span(way.home)} geçti.`;
    const fx = this.space?.effects;
    if (fx && !fx.aberration && !fx.colour && !fx.brightness) return tx('Üç etki de kapalı: gökyüzü, duran birinin gördüğü gibi. Birini açıp farkı gör.');
    if (now.braking && now.gamma > way.topGamma * 0.55 && way.topGamma > 1.5) return tx('Yarı yol. Gemi arkasını döndü, motor artık yavaşlatıyor; içeride ağırlığın aynı.');
    if (now.braking) return now.beta > 0.6 ? tx('Yavaşladıkça gökyüzü yeniden açılıyor.') : tx('Yıldızlar yerlerine döndü. Hedef tam önünde.');
    if (now.gamma > 300) return tx('Tam önde, Büyük Patlama’dan kalan ışık bile görünür oluyor: mikrodalgalar görünür ışığa kaydı. Tekerlekle yaklaşıp bak.');
    if (now.gamma > 12) return tx('Bütün gökyüzü öndeki küçük bir dairede. Oradaki yıldızların görünen ışığı aslında kızılötesiydi.');
    if (now.gamma > 3 && fx?.brightness !== false) return tx('Arkan karardı: oradaki ışık kızılötesine kaydı. Geri bakıp gör.');
    if (now.beta > 0.5) return tx('Yıldızlar öne toplanıyor, öndekiler maviye kayıyor. Yanındaki yıldızlar bile artık önünde görünüyor.');
    if (now.beta > 0.12) return tx('Her saniye, saniyede 9,8 metre hızlanıyorsun: ağırlığın Dünya’daki gibi. Yıldızlar yavaş yavaş öne kayıyor.');
    return tx('Kalkış. Gökyüzü bildiğin gibi. Sürükleyerek çevrene bak.');
  }

  stop(): void {
    this.token++;
    const was = this.on;
    this.on = null;
    this.playing = false;
    this.marks = [];
    window.removeEventListener('keydown', this.keys, true);
    document.body.classList.remove('ship-on');
    this.el?.remove();
    this.el = null;
    this.space?.rest();
    const { view, engine } = this.host;
    if (was && view.active) engine.setView(view.scene, view.camera);
  }
}
