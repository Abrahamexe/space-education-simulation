import * as A from 'astronomy-engine';
import type { Engine } from '../core/Engine';
import { dateToJulian } from '../core/Time';
import { altAz, fromAltAz, mulMat3Vec } from '../surface/astro';
import { noonAltitude, northPoleAt, withYear } from '../surface/lessonMath';
import type { SurfaceView } from '../surface/SurfaceView';
import { STAR_STRIDE } from '../surface/StarLayer';
import { icon } from './icons';
import { locale, tx } from '../i18n/core.ts';

/**
 * "Dersler": celestial mechanics from the ground, each lesson a card with the idea, its equation,
 * a worked example for the current site, and a "Göster" that sets the sky up to see it (place the
 * camera, pick the moment and clock rate, switch on the trails / analemma / path / pole circle).
 */

type LessonId = 'diurnal' | 'seasons' | 'retro' | 'precession' | 'coords' | 'moon';

const DEG = Math.PI / 180;
const n = (x: number, d = 1) => x.toLocaleString(locale, { maximumFractionDigits: d, minimumFractionDigits: d });
const eq = (s: string) => `<div class="eq">${s}</div>`;
const worked = (title: string, steps: string[]) => `<div class="worked"><p class="worked-h">${title}</p><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol></div>`;
const btn = (act: string, label: string, ic = 'play') => `<button type="button" class="pill" data-act="${act}">${icon(ic as 'play')}${label}</button>`;

/** Galactic ← J2000 (IAU), row-major. */
const EQJ_TO_GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];
const OBL = 23.4392911 * DEG;

const TITLES: Record<LessonId, string> = {
  diurnal: tx('Gökyüzü neden döner?'),
  seasons: tx('Mevsimler ve analemma'),
  retro: tx('Gezegenler neden geri gider?'),
  precession: tx('Presesyon: kutup yıldızı değişir'),
  coords: tx('Dört koordinat sistemi'),
  moon: tx('Ay\'ın evreleri ve tutulma mevsimleri'),
};

export class SurfaceLessons {
  readonly el: HTMLElement;
  private readonly body: HTMLElement;
  private openId: LessonId | null = null;
  private retroBody: 'Mars' | 'Jupiter' | 'Saturn' = 'Mars';
  private precYear = 2026;

  constructor(
    private readonly engine: Engine,
    private readonly view: SurfaceView,
  ) {
    const el = document.createElement('section');
    el.className = 'galaxy-card sf-panel sf-lessons';
    el.dataset.open = 'false';
    el.setAttribute('aria-label', tx('Dersler'));
    el.innerHTML = tx`
      <div class="galaxy-card-head"><p class="galaxy-card-type">Gök mekaniği dersleri</p><button type="button" class="btn-icon" data-close aria-label="Kapat">${icon('close')}</button></div>
      <div data-body></div>
      <div class="sf-actions sf-lessons-foot"><button type="button" class="pill" data-act="normal">${icon('now')}Normal görünüm ve şimdiki zaman</button></div>`;
    this.body = el.querySelector('[data-body]') as HTMLElement;
    this.body.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const head = t.closest<HTMLElement>('[data-lesson]');
      if (head) {
        const id = head.dataset.lesson as LessonId;
        this.openId = this.openId === id ? null : id;
        return this.render();
      }
      const act = t.closest<HTMLElement>('[data-act]');
      if (act) this.act(act.dataset.act!);
    });
    el.querySelector('.sf-lessons-foot')?.addEventListener('click', () => this.act('normal'));
    this.body.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.year !== undefined) {
        this.precYear = Number(t.value);
        this.setYear(this.precYear);
        this.renderWorked();
      } else if (t.dataset.planet !== undefined) this.retroBody = t.value as 'Mars';
    });
    this.body.addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      if (t.dataset.trail !== undefined) {
        view.lessons.trailHours = Number(t.value);
      } else if (t.dataset.planet !== undefined) this.retroBody = t.value as 'Mars';
    });
    this.el = el;
    view.onChange(() => this.open && this.renderWorked());
  }

  get open(): boolean {
    return this.el.dataset.open === 'true';
  }

  setOpen(open: boolean): void {
    this.el.dataset.open = String(open);
    if (open) this.render();
  }

  // ---- Content ------------------------------------------------------------------------------

  private content(id: LessonId): string {
    const v = this.view;
    const phi = v.site.latDeg;
    const north = phi >= 0;
    switch (id) {
      case 'diurnal':
        return tx`
          <p>Dünya kendi ekseni çevresinde batıdan doğuya döner; biz dönmediğimizi sandığımız için gök küresi doğudan batıya, gök kutbu çevresinde döner gibi görünür. Bir tam tur bir <b>yıldız günüdür</b>: 23 sa 56 dk 4 sn. Güneş günü (24 sa) daha uzundur, çünkü Dünya bu sürede yörüngesinde de ilerler.</p>
          ${eq('ω = 360° / 23 sa 56 dk 4,1 sn ≈ 15,04° / sa')}
          ${eq(tx('h<sub>kutup</sub> = |φ|   ·   kutup çevresi (hiç batmayan) yıldızlar: δ > 90° − φ'))}
          <div data-worked></div>
          <p>Uzun pozlamalı bir fotoğraf gibi: her parlak yıldızın son saatlerdeki yolu iz olarak çizilir. Kutba yakın yıldızlar küçük, ekvatora yakınlar büyük çemberler çizer.</p>
          <div class="sf-actions">${btn('diurnal', tx`Göster: ${north ? 'kuzeye' : tx('güneye')} bak, izleri aç`)}
            <label class="sf-inline">İz <select data-trail>
              <option value="1">1 sa</option><option value="3" selected>3 sa</option><option value="6">6 sa</option><option value="12">12 sa</option><option value="0">Kapalı</option>
            </select></label></div>`;
      case 'seasons':
        return tx`
          <p>Dünya'nın ekseni yörünge düzlemine 23,44° eğiktir. Bu yüzden Güneş'in dik açıklığı (δ☉) yıl boyunca −23,44° ile +23,44° arasında gidip gelir: yazın Güneş öğlen daha yüksekte, gün daha uzundur. Mevsimleri uzaklık değil bu eğiklik yaratır (Dünya Güneş'e en çok ocak başında yaklaşır).</p>
          ${eq(tx('h<sub>öğle</sub> = 90° − |φ − δ☉|'))}
          <div data-worked></div>
          <p><b>Analemma:</b> Güneş'in her gün <i>aynı saatteki</i> yerini işaretlersen 8 biçimi çıkar. Dikey uzunluk eksen eğikliğinden (2 × 23,44°), yanlara açılma ise <b>zaman denkleminden</b> gelir: yörünge eliptik ve eğik olduğu için Güneş saati ile saat bazen 16 dakikaya kadar ayrılır.</p>
          <div class="sf-actions">${btn('seasons', tx`Göster: öğle Güneşi bir yıl boyunca`)}</div>`;
      case 'retro':
        return tx`
          <p>Dış gezegenler yıldızların önünde çoğunlukla doğuya ilerler. Ama Dünya iç yörüngede daha hızlıdır: <b>karşı konum</b> sırasında onları sollar ve gezegen birkaç ay geriye (batıya) gidiyormuş gibi görünür. Bu, Kopernik'in güneş merkezli modelinin en güçlü kanıtlarından biridir; Ptolemaios bunu dış çemberlerle (episikl) açıklamaya çalışmıştı.</p>
          ${eq(tx('1 / S = 1 / P<sub>⊕</sub> − 1 / P   (S: kavuşum dönemi, P: yörünge dönemi)'))}
          <div data-worked></div>
          <div class="sf-actions">
            <label class="sf-inline">Gezegen <select data-planet>
              <option value="Mars"${this.retroBody === 'Mars' ? ' selected' : ''}>Mars</option>
              <option value="Jupiter"${this.retroBody === 'Jupiter' ? ' selected' : ''}>Jüpiter</option>
              <option value="Saturn"${this.retroBody === 'Saturn' ? ' selected' : ''}>Satürn</option>
            </select></label>
            ${btn('retro', tx`Göster: sonraki karşı konum`)}
            ${btn('retroOff', tx`Yolu kapat`, 'close')}</div>
          <p class="sf-note">Zaman günde bir saniye akar; kamera ekvatoral kurguda göğe kilitlidir: yıldızlar yerinde durur, gezegen yolu boyunca kayar. Zemin ve atmosfer kapanır.</p>`;
      case 'precession':
        return tx`
          <p>Ay ve Güneş, Dünya'nın ekvator şişkinliğini çeker; dönen bir topaç gibi eksen de yavaşça yalpalar. Gök kutbu, ekliptik kutbu çevresinde 23,4° yarıçaplı bir çember çizer; tur yaklaşık <b>25 772 yıl</b> sürer. Bugün kutup yıldızı Polaris'tir; MÖ 2800'de Ejderha'daki Thuban idi (Mısır piramitlerinin dönemi), yaklaşık 14 000 yılında Vega'ya yaklaşacak.</p>
          ${eq(tx('360° / 25 772 yıl ≈ 50,3″ / yıl'))}
          <label class="sf-field"><span>Yıl: <b data-year-val>${this.precYear}</b></span><input type="range" min="-12000" max="14000" step="100" value="${this.precYear}" data-year /></label>
          <div data-worked></div>
          <div class="sf-actions">${btn('precession', tx`Göster: kutbun 26 000 yıllık çemberi`)}${btn('precessionOff', tx`Bugüne dön`, 'now')}</div>
          <p class="sf-note">Yıldızların öz hareketleri de doğrusal olarak işlenir; on binlerce yılda takımyıldız biçimleri biraz bozulur (Arcturus ≈ 8°).</p>`;
      case 'coords':
        return tx`
          <p>Aynı yıldız dört farklı adresle anlatılabilir:</p>
          <ul class="sf-list">
            <li><b>Yükseklik–azimut:</b> buradan, şu an. Ufka göre ne kadar yukarıda (h), kuzeyden doğuya hangi yönde (A). Her an değişir.</li>
            <li><b>Ekvatoral (α, δ):</b> göğe yapışık. Gök ekvatoru ve ilkbahar noktasına göre; kataloglar bunu kullanır (J2000).</li>
            <li><b>Ekliptik (λ, β):</b> Dünya'nın yörünge düzlemine göre; Güneş ve gezegenler β ≈ 0 çevresinde.</li>
            <li><b>Galaktik (l, b):</b> Samanyolu'nun düzlemine göre; l = 0 Galaksi'nin merkezi (Yay).</li>
          </ul>
          <div data-worked></div>
          <div class="sf-actions">
            ${btn('grid:altaz', tx`Yükseklik–azimut`, 'grid')}${btn('grid:equatorial', tx`Ekvatoral`, 'grid')}${btn('grid:ecliptic', tx`Ekliptik`, 'grid')}${btn('grid:galactic', tx`Galaktik`, 'grid')}
          </div>`;
      case 'moon':
        return tx`
          <p>Ay'ın Güneş'e göre bir turu (<b>kavuşum ayı</b>) 29,53 gündür; evreler Güneş–Dünya–Ay açısından gelir. Ay'ın yörüngesi ekliptiğe 5,1° eğik olduğundan her yeni ay Güneş tutulması, her dolunay Ay tutulması değildir: tutulma için Ay yörüngesinin ekliptiği kestiği <b>düğümlere</b> yakın olmalıdır. Güneş bir düğümün yakınından yaklaşık her 173 günde geçer: bunlar <b>tutulma mevsimleridir</b>.</p>
          ${eq(tx('S<sub>Ay</sub> = 29,53 gün   ·   tutulma yılı = 346,62 gün   ·   Saros = 223 S ≈ 18 yıl 11 gün'))}
          <div data-worked></div>
          <div class="sf-actions">${btn('moon', tx`Göster: Ay'ı bir ay boyunca izle`)}</div>
          <p class="sf-note">Bu gösterimde zemin ve atmosfer kapanır, böylece Ay ufkun altındayken de izlenir; katman düğmelerinden geri açabilirsiniz.</p>`;
    }
  }

  private workedHtml(id: LessonId): string {
    const v = this.view;
    const phi = v.site.latDeg;
    const name = v.siteName;
    switch (id) {
      case 'diurnal': {
        const lim = 90 - Math.abs(phi);
        const circum = this.brightNames((dec) => (phi >= 0 ? dec > lim : dec < -lim), 4);
        const never = this.brightNames((dec) => (phi >= 0 ? dec < -lim : dec > lim), 3);
        return worked(tx`${name} (φ = ${n(phi)}°)`, [
          tx`Gök kutbu ${n(Math.abs(phi))}° yükseklikte, tam ${phi >= 0 ? 'kuzeyde' : tx('güneyde')}.`,
          tx`δ ${phi >= 0 ? '>' : '<'} ${phi >= 0 ? '' : '−'}${n(lim)}° olan yıldızlar hiç batmaz: ${circum || '—'}.`,
          tx`Hiç doğmayanlar: ${never || '—'}.`,
        ]);
      }
      case 'seasons': {
        const s = noonAltitude(phi, 23.44);
        const w = noonAltitude(phi, -23.44);
        const e = noonAltitude(phi, 0);
        return worked(tx`${name} (φ = ${n(phi)}°)`, [
          tx`Haziran gündönümü: h = 90° − |${n(phi)}° − 23,44°| = ${n(s)}°`,
          tx`Ekinokslar: h = 90° − ${n(Math.abs(phi))}° = ${n(e)}°`,
          tx`Aralık gündönümü: h = 90° − |${n(phi)}° + 23,44°| = ${n(w)}°`,
        ]);
      }
      case 'retro': {
        const P: Record<string, number> = { Mars: 1.8809, Jupiter: 11.862, Saturn: 29.457 };
        const p = P[this.retroBody];
        const S = 1 / (1 - 1 / p);
        const next = A.SearchRelativeLongitude(A.Body[this.retroBody], 0, this.engine.time.date).date;
        return worked(tx`${this.retroBody === 'Mars' ? 'Mars' : this.retroBody === 'Jupiter' ? tx('Jüpiter') : tx('Satürn')}`, [
          tx`P = ${n(p, 3)} yıl  →  1/S = 1 − 1/${n(p, 3)}  →  S = ${n(S, 3)} yıl = ${Math.round(S * 365.25)} gün`,
          tx`Bu kadar sürede bir karşı konum (ve bir geri gidiş döngüsü) tekrarlanır.`,
          tx`Sonraki karşı konum: ${next.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}.`,
        ]);
      }
      case 'precession': {
        const pole = northPoleAt(this.precYear);
        const near = this.nearestBright(pole);
        return worked(tx`${this.precYear < 0 ? tx`MÖ ${-this.precYear}` : this.precYear} yılında kuzey gök kutbu`, [
          near ? tx`En yakın parlak yıldız ${near.name} (${n(near.mag, 1)} kadir): ${n(near.sep, 1)}° uzakta.` : '—',
          tx`Bugünden bu yana kayma: ${n(Math.abs(this.precYear - 2026) * 50.3 / 3600, 1)}° (ekliptik boylamında).`,
        ]);
      }
      case 'coords': {
        const c = this.coordsOf();
        if (!c) return '';
        return worked(c.name, [
          tx`Yükseklik–azimut: h = ${n(c.alt, 2)}°, A = ${n(c.az, 2)}°`,
          tx`Ekvatoral (J2000): α = ${n(c.ra / 15, 3)} sa, δ = ${n(c.dec, 2)}°`,
          tx`Ekliptik: λ = ${n(c.lam, 2)}°, β = ${n(c.bet, 2)}°`,
          tx`Galaktik: l = ${n(c.l, 2)}°, b = ${n(c.b, 2)}°`,
        ]);
      }
      case 'moon': {
        const d = this.engine.time.date;
        const nm = A.SearchMoonPhase(0, d, 40)?.date;
        const fm = A.SearchMoonPhase(180, d, 40)?.date;
        const ecl = A.SearchLunarEclipse(d).peak.date;
        const f = (x?: Date) => (x ? x.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
        return worked(tx`Önümüzdeki günler`, [tx`Yeni ay: ${f(nm)}`, tx`Dolunay: ${f(fm)}`, tx`Sonraki Ay tutulması: ${f(ecl)} (bir tutulma mevsiminde)`]);
      }
    }
  }

  private render(): void {
    const ids: LessonId[] = ['diurnal', 'seasons', 'retro', 'precession', 'coords', 'moon'];
    this.body.innerHTML = ids
      .map(
        (id, i) => `
        <div class="sf-lesson" data-open="${this.openId === id}">
          <button type="button" class="sf-lesson-head" data-lesson="${id}" aria-expanded="${this.openId === id}"><span class="sf-lesson-n">${i + 1}</span>${TITLES[id]}</button>
          ${this.openId === id ? `<div class="sf-lesson-body">${this.content(id)}</div>` : ''}
        </div>`,
      )
      .join('');
    this.renderWorked();
  }

  private renderWorked(): void {
    const box = this.body.querySelector<HTMLElement>('[data-worked]');
    if (box && this.openId) box.innerHTML = this.workedHtml(this.openId);
    const yv = this.body.querySelector('[data-year-val]');
    if (yv) yv.textContent = this.precYear < 0 ? tx`MÖ ${-this.precYear}` : String(this.precYear);
  }

  // ---- Helpers --------------------------------------------------------------------------------

  private brightNames(test: (decDeg: number) => boolean, max: number): string {
    const st = this.view.stars;
    if (!st) return '';
    const out: string[] = [];
    for (const m of this.view.starMeta.values()) {
      if (!m.name) continue;
      const o = m.i * STAR_STRIDE;
      if (st.data[o + 2] > 2.2) continue;
      if (test(st.data[o + 1] / DEG)) out.push(m.name);
      if (out.length >= max) break;
    }
    return out.join(', ');
  }

  private nearestBright(v: [number, number, number]): { name: string; mag: number; sep: number } | null {
    const st = this.view.stars;
    if (!st) return null;
    let best: { name: string; mag: number; sep: number } | null = null;
    for (const m of this.view.starMeta.values()) {
      if (!m.name) continue;
      const mag = st.data[m.i * STAR_STRIDE + 2];
      // Thuban, the pole star of the pyramids, is 3.65.
      if (mag > 3.7) continue;
      const d = st.dirEqj(m.i);
      const sep = Math.acos(Math.min(1, d[0] * v[0] + d[1] * v[1] + d[2] * v[2])) / DEG;
      if (!best || sep < best.sep) best = { name: m.name, mag, sep };
    }
    return best;
  }

  private coordsOf(): { name: string; alt: number; az: number; ra: number; dec: number; lam: number; bet: number; l: number; b: number } | null {
    const v = this.view;
    const s = v.sky;
    if (!s || !v.stars) return null;
    let eqj: [number, number, number];
    let name: string;
    const t = v.selected;
    if (t?.kind === 'body') {
      const b = s.bodies[t.id];
      eqj = [Math.cos(b.dec * DEG) * Math.cos(b.ra * 15 * DEG), Math.cos(b.dec * DEG) * Math.sin(b.ra * 15 * DEG), Math.sin(b.dec * DEG)];
      name = t.id;
    } else {
      const i = t?.kind === 'star' ? t.i : [...v.starMeta.values()].find((m) => m.name === 'Vega')?.i ?? 0;
      eqj = v.stars.dirEqj(i);
      name = v.starMeta.get(i)?.name || v.starMeta.get(i)?.designation || tx('Yıldız');
    }
    const aa = altAz(mulMat3Vec(s.eqjToView, eqj));
    const ra = ((Math.atan2(eqj[1], eqj[0]) / DEG) + 360) % 360;
    const dec = Math.asin(eqj[2]) / DEG;
    const ye = eqj[1] * Math.cos(OBL) + eqj[2] * Math.sin(OBL);
    const ze = -eqj[1] * Math.sin(OBL) + eqj[2] * Math.cos(OBL);
    const lam = ((Math.atan2(ye, eqj[0]) / DEG) + 360) % 360;
    const bet = Math.asin(Math.max(-1, Math.min(1, ze))) / DEG;
    const g = EQJ_TO_GAL.map((r) => r[0] * eqj[0] + r[1] * eqj[1] + r[2] * eqj[2]);
    const l = ((Math.atan2(g[1], g[0]) / DEG) + 360) % 360;
    const b = Math.asin(Math.max(-1, Math.min(1, g[2]))) / DEG;
    return { name, alt: aa.alt, az: aa.az, ra, dec, lam, bet, l, b };
  }

  private setTime(date: Date, rate: number, paused = false): void {
    const time = this.engine.time;
    time.setJd(dateToJulian(date));
    time.setRate(rate);
    if (time.paused !== paused) time.togglePause();
  }

  /** Same calendar day in `year`, at 22:00 local mean time (stars out), clock stopped. */
  private setYear(year: number): void {
    this.setTime(withYear(this.evening(), year), this.engine.time.rate, true);
  }

  /** Local evening (22:00 mean solar time at the site) of the current date, as UTC. */
  private evening(): Date {
    const d = this.engine.time.date;
    const lonH = this.view.site.lonDeg / 15;
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 22) - lonH * 3600e3;
    return new Date(t);
  }

  private look(alt: number, az: number, fov: number): void {
    this.view.select(null);
    this.view.look.lookAt(fromAltAz(alt, az), fov);
  }

  // ---- Actions ---------------------------------------------------------------------------------

  private act(a: string): void {
    const v = this.view;
    const phi = v.site.latDeg;
    const north = phi >= 0;
    if (a.startsWith('grid:')) {
      const k = a.slice(5) as 'altaz' | 'equatorial' | 'ecliptic' | 'galactic';
      v.setLayer(k, !v.layers[k]);
      return;
    }
    switch (a) {
      case 'diurnal': {
        const sel = this.body.querySelector<HTMLSelectElement>('[data-trail]');
        v.lessons.trailHours = Number(sel?.value ?? 3) || 3;
        if (v.sky && v.sky.bodies.Sun.alt > -12) this.setTime(this.evening(), 1 / 144);
        else this.setTime(this.engine.time.date, 1 / 144);
        this.look(Math.max(10, Math.abs(phi) * 0.85), north ? 0 : 180, 100);
        break;
      }
      case 'seasons': {
        const y = this.engine.time.date.getUTCFullYear();
        // Local mean noon in UT.
        const hourUT = (((12 - v.site.lonDeg / 15) % 24) + 24) % 24;
        v.lessons.setAnalemma({ ...v.site }, y, hourUT);
        const noon = new Date(Date.UTC(y, this.engine.time.date.getUTCMonth(), this.engine.time.date.getUTCDate()) + hourUT * 3600e3);
        this.setTime(noon, 0, true);
        this.look(Math.max(15, 90 - Math.abs(phi)), north ? 180 : 0, 105);
        break;
      }
      case 'retro': {
        const at = A.SearchRelativeLongitude(A.Body[this.retroBody], 0, this.engine.time.date).date;
        v.lessons.setPath(this.retroBody, at);
        const span = this.retroBody === 'Mars' ? 130 : 200;
        // Start at the loop's beginning; a day a second, stars held still by the equatorial mount.
        this.setTime(new Date(at.getTime() - span * 86_400_000), 1);
        const g = A.GeoVector(A.Body[this.retroBody], at, true);
        const l = Math.hypot(g.x, g.y, g.z);
        v.setLayer('ground', false);
        v.setLayer('atmosphere', false);
        v.select(null);
        v.look.setFov(this.retroBody === 'Mars' ? 50 : 32);
        v.setMount('equatorial', [g.x / l, g.y / l, g.z / l]);
        break;
      }
      case 'retroOff':
        v.lessons.setPath(null);
        v.setMount('altaz');
        break;
      case 'precession':
        v.lessons.setPolePath(true);
        this.setYear(this.precYear);
        this.look(Math.max(10, Math.abs(phi)), 0, 100);
        break;
      case 'precessionOff':
        v.lessons.setPolePath(false);
        this.precYear = new Date().getUTCFullYear();
        this.setTime(new Date(), 1 / 86400);
        this.render();
        break;
      case 'moon': {
        // From a few days after new Moon, half a day a second; the camera rides on the Moon with the
        // pole up, so the stars stream past and the phase grows.
        const nm = A.SearchMoonPhase(0, this.engine.time.date, 40)?.date ?? this.engine.time.date;
        // A thin crescent is a pixel wide: start once it is a few days old.
        this.setTime(new Date(nm.getTime() + 2.5 * 86_400_000), 0.5);
        v.setLayer('ground', false);
        v.setLayer('atmosphere', false);
        v.setMount('equatorial');
        const off = this.engine.onFrame(() => {
          off();
          v.select({ kind: 'body', id: 'Moon' }, { look: true, track: true, fov: 10 });
        });
        break;
      }
      case 'normal':
        v.setMount('altaz');
        v.lessons.setPath(null);
        v.lessons.setAnalemma(null);
        v.lessons.setPolePath(false);
        v.lessons.trailHours = 0;
        v.setLayer('ground', true);
        v.setLayer('atmosphere', true);
        this.setTime(new Date(), 1 / 86400);
        break;
    }
  }
}
