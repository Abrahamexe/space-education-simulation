import { FLOW_CENTRES, type FlowHit } from '../universe/FlowField';
import { labelFloor, labelWidth, onMenu } from './labelFloor';
import { MathUtils, Vector3 } from 'three';
import { RENDER } from '../config/visual';
import data from '../data/generated/universe.json';
import { DWARFS, dwarfLight } from '../galaxy/objects/DwarfStars';
import lgPhotos from '../data/generated/localgroup.json';
import { VOIDS_TEXT, BASIN_TEXT, COMPOSITION, EVIDENCE, M33_ROTATION, type Evidence, DARK_MATTER_TEXT, FLOW_TEXT, GALAXIES_TEXT, GAS_TEXT, LY_PER_MPC, SCALES, type Landmark } from '../config/universe';
import type { LocalGroupScene, StopId } from '../localgroup/LocalGroupScene';
import { LG_STOP_TITLES } from '../localgroup/stopTitles';
import type { Engine } from '../core/Engine';
import { radecUnit, EQ_TO_SCENE } from '../universe/UniverseModel';
import type { CloseView } from '../universe/CloseUps';
import type { UniverseTarget, UniverseView } from '../universe/UniverseView';
import { icon } from './icons';
import { LESSONS } from '../config/lessons';
import { LESSON_LIST, lessonsItem, openLesson } from './lessons/lessons';
import { Lab } from './lab/Lab';
import type { LabAction, LabTab } from './lab/content';
import type { DrillItem, DrillPage, DrillRow } from './DrillMenu';
import { EvidenceScene, evidenceNote, evidenceStates } from './evidence/EvidenceScene';
import { AGE_NOW, scaleAt, SIM_BOX } from '../universe/CosmicWebSim';

/** What happens when, for the formation time-lapse (upper bound in Gyr). */
const SIM_STAGES: readonly [number, string, string][] = [
  [0.001, tx('Evren saydamlaşıyor'), tx('Madde neredeyse düzgün dağılmış. Renkler yüz binde birlik yoğunluk farkları: kozmik mikrodalga arka planda görülen, bütün yapıların tohumları.')],
  [0.18, tx('Karanlık çağ'), tx('Henüz yıldız yok. Karanlık madde kendi çekimiyle yoğun yerlere toplanmaya başlıyor. Normal madde ışınımla bağlı olduğu için geride kalmıştı; şimdi karanlık maddenin açtığı çukurlara düşüyor.')],
  [1.0, tx('İlk galaksiler'), tx('En yoğun düğümlerde gaz soğuyup çöküyor ve ilk galaksiler yanıyor (beyaz noktalar). Karanlık madde ince tabakalar ve ipliklere toplanıyor.')],
  [4.0, tx('Kozmik öğle'), tx('Yıldız oluşumunun ve kuasarların zirvesi. Galaksiler ipliklerin kesiştiği düğümlerde kümeleşiyor, aradaki boşluklar büyüyor.')],
  [99, tx('Bugüne doğru'), tx('Kozmik ağ tamamlandı: düğümlerde galaksi kümeleri, ipliklerde galaksi zincirleri, aralarında boşluklar. Karanlık enerji genişlemeyi hızlandırdığı için yapıların büyümesi yavaşlıyor.')],
];

function ageText(t: number): string {
  if (t < 0.001) return tx`${Math.round(t * 1e6).toLocaleString(locale)} bin yıl`;
  if (t < 1) return tx`${Math.round(t * 1000).toLocaleString(locale)} milyon yıl`;
  return tx`${t.toLocaleString(locale, { maximumFractionDigits: 1 })} milyar yıl`;
}
import { cameraChoice, homeButton, isTypingOrChord, layersPop, viewPop } from './Toolbar';
import { layerRow, popGroup, segmented, type PopButton } from './popButton';
import { sizeChoice, sizeNoteOf } from './sizeChoice';
import { sizeMode } from '../core/sizeMode';
import { Measure, type End } from './measure';
import { distanceError, sheetHtml, sheetOf, type Subject } from './science';
import { factsCard } from './cardTabs';
import type { SearchItem } from './Search';
import { ScalePathBar } from './ScalePathBar';
import { holeRow, UniverseMenu } from './UniverseMenu';
import { SCALE_IDS, type Level, type UniverseScale } from './scalePath';
import { LOCAL_GROUP_MPC, scaleOfPlace } from '../config/universeMenu';
import { extraOf, laniakeaFact, ON_MAP, outsideOf, setGuest } from '../config/closeups';
import { addPainted, dropPainted } from '../core/painted';
import { bodyOf, isEntryId, PAGE, paintOf, type GalaxyEntry } from '../universe/catalog/entry';
import { factsOf, kindOf, LIST_SOURCE, SOURCE } from '../universe/catalog/facts';
import { galaxies, galaxiesNow, GALAXY_COUNT, setKnown } from '../universe/catalog/galaxies';
import { placeOf, swatchOf } from '../universe/catalog/GalaxyPoints';
import { paint } from '../universe/catalog/painter';
import { strings } from '../i18n';
import { tx, locale, pct } from '../i18n/core.ts';

type LayerKey = 'galaxies' | 'darkMatter' | 'gas' | 'flow' | 'basin' | 'voidsOn';

/** Layer switches of the top line: key, short name, shortcut, colour on the map. */
const LAYERS: readonly (readonly [LayerKey, string, string, string])[] = [
  ['galaxies', tx('Galaksiler'), 'G', '#ffffff'],
  ['gas', tx('Sıcak gaz'), 'X', '#ff6fc8'],
  ['darkMatter', tx('Karanlık madde'), 'D', '#5d8dff'],
  ['voidsOn', tx('Boşluklar'), 'V', '#c7d6ff'],
  ['basin', tx('Laniakea sınırı'), 'L', '#f2b35e'],
  ['flow', tx('Akış'), 'A', '#a9c8ff'],
];

const CHAR_PX = 6.4;
const LABEL_H = 18;

/** Distance in light years, Turkish style (Mpc in). */
function lightYears(mpc: number): string {
  const ly = mpc * LY_PER_MPC;
  const f = (v: number, d = 1) => v.toLocaleString(locale, { maximumFractionDigits: d });
  if (ly < 1e4) return tx`${Number(ly.toPrecision(2)).toLocaleString(locale)} ışık yılı`;
  if (ly < 1e6) return tx`${f(ly / 1000, 0)} bin ışık yılı`;
  if (ly < 1e9) return tx`${f(ly / 1e6, ly < 1e7 ? 1 : 0)} milyon ışık yılı`;
  return tx`${f(ly / 1e9, 1)} milyar ışık yılı`;
}

const shortLy = (mpc: number): string => lightYears(mpc).replace(/ ışık yılı$/, ' ıy').replace(/ light years?$/, ' ly');
/** Other words a galaxy of the list is found by. */
const wordsOf = (e: GalaxyEntry): string => [e.name, e.messier ? `M ${e.messier} Messier ${e.messier}` : '', e.common].join(' ');
/** A measured distance with its error and paper, for the scientific tab. */
function measuredOf(e: GalaxyEntry | undefined): Subject['dist'] {
  if (!e) return undefined;
  const ref = { M: 'cf4', N: 'cf3', P: 'phangs' }[e.how as string];
  return ref && e.err ? [e.distMpc * 1e6, e.err * 1e6, e.err * 1e6, ref, 'mean'] : undefined;
}

/** Two significant figures. */
const num = (v: number) => v.toLocaleString(locale, { maximumSignificantDigits: 2 });

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/** McConnachie 2012 morphology codes and subgroup, in words. */
/**
 * Framing distance for a Local Group member: its photographed galaxy (major axis of the light)
 * fills ~60 % of the view's height; a dwarf without a photo is a few kpc across.
 */
function lgFrameMpc(name: string): number {
  const dwarf = DWARFS.find((x) => x.name === name);
  if (dwarf) return (dwarf.rhPc * 9) / 1e6;
  const p = lgPhotos.galaxies.find((x) => x.name === name);
  if (!p) return 0.006;
  const majorMpc = (2 * p.r90 * p.full.widthPc) / Math.sqrt(Math.max(p.axisRatio, 0.3)) / 1e6;
  return majorMpc / (0.6 * 2 * Math.tan(MathUtils.degToRad(RENDER.fovDeg) / 2));
}

/** Measured size, light and metals of a dwarf drawn as its stars, and what of the drawing is estimated. */
function dwarfFacts(id: string): { stats: [string, string][]; text: string } | null {
  const d = DWARFS.find((x) => `lg-${x.name}` === id);
  if (!d) return null;
  const light = dwarfLight(d.mv);
  const stats: [string, string][] = [
    [tx('Yarı ışık yarıçapı'), lightYears(d.rhPc / 1e6)],
    [tx('Işıma gücü'), light >= 1e6 ? tx`${num(light / 1e6)} milyon Güneş` : tx`${num(light)} Güneş`],
  ];
  if (d.ell !== null) stats.push([tx('Basıklık'), pct(Math.round(d.ell * 100))]);
  if (d.feh !== null) stats.push([tx('Ağır element oranı'), tx`Güneş’in %${num(100 * 10 ** d.feh)} kadarı`]);
  return {
    stats,
    text: tx('Seyrek bir cüce galaksi: arkasındaki galaksiler içinden görünür. Boyu, basıklığı, gökyüzündeki eğimi ve ışığı ölçülmüştür (Local Volume Database, Pace 2025). Yıldızların tek tek yerleri ve bize doğru derinliği tahminîdir; parlaklığı görülebilsin diye artırıldı.'),
  };
}

function lgType(g: { name: string; group: string; type: string; host?: string; maybe?: boolean }): string {
  const c = g.type.trim();
  const kind =
    g.maybe ? tx('cüce galaksi ya da yıldız kümesi')
    : c === '????' || !c ? tx('tartışmalı cüce galaksi')
    : /^S/.test(c) ? tx('sarmal galaksi')
    : c === 'cE' ? tx('yoğun eliptik galaksi')
    : c.startsWith('dE') || c.startsWith('dSph') ? tx('cüce eliptik galaksi')
    : c === 'dIrr' ? tx('cüce düzensiz galaksi')
    : c.includes('Irr') ? tx('düzensiz galaksi')
    : tx('galaksi');
  const of =
    g.host === 'LMC' ? tx('Büyük Macellan Bulutu’nun uydusu')
    : g.host === 'M33' ? tx('Üçgen Galaksisi’nin uydusu')
    : g.group === 'MW' ? tx('Samanyolu’nun uydusu')
    : g.group === 'M31' && !g.name.startsWith('Andromeda (') ? tx('Andromeda’nın uydusu')
    : '';
  return of ? `${kind} · ${of}` : kind;
}

interface Item {
  t: UniverseTarget;
  el: HTMLButtonElement;
  w: number;
  visible: boolean;
  x: number;
  y: number;
}

/** A telescope picture with modelled gas round it: said on the card. */
const NEBULA_NOTE = tx('Ortadaki görüntü teleskop fotoğrafı. Çevresinde süren gaz, toz ve yıldızlar fotoğrafın renkleriyle modellendi.');

/** Kinds of place that are part of the glow or of everything: the sky does not step back for them. */
const NO_SUBJECT: ReadonlySet<string> = new Set(['home', 'edge', 'spot']);

/**
 * Overlay of the universe map: the left menu, the layers on the top line, the
 * bottom band (scales, look and camera), landmark labels (click flies there and opens a card) and the card.
 */
export class UniverseHud {
  private readonly root: HTMLElement;
  private readonly labels: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly card: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly items: Item[] = [];
  private selected: string | null = null;
  private labelsOn = true;
  private lastReadout = 0;

  /** "Katmanlar", shown on the top line in this view. */
  readonly layers: PopButton;

  private readonly path: ScalePathBar;

  constructor(
    engine: Engine,
    private readonly view: UniverseView,
    onPath?: (level: Level) => void,
  ) {
    // Landmarks plus the brighter Local Group members.
    const dwarfs = new Set(DWARFS.map((x) => x.name));
    const local: UniverseTarget[] = data.localGroup
      .filter((g) => ((g.vmag ?? 0) < -13.5 || extraOf(`lg-${g.name}`) || dwarfs.has(g.name) || view.hasPhoto(g.name)) && g.name !== 'The Galaxy')
      // Brightest first: they win where labels would overlap.
      .sort((a, b) => (a.vmag ?? 0) - (b.vmag ?? 0))
      .map((g) => {
        const def: Landmark = {
          id: `lg-${g.name}`,
          name: extraOf(`lg-${g.name}`)?.short ?? (g.name === 'Fornax' ? tx('Fırın Cücesi (Fornax)') : tx(g.name)),
          kind: 'galaxy',
          ra: g.ra,
          dec: g.dec,
          distMpc: g.dMpc,
          // The faint ones only once the camera is among them.
          range: [0, (g.vmag ?? 0) < -13.5 || !dwarfs.has(g.name) ? 14 : 1.2],
          type: g.dMpc < LOCAL_GROUP_MPC ? tx`Yerel Grup üyesi · ${lgType(g)}` : tx`Yerel Grup’un hemen dışında · ${lgType(g)}`,
          text: tx`Yakınımızdaki galaksilerden biri (McConnachie 2012 kataloğu). Samanyolu’na uzaklığı ${lightYears(g.dMpc)}.`,
          frameMpc: lgFrameMpc(g.name),
        };
        return { def, distMpc: g.dMpc, position: radecUnit(g.ra, g.dec).applyMatrix4(EQ_TO_SCENE).normalize().multiplyScalar(g.dMpc) };
      });

    this.labels = document.createElement('div');
    this.labels.className = 'labels galaxy-labels universe-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    for (const t of [...view.targets, ...local]) this.addItem(t);
    setKnown(
      this.items
        .filter((x) => x.t.def.kind === 'galaxy' || extraOf(x.t.def.id)?.image || extraOf(x.t.def.id)?.stellar)
        .map(({ t }) => ({ id: t.def.id, names: `${t.def.name} ${extraOf(t.def.id)?.name ?? ''}`, ra: t.def.ra, dec: t.def.dec })),
    );

    this.bar = document.createElement('div');
    this.bar.className = 'galaxy-bar universe-bar cluster';
    this.bar.setAttribute('role', 'group');
    this.bar.setAttribute('aria-label', tx('Evren haritası'));
    this.bar.innerHTML = `<div class="gb-left"></div><p class="galaxy-readout" aria-live="off"></p><div class="gb-right"></div>`;
    this.readout = this.bar.querySelector('.galaxy-readout') as HTMLElement;
    this.layers = layersPop(
      'lay-universe',
      [...LAYERS.map(([id, name, key, color]) => layerRow(`data-layer="${id}"`, name, key, { color })), layerRow('data-list', tx('Galaksi kataloğu'), 'C', { color: '#9cc7ff', title: tx`Laniakea’nın adı olan ${GALAXY_COUNT.toLocaleString(locale)} galaksisi: noktaya tıkla, yanına git` }), layerRow('data-labels', tx('Etiketler'), 'E')].join(''),
    );
    // The map's look and the camera (B, M).
    const look = segmented(tx('Görünüm'), [
      { label: tx('Sinematik'), isOn: () => !view.science, pick: () => (view.science = false) },
      { label: tx('Bilimsel'), title: tx('Yalnızca veri: noktalar ve sayılar (B)'), isOn: () => view.science, pick: () => (view.science = true) },
    ]);
    this.bar.querySelector('.gb-right')?.append(viewPop(popGroup(tx('Çizim'), look.el), sizeChoice(), cameraChoice(engine.rig)), homeButton(tx('Ölçeğin tamamını göster'), () => void this.selectScale(this.here())));
    const lab = this.layers.pop.querySelector('[data-labels]') as HTMLButtonElement;
    const layerCards: Record<LayerKey, [string, string, string]> = {
      galaxies: [tx('Galaksiler'), tx('Normal madde · yıldızlar'), GALAXIES_TEXT],
      darkMatter: [tx('Karanlık madde'), tx('Madde yoğunluğu haritası'), DARK_MATTER_TEXT],
      gas: [tx('Sıcak gaz'), tx('Normal madde · X-ışını'), GAS_TEXT],
      flow: [tx('Galaksi akışı'), tx('Cosmicflows-4 · doğrusal kuram'), FLOW_TEXT],
      basin: [tx('Laniakea’nın sınırı'), tx('Çekim havzası'), BASIN_TEXT],
      voidsOn: [tx('Boşluklar'), tx('Kozmik ağın boş kabarcıkları'), VOIDS_TEXT],
    };
    const toggleLayer = (k: LayerKey) => {
      view[k] = !view[k];
      if (view[k]) this.showCard(...layerCards[k]);
    };
    const layerRows = [...this.layers.pop.querySelectorAll<HTMLButtonElement>('[data-layer]')];
    layerRows.forEach((b) => b.addEventListener('click', () => toggleLayer(b.dataset.layer as LayerKey)));
    lab.addEventListener('click', () => this.setLabels(!this.labelsOn));
    const listBtn = this.layers.pop.querySelector('[data-list]') as HTMLButtonElement;
    listBtn.setAttribute('aria-pressed', 'false');
    this.toggleList = () => {
      const on = !view.catalog.on;
      listBtn.setAttribute('aria-pressed', String(on));
      listBtn.setAttribute('aria-busy', String(on));
      void view.catalog.setOn(on).catch(() => undefined).then(() => listBtn.setAttribute('aria-busy', 'false'));
    };
    listBtn.addEventListener('click', () => this.toggleList());
    const sync = () => {
      look.sync();
      layerRows.forEach((b) => b.setAttribute('aria-pressed', String(view[b.dataset.layer as LayerKey])));
      lab.setAttribute('aria-pressed', String(this.labelsOn));
    };
    view.onSettingsChange(() => {
      sync();
      this.syncSim?.();
    });
    sync();
    this.syncLabelsBtn = sync;
    sizeMode.onChange(() => {
      if (this.card.dataset.open === 'true') this.recard?.();
    });

    // Formation time-lapse panel.
    this.simPanel = document.createElement('div');
    this.simPanel.className = 'sim-panel';
    this.simPanel.dataset.open = 'false';
    this.simPanel.innerHTML = tx`
      <div class="sim-head">
        <div><p class="galaxy-card-type" data-sim-age></p><h3 data-sim-stage></h3></div>
        <button type="button" class="pill" data-sim-exit>Haritaya dön</button>
      </div>
      <p class="sim-text" data-sim-text></p>
      <div class="sim-controls">
        <button type="button" class="btn-icon" data-sim-play aria-label="Oynat / durdur"></button>
        <input type="range" min="0" max="1000" step="1" data-sim-slider aria-label="Zaman">
        <span class="sim-now">13,8 milyar yıl</span>
      </div>
      <div class="sim-layers">
        <button type="button" class="ul-row" data-sim-layer="darkMatter" aria-pressed="true"><span class="ul-sw" style="--sw:#4d7dff"></span>Karanlık madde</button>
        <button type="button" class="ul-row" data-sim-layer="gas" aria-pressed="true"><span class="ul-sw" style="--sw:#ff6fc8"></span>Gaz</button>
        <button type="button" class="ul-row" data-sim-layer="galaxies" aria-pressed="true"><span class="ul-sw" style="--sw:#fff"></span>Galaksiler</button>
        <button type="button" class="ul-row" data-sim-layer="slab" aria-pressed="true" title="Kutunun yalnızca 44 Mpc kalınlığındaki bir dilimi: ağ daha net görünür"><span class="ul-sw" style="--sw:#f2b35e"></span>İnce dilim</button>
      </div>
      <p class="sim-note">Kutu ${SIM_BOX} Mpc (yaklaşık 1 milyar ışık yılı) genişliğinde ve evrenle birlikte genişliyor; uzaklıklar bugünkü ölçekte. Zel’dovich yaklaşımı: büyük ölçekli yapının oluşumunu N-cisim benzetimleri gibi verir.</p>`;
    const sq = <T extends HTMLElement>(s: string) => this.simPanel.querySelector(s) as T;
    const slider = sq<HTMLInputElement>('[data-sim-slider]');
    const lt0 = Math.log10(3.8e-4);
    const lt1 = Math.log10(AGE_NOW);
    slider.addEventListener('input', () => {
      view.simRunning = false;
      view.simTime = 10 ** (lt0 + (Number(slider.value) / 1000) * (lt1 - lt0));
    });
    sq('[data-sim-play]').addEventListener('click', () => (view.simRunning = !view.simRunning));
    sq('[data-sim-exit]').addEventListener('click', () => view.exitSim());
    this.simPanel.querySelectorAll<HTMLButtonElement>('[data-sim-layer]').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.simLayer as keyof typeof view.simLayers;
        view.setSimLayer(k, !view.simLayers[k]);
      }),
    );
    this.syncSim = () => {
      const on = view.simActive;
      this.simPanel.dataset.open = String(on);
      this.root.dataset.sim = String(on);
      const t = view.simTime;
      slider.value = String(Math.round(((Math.log10(t) - lt0) / (lt1 - lt0)) * 1000));
      const a = scaleAt(t);
      sq('[data-sim-age]').textContent = tx`Evren ${ageText(t)} yaşında · kırmızıya kayma z = ${t < 0.001 ? '≈ 1100' : (1 / a - 1).toLocaleString(locale, { maximumFractionDigits: a < 0.01 ? 0 : 1 })}`;
      const stage = SIM_STAGES.find((s) => t <= s[0])!;
      sq('[data-sim-stage]').textContent = stage[1];
      const text = sq('[data-sim-text]');
      const words = view.simLoading ? tx('Madde alanı hesaplanıyor…') : stage[2];
      if (text.textContent !== words) text.textContent = words;
      const play = sq('[data-sim-play]');
      play.innerHTML = icon(view.simRunning ? 'pause' : 'play');
      this.simPanel.querySelectorAll<HTMLButtonElement>('[data-sim-layer]').forEach((b) =>
        b.setAttribute('aria-pressed', String(view.simLayers[b.dataset.simLayer as keyof typeof view.simLayers])),
      );
    };

    this.card = document.createElement('div');
    this.card.className = 'galaxy-card';
    this.card.setAttribute('role', 'status');
    this.card.dataset.open = 'false';
    this.measure = new Measure({ camera: view.camera, card: this.card, unit: 'Mpc', eyeName: tx('Dünya’dan'), active: () => view.active });

    const credit = document.createElement('p');
    credit.className = 'galaxy-credit';
    credit.textContent = tx('Veri: 2MRS (Huchra+ 2012) · SDSS DR17 · McConnachie 2012 · Local Volume Database · OpenNGC (CC BY-SA 4.0) · Cosmicflows-4 · Derin alan: NASA, ESA, HUDF Ekibi · Yakın görünümler: Hubble, Webb, ESO, NOIRLab · Perseus Kümesi: ESA/Euclid (CC BY-SA 3.0 IGO) · Malin 1: Legacy Surveys/D. Lang (CC BY-SA 4.0) · CMB: NASA/WMAP Bilim Ekibi');

    this.sizeNote = document.createElement('b');
    this.sizeNote.className = 'size-note';
    this.sizeNote.hidden = true;
    credit.prepend(this.sizeNote);

    this.root = document.createElement('div');
    this.root.className = 'galaxy-hud universe-hud';
    // The student lab: its own drawer, apart from the map's controls.
    this.lab = LESSONS ? new Lab(view, (a) => this.runLab(a), (html) => this.showHtml(tx('Seçilen galaksi'), tx('2MRS kataloğu'), html)) : null;
    // As in the Solar System: readout on the top line, the places of this scale in the left menu, the
    // scales, the look and the camera in the bottom band.
    const top = document.createElement('div');
    top.className = 'gx-top ux-top';
    const rule = document.createElement('span');
    rule.className = 'hud-rule';
    rule.setAttribute('aria-hidden', 'true');
    top.append(this.readout, rule);

    const sub = new Map(data.localGroup.map((g) => [`lg-${g.name}`, g.group]));
    this.menu = new UniverseMenu(
      this.items.map((it) => ({ t: it.t, sub: sub.get(it.t.def.id) })),
      this.learnItems(),
      (t) =>
        t.distMpc > 0.002 && t.def.kind !== 'edge' ? shortLy(t.distMpc) : '',
      (t, hole) => this.go(t, hole ? 'hole' : undefined),
      { page: this.listPage(), onPage: (open) => void view.catalog.show(open).catch(() => undefined), has: isEntryId },
    );
    // The column and the layer switches follow the camera: places of this scale, layers seen from here.
    this.syncMenu = () => {
      for (const b of layerRows) b.hidden = !view.layerSeen(b.dataset.layer as LayerKey);
      this.menu.setScale(this.here());
    };
    this.syncMenu();
    this.path = new ScalePathBar((level) => onPath?.(level));
    this.path.set(this.here());
    this.bar.querySelector('.gb-left')?.after(this.path.el);

    this.root.append(this.simPanel, this.bar, top, this.menu.el, this.card, credit);
    if (this.lab) this.root.append(this.lab.el);
    document.body.append(this.labels, this.root);

    window.addEventListener('keydown', (e) => {
      if (!view.active || isTypingOrChord(e)) return;
      if (e.key === 'Escape') {
        if (this.lab?.isOpen) this.lab.close();
        else if (view.simActive) view.exitSim();
        else if (this.card.dataset.open === 'true') this.closeCard();
        else void view.returnHome();
      } else if (e.code === 'KeyE') this.setLabels(!this.labelsOn);
      else if (e.code === 'KeyC') this.toggleList();
      else if (e.code === 'KeyM') engine.rig.mapMode = !engine.rig.mapMode;
      else if (e.code === 'KeyD') toggleLayer('darkMatter');
      else if (e.code === 'KeyA') toggleLayer('flow');
      else if (e.code === 'KeyL') toggleLayer('basin');
      else if (e.code === 'KeyX') toggleLayer('gas');
      else if (e.code === 'KeyV') toggleLayer('voidsOn');
      else if (e.code === 'KeyO' && LESSONS) view.simActive ? view.exitSim() : view.enterSim();
      else if (e.code === 'KeyT') this.lab?.toggle();
      else if (e.code === 'Space' && view.simActive && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        view.simRunning = !view.simRunning;
      }
      else if (e.code === 'KeyG') toggleLayer('galaxies');
      else if (e.code === 'KeyB') view.science = !view.science;
      else if (/^Digit[1-4]$/.test(e.code)) {
        const s = SCALES[Number(e.code.slice(5)) - 1];
        void view.goScale(s);
        this.showScaleCard(s.id);
      }
    });
    view.onActiveChange((on) => {
      if (!on) {
        this.closeCard();
        this.tip.hidden = true;
        for (const it of this.items) this.setVisible(it, false);
      } else this.showScaleCard('laniakea');
    });
    engine.addLate({ update: () => this.update() }, 31);

    // A click (not a drag) on a flow line says where it goes and how fast.
    let down: { x: number; y: number } | null = null;
    engine.canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    engine.canvas.addEventListener('pointerup', (e) => {
      if (!view.active || !down || this.lab?.inspecting || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      const c = view.simActive ? null : view.catalog.pick(view.camera, e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (c) return this.goEntry(c);
      const hit = view.pickFlow(e.clientX, e.clientY);
      if (hit) this.showFlow(hit);
    });
    this.tip.className = 'galaxy-tip';
    this.tip.hidden = true;
    document.body.append(this.tip);
    let seen = 0;
    engine.canvas.addEventListener('pointermove', (e) => {
      if (!view.active || e.buttons || e.pointerType === 'touch' || performance.now() - seen < 40) return;
      seen = performance.now();
      const c = view.catalog.pick(view.camera, e.clientX, e.clientY, window.innerWidth, window.innerHeight);
      if (!c && this.tip.hidden) return;
      this.tip.hidden = !c;
      engine.canvas.style.cursor = c ? 'pointer' : '';
      if (!c) return;
      this.tip.textContent = c.title;
      const small = document.createElement('small');
      small.textContent = `${kindOf(c)} · ${shortLy(c.distMpc)}`;
      this.tip.append(small);
      const x = Math.min(e.clientX + 14, window.innerWidth - this.tip.offsetWidth - 8);
      this.tip.style.transform = `translate(${x}px, ${e.clientY + 14}px)`;
    });
    engine.canvas.addEventListener('pointerleave', () => (this.tip.hidden = true));
  }

  private showFlow(f: FlowHit): void {
    const to = f.centre ? this.items.find((x) => x.t.def.id === f.centre)?.t : undefined;
    const speed = Math.round(f.speedKms / 10) * 10;
    const rows: [string, string][] = [
      [tx('Gittiği yer'), to?.def.name ?? tx('Daha küçük bir merkez')],
      [tx('Hızı'), `${speed.toLocaleString(locale)} km/s`],
      [tx('Merkeze kalan yol'), lightYears(f.leftMpc)],
      ...(f.home ? [] : [[tx('Bize göre'), f.outward > 0 ? tx('Uzaklaşıyor') : tx('Yaklaşıyor')] as [string, string]]),
    ];
    const text = f.home
      ? tx('Samanyolu’nun ve komşularının aktığı yol. Çevremizdeki kütlelerin çekimi bizi Erboğa Kümesi’nin olduğu yöne, Büyük Çekici bölgesine götürüyor.')
      : f.centre === 'ga'
        ? tx('Bu akış bizimkiyle aynı havzada: Laniakea’nın galaksileri Büyük Çekici bölgesinde buluşur.')
        : tx('Bu akış Laniakea’nın dışında: buradaki galaksiler bizim havzamıza değil, kendi merkezlerine gider.');
    this.selected = null;
    for (const it of this.items) it.el.dataset.state = '';
    this.menu.setCurrent(null);
    this.showHtml(
      f.home ? tx('Bizim yolumuz') : to ? tx`${to.def.name} akışı` : tx('Küçük bir akış'),
      tx('Galaksi akışı'),
      `<dl class="galaxy-card-stats">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <p class="galaxy-card-text">${esc(text)}</p>
      <p class="galaxy-card-text">${esc(tx('Hız, evrenin genişlemesinin üstüne eklenen harekettir ve doğrusal kuramla hesaplandı. Genişleme bu uzaklıklarda çok daha hızlı olduğu için galaksilerin çoğu merkeze hiç varmayacak.'))}</p>`,
    );
    if (this.view.model.flow) this.view.model.flow.picked = f.line;
  }

  private readonly syncMenu: () => void;
  private readonly menu: UniverseMenu;
  /** Says that the Local Group's galaxies are drawn enlarged. */
  private readonly sizeNote: HTMLElement;
  private readonly simPanel: HTMLElement;
  private readonly lab: Lab | null;

  /** A lab "show me" button: drive the map. */
  private runLab(a: LabAction): void {
    const v = this.view;
    if (a.kind === 'target') {
      const it = this.items.find((x) => x.t.def.id === a.id);
      if (v.simActive) v.exitSim();
      if (it) this.go(it.t);
    } else if (a.kind === 'scale') {
      if (v.simActive) v.exitSim();
      const s = SCALES.find((x) => x.id === a.id);
      if (s) void v.goScale(s);
    } else if (a.kind === 'layer') {
      if (v.simActive) v.exitSim();
      v[a.layer] = true;
    } else if (a.kind === 'sim') v.enterSim();
  }

  /** A card with ready-made HTML (inspector results). */
  private showHtml(name: string, type: string, html: string): void {
    this.card.dataset.wide = 'false';
    this.card.innerHTML = `
      <div class="galaxy-card-head">
        <div><p class="galaxy-card-type">${esc(type)}</p><h3>${esc(name)}</h3></div>
        <button type="button" class="btn-icon" aria-label="Kapat">${icon('close')}</button>
      </div>${html}`;
    (this.card.querySelector('button') as HTMLElement).addEventListener('click', () => this.closeCard());
    this.card.dataset.open = 'true';
  }
  private syncSim: (() => void) | null = null;
  private readonly syncLabelsBtn: () => void;

  private setLabels(on: boolean): void {
    this.labelsOn = on;
    this.syncLabelsBtn();
  }

  /**
   * The scale the menu and the scale button show. Flying up to a cluster of Laniakea frames a few
   * million light-years, a Local Group's width: it is still a place of Laniakea's list.
   */
  private here(): UniverseScale {
    const now = this.view.currentScale().id as UniverseScale;
    const t = this.selected && this.items.find((x) => x.t.def.id === this.selected)?.t;
    if (!t || t.def.kind === 'home') return now;
    const own = scaleOfPlace(t.def.id, t.distMpc);
    return SCALE_IDS.indexOf(own) > SCALE_IDS.indexOf(now) ? own : now;
  }

  /** Fly to a place by its id (the search of another view, the sky's "Uzayda göster"). */
  goPlace(id: string): void {
    const t = this.items.find((x) => x.t.def.id === id)?.t;
    if (t) this.go(t);
  }

  /**
   * To a place: right up to it when it is drawn as a body (`view`: which side of it; 'hole': its black hole;
   * 'map': its place on the map).
   */
  private go(t: UniverseTarget, view?: string): void {
    if (this.measure.take(this.endOf(t))) return;
    const v = this.view;
    if (v.simActive) v.exitSim();
    const views = v.closeUps.views(t.def.id);
    // The Local Group's galaxies are drawn by the map itself: only their black holes are a view apart.
    const member = t.def.id.startsWith('lg-');
    const close = view === 'map' ? undefined : (views.find((x) => (view === 'hole' ? x.target.kind === 'blackhole' : x.id === view)) ?? (member ? undefined : views[0]));
    void (close ? v.goClose(t, close) : v.goTarget(t));
    this.selected = t.def.id;
    this.cardOf(t, views, close, member);
    for (const it of this.items) it.el.dataset.state = it.t.def.id === t.def.id ? 'selected' : '';
    this.menu.setCurrent(view === 'hole' || (extraOf(t.def.id)?.image && close?.target.kind === 'blackhole') ? holeRow(t.def.id) : this.selected);
  }

  private readonly measure: Measure;

  private endOf(t: UniverseTarget): End | null {
    if (t.def.kind === 'edge') return null;
    const at = (out: Vector3) => out.copy(t.position);
    const e = distanceError([t.def.id, extraOf(t.def.id)?.id ?? '']) ?? measuredOf(this.entries.get(t.def.id))?.[1];
    return { id: t.def.id, name: t.def.kind === 'home' ? tx('Samanyolu') : t.def.name, at, real: at, error: e && e / 1e6 };
  }

  /** Draws the place's card again (the size mode changed); null while the card shows something else. */
  private recard: (() => void) | null = null;

  private cardOf(t: UniverseTarget, views: readonly CloseView[], close: CloseView | undefined, member: boolean): void {
    // A thing with a card of its own keeps it here, with the map's distance.
    const extra = extraOf(t.def.id);
    const inside = outsideOf(t.def.id);
    const facts = close?.target.facts ?? inside?.facts ?? (extra?.facts.text ? extra.facts : extra?.hole?.facts);
    // The menu's short name gives way to the full one, except where the map has its own.
    const name = inside?.name ?? (extra && !(t.def.id in ON_MAP) ? extra.name : t.def.name);
    const far: [string, string][] = t.distMpc > 0 ? [[tx('Uzaklık'), lightYears(t.distMpc)]] : [];
    const own = [tx('Uzaklık'), tx('Bugünkü uzaklık')];
    const dwarf = dwarfFacts(t.def.id);
    const stats = facts ? [...far, ...facts.stats.filter(([k]) => !own.includes(k))] : [...far, ...(dwarf?.stats ?? [])];
    const entry = this.entries.get(t.def.id);
    const basin: [string, string] | undefined = entry ? ['Laniakea', tx('İçinde (haritanın akış hesabı)')] : laniakeaFact(t.def);
    if (basin) stats.push(basin);
    const def = extra ?? (inside?.kind === 'nebula' ? inside : undefined);
    const region = ['void', 'wall', 'supercluster', 'attractor', 'spot', 'edge'].includes(t.def.kind);
    const science = !(t.distMpc > 0)
      ? undefined
      : sheetHtml(
          sheetOf({ name: t.def.name, ids: [t.def.id, ...(extra ? [extra.id] : [])], ra: t.def.ra, dec: t.def.dec, distPc: t.distMpc * 1e6, z: t.def.z, def, hole: close?.target.kind === 'blackhole', region, dist: measuredOf(entry), source: entry && SOURCE[entry.how], placedBy: entry && 'OpenNGC' }),
          t.def.kind !== 'edge',
        );
    const size = close && close.target.kind !== 'blackhole' ? sizeNoteOf(extra ?? (inside?.kind === 'nebula' ? inside : undefined)) : undefined;
    let pick: HTMLElement | undefined;
    if (views.length) {
      const now = close?.id ?? 'map';
      const option = (id: string, label: string) => ({ label, isOn: () => id === now, pick: () => this.go(t, id) });
      const map = option('map', member ? tx('Galaksi') : tx('Haritada'));
      const own = views.map((x) => option(x.id, x.label));
      pick = segmented(tx('Bakış'), member ? [map, ...own] : [...own, map]).el;
      pick.classList.add('ct-views');
    }
    const lesson = LESSON_LIST.find((l) => l.place === t.def.id);
    if (lesson) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sci-btn';
      b.textContent = tx('Dersi aç');
      b.addEventListener('click', () => void openLesson(lesson.id));
      const row = document.createElement('div');
      row.className = 'ct-lesson';
      row.append(...(pick ? [pick] : []), b);
      pick = row;
    }
    this.showCard(name, facts?.type ?? t.def.type, facts?.text ?? dwarf?.text ?? t.def.text, stats, facts?.didYouKnow, pick, [inside?.kind === 'nebula' ? NEBULA_NOTE : '', size].filter(Boolean).join(' ') || undefined, science);
    this.measure.subject(t.distMpc > 0 ? this.endOf(t) : null);
    this.recard = () => this.cardOf(t, views, close, member);
  }

  private showAbout(): void {
    this.showCard(
      tx('Evren haritası'),
      tx('Gerçek gözlem verisi'),
      tx('Her nokta gerçek bir galaksi: yakın evren 2MRS (44 bin galaksi, bütün gökyüzü), uzak ağ SDSS (260 bin galaksi, kuzey gökyüzü), Yerel Grup McConnachie 2012 kataloğu ve Local Volume Database (Pace 2025). Mavi parıltı galaksilerden hesaplanan karanlık madde yoğunluğu, çizgiler galaksi akışı, dış küre WMAP’in kozmik mikrodalga arka plan haritası. Uzaklıklar kırmızıya kaymadan (H0 = 70) hesaplandı.'),
    );
  }

  private showScaleCard(id: string): void {
    const s = SCALES.find((x) => x.id === id);
    if (!s) return;
    // The scale itself is the subject now, not the place picked before.
    this.closeCard();
    this.showCard(s.name, tx('Ölçek'), s.text);
  }

  private showCard(name: string, type: string, text: string, stats: readonly (readonly [string, string])[] = [], didYouKnow?: string, views?: HTMLElement, note?: string, science?: string): void {
    this.card.dataset.wide = 'false';
    this.recard = null;
    if (!science) this.measure.subject(null);
    factsCard(this.card, { name, type, text, stats, dyk: didYouKnow ? [strings().galaxy.didYouKnow, didYouKnow] : undefined, views, note, science, close: [tx('Kapat'), () => this.closeCard()] });
    this.card.dataset.open = 'true';
  }

  /**
   * The menu below the places, the same at every scale: everything that moves in one list, the evidence
   * in one, the lab, and what the map is.
   */
  private learnItems(): DrillItem[] {
    const about: DrillItem = { kind: 'action', id: 'about', title: tx('Bu harita nedir?'), run: () => this.showAbout() };
    if (!LESSONS) return [lessonsItem(), about];
    const scene = (id: string) => () => this.lab?.open('interaction', id);
    const stop = (id: StopId) => () => void this.openLocalGroup(id);
    const title = new Map(LG_STOP_TITLES.map((s) => [s.id, s.title]));
    const sim = tx('benzetim');
    const drawn = tx('canlandırma');
    const watch: DrillRow[] = [
      { name: tx('Kozmik ağ nasıl oluştu?'), meta: `${sim} · O`, note: tx('13,8 milyar yılda düz bir evrenden bugünkü ağa'), run: () => this.view.enterSim() },
      { name: tx('Karanlık madde filmi'), meta: tx('film'), note: tx('İlk ses dalgasından çarpışan kümelere, beş bölüm'), run: () => void this.lab?.openFilm() },
      { name: tx('İlk ses dalgaları'), meta: sim, note: tx('Galaksilerin dizilişinde kalan iz (BAO)'), run: scene('bao') },
      { name: tx('Galaksi oluşumu'), meta: sim, note: tx('Bir karanlık madde halesinde gaz soğuyup disk oluyor'), run: scene('galaxy') },
      { name: tx('Mermi Kümesi çarpışması'), meta: sim, note: tx('Gaz takılıyor, karanlık madde geçip gidiyor'), run: scene('bullet') },
      { name: title.get('sgr')!, meta: drawn, note: tx('Samanyolu’nun parçaladığı galaksinin yıldız şeridi'), run: stop('sgr') },
      { name: tx('Macellan Bulutu’nun izi'), meta: drawn, note: tx('Halede arkasında bıraktığı karanlık madde dalgası'), run: stop('lmcwake') },
      { name: tx('Andromeda’nın geleceği'), meta: drawn, note: tx('Çarpışacak mıyız? Olası yolların hepsi'), run: stop('m31future') },
    ];
    const weigh: DrillRow[] = (['timing', 'dwarfs', 'leo1'] as const).map((id) => ({ name: title.get(id)!, run: stop(id) }));
    const cosmic: DrillRow[] = EVIDENCE.map((e) => ({ name: e.name, meta: e.year.split(',').pop()!.trim().slice(0, 9), run: () => this.showEvidence(e) }));
    const lab: [string, string, LabTab][] = [
      [tx('Kavramlar'), tx('Denklemler ve haritanın verisiyle yapılmış hesaplar'), 'concepts'],
      [tx('Deneyler'), tx('Değerleri değiştir, sonucu gör'), 'experiments'],
      [tx('Karanlık ve normal madde'), tx('Dört üç boyutlu sahne'), 'interaction'],
      [tx('Gerçek veri grafikleri'), tx('Haritanın arkasındaki ölçümler'), 'plots'],
      [tx('Veri ve yöntem'), tx('Kaynaklar ve bilinen sınırlar'), 'data'],
      [tx('Alıştırmalar'), tx('Çözümleriyle sorular'), 'exercises'],
    ];
    return [
      { id: 'watch', title: tx('İzle'), count: watch.length, hint: tx('Bütün filmler, benzetimler ve canlandırmalar'), fill: () => [{ rows: watch }] },
      {
        id: 'evidence-list',
        title: tx('Kanıtlar'),
        count: cosmic.length + weigh.length + 1,
        hint: tx('Karanlık maddeyi nereden biliyoruz?'),
        fill: () => [
          { rows: [{ name: tx('Evren neyden yapılmış?'), run: () => this.showComposition() }] },
          { title: tx('Karanlık madde kanıtları'), rows: cosmic },
          { title: tx('Yerel Grup: kütleyi hareketten ölç'), rows: weigh },
        ],
      },
      { id: 'lab', title: tx('Laboratuvar'), count: lab.length, hint: tx('Öğrenme alanı (T)'), fill: () => [{ rows: lab.map(([name, note, tab]) => ({ name, note, run: () => this.lab?.open(tab) })) }] },
      about,
    ];
  }

  /** What the search box finds here. */
  searchItems(): SearchItem[] {
    const list = galaxiesNow();
    if (list) this.found ??= list.filter((e) => !e.twin).map((e) => ({ id: e.id, name: e.title, group: tx('Laniakea’nın galaksileri'), meta: shortLy(e.distMpc), words: `${wordsOf(e)} ${kindOf(e)}`, quiet: true, go: () => this.goEntry(e) }));
    return [...this.menu.searchItems(), ...(this.found ?? [])];
  }

  /** The full list, while the search box waits for it (null: it is here). */
  searchMore(): Promise<unknown> | null {
    return galaxiesNow() ? null : galaxies().catch(() => undefined);
  }

  private found: SearchItem[] | null = null;

  /** The full list as a page of the menu. */
  private listPage(): DrillPage {
    const row = (e: GalaxyEntry): DrillRow => ({
      id: e.twin ?? e.id,
      name: e.messier ? `M${e.messier}` : e.name,
      meta: shortLy(e.distMpc),
      swatch: swatchOf(e),
      title: e.messier ? `${e.name} · ${kindOf(e)}` : kindOf(e),
      words: wordsOf(e),
      run: () => this.goEntry(e),
    });
    return {
      id: PAGE,
      title: tx('Laniakea’nın galaksileri'),
      count: GALAXY_COUNT,
      source: LIST_SOURCE,
      rows: () =>
        galaxies().then((l) => [
          { title: tx('Messier galaksileri'), rows: l.filter((e) => e.messier).map(row) },
          { title: tx('Bütün NGC ve IC galaksileri'), rows: l.filter((e) => !e.messier).map(row) },
        ]),
    };
  }

  /** Galaxies of the list that have a body just now, the last few: the one flown from stays until the next is reached. */
  private readonly guests: string[] = [];

  /** Card and flight for a galaxy of the list; one with a hand-made place goes there. */
  private goEntry(e: GalaxyEntry): void {
    this.tip.hidden = true;
    const known = this.items.find((x) => x.t.def.id === (e.twin ?? e.id));
    if (known) return this.go(known.t);
    if (this.guests.length >= 3) this.dropGuest(this.guests.shift()!);
    const p = paintOf(e);
    if (p) addPainted(e.id, paint(p));
    const def = bodyOf(e, factsOf(e));
    setGuest(e.id, def);
    this.entries.set(e.id, e);
    this.view.closeUps.addGuest(def);
    this.guests.push(e.id);
    const t: UniverseTarget = {
      def: { id: e.id, name: def.short, kind: 'galaxy', group: 'galaxies', ra: e.ra, dec: e.dec, distMpc: e.distMpc, range: [0, Infinity], nearMpc: 1.2, type: def.facts.type, text: def.facts.text, frameMpc: Math.max(e.distMpc * 0.4, 1.5) },
      distMpc: e.distMpc,
      position: placeOf(e),
    };
    this.addItem(t);
    this.go(t);
  }

  private dropGuest(id: string): void {
    this.view.closeUps.removeGuest(id);
    setGuest(id, null);
    dropPainted(id);
    this.entries.delete(id);
    const i = this.items.findIndex((x) => x.t.def.id === id);
    if (i >= 0) this.items.splice(i, 1)[0].el.remove();
  }

  /** The list's entry behind a place that came from it. */
  private readonly entries = new Map<string, GalaxyEntry>();
  /** The name of the dot under the pointer. */
  private readonly tip = document.createElement('div');
  private toggleList: () => void = () => {};

  private addItem(t: UniverseTarget): void {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'label';
    b.tabIndex = -1;
    b.dataset.kind = t.def.kind === 'home' ? 'sun' : t.def.kind;
    // The centres of the flow wear its colours (FlowField.ts).
    if (FLOW_CENTRES.some((c) => c.id === t.def.id)) b.dataset.flow = t.def.id;
    b.textContent = t.def.name.replace(/ \(Wolf.*\)$/, '');
    b.addEventListener('click', () => this.go(t));
    this.labels.appendChild(b);
    this.items.push({ t, el: b, w: t.def.name.length * CHAR_PX + 22, visible: false, x: 0, y: 0 });
  }

  private evidenceScene: EvidenceScene | null = null;

  /** Fly to an evidence stop and open its card (moving scene, picture or chart, what we see, what it means). */
  private showEvidence(ev: Evidence): void {
    if (this.view.simActive) this.view.exitSim();
    const it = this.items.find((x) => x.t.def.id === ev.target);
    if (it) {
      void this.view.goTarget(it.t);
      this.selected = it.t.def.id;
      for (const o of this.items) o.el.dataset.state = o === it ? 'selected' : '';
      this.menu.setCurrent(this.selected);
    }
    const n = EVIDENCE.indexOf(ev);
    this.evidenceScene?.dispose();
    const [now, other] = evidenceStates(ev.id);
    const media = tx`<figure class="ev-fig ev-live">
        <div class="ev-view"><div class="ev-stage" data-ev-stage role="img" aria-label="${esc(ev.name)}: canlandırma"></div>${ev.image ? `<img hidden src="${import.meta.env.BASE_URL}textures/evidence/${ev.image.file}" alt="${esc(ev.type)}">` : ''}</div>
        <div class="ev-switch" role="group" aria-label="Görüntü">
          <button type="button" data-ev-state="0" aria-pressed="true">${esc(now)}</button><button type="button" data-ev-state="1" aria-pressed="false">${esc(other)}</button>${ev.image ? tx('<button type="button" data-ev-state="photo" aria-pressed="false">Fotoğraf</button>') : ''}
        </div>
        <figcaption data-ev-note>${esc(evidenceNote(ev.id))}</figcaption>
      </figure>${ev.chart === 'rotation' ? this.rotationChart() : ''}`;
    this.card.innerHTML = tx`
      <div class="galaxy-card-head">
        <div><p class="galaxy-card-type">Kanıt ${n + 1}/${EVIDENCE.length} · ${esc(ev.year)}</p><h3>${esc(ev.name)}</h3></div>
        <button type="button" class="btn-icon" aria-label="Kapat">${icon('close')}</button>
      </div>
      <p class="ev-sub">${esc(ev.type)}</p>
      ${media}
      <h4 class="comp-h">Ne görüyoruz?</h4><p class="galaxy-card-text">${esc(ev.see)}</p>
      <h4 class="comp-h">Ne anlama geliyor?</h4><p class="galaxy-card-text">${esc(ev.means)}</p>
      <div class="ev-nav">
        <button type="button" class="pill" data-ev-step="-1" ${n === 0 ? 'disabled' : ''}>Önceki</button>
        <button type="button" class="pill" data-ev-step="1" ${n === EVIDENCE.length - 1 ? 'disabled' : ''}>Sonraki kanıt</button>
      </div>`;
    this.card.dataset.wide = 'true';
    const stage = this.card.querySelector<HTMLElement>('[data-ev-stage]')!;
    const photo = this.card.querySelector<HTMLImageElement>('.ev-view img');
    const note = this.card.querySelector<HTMLElement>('[data-ev-note]')!;
    const switches = [...this.card.querySelectorAll<HTMLButtonElement>('[data-ev-state]')];
    const show = (state: string): void => {
      for (const b of switches) b.setAttribute('aria-pressed', String(b.dataset.evState === state));
      const picture = state === 'photo';
      if (photo) photo.hidden = !picture;
      stage.hidden = picture;
      note.textContent = picture ? ev.image!.credit : evidenceNote(ev.id);
      if (!picture) scene.setState(state === '1' ? 1 : 0);
    };
    // Without its data the scene gives way to the photograph.
    const scene = (this.evidenceScene = new EvidenceScene(stage, ev.id, () => show(photo ? 'photo' : '0')));
    for (const b of switches) b.addEventListener('click', () => show(b.dataset.evState!));
    (this.card.querySelector('.btn-icon') as HTMLElement).addEventListener('click', () => this.closeCard());
    this.card.querySelectorAll<HTMLButtonElement>('[data-ev-step]').forEach((b) =>
      b.addEventListener('click', () => this.showEvidence(EVIDENCE[n + Number(b.dataset.evStep)])),
    );
    this.card.dataset.open = 'true';
  }

  /** M33: measured rotation (white) against what stars and gas alone would give (orange). */
  private rotationChart(): string {
    const W = 360;
    const H = 190;
    const L = 34;
    const B = 26;
    const x = (r: number) => L + (r / 16) * (W - L - 10);
    const y = (v: number) => H - B - (v / 140) * (H - B - 10);
    const path = (pts: readonly (readonly [number, number])[]) => pts.map(([r, v], i) => `${i ? 'L' : 'M'}${x(r).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const ticksX = [0, 4, 8, 12, 16].map((r) => `<text x="${x(r)}" y="${H - 8}" text-anchor="middle">${r}</text>`).join('');
    const ticksY = [0, 50, 100].map((v) => `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    return tx`<figure class="ev-fig ev-chart">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="M33 dönme eğrisi: ölçülen hız kenarda düşmüyor, görünen maddeden beklenen hız düşüyor">
        ${ticksY}${ticksX}
        <path d="${path(M33_ROTATION.visible)}" class="visible"/>
        <path d="${path(M33_ROTATION.observed)}" class="observed"/>
        <text x="${x(16)}" y="${y(126) - 8}" text-anchor="end" class="lab-obs">ölçülen</text>
        <text x="${x(16)}" y="${y(44) - 8}" text-anchor="end" class="lab-vis">yalnızca görünen madde</text>
        <text x="${W - 10}" y="${H - B - 6}" text-anchor="end" class="axis">merkezden uzaklık (bin parsek) →</text>
        <text x="4" y="12" class="axis">km/s</text>
      </svg>
      <figcaption>Yaklaşık değerler: Corbelli ve Salucci 2000; Corbelli ve ark. 2014</figcaption></figure>`;
  }

  /** What the universe is made of: today, at 380 000 years, and where ordinary matter is. */
  private showComposition(): void {
    const bar = (rows: readonly { label: string; pct: number; color: string }[]) =>
      `<div class="comp-bar">${rows.map((r) => `<span style="flex:${r.pct};background:${r.color}" title="${esc(r.label)} %${r.pct}"></span>`).join('')}</div>
       <ul class="comp-legend">${rows.map((r) => `<li><i style="background:${r.color}"></i>${esc(r.label)}<b>${pct(r.pct.toLocaleString(locale))}</b></li>`).join('')}</ul>`;
    this.card.dataset.wide = 'false';
    this.card.innerHTML = tx`
      <div class="galaxy-card-head">
        <div><p class="galaxy-card-type">Planck 2018 · WMAP · Shull+ 2012</p><h3>Evren neyden yapılmış?</h3></div>
        <button type="button" class="btn-icon" aria-label="Kapat">${icon('close')}</button>
      </div>
      <h4 class="comp-h">Bugün</h4>${bar(COMPOSITION.today)}
      <h4 class="comp-h">380 bin yaşındayken (CMB’nin salındığı an)</h4>${bar(COMPOSITION.early)}
      <h4 class="comp-h">Normal madde bugün nerede?</h4>${bar(COMPOSITION.baryons)}
      <p class="galaxy-card-text">Gördüğümüz her şey (yıldızlar, gaz, gezegenler, biz) evrenin yalnızca %5’i. Karanlık madde ondan beş kat fazla ve kozmik ağın iskeletini kurar; normal madde onun çukurlarına akar. Karanlık enerji ise evrenin genişlemesini hızlandırır. Erken evrende fotonlar ve nötrinolar da önemliydi; genişlemeyle enerjileri seyreldi.</p>`;
    (this.card.querySelector('button') as HTMLElement).addEventListener('click', () => this.closeCard());
    this.card.dataset.open = 'true';
  }

  private closeCard(): void {
    this.measure.subject(null);
    if (this.view.model.flow) this.view.model.flow.picked = null;
    this.evidenceScene?.dispose();
    this.evidenceScene = null;
    this.selected = null;
    this.card.dataset.wide = 'false';
    this.card.dataset.open = 'false';
    for (const it of this.items) it.el.dataset.state = '';
    this.menu.setCurrent(this.selected);
  }

  private setVisible(it: Item, v: boolean): void {
    if (it.visible === v) return;
    it.visible = v;
    it.el.dataset.visible = String(v);
  }

  private readonly tmp = new Vector3();

  private update(): void {
    const view = this.view;
    this.measure.update();
    if (!view.active) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const floor = labelFloor(h);
    const d = view.distance;
    if (view.simActive) {
      for (const it of this.items) this.setVisible(it, false);
      const now = performance.now();
      if (now - this.lastReadout > 120) {
        this.lastReadout = now;
        this.path.set('web');
        this.syncSim?.();
      }
      return;
    }
    const placed: { x: number; y: number; w: number }[] = [];
    const picked = this.items.find((x) => x.t.def.id === this.selected)?.t.def.kind;
    view.subject = !!picked && !NO_SUBJECT.has(picked);
    // Up close to one body the names of the map would only lie over it; the card says what it is.
    const close = view.closeUps.amount > 0.6;
    // The selected place first, then our own galaxy and the flow's centres: their names are always readable.
    const rank = (it: Item) => (it.t.def.id === this.selected ? 2 : it.t.def.kind === 'home' || it.el.dataset.flow ? 1 : 0);
    const order = [...this.items].sort((a, b) => rank(b) - rank(a));
    for (const it of order) {
      const t = it.t;
      let show = this.labelsOn && d >= t.def.range[0] && d <= t.def.range[1];
      if (show && t.def.nearMpc !== undefined && view.camera.position.distanceTo(t.position) > t.def.nearMpc) show = false;
      // Not when the camera sits right on it (the card says what it is).
      if (show && t.def.kind !== 'edge' && view.camera.position.distanceTo(t.position) < t.def.frameMpc * 0.05) show = false;
      if (show && view.swallowed(t)) show = false;
      if (t.def.id === this.selected) show = true;
      if (close) show = false;
      let p = null;
      if (show) {
        // The CMB label sits on the sphere straight ahead.
        const pos = t.def.kind === 'edge' ? this.tmp.set(0, 0, -1).applyQuaternion(view.camera.quaternion).multiplyScalar(t.distMpc) : t.position;
        p = view.project(pos, w, h);
      }
      if (!p || p.x < -40 || p.x > w + 40 || p.y < -20 || p.y > floor) show = false;
      if (show && p) {
        const x = p.x + 8 + view.lightRadiusPx(t, h) * 0.75;
        const y = p.y - LABEL_H / 2;
        it.w = labelWidth(it.el, it.w);
        const hit = placed.some((o) => x < o.x + o.w && x + it.w > o.x && Math.abs(y - o.y) < LABEL_H);
        if ((hit && t.def.id !== this.selected) || onMenu(x, y, it.w, LABEL_H)) show = false;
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
    if (now - this.lastReadout > 200) {
      this.lastReadout = now;
      this.readout.textContent = tx`Samanyolu’na ${lightYears(Math.max(d, 0.001))}`;
      // At a close-up the Local Group is only the far background.
      const big = view.closeUps.amount > 0.5 ? 1 : view.localGroupEnlarged;
      this.sizeNote.hidden = big < 1.3;
      if (big >= 1.3) this.sizeNote.textContent = tx`Yerler gerçek; galaksiler görünsün diye yaklaşık ${Math.round(big)} kat büyük çizildi. Yaklaştıkça gerçek boyutuna iner.`;
      this.root.dataset.cardTall = String(this.card.dataset.open === 'true' && this.card.getBoundingClientRect().bottom > h - 230);
      this.syncMenu();
      this.path.set(this.here());
    }
  }

  private lgScene: LocalGroupScene | null = null;

  /** Flies to the Local Group, then opens its own scene over the map (stop: an evidence stop to start at). */
  async openLocalGroup(stop?: StopId): Promise<void> {
    if (this.lgOpening) return;
    this.lgOpening = true;
    try {
      if (this.view.simActive) this.view.exitSim();
      this.closeCard();
      // A flight replaced by another never settles: don't wait on it for ever.
      await Promise.race([this.view.goScale(SCALES[0]), new Promise((r) => setTimeout(r, 12000))]);
      const { LocalGroupScene } = await import('../localgroup/LocalGroupScene');
      if (!this.lgScene) {
        this.lgScene = new LocalGroupScene();
        // Back on the map at the Local Group, even if a flight was cut short underneath.
        this.lgScene.onClose = () => {
          if (this.view.currentScale().id !== 'local') void this.view.goScale(SCALES[0]);
        };
      }
      await this.lgScene.open({ stop });
    } finally {
      this.lgOpening = false;
    }
  }

  private lgOpening = false;

  /** Scale-path leg: fly to a scale and show its card, as its button does. */
  selectScale(id: UniverseScale): Promise<void> {
    const s = SCALES.find((x) => x.id === id);
    if (!s) return Promise.resolve();
    if (this.view.simActive) this.view.exitSim();
    this.showScaleCard(s.id);
    return this.view.goScale(s);
  }
}
