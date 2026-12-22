import { MathUtils } from 'three';
import { labelFloor, labelWidth, onMenu } from './labelFloor';
import { strings } from '../i18n';
import { PC_PER_LY } from '../config/galaxy';
import { DEEP_SKY, MILKY_WAY_FACTS, type Category, type Facts } from '../config/deepsky';
import { EXTRAGALACTIC } from '../config/extragalactic';
import type { Engine } from '../core/Engine';
import type { GalaxyTarget, GalaxyView } from '../galaxy/GalaxyView';
import { icon } from './icons';
import { isTypingOrChord } from './Toolbar';
import { ScalePathBar } from './ScalePathBar';
import type { Level } from './scalePath';
import { science } from '../core/Science';
import { StarSystem, type SystemMember } from '../galaxy/objects/StarSystem';
import { tx, locale } from '../i18n/core.ts';
import { SUN_TURN_MYR } from '../galaxy/sunOrbit';
import { starClass } from '../galaxy/NearStars';
import { nearStarDef, starKind, starTitle } from '../galaxy/nearStarBody';
import { Vector3 } from 'three';

const CHAR_PX = 6.4;
const LABEL_H = 18;
const KIND_PRIORITY: Record<GalaxyTarget['kind'], number> = {
  sun: 0,
  blackhole: 1,
  centre: 1,
  nebula: 2,
  galaxy: 2,
  pulsar: 2,
  system: 2,
  cluster: 2,
  arm: 3,
  structure: 3,
  satellite: 4,
  star: 5,
  planet: 5,
};

function lightYears(pc: number): string {
  const g = strings().galaxy;
  const ly = pc / PC_PER_LY;
  if (ly < 1) return `${Math.round(pc * 206_265).toLocaleString(locale)} AU`;
  if (ly < 1000) return `${ly.toLocaleString(locale, { maximumFractionDigits: ly < 10 ? 1 : 0 })} ${g.lightYears}`;
  if (ly >= 1e9) return `${(ly / 1e9).toLocaleString(locale, { maximumFractionDigits: 1 })} milyar ${g.lightYears}`;
  if (ly >= 1e6) return `${(ly / 1e6).toLocaleString(locale, { maximumFractionDigits: ly < 1e7 ? 2 : 0 })} milyon ${g.lightYears}`;
  return `${(ly / 1000).toLocaleString(locale, { maximumFractionDigits: ly < 10_000 ? 1 : 0 })} ${g.thousandLightYears}`;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/**
 * Overlay of the galaxy view: labels (click flies there and opens a card),
 * the "Keşfet" menu of destinations by category, rich cards (type, numbers,
 * text, "did you know"), a Milky Way facts card, the return / overview bar
 * with the distance to the Sun, and the image credit. The solar HUD is
 * hidden meanwhile (body.mode-galaxy).
 *
 * Inside a star system the solar tools come along: a navigation bar of its
 * stars and planets (← → step through them), rich body cards, and layer
 * toggles for orbits (Y) and labels (E) plus the camera mode (M).
 */
/** What in the picture is drawn, not observed. */
function noteFor(t: GalaxyTarget): string | undefined {
  if (t.kind === 'nebula') return tx('Ortadaki görüntü teleskop fotoğrafı. Çevresinde süren gaz, toz ve yıldızlar fotoğrafın renkleriyle modellendi.');
  if (t.id === 'fermibubbles') return tx('Gama ışınları gözle görülmez: rengi temsilî, biçimi ve boyu ölçülmüş.');
  return undefined;
}

export class GalaxyHud {
  private readonly labels: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly card: HTMLElement;
  private readonly credit: HTMLElement;
  private readonly explore: HTMLElement;
  private readonly exploreBtn: HTMLButtonElement;
  private readonly items: { t: GalaxyTarget; el: HTMLButtonElement; w: number; visible: boolean; x: number; y: number }[] = [];
  private selected: string | null = null;
  /** Placeholder for the label of the near star picked from the N layer (replaced by its body's target). */
  private readonly nearTarget: GalaxyTarget = {
    id: 'near-star',
    name: '',
    fact: '',
    kind: 'star',
    position: new Vector3(),
    range: [Infinity, Infinity],
    framePc: 0.4,
    minPc: 0.005,
    priority: 0,
  };
  private nearItem!: (typeof this.items)[number];
  private lastReadout = 0;
  private readonly systems: StarSystem[];
  private readonly sysNav: HTMLElement;
  /** Says that a system's planets are drawn enlarged. */
  private readonly sizeNote = document.createElement('b');
  private readonly sysIndicator: HTMLElement;
  private readonly sysItems = new Map<string, HTMLButtonElement>();
  private system: StarSystem | null = null;
  private lastSystemCheck = 0;
  private labelsOn = true;
  private orbitsOn = true;
  private readonly layerBtns: { labels: HTMLButtonElement; orbits: HTMLButtonElement };

  constructor(
    engine: Engine,
    private readonly view: GalaxyView,
    toUniverse?: () => void,
    onPath?: (level: Level) => void,
  ) {
    const g = strings().galaxy;
    this.labels = document.createElement('div');
    this.labels.className = 'labels galaxy-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    for (const t of view.targets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'label';
      b.tabIndex = -1;
      b.dataset.kind = t.kind;
      if (t.kind === 'structure') b.dataset.struct = t.id;
      b.textContent = t.name;
      b.addEventListener('click', () => this.go(t));
      this.labels.appendChild(b);
      this.items.push({ t, el: b, w: t.name.length * CHAR_PX + 22, visible: false, x: 0, y: 0 });
    }
    {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'label';
      b.tabIndex = -1;
      b.dataset.kind = 'star';
      b.addEventListener('click', () => this.go(this.nearItem.t));
      this.labels.appendChild(b);
      this.nearItem = { t: this.nearTarget, el: b, w: 0, visible: false, x: 0, y: 0 };
      this.items.push(this.nearItem);
    }
    this.items.sort((a, b) => KIND_PRIORITY[a.t.kind] - KIND_PRIORITY[b.t.kind] || b.t.priority - a.t.priority);

    // A click (not a drag) on a near star, with the N layer on: fly there and open its card.
    let down: { x: number; y: number; t: number } | null = null;
    engine.canvas.addEventListener('pointerdown', (e) => {
      down = e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    });
    engine.canvas.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || !view.active || !view.nearStars.on) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 500) return;
      const i = view.nearStars.pick(view.camera, e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (i >= 0) this.goNearStar(i);
    });

    this.bar = document.createElement('div');
    this.bar.className = 'galaxy-bar cluster';
    this.bar.setAttribute('role', 'group');
    this.bar.setAttribute('aria-label', g.title);
    // Each phrase is translated on its own (one key for the whole bar broke at every new button).
    this.bar.innerHTML = `
      <button type="button" class="pill" data-back>${icon('sun')}<span>${g.back}</span></button>
      <button type="button" class="pill pill-accent" data-explore aria-haspopup="dialog" aria-expanded="false">${icon('galaxy')}<span>${g.explore}</span></button>
      <button type="button" class="pill" data-universe title="${tx('Evren haritası: Yerel Grup, Laniakea, kozmik ağ')}">${icon('zoomOut')}<span>${tx('Evrene çık')}</span></button>
      <button type="button" class="btn-icon" data-pause aria-label="${g.pause}" title="${tx`${g.pause} (Boşluk)`}">${icon('pause')}</button>
      <button type="button" class="galaxy-speed" data-speed title="${g.speed}">1×</button>
      <p class="galaxy-readout" aria-live="off"></p>
      <button type="button" class="btn-icon" data-orbits aria-pressed="true" aria-label="${strings().tools.orbits}" title="${strings().tools.orbits} (Y)">${icon('orbits')}<span class="layer-label">${strings().tools.orbits}</span></button>
      <button type="button" class="btn-icon" data-labels aria-pressed="true" aria-label="${strings().tools.labels}" title="${strings().tools.labels} (E)">${icon('labels')}<span class="layer-label">${strings().tools.labels}</span></button>
      <div class="segmented galaxy-cam" role="radiogroup" aria-label="${strings().tools.camera}">
        <button type="button" role="radio" data-cam="orbit" title="${strings().tools.cameraOrbit}">${strings().tools.cameraOrbit}</button>
        <button type="button" role="radio" data-cam="free" title="${strings().tools.cameraFree} (M)">${icon('hand')}${strings().tools.cameraFree}</button>
      </div>
      <button type="button" class="btn-icon" data-hz aria-pressed="false" aria-label="${strings().tools.habitable}" title="${strings().tools.habitable} (B)">${icon('habitable')}<span class="layer-label">${strings().tools.habitable}</span></button>
      <button type="button" class="btn-icon" data-sunpath aria-pressed="false" title="${tx("Güneş'in galaksideki yolu: zaman milyon yıllarla akar (G)")}">${icon('path')}<span class="layer-label">${tx("Güneş'in yolu")}</span></button>
      <button type="button" class="btn-icon" data-near aria-pressed="false" title="${tx('Komşu yıldızlar: Gaia ve Hipparcos, 3B (N)')}">${icon('sparkle')}<span class="layer-label">${tx('Komşu yıldızlar')}</span></button>
      <button type="button" class="btn-icon" data-arms aria-pressed="false" aria-label="${strings().tools.arms}" title="${strings().tools.arms} (L)">${icon("galaxy")}</button>
      <button type="button" class="btn-icon" data-info aria-label="${g.aboutMilkyWay}" title="${g.aboutMilkyWay}">${icon('help')}</button>
      <button type="button" class="btn-icon" data-overview aria-label="${g.overview}" title="${g.overview} (H)">${icon('home')}</button>`;
    this.readout = this.bar.querySelector('.galaxy-readout') as HTMLElement;
    this.exploreBtn = this.bar.querySelector('[data-explore]') as HTMLButtonElement;
    (this.bar.querySelector('[data-back]') as HTMLElement).addEventListener('click', () => void view.returnToSun());
    (this.bar.querySelector('[data-overview]') as HTMLElement).addEventListener('click', () => void view.overview());
    (this.bar.querySelector('[data-info]') as HTMLElement).addEventListener('click', () => this.showCard(g.title, MILKY_WAY_FACTS, undefined, null));
    this.exploreBtn.addEventListener('click', () => this.setExplore(this.explore.dataset.open !== 'true'));
    (this.bar.querySelector('[data-universe]') as HTMLElement).addEventListener('click', () => {
      this.setExplore(false);
      this.closeCard();
      toUniverse?.();
    });
    const pauseBtn = this.bar.querySelector('[data-pause]') as HTMLButtonElement;
    const speedBtn = this.bar.querySelector('[data-speed]') as HTMLButtonElement;
    pauseBtn.addEventListener('click', () => (view.deepPaused = !view.deepPaused));
    speedBtn.addEventListener('click', () => view.cycleDeepSpeed());
    const syncTime = () => {
      pauseBtn.innerHTML = icon(view.deepPaused ? 'play' : 'pause');
      pauseBtn.setAttribute('aria-label', view.deepPaused ? g.play : g.pause);
      pauseBtn.title = tx`${view.deepPaused ? g.play : g.pause} (Boşluk)`;
      pauseBtn.setAttribute('aria-pressed', String(view.deepPaused));
      speedBtn.textContent = `${view.deepSpeed}×`;
    };
    view.onTimeChange(syncTime);
    syncTime();
    const sunBtn = this.bar.querySelector('[data-sunpath]') as HTMLButtonElement;
    sunBtn.addEventListener('click', () => view.setSunPath(!view.sunPath));
    view.onTimeChange(() => sunBtn.setAttribute('aria-pressed', String(view.sunPath)));
    (this.bar.querySelector('[data-near]') as HTMLButtonElement).addEventListener('click', () => this.toggleNear());
    const hzBtn = this.bar.querySelector('[data-hz]') as HTMLButtonElement;
    const armsBtn = this.bar.querySelector('[data-arms]') as HTMLButtonElement;
    const syncArms = () => armsBtn.setAttribute('aria-pressed', String(science.spiralArms));
    armsBtn.addEventListener('click', () => {
      science.spiralArms = !science.spiralArms;
      if (science.spiralArms) this.showCard(strings().tools.arms, undefined, undefined, strings().tools.armsNotice);
    });
    science.onChange(syncArms);
    const syncHz = () => hzBtn.setAttribute('aria-pressed', String(science.habitableZones));
    hzBtn.addEventListener('click', () => {
      science.habitableZones = !science.habitableZones;
      if (science.habitableZones) this.showCard(strings().tools.habitable, undefined, undefined, strings().tools.habitableNotice);
    });
    science.onChange(syncHz);
    syncHz();


    // Layers and camera mode, shared with the solar toolbar's state.
    this.layerBtns = {
      labels: this.bar.querySelector('[data-labels]') as HTMLButtonElement,
      orbits: this.bar.querySelector('[data-orbits]') as HTMLButtonElement,
    };
    this.layerBtns.labels.addEventListener('click', () => this.setLabels(!this.labelsOn));
    this.layerBtns.orbits.addEventListener('click', () => this.setOrbits(!this.orbitsOn));
    const rig = engine.rig;
    const camBtns = [...this.bar.querySelectorAll<HTMLButtonElement>('[data-cam]')];
    camBtns.forEach((b) => b.addEventListener('click', () => (rig.mapMode = b.dataset.cam === 'free')));
    const syncCam = () =>
      camBtns.forEach((b) => {
        const on = (b.dataset.cam === 'free') === rig.mapMode;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      });
    rig.onMapModeChange(syncCam);
    syncCam();

    // Star-system navigation bar (filled when the camera is inside one).
    this.systems = view.deep.objects.filter((o): o is StarSystem => o instanceof StarSystem);
    this.sysNav = document.createElement('nav');
    this.sysNav.className = 'nav galaxy-system';
    this.sysNav.setAttribute('aria-label', strings().nav.label);
    this.sysNav.dataset.open = 'false';
    this.sysIndicator = document.createElement('span');
    this.sysIndicator.className = 'nav-indicator';
    this.sysIndicator.setAttribute('aria-hidden', 'true');

    // Destinations: two tabs (inside / beyond the Milky Way), sections ordered
    // near to far, each with a one-line description; rows carry the type and
    // distance so look-alike names (M87 the galaxy, M87* its black hole) read apart.
    this.explore = document.createElement('div');
    this.explore.className = 'galaxy-explore';
    this.explore.setAttribute('role', 'dialog');
    this.explore.setAttribute('aria-label', g.explore);
    this.explore.dataset.open = 'false';
    type Row = { id: string; name: string; type?: string };
    // Distance from the Sun (pc): the card's figure, or where the target sits.
    const distOf = (r: Row) => {
      const t = view.targets.find((x) => x.id === r.id);
      return t ? (t.distPc ?? t.position.length()) : 0;
    };
    const rowHtml = (r: Row) => {
      const t = view.targets.find((x) => x.id === r.id);
      if (!t) return '';
      const type = r.type ?? t.facts?.type ?? t.fact ?? '';
      const dist = lightYears(distOf(r));
      const meta = [type, dist].filter(Boolean).join(' · ');
      const search = `${r.name} ${t.name} ${type}`.toLocaleLowerCase(locale);
      return `<button type="button" class="xp-item" data-go="${r.id}" data-search="${esc(search)}" title="${esc(meta)}">
        <span class="xp-name">${esc(r.name)}</span><span class="xp-meta">${esc(meta)}</span></button>`;
    };
    const section = (tab: 'in' | 'out', title: string, hint: string, rows: Row[]) =>
      rows.length
        ? `<section data-tab="${tab}" data-open="false"><h3><button type="button" class="xp-sec" data-sec aria-expanded="false">${esc(title)}<span class="xp-n">${rows.length}</span><span class="xp-hint">${esc(hint)}</span></button></h3><div class="xp-grid">${[...rows]
            .sort((x, y) => distOf(x) - distOf(y))
            .map(rowHtml)
            .join('')}</div></section>`
        : '';
    // The Magellanic Clouds are beyond the Galaxy's disc (~50 kpc).
    const inGalaxy = (d: { distPc: number }) => d.distPc < 30_000;
    const deep = (cat: Category): Row[] => DEEP_SKY.filter((d) => d.category === cat && inGalaxy(d)).map((d) => ({ id: d.id, name: d.short }));
    const holes = deep('blackhole');
    holes.unshift({ id: 'sgr-a', name: 'Sgr A*' }, { id: 'sstars', name: tx('Sgr A* ve S yıldızları'), type: tx('Kara deliğin çevresinde dolanan yıldızlar') });
    // A star's life, from the clouds it forms in to what it leaves behind; each list near to far.
    const inside = [
      section('in', tx('Yıldız doğum bölgeleri'), tx('Yeni yıldızların doğduğu gaz ve toz bulutları'), deep('birth')),
      section('in', tx('Yıldız kümeleri'), tx('Birlikte doğmuş binlerce yıldız'), deep('cluster')),
      section('in', tx('Yıldız sistemleri'), tx('Yakın yıldızlar ve gezegenleri'), deep('system')),
      section('in', tx('Değişen yıldızlar'), tx('Zonklayan, örtülen, sönüp parlayan yıldızlar'), deep('variable')),
      section('in', tx('Kaçak yıldızlar'), tx('Doğdukları yerden fırlatılmış yıldızlar'), deep('runaway')),
      section('in', tx('Dev yıldızlar'), tx('Bilinen en büyük yıldızlar'), deep('giant')),
      section('in', tx('Ölen yıldızların bulutsuları'), tx('Gezegenimsi bulutsular ve süpernova kalıntıları'), deep('nebula')),
      section('in', tx('Beyaz ve kahverengi cüceler'), tx('Sönmüş yıldız çekirdekleri ve hiç tutuşmamış yıldızlar'), deep('dwarf')),
      section('in', tx('Nötron yıldızları'), tx('Pulsarlar ve magnetarlar: hızla dönen yıldız ölüleri'), deep('pulsar')),
      section('in', tx('Kara delikler'), tx('Işığın bile kaçamadığı çökmüş kütleler'), holes),
      section('in', tx('Samanyolu’nun büyük yapıları'), tx('Kabarcıklar, dalgalar ve galaksiyi saran akıntılar'), view.structures.defs.map((d) => ({ id: d.id, name: d.short }))),
    ];
    const gal = (m: string) => EXTRAGALACTIC.filter((d) => d.category === 'galaxy' && (d.menu ?? 'galaxy') === m).map((d) => ({ id: d.id, name: d.short }));
    // A galaxy with no picture is reached as its black hole: listed once, with the galaxies.
    const smbh = EXTRAGALACTIC.filter((d) => d.hole && (d.image || d.category === 'blackhole')).map((d) => ({ id: d.image ? `${d.id}-hole` : d.id, name: d.hole!.short }));
    const outside = [
      section('out', tx('Macellan Bulutları’nda'), tx('Komşu cüce galaksilerdeki dev yıldızlar ve bulutsular'), DEEP_SKY.filter((d) => !inGalaxy(d)).map((d) => ({ id: d.id, name: d.short }))),
      section('out', tx('Galaksiler'), tx('Komşular ve ünlü sarmallar'), gal('galaxy')),
      section('out', tx('Çarpışmalar ve tuhaf galaksiler'), tx('Birleşen galaksiler, halkalar, çarpışan nötron yıldızları'), gal('interacting')),
      section('out', tx('Galaksi kümeleri'), tx('Yüzlerce, binlerce galaksinin çekimle bir arada durduğu yapılar'), gal('cluster')),
      section('out', tx('Süper kütleli kara delikler'), tx('Galaksilerin kalbindeki devler'), smbh),
      section('out', tx('Kuasarlar ve rekor uzak cisimler'), tx('Evrenin en uzak ışıkları'), gal('deep')),
    ];
    const count = (html: string[]) => html.join('').split('class="xp-item"').length - 1;
    this.explore.dataset.tab = 'in';
    this.explore.innerHTML = tx`<div class="galaxy-explore-head"><h2>${g.explore}<span class="xp-total">${count(inside) + count(outside)} hedef</span></h2><button type="button" class="btn-icon" data-close aria-label="${g.closeCard}">${icon('close')}</button></div>
      <label class="xp-search">${icon('search')}<input type="search" data-xp-search placeholder="Ara: ad ya da tür (ör. bulutsu, kuasar)" aria-label="Keşfet içinde ara" autocomplete="off" spellcheck="false"></label>
      <div class="segmented galaxy-tabs" role="tablist">
        <button type="button" role="tab" data-tab-btn="in" aria-selected="true" aria-checked="true">Samanyolu’nda <span class="xp-count">${count(inside)}</span></button>
        <button type="button" role="tab" data-tab-btn="out" aria-selected="false" aria-checked="false">Ötesinde <span class="xp-count">${count(outside)}</span></button>
      </div>
      <p class="xp-order">Yakından uzağa sıralı</p>
      <div class="xp-body">${inside.join('')}${outside.join('')}<p class="xp-empty" hidden>Eşleşen yer yok.</p></div>`;
    // The structures' section opens with their layer switch (V), a row like the others.
    const structBtn = document.createElement('button');
    structBtn.type = 'button';
    structBtn.className = 'xp-item xp-toggle';
    structBtn.setAttribute('aria-pressed', 'true');
    structBtn.dataset.search = tx('yapıları göster').toLocaleLowerCase(locale);
    structBtn.innerHTML = `<span class="xp-name">${esc(tx('Yapıları haritada göster'))}</span><span class="xp-meta"></span>`;
    const structState = structBtn.querySelector('.xp-meta') as HTMLElement;
    const syncStructs = () => (structState.textContent = `${view.structures.on ? tx('açık') : tx('kapalı')} · V`);
    syncStructs();
    this.explore.querySelector('[data-go="localbubble"]')?.before(structBtn);
    this.toggleStructs = () => {
      view.structures.on = !view.structures.on;
      structBtn.setAttribute('aria-pressed', String(view.structures.on));
      syncStructs();
    };
    structBtn.addEventListener('click', () => this.toggleStructs());
    // A structure pointed at (or reached with the keyboard) in the list or on the map lights up.
    const isStruct = new Set<string>(view.structures.defs.map((d) => d.id));
    const light = (e: Event) => {
      const id = (e.target as HTMLElement).closest?.<HTMLElement>('[data-go], [data-struct]');
      const k = id?.dataset.go ?? id?.dataset.struct ?? null;
      view.structures.hover = k && isStruct.has(k) ? k : null;
    };
    for (const el of [this.explore, this.labels]) {
      el.addEventListener('pointerover', light);
      el.addEventListener('focusin', light);
      el.addEventListener('pointerleave', () => (view.structures.hover = null));
      el.addEventListener('focusout', () => (view.structures.hover = null));
    }
    // The neighbourhood layer's switch is the top line's "Komşu yıldızlar" (N); while the stars load it
    // says so there (no second switch in the menu).
    const nearTop = this.bar.querySelector('[data-near]') as HTMLButtonElement;
    const nearTitle = nearTop.title;
    const syncNear = (loading = false) => {
      nearTop.setAttribute('aria-busy', String(loading));
      nearTop.title = loading ? tx('Komşu yıldızlar yükleniyor…') : nearTitle;
    };
    // The neighbourhood's own section, after the star systems: its layer switch (N), then ready-made
    // lists (nearest, brightest, most luminous, giants, supergiants, red dwarfs) built once the stars load.
    const nearSec = document.createElement('section');
    nearSec.dataset.tab = 'in';
    nearSec.dataset.open = 'false';
    nearSec.innerHTML = `<h3><button type="button" class="xp-sec" data-sec aria-expanded="false">${esc(tx('Komşu yıldızlar'))}<span class="xp-n">${esc(tx('≈620 bin'))}</span><span class="xp-hint">${esc(tx('Gaia ve Hipparcos: Güneş’in çevresindeki yıldızlar, 3B'))}</span></button></h3><div class="xp-grid"></div>`;
    const nearGrid = nearSec.querySelector('.xp-grid') as HTMLElement;
    const nearWait = document.createElement('p');
    nearWait.className = 'xp-group';
    nearWait.textContent = tx('Listeler yükleniyor…');
    // Random star, the same as the bar's button (R): a row under the layer switch.
    const randRow = document.createElement('button');
    randRow.type = 'button';
    randRow.className = 'xp-item xp-toggle';
    randRow.dataset.random = '';
    randRow.title = tx('Rastgele bir komşu yıldıza uç (R)');
    randRow.dataset.search = tx('rastgele yıldız').toLocaleLowerCase(locale);
    randRow.innerHTML = `<span class="xp-name">${esc(tx('Rastgele bir yıldıza git'))}</span><span class="xp-meta">R</span>`;
    randRow.addEventListener('click', () => {
      this.setExplore(false);
      this.randomStar();
    });
    nearGrid.append(randRow, nearWait);
    const sysSec = [...this.explore.querySelectorAll<HTMLElement>('section[data-tab="in"]')].find((x) => x.querySelector('.xp-sec')?.textContent?.startsWith(tx('Yıldız sistemleri')));
    if (sysSec) sysSec.after(nearSec);
    else this.explore.querySelector('.xp-body')?.prepend(nearSec);
    let listsBuilt = false;
    const buildLists = () => {
      const ns = view.nearStars;
      if (listsBuilt || !ns.loaded) return;
      listsBuilt = true;
      (nearSec.querySelector('.xp-n') as HTMLElement).textContent = ns.count.toLocaleString(locale);
      const isLum = (lum: string, cls?: string) => (i: number) => {
        const c = starClass(ns.absMagOf(i), ns.bvOf(i), ns.spectOf(i));
        return c.lum === lum && (!cls || c.cls === cls);
      };
      const N = 12;
      // Stars with a hand-built system (Alfa Centauri, Sirius, Vega…) live in their own sections: not here.
      const own = (keep: (i: number) => boolean = () => true) => (i: number) => keep(i) && !view.nearBodies.curatedAt(i);
      const lists: [string, number[], boolean][] = [
        [tx('En yakın yıldızlar'), ns.best(N, (i) => ns.distOf(i), own()), false],
        [tx('Dünya’dan en parlak görünenler'), ns.best(N, (i) => ns.vmagOf(i), own()), true],
        [tx('En çok ışık saçanlar'), ns.best(N, (i) => ns.absMagOf(i), own((i) => ns.distOf(i) < 1000)), false],
        [tx('En yakın devler'), ns.best(N, (i) => ns.distOf(i), own(isLum('giant'))), false],
        [tx('En yakın süperdevler'), ns.best(N, (i) => ns.distOf(i), own(isLum('supergiant'))), false],
        [tx('En yakın kırmızı cüceler'), ns.best(N, (i) => ns.distOf(i), own(isLum('dwarf', 'M'))), false],
      ];
      const frag = document.createDocumentFragment();
      for (const [title, idx, showMag] of lists) {
        const head = document.createElement('p');
        head.className = 'xp-group';
        head.textContent = title;
        frag.append(head);
        for (const i of idx) {
          const st = ns.star(i);
          const kind = starKind(st);
          const name = starTitle(st);
          const meta = [name === kind ? '' : kind, showMag ? `${st.vmag.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ${tx('kadir')}` : '', lightYears(st.distPc)].filter(Boolean).join(' · ');
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'xp-item';
          b.dataset.nearStar = String(i);
          b.dataset.search = `${name} ${kind} ${st.names?.designation ?? ''} ${title}`.toLocaleLowerCase(locale);
          b.title = meta;
          b.innerHTML = `<span class="xp-name">${esc(name)}</span><span class="xp-meta">${esc(meta)}</span>`;
          frag.append(b);
        }
      }
      nearWait.replaceWith(frag);
    };
    const loadLists = () => void view.nearStars.ready().then(buildLists);
    nearSec.querySelector('[data-sec]')?.addEventListener('click', loadLists);
    this.toggleNear = () => {
      const on = !view.nearStars.on;
      nearTop.setAttribute('aria-pressed', String(on));
      if (!on && this.selected?.startsWith('near-star-')) this.closeCard();
      syncNear(on && !view.nearStars.count);
      void view.nearStars.setOn(on).then(() => {
        syncNear();
        buildLists();
      });
    };
    // Random star (R, or its row in the neighbourhood section): turns the layer on if needed, then
    // flies to a different star each press.
    const randBtn = randRow;
    this.randomStar = () => {
      if (randBtn.getAttribute('aria-busy') === 'true') return;
      // Press feedback: a flash every time, dimmed while the stars load.
      randBtn.classList.remove('is-fired');
      void randBtn.offsetWidth;
      randBtn.classList.add('is-fired');
      const go = () => {
        const i = view.nearStars.random((k) => !!view.nearBodies.curatedAt(k));
        if (i >= 0) this.goNearStar(i);
      };
      if (view.nearStars.on && view.nearStars.loaded) return go();
      randBtn.setAttribute('aria-busy', 'true');
      if (!view.nearStars.on) this.toggleNear();
      void view.nearStars.setOn(true).then(() => {
        randBtn.setAttribute('aria-busy', 'false');
        go();
      });
    };
    randBtn.addEventListener('click', () => this.randomStar());
    randBtn.addEventListener('animationend', () => randBtn.classList.remove('is-fired'));
    const tabBtns = [...this.explore.querySelectorAll<HTMLButtonElement>('[data-tab-btn]')];
    const setTab = (tab: string) => {
      this.explore.dataset.tab = tab;
      tabBtns.forEach((x) => {
        const on = x.dataset.tabBtn === tab;
        x.setAttribute('aria-selected', String(on));
        x.setAttribute('aria-checked', String(on));
      });
    };
    tabBtns.forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tabBtn!)));
    // Search: across both tabs; sections with no match hide.
    const input = this.explore.querySelector('[data-xp-search]') as HTMLInputElement;
    const empty = this.explore.querySelector('.xp-empty') as HTMLElement;
    const filter = () => {
      const q = input.value.trim().toLocaleLowerCase(locale);
      this.explore.dataset.searching = String(q.length > 0);
      let any = false;
      for (const sec of this.explore.querySelectorAll<HTMLElement>('section')) {
        let shown = 0;
        for (const it of sec.querySelectorAll<HTMLElement>('.xp-item')) {
          const hit = !q || (it.dataset.search ?? '').includes(q);
          it.hidden = !hit;
          if (hit) shown++;
        }
        sec.hidden = shown === 0;
        if (shown && q) any = true;
      }
      empty.hidden = !q || any;
    };
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = [...this.explore.querySelectorAll<HTMLElement>('.xp-item')].find((x) => !x.hidden && x.offsetParent !== null);
        first?.click();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        if (input.value) {
          input.value = '';
          filter();
        } else this.setExplore(false);
      }
    });
    this.explore.addEventListener('click', (e) => {
      const star = (e.target as HTMLElement).closest('[data-near-star]') as HTMLElement | null;
      if (star) {
        this.setExplore(false);
        const i = Number(star.dataset.nearStar);
        if (!view.nearStars.on) this.toggleNear();
        void view.nearStars.setOn(true).then(() => this.goNearStar(i));
        return;
      }
      const b = (e.target as HTMLElement).closest('[data-go]') as HTMLElement | null;
      const sec = (e.target as HTMLElement).closest('[data-sec]') as HTMLElement | null;
      if (sec) {
        // Categories open and close; a search shows every match whatever their state.
        const box = sec.closest('section') as HTMLElement;
        const open = box.dataset.open !== 'true';
        box.dataset.open = String(open);
        sec.setAttribute('aria-expanded', String(open));
      } else if (b) {
        const t = view.targets.find((x) => x.id === b.dataset.go);
        if (t) {
          this.setExplore(false);
          this.go(t);
        }
      } else if ((e.target as HTMLElement).closest('[data-close]')) this.setExplore(false);
    });

    this.card = document.createElement('div');
    this.card.className = 'galaxy-card';
    this.card.setAttribute('role', 'status');
    this.card.dataset.open = 'false';

    this.credit = document.createElement('p');
    this.credit.className = 'galaxy-credit';
    this.credit.textContent = g.credit;

    // Mission layout: readout and view toggles on the top line, the scale path in the bottom band
    // (it carries "Güneş Sistemi'ne dön" and "Evrene çık"; their buttons stay for the narrow layout).
    const top = document.createElement('div');
    top.className = 'gx-top';
    const toggles = document.createElement('div');
    toggles.className = 'gx-toggles';
    toggles.append(...(['[data-orbits]', '[data-labels]', '[data-sunpath]', '[data-near]', '[data-hz]', '[data-arms]'] as const).map((q) => this.bar.querySelector(q) as HTMLElement));
    const rule = document.createElement('span');
    rule.className = 'hud-rule';
    rule.setAttribute('aria-hidden', 'true');
    top.append(this.readout, rule, toggles);
    // "About the Milky Way" closes the Explore menu (as "Bu harita nedir?" closes the universe's): the
    // top line keeps to the readout and the layer switches, clear of the language switch.
    const info = this.bar.querySelector('[data-info]') as HTMLElement;
    info.classList.add('xp-about');
    info.insertAdjacentHTML('beforeend', `<span class="xp-about-word">${esc(g.aboutMilkyWay)}</span>`);
    this.explore.append(info);
    const path = new ScalePathBar((level) => onPath?.(level));
    path.set('milkyWay');
    path.el.classList.add('gx-path');
    this.bar.querySelector('.galaxy-speed')?.after(path.el);

    const root = document.createElement('div');
    root.className = 'galaxy-hud';
    this.sizeNote.className = 'size-note';
    this.sizeNote.hidden = true;
    this.credit.prepend(this.sizeNote);
    root.append(this.explore, this.sysNav, this.bar, top, this.card, this.credit);
    document.body.append(this.labels, root);

    window.addEventListener('keydown', (e) => {
      if (!view.active || isTypingOrChord(e)) return;
      if (e.key === 'Escape') {
        if (this.explore.dataset.open === 'true') this.setExplore(false);
        else if (this.card.dataset.open === 'true') this.closeCard();
        else void view.returnToSun();
      } else if (e.code === 'KeyH') void view.overview();
      else if (e.code === 'KeyE') this.setLabels(!this.labelsOn);
      else if (e.code === 'KeyY') this.setOrbits(!this.orbitsOn);
      else if (e.code === 'KeyM') engine.rig.mapMode = !engine.rig.mapMode;
      else if ((e.code === 'ArrowRight' || e.code === 'ArrowLeft') && this.system) {
        e.preventDefault();
        this.step(e.code === 'ArrowRight' ? 1 : -1);
      }
      else if (e.code === 'KeyB') science.habitableZones = !science.habitableZones;
      else if (e.code === 'KeyL') science.spiralArms = !science.spiralArms;
      else if (e.code === 'KeyG') view.setSunPath(!view.sunPath);
      else if (e.code === 'KeyV') this.toggleStructs();
      else if (e.code === 'KeyN') this.toggleNear();
      else if (e.code === 'KeyR') this.randomStar();
      else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        view.deepPaused = !view.deepPaused;
      }
      else if (e.code === 'KeyK' || e.key === '/') {
        e.preventDefault();
        this.setExplore(this.explore.dataset.open !== 'true');
      }
    });
    view.onActiveChange((on) => {
      if (!on) {
        this.closeCard();
        this.setExplore(false);
        for (const it of this.items) this.setVisible(it, false);
        this.setSystem(null);
      }
    });
    engine.addLate({ update: () => this.update() }, 30);
  }

  private toggleStructs: () => void = () => {};
  private toggleNear: () => void = () => {};
  private randomStar: () => void = () => {};

  private setExplore(open: boolean): void {
    this.explore.dataset.open = String(open);
    this.exploreBtn.setAttribute('aria-expanded', String(open));
    const input = this.explore.querySelector('[data-xp-search]') as HTMLInputElement | null;
    if (open) requestAnimationFrame(() => input?.focus({ preventScroll: true }));
    else input?.blur();
  }

  /** Card and flight for a star of the near-star layer. */
  private goNearStar(i: number): void {
    // A star with a hand-built system (Alfa Centauri, Sirius…): go there instead (planets, orbits, its card).
    const cur = this.view.nearBodies.curatedAt(i);
    if (cur) {
      const t = this.view.targets.find((x) => x.position === cur);
      if (t) return this.go(t);
    }
    // The camera's nearby-star bodies hand this one over (no twin), then it is built as the picked body.
    const nb = nearStarDef(this.view.nearStars, i);
    this.view.nearBodies.release(i);
    const sys = this.view.deep.setExtra('pick', nb.def);
    this.view.nearBodies.picked = i;
    const t = sys?.targets.find((x) => x.kind === 'star') as GalaxyTarget | undefined;
    if (!sys || !t) return;
    // Its position is filled in by the system's first update; the flight needs it now.
    t.position.copy(sys.position);
    t.name = nb.name;
    t.facts = nb.def.facts;
    t.distPc = nb.def.distPc;
    this.nearItem.t = t;
    this.nearItem.el.textContent = nb.name;
    this.nearItem.w = nb.name.length * CHAR_PX + 22;
    this.go(t);
  }

  private go(t: GalaxyTarget): void {
    void this.view.flyToTarget(t);
    if (t.kind === 'sun') return;
    this.selected = t.id;
    this.view.structures.picked = t.kind === 'structure' ? t.id : null;
    const m = this.member(t.id);
    if (m) this.showCard(m.name, m.facts, undefined, null);
    else this.showCard(t.name, t.facts, t.distPc, t.fact, noteFor(t));
    for (const it of this.items) it.el.dataset.state = it.t.id === t.id ? 'selected' : '';
    this.syncSystemNav();
  }

  /** A system body's card data, by target id (the system's own id gives its main card). */
  private member(id: string): SystemMember | undefined {
    for (const sys of this.systems) {
      if (id === sys.def.id) return undefined;
      const m = sys.members.find((x) => x.targetId === id);
      if (m) return m;
    }
    return undefined;
  }

  private setLabels(on: boolean): void {
    this.labelsOn = on;
    this.labels.style.visibility = on ? '' : 'hidden';
    this.layerBtns.labels.setAttribute('aria-pressed', String(on));
  }

  private setOrbits(on: boolean): void {
    this.orbitsOn = on;
    for (const s of this.systems) s.showOrbits = on;
    this.layerBtns.orbits.setAttribute('aria-pressed', String(on));
  }

  /** The system the camera is in, if any (within a few dozen system sizes). */
  private findSystem(): StarSystem | null {
    const cam = this.view.camera.position;
    let best: StarSystem | null = null;
    let bestD = Infinity;
    for (const s of this.systems) {
      const d = cam.distanceTo(s.position);
      if (d < Math.max(s.extentPc * 60, s.def.framePc * 4) && d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  /** Says so while a system's planets are drawn enlarged. */
  private syncSizeNote(): void {
    const s = this.system?.group.visible ? this.system.planetScale : null;
    const big = !!s && s.max >= 1.3;
    this.sizeNote.hidden = !big;
    if (!big || !s) return;
    const n = (v: number) => Number(v.toPrecision(2)).toLocaleString(locale);
    const [a, b] = [n(Math.max(1, s.min)), n(s.max)];
    const text = a === b ? tx`Yörüngeler gerçek ölçekte; gezegenler görünsün diye yaklaşık ${b} kat büyük çizildi. Yaklaştıkça gerçek boyutuna iner.` : tx`Yörüngeler gerçek ölçekte; gezegenler görünsün diye ${a}–${b} kat büyük çizildi. Yaklaştıkça gerçek boyutuna iner.`;
    if (this.sizeNote.textContent !== text) this.sizeNote.textContent = text;
  }

  private setSystem(sys: StarSystem | null): void {
    if (sys === this.system) return;
    this.system = sys;
    this.sysItems.clear();
    this.sysNav.replaceChildren();
    this.sysNav.dataset.open = String(!!sys);
    if (!sys) return;
    const add = (id: string, name: string, swatch: string | null) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nav-item';
      b.innerHTML = `${swatch ? '<span class="nav-swatch" aria-hidden="true"></span>' : icon('target')}<span class="nav-label"></span>`;
      if (swatch) (b.firstElementChild as HTMLElement).style.setProperty('--swatch', swatch);
      (b.lastElementChild as HTMLElement).textContent = name;
      b.addEventListener('click', () => {
        const t = this.view.targets.find((x) => x.id === id);
        if (t) this.go(t);
      });
      this.sysItems.set(id, b);
      this.sysNav.appendChild(b);
    };
    // Planets by their letter: the system's name stands on its star.
    const star = sys.members[0]?.name ?? '';
    const short = (name: string) => (star && name !== star && name.startsWith(star) && name.length - star.length <= 2 ? name.slice(star.length).trim() : name);
    add(sys.def.id, tx('Tüm sistem'), null);
    // A pulsar's member card shares the system's target; skip the duplicate.
    for (const m of sys.members) if (m.targetId !== sys.def.id) add(m.targetId, short(m.name), m.swatch);
    this.sysNav.appendChild(this.sysIndicator);
    this.syncSystemNav();
  }

  private syncSystemNav(): void {
    const id = this.selected;
    for (const [bid, b] of this.sysItems) b.setAttribute('aria-current', String(bid === id));
    const b = id ? this.sysItems.get(id) : undefined;
    if (!b) {
      this.sysIndicator.style.setProperty('--o', '0');
      return;
    }
    requestAnimationFrame(() => {
      const inset = 12;
      this.sysIndicator.style.setProperty('--x', `${b.offsetLeft + inset}px`);
      this.sysIndicator.style.setProperty('--w', String((b.offsetWidth - inset * 2) / 100));
      this.sysIndicator.style.setProperty('--o', '1');
      b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    });
  }

  /** ← →: previous / next body of the current system. */
  private step(dir: 1 | -1): void {
    const ids = [...this.sysItems.keys()];
    if (!ids.length) return;
    const i = this.selected ? ids.indexOf(this.selected) : -1;
    const next = ids[(i + dir + ids.length) % ids.length];
    const t = this.view.targets.find((x) => x.id === next);
    if (t) this.go(t);
  }

  /** Rich card: type, distance and numbers, text, "did you know". */
  private showCard(name: string, facts: Facts | undefined, distPc: number | undefined, fallback: string | null, note?: string): void {
    const g = strings().galaxy;
    const stats: [string, string][] = [];
    if (distPc !== undefined) stats.push([g.distance, lightYears(distPc)]);
    if (facts) stats.push(...facts.stats.map(([a, b]) => [a, b] as [string, string]));
    this.card.innerHTML = `
      <div class="galaxy-card-head">
        <div>${facts ? `<p class="galaxy-card-type">${esc(facts.type)}</p>` : ''}<h3>${esc(name)}</h3></div>
        <button type="button" class="btn-icon" aria-label="${g.closeCard}">${icon('close')}</button>
      </div>
      ${stats.length ? `<dl class="galaxy-card-stats">${stats.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : ''}
      <p class="galaxy-card-text">${esc(facts?.text ?? fallback ?? '')}</p>
      ${facts?.didYouKnow ? `<p class="galaxy-card-dyk"><b>${g.didYouKnow}</b> ${esc(facts.didYouKnow)}</p>` : ''}
      ${note ? `<p class="galaxy-card-note">${esc(note)}</p>` : ''}`;
    (this.card.querySelector('button') as HTMLElement).addEventListener('click', () => this.closeCard());
    this.card.dataset.open = 'true';
  }

  private closeCard(): void {
    this.selected = null;
    this.view.structures.picked = null;
    this.card.dataset.open = 'false';
    for (const it of this.items) it.el.dataset.state = '';
    this.syncSystemNav();
  }

  private setVisible(it: (typeof this.items)[number], v: boolean): void {
    if (it.visible === v) return;
    it.visible = v;
    it.el.dataset.visible = String(v);
  }

  private update(): void {
    const view = this.view;
    if (!view.active) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const floor = labelFloor(h);
    const zoom = view.zoom;
    const placed: { x: number; y: number; w: number }[] = [];
    const cam = view.camera.position;
    // Nebulae and galaxies in view, as screen discs: labels of things behind them stay hidden
    // instead of showing through the picture.
    const focal = h / (2 * Math.tan(MathUtils.degToRad(view.camera.fov) / 2));
    const blockers: { id: string; x: number; y: number; r: number; d: number }[] = [];
    for (const it of this.items) {
      const t = it.t;
      // The object in focus is opaque over its whole extent (nothing behind it labels through it);
      // others only over the bright body of their picture.
      const rPc = t.id === (this.selected ?? view.deep.focusId) ? Math.max((t.occludePc ?? 0) * 1.6, t.framePc * 0.3) : t.occludePc;
      if (!rPc) continue;
      const d = cam.distanceTo(t.position);
      if (d <= rPc) continue; // inside it: nothing is "behind"
      const r = (rPc / d) * focal;
      if (r < 12) continue;
      const p = view.project(t.position, w, h);
      if (p) blockers.push({ id: t.id, x: p.x, y: p.y, r, d });
    }
    const order = [...this.items].sort((a, b) => Number(b.t.id === this.selected) - Number(a.t.id === this.selected));
    for (const it of order) {
      const t = it.t;
      const d = view.camera.position.distanceTo(t.position);
      // Zoomed into one place, far destinations' labels would only clutter.
      const near = (t.maxDistPc === undefined || d < t.maxDistPc) && !(t.category && d > Math.max(zoom * 20_000, 30));
      let show = (zoom >= t.range[0] && zoom <= t.range[1] && near) || t.id === this.selected;
      const p = show ? view.project(t.position, w, h) : null;
      if (!p || p.x < -40 || p.x > w + 40 || p.y < -20 || p.y > floor) show = false;
      if (show && p && t.id !== this.selected) {
        for (const b of blockers) {
          // Its own parts (a nebula's central star) belong in front of it.
          if (b.d >= d || t.id.startsWith(b.id)) continue;
          if (Math.hypot(p.x - b.x, p.y - b.y) < b.r) {
            show = false;
            break;
          }
        }
      }
      if (show && p) {
        const x = p.x + 8;
        const y = p.y - LABEL_H / 2;
        it.w = labelWidth(it.el, it.w);
        const hit = placed.some((o) => x < o.x + o.w && x + it.w > o.x && Math.abs(y - o.y) < LABEL_H);
        // The one flown to keeps its name over the others, but never over a menu or its own card.
        if ((hit && t.id !== this.selected) || onMenu(x, y, it.w, LABEL_H)) show = false;
        else {
          placed.push({ x, y, w: it.w });
          if (Math.abs(x - it.x) > 0.25 || Math.abs(y - it.y) > 0.25) {
            it.x = x;
            it.y = y;
            it.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
          }
        }
      }
      this.setVisible(it, show);
    }

    const now = performance.now();
    if (now - this.lastSystemCheck > 250) {
      this.lastSystemCheck = now;
      this.setSystem(this.findSystem());
      this.syncSizeNote();
    }
    if (now - this.lastReadout > 200) {
      this.lastReadout = now;
      let text = `${strings().galaxy.toSun} ${lightYears(view.sunDistance)}`;
      if (view.sunPath) {
        // The galactic clock: how far along its turn the Sun has come.
        const myr = view.galacticMyr;
        const pct = Math.round(((myr / SUN_TURN_MYR) * 100) % 100);
        const when = myr.toLocaleString(locale, { maximumFractionDigits: myr < 10 ? 1 : 0 });
        text = tx`Güneş'in yolu · +${when} milyon yıl · turun %${pct}'i`;
      }
      this.readout.textContent = text;
      this.readout.title = tx`Güneş galaksinin çevresinde bir turu yaklaşık ${Math.round(SUN_TURN_MYR)} milyon yılda atar.`;
      // The Sun's label: "you are here" today, the time on its path otherwise.
      const sun = this.items.find((i) => i.t.id === 'sun');
      if (sun) {
        const name = view.sunPath ? tx`Güneş · +${view.galacticMyr.toLocaleString(locale, { maximumFractionDigits: 0 })} milyon yıl` : sun.t.name;
        if (sun.el.textContent !== name) sun.el.textContent = name;
      }
    }
  }
}
