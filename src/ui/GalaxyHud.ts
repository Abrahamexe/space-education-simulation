import { MathUtils } from 'three';
import { labelFloor, labelWidth, onMenu } from './labelFloor';
import { strings } from '../i18n';
import { PC_PER_LY, R0_PC } from '../config/galaxy';
import { DEEP_SKY, MILKY_WAY_FACTS, SGR_A_MASS_SUN, type DeepDef, type Category, type Facts } from '../config/deepsky';
import { EXTRAGALACTIC } from '../config/extragalactic';
import { mapIdOf } from '../config/closeups';
import type { Engine } from '../core/Engine';
import type { GalaxyTarget, GalaxyView } from '../galaxy/GalaxyView';
import { icon } from './icons';
import { cameraChoice, isTypingOrChord, layersPop, viewPop } from './Toolbar';
import { layerRow, type PopButton } from './popButton';
import { DrillMenu, type DrillGroup, type DrillItem, type DrillPage, type DrillRow } from './DrillMenu';
import { CATALOGS, CATALOG_KINDS, catalog, catalogNow, type CatalogEntry, type CatalogKind } from '../galaxy/catalog/catalogs';
import { isKnown, partTitles, records } from '../galaxy/catalog/listing';
import { entryDef, entryNote } from '../galaxy/catalog/entryDef';
import { factsCard } from './cardTabs';
import { BANDS } from '../config/bands';
import { hasBands, openBands } from './Bands';
import { ConstellationShow } from './shows/ConstellationShow';
import { LightShow } from './shows/LightShow';
import { FallShow } from './shows/FallShow';
import { HrShow } from './shows/HrShow';
import { PlaqueShow } from './shows/PlaqueShow';
import { ShipShow } from './shows/ShipShow';
import { ShowStage, type Show, type ShowHost } from './shows/ShowStage';
import { Measure, type End } from './measure';
import { distanceError, sheetHtml, sheetOf, type Subject } from './science';
import { sizeChoice, sizeNoteOf } from './sizeChoice';
import { sizeMode } from '../core/sizeMode';
import type { SearchItem } from './Search';
import { ScalePathBar } from './ScalePathBar';
import type { Level } from './scalePath';
import { science } from '../core/Science';
import { StarSystem, type SystemMember } from '../galaxy/objects/StarSystem';
import { tx, locale } from '../i18n/core.ts';
import { SUN_TURN_MYR } from '../galaxy/sunOrbit';
import { starClass, type UnnamedStars } from '../galaxy/NearStars';
import { bvToKelvin } from '../surface/astro';
import { blackbodyLinear } from '../utils/color';
import { PLACE_SWATCH } from './UniverseMenu';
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
  if (ly >= 1e9) return tx`${(ly / 1e9).toLocaleString(locale, { maximumFractionDigits: 1 })} milyar ışık yılı`;
  if (ly >= 1e6) return tx`${(ly / 1e6).toLocaleString(locale, { maximumFractionDigits: ly < 1e7 ? 2 : 0 })} milyon ışık yılı`;
  return `${(ly / 1000).toLocaleString(locale, { maximumFractionDigits: ly < 10_000 ? 1 : 0 })} ${g.thousandLightYears}`;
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
/** Hand-made nebulae by what made them; the rest of the dying stars' are planetary nebulae. */
const SNR = ['crab', 'casa', 'veil', 'tycho', 'keplersnr'];
const WIND = ['etacar', 'crescent'];
const GLOBULAR = new Set(DEEP_SKY.filter((d) => d.kind === 'cluster' && d.globular).map((d) => d.id));
/** Hand-made stars a catalogue star may be the same as. */
const STARS = new Set(DEEP_SKY.filter((d) => ['giant', 'variable', 'runaway', 'dwarf', 'system'].includes(d.category)).map((d) => d.id));
/** Hand-made giants that are not supergiants. */
const ORANGE = ['aldebaran', 'arcturus'];

/** Dots of the menu's rows: a star in its own colour, the rest in their catalogue's colour on the map. */
const css = (c: readonly number[]) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;
const starSwatch = (kelvin: number) => `#${blackbodyLinear(kelvin).getHexString()}`;
const SWATCHES = new Map<string, string>([
  ...DEEP_SKY.map((d): [string, string] => {
    const star = d.kind === 'system' ? d.stars.find((s) => !s.blackHole && !s.pulsar) : undefined;
    if (star && d.category !== 'blackhole' && d.category !== 'pulsar') return [d.id, starSwatch(star.tempK)];
    const kind: CatalogKind =
      d.category === 'blackhole' ? 'holes'
      : d.category === 'pulsar' ? 'pulsars'
      : d.category === 'cluster' ? (GLOBULAR.has(d.id) ? 'globulars' : 'open')
      : d.category === 'nebula' ? (SNR.includes(d.id) ? 'remnants' : 'planetaries')
      : d.category === 'birth' ? 'hii'
      : 'systems';
    return [d.id, css(CATALOGS[kind].color)];
  }),
]);
/** Right ascension and declination, short: "12h34m +56°". */
const skyPlace = ({ ra, dec }: { ra: number; dec: number }) => {
  const m = Math.floor((((ra % 360) + 360) % 360) * 4);
  const d = Math.floor(Math.abs(dec) * 60);
  const two = (x: number) => String(x).padStart(2, '0');
  return `${two(Math.floor(m / 60))}h${two(m % 60)}m ${dec < 0 ? '−' : '+'}${two(Math.floor(d / 60))}°${two(d % 60)}′`;
};
const swatchOf = (id: string) => SWATCHES.get(id) ?? (id === 'sgr-a' || id === 'sstars' || id.endsWith('-hole') ? css(CATALOGS.holes.color) : PLACE_SWATCH.wall);

/** A distance for the narrow column of a list. */
const shortLy = (pc: number) => lightYears(pc).replace(/ ışık yılı$/, tx(' ıy')).replace(/ light[- ]years?$/, tx(' ıy'));

/** Other names a catalogue object answers to. */
const wordsOf = (e: CatalogEntry) => [e.name, e.get<string>('alt'), e.get<string>('wise'), e.kind === 'planetaries' ? `PN G${e.get<string>('png')}` : '', e.kind === 'pulsars' ? `PSR ${e.name}` : ''].filter(Boolean).join(' ');

/** What in the picture is drawn, not observed. */
function noteFor(t: GalaxyTarget): string | undefined {
  const size = sizeNoteOf(PICTURES.get(t.id));
  const drawn = drawnNote(t);
  return drawn && size ? `${drawn} ${size}` : (drawn ?? size);
}

/** Into the three-wavelength view of a nebula (Bands.ts). */
function bandsButton(id: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'panel-actions';
  el.innerHTML = `<button type="button" class="pill">${icon('layers')}${tx('Üç dalga boyunda')}</button>`;
  el.firstElementChild!.addEventListener('click', () => openBands(id));
  return el;
}

const DEFS = new Map<string, DeepDef>(DEEP_SKY.map((d) => [d.id, d]));
const PICTURES = new Map(DEEP_SKY.filter((d) => d.kind === 'nebula').map((d) => [d.id, d]));

function drawnNote(t: GalaxyTarget): string | undefined {
  if (t.kind === 'nebula' && !t.id.startsWith('cat-')) return tx('Ortadaki görüntü teleskop fotoğrafı. Çevresinde süren gaz, toz ve yıldızlar fotoğrafın renkleriyle modellendi.');
  if (t.id === 'fermibubbles') return tx('Gama ışınları gözle görülmez: rengi temsilî, biçimi ve boyu ölçülmüş.');
  return undefined;
}

export class GalaxyHud {
  private readonly labels: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly card: HTMLElement;
  private readonly credit: HTMLElement;
  private readonly menu: DrillMenu;
  /** "Katmanlar", shown on the top line in this view. */
  readonly layers: PopButton;
  /** Opens the search box (set by the app). */
  openSearch: () => void = () => {};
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
  private lastFrame = 0;
  private systems: StarSystem[];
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
    private readonly engine: Engine,
    private readonly view: GalaxyView,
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
      if (!d || !view.active || document.body.classList.contains('lesson-live')) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 500) return;
      const c = view.catalog.pick(view.camera, e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (c) return this.goCatalog(c);
      if (!view.nearStars.on) return;
      const i = view.nearStars.pick(view.camera, e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (i >= 0) this.goNearStar(i);
    });

    // The name of the catalogue point under the pointer.
    this.tip.className = 'galaxy-tip';
    this.tip.hidden = true;
    let seen = 0;
    engine.canvas.addEventListener('pointermove', (e) => {
      if (!view.active || e.buttons || e.pointerType === 'touch' || performance.now() - seen < 40) return;
      seen = performance.now();
      const c = view.catalog.pick(view.camera, e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      this.tip.hidden = !c;
      engine.canvas.style.cursor = c ? 'pointer' : '';
      if (!c) return;
      this.tip.textContent = c.title;
      const small = document.createElement('small');
      small.textContent = `${entryNote(c)} · ${shortLy(c.distPc)}`;
      this.tip.append(small);
      const x = Math.min(e.clientX + 14, window.innerWidth - this.tip.offsetWidth - 8);
      this.tip.style.transform = `translate(${x}px, ${e.clientY + 14}px)`;
    });
    engine.canvas.addEventListener('pointerleave', () => (this.tip.hidden = true));

    this.bar = document.createElement('div');
    this.bar.className = 'galaxy-bar cluster';
    this.bar.setAttribute('role', 'group');
    this.bar.setAttribute('aria-label', g.title);
    // Each phrase is translated on its own (one key for the whole bar broke at every new button).
    this.bar.innerHTML = `
      <div class="gb-left">
        <button type="button" class="btn-icon" data-pause aria-label="${g.pause}" title="${tx`${g.pause} (Boşluk)`}">${icon('pause')}</button>
        <button type="button" class="galaxy-speed" data-speed title="${g.speed}"></button>
      </div>
      <p class="galaxy-readout" aria-live="off"></p>
      <div class="gb-right">
        <button type="button" class="btn-icon" data-overview aria-label="${g.overview}" title="${g.overview} (H)">${icon('home')}</button>
      </div>`;
    const T = strings().tools;
    this.layers = layersPop(
      'lay-galaxy',
      [
        layerRow('data-labels', T.labels, 'E'),
        layerRow('data-orbits', T.orbits, 'Y', { title: tx('Yıldız sistemlerindeki gezegen yörüngeleri') }),
        layerRow('data-near', tx('Komşu yıldızlar'), 'N', { title: tx('Komşu yıldızlar: Gaia ve Hipparcos, 3B') }),
        layerRow('data-catalog', tx('Katalog cisimleri'), 'C', { title: tx('Katalogdaki 15.000 cisim, haritada birer nokta') }),
        layerRow('data-structs', tx('Büyük yapılar'), 'V', { title: tx('Yapıları haritada göster') }),
        layerRow('data-arms', tx('Sarmal kollar'), 'L'),
        layerRow('data-hz', T.habitable, 'B'),
        layerRow('data-sunpath', tx("Güneş'in yolu"), 'G', { title: tx("Güneş'in galaksideki yolu: zaman milyon yıllarla akar") }),
      ].join(''),
    );
    const lay = <E extends HTMLElement = HTMLButtonElement>(q: string) => this.layers.pop.querySelector(q) as E;
    this.readout = this.bar.querySelector('.galaxy-readout') as HTMLElement;
    (this.bar.querySelector('[data-overview]') as HTMLElement).addEventListener('click', () => void view.overview());
    const pauseBtn = this.bar.querySelector('[data-pause]') as HTMLButtonElement;
    const speedBtn = this.bar.querySelector('[data-speed]') as HTMLButtonElement;
    pauseBtn.addEventListener('click', () => (view.deepPaused = !view.deepPaused));
    speedBtn.addEventListener('click', () => view.cycleDeepSpeed());
    const syncTime = () => {
      pauseBtn.innerHTML = icon(view.deepPaused ? 'play' : 'pause');
      pauseBtn.setAttribute('aria-label', view.deepPaused ? g.play : g.pause);
      pauseBtn.title = tx`${view.deepPaused ? g.play : g.pause} (Boşluk)`;
      pauseBtn.setAttribute('aria-pressed', String(view.deepPaused));
      speedBtn.textContent = view.deepSpeed ? tx`Hızlı ${view.deepSpeed}×` : strings().time.realtime;
      speedBtn.title = view.deepSpeed ? g.speed : tx('Gerçek zaman: her şey şu an bulunduğu yerde. Hızlandırmak için bas.');
    };
    view.onTimeChange(syncTime);
    syncTime();
    const sunBtn = lay('[data-sunpath]');
    sunBtn.addEventListener('click', () => view.setSunPath(!view.sunPath));
    view.onTimeChange(() => sunBtn.setAttribute('aria-pressed', String(view.sunPath)));
    lay('[data-near]').addEventListener('click', () => this.toggleNear());
    const hzBtn = lay('[data-hz]');
    const armsBtn = lay('[data-arms]');
    const syncArms = () => armsBtn.setAttribute('aria-pressed', String(science.spiralArms));
    armsBtn.addEventListener('click', () => {
      science.spiralArms = !science.spiralArms;
      if (science.spiralArms) this.showCard(tx('Sarmal kollar'), undefined, undefined, strings().tools.armsNotice);
    });
    science.onChange(syncArms);
    syncArms();
    const syncHz = () => hzBtn.setAttribute('aria-pressed', String(science.habitableZones));
    hzBtn.addEventListener('click', () => {
      science.habitableZones = !science.habitableZones;
      if (science.habitableZones) this.showCard(strings().tools.habitable, undefined, undefined, strings().tools.habitableNotice);
    });
    science.onChange(syncHz);
    syncHz();


    // Layers and camera mode, shared with the solar toolbar's state.
    this.layerBtns = {
      labels: lay('[data-labels]'),
      orbits: lay('[data-orbits]'),
    };
    this.layerBtns.labels.setAttribute('aria-pressed', 'true');
    this.layerBtns.orbits.setAttribute('aria-pressed', 'true');
    this.layerBtns.labels.addEventListener('click', () => this.setLabels(!this.labelsOn));
    this.layerBtns.orbits.addEventListener('click', () => this.setOrbits(!this.orbitsOn));
    const rig = engine.rig;
    this.bar.querySelector('.gb-right')?.prepend(viewPop(sizeChoice(), cameraChoice(rig)));
    sizeMode.onChange(() => {
      if (this.card.dataset.open === 'true') this.recard?.();
    });

    // Star-system navigation bar (filled when the camera is inside one).
    this.systems = view.deep.objects.filter((o): o is StarSystem => o instanceof StarSystem);
    this.sysNav = document.createElement('nav');
    this.sysNav.className = 'nav galaxy-system';
    this.sysNav.setAttribute('aria-label', strings().nav.label);
    this.sysNav.dataset.open = 'false';
    this.sysIndicator = document.createElement('span');
    this.sysIndicator.className = 'nav-indicator';
    this.sysIndicator.setAttribute('aria-hidden', 'true');

    // The left menu: what is in the Milky Way, each list from near to far. What lies beyond it is
    // listed on the universe map (closeups.ts).
    const byId = new Map(view.targets.map((t) => [t.id, t]));
    // Distance from the Sun (pc): the card's figure, or where the target sits.
    const distOf = (id: string) => {
      const t = byId.get(id);
      return t ? (t.distPc ?? t.position.length()) : 0;
    };
    type Item = { id: string; name: string; type?: string };
    const rowsOf = (list: Item[]): DrillRow[] =>
      list
        .filter((r) => byId.has(r.id))
        .sort((x, y) => distOf(x.id) - distOf(y.id))
        .map((r) => {
          const t = byId.get(r.id)!;
          const type = r.type ?? t.facts?.type ?? t.fact ?? '';
          return { id: r.id, name: r.name, meta: shortLy(distOf(r.id)), title: type, swatch: swatchOf(r.id), run: () => this.go(t) };
        });
    // The Magellanic Clouds are beyond the Galaxy's disc (~50 kpc).
    const inGalaxy = (d: { distPc: number }) => d.distPc < 30_000;
    const deep = (cat: Category): Item[] => DEEP_SKY.filter((d) => d.category === cat && inGalaxy(d)).map((d) => ({ id: d.id, name: d.short }));
    const holes = deep('blackhole');
    holes.unshift({ id: 'sgr-a', name: 'Sgr A*' }, { id: 'sstars', name: tx('Sgr A* ve S yıldızları'), type: tx('Kara deliğin çevresinde dolanan yıldızlar') });
    // Under every sub-heading the famous ones and the record holders; all of its kind behind its button.
    const row = (e: CatalogEntry, tag?: string): DrillRow => ({ id: e.twin ?? e.id, name: e.title, meta: shortLy(e.distPc), title: entryNote(e), tag, swatch: css(CATALOGS[e.kind].color), words: wordsOf(e), run: () => this.goCatalog(e) });
    const page = (kind: CatalogKind): DrillPage => ({
      id: kind,
      title: CATALOGS[kind].title,
      count: CATALOGS[kind].count,
      source: CATALOGS[kind].source,
      rows: async () => {
        const list = await catalog(kind);
        const [known, coded] = partTitles(kind);
        return [
          { title: known, rows: list.filter(isKnown).map((e) => row(e)) },
          { title: coded, rows: list.filter((e) => !isKnown(e)).map((e) => row(e)) },
        ];
      },
    });
    const group = (title: string | undefined, list: Item[], kind?: CatalogKind): (() => DrillGroup) => {
      const rows = rowsOf(list);
      return () => {
        const all = kind && catalogNow(kind);
        if (!all) return { title, rows, page: kind && page(kind) };
        const best = records(kind, all);
        const has = new Set(rows.map((r) => r.id));
        return {
          title,
          rows: [
            ...rows.map((r) => {
              const won = best.find((x) => x.e.twin === r.id);
              return won ? { ...r, tag: won.tag } : r;
            }),
            ...best.filter((x) => !x.e.twin || !has.has(x.e.twin)).map((x) => row(x.e, x.tag)),
          ],
          page: page(kind),
        };
      };
    };
    const section = (id: string, title: string, hint: string, groups: (() => DrillGroup)[], live?: () => DrillGroup[], kinds: CatalogKind[] = [], count?: number): DrillItem => {
      const fixed = groups.map((x) => x());
      return {
        id,
        title,
        hint,
        has: (x) => fixed.some((n) => n.rows.some((r) => r.id === x)) || kinds.some((k) => x.startsWith(`cat-${k}-`)),
        count: count ?? fixed.reduce((n, x) => n + x.rows.length, 0),
        onPage: (p) => void view.catalog.show(kinds.find((k) => k === p) ?? null).catch(() => undefined),
        live: !!kinds.length || !!live,
        fill: () => {
          const wait = kinds.filter((k) => !catalogNow(k));
          // The record holders come with the catalogues: written in when they are here.
          if (wait.length && this.menu?.section === id) void Promise.all(wait.map((k) => catalog(k))).then(() => this.menu.refresh(id), () => undefined);
          return [...(live?.() ?? []), ...groups.map((x) => x())];
        },
      };
    };
    this.shows.push(...this.makeShows());
    this.hr = new HrShow(engine, view, (text) => this.showCard(tx('Yıldızlar diziliyor'), undefined, undefined, text));
    this.hr.attach((id) => this.menu.setCurrent(id ?? this.selected));
    this.falls = new FallShow(engine, view, (text) => this.showCard(tx('Kara deliğe düşüş'), undefined, undefined, text));
    this.falls.attach((id) => this.menu.setCurrent(id ?? this.selected));
    const items: DrillItem[] = [
      section('nebulae', tx('Bulutsular'), tx('Yıldızların doğduğu bulutlar ve ölen yıldızların bıraktıkları'), [
        group(tx('Yıldız doğum bölgeleri'), deep('birth'), 'hii'),
        group(tx('Süpernova kalıntıları'), deep('nebula').filter((d) => SNR.includes(d.id)), 'remnants'),
        group(tx('Gezegenimsi bulutsular'), deep('nebula').filter((d) => !SNR.includes(d.id) && !WIND.includes(d.id)), 'planetaries'),
        group(tx('Dev yıldızların püskürttüğü bulutlar'), deep('nebula').filter((d) => WIND.includes(d.id))),
      ], undefined, ['hii', 'remnants', 'planetaries']),
      section(
        'stars',
        tx('Yıldızlar'),
        tx('Güneş’in komşuları, devler, değişen ve kaçak yıldızlar, cüceler'),
        [],
        () => this.starGroups((c) => rowsOf(deep(c))),
        [],
        (['giant', 'variable', 'runaway', 'dwarf'] as const).reduce((n, c) => n + deep(c).length, 0),
      ),
      section('clusters', tx('Yıldız kümeleri'), tx('Birlikte doğmuş binlerce yıldız'), [
        group(tx('Küresel kümeler'), deep('cluster').filter((d) => GLOBULAR.has(d.id)), 'globulars'),
        group(tx('Açık kümeler'), deep('cluster').filter((d) => !GLOBULAR.has(d.id)), 'open'),
      ], undefined, ['globulars', 'open']),
      section('systems', tx('Gezegen sistemleri'), tx('Yakın yıldızlar ve gezegenleri'), [group(undefined, deep('system'), 'systems')], undefined, ['systems']),
      section('holes', tx('Kara delikler ve nötron yıldızları'), tx('Çökmüş yıldız kalıntıları'), [group(tx('Kara delikler'), holes, 'holes'), group(tx('Nötron yıldızları'), deep('pulsar'), 'pulsars')], undefined, ['holes', 'pulsars']),
      section('structures', tx('Büyük yapılar'), tx('Kabarcıklar, dalgalar ve galaksiyi saran akıntılar'), [group(undefined, view.structures.defs.map((d) => ({ id: d.id, name: d.short })))]),
      {
        id: 'bands',
        title: tx('Dalga boyları'),
        hint: tx('Aynı bulutsu görünür ışıkta, kızılötesinde ve X-ışınında yan yana'),
        count: BANDS.length,
        fill: () => [{ rows: BANDS.map((b) => ({ id: `band-${b.id}`, name: b.name, swatch: swatchOf(b.id), tag: b.shown.map((s) => s.telescope).join(' · '), words: 'x-ray infrared visible x-ışını kızılötesi görünür dalga boyu', run: () => openBands(b.id) })) }],
      },
      'gap',
      ...this.shows.map((s) => s.section),
      this.hr.section,
      this.falls.section,
      'gap',
      { kind: 'action', id: 'about', title: g.aboutMilkyWay, run: () => this.showCard(g.title, MILKY_WAY_FACTS, undefined, null) },
    ];
    this.menu = new DrillMenu(tx('Samanyolu'), items);
    this.searchItems = () => {
      const out: SearchItem[] = [];
      // A hand-made object also answers to its catalogue names.
      const twinWords = (id: string) => CATALOG_KINDS.flatMap((k) => (catalogNow(k) ?? []).filter((e) => e.twin === id).map(wordsOf)).join(' ');
      const seen = new Set<string>();
      for (const it of items) {
        if (it === 'gap' || it.kind === 'action') continue;
        for (const x of it.fill())
          for (const r of x.rows) {
            const key = r.id ?? r.name;
            if (seen.has(key) || key.startsWith('cat-')) continue;
            seen.add(key);
            out.push({ id: key, name: r.name, group: x.title ?? it.title, meta: r.meta, words: `${key} ${r.title ?? ''} ${byId.get(key)?.name ?? ''} ${it.title} ${twinWords(key)}`, go: r.run });
          }
      }
      // Listed on the universe map: found here too, and taken there.
      for (const d of [...EXTRAGALACTIC, ...DEEP_SKY]) {
        const map = mapIdOf(d.id);
        if (map) out.push({ id: map, name: d.name, group: tx('Evren haritasında'), meta: lightYears(d.distPc), words: `${d.short} ${d.facts.type}`, go: () => this.showOnMap(map) });
      }
      // The catalogues, once here: only for what is typed (nobody reads a list of 15 000).
      for (const kind of CATALOG_KINDS) {
        const list = catalogNow(kind);
        if (!list) continue;
        let part = this.found.get(kind);
        if (!part) {
          part = list.filter((e) => !e.twin).map((e) => ({ id: e.id, name: e.title, group: CATALOGS[kind].title, meta: shortLy(e.distPc), words: wordsOf(e), quiet: true, go: () => this.goCatalog(e) }));
          this.found.set(kind, part);
        }
        out.push(...part);
      }
      for (const s of this.shows) out.push(...s.searchItems());
      out.push(...this.hr.searchItems(), ...this.falls.searchItems());
      const ns = view.nearStars;
      if (ns.loaded) {
        this.foundStars ??= this.starRows(ns.named()).map((r) => ({ id: `star-${r.name}`, name: r.name, group: tx('Yıldızlar'), meta: r.meta, words: `${r.title ?? ''} ${r.words ?? ''}`, quiet: true, go: r.run }));
        out.push(...this.foundStars);
      }
      return out;
    };
    const catBtn = lay('[data-catalog]');
    this.toggleCatalog = () => {
      const on = !view.catalog.on;
      catBtn.setAttribute('aria-pressed', String(on));
      catBtn.setAttribute('aria-busy', String(on));
      void view.catalog.setOn(on).catch(() => undefined).then(() => catBtn.setAttribute('aria-busy', 'false'));
    };
    catBtn.addEventListener('click', () => this.toggleCatalog());
    const structBtn = lay('[data-structs]');
    const syncStructs = () => structBtn.setAttribute('aria-pressed', String(view.structures.on));
    syncStructs();
    this.toggleStructs = () => {
      view.structures.on = !view.structures.on;
      syncStructs();
    };
    structBtn.addEventListener('click', () => this.toggleStructs());
    // A structure pointed at (or reached with the keyboard) in the list or on the map lights up.
    const isStruct = new Set<string>(view.structures.defs.map((d) => d.id));
    const light = (e: Event) => {
      const at = (e.target as HTMLElement).closest?.<HTMLElement>('.dm-row, [data-struct]');
      const k = at?.dataset.struct ?? at?.dataset.id ?? null;
      view.structures.hover = k && isStruct.has(k) ? k : null;
    };
    for (const el of [this.menu.el, this.labels]) {
      el.addEventListener('pointerover', light);
      el.addEventListener('focusin', light);
      el.addEventListener('pointerleave', () => (view.structures.hover = null));
      el.addEventListener('focusout', () => (view.structures.hover = null));
    }
    // The neighbourhood layer (N): says so while its stars load.
    const nearBtn = lay('[data-near]');
    const nearTitle = nearBtn.title;
    const syncNear = (loading = false) => {
      nearBtn.setAttribute('aria-busy', String(loading));
      nearBtn.title = loading ? tx('Komşu yıldızlar yükleniyor…') : nearTitle;
    };
    this.toggleNear = () => {
      const on = !view.nearStars.on;
      nearBtn.setAttribute('aria-pressed', String(on));
      if (!on && this.selected?.startsWith('near-star-')) this.closeCard();
      syncNear(on && !view.nearStars.count);
      void view.nearStars.setOn(on).then(() => {
        syncNear();
        this.menu.refresh('stars');
      });
    };
    // Random star (R, or its row under "Yıldızlar"): turns the layer on if needed, then flies to a
    // different star each press.
    let waiting = false;
    this.randomStar = () => {
      if (waiting) return;
      const go = () => {
        const i = view.nearStars.random((k) => !!view.nearBodies.curatedAt(k));
        if (i >= 0) this.goNearStar(i);
      };
      if (view.nearStars.on && view.nearStars.loaded) return go();
      waiting = true;
      if (!view.nearStars.on) this.toggleNear();
      void view.nearStars.setOn(true).then(() => {
        waiting = false;
        go();
      });
    };

    this.card = document.createElement('div');
    this.card.className = 'galaxy-card';
    this.card.setAttribute('role', 'status');
    this.card.dataset.open = 'false';
    this.measure = new Measure({ camera: view.camera, card: this.card, unit: 'pc', eyeName: tx('Güneş’ten'), active: () => view.active });

    this.credit = document.createElement('p');
    this.credit.className = 'galaxy-credit';
    this.credit.textContent = g.credit;

    // Readout on the top line; time, the scales, the view and home in the bottom band.
    const top = document.createElement('div');
    top.className = 'gx-top';
    const rule = document.createElement('span');
    rule.className = 'hud-rule';
    rule.setAttribute('aria-hidden', 'true');
    top.append(this.readout, rule);
    const path = new ScalePathBar((level) => onPath?.(level));
    path.set('milkyWay');
    this.bar.querySelector('.gb-left')?.after(path.el);

    const root = document.createElement('div');
    root.className = 'galaxy-hud';
    this.sizeNote.className = 'size-note';
    this.sizeNote.hidden = true;
    this.credit.prepend(this.sizeNote);
    const left = document.createElement('div');
    left.className = 'ux-left gx-left';
    left.append(this.menu.el);
    root.append(left, this.sysNav, this.bar, top, this.card, this.credit);
    document.body.append(this.labels, root, this.tip);

    window.addEventListener('keydown', (e) => {
      if (!view.active || isTypingOrChord(e)) return;
      if (e.key === 'Escape') {
        if (this.endShow()) return;
        if (this.card.dataset.open === 'true') this.closeCard();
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
      else if (e.code === 'KeyC') this.toggleCatalog();
      else if (e.code === 'KeyD') this.hr.toggle();
      else if (e.code === 'KeyQ') this.falls.toggle();
      else if (e.code === 'KeyR') this.randomStar();
      else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        view.deepPaused = !view.deepPaused;
      }
      else if (e.code === 'KeyK') {
        e.preventDefault();
        this.openSearch();
      }
    });
    view.onActiveChange((on) => {
      if (!on) {
        this.endShow(false);
        if (this.shows.some((s) => s.section.id === this.menu.section)) this.menu.back();
        this.closeCard();
        this.tip.hidden = true;
        for (const it of this.items) this.setVisible(it, false);
        this.setSystem(null);
      }
    });
    engine.addLate({ update: () => this.update() }, 30);
  }

  private readonly tip = document.createElement('div');

  // ---- Its own scenes (shows) ------------------------------------------------------------

  private readonly shows: Show[] = [];
  /** The Hertzsprung–Russell scene, a page of its own. */
  private hr!: HrShow;
  /** The fall into a black hole, likewise. */
  private falls!: FallShow;
  private stage!: ShowStage;

  private makeShows(): Show[] {
    this.stage = new ShowStage(this.view);
    const host: ShowHost = {
      view: this.view,
      engine: this.engine,
      stage: this.stage,
      card: (html, act) => this.showOwn(html, act),
      mark: (id) => this.menu.setCurrent(id),
      openList: (id) => this.menu.go(id),
      leave: () => void this.endShow(),
      refresh: (id) => this.menu.refresh(id),
      go: (id) => void this.goId(id),
      visitStar: (at, vmag, planets) => void this.visitStar(at, vmag, planets),
      visitPulsar: (name) => void catalog('pulsars').then((l) => l.find((e) => e.name === name)).then((e) => e && this.goCatalog(e), () => undefined),
    };
    return [new ConstellationShow(host), new LightShow(host), new PlaqueShow(host), new ShipShow(host)];
  }

  /** A show's card: its own content in the card of this view. */
  private showOwn(html: string, act: (what: string, el: HTMLElement) => void): HTMLElement {
    this.closeCard();
    this.recard = null;
    const el = document.createElement('div');
    el.className = 'show-card';
    el.innerHTML = `${html}<button type="button" class="btn-icon show-close" data-card-close aria-label="${strings().galaxy.closeCard}">${icon('close')}</button>`;
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (b?.hasAttribute('data-card-close')) this.endShow();
      else if (b?.dataset.act) act(b.dataset.act, b);
    });
    el.addEventListener('input', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (i) act(i.dataset.act!, i);
    });
    this.card.replaceChildren(el);
    this.card.scrollTop = 0;
    this.card.dataset.open = 'true';
    return el;
  }

  /** Out of the scene that is on; its list stays open. */
  private endShow(back = true): boolean {
    if (!this.stage.current) return false;
    this.stage.end(back);
    this.closeCard();
    return true;
  }
  private toggleCatalog: () => void = () => {};
  /** Search entries of the catalogues that are here. */
  private readonly found = new Map<CatalogKind, SearchItem[]>();
  private foundStars: SearchItem[] | null = null;

  /** The catalogues the search box still waits for (null: all are here). */
  searchMore(): Promise<unknown> | null {
    const left = CATALOG_KINDS.filter((k) => !catalogNow(k));
    const ns = this.view.nearStars;
    return left.length || !ns.loaded ? Promise.allSettled([...left.map((k) => catalog(k)), ns.ready()]) : null;
  }

  /** Catalogue objects built so far, the last few: the one flown from stays until the next has been reached. */
  private readonly built: { id: string; key: string }[] = [];

  /** Card and flight for a catalogue object; one with a hand-made counterpart goes there. */
  private goCatalog(e: CatalogEntry): void {
    this.tip.hidden = true;
    const view = this.view;
    const twin = e.twin ? view.targets.find((t) => t.id === e.twin) : undefined;
    if (twin) return this.go(twin);
    if (!this.built.some((b) => b.id === e.id)) {
      const key = this.built.length < 3 ? `cat-${this.built.length}` : this.built[0].key;
      if (this.built.length >= 3) this.drop(this.built.shift()!.key);
      const def = entryDef(e);
      const o = view.deep.setExtra(key, def);
      if (!o) return;
      this.drawn.set(e.id, { def, source: CATALOGS[e.kind].source });
      this.built.push({ id: e.id, key });
      for (const t of o.targets) {
        // Filled in by the object's first update; a flight may need it now.
        if (t.position.lengthSq() === 0) t.position.copy(e.position);
        view.targets.push(t);
        this.addItem(t);
      }
      if (o instanceof StarSystem) {
        o.showOrbits = this.orbitsOn;
        this.systems.push(o);
      }
      this.syncGuests();
    }
    const t = view.targets.find((x) => x.id === e.id);
    if (t) this.go(t);
  }

  private drop(key: string): void {
    const view = this.view;
    const o = view.deep.extraAt(key);
    if (!o) return;
    const gone = new Set<GalaxyTarget>(o.targets);
    for (let i = view.targets.length - 1; i >= 0; i--) if (gone.has(view.targets[i])) view.targets.splice(i, 1);
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (!gone.has(this.items[i].t)) continue;
      this.items[i].el.remove();
      this.items.splice(i, 1);
    }
    if (this.system === (o as unknown)) this.setSystem(null);
    this.systems = this.systems.filter((s) => s !== (o as unknown));
    view.deep.setExtra(key, null);
  }

  /** A near star that is one of these is not drawn a second time. */
  private syncGuests(): void {
    const at = this.built.map((b) => this.view.targets.find((t) => t.id === b.id)?.position);
    this.view.nearBodies.guests = at.filter((p) => !!p);
  }

  private addItem(t: GalaxyTarget): void {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'label';
    b.tabIndex = -1;
    b.dataset.kind = t.kind;
    b.textContent = t.name;
    b.addEventListener('click', () => this.go(t));
    this.labels.appendChild(b);
    this.items.push({ t, el: b, w: t.name.length * CHAR_PX + 22, visible: false, x: 0, y: 0 });
  }

  private toggleStructs: () => void = () => {};
  private toggleNear: () => void = () => {};
  private randomStar: () => void = () => {};

  /** Take a thing that is on the universe map there (set by main). */
  showOnMap: (mapId: string) => void = () => {};

  /** What the search box finds here. */
  searchItems: () => SearchItem[] = () => [];

  private nearLists: DrillGroup[] | null = null;

  /** Rows for stars of the near-star catalogues. */
  private starRows(idx: readonly number[], more: (i: number) => Partial<DrillRow> = () => ({})): DrillRow[] {
    const ns = this.view.nearStars;
    return idx.map((i) => {
      const st = ns.star(i);
      const kind = starKind(st);
      // One without a name in the catalogue is told from the others by its place on the sky.
      const name = starTitle(st) === kind ? `${st.gaia ? 'Gaia' : 'HYG'} ${skyPlace(ns.equatorial(i))}` : starTitle(st);
      const made = this.madeStar(i);
      return {
        id: made?.id,
        name,
        meta: shortLy(st.distPc),
        words: `${st.names?.designation ?? ''} ${st.names?.hip ? `HIP ${st.names.hip}` : ''}`,
        title: kind,
        swatch: starSwatch(bvToKelvin(ns.bvOf(i))),
        ...more(i),
        run: () => (made ? this.go(made) : void ns.setOn(true).then(() => this.goNearStar(i))),
      };
    });
  }

  /** The hand-made destination for a bright star, if it has one (told by its place on the sky: distances differ). */
  private madeStar(i: number): GalaxyTarget | undefined {
    const ns = this.view.nearStars;
    if (ns.vmagOf(i) > 6) return undefined;
    const dir = ns.star(i).position.clone().normalize();
    return this.view.targets.find((t) => STARS.has(t.id) && t.position.dot(dir) > t.position.length() * 0.9999998);
  }

  /**
   * The stars by type: the hand-made ones, the best known and the record holders of the type, and every
   * star of it that has a name or a catalogue number behind the heading's button (the million without are left to
   * the map). `made`: rows of the hand-made destinations of a category.
   */
  private starGroups(made: (c: Category) => DrillRow[]): DrillGroup[] {
    const ns = this.view.nearStars;
    const random: DrillRow = { name: tx('Rastgele bir yıldıza git'), meta: 'R', title: tx('Rastgele bir komşu yıldıza uç (R)'), run: () => this.randomStar() };
    if (this.nearLists) return this.nearLists;
    const giants = made('giant');
    const orange = (r: DrillRow) => ORANGE.includes(r.id ?? '');
    const others: DrillGroup[] = [
      { title: tx('Değişen yıldızlar'), rows: made('variable') },
      { title: tx('Kaçak yıldızlar'), rows: made('runaway') },
    ];
    const unnamed = ns.unnamed;
    if (!unnamed) {
      void ns.sortUnnamed().then(() => this.menu.refresh('stars'));
      return [{ title: tx('Güneş’in komşuları'), rows: [random] }, { title: tx('Süperdevler'), rows: giants.filter((r) => !orange(r)) }, { title: tx('Dev yıldızlar'), rows: giants.filter(orange) }, ...others, { title: tx('Beyaz ve kahverengi cüceler'), rows: made('dwarf') }];
    }
    const classOf = (i: number) => starClass(ns.absMagOf(i), ns.bvOf(i), ns.spectOf(i));
    const own = (i: number) => !this.view.nearBodies.curatedAt(i) && !this.madeStar(i);
    const dist = (i: number) => ns.distOf(i);
    const named = ns.named().filter((i) => starTitle(ns.star(i)) !== starKind(ns.star(i)));
    const free = named.filter(own);
    /** The first `n` by `key`, a double star's two parts once (all of them: just in order). */
    const first = (list: readonly number[], n: number, key: (i: number) => number) => {
      const sorted = list.map((i) => [i, key(i)] as const).sort((x, y) => x[1] - y[1]).map(([i]) => i);
      if (n === list.length) return sorted;
      const names = new Set<string>();
      const out: number[] = [];
      for (const i of sorted) {
        if (out.length >= n) break;
        const name = starTitle(ns.star(i));
        if (names.has(name)) continue;
        names.add(name);
        out.push(i);
      }
      return out;
    };
    // Listed by brightness: that figure stands on the right, the distance in the tooltip.
    const mag = (i: number) => ({ meta: `${ns.vmagOf(i).toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ${tx('kadir')}`, title: `${starKind(ns.star(i))} · ${shortLy(ns.distOf(i))}` });
    const source = tx('Hipparcos (HYG), Gaia DR3');
    // The hundreds of thousands without a name: the nearest of them, and how many there are.
    const nameless = (l: UnnamedStars): DrillGroup => ({
      title: l.total > l.nearest.length
        ? tx`Katalogda adı olmayanlar: en yakın ${l.nearest.length.toLocaleString(locale)} / ${l.total.toLocaleString(locale)}`
        : tx('Katalogda adı olmayanlar'),
      rows: this.starRows(l.nearest),
    });
    const type = (id: string, title: string, is: (i: number) => boolean, front: DrillRow[] = [], more?: UnnamedStars): DrillGroup => {
      const all = named.filter(is);
      const mine = all.filter(own);
      // Known by a proper name: the brightest in our sky. Then the nearest of the type.
      const famous = first(mine.filter((i) => ns.star(i).names?.name), 6, (i) => ns.vmagOf(i));
      // The nearest dwarfs are in the list of neighbours above, or have planets and are listed with those.
      const near = id === 'st-super' || id === 'st-giant' ? first(mine, 1, dist) : [];
      const note = (i: number) => (near.includes(i) ? { tag: tx('en yakın') } : {});
      return {
        title,
        rows: [...front, ...this.starRows([...new Set([...famous, ...near])], note)],
        page: more || all.length > famous.length
          ? {
              id,
              title,
              count: all.length + (more?.nearest.length ?? 0),
              source,
              rows: async () => {
                const near = first(all, all.length, dist);
                const has = (i: number) => !!ns.star(i).names?.name;
                return [
                  { title: tx('Bilinen adlar'), rows: this.starRows(near.filter(has)) },
                  { title: tx('Yalnız katalog kodu olanlar'), rows: this.starRows(near.filter((i) => !has(i))) },
                  ...(more ? [nameless(more)] : []),
                ];
              },
            }
          : undefined,
      };
    };
    const is = (lum: string, m?: boolean) => (i: number) => {
      const c = classOf(i);
      if (c.lum !== lum) return false;
      // Odd entries of the catalogue: a "supergiant" or a "red dwarf" of the wrong brightness.
      if (lum === 'supergiant' && ns.absMagOf(i) > -2) return false;
      if (m && ns.absMagOf(i) < 7) return false;
      return m === undefined || (c.cls === 'M') === m;
    };
    this.nearLists = [
      { title: tx('Güneş’in komşuları'), rows: [random, ...this.starRows(first(free, 12, dist))], page: { id: 'st-near', title: tx('Güneş’in komşuları'), count: named.length + unnamed.all.nearest.length, source, rows: async () => [{ title: tx('Adı ya da katalog numarası olanlar'), rows: this.starRows(first(named, named.length, dist)) }, nameless(unnamed.all)] } },
      { title: tx('Dünya’dan en parlak görünenler'), rows: this.starRows(first(free, 12, (i) => ns.vmagOf(i)), mag), page: { id: 'st-bright', title: tx('Dünya’dan en parlak görünenler'), count: named.length, source, rows: async () => [{ rows: this.starRows(first(named, named.length, (i) => ns.vmagOf(i)), mag) }] } },
      type('st-super', tx('Süperdevler'), is('supergiant'), giants.filter((r) => !orange(r)), unnamed.supergiant),
      type('st-giant', tx('Dev yıldızlar'), is('giant'), giants.filter(orange), unnamed.giant),
      type('st-main', tx('Güneş benzeri ve sıcak yıldızlar'), is('dwarf', false), [], unnamed.main),
      type('st-red', tx('Kırmızı cüceler'), is('dwarf', true), [], unnamed.red),
      type('st-white', tx('Beyaz ve kahverengi cüceler'), is('white'), made('dwarf')),
      ...others,
    ];
    return this.nearLists;
  }

  /** A star of one of the scenes: its planetary system where the catalogue has one, else the star itself. */
  private async visitStar(at: Vector3, vmag: number, planets = 0): Promise<void> {
    const ns = this.view.nearStars;
    const d = at.length();
    if (planets) {
      // The scene's places are rounded to a hundredth of a parsec: close by that is a wide angle.
      const cos = Math.cos(0.0004 + 0.012 / d);
      const list = await catalog('systems').catch(() => []);
      const e = list.find((x) => x.position.dot(at) / (x.distPc * d) > cos && Math.abs(x.distPc / d - 1) < 0.1);
      if (e) return this.goCatalog(e);
    }
    await ns.setOn(true);
    const i = ns.at(at, vmag);
    if (i < 0) return;
    const made = this.madeStar(i);
    if (made) this.go(made);
    else this.goNearStar(i);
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
    this.drawn.set(t.id, { def: nb.def, source: tx('Gaia ve Hipparcos') });
    t.facts = nb.def.facts;
    t.distPc = nb.def.distPc;
    this.nearItem.t = t;
    this.nearItem.el.textContent = nb.name;
    this.nearItem.w = nb.name.length * CHAR_PX + 22;
    this.go(t);
  }

  /** The object whose card is open. */
  get selectedId(): string | null {
    return this.hr.currentId ?? this.falls.currentId ?? this.stage.current?.currentId ?? this.selected;
  }

  /** One of this view's own scenes, by the id a link has of it. */
  openShow(id: string): boolean {
    return this.shows.some((s) => s.open(id)) || this.hr.openId(id) || this.falls.openId(id);
  }

  /** Goes to a thing by its id, also one of a catalogue that is not here yet. */
  async goId(id: string): Promise<boolean> {
    if (this.openShow(id)) return true;
    const listed = /^cat-([a-z]+)-(\d+)$/.exec(id);
    if (listed && listed[1] in CATALOGS) {
      const e = (await catalog(listed[1] as CatalogKind).catch(() => [])).find((x) => x.id === id);
      if (e) this.goCatalog(e);
      return !!e;
    }
    const near = /^near-star-(\d+)/.exec(id);
    if (near) {
      if (!this.view.nearStars.on) this.toggleNear();
      await this.view.nearStars.setOn(true);
      const i = Number(near[1]);
      if (i < this.view.nearStars.count) this.goNearStar(i);
      return i < this.view.nearStars.count;
    }
    const t = this.items.find((x) => x.t.id === id)?.t;
    if (t && t.kind !== 'sun') this.go(t);
    return !!t;
  }

  private go(t: GalaxyTarget): void {
    if (this.measure.take(this.endOf(t))) return;
    this.endShow(false);
    // A neighbour galaxy of the backdrop: its own place is on the universe map.
    const map = mapIdOf(t.id);
    if (map) return this.showOnMap(map);
    void this.view.flyToTarget(t);
    if (t.kind === 'sun') return;
    this.selected = t.id;
    this.view.structures.picked = t.kind === 'structure' ? t.id : null;
    this.cardOf(t);
    for (const it of this.items) it.el.dataset.state = it.t.id === t.id ? 'selected' : '';
    this.syncSystemNav();
    this.menu.setCurrent(this.selected);
  }

  /** Draws the card again (the size mode changed); null while the card shows something else. */
  private recard: (() => void) | null = null;

  private cardOf(t: GalaxyTarget): void {
    const m = this.member(t.id);
    if (m) this.showCard(m.name, m.facts, undefined, null, undefined, t);
    else this.showCard(t.name, t.facts, t.distPc, t.fact, noteFor(t), t);
    this.recard = () => this.cardOf(t);
  }

  private readonly measure: Measure;
  /** Objects built from the catalogues: how they are drawn, and whose measurements they are. */
  private readonly drawn = new Map<string, { def: DeepDef; source: string }>();

  private endOf(t: GalaxyTarget): End {
    const at = (out: Vector3) => out.copy(t.position);
    return { id: t.id, name: t.kind === 'sun' ? tx('Güneş') : t.name, at, real: at, error: distanceError([t.id]) };
  }

  /** What the "Bilimsel" tab is about: the thing itself, or one body of a system. */
  private subjectOf(t: GalaxyTarget): Subject | null {
    if (t.kind === 'structure' || t.kind === 'arm') return null;
    if (t.id === 'sgr-a' || t.id === 'centre') return { ids: ['sgr-a'], ra: 266.4168, dec: -29.0078, distPc: R0_PC, hole: true, holeMass: SGR_A_MASS_SUN, source: 'GRAVITY 2019' };
    const cat = this.drawn.get(t.id);
    const whole = cat?.def ?? DEFS.get(t.id);
    if (whole) return { ids: [t.id], ra: whole.ra, dec: whole.dec, distPc: whole.distPc, def: whole, source: cat?.source };
    const sys = this.systems.find((s) => t.id.startsWith(`${s.def.id}-`));
    if (sys) {
      const def = sys.def;
      const part = t.id.slice(def.id.length + 1);
      const at = { ra: def.ra, dec: def.dec, distPc: def.distPc, def, source: this.drawn.get(def.id)?.source };
      if (part === 'hole') return { ...at, ids: [def.id], hole: true };
      if (part.startsWith('star-')) return { ...at, ids: [def.id], star: def.stars[Number(part.slice(5))] };
      const p = part.startsWith('planet-') && def.planets?.find((x) => x.name === part.slice(7));
      if (p) return { ids: [], planet: { def: p, host: def.stars[0], id: t.id } };
    }
    const host = [...DEFS.values()].find((d) => d.kind === 'cluster' && t.id === `${d.id}-hole`);
    return host ? { ids: [host.id], ra: host.ra, dec: host.dec, distPc: host.distPc, def: host, hole: true } : null;
  }

  private scienceOf(t: GalaxyTarget): string {
    const s = this.subjectOf(t);
    return sheetHtml(s ? sheetOf(s) : { rows: [], equations: [] });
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
  private showCard(name: string, facts: Facts | undefined, distPc: number | undefined, fallback: string | null, note?: string, of?: GalaxyTarget): void {
    this.recard = null;
    const g = strings().galaxy;
    const stats: [string, string][] = [];
    if (distPc !== undefined) stats.push([g.distance, lightYears(distPc)]);
    if (facts) stats.push(...facts.stats.map(([a, b]) => [a, b] as [string, string]));
    factsCard(this.card, {
      type: facts?.type,
      name,
      text: facts?.text ?? fallback ?? '',
      stats,
      dyk: facts?.didYouKnow ? [g.didYouKnow, facts.didYouKnow] : undefined,
      note,
      views: of && hasBands(of.id) ? bandsButton(of.id) : undefined,
      science: of && this.scienceOf(of),
      close: [g.closeCard, () => this.closeCard()],
    });
    this.measure.subject(of ? this.endOf(of) : null);
    this.card.dataset.open = 'true';
  }

  private closeCard(): void {
    this.measure.subject(null);
    this.selected = null;
    this.view.structures.picked = null;
    this.card.dataset.open = 'false';
    for (const it of this.items) it.el.dataset.state = '';
    this.syncSystemNav();
    this.menu.setCurrent(null);
  }

  private setVisible(it: (typeof this.items)[number], v: boolean): void {
    if (it.visible === v) return;
    it.visible = v;
    it.el.dataset.visible = String(v);
  }

  private update(): void {
    const view = this.view;
    this.measure.update();
    if (!view.active) return;
    const t = performance.now();
    this.stage.update(Math.min(0.1, (t - this.lastFrame) / 1000));
    this.lastFrame = t;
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
    // Destinations are named only round the place looked at: the selected one, or the middle of the view.
    // Over the whole disc with nothing selected none are, just the arms, the great structures and the Sun.
    const at = view.targets.find((t) => t.id === this.selected)?.position ?? view.focus;
    const reach = this.selected || zoom < 3000 ? MathUtils.clamp(zoom * 4, 50, 1500) : 0;
    const order = [...this.items].sort((a, b) => Number(b.t.id === this.selected) - Number(a.t.id === this.selected));
    for (const it of order) {
      const t = it.t;
      const d = view.camera.position.distanceTo(t.position);
      const near = (t.maxDistPc === undefined || d < t.maxDistPc) && !(t.category && t.position.distanceTo(at) > reach);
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
      this.credit.dataset.cardTall = String(this.card.dataset.open === 'true' && this.card.getBoundingClientRect().bottom > h - 230);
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
