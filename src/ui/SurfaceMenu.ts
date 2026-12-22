import * as A from 'astronomy-engine';
import type { Engine } from '../core/Engine';
import { mulMat3Vec, observer, radecToVec, refract, riseTransitSet, altAz, type SkyBodyId, type Vec3 } from '../surface/astro';
import { directionShort, moonPhaseName, planetLook, whereInSky } from '../surface/skyGuide';
import type { SurfaceView } from '../surface/SurfaceView';
import { STAR_STRIDE } from '../surface/StarLayer';
import { icon, type IconName } from './icons';
import { navFlyout, navRow, navSep, swatch } from './navFlyout';
import { lang, locale, tx } from '../i18n/core.ts';

/**
 * Left column of the sky view, built like the Solar System's: "Şu an gökte" (what is up right now from
 * this site) as one line per body — the Moon and the planets with where they stand — then icon groups
 * whose lists open beside the column (constellations and stars well up, meteor showers, satellites,
 * deep sky), then the settings. Every entry turns the camera to its object.
 */

const DEG = Math.PI / 180;
const BODIES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const;
const LOOK: Record<(typeof BODIES)[number], [string, string]> = {
  Moon: [tx('Ay'), '#d9dce2'],
  Mercury: [tx('Merkür'), '#b0a396'],
  Venus: [tx('Venüs'), '#f0dcb0'],
  Mars: ['Mars', '#e0744a'],
  Jupiter: [tx('Jüpiter'), '#e0b88c'],
  Saturn: [tx('Satürn'), '#ead6a0'],
  Uranus: [tx('Uranüs'), '#9fe0e6'],
  Neptune: [tx('Neptün'), '#6f8dff'],
};

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
const n1 = (x: number) => x.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });

interface Row {
  title: string;
  where: string;
  note: string;
  go: () => void;
}

export class SurfaceMenu {
  readonly el: HTMLElement;
  private readonly rows = new Map<SkyBodyId, { el: HTMLButtonElement; meta: HTMLElement }>();
  private readonly day: HTMLElement;
  private readonly closers: (() => void)[] = [];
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
    const nav = document.createElement('nav');
    nav.className = 'nav';
    nav.setAttribute('aria-label', tx('Şu an gökte'));
    for (const id of BODIES) {
      const b = navRow(LOOK[id][0], swatch(LOOK[id][1]));
      const meta = document.createElement('span');
      meta.className = 'nav-meta';
      b.append(meta);
      b.addEventListener('click', () => view.select({ kind: 'body', id }, { look: true, fov: id === 'Moon' ? 6 : 30 }));
      this.rows.set(id, { el: b, meta });
      nav.append(b);
    }
    nav.append(navSep());
    nav.append(
      this.group(tx('Takımyıldızlar'), 'constellation', () => this.constellations(), tx('Yüksekte belirgin bir takımyıldız yok.')),
      this.group(tx('En parlak yıldızlar'), 'sparkle', () => this.stars(), tx('Bu ışık kirliliğinde parlak yıldız seçilmiyor.')),
      this.group(tx('Derin gökyüzü'), 'galaxy', () => this.deepSky(), tx('Şu an ufkun üstünde derin gökyüzü cismi yok.')),
      this.group(tx('Meteor yağmurları'), 'comet', () => this.showers(), tx('Bu tarihte etkin bir meteor yağmuru yok.')),
      this.group(tx('Yapay uydular'), 'craft', () => this.satellites(), tx('Şu an Güneş ışığı alan ve ufkun üstünde parlak bir uydu yok.')),
      navSep(),
    );
    const settings = navRow(tx('Konum ve ayarlar'), icon('gear'));
    settings.dataset.panel = '';
    settings.title = tx('Konum, ışık kirliliği ve katmanlar (L)');
    settings.setAttribute('aria-expanded', 'false');
    settings.addEventListener('click', on.settings);
    const leave = navRow(tx('Uzaya çık'), icon('back'));
    leave.title = tx('Güneş Sistemi\'ne dön (Esc)');
    leave.addEventListener('click', on.leave);
    nav.append(settings, leave);
    this.day = document.createElement('p');
    this.day.className = 'sf-day';
    this.el.append(nav, this.day);
    engine.onFrame(() => {
      if (view.active && !this.hidden && performance.now() - this.lastSync > 1000) this.sync();
    });
  }

  get hidden(): boolean {
    return this.el.dataset.off === 'true';
  }

  setHidden(off: boolean): void {
    this.el.dataset.off = String(off);
    if (off) this.closeLists();
    else this.sync();
  }

  closeLists(): void {
    this.closers.forEach((c) => c());
  }

  private group(title: string, ic: IconName, rows: () => Row[], empty: string): HTMLButtonElement {
    const f = navFlyout(
      title,
      ic,
      (pop, close) => {
        const list = rows();
        if (!list.length) {
          const p = document.createElement('p');
          p.className = 'sf-note';
          p.textContent = empty;
          pop.append(p);
        }
        for (const r of list) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sf-tn-row';
          b.innerHTML = `<span class="sf-tn-title">${esc(r.title)}</span><span class="sf-tn-where">${esc(r.where)}</span>${r.note ? `<span class="sf-tn-note">${esc(r.note)}</span>` : ''}`;
          b.addEventListener('click', () => {
            close();
            r.go();
          });
          pop.append(b);
        }
      },
      { live: true, others: () => this.closeLists(), className: 'sf-list' },
    );
    this.closers.push(f.close);
    return f.button;
  }

  /** Where every body stands now. */
  private sync(): void {
    this.lastSync = performance.now();
    const v = this.view;
    const s = v.sky;
    if (!s) return;
    const site = `${v.site.latDeg},${v.site.lonDeg}`;
    if (!(Math.abs(s.date.getTime() - this.slow.at) < 20 * 60_000) || site !== this.slow.site) {
      const dark = s.bodies.Sun.alt > -6 ? A.SearchAltitude(A.Body.Sun, observer(v.site), -1, s.date, 1.2, -12) : null;
      this.slow = { at: s.date.getTime(), site, rise: new Map(), dark: dark?.date ?? null };
    }
    for (const [id, r] of this.rows) {
      const b = s.bodies[id];
      const up = b.alt > -0.5;
      let meta: string;
      if (up) meta = `${directionShort(b.az)} ${Math.max(0, Math.round(b.alt))}°`;
      else {
        if (!this.slow.rise.has(id)) this.slow.rise.set(id, riseTransitSet(id, s.date, v.site).rise);
        const rise = this.slow.rise.get(id);
        meta = rise ? `↑ ${this.clock(rise)}` : '—';
      }
      if (r.meta.textContent !== meta) r.meta.textContent = meta;
      r.el.dataset.up = String(up);
      const kind = id === 'Moon' ? `${moonPhaseName(b.phase, A.MoonPhase(s.date) < 180)} (%${Math.round(b.phase * 100)})` : `${n1(b.mag)} ${tx('kadir')} · ${planetLook(id, b.mag)}`;
      r.el.title = `${up ? whereInSky(b.az, b.alt) : `${tx('ufkun altında')}${meta === '—' ? '' : ` · ${tx`${meta.slice(2)} sularında doğar`}`}`}\n${kind}`;
      r.el.setAttribute('aria-current', String(v.selected?.kind === 'body' && v.selected.id === id));
    }
    // The sky is shown as at night whatever the hour; say so when it is really light out.
    const day =
      s.bodies.Sun.alt > -6
        ? `${tx('Şu an gerçekte hava aydınlık; gökyüzü, Güneş yokmuş gibi gece hâliyle gösteriliyor.')}${this.slow.dark ? ` ${tx`Hava ${this.clock(this.slow.dark)} sularında kararıyor.`}` : ''}`
        : '';
    if (this.day.textContent !== day) this.day.textContent = day;
  }

  /** View-frame direction of a J2000 position. */
  private dir(raDeg: number, decDeg: number): Vec3 {
    return refract(mulMat3Vec(this.view.sky!.eqjToView, radecToVec(raDeg * DEG, decDeg * DEG)));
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

  /** Constellations well up, ordered by their brightest star. */
  private constellations(): Row[] {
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
      .filter((x) => x.aa.alt > 12 && x.mag < 3.2)
      .sort((a, b) => a.mag - b.mag)
      .slice(0, 20)
      .map((x) => {
        const star = x.i !== undefined ? v.starMeta.get(x.i)?.name : '';
        return {
          title: lang === 'tr' ? x.c.tr : x.c.la,
          where: whereInSky(x.aa.az, x.aa.alt),
          note: star ? tx`en parlak yıldızı ${star} (${n1(x.mag)})` : '',
          go: () => {
            v.select(null);
            v.look.lookAt(x.d, 60);
            v.holdFocus(x.c.id);
          },
        };
      });
  }

  private stars(): Row[] {
    const v = this.view;
    const st = v.stars;
    if (!st || !v.sky) return [];
    const out: Row[] = [];
    for (const m of v.starMeta.values()) {
      if (!m.name) continue;
      const mag = st.data[m.i * STAR_STRIDE + 2];
      if (mag > 1.7 || mag > v.limit) continue;
      const aa = altAz(refract(mulMat3Vec(v.sky.eqjToView, st.dirEqj(m.i))));
      if (aa.alt < 5) continue;
      const ly = m.distPc ? m.distPc * 3.2616 : 0;
      out.push({
        title: `${m.name} · ${n1(mag)} ${tx('kadir')}`,
        where: whereInSky(aa.az, aa.alt),
        note: ly ? tx`${Math.round(ly)} ışık yılı uzakta` : '',
        go: () => v.select({ kind: 'star', i: m.i }, { look: true, fov: 40 }),
      });
      if (out.length >= 14) break;
    }
    return out;
  }

  private deepSky(): Row[] {
    const v = this.view;
    if (!v.sky) return [];
    return v.dso.items
      .filter((it) => it.obj.mag < 9)
      .map((it) => ({ it, aa: altAz(this.dir(it.obj.ra, it.obj.dec)) }))
      .filter((x) => x.aa.alt > 8)
      .sort((a, b) => a.it.obj.mag - b.it.obj.mag)
      .slice(0, 16)
      .map(({ it, aa }) => ({
        title: it.obj.name,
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
    if (!v.layers.meteors) return [this.layerRow('meteors', tx('Meteorlar kapalı'))];
    return v.meteors.active.map((a) => {
      const aa = altAz(this.dir(a.s.raDeg, a.s.decDeg));
      const seen = Math.max(0, Math.sin(aa.alt * DEG)) * a.zhr;
      return {
        title: tx`${a.s.name} · ZHR ≈${Math.round(a.zhr)}`,
        where: aa.alt > 0 ? tx`radyant ${whereInSky(aa.az, aa.alt)}` : tx`radyant ufkun altında`,
        note: aa.alt > 0 ? tx`karanlık gökte saatte ≈${Math.max(1, Math.round(seen))} meteor · zirve ${a.s.peak}` : tx`zirve ${a.s.peak}`,
        go: () => v.select({ kind: 'shower', id: a.s.id }, { look: true, fov: 90 }),
      };
    });
  }

  /** Satellites lit by the Sun and above the horizon right now. */
  private satellites(): Row[] {
    const v = this.view;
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
