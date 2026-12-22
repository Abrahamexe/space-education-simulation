import { MathUtils } from 'three';
import { labelFloor, labelWidth, onMenu } from './labelFloor';
import { strings } from '../i18n';
import { PC_PER_LY } from '../config/galaxy';
import { DEEP_SKY, MILKY_WAY_FACTS, type Category, type Facts } from '../config/deepsky';
import { EXTRAGALACTIC } from '../config/extragalactic';
import type { Engine } from '../core/Engine';
import type { GalaxyTarget, GalaxyView } from '../galaxy/GalaxyView';
import { icon } from './icons';
import { cameraChoice, isTypingOrChord, layersPop, viewPop } from './Toolbar';
import { layerRow, type PopButton } from './popButton';
import { DrillMenu, type DrillGroup, type DrillItem, type DrillRow } from './DrillMenu';
import { factsCard } from './cardTabs';
import type { SearchItem } from './Search';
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
      <div class="gb-left">
        <button type="button" class="btn-icon" data-pause aria-label="${g.pause}" title="${tx`${g.pause} (Boşluk)`}">${icon('pause')}</button>
        <button type="button" class="galaxy-speed" data-speed title="${g.speed}">1×</button>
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
      speedBtn.textContent = `${view.deepSpeed}×`;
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
    this.bar.querySelector('.gb-right')?.prepend(viewPop(cameraChoice(rig)));

    // Star-system navigation bar (filled when the camera is inside one).
    this.systems = view.deep.objects.filter((o): o is StarSystem => o instanceof StarSystem);
    this.sysNav = document.createElement('nav');
    this.sysNav.className = 'nav galaxy-system';
    this.sysNav.setAttribute('aria-label', strings().nav.label);
    this.sysNav.dataset.open = 'false';
    this.sysIndicator = document.createElement('span');
    this.sysIndicator.className = 'nav-indicator';
    this.sysIndicator.setAttribute('aria-hidden', 'true');

    // The left menu: what is in the Milky Way, then other galaxies; each list from near to far.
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
          return { id: r.id, name: r.name, meta: lightYears(distOf(r.id)).replace(/ ışık yılı$/, tx(' ıy')).replace(/ light years?$/, tx(' ıy')), title: type, note: type, run: () => this.go(t) };
        });
    // The Magellanic Clouds are beyond the Galaxy's disc (~50 kpc).
    const inGalaxy = (d: { distPc: number }) => d.distPc < 30_000;
    const deep = (cat: Category): Item[] => DEEP_SKY.filter((d) => d.category === cat && inGalaxy(d)).map((d) => ({ id: d.id, name: d.short }));
    const holes = deep('blackhole');
    holes.unshift({ id: 'sgr-a', name: 'Sgr A*' }, { id: 'sstars', name: tx('Sgr A* ve S yıldızları'), type: tx('Kara deliğin çevresinde dolanan yıldızlar') });
    const gal = (m: string): Item[] => EXTRAGALACTIC.filter((d) => d.category === 'galaxy' && (d.menu ?? 'galaxy') === m).map((d) => ({ id: d.id, name: d.short }));
    // A galaxy with no picture is reached as its black hole: listed once, with the galaxies.
    const smbh = EXTRAGALACTIC.filter((d) => d.hole && (d.image || d.category === 'blackhole')).map((d) => ({ id: d.image ? `${d.id}-hole` : d.id, name: d.hole!.short }));
    const group = (title: string, list: Item[]): DrillGroup => ({ title, rows: rowsOf(list) });
    const section = (id: string, title: string, hint: string, groups: DrillGroup[], live?: () => DrillGroup[]): DrillItem => ({
      id,
      title,
      hint,
      has: (x) => groups.some((n) => n.rows.some((r) => r.id === x)),
      count: groups.reduce((n, x) => n + x.rows.length, 0),
      fill: () => [...(live?.() ?? []), ...groups],
    });
    const outside = [
      group(tx('Macellan Bulutları’nda'), DEEP_SKY.filter((d) => !inGalaxy(d)).map((d) => ({ id: d.id, name: d.short }))),
      group(tx('Galaksiler'), gal('galaxy')),
      group(tx('Çarpışmalar ve tuhaf galaksiler'), gal('interacting')),
      group(tx('Galaksi kümeleri'), gal('cluster')),
      group(tx('Süper kütleli kara delikler'), smbh),
      group(tx('Kuasarlar ve rekor uzak cisimler'), gal('deep')),
    ];
    const items: DrillItem[] = [
      section('nebulae', tx('Bulutsular'), tx('Yıldızların doğduğu bulutlar ve ölen yıldızların bıraktıkları'), [
        group(tx('Yıldız doğum bölgeleri'), deep('birth')),
        group(tx('Ölen yıldızların bulutsuları'), deep('nebula')),
      ]),
      section(
        'stars',
        tx('Yıldızlar'),
        tx('Güneş’in komşuları, devler, değişen ve kaçak yıldızlar, cüceler'),
        [
          group(tx('Dev yıldızlar'), deep('giant')),
          group(tx('Değişen yıldızlar'), deep('variable')),
          group(tx('Kaçak yıldızlar'), deep('runaway')),
          group(tx('Beyaz ve kahverengi cüceler'), deep('dwarf')),
        ],
        () => this.nearGroups(),
      ),
      section('clusters', tx('Yıldız kümeleri'), tx('Birlikte doğmuş binlerce yıldız'), [{ rows: rowsOf(deep('cluster')) }]),
      section('systems', tx('Gezegen sistemleri'), tx('Yakın yıldızlar ve gezegenleri'), [{ rows: rowsOf(deep('system')) }]),
      section('holes', tx('Kara delikler ve nötron yıldızları'), tx('Çökmüş yıldız kalıntıları'), [group(tx('Kara delikler'), holes), group(tx('Nötron yıldızları'), deep('pulsar'))]),
      section('structures', tx('Büyük yapılar'), tx('Kabarcıklar, dalgalar ve galaksiyi saran akıntılar'), [{ rows: rowsOf(view.structures.defs.map((d) => ({ id: d.id, name: d.short }))) }]),
      section('galaxies', tx('Başka galaksiler'), tx('Samanyolu’nun ötesi'), outside),
      'gap',
      { kind: 'action', id: 'about', title: g.aboutMilkyWay, run: () => this.showCard(g.title, MILKY_WAY_FACTS, undefined, null) },
    ];
    this.menu = new DrillMenu(tx('Samanyolu'), items);
    this.searchItems = () => {
      const out: SearchItem[] = [];
      const seen = new Set<string>();
      for (const it of items) {
        if (it === 'gap' || it.kind === 'action') continue;
        for (const x of it.fill())
          for (const r of x.rows) {
            const key = r.id ?? r.name;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ id: key, name: r.name, group: x.title ?? it.title, meta: r.meta, words: `${r.note ?? ''} ${byId.get(key)?.name ?? ''} ${it.title}`, go: r.run });
          }
      }
      return out;
    };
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
    document.body.append(this.labels, root);

    window.addEventListener('keydown', (e) => {
      if (!view.active || isTypingOrChord(e)) return;
      if (e.key === 'Escape') {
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
        this.closeCard();
        for (const it of this.items) this.setVisible(it, false);
        this.setSystem(null);
      }
    });
    engine.addLate({ update: () => this.update() }, 30);
  }

  private toggleStructs: () => void = () => {};
  private toggleNear: () => void = () => {};
  private randomStar: () => void = () => {};

  /** What the search box finds here. */
  searchItems: () => SearchItem[] = () => [];

  private nearLists: DrillGroup[] | null = null;

  /**
   * The Sun's neighbourhood at the head of "Yıldızlar": a random star, then ready-made lists (nearest,
   * brightest, most luminous, giants, supergiants, red dwarfs), written once the stars have loaded.
   */
  private nearGroups(): DrillGroup[] {
    const ns = this.view.nearStars;
    const random: DrillGroup = {
      title: tx('Güneş’in komşuları'),
      rows: [{ name: tx('Rastgele bir yıldıza git'), meta: 'R', title: tx('Rastgele bir komşu yıldıza uç (R)'), run: () => this.randomStar() }],
    };
    if (this.nearLists) return [random, ...this.nearLists];
    if (!ns.loaded) {
      void ns.ready().then(() => this.menu.refresh('stars'));
      return [{ ...random, rows: [...random.rows] }];
    }
    const isLum = (lum: string, cls?: string) => (i: number) => {
      const c = starClass(ns.absMagOf(i), ns.bvOf(i), ns.spectOf(i));
      return c.lum === lum && (!cls || c.cls === cls);
    };
    const N = 12;
    // Stars without a name of their own would all read "Kırmızı cüce": left to the map.
    const best = (key: (i: number) => number, keep: (i: number) => boolean) =>
      ns
        .best(N * 8, key, keep)
        .filter((i) => {
          const st = ns.star(i);
          return starTitle(st) !== starKind(st);
        })
        .slice(0, N);
    // Stars with a hand-built system (Alfa Centauri, Sirius, Vega…) are under "Gezegen sistemleri".
    const own = (keep: (i: number) => boolean = () => true) => (i: number) => keep(i) && !this.view.nearBodies.curatedAt(i);
    const lists: [string, number[], boolean][] = [
      [tx('En yakın yıldızlar'), best((i) => ns.distOf(i), own()), false],
      [tx('Dünya’dan en parlak görünenler'), best((i) => ns.vmagOf(i), own()), true],
      [tx('En çok ışık saçanlar'), best((i) => ns.absMagOf(i), own((i) => ns.distOf(i) < 1000)), false],
      [tx('En yakın devler'), best((i) => ns.distOf(i), own(isLum('giant'))), false],
      [tx('En yakın süperdevler'), best((i) => ns.distOf(i), own(isLum('supergiant'))), false],
      [tx('En yakın kırmızı cüceler'), best((i) => ns.distOf(i), own(isLum('dwarf', 'M'))), false],
    ];
    this.nearLists = lists.map(([title, idx, showMag]) => ({
      title,
      rows: idx.map((i) => {
        const st = ns.star(i);
        const kind = starKind(st);
        const name = starTitle(st);
        const mag = showMag ? `${st.vmag.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ${tx('kadir')}` : '';
        return {
          name,
          note: [name === kind ? '' : kind, mag].filter(Boolean).join(' · ') || undefined,
          meta: lightYears(st.distPc).replace(/ ışık yılı$/, tx(' ıy')).replace(/ light years?$/, tx(' ıy')),
          run: () => {
            if (!ns.on) this.toggleNear();
            void ns.setOn(true).then(() => this.goNearStar(i));
          },
        };
      }),
    }));
    return [random, ...this.nearLists];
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
    this.menu.setCurrent(this.selected);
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
    factsCard(this.card, {
      type: facts?.type,
      name,
      text: facts?.text ?? fallback ?? '',
      stats,
      dyk: facts?.didYouKnow ? [g.didYouKnow, facts.didYouKnow] : undefined,
      note,
      close: [g.closeCard, () => this.closeCard()],
    });
    this.card.dataset.open = 'true';
  }

  private closeCard(): void {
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
