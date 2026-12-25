import { MathUtils, Vector3 } from 'three';
import type { Engine } from '../../core/Engine';
import { locale, tx } from '../../i18n/core.ts';
import { draw, follow, gaussFrom, type Future } from '../../physics/localGroupFutures';
import { FuturesScene } from '../../universe/shows/FuturesScene';
import type { UniverseView } from '../../universe/UniverseView';
import type { DrillSection } from '../DrillMenu';
import { icon } from '../icons';
import type { SearchItem } from '../Search';
import { alone } from './alone';
import { esc } from './ConstellationShow';

interface Fate {
  id: string;
  seed: number;
  title: string;
  lead: string;
}

/** Draws picked out of the many for what happens in them; any number is another. */
const FATES: readonly Fate[] = [
  { id: 'middle', seed: 0, title: tx('Ölçümlerin ortası'), lead: tx('Her ölçüm tam yazıldığı gibi alınırsa: önce uzaktan geçiş, sonra birleşme.') },
  { id: 'return', seed: 24, title: tx('Geçip geri dönme'), lead: tx('Diskler birbirine değer, kuyruklar savrulur; iki galaksi uzaklaşıp geri düşer.') },
  { id: 'headon', seed: 651, title: tx('Doğrudan çarpışma'), lead: tx('Andromeda dosdoğru üstümüze gelir. Yıldızlar çarpışmaz; araları çok boştur.') },
  { id: 'miss', seed: 7, title: tx('Iska'), lead: tx('Yana doğru biraz daha hızlıysa Andromeda uzaktan geçip gider.') },
];
interface Mark {
  t: number;
  name: string;
  text: string;
}

const num = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
const LY = 3.26156;
const SPAN = 10;
/** The chart's height stands for this many kpc. */
const TALL = 950;
/** How many draws lie behind the chosen one. */
const MANY = 120;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const UP = new Vector3(0, 1, 0);

/** "Andromeda ile gelecek": the Milky Way and Andromeda through the next ten billion years, in as many futures as the measurements allow. */
export class FuturesShow {
  private space: FuturesScene | null = null;
  private el: HTMLElement | null = null;
  private off: (() => void) | null = null;
  private on: Fate | null = null;
  private future: Future | null = null;
  private marks: Mark[] = [];
  private readonly many: { path: string; merged: boolean }[] = [];
  private want = 0;
  private playing = false;
  private inside = false;
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private jump = true;
  private last = 0;
  private steps = 10;
  private slow = 0;
  private readonly names: { el: HTMLElement; at: () => Vector3 | null }[] = [];
  private mark: (id: string | null) => void = () => undefined;

  constructor(private readonly engine: Engine, private readonly view: UniverseView, private readonly notice: (text: string) => void) {
    view.onActiveChange((on) => {
      if (!on) this.close();
    });
  }

  attach(mark: (id: string | null) => void): void {
    this.mark = mark;
  }

  readonly section: DrillSection = {
    id: 'futures',
    title: tx('Andromeda ile gelecek'),
    hint: tx('Çarpışacak mıyız? On milyar yıl, birçok olası gelecek'),
    count: FATES.length,
    fill: () => [
      {
        title: tx('Olası gelecekler'),
        rows: FATES.map((f) => ({ id: `mk-${f.id}`, name: f.title, swatch: '#9fc0ff', words: 'milkomeda andromeda collision çarpışma', run: () => this.open(f) })),
      },
      { title: tx('Ölçüm hatalarının içinden'), rows: [{ id: 'mk-roll', name: tx('Zar at'), swatch: '#ffffff', words: 'random rastgele', run: () => this.roll() }] },
    ],
    has: (id) => id.startsWith('mk-'),
  };

  searchItems(): SearchItem[] {
    const group = tx('Andromeda ile gelecek');
    return FATES.map((f) => ({ id: `mk-${f.id}`, name: f.title, group, words: 'milkomeda andromeda samanyolu milky way collision merger future çarpışma birleşme gelecek', quiet: true, go: () => this.open(f) }));
  }

  get currentId(): string | null {
    return this.on && `mk-${this.on.id}`;
  }

  openId(id: string): boolean {
    if (!id.startsWith('mk-')) return false;
    const f = FATES.find((x) => `mk-${x.id}` === id);
    const seed = Number(id.slice(4));
    if (f) this.open(f);
    else if (id.startsWith('mk-z') && Number.isInteger(seed) && seed > 0) this.open(this.drawn(seed));
    return true;
  }

  private drawn(seed: number): Fate {
    return FATES.find((f) => f.seed === seed) ?? { id: `z${seed}`, seed, title: tx`Gelecek ${num(seed)}`, lead: '' };
  }

  private roll(): void {
    this.open(this.drawn(1 + Math.floor(Math.random() * 99999)));
  }

  // ---- One future -------------------------------------------------------------------------------

  private open(f: Fate): void {
    const { engine } = this;
    if (!FuturesScene.able(engine.renderer)) return this.notice(tx('Bu ekran kartı yıldızları hesaplayamıyor.'));
    const first = !this.on;
    this.on = f;
    this.future = follow(draw(f.seed ? gaussFrom(f.seed) : () => 0), SPAN);
    this.space ??= new FuturesScene(engine.renderer, window.innerWidth < 760);
    this.space.begins(this.future);
    this.read();
    this.want = 0;
    this.playing = !calm();
    if (first) {
      this.inside = false;
      this.jump = true;
      this.yaw = this.pitch = 0;
      this.zoom = 1;
      alone(this);
    this.build();
      this.last = performance.now();
      this.off = engine.onFrame(() => this.frame());
      engine.rig.active = false;
      engine.postfx.dissolve.start(900, 1);
      this.frame();
      engine.setView(this.space.scene, this.space.camera);
    }
    this.mark(`mk-${f.id}`);
    this.fill();
  }

  /** What happens in this future, read off its paths. */
  private read(): void {
    const f = this.future!;
    const { gap, step } = f;
    const marks: Mark[] = [{ t: 0, name: tx('Bugün'), text: tx`Andromeda ${num(Math.round((gap[0] * LY) / 10) / 100, 2)} milyon ışık yılı uzakta ve yaklaşıyor.` }];
    const passes: { t: number; d: number; force: number }[] = [];
    const lmc = f.joined[3];
    const m33 = f.joined[2];
    if (lmc !== null) marks.push({ t: lmc, name: tx('Macellan düşüyor'), text: tx('Büyük Macellan Bulutu Samanyolu’na karışıyor.') });
    if (m33 !== null) marks.push({ t: m33, name: tx('Üçgen düşüyor'), text: tx('Üçgen Galaksisi Andromeda’ya karışıyor.') });
    let far = 0;
    let met = false;
    for (let i = 1; i < gap.length - 1; i++) {
      const t = i * step;
      if (gap[i] < gap[i - 1] && gap[i] <= gap[i + 1] && gap[i] < 620 && passes.length < 6) {
        // Small wobbles today, from the Cloud's pull, are no passage.
        passes.push({ t, d: gap[i], force: MathUtils.clamp(1.15 - gap[i] / 90, 0, 1) });
        if (!met || (gap[i] > 20 && passes.length < 3)) {
          marks.push({ t, name: met ? tx('İkinci geçiş') : tx('İlk geçiş'), text: tx`En yakın an: merkezler arası ${num(Math.round((gap[i] * LY) / 5) * 5)} bin ışık yılı.` });
          met = true;
        }
      }
      if (met && gap[i] > gap[i - 1] && gap[i] >= gap[i + 1] && gap[i] > 45 && !far) {
        far = gap[i];
        marks.push({ t, name: tx('Geri dönüş'), text: tx`${num(Math.round((gap[i] * LY) / 5) * 5)} bin ışık yılı açıldılar; kütleçekim onları geri çekiyor.` });
      }
    }
    if (f.merged !== null) {
      marks.push({ t: Math.min(f.merged + 0.05, SPAN), name: tx('Birleşme'), text: tx('Merkezler tek galakside buluşuyor.') });
      if (f.merged < 8.6) marks.push({ t: f.merged + 1.3, name: tx('Tek galaksi'), text: tx('Diskler dağıldı; yaşlı yıldızlardan yuvarlak, altın renkli bir galaksi kaldı.') });
    }
    const end = gap[gap.length - 1] * LY;
    if (f.merged === null) marks.push({ t: SPAN, name: tx('On milyar yıl sonra'), text: tx`Hâlâ iki galaksi, aralarında ${num(Math.round(end / 10) * 10)} bin ışık yılı.` });
    marks.sort((a, b) => a.t - b.t);
    this.marks = marks;
    this.space!.passes_ = passes;
  }

  close(): void {
    if (!this.on) return;
    this.on = null;
    this.playing = false;
    this.off?.();
    this.off = null;
    window.removeEventListener('keydown', this.keys, true);
    document.body.classList.remove('ship-on');
    this.el?.remove();
    this.el = null;
    this.names.length = 0;
    this.mark(null);
    const { engine } = this;
    if (engine.shown === this.space?.scene) {
      engine.postfx.dissolve.start(700, 1);
      engine.setView(this.view.scene, this.view.camera);
    }
    // Its memory goes back to the graphics card.
    this.space?.dispose();
    this.space = null;
  }

  // ---- Each frame --------------------------------------------------------------------------------

  private frame(): void {
    const now = performance.now();
    const raw = (now - this.last) / 1000;
    const dt = Math.min(0.1, raw);
    this.last = now;
    const { space, engine, future } = this;
    if (!this.on || !space || !future) return;
    if (engine.shown !== space.scene && this.off) engine.setView(space.scene, space.camera);
    if (this.playing) {
      // Slower where they meet, quicker through the empty stretches.
      const gap = future.gap[Math.min(future.gap.length - 1, Math.round(this.want / future.step))];
      const busy = future.merged !== null && this.want > future.merged + 1 ? 0.35 : 1 - MathUtils.smoothstep(gap, 90, 420);
      this.want = Math.min(SPAN, this.want + dt * MathUtils.lerp(0.32, 0.07, busy) * (this.inside ? 0.7 : 1));
      if (this.want >= SPAN) this.playing = false;
    }
    // As many steps as the card does without a stutter.
    this.slow += ((raw > 0.024 ? 1 : 0) - this.slow) * 0.1;
    this.steps = MathUtils.clamp(this.steps * (this.slow > 0.5 ? 0.9 : 1.03), 6, 70);
    space.lead(this.want, Math.round(this.steps));
    this.place(dt);
    space.paint(this.inside);
    this.name();
    this.write();
  }

  private place(dt: number): void {
    const space = this.space!;
    const t = space.time;
    const phone = window.innerWidth < 760;
    const a = space.place(0, t);
    const b = space.place(1, t);
    const gap = a.distanceTo(b);
    // The line the two come together on, as it lies today: kept, so that the picture does not swing with them.
    const line = space.place(1, 0).sub(space.place(0, 0)).normalize();
    if (this.inside) {
      // From the Sun, up is what the sky's turning would make it: here the Galaxy's band lies aslant.
      const eye = space.sunAt(t);
      const to = b.clone().sub(eye).normalize();
      const heart = a.clone().sub(eye).normalize();
      // Between Andromeda and the heart of the Milky Way, nearer to Andromeda.
      const mid = to.clone().multiplyScalar(0.84).add(heart.multiplyScalar(0.16)).normalize();
      if (mid.lengthSq() < 0.5) mid.copy(to);
      const up = UP.clone().applyAxisAngle(mid, 0.9);
      if (Math.abs(up.dot(mid)) > 0.94) up.set(1, 0, 0);
      const right = new Vector3().crossVectors(mid, up).normalize();
      this.aim.lerp(mid, this.jump ? 1 : 1 - Math.exp(-dt * 1.6)).normalize();
      this.jump = false;
      const look = this.aim.clone().applyAxisAngle(up, this.yaw).applyAxisAngle(right, this.pitch);
      space.look(eye, eye.clone().add(look), up, phone ? 0.34 : 0.16, MathUtils.clamp(72 * this.zoom, 25, 100));
      return;
    }
    // From behind the Milky Way while Andromeda is far; from the side of both once they meet.
    const close = 1 - MathUtils.smoothstep(gap, 290, 600);
    const now = b.clone().sub(a).setY(0);
    const beside = new Vector3().crossVectors(UP, now.lengthSq() > 25 ? now.normalize() : line).normalize();
    const behind = line.clone().multiplyScalar(-1).applyAxisAngle(UP, 0.26);
    if (this.jump) this.flank.copy(behind);
    if (beside.dot(this.flank) < 0) beside.negate();
    // Turned slowly: they whirl past each other faster than an eye wants to follow.
    const wish = behind.setY(0).normalize().multiplyScalar(1 - close).addScaledVector(beside, close);
    if (wish.lengthSq() > 0.01) this.flank.lerp(wish.normalize(), this.jump ? 1 : 1 - Math.exp(-dt * 0.9)).setY(0).normalize();
    const lean = MathUtils.clamp(0.3 + close * 0.22 + this.pitch, -1.5, 1.5);
    const back = this.flank.clone().applyAxisAngle(UP, this.yaw).multiplyScalar(Math.cos(lean)).addScaledVector(UP, Math.sin(lean));
    // One round galaxy with room about it, once they are one.
    const { merged } = this.future!;
    const settled = merged === null ? 0 : MathUtils.smoothstep(t, merged + 0.1, merged + 1.2);
    const wide = Math.min(0.54, 0.28 * (window.innerWidth / window.innerHeight));
    const reach = MathUtils.lerp(phone ? 120 : 84, (gap / 2 + 24 + settled * 26) / wide, close) * this.zoom;
    // Both on a level: the picture leans with the line between them.
    const across = b.clone().sub(a).normalize();
    const flat = across.addScaledVector(back, -across.dot(back));
    const up = UP.clone();
    if (flat.lengthSq() > 0.02) {
      const level = new Vector3().crossVectors(back, flat.normalize());
      if (level.dot(this.up) < 0) level.negate();
      up.lerp(level, close * (1 - settled));
    }
    this.up.lerp(up.normalize(), this.jump ? 1 : 1 - Math.exp(-dt * 1.2)).normalize();
    const target = a.clone().lerp(b, 0.5 * close);
    const k = this.jump ? 1 : 1 - Math.exp(-dt * 4);
    this.eye.lerp(target.clone().addScaledVector(back, reach), k);
    // Far apart, the picture's middle lies between the two as the eye sees them.
    const way = a.clone().sub(this.eye).normalize().multiplyScalar(0.62).add(b.clone().sub(this.eye).normalize().multiplyScalar(0.38)).normalize();
    this.aim.lerp(this.eye.clone().addScaledVector(way, reach).lerp(target, close), k);
    this.jump = false;
    space.look(this.eye, this.aim, this.up, phone ? 0.34 : 0.24, 42);
  }
  private readonly up = new Vector3(0, 1, 0);
  private readonly flank = new Vector3(1, 0, 0);

  private name(): void {
    const space = this.space!;
    const box = this.el!.querySelector<HTMLElement>('.sl-names')!;
    if (!this.names.length) {
      const add = (text: string, at: () => Vector3 | null, cls = '') => {
        const el = document.createElement('span');
        el.textContent = text;
        el.className = cls;
        box.append(el);
        this.names.push({ el, at });
      };
      const one = () => this.future!.merged !== null && space.time > this.future!.merged + 0.4;
      const under = (k: number) => () => (one() ? null : space.place(k, space.time).addScaledVector(space.camera.up, -space.below(k)));
      add(tx('Güneş'), () => (this.inside ? null : space.sunAt(space.time)), 'fu-sun');
      add(tx('Samanyolu'), () => (this.inside ? null : under(0)()));
      add(tx('Andromeda'), under(1));
      add(tx('Üçgen Galaksisi'), () => (this.gone(2) ? null : space.place(2, space.time).addScaledVector(space.camera.up, -space.below(2))));
      add(tx('Büyük Macellan Bulutu'), () => (this.gone(3) ? null : space.place(3, space.time).addScaledVector(space.camera.up, -space.below(3))));
    }
    const floor = window.innerHeight - this.el!.querySelector('footer')!.getBoundingClientRect().height - 24;
    const head = this.el!.querySelector('header')!.getBoundingClientRect();
    const side = this.el!.querySelector('aside')!.getBoundingClientRect();
    const placed: { x: number; y: number; w: number }[] = [];
    for (const { el, at } of this.names) {
      const p = at();
      const q = p && space.project(p);
      const w = el.offsetWidth;
      let show = !!q && q.y > 20 && q.y < floor && q.x > 8 && q.x + w + 12 < window.innerWidth && !(q.y < head.bottom && (q.x < window.innerWidth * 0.45 || window.innerWidth < 760)) && !(q.x + w + 16 > side.left && q.x < side.right && q.y > side.top - 14 && q.y < side.bottom + 14);
      if (q && show) {
        show = !placed.some((o) => Math.abs(q.y - o.y) < 17 && q.x < o.x + o.w + 8 && q.x + w + 8 > o.x);
        if (show) {
          placed.push({ x: q.x, y: q.y, w });
          el.style.transform = `translate3d(${(q.x + 9).toFixed(1)}px, ${(q.y - 8).toFixed(1)}px, 0)`;
        }
      }
      el.toggleAttribute('data-show', show);
    }
  }

  private gone(k: number): boolean {
    const j = this.future!.joined[k];
    return j !== null && this.space!.time > j;
  }

  // ---- Its page ----------------------------------------------------------------------------------

  private build(): void {
    const el = document.createElement('div');
    el.className = 'ship sunlife futures';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    const field = (k: string, t: string) => `<div><dt>${esc(t)}</dt><dd data-f="${k}"></dd></div>`;
    el.innerHTML = `
      <div class="sl-names" aria-hidden="true"></div>
      <header>
        <div><p class="panel-type">${esc(tx('Andromeda ile gelecek'))}</p><h2></h2><p data-say aria-live="polite"></p><p data-more></p></div>
        <button type="button" class="btn-icon" data-close aria-label="${esc(tx('Kapat'))}" title="${esc(tx('Kapat'))} (Esc)">${icon('close')}</button>
      </header>
      <aside>
        <div role="group" aria-label="${esc(tx('Bakış'))}"><button type="button" class="pill" data-view="out">${esc(tx('Dışarıdan'))}</button><button type="button" class="pill" data-view="in">${esc(tx('Güneş’ten gökyüzü'))}</button></div>
        <div role="group" aria-label="${esc(tx('Gelecek'))}"><button type="button" class="pill" data-roll>${esc(tx('Zar at'))}</button></div>
      </aside>
      <footer>
        <div class="deep-now"><button type="button" class="btn-icon" data-play data-icon="play" aria-label="${esc(tx('Oynat ya da duraklat'))}"></button><p><b data-age></b><span data-period></span></p></div>
        <div class="deep-chart">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path class="many"/><path class="many meets"/><path class="line"/></svg>
          <span class="deep-deg">${esc(tx('İki galaksinin arası; soluk çizgiler öteki olası gelecekler'))}</span>
          <div class="deep-marks"></div>
          <i class="deep-head"></i>
          <input type="range" min="0" max="1000" step="1" aria-label="${esc(tx('Bugünden sonra geçen süre'))}">
        </div>
        <div class="deep-periods" aria-hidden="true">${[0, 2, 4, 6, 8].map((a) => `<span style="flex:1"><i>${a ? esc(tx`${a} milyar yıl`) : esc(tx('Bugün'))}</i></span>`).join('')}</div>
        <dl>${field('gap', tx('Aradaki uzaklık'))}${field('v', tx('Yaklaşma hızı'))}${field('sun', tx('Güneş’in merkeze uzaklığı'))}${field('odds', tx('Buradaki geleceklerde birleşme'))}</dl>
        <p>${esc(tx('Galaksilerin yeri, hızı, kütlesi ve bunların hata payları Sawala ve ark. 2025’ten; her gelecek bu payların içinden bir çekiliştir. O çalışmada birleşme olasılığı on milyar yıl için yarı yarıya. Yıldızlar dört galaksinin çekiminde gerçekten hesaplanır, birbirlerini çekmezler; içeriden görünen Samanyolu bugünkü fotoğrafıdır. Kollar ve renkler çizimdir. Birleşen merkezlerin son hali yaklaşıktır; Güneş’in yolu bir örnektir.'))}</p>
      </footer>`;
    document.body.append(el);
    document.body.classList.add('ship-on');
    this.el = el;
    this.wire(el);
  }

  private curve(f: Future, every: number): string {
    const out: string[] = [];
    for (let i = 0; i < f.gap.length; i += every) out.push(`${((i / (f.gap.length - 1)) * 1000).toFixed(0)} ${(100 - (Math.min(f.gap[i], TALL) / TALL) * 96).toFixed(1)}`);
    return `M${out.join('L')}`;
  }

  /** The page for a new future. */
  private fill(): void {
    const { el, on, future } = this;
    if (!el || !on || !future) return;
    const lead = on.lead || (future.merged === null ? tx('Ölçüm hatalarının içinden çekilen bu gelecekte on milyar yılda birleşmiyorlar.') : tx`Ölçüm hatalarının içinden çekilen bu gelecekte ${num(future.merged, 1)} milyar yıl sonra birleşiyorlar.`);
    el.setAttribute('aria-label', on.title);
    el.querySelector('h2')!.textContent = on.title;
    el.querySelector('[data-say]')!.textContent = lead;
    el.querySelector('.line')!.setAttribute('d', this.curve(future, 4));
    el.querySelector('.deep-marks')!.innerHTML = this.marks.map((m, i) => `<button type="button" data-stop="${i}" style="left:${((m.t / SPAN) * 100).toFixed(2)}%" title="${esc(m.name)}" aria-label="${esc(m.name)}" tabindex="-1"></button>`).join('');
    if (this.many.length < MANY) this.others();
    else this.ghosts();
  }

  /** The many other futures, a few at a time. */
  private others(): void {
    if (!this.el) return;
    for (let i = 0; i < 3 && this.many.length < MANY; i++) {
      const f = follow(draw(gaussFrom(200_001 + this.many.length)), SPAN);
      this.many.push({ path: this.curve(f, 20), merged: f.merged !== null });
    }
    this.ghosts();
    if (this.many.length < MANY) setTimeout(() => this.others(), 40);
  }

  private ghosts(): void {
    const { el } = this;
    if (!el) return;
    const of = (m: boolean) => this.many.filter((x) => x.merged === m).map((x) => x.path).join('') || 'M0 0';
    el.querySelector('.many:not(.meets)')!.setAttribute('d', of(false));
    el.querySelector('.meets')!.setAttribute('d', of(true));
    el.querySelector('[data-f="odds"]')!.textContent = tx`${num(this.many.filter((x) => x.merged).length)} / ${num(this.many.length)}`;
  }

  private wire(el: HTMLElement): void {
    el.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.hasAttribute('data-close')) this.close();
      else if (b.hasAttribute('data-play')) this.play();
      else if (b.hasAttribute('data-roll')) this.roll();
      else if (b.dataset.stop) this.go(this.marks[Number(b.dataset.stop)].t);
      else if (b.dataset.view) {
        this.inside = b.dataset.view === 'in';
        this.yaw = this.pitch = 0;
        this.zoom = 1;
        this.jump = true;
        this.engine.postfx.dissolve.start(600, 1);
      }
    });
    const input = el.querySelector('input')!;
    input.addEventListener('input', () => this.go((Number(input.value) / 1000) * SPAN));
    const fingers = new Map<number, { x: number; y: number }>();
    const scale = (k: number) => (this.zoom = MathUtils.clamp(this.zoom * k, this.inside ? 0.35 : 0.2, this.inside ? 1.4 : 14));
    el.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button, input, footer')) return;
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      el.setPointerCapture(ev.pointerId);
    });
    el.addEventListener('pointermove', (ev) => {
      const was = fingers.get(ev.pointerId);
      if (!was) return;
      if (fingers.size === 2) {
        const o = [...fingers].find(([k]) => k !== ev.pointerId)![1];
        scale(Math.hypot(was.x - o.x, was.y - o.y) / Math.max(1, Math.hypot(ev.clientX - o.x, ev.clientY - o.y)));
      } else {
        const k = this.inside ? 0.0022 * this.zoom : -0.005;
        this.yaw += (ev.clientX - was.x) * k;
        this.pitch = MathUtils.clamp(this.pitch + (ev.clientY - was.y) * (this.inside ? k : 0.005), -2, 2);
      }
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    });
    const up = (ev: PointerEvent) => void fingers.delete(ev.pointerId);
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

  private go(t: number): void {
    this.playing = false;
    this.want = t;
  }

  private play(): void {
    if (!this.playing && this.want >= SPAN) this.want = 0;
    this.playing = !this.playing;
  }

  private readonly keys = (e: KeyboardEvent): void => {
    const { el } = this;
    if (!el) return;
    const slider = (e.target as HTMLElement).matches?.('input');
    e.stopImmediatePropagation();
    if (e.key === 'Escape') this.close();
    else if (!slider && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const next = e.key === 'ArrowRight' ? this.marks.find((m) => m.t > this.want + 0.02) : [...this.marks].reverse().find((m) => m.t < this.want - 0.02);
      if (next) this.go(next.t);
    } else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button:focus-visible')) {
      e.preventDefault();
      this.play();
    } else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]), input')];
      const i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };

  private write(): void {
    const { el, space, future } = this;
    if (!el || !space || !future) return;
    const text = (q: string, t: string) => {
      const d = el.querySelector(q)!;
      if (d.textContent !== t) d.textContent = t;
    };
    const t = space.time;
    const i = Math.min(future.gap.length - 1, Math.round(t / future.step));
    text('[data-age]', t < 0.02 ? tx('Bugün') : t < 1 ? tx`bundan ${num(Math.round(t * 100) * 10)} milyon yıl sonra` : tx`${num(t, 2)} milyar yıl sonra`);
    const m = [...this.marks].reverse().find((x) => x.t <= t + 0.03) ?? this.marks[0];
    text('[data-period]', m.name);
    text('[data-more]', m.text);
    el.querySelectorAll<HTMLElement>('[data-stop]').forEach((b, k) => b.toggleAttribute('data-on', this.marks[k] === m));
    const one = future.merged !== null && t > future.merged + 0.3;
    const g = future.gap[i] * LY;
    text('[data-f="gap"]', one ? tx('tek galaksi') : g > 1000 ? tx`${num(g / 1000, 2)} milyon ışık yılı` : tx`${num(Math.round(g))} bin ışık yılı`);
    const [a, b] = [Math.max(0, i - 1), Math.min(future.gap.length - 1, i + 1)];
    const v = -(future.gap[b] - future.gap[a]) / ((b - a) * future.step) / 1.02271;
    text('[data-f="v"]', one ? '–' : v >= 0 ? tx`${num(Math.round(v))} km/s` : tx`${num(Math.round(-v))} km/s uzaklaşıyor`);
    text('[data-f="sun"]', tx`${num(Math.round(space.sunAt(t).distanceTo(space.place(0, t)) * LY))} bin ışık yılı`);
    el.querySelector<HTMLElement>('.deep-head')!.style.left = `${((t / SPAN) * 100).toFixed(3)}%`;
    const input = el.querySelector('input')!;
    if (document.activeElement !== input || this.playing) input.value = String(Math.round((this.want / SPAN) * 1000));
    input.setAttribute('aria-valuetext', el.querySelector('[data-age]')!.textContent!);
    const pp = el.querySelector<HTMLElement>('[data-play]')!;
    const ic = this.playing ? 'pause' : 'play';
    if (pp.dataset.icon !== ic) pp.dataset.icon = ic;
    for (const x of el.querySelectorAll<HTMLElement>('[data-view]')) x.setAttribute('aria-pressed', String((x.dataset.view === 'in') === this.inside));
  }
}
