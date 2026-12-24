import { MathUtils, Quaternion, Vector3 } from 'three';
import { CelestialBody } from '../bodies/CelestialBody';
import type { InteriorCut } from '../bodies/Interior';
import { INTERIORS, type Interior } from '../config/interiors';
import { SECONDS_PER_DAY } from '../config/astro';
import { pct, tx } from '../i18n/core.ts';
import type { UiContext } from './context';
import type { DrillRow, DrillSection } from './DrillMenu';
import type { EventCard } from './Events';
import { km, num } from './format';
import type { SearchItem } from './Search';
import { Stage } from './stage';

const REAL = 1 / SECONDS_PER_DAY;
/** The camera's height over the equator (deg), and how far it stands from the lit side. */
const LAT = 24;
const FROM_SUN = 38;
/** Room between two names (CSS px), and from the limb to them. */
const STEP = 36;
const OUT = 30;
const SVG = 'http://www.w3.org/2000/svg';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Names of the layers beside the cut planet, each tied to its place on the face by a hairline. */
class LayerNames {
  private readonly el = document.createElement('div');
  private readonly svg = document.createElementNS(SVG, 'svg');
  private names: { el: HTMLElement; line: SVGPolylineElement; dot: SVGCircleElement }[] = [];
  private readonly p = new Vector3();
  private readonly c = new Vector3();

  constructor(private readonly ctx: UiContext) {
    this.el.className = 'layer-names';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.append(this.svg);
    document.body.append(this.el);
  }

  show(def: Interior | null): void {
    for (const n of this.names) {
      n.el.remove();
      n.line.remove();
      n.dot.remove();
    }
    this.names = (def?.layers ?? []).map((l) => {
      const el = document.createElement('span');
      el.textContent = l.name;
      el.style.setProperty('--swatch', l.color);
      const line = document.createElementNS(SVG, 'polyline');
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('r', '2.5');
      this.svg.append(line, dot);
      this.el.append(el);
      return { el, line, dot };
    });
    this.el.dataset.on = 'false';
  }

  update(body: CelestialBody, cut: InteriorCut, up: number): void {
    if (!this.names.length) return;
    const { camera, origin } = this.ctx.engine;
    const [w, h] = [window.innerWidth, window.innerHeight];
    // Narrow screens have no room beside the planet: the card's list names the colours.
    const on = w > 900;
    this.el.dataset.on = String(on);
    if (!on) return;
    const screen = (v: Vector3) => {
      v.project(camera);
      return [(v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h] as const;
    };
    origin.toRender(body.getAbsolutePosition(this.c), this.c);
    const dist = this.c.distanceTo(camera.position);
    const [cx, cy] = screen(this.c);
    const R = (body.getRadius() / Math.sqrt(Math.max(dist * dist - body.getRadius() ** 2, 1e-12)) / Math.tan(MathUtils.degToRad(camera.fov) / 2)) * (h / 2);
    const n = this.names.length;
    const at = this.names.map((_, i) => {
      // From the top of the face down to the core, so that the names stand in the layers' order.
      const y = up * MathUtils.lerp(0.68, -0.06, n > 1 ? i / (n - 1) : 0.5);
      cut.place(i, y, 1, this.p);
      const right = screen(body.atmoBody.localToWorld(this.p));
      if (right[0] >= cx) return right;
      cut.place(i, y, -1, this.p);
      return screen(body.atmoBody.localToWorld(this.p));
    });
    const order = at.map((_, i) => i).sort((a, b) => at[a][1] - at[b][1]);
    const ys = order.map((i) => at[i][1]);
    for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + STEP);
    const shift = Math.max(0, (ys[ys.length - 1] - Math.max(cy + R * 0.9, at[order[n - 1]][1])) / 2);
    const x = cx + R + OUT;
    order.forEach((i, k) => {
      const y = ys[k] - shift;
      const { el, line, dot } = this.names[i];
      el.style.transform = `translate3d(${(x + 6).toFixed(1)}px, ${(y - 8).toFixed(1)}px, 0)`;
      line.setAttribute('points', `${at[i][0].toFixed(1)},${at[i][1].toFixed(1)} ${(x - 14).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`);
      dot.setAttribute('cx', at[i][0].toFixed(1));
      dot.setAttribute('cy', at[i][1].toFixed(1));
    });
  }

  hide(): void {
    this.el.dataset.on = 'false';
  }

  set pick(i: number) {
    this.names.forEach((n, k) => {
      const dim = i >= 0 && i !== k;
      n.el.toggleAttribute('data-dim', dim);
      n.line.toggleAttribute('data-dim', dim);
      n.dot.toggleAttribute('data-dim', dim);
    });
  }
}

/** "İç yapılar": planets and moons cut open, their layers at true thickness and what they are known from. */
export class Interiors {
  private readonly stage: Stage;
  private readonly names: LayerNames;
  private on: Interior | null = null;
  private cut: InteriorCut | null = null;
  private up = 1;
  private token = 0;

  constructor(
    private readonly ctx: UiContext,
    private readonly openList: () => void,
    private readonly mark: (id: string) => void,
  ) {
    this.stage = new Stage(ctx);
    this.names = new LayerNames(ctx);
    ctx.selection.onSelect((e) => {
      if (this.on && e?.id !== this.on.id) this.drop();
    });
    ctx.engine.onFrame(() => {
      if (this.on && this.cut) this.names.update(this.body(this.on), this.cut, this.up);
    });
    // A layer pointed at in the card's list stands out in the planet.
    const point = (e: Event) => {
      const li = (e.target as HTMLElement).closest?.<HTMLElement>('[data-layer]');
      this.pick = li ? Number(li.dataset.layer) : -1;
    };
    document.addEventListener('pointerover', point);
    document.addEventListener('focusin', point);
  }

  private set pick(i: number) {
    if (!this.cut) return;
    this.cut.pick = i;
    this.names.pick = i;
  }

  static has(id: string): boolean {
    return INTERIORS.some((d) => d.id === id);
  }

  private body(d: Interior): CelestialBody {
    return this.ctx.nav.entry(d.id)!.body as CelestialBody;
  }

  readonly section: DrillSection = {
    id: 'interiors',
    title: tx('İç yapılar'),
    hint: tx('Gezegenlerin ve uyduların kesiti: katmanları gerçek kalınlıklarıyla (L)'),
    live: true,
    count: INTERIORS.length,
    fill: () => [
      { title: tx('Gezegenler'), rows: INTERIORS.filter((d) => !d.moon).map((d) => this.row(d)) },
      { title: tx('Uydular'), rows: INTERIORS.filter((d) => d.moon).map((d) => this.row(d)) },
    ],
    has: (id) => id.startsWith('in:'),
    onOpen: (open) => {
      if (!open) this.leave();
    },
  };

  private row(d: Interior): DrillRow {
    return { id: `in:${d.id}`, name: this.ctx.nav.entry(d.id)?.name ?? d.id, swatch: d.layers[d.layers.length - 1].color, meta: tx`${d.layers.length} katman`, run: () => void this.start(d) };
  }

  searchItems(): SearchItem[] {
    return INTERIORS.map((d) => ({
      id: `in:${d.id}`,
      name: tx`${this.ctx.nav.entry(d.id)?.name ?? d.id} içi`,
      group: tx('İç yapılar'),
      words: `interior core mantle crust layers çekirdek manto kabuk katman ${d.layers.map((l) => l.name).join(' ')}`,
      quiet: true,
      go: () => void this.start(d),
    }));
  }

  get currentId(): string | null {
    return this.on && `in-${this.on.id}`;
  }

  get currentTitle(): string | null {
    return this.on && tx`${this.body(this.on).name} içi`;
  }

  open(id: string): boolean {
    const d = INTERIORS.find((x) => `in-${x.id}` === id);
    if (d) void this.start(d);
    return !!d;
  }

  private async start(d: Interior): Promise<void> {
    const { ctx } = this;
    if (ctx.playground?.active) ctx.playground.exit();
    this.openList();
    this.drop();
    const token = ++this.token;
    const { time, rig, camera } = ctx.engine;
    this.stage.enter();
    time.setRate(REAL);
    if (time.paused) time.togglePause();
    this.on = d;
    const body = this.body(d);
    ctx.showEvent?.(this.card(d));
    ctx.selection.select(ctx.nav.entry(d.id)!);
    this.mark(`in:${d.id}`);
    await ctx.scaleTransition.settled();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (token !== this.token) return;
    const from = this.direction(body);
    this.names.show(d);
    this.cut = body.openInterior(d, from);
    this.pick = -1;
    const narrow = camera.aspect < 1 ? Math.min(1 / camera.aspect, 2.2) * 0.9 : 1;
    const rings = body.rings ? 1.25 : 1;
    await rig.flyTo(body, { distance: (body.getRadius() / Math.tan(MathUtils.degToRad(rig.fov) / 2)) * 1.75 * narrow * rings, direction: from });
  }

  /** From above its equator, a little beside the Sun: the faces towards the camera, the lit half in view. */
  private direction(body: CelestialBody): Vector3 {
    const pole = new Vector3(0, 1, 0).applyQuaternion(body.atmoBody.getWorldQuaternion(new Quaternion()));
    const sun = body.getAbsolutePosition(new Vector3()).negate().normalize();
    const tilt = pole.dot(sun);
    // North up, unless its south pole is turned well towards the Sun (Uranus lies on its side).
    this.up = Math.abs(tilt) > 0.5 ? Math.sign(tilt) : pole.y < 0 ? -1 : 1;
    pole.multiplyScalar(this.up);
    const side = sun.addScaledVector(pole, -sun.dot(pole));
    if (side.lengthSq() < 1e-4) side.set(pole.y, pole.z, pole.x).cross(pole);
    side.normalize().applyAxisAngle(pole, MathUtils.degToRad(FROM_SUN));
    return side.multiplyScalar(Math.cos(MathUtils.degToRad(LAT))).addScaledVector(pole, Math.sin(MathUtils.degToRad(LAT)));
  }

  private drop(): void {
    this.token++;
    if (!this.on) return;
    this.pick = -1;
    this.body(this.on).openInterior(null);
    this.on = null;
    this.cut = null;
    this.names.show(null);
    this.ctx.showEvent?.(null);
  }

  private leave(): void {
    const was = this.on;
    this.drop();
    if (this.stage.leave() && was && !this.ctx.views.moving) void this.ctx.nav.home();
  }

  private card(d: Interior): EventCard {
    const top = d.layers[0].r;
    const rows = d.layers
      .map((l, i) => {
        const thick = l.r - (d.layers[i + 1]?.r ?? 0);
        return `<li data-layer="${i}" tabindex="0" style="--swatch:${l.color}"><b>${esc(l.name)}</b><i>${esc(pct(num((thick / top) * 100, thick / top < 0.01 ? 1 : 0)))}</i><span>${esc(l.range)}</span><span>${esc(l.note)}</span></li>`;
      })
      .join('');
    return {
      body: d.id,
      html: `
      <header>
        <p class="panel-type">${esc(tx('İç yapı'))}</p>
        <h2 class="panel-title" id="panel-title" data-long>${esc(this.body(d).name)}</h2>
        <p class="panel-sub">${esc(tx`Merkezine ${km(Math.round(top))}`)}</p>
        <p class="ct-lead">${esc(d.lead)}</p>
      </header>
      <section class="layers"><h3>${esc(tx('Dıştan içe'))}</h3><ol>${rows}</ol></section>
      <div class="prose"><p><b>${esc(tx('Nereden biliyoruz?'))}</b> ${esc(d.known)}</p><p>${esc(tx('Kalınlıklar gerçek oranında; yüzde, yarıçaptaki paydır. Renkler ve dokular temsilîdir, parlaklık sıcaklığı anlatır.'))}</p></div>
      <p class="panel-src">${esc(tx`Kaynak: ${d.source}`)}</p>`,
      act: () => undefined,
      live: () => '',
    };
  }
}
