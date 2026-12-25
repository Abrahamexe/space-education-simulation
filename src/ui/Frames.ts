import { MathUtils, Vector3, type Object3D } from 'three';
import { SolarGlow } from '../bodies/SolarGlow';
import { KM_PER_AU, SECONDS_PER_DAY } from '../config/astro';
import { FRAMES, type Frame } from '../config/frames';
import { dateToJulian } from '../core/Time';
import { SCALE_CONFIG } from '../core/scale';
import { locale, tx } from '../i18n/core.ts';
import type { Spacecraft } from '../spacecraft/Spacecraft';
import type { UiContext } from './context';
import type { DrillRow, DrillSection } from './DrillMenu';
import type { EventCard } from './Events';
import { km, lightTime, num } from './format';
import { FrameStage } from './FrameStage';
import type { SearchItem } from './Search';
import { Stage } from './stage';

const REAL = 1 / SECONDS_PER_DAY;
const COLOR = '#e8dcc4';
const SUN_KM = 695_700;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dayFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const hourFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });

/** "Ünlü kareler": photographs known to everyone, seen again from where and when they were taken. */
export class Frames {
  private readonly stage: Stage;
  private readonly view: FrameStage;
  private on: Frame | null = null;
  private token = 0;
  private band: Object3D | null = null;
  /** Whether the orbits' lines were drawn before; none belongs on a photograph. */
  private orbits: boolean | null = null;
  private readonly glow = new SolarGlow();

  constructor(
    private readonly ctx: UiContext,
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    this.stage = new Stage(ctx);
    ctx.engine.world.add(this.glow);
    this.view = new FrameStage(ctx, (by) => {
      if (this.on) void this.start(FRAMES[(FRAMES.indexOf(this.on) + by + FRAMES.length) % FRAMES.length]);
    });
    this.view.onAway = (away) => {
      const f = this.on;
      this.ctx.pin?.('frame', away && f ? { name: this.craft(f).name, color: COLOR, at: (o) => (this.craft(f).body as Spacecraft).getAbsolutePosition(o) } : null);
      // The way back is on the card, also when it was closed.
      if (away && f && document.querySelector<HTMLElement>('.panel')?.dataset.open !== 'true') {
        this.ctx.showEvent?.(this.card(f));
        this.ctx.selection.select(this.ctx.nav.entry(f.body)!);
        this.fill(f);
      }
      document.querySelector('[data-event-act="back"]')?.toggleAttribute('hidden', !away);
    };
    // A photograph belongs to this view alone.
    ctx.engine.onFrame(() => {
      if (this.on && (ctx.views.moving || ctx.views.inGalaxy || ctx.views.inSurface)) this.leave();
      // Through a long lens one pixel of the sky's photograph would be a block as large as a world.
      const band = (this.band ??= ctx.engine.scene.getObjectByName('milky-way') ?? null);
      if (band && (this.on || !band.visible)) band.visible = !this.on || ctx.engine.camera.fov > 5;
    });
    ctx.selection.onSelect((e) => {
      if (this.on && e && e.id !== this.on.body) this.drop();
    });
  }

  private craft(f: Frame) {
    return this.ctx.nav.entry(f.craft)!;
  }

  readonly section: DrillSection = {
    id: 'frames',
    title: tx('Ünlü kareler'),
    hint: tx('Tarihe geçen uzay fotoğrafları, çekildikleri yerden ve andan canlı görüntüyle yan yana (T)'),
    live: true,
    count: FRAMES.length,
    fill: () => [{ rows: FRAMES.map((f) => this.row(f)) }],
    has: (id) => id.startsWith('fr:'),
    onOpen: (open) => {
      if (!open) this.leave();
    },
  };

  private row(f: Frame): DrillRow {
    return {
      id: `fr:${f.id}`,
      name: f.title,
      swatch: COLOR,
      meta: f.t.slice(0, 4),
      title: this.craft(f).name,
      run: () => void this.start(f),
    };
  }

  searchItems(): SearchItem[] {
    return FRAMES.map((f) => ({
      id: `fr:${f.id}`,
      name: f.title,
      group: tx('Ünlü kareler'),
      words: `fotoğraf photo picture famous ünlü kare ${f.source} ${f.id === 'dot90' ? 'pale blue dot' : ''} ${f.id === 'earthset26' ? 'earthrise earthset' : ''} ${this.craft(f).name}`,
      quiet: true,
      go: () => void this.start(f),
    }));
  }

  get currentId(): string | null {
    return this.on && `fr-${this.on.id}`;
  }

  get currentTitle(): string | null {
    return this.on?.title ?? null;
  }

  open(id: string): boolean {
    const f = FRAMES.find((x) => `fr-${x.id}` === id);
    if (f) void this.start(f);
    return !!f;
  }

  private async start(f: Frame): Promise<void> {
    const { ctx } = this;
    if (ctx.playground?.active) ctx.playground.exit();
    this.openList();
    this.drop();
    const token = ++this.token;
    const { time, rig, camera, origin } = ctx.engine;
    this.stage.enter();
    const craft = this.craft(f).body as Spacecraft;
    const picture = this.view.load(f);
    await craft.trajectory.ready();
    if (token !== this.token) return;
    time.setJd(dateToJulian(new Date(f.t)));
    time.setRate(REAL);
    // A photograph is one moment.
    time.paused = true;
    this.on = f;
    // The camera looks out of the craft: it is not in its own picture.
    craft.aboard = true;
    craft.locate(time.jdTdb);
    this.orbits ??= ctx.system.showOrbits;
    ctx.system.showOrbits = false;
    ctx.nameOnly?.(f.sights.map((s) => s.body));
    // Its true size at once: the Sun itself may still be on its way there.
    this.glow.show(f.glow ?? 0, SUN_KM / SCALE_CONFIG.real.kmPerUnit, KM_PER_AU / SCALE_CONFIG.real.kmPerUnit);
    ctx.showEvent?.(this.card(f));
    const body = ctx.nav.entry(f.body)!;
    ctx.selection.select(body);
    this.mark(`fr:${f.id}`);
    this.view.line = `${this.craft(f).name} · ${dayFmt.format(new Date(f.t))}`;
    await ctx.scaleTransition.settled();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (token !== this.token) return;
    craft.locate(time.jdTdb);
    const target = body.body;
    const way = craft.getAbsolutePosition(new Vector3()).sub(target.getAbsolutePosition(new Vector3()));
    const distance = way.length();
    way.normalize();
    // First beside what is on the picture, then back along the way to where the camera was.
    const near = target.getRadius() * 5;
    const here = origin.toAbsolute(camera.position, new Vector3()).distanceTo(target.getAbsolutePosition(new Vector3()));
    if (distance > near * 6 && here > near * 4) {
      await rig.flyTo(target, { distance: near, direction: way });
      if (token !== this.token) return;
    }
    const far = Math.log10(Math.max(1, distance / target.getRadius()));
    await rig.flyTo(target, { distance, direction: way, duration: MathUtils.clamp(1.6 + far * 0.8, 2.4, 6), arc: 0 });
    if (token !== this.token) return;
    await Promise.all([this.view.enter(f), picture]);
    if (token !== this.token) return;
    this.view.develop();
    this.fill(f);
  }

  /** How well the photograph lies over the scene is known once it does. */
  private fill(f: Frame): void {
    const dd = document.querySelector('[data-frame-fit]');
    if (dd && f.sights.length > 1) dd.textContent = tx`${num(this.view.error, 1)} piksel fark`;
  }

  private async again(f: Frame): Promise<void> {
    const token = this.token;
    this.view.onAway(false);
    await this.view.enter(f, 2);
    if (token === this.token) this.view.develop();
  }

  private drop(): void {
    this.token++;
    this.view.clear();
    this.ctx.pin?.('frame', null);
    this.glow.visible = false;
    this.ctx.nameOnly?.(null);
    if (!this.on) return;
    (this.craft(this.on).body as Spacecraft).aboard = false;
    this.on = null;
    this.ctx.showEvent?.(null);
  }

  private leave(): void {
    const was = this.on;
    this.drop();
    if (this.orbits !== null) this.ctx.system.showOrbits = this.orbits;
    this.orbits = null;
    this.stage.leave(!!was);
  }

  private card(f: Frame): EventCard {
    const when = new Date(f.t);
    const craft = this.craft(f);
    const [w, h] = f.size;
    const wide = MathUtils.radToDeg(2 * Math.atan(w / 2 / f.focal));
    const high = MathUtils.radToDeg(2 * Math.atan(h / 2 / f.focal));
    const deg = (v: number) => `${v < 1 ? num(v, 2) : num(v, v < 10 ? 1 : 0)}°`;
    const a = new Vector3();
    const b = new Vector3();
    const away = () => craft.body.getAbsolutePosition(a).distanceTo(this.ctx.nav.entry(f.body)!.body.getAbsolutePosition(b)) * SCALE_CONFIG.real.kmPerUnit;
    const hour = `${f.fitted ? '≈ ' : ''}${hourFmt.format(when)} UTC`;
    const stats: [string, string, string?][] = [
      [tx('Kamera'), craft.name],
      [tx('Saat'), hour],
      [tx('Görüş alanı'), `${f.rough ? '≈ ' : ''}${deg(wide)} × ${deg(high)}`],
      [tx('Kare ile hesap arasında'), f.sights.length > 1 ? '…' : tx('tek cisim: ölçülemez'), 'data-frame-fit'],
    ];
    return {
      body: f.body,
      html: `
      <header>
        <p class="panel-type">${esc(tx('Ünlü kare'))}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(f.title)}</h2>
        <p class="panel-sub">${esc(dayFmt.format(when))}</p>
        <p class="ct-lead">${esc(f.lead)}</p>
        <p class="panel-sub" data-event-live></p>
        <div class="panel-actions"><button type="button" class="pill" data-event-act="back" hidden>${esc(tx('Kareye dön'))}</button></div>
      </header>
      <dl class="ct-main ev-stats">${stats.map(([k, v, d]) => `<div><dt>${esc(k)}</dt><dd ${d ?? ''}>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="prose"><p>${esc(f.text)}</p><p><b>${esc(tx('Neler farklı?'))}</b> ${esc(f.differs)}</p><p>${esc(f.fitted ? tx('Fotoğrafın tam saati yayımlanmamış: cisimlerin karedeki gibi dizildiği an hesaplandı.') : tx('Sahne, fotoğrafın çekildiği andadır.'))} ${esc(tx('Fotoğraf yerine, üzerindeki cisimlerin ölçülen merkezleriyle oturtuldu. Çevrene bakmak için sahneyi sürükle.'))}</p></div>
      <p class="panel-src">${esc(tx`Fotoğraf: ${f.credit}, ${f.source}. Aracın yeri: JPL Horizons.`)}</p>`,
      act: (what) => {
        if (what === 'back') void this.again(f);
      },
      live: () => {
        const d = away();
        return tx`${km(Number(d.toPrecision(3)))} uzaktan: ışığın ${d < 3e5 ? tx`${num(d / 299_792.458, 2)} sn` : lightTime(d)} yolu`;
      },
    };
  }
}
