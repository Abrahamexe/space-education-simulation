import { Vector3 } from 'three';
import { decodeShare, encodeShare, type ShareState } from '../core/share';
import { dateToJulian } from '../core/Time';
import { SCALES } from '../config/universe';
import { SECONDS_PER_DAY } from '../config/astro';
import type { GalaxyView } from '../galaxy/GalaxyView';
import { locale, tx } from '../i18n/core.ts';
import type { SkyBodyId } from '../surface/astro';
import type { SurfaceTarget, SurfaceView } from '../surface/SurfaceView';
import { worldSite } from '../surface/worlds';
import type { UniverseView } from '../universe/UniverseView';
import type { UiContext } from './context';
import type { GalaxyHud } from './GalaxyHud';
import { PhotoMode } from './PhotoMode';
import type { UniverseHud } from './UniverseHud';
import type { Level, UniverseScale } from './scalePath';

const REAL = 1 / SECONDS_PER_DAY;
/** Closer to the computer's clock than this, a view is of "now" (days). */
const NOW = 1 / 1440;
type Triple = [number, number, number];
const triple = (v: Vector3): Triple => [v.x, v.y, v.z];
const vector = (t: Triple) => new Vector3(...t);

interface Parts {
  ctx: UiContext;
  galaxy: GalaxyView;
  galaxyHud: GalaxyHud;
  universe: UniverseView;
  universeHud: UniverseHud;
  surface: SurfaceView;
}

/** The present view as a link and as a picture, in every view; and the way from a link to its view. */
export class Share {
  private readonly photo: PhotoMode;

  constructor(private readonly p: Parts) {
    this.photo = new PhotoMode(p.ctx, () => this.caption(), () => void this.copyLink());
    p.ctx.share = { copyLink: () => void this.copyLink(), photo: () => this.photo.open() };
    window.addEventListener('hashchange', () => {
      const s = this.read();
      if (s) void this.open(s);
    });
  }

  /** The address names what a link opened only as long as that is open: loaded again, it would bring back what was left. */
  private watch(s: ShareState): void {
    window.clearInterval(this.watching);
    const asked = s.event ?? s.id;
    if (!asked || !location.hash) return;
    let there = false;
    this.watching = window.setInterval(() => {
      const now = this.state();
      if ((now.event ?? now.id) === asked) there = true;
      else if (there) {
        window.clearInterval(this.watching);
        history.replaceState(null, '', location.pathname + location.search);
      }
    }, 700);
  }
  private watching = 0;

  /** The view asked for by the address, if any. */
  read(): ShareState | null {
    return decodeShare(location.hash);
  }

  // ---- The view as it stands ------------------------------------------------------------

  state(): ShareState {
    const { ctx, galaxy, galaxyHud, universe, universeHud, surface } = this.p;
    const { time, rig } = ctx.engine;
    const s: ShareState = { view: 'solar' };
    if (surface.active) {
      const t = surface.selected;
      s.view = 'surface';
      s.site = { lat: surface.site.latDeg, lon: surface.site.lonDeg, heightM: surface.site.heightM, name: surface.siteName };
      s.look = [surface.look.az, surface.look.alt, surface.look.fov];
      if (t?.kind === 'body' || t?.kind === 'shower' || t?.kind === 'dso') s.id = `${t.kind}:${t.id}`;
    } else if (universe.active || galaxy.active) {
      const view = universe.active ? universe : galaxy;
      const pose = view.pose;
      s.view = universe.active ? 'universe' : 'galaxy';
      s.offset = triple(pose.offset);
      s.up = triple(pose.up);
      s.id = (universe.active ? universeHud.selectedId : galaxyHud.selectedId) ?? undefined;
      if (universe.active) s.scale = universe.currentScale().id;
      // A moving object is found by its name; the map stands still.
      // One of a catalogue is kept with its place too, should the list have changed since.
      if (!s.id || universe.active || /^(cat|near-star)-/.test(s.id)) s.at = triple(pose.at);
    } else {
      const event = ctx.staged?.find((l) => l.currentId)?.currentId;
      const body = rig.followed ?? ctx.nav.entry('sun')!.body;
      s.id = event ? undefined : (ctx.selection.selected?.id ?? ctx.system.focusables.find((e) => e.body === body)?.id ?? 'sun');
      if (event) s.event = event;
      s.offset = triple(rig.offset().divideScalar(body.getRadius()));
      if (ctx.scaleTransition.mode === 'real') s.real = true;
    }
    if (Math.abs(time.jd - dateToJulian(new Date())) > NOW) s.time = Math.round((time.jd - 2440587.5) * 86_400_000);
    if (Math.abs(time.rate - REAL) > 1e-12) s.rate = time.rate;
    if (time.paused) s.paused = true;
    return s;
  }

  link(): string {
    const url = new URL(location.href);
    url.hash = encodeShare(this.state());
    return url.href;
  }

  private async copyLink(): Promise<void> {
    const { ctx } = this.p;
    if (ctx.playground?.active) return ctx.notice?.(tx('Oyun alanının bağlantısı alınamaz; önce oyun alanından çık.'));
    const link = this.link();
    try {
      await navigator.clipboard.writeText(link);
      ctx.notice?.(this.p.surface.active && !this.p.surface.world ? tx('Bağlantı kopyalandı. İçinde gözlem yerinin adı ve yaklaşık konumu (0,1°) var.') : tx('Bağlantı kopyalandı: açan, bu görünümü görür.'));
    } catch {
      // No leave to write there: the address bar holds it.
      history.replaceState(null, '', link);
      ctx.notice?.(tx('Kopyalanamadı; bağlantı adres çubuğunda.'));
    }
  }

  /** What the picture shows, and when. */
  private caption(): { title: string; date: string } {
    const { ctx, galaxy, galaxyHud, universe, universeHud, surface } = this.p;
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(ctx.engine.time.date);
    if (surface.active) return { title: surface.world ? `${surface.world.name} · ${surface.world.region}` : `${tx('Gökyüzü')} · ${surface.siteName}`, date };
    // Far off, the clock of here says nothing.
    if (universe.active) return { title: universe.targets.find((t) => t.def.id === universeHud.selectedId)?.def.name ?? universe.currentScale().name, date: '' };
    if (galaxy.active) return { title: galaxy.targets.find((t) => t.id === galaxyHud.selectedId)?.name ?? tx('Samanyolu'), date: '' };
    return { title: ctx.staged?.find((l) => l.currentId)?.currentTitle ?? ctx.selection.selected?.name ?? tx('Güneş Sistemi'), date };
  }

  // ---- From a link to its view -----------------------------------------------------------

  async open(s: ShareState): Promise<void> {
    this.watch(s);
    const { ctx, galaxy, galaxyHud, universe, universeHud, surface } = this.p;
    const { views, nav } = ctx;
    const { time, rig } = ctx.engine;
    if (ctx.playground?.active) ctx.playground.exit();
    const clock = () => {
      if (s.time !== undefined) time.setJd(2440587.5 + s.time / 86_400_000);
      else time.setNow();
      time.setRate(s.rate ?? REAL);
      time.paused = !!s.paused;
    };
    if (s.view === 'surface') {
      if (views.level !== 'solar' && !(await this.reach('solar'))) return;
      const world = worldSite(s.site?.name);
      if (s.site && !world) surface.visit({ latDeg: s.site.lat, lonDeg: s.site.lon, heightM: s.site.heightM }, s.site.name);
      const [az, alt, fov] = s.look ?? [180, 30, 75];
      const m = /^(body|shower|dso):(.+)$/.exec(s.id ?? '');
      const target = m ? ({ kind: m[1], id: m[2] as SkyBodyId } as SurfaceTarget) : undefined;
      views.goToSurface({ jd: s.time === undefined ? dateToJulian(new Date()) : 2440587.5 + s.time / 86_400_000, target, fov, look: { az, alt }, world: world?.id });
      return;
    }
    if (s.view === 'solar') {
      if (views.level !== 'solar' && !(await this.reach('solar'))) return;
      if (s.event && ctx.staged?.some((l) => l.open(s.event!))) return;
      clock();
      ctx.scaleTransition.set(s.real ? 'real' : 'cinematic');
      await ctx.scaleTransition.settled();
      // The bodies stand in their places of that date a frame later.
      await ctx.engine.nextFrame(() => undefined);
      const e = (s.id && nav.entry(s.id)) || nav.entry('sun')!;
      // A craft is there only within its own mode, on a date it has.
      if (e.kind === 'craft' && ctx.openCraft) {
        ctx.openCraft(e.id);
        return;
      }
      if (e.id !== 'sun') ctx.selection.select(e);
      if (!s.offset) return void nav.flyTo(e);
      const offset = vector(s.offset);
      await rig.flyTo(e.body, { distance: Math.max(offset.length(), 1.01) * e.body.getRadius(), direction: offset });
      return;
    }
    const level: Level = s.view === 'galaxy' ? 'milkyWay' : ((SCALES.find((x) => x.id === s.scale)?.id ?? 'laniakea') as UniverseScale);
    if (!(await this.reach(level))) return;
    // The trip's last leg, the flight to the scale, gives way to the one to the view itself.
    views.cancelRoute();
    clock();
    if (s.view === 'galaxy') {
      // A scene of its own takes its own places.
      if (s.id && galaxyHud.openShow(s.id)) return;
      const known = !!s.id && (await galaxyHud.goId(s.id));
      if (s.offset) await galaxy.flyToPose(vector(s.offset), vector(s.up ?? triple(galaxy.pose.up)), known ? undefined : vector(s.at ?? [0, 0, 0]));
    } else {
      if (s.id) await universeHud.goPlace(s.id);
      else void universeHud.selectScale(level as UniverseScale);
      if (s.offset && s.at) await universe.flyToPose(vector(s.offset), vector(s.up ?? triple(universe.pose.up)), vector(s.at));
    }
  }

  /** Travels to a level of the scale path; false if the trip was broken off. */
  private async reach(level: Level): Promise<boolean> {
    const { ctx, galaxy, universe } = this.p;
    const wanted = () => (level === 'solar' ? ctx.views.level === 'solar' : level === 'milkyWay' ? galaxy.active && !universe.active : universe.active);
    ctx.views.navigateTo(level);
    const t0 = performance.now();
    while (!wanted() || ctx.views.moving) {
      if (performance.now() - t0 > 90_000) return false;
      await ctx.engine.nextFrame(() => undefined);
    }
    return true;
  }
}
