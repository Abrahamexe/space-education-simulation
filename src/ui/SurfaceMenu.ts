import * as A from 'astronomy-engine';
import type { Engine } from '../core/Engine';
import { bvToKelvin, mulMat3Vec, observer, radecToVec, refract, riseTransitSet, altAz, type SkyBodyId, type Vec3 } from '../surface/astro';
import { directionShort, moonPhaseName, planetLook, whereInSky } from '../surface/skyGuide';
import type { SurfaceView } from '../surface/SurfaceView';
import { STAR_STRIDE } from '../surface/StarLayer';
import { meteorColor } from '../surface/Meteors';
import type { DsoKind } from '../surface/deepSkyCatalog';
import { blackbodyLinear } from '../utils/color';
import { DrillMenu, type DrillItem } from './DrillMenu';
import { WORLD_SITES } from '../surface/worlds';
import { worldPassage } from '../surface/worldSky';
import { CATALOGS } from '../galaxy/catalog/catalogs';
import { PLACE_SWATCH } from './UniverseMenu';
import type { SearchItem } from './Search';
import { lang, locale, tx } from '../i18n/core.ts';

/**
 * Left menu of the sky view. "Ay ve gezegenler" says where each stands right now from this site; the
 * other headings list what is well up at this moment (written again each time they open). Every entry
 * turns the camera to its object.
 */

const DEG = Math.PI / 180;
const BODIES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const;
const LOOK: Record<SkyBodyId, [string, string]> = {
  Moon: [tx('Ay'), '#d9dce2'],
  Mercury: [tx('Merkür'), '#b0a396'],
  Venus: [tx('Venüs'), '#f0dcb0'],
  Mars: ['Mars', '#e0744a'],
  Jupiter: [tx('Jüpiter'), '#e0b88c'],
  Saturn: [tx('Satürn'), '#ead6a0'],
  Uranus: [tx('Uranüs'), '#9fe0e6'],
  Neptune: [tx('Neptün'), '#6f8dff'],
  Sun: [tx('Güneş'), '#fff1c9'],
  Earth: [tx('Dünya'), '#6fa8ff'],
};

const n1 = (x: number) => x.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });

interface Row {
  title: string;
  where: string;
  note: string;
  /** Its dot (none: the row is not a thing in the sky). */
  swatch?: string;
  go: () => void;
}

const css = (c: readonly number[]) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;
/** The colours these kinds have in the Milky Way's menu. */
const DSO_SWATCH: Record<DsoKind, string> = {
  galaxy: PLACE_SWATCH.galaxy,
  nebula: css(CATALOGS.hii.color),
  planetary: css(CATALOGS.planetaries.color),
  remnant: css(CATALOGS.remnants.color),
  cluster: css(CATALOGS.open.color),
  globular: css(CATALOGS.globulars.color),
};
/** The satellites' colour in the sky: sunlight. */
const SAT_SWATCH = '#fff7e6';

export class SurfaceMenu {
  readonly el: HTMLElement;
  private readonly menu: DrillMenu;
  private brightestByCon: Map<string, number> | null = null;
  private lastSync = 0;
  /** Rise times and the end of daylight: worked out again only when the clock has moved on. */
  private slow = { at: Number.NaN, site: '', rise: new Map<SkyBodyId, Date | null>(), dark: null as Date | null };

  constructor(
    engine: Engine,
    private readonly view: SurfaceView,
    /** Wall-clock time at the site, "18:47". */
    private readonly clock: (d: Date) => string,
    on: { settings: () => void; leave: () => void },
  ) {
    this.el = document.createElement('div');
    this.el.className = 'ux-left sf-left';
    const live = (id: string, title: string, rows: () => Row[], empty: string): DrillItem => ({
      id,
      title,
      live: true,
      empty,
      fill: () => [{ rows: rows().map((r) => ({ name: r.title, note: [r.where, r.note].filter(Boolean).join(' · '), swatch: r.swatch, run: r.go })) }],
    });
    this.menu = new DrillMenu(tx('Gökyüzü'), [
      {
        id: 'bodies',
        title: tx('Ay ve gezegenler'),
        hint: tx('Şu an gökte'),
        live: true,
        fill: () => [
          {
            rows: this.inSky().map((id) => ({
              id,
              name: LOOK[id][0],
              swatch: LOOK[id][1],
              run: () => view.select({ kind: 'body', id }, { look: true, fov: id === 'Moon' ? 6 : 30 }),
            })),
          },
        ],
      },
      live('constellations', tx('Takımyıldızlar'), () => this.constellations(), tx('Yüksekte belirgin bir takımyıldız yok.')),
      live('stars', tx('En parlak yıldızlar'), () => this.stars(), tx('Bu ışık kirliliğinde parlak yıldız seçilmiyor.')),
      live('deepsky', tx('Derin gökyüzü'), () => this.deepSky(), tx('Şu an ufkun üstünde derin gökyüzü cismi yok.')),
      live('showers', tx('Meteor yağmurları'), () => this.showers(), tx('Bu tarihte etkin bir meteor yağmuru yok.')),
      live('satellites', tx('Yapay uydular'), () => this.satellites(), tx('Şu an Güneş ışığı alan ve ufkun üstünde parlak bir uydu yok.')),
      'gap',
      {
        id: 'worlds',
        title: tx('Başka dünyalar'),
        count: WORLD_SITES.length,
        hint: tx('Ay\'ın ve Mars\'ın yüzeyi, gerçek yükseklik verisiyle'),
        live: true,
        has: (id) => WORLD_SITES.some((w) => w.id === id),
        fill: () => [
          ...(['Moon', 'Mars'] as const).map((world) => ({
            title: LOOK[world][0],
            rows: WORLD_SITES.filter((w) => w.world === world).map((w) => ({ id: w.id, name: w.name, tag: w.region, meta: w.landed.slice(0, 4), swatch: LOOK[world][1], run: () => void this.toWorld(w.id) })),
          })),
          ...(this.view.world
            ? [
                {
                  title: tx('Güneş'),
                  rows: [
                    { name: tx('Gündoğumu'), run: () => this.light(1.5, true) },
                    { name: tx('Sabah'), run: () => this.light(14, true) },
                    { name: tx('Günbatımı'), run: () => this.light(1.5, false) },
                    { name: tx('Gece'), run: () => this.light(-20, false) },
                  ],
                },
                { title: LOOK.Earth[0], rows: [{ name: tx('Dünya\'ya dön'), swatch: LOOK.Earth[1], run: () => this.view.leaveWorld() }] },
              ]
            : []),
        ],
      },
      { kind: 'action', id: 'settings', title: tx('Konum ve ayarlar'), meta: 'L', hint: tx('Konum, bakış yönü ve ışık kirliliği (L)'), run: on.settings },
      { kind: 'action', id: 'leave', title: tx('Uzaya çık'), meta: 'Esc', hint: tx('Güneş Sistemi\'ne dön (Esc)'), run: on.leave },
    ]);
    this.el.append(this.menu.el);
    let list: string | null = null;
    engine.onFrame(() => {
      if (!view.active || this.hidden) return;
      // At once when the list opens, then every second.
      if (this.menu.section === list && performance.now() - this.lastSync < 1000) return;
      list = this.menu.section;
      this.sync();
    });
  }

  /** To a landing site, with word of the wait: its ground is some 15 MB. */
  async toWorld(id: string): Promise<void> {
    const w = WORLD_SITES.find((x) => x.id === id);
    if (!w || this.view.world === w) return this.view.select({ kind: 'place' });
    this.menu.setFoot(tx`${w.name} yükleniyor…`);
    this.busy = true;
    const ok = await this.view.goWorld(id);
    this.busy = false;
    this.menu.setFoot(ok || !this.view.active ? null : tx('Yüzey yüklenemedi; bağlantını denetleyip yeniden dene.'));
    if (ok) this.menu.refresh('worlds');
  }

  private busy = false;

  /** On to the next time the Sun stands so there. */
  private light(deg: number, climbing: boolean): void {
    this.view.sunTo(deg, climbing);
  }

  /** What moves in this sky: from another world the Sun and the Earth too, not the world itself. */
  private inSky(): SkyBodyId[] {
    const w = this.view.world?.world;
    return w ? (['Sun', 'Earth', ...BODIES] as SkyBodyId[]).filter((id) => id !== w) : [...BODIES];
  }

  get hidden(): boolean {
    return this.el.dataset.off === 'true';
  }

  setHidden(off: boolean): void {
    this.el.dataset.off = String(off);
    if (!off) this.sync();
  }

  /** Bodies, constellations, named stars, deep sky and satellites up now, for the search box. */
  searchItems(): SearchItem[] {
    const of = (group: string, rows: Row[]) => rows.map((r) => ({ id: r.title, name: r.title, group, meta: r.where, words: r.note, go: r.go }));
    return [
      ...this.inSky().map((id) => ({
        id: id as string,
        name: LOOK[id][0],
        group: tx('Ay ve gezegenler'),
        go: () => this.view.select({ kind: 'body', id }, { look: true, fov: id === 'Moon' ? 6 : 30 }),
      })),
      ...WORLD_SITES.map((w) => ({ id: w.id, name: w.name, group: tx('Başka dünyalar'), meta: LOOK[w.world][0], words: w.region, go: () => void this.toWorld(w.id) })),
      ...of(tx('Takımyıldızlar'), this.constellations(true)),
      ...of(tx('En parlak yıldızlar'), this.stars(true)),
      ...of(tx('Derin gökyüzü'), this.deepSky(true)),
      ...(this.view.layers.satellites && !this.view.satellites.outOfRange ? of(tx('Yapay uydular'), this.satellites()) : []),
    ];
  }

  /** Where every body stands now. */
  private sync(): void {
    this.lastSync = performance.now();
    const v = this.view;
    const s = v.sky;
    if (!s) return;
    const site = `${v.site.latDeg},${v.site.lonDeg}`;
    if (!(Math.abs(s.date.getTime() - this.slow.at) < 20 * 60_000) || site !== this.slow.site) {
      const dark = !v.world && s.bodies.Sun.alt > -6 ? A.SearchAltitude(A.Body.Sun, observer(v.site), -1, s.date, 1.2, -12) : null;
      this.slow = { at: s.date.getTime(), site, rise: new Map(), dark: dark?.date ?? null };
    }
    this.menu.setCurrent(v.selected?.kind === 'body' ? v.selected.id : v.selected?.kind === 'place' && v.world ? v.world.id : null);
    for (const id of this.menu.section === 'bodies' ? this.inSky() : []) {
      const b = s.bodies[id];
      const up = b.alt > -0.5;
      let meta: string;
      if (up) meta = `${directionShort(b.az)} ${Math.max(0, Math.round(b.alt))}°`;
      else {
        if (!this.slow.rise.has(id)) this.slow.rise.set(id, v.world ? worldPassage(v.world.world, id, s.date, v.site).rise : riseTransitSet(id, s.date, v.site).rise);
        const rise = this.slow.rise.get(id);
        meta = rise ? `↑ ${this.clock(rise)}` : '—';
      }
      const kind = v.world ? `${n1(b.mag)} ${tx('kadir')}` : id === 'Moon' ? `${moonPhaseName(b.phase, A.MoonPhase(s.date) < 180)} (%${Math.round(b.phase * 100)})` : `${n1(b.mag)} ${tx('kadir')} · ${planetLook(id, b.mag)}`;
      const title = `${up ? whereInSky(b.az, b.alt) : `${tx('ufkun altında')}${meta === '—' ? '' : ` · ${tx`${meta.slice(2)} sularında doğar`}`}`}\n${kind}`;
      this.menu.patch(id, { meta, title, dim: !up });
    }
    // The sky is shown as at night whatever the hour; say so when it is really light out.
    if (this.busy) return;
    const day =
      !v.world && s.bodies.Sun.alt > -6
        ? `${tx('Şu an gerçekte hava aydınlık; gökyüzü, Güneş yokmuş gibi gece hâliyle gösteriliyor.')}${this.slow.dark ? ` ${tx`Hava ${this.clock(this.slow.dark)} sularında kararıyor.`}` : ''}`
        : '';
    this.menu.setFoot(day || null);
  }

  /** View-frame direction of a J2000 position. */
  private dir(raDeg: number, decDeg: number): Vec3 {
    return this.bend(mulMat3Vec(this.view.sky!.eqjToView, radecToVec(raDeg * DEG, decDeg * DEG)));
  }

  private bend(d: Vec3): Vec3 {
    return this.view.air ? refract(d) : d;
  }

  /** A star's own colour, from its B−V. */
  private starSwatch(i: number): string {
    return `#${blackbodyLinear(bvToKelvin(this.view.stars!.data[i * STAR_STRIDE + 3])).getHexString()}`;
  }

  private conBrightest(): Map<string, number> {
    const st = this.view.stars;
    if (this.brightestByCon || !st) return this.brightestByCon ?? new Map();
    const m = new Map<string, number>();
    for (const meta of this.view.starMeta.values()) {
      if (!meta.con) continue;
      const prev = m.get(meta.con);
      if (prev === undefined || st.data[meta.i * STAR_STRIDE + 2] < st.data[prev * STAR_STRIDE + 2]) m.set(meta.con, meta.i);
    }
    return (this.brightestByCon = m);
  }

  /** Constellations well up, ordered by their brightest star (all: everything above the horizon). */
  private constellations(all = false): Row[] {
    const v = this.view;
    const st = v.stars;
    if (!st || !v.sky) return [];
    const best = this.conBrightest();
    return v.constellations
      .map((c) => {
        const d = this.dir(c.label[0], c.label[1]);
        const i = best.get(c.id);
        return { c, d, aa: altAz(d), i, mag: i === undefined ? 9 : st.data[i * STAR_STRIDE + 2] };
      })
      .filter((x) => x.aa.alt > (all ? 0 : 12) && (all || x.mag < 3.2))
      .sort((a, b) => a.mag - b.mag)
      .slice(0, all ? 99 : 20)
      .map((x) => {
        const star = x.i !== undefined ? v.starMeta.get(x.i)?.name : '';
        return {
          title: lang === 'tr' ? x.c.tr : x.c.la,
          where: whereInSky(x.aa.az, x.aa.alt),
          swatch: x.i === undefined ? '#cfd6e4' : this.starSwatch(x.i),
          note: star ? tx`en parlak yıldızı ${star} (${n1(x.mag)})` : '',
          go: () => {
            v.select(null);
            v.look.lookAt(x.d, 60);
            v.holdFocus(x.c.id);
          },
        };
      });
  }

  private stars(all = false): Row[] {
    const v = this.view;
    const st = v.stars;
    if (!st || !v.sky) return [];
    const out: Row[] = [];
    for (const m of v.starMeta.values()) {
      if (!m.name) continue;
      const mag = st.data[m.i * STAR_STRIDE + 2];
      if (mag > (all ? 6 : 1.7) || mag > v.limit) continue;
      const aa = altAz(this.bend(mulMat3Vec(v.sky.eqjToView, st.dirEqj(m.i))));
      if (aa.alt < 5) continue;
      const ly = m.distPc ? m.distPc * 3.2616 : 0;
      out.push({
        title: `${m.name} · ${n1(mag)} ${tx('kadir')}`,
        where: whereInSky(aa.az, aa.alt),
        swatch: this.starSwatch(m.i),
        note: ly ? tx`${Math.round(ly)} ışık yılı uzakta` : '',
        go: () => v.select({ kind: 'star', i: m.i }, { look: true, fov: 40 }),
      });
      if (!all && out.length >= 14) break;
    }
    return out;
  }

  private deepSky(all = false): Row[] {
    const v = this.view;
    if (!v.sky) return [];
    return v.dso.items
      .filter((it) => all || it.obj.mag < 9)
      .map((it) => ({ it, aa: altAz(this.dir(it.obj.ra, it.obj.dec)) }))
      .filter((x) => x.aa.alt > 8)
      .sort((a, b) => a.it.obj.mag - b.it.obj.mag)
      .slice(0, all ? 200 : 16)
      .map(({ it, aa }) => ({
        title: it.obj.name,
        swatch: DSO_SWATCH[it.obj.kind],
        where: whereInSky(aa.az, aa.alt),
        note: `${n1(it.obj.mag)} ${tx('kadir')}${it.obj.mag > v.limit ? ` · ${tx('yakınlaşınca görünür')}` : ''}`,
        go: () => {
          if (!v.layers.deepsky) v.setLayer('deepsky', true);
          v.select({ kind: 'dso', id: it.obj.id }, { look: true, fov: Math.max(1.5, Math.min(40, v.dso.radiusDeg(it) * 6)) });
        },
      }));
  }

  /** Showers on now: their radiant, its height and the expected rate. */
  private showers(): Row[] {
    const v = this.view;
    if (v.world) return [];
    if (!v.layers.meteors) return [this.layerRow('meteors', tx('Meteorlar kapalı'))];
    return v.meteors.active.map((a) => {
      const aa = altAz(this.dir(a.s.raDeg, a.s.decDeg));
      const seen = Math.max(0, Math.sin(aa.alt * DEG)) * a.zhr;
      return {
        title: tx`${a.s.name} · ZHR ≈${Math.round(a.zhr)}`,
        swatch: css(meteorColor(a.s.v)),
        where: aa.alt > 0 ? tx`radyant ${whereInSky(aa.az, aa.alt)}` : tx`radyant ufkun altında`,
        note: aa.alt > 0 ? tx`karanlık gökte saatte ≈${Math.max(1, Math.round(seen))} meteor · zirve ${a.s.peak}` : tx`zirve ${a.s.peak}`,
        go: () => v.select({ kind: 'shower', id: a.s.id }, { look: true, fov: 90 }),
      };
    });
  }

  /** Satellites lit by the Sun and above the horizon right now. */
  private satellites(): Row[] {
    const v = this.view;
    if (v.world) return [];
    if (!v.layers.satellites) return [this.layerRow('satellites', tx('Uydular kapalı'))];
    if (v.satellites.outOfRange) {
      return [{ title: tx('Bu tarihte uydu yok'), where: '', note: tx('Bu tarih uyduların güncel yörünge öğelerinden çok uzak; yalnızca bugüne yakın tarihlerde gösterilirler.'), go: () => undefined }];
    }
    return v.satellites.sats
      .filter((x) => x.up && x.lit && x.mag < Math.max(4, v.limit))
      .sort((a, b) => a.mag - b.mag)
      .slice(0, 12)
      .map((x) => {
        const aa = altAz(x.dir);
        return {
          title: `${x.name} · ${n1(x.mag)} ${tx('kadir')}`,
          swatch: SAT_SWATCH,
          where: whereInSky(aa.az, aa.alt),
          note: tx`${Math.round(x.heightKm)} km yükseklikte · hızla hareket eder`,
          go: () => v.select({ kind: 'sat', id: x.norad }, { look: true, track: true, fov: 40 }),
        };
      });
  }

  /** A list whose layer is off offers to switch it on. */
  private layerRow(k: 'meteors' | 'satellites', title: string): Row {
    return { title, where: tx('Katmanı aç'), note: '', go: () => this.view.setLayer(k, true) };
  }
}
