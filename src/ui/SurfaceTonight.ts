import * as A from 'astronomy-engine';
import type { Engine } from '../core/Engine';
import { mulMat3Vec, observer, radecToVec, refract, riseTransitSet, altAz, type SkyBodyId, type Vec3 } from '../surface/astro';
import { moonPhaseName, planetLook, whereInSky } from '../surface/skyGuide';
import type { SurfaceView } from '../surface/SurfaceView';
import { STAR_STRIDE } from '../surface/StarLayer';
import { icon } from './icons';
import { lang, locale, tx } from '../i18n/core.ts';

/**
 * "Bu gece gökte": what is up right now from this site, in plain words, the way a planetarium
 * guide would start: the planets and the Moon with where to look, the constellations and the
 * brightest stars above the horizon (the sky is always shown as at night; by day a note says so).
 * Every row turns the camera to it. Opens on entering the sky view; refreshed as the clock runs.
 */

const DEG = Math.PI / 180;
const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const;
const NAMES: Record<string, string> = {
  Moon: tx('Ay'),
  Mercury: tx('Merkür'),
  Venus: tx('Venüs'),
  Mars: 'Mars',
  Jupiter: tx('Jüpiter'),
  Saturn: tx('Satürn'),
  Uranus: tx('Uranüs'),
  Neptune: tx('Neptün'),
};

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
const n1 = (x: number) => x.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });

interface Row {
  target: string;
  mag?: number;
  title: string;
  where: string;
  note: string;
}

export class SurfaceTonight {
  readonly el: HTMLElement;
  private readonly body: HTMLElement;
  private lastRender = 0;
  private readonly lookDirs = new Map<string, Vec3>();
  private brightestByCon: Map<string, number> | null = null;

  constructor(
    engine: Engine,
    private readonly view: SurfaceView,
    private readonly localTime: (d: Date) => string,
  ) {
    const el = document.createElement('section');
    el.className = 'galaxy-card sf-panel sf-tonight';
    el.dataset.open = 'false';
    el.setAttribute('aria-label', tx('Bu gece gökte'));
    el.innerHTML = tx`
      <div class="galaxy-card-head"><p class="galaxy-card-type">Şu an gökte</p><button type="button" class="btn-icon" data-close aria-label="Kapat">${icon('close')}</button></div>
      <div data-body></div>`;
    this.body = el.querySelector('[data-body]') as HTMLElement;
    this.body.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const row = t.closest<HTMLElement>('[data-target]');
      if (row) this.go(row.dataset.target!);
    });
    engine.onFrame(() => {
      if (!this.open || !view.active) return;
      const now = performance.now();
      if (now - this.lastRender > 1500) this.render();
    });
    this.el = el;
  }

  get open(): boolean {
    return this.el.dataset.open === 'true';
  }

  setOpen(open: boolean): void {
    this.el.dataset.open = String(open);
    if (open) this.render();
  }

  private go(target: string): void {
    const [kind, id] = target.split(':');
    if (kind === 'body') this.view.select({ kind: 'body', id: id as SkyBodyId }, { look: true, fov: id === 'Moon' ? 6 : 30 });
    else if (kind === 'star') this.view.select({ kind: 'star', i: Number(id) }, { look: true, fov: 40 });
    else if (kind === 'sat') this.view.select({ kind: 'sat', id: Number(id) }, { look: true, track: true, fov: 40 });
    else if (kind === 'shower') this.view.select({ kind: 'shower', id }, { look: true, fov: 90 });
    else {
      const d = this.lookDirs.get(target);
      if (d) {
        this.view.select(null);
        this.view.look.lookAt(d, 60);
      }
    }
  }

  private conBrightest(): Map<string, number> {
    if (this.brightestByCon) return this.brightestByCon;
    const st = this.view.stars;
    const m = new Map<string, number>();
    if (st) {
      for (const meta of this.view.starMeta.values()) {
        if (!meta.con) continue;
        const prev = m.get(meta.con);
        if (prev === undefined || st.data[meta.i * STAR_STRIDE + 2] < st.data[prev * STAR_STRIDE + 2]) m.set(meta.con, meta.i);
      }
      this.brightestByCon = m;
    }
    return m;
  }

  private render(): void {
    this.lastRender = performance.now();
    const v = this.view;
    const s = v.sky;
    if (!s) return;
    this.lookDirs.clear();
    const parts: string[] = [];
    const sun = s.bodies.Sun;
    const date = s.date;
    const lookAz = v.look.az;
    const lookAlt = v.look.alt;

    // Where and when.
    parts.push(`<p class="sf-tn-lead">${esc(v.siteName)} · ${esc(this.localTime(date))}<br>${tx('bakış')}: ${esc(whereInSky(lookAz, lookAlt))}</p>`);

    if (sun.alt > -6) {
      // The sky is shown as at night whatever the hour; say so when it is really light out.
      const obs = observer(v.site);
      const dark = A.SearchAltitude(A.Body.Sun, obs, -1, date, 1.2, -12);
      parts.push(
        `<p class="sf-note">${tx('Şu an gerçekte hava aydınlık; gökyüzü, Güneş yokmuş gibi gece hâliyle gösteriliyor.')}${
          dark ? ' ' + tx`Hava ${this.localTime(dark.date).split(' ').pop()} sularında kararıyor.` : ''
        }</p>`,
      );
    }

    // Moon.
    const moon = s.bodies.Moon;
    const waxing = A.MoonPhase(date) < 180;
    const phase = moonPhaseName(moon.phase, waxing);
    const moonRows: Row[] = [];
    if (moon.alt > -0.5) {
      moonRows.push({ target: 'body:Moon', title: tx`Ay · ${phase} (%${Math.round(moon.phase * 100)})`, where: whereInSky(moon.az, moon.alt), note: '' });
    } else {
      const rts = riseTransitSet('Moon', date, v.site);
      moonRows.push({ target: 'body:Moon', title: tx`Ay · ${phase}`, where: tx`ufkun altında`, note: rts.rise ? tx`${this.localTime(rts.rise).split(' ').pop()} sularında doğar` : '' });
    }

    // Planets above the horizon that the eye (or the limit) can reach.
    const planetRows: Row[] = [];
    for (const id of PLANETS) {
      const b = s.bodies[id];
      if (b.alt < 0) continue;
      if (b.mag > Math.max(v.limit, 6.5)) continue;
      planetRows.push({ target: `body:${id}`, mag: b.mag, title: `${NAMES[id]} · ${n1(b.mag)} ${tx('kadir')}`, where: whereInSky(b.az, b.alt), note: planetLook(id, b.mag) });
    }
    planetRows.sort((a, b) => (a.mag ?? 0) - (b.mag ?? 0));

    // Constellations well up, ordered by their brightest star.
    const st = v.stars;
    const conRows: Row[] = [];
    const starRows: Row[] = [];
    if (st) {
      const best = this.conBrightest();
      const cons = v.constellations
        .map((c) => {
          const d = refract(mulMat3Vec(s.eqjToView, radecToVec(c.label[0] * DEG, c.label[1] * DEG)));
          const i = best.get(c.id);
          return { c, d, aa: altAz(d), i, mag: i === undefined ? 9 : st.data[i * STAR_STRIDE + 2] };
        })
        .filter((x) => x.aa.alt > 18 && x.mag < 2.2)
        .sort((a, b) => a.mag - b.mag)
        .slice(0, 6);
      for (const x of cons) {
        const key = `con:${x.c.id}`;
        this.lookDirs.set(key, x.d);
        const star = x.i !== undefined ? v.starMeta.get(x.i)?.name : '';
        conRows.push({
          target: key,
          title: lang === 'tr' ? x.c.tr : x.c.la,
          where: whereInSky(x.aa.az, x.aa.alt),
          note: star ? tx`en parlak yıldızı ${star} (${n1(x.mag)})` : '',
        });
      }
      // The brightest named stars up now.
      for (const m of v.starMeta.values()) {
        if (!m.name) continue;
        const mag = st.data[m.i * STAR_STRIDE + 2];
        if (mag > 1.3 || mag > v.limit) continue;
        const d = refract(mulMat3Vec(s.eqjToView, st.dirEqj(m.i)));
        const aa = altAz(d);
        if (aa.alt < 8) continue;
        const ly = m.distPc ? m.distPc * 3.2616 : 0;
        starRows.push({ target: `star:${m.i}`, title: `${m.name} · ${n1(mag)}`, where: whereInSky(aa.az, aa.alt), note: ly ? tx`${Math.round(ly)} ışık yılı uzakta` : '' });
        if (starRows.length >= 6) break;
      }
    }

    const section = (title: string, rows: Row[], empty: string) =>
      `<p class="galaxy-card-type sf-sub">${title}</p>${
        rows.length
          ? `<ul class="sf-tn-list">${rows
              .map(
                (r) => `<li><button type="button" class="sf-tn-row" data-target="${r.target}">
                  <span class="sf-tn-title">${esc(r.title)}</span>
                  <span class="sf-tn-where">${esc(r.where)}</span>
                  ${r.note ? `<span class="sf-tn-note">${esc(r.note)}</span>` : ''}
                </button></li>`,
              )
              .join('')}</ul>`
          : `<p class="sf-note">${empty}</p>`
      }`;
    parts.push(section(tx('Ay'), moonRows, ''));
    parts.push(section(tx('Gezegenler'), planetRows, tx('Şu an ufkun üstünde gözle görülen gezegen yok.')));
    // Meteor showers on now (their radiant, its height and the expected rate).
    if (v.layers.meteors && v.meteors.active.length) {
      const rows: Row[] = v.meteors.active.map((a) => {
        const d = refract(mulMat3Vec(s.eqjToView, radecToVec(a.s.raDeg * DEG, a.s.decDeg * DEG)));
        const aa = altAz(d);
        const seen = Math.max(0, Math.sin(aa.alt * DEG)) * a.zhr;
        return {
          target: `shower:${a.s.id}`,
          title: tx`${a.s.name} · ZHR ≈${Math.round(a.zhr)}`,
          where: aa.alt > 0 ? tx`radyant ${whereInSky(aa.az, aa.alt)}` : tx`radyant ufkun altında`,
          note: aa.alt > 0 ? tx`karanlık gökte saatte ≈${Math.max(1, Math.round(seen))} meteor · zirve ${a.s.peak}` : tx`zirve ${a.s.peak}`,
        };
      });
      parts.push(section(tx('Meteor yağmurları'), rows, ''));
    }
    // Satellites lit by the Sun and above the horizon right now.
    if (v.layers.satellites) {
      const rows: Row[] = v.satellites.sats
        .filter((x) => x.up && x.lit && x.mag < Math.max(4, v.limit))
        .sort((a, b) => a.mag - b.mag)
        .slice(0, 5)
        .map((x) => {
          const aa = altAz(x.dir);
          return { target: `sat:${x.norad}`, title: `${x.name} · ${n1(x.mag)}`, where: whereInSky(aa.az, aa.alt), note: tx`${Math.round(x.heightKm)} km yükseklikte · hızla hareket eder` };
        });
      parts.push(section(tx('Yapay uydular'), rows, v.satellites.outOfRange ? tx('Bu tarih uyduların güncel yörünge öğelerinden çok uzak; yalnızca bugüne yakın tarihlerde gösterilirler.') : tx('Şu an Güneş ışığı alan ve ufkun üstünde parlak bir uydu yok.')));
    }
    parts.push(section(tx('Takımyıldızlar'), conRows, tx('Yüksekte belirgin bir takımyıldız yok.')));
    parts.push(section(tx('En parlak yıldızlar'), starRows, tx('Bu ışık kirliliğinde parlak yıldız seçilmiyor.')));
    parts.push(`<p class="sf-note">${tx('Bir satıra tıklayın: kamera oraya döner. Bir cismin üzerine gelince adı çıkar, tıklayınca kartı açılır.')}</p>`);
    const html = parts.join('');
    if (html !== this.body.innerHTML) this.body.innerHTML = html;
  }
}
