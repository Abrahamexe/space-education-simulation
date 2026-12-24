import factsData from '../data/generated/facts.json';
import { moonErrorDeg } from '../physics/theory';
import satellitesData from '../data/generated/satellites.json';
import smallBodiesData from '../data/generated/small-bodies.json';
import content from '../i18n/content.tr.json';
import { strings } from '../i18n';
import { CelestialBody } from '../bodies/CelestialBody';
import { Planet } from '../bodies/Planet';
import type { FocusEntry, SolarSystem } from '../bodies/SolarSystem';
import type { SatelliteRecord } from '../bodies/Moon';
import { SPACECRAFT } from '../config/spacecraft';
import { KM_PER_AU } from '../config/astro';
import { GM_KM3S2 } from '../config/playground';
import type { SolarFigures } from './science';
import apophisData from '../data/generated/apophis.json';
import { au, date, fixed, hours, km, num, period, sci, sig } from './format';
import { lang, locale, tj } from '../i18n/core.ts';
import { tx } from '../i18n/core.ts';

/**
 * Everything the info panel shows for one body, assembled from sourced data
 * only: NASA fact sheets (planets, the Moon, the Sun), JPL satellite tables
 * (moons; mass and surface gravity derived from GM and radius) and the JPL
 * Small-Body Database (dwarf planets, Halley). Nothing is invented: a value
 * missing from the sources is simply not shown.
 */

const GREY = tx('Haritası siyah beyaz uzay aracı fotoğraflarından; renkler, ölçülen ortalama renge göre verilmiş bir tahmin.');
const PART = tx('Haritanın bir bölümünü hiçbir uzay aracı fotoğraflamadı; o yerlerin dokusu tahminle dolduruldu.');
/** Worlds whose map is grey (coloured by us), partly unseen, or both (scripts/build-planet-maps.mjs). */
const GREY_MAPS = new Set(['europa', 'ganymede', 'callisto', 'mimas', 'tethys', 'rhea', 'iapetus', 'phoebe', 'pluto', 'phobos', 'deimos']);
const PART_MAPS = new Set(['europa', 'ganymede', 'callisto', 'phoebe', 'triton', 'pluto', 'charon']);
const LOOK: Record<string, string> = {
  titan: tx('Titan’ın yüzeyi kalın sisin ardındadır; harita kızılötesi ölçümlerden, renkler tahmin.'),
  earth: tx('Kutup ışıkları gerçekte olduğundan yüksek ve parlak çizildi.'),
  saturn: tx('Halkaya çok yaklaşınca görünen buz parçaları gerçekte olduğundan çok büyük çizildi; gerçekleri santimetre ile birkaç metre arasında.'),
};

function lookNote(id: string, kind: FocusEntry['kind']): string | undefined {
  if (LOOK[id]) return LOOK[id];
  const s = [GREY_MAPS.has(id) ? GREY : '', PART_MAPS.has(id) ? PART : ''].filter(Boolean).join(' ');
  if (s) return s;
  return kind === 'comet' ? tx('Kuyruk ve gaz örtüsü bir hacim modelidir: biçimi Güneş’e uzaklıktan hesaplanır, parlaklığı abartılıdır. Baştaki gaz fışkırmalarının yeri temsilîdir.') : undefined;
}

export interface Stat {
  label: string;
  value: string;
}

export interface Comparison {
  label: string;
  /** Body / Earth. */
  ratio: number;
  text: string;
}

export interface BodyInfo {
  id: string;
  name: string;
  typeLabel: string;
  subtitle: string | null;
  stats: Stat[];
  compare: Comparison[];
  text: string[];
  fact: string | null;
  moons: FocusEntry[];
  /** The body this one orbits (moons), for the panel's back link. */
  parent: FocusEntry | null;
  /**
   * Comets: the perihelion passage of the orbit solution (JPL SBDB, Julian
   * date). Near the elements' epoch, so the model matches it closely; the
   * panel offers a jump there to see the comet active.
   */
  perihelionJd: number | null;
  /** Note under the passage button (no tail to wait for on a bare rock). */
  passageNote?: string;
  /** Close passes: how long before the moment the clock is set (days); time then runs an hour a second. */
  passageLeadDays?: number;
  /** What in the picture is an estimate or drawn larger than it is. */
  lookNote?: string;
  /** Spacecraft: also show the live distance (and signal delay) from Earth. */
  craft?: boolean;
  /** A small body whose distance from Earth matters (Apophis): live Earth distance too. */
  earthLive?: boolean;
  /** Not a body (the heliosphere): no live distance row. */
  region?: boolean;
  /** Telescopes with a live-observation feed (Space Telescope Live). */
  live?: 'hubble' | 'webb';
  /** Mars rover with a raw-image feed. */
  rover?: 'curiosity' | 'perseverance';
  /** Source line when it differs from the default. */
  source?: string;
}

type Facts = Record<string, Record<string, number | boolean | null>>;
const FACTS = (factsData as unknown as { bodies: Facts }).bodies;
const SATS = satellitesData.satellites as unknown as SatelliteRecord[] & { gm?: number }[];
const SMALL = Object.fromEntries(smallBodiesData.bodies.map((b) => [b.id, b]));
const TEXT = tj(content) as unknown as {
  types: Record<string, string>;
  bodies: Record<string, { subtitle?: string; text: string[]; fact?: string }>;
  dwarfMoons: Record<string, number>;
  cometPerihelia?: Record<string, { last: string; next?: string }>;
};

const APOPHIS_PASS_JD = (apophisData as { closestJd: number }).closestJd;

/** Sun's GM (IAU 2015 nominal), km³/s². */
const GM_SUN_KM3_S2 = 1.32712440018e11;

/** CODATA 2018 Newtonian constant of gravitation (m³ kg⁻¹ s⁻²). */
const G = 6.6743e-11;
const EARTH = FACTS.earth as Record<string, number>;

const S = () => strings().panel.stats;

/**
 * Turkish genitive for a proper name, by vowel harmony:
 * Jüpiter'in, Satürn'ün, Mars'ın, Plüton'un, Dünya'nın.
 */
function genitive(name: string): string {
  const vowels = 'aıoueiöüâî';
  const lower = name.toLocaleLowerCase(locale);
  const last = [...lower].reverse().find((c) => vowels.includes(c)) ?? 'e';
  const suffix = 'aıâ'.includes(last) ? 'ın' : 'eiî'.includes(last) ? 'in' : 'ou'.includes(last) ? 'un' : 'ün';
  const endsInVowel = vowels.includes(lower[lower.length - 1]);
  return `${name}'${endsInVowel ? 'n' : ''}${suffix}`;
}

function ratioText(r: number): string {
  const R = strings().panel.ratio;
  if (Math.abs(r - 1) < 0.005) return R.same;
  if (r >= 1) return R.times(sig(r, r >= 100 ? 3 : 2));
  return R.times(sig(r, 2));
}

function comparisons(diameterKm?: number | null, mass1e24?: number | null, gravity?: number | null): Comparison[] {
  const S2 = S();
  const out: Comparison[] = [];
  const push = (label: string, v: number | null | undefined, earth: number) => {
    if (v && v > 0) out.push({ label, ratio: v / earth, text: ratioText(v / earth) });
  };
  push(S2.diameter, diameterKm, EARTH.diameterKm);
  push(S2.mass, mass1e24, EARTH.mass1e24kg);
  push(S2.gravity, gravity, EARTH.gravity);
  return out;
}

const tempC = (c: number) => `${num(c, 0)} °C`;
// NASA quotes surface gravity to one decimal; tiny moons need significant figures.
const gravityText = (g: number) => `${g >= 1 ? fixed(g, 1) : sig(g, 2)} m/s²`;
const kg = (m1e24: number) => `${sci(m1e24 * 1e24, 4)} kg`;

function sizeText(body: CelestialBody): string {
  const t = body.desc.triaxialKm;
  if (t) return `${t.map((v) => sig(v * 2, 3)).join(' × ')} km`;
  return `${num(body.desc.radiusKm.equatorial * 2, 0)} km`;
}

/** The Sun's GM apart, the giants' with their moons (a few parts in ten thousand); Earth and Pluto without theirs. */
function gmOf(id: string): number | undefined {
  const sat = (name: string) => (SATS.find((s) => s.name === name) as { gm?: number } | undefined)?.gm ?? 0;
  const gm = GM_KM3S2[id];
  if (!gm) return undefined;
  return id === 'earth' ? gm - (sat('Moon') || 4902.8) : id === 'pluto' ? gm - sat('Charon') : gm;
}

/** Numbers behind the "Bilimsel" tab (science.ts); null for what is not a body with an orbit. */
export function solarFigures(e: FocusEntry): SolarFigures | null {
  const body = e.body instanceof CelestialBody ? e.body : null;
  if (!body || e.kind === 'craft' || e.kind === 'region') return null;
  const t = body.desc.triaxialKm;
  const r = body.desc.radiusKm;
  // The radius of the sphere of the same volume.
  const mean = t ? Math.cbrt(t[0] * t[1] * t[2]) : Math.cbrt(r.equatorial ** 2 * r.polar);
  const f = FACTS[e.id] as Record<string, number> | undefined;
  if (e.kind === 'star') return { star: true, gm: GM_SUN_KM3_S2, radiusKm: f?.radiusKm ?? mean, source: 'IAU 2015' };
  if (e.kind === 'planet' && f) return { planet: e.name, gm: gmOf(e.id), radiusKm: mean, aKm: f.distance1e6km * 1e6, e: f.eccentricity, iDeg: f.inclinationDeg, periodDays: f.orbitalPeriodDays, parentGm: GM_SUN_KM3_S2, source: 'JPL DE440, NASA GSFC' };
  if (e.kind === 'moon') {
    const parentGm = e.parent ? gmOf(e.parent) : undefined;
    if (e.id === 'moon') return { gm: 4902.8, radiusKm: mean, aKm: 384_400, e: f?.eccentricity, iDeg: f?.inclinationDeg, periodDays: f?.orbitalPeriodDays, parentGm, source: 'JPL DE440, NASA GSFC' };
    const s = SATS.find((x) => x.name === (body.desc as { jplName?: string }).jplName) as (SatelliteRecord & { gm?: number | null }) | undefined;
    return s ? { gm: s.gm ?? undefined, radiusKm: s.meanRadiusKm ?? mean, aKm: s.aKm, e: s.e, iDeg: s.iDeg, periodDays: s.periodDays, parentGm, source: tx('JPL uydu tabloları') } : null;
  }
  const sb = SMALL[e.id];
  return sb ? { gm: gmOf(e.id), radiusKm: mean, aKm: sb.e < 1 ? sb.aAu * KM_PER_AU : undefined, e: sb.e, iDeg: sb.iDeg, periodDays: sb.e < 1 ? sb.periodDays : undefined, parentGm: GM_SUN_KM3_S2, source: tx('JPL Küçük Cisimler Veritabanı') } : null;
}

export function buildInfo(e: FocusEntry, system: SolarSystem): BodyInfo {
  const st = S();
  const body = e.body instanceof CelestialBody ? e.body : null;
  const words = TEXT.bodies[e.id] ?? { text: [] };
  let typeKey: string = e.kind;
  if (e.kind === 'planet' && body instanceof Planet) typeKey = body.data.type;
  // Small bodies: a finer type when the data names one (interstellar visitors).
  if (e.kind !== 'planet' && body instanceof Planet && TEXT.types[body.data.type]) typeKey = body.data.type;
  if (e.kind === 'star') typeKey = 'star';
  const info: BodyInfo = {
    id: e.id,
    name: e.name,
    typeLabel: TEXT.types[typeKey] ?? '',
    subtitle: words.subtitle ?? null,
    stats: [],
    compare: [],
    text: words.text,
    fact: words.fact ?? null,
    moons: system.focusables.filter((f) => f.parent === e.id),
    parent: e.parent ? (system.focusables.find((p) => p.id === e.parent) ?? null) : null,
    perihelionJd: null,
    lookNote: lookNote(e.id, e.kind),
  };
  const stats = info.stats;
  if (e.kind === 'craft') {
    const def = SPACECRAFT.find((c) => c.id === e.id);
    if (!def) return info;
    const p = strings().panel;
    info.typeLabel = p.craftTypes[def.kind];
    info.subtitle = def.status;
    info.text = def.text;
    info.fact = def.fact;
    info.craft = true;
    if (def.id === 'hubble') info.live = 'hubble';
    if (def.id === 'jwst') info.live = 'webb';
    if (def.id === 'curiosity' || def.id === 'perseverance') info.rover = def.id;
    info.source = 'glb' in def.model ? p.craftSources : p.craftSourcesSchematic;
    stats.push(
      { label: st.agency, value: def.agency },
      { label: st.launch, value: date(new Date(def.launch + 'T12:00:00Z')) },
      ...(def.massKg ? [{ label: st.mass, value: `${num(def.massKg, 0)} kg` }] : []),
      { label: st.size, value: `${def.approx ? '~' : ''}${num(def.sizeM, Number.isInteger(def.sizeM) ? 0 : 1)} m` },
    );
    if (def.landed) {
      const l = def.landed;
      const deg = (v: number, pos: string, neg: string) => `${num(Math.abs(v), 2)}°${v >= 0 ? pos : neg}`;
      stats.push({ label: tx('İniş yeri'), value: `${l.site} · ${deg(l.latDeg, tx('K'), tx('G'))}, ${deg(l.lonDeg, tx('D'), tx('B'))}` });
    }
    return info;
  }
  const f = FACTS[e.id] as Record<string, number> | undefined;

  if (e.kind === 'star' && f) {
    stats.push(
      { label: st.diameter, value: `${num(f.radiusKm * 2, 0)} km` },
      { label: st.mass, value: kg(f.mass1e24kg) },
      { label: st.surfaceTemp, value: `${num(f.effectiveTempK, 0)} K` },
      { label: st.coreTemp, value: tx`${sig(f.centralTempK / 1e6, 3)} milyon K` },
      { label: st.rotation, value: hours(f.rotationHours) },
      { label: st.gravity, value: gravityText(f.gravity) },
    );
    info.compare = comparisons(f.radiusKm * 2, f.mass1e24kg, f.gravity);
    return info;
  }

  if (e.kind === 'planet' && f) {
    stats.push(
      { label: st.diameter, value: `${num(f.diameterKm, 0)} km` },
      { label: st.mass, value: kg(f.mass1e24kg) },
      { label: st.distanceSun, value: km(f.distance1e6km * 1e6) },
      { label: st.orbit, value: period(f.orbitalPeriodDays) },
      { label: st.day, value: hours(f.dayHours) },
      { label: st.temp, value: tempC(f.meanTempC) },
      { label: st.gravity, value: gravityText(f.gravity) },
      { label: st.moons, value: num(f.moons, 0) },
    );
    info.compare = comparisons(f.diameterKm, f.mass1e24kg, f.gravity);
    return info;
  }

  if (e.kind === 'moon' && body) {
    const parent = system.focusables.find((p) => p.id === e.parent);
    if (parent) info.subtitle = strings().panel.moonOf(lang === 'tr' ? genitive(parent.name) : parent.name);
    if (e.id === 'moon' && f) {
      // Earth's Moon is on the NASA fact sheet itself.
      stats.push(
        { label: st.diameter, value: `${num(f.diameterKm, 0)} km` },
        { label: st.mass, value: kg(f.mass1e24kg) },
        { label: st.distanceEarth, value: km(f.distance1e6km * 1e6) },
        { label: st.orbit, value: period(f.orbitalPeriodDays) },
        { label: st.temp, value: tempC(f.meanTempC) },
        { label: st.gravity, value: gravityText(f.gravity) },
      );
      info.compare = comparisons(f.diameterKm, f.mass1e24kg, f.gravity);
      return info;
    }
    const sat = SATS.find((s) => s.name === (body.desc as { jplName?: string }).jplName) as
      | (SatelliteRecord & { gm?: number | null })
      | undefined;
    if (sat) {
      const radius = sat.meanRadiusKm ?? body.desc.radiusKm.equatorial;
      const massKg = sat.gm ? (sat.gm * 1e9) / G : null;
      const gravity = sat.gm ? (sat.gm / (radius * radius)) * 1000 : null;
      stats.push({ label: body.desc.triaxialKm ? st.size : st.diameter, value: body.desc.triaxialKm ? sizeText(body) : `${num(radius * 2, 0)} km` });
      if (massKg) stats.push({ label: st.mass, value: `${sci(massKg, 4)} kg` });
      stats.push({ label: st.distanceParent, value: km(sat.aKm) });
      const retro = sat.iDeg > 90 ? ` (${strings().panel.retrograde})` : '';
      stats.push({ label: st.orbit, value: period(sat.periodDays) + retro });
      const off = moonErrorDeg(body.id);
      if (off !== null) stats.push({ label: tx('Yörüngedeki yeri'), value: tx`JPL hesabından (±${num(Math.max(off, 0.1), 1)}°)` });
      else if (body.id !== 'moon') stats.push({ label: tx('Yörüngedeki yeri'), value: tx('ölçülmüş zamanı yok, temsilî') });
      if (gravity) stats.push({ label: st.gravity, value: gravityText(gravity) });
      info.compare = comparisons(radius * 2, massKg ? massKg / 1e24 : null, gravity);
    }
    return info;
  }

  if (e.kind === 'region' && e.id.startsWith('trojans')) {
    // Jupiter Trojans: ~15,000 known (MPC, 2025); L4 holds about 1.6 times as many as L5.
    info.region = true;
    info.typeLabel = TEXT.types.region ?? '';
    stats.push(
      { label: tx('Konum'), value: e.id === 'trojans-l4' ? tx('Jüpiter’in 60° önünde (L4)') : tx('Jüpiter’in 60° arkasında (L5)') },
      { label: tx('Güneş’e uzaklık'), value: tx('~5,2 AU (Jüpiter’le aynı)') },
      { label: tx('Bilinen asteroit'), value: tx('~15.000 (iki sürü birlikte)') },
      { label: tx('Dolanma süresi'), value: tx('11,9 yıl') },
    );
    info.source = tx('Veriler: Minor Planet Center, NASA Lucy');
    return info;
  }
  if (e.kind === 'region' && e.id.startsWith('lagrange-')) {
    // Distances: L1/L2 ~1.5 million km (0.01 AU) from Earth; L3 ~1 AU beyond the Sun; L4/L5 60° along the orbit.
    info.region = true;
    info.typeLabel = TEXT.types.region ?? '';
    const n = Number(e.id.slice(-1));
    const where = [
      tx('Dünya’dan Güneş’e doğru ~1,5 milyon km'),
      tx('Dünya’nın arkasında, Güneş’e karşı ~1,5 milyon km'),
      tx('Güneş’in öbür yanında, Dünya’nın yörüngesinde'),
      tx('Dünya’nın yörüngede 60° önünde'),
      tx('Dünya’nın yörüngede 60° arkasında'),
    ][n - 1];
    const who = [
      tx('SOHO, DSCOVR, Aditya-L1 (Güneş’i kesintisiz izler)'),
      tx('Webb, Gaia, Euclid (Güneş, Dünya ve Ay hep aynı yanda)'),
      tx('Yok: Güneş’in ardında, Dünya’dan hiç görülmez'),
      tx('2010 TK7 ve 2020 XL5: Dünya’nın Truva asteroitleri'),
      tx('Bilinen bir Truva asteroidi yok; ESA’nın Vigil aracı 2031’de gidecek'),
    ][n - 1];
    stats.push(
      { label: tx('Konum'), value: where },
      { label: n <= 2 ? tx('Orada') : n === 4 ? tx('Orada bulunanlar') : tx('Durum'), value: who },
      { label: tx('Denge'), value: n <= 3 ? tx('Kararsız: araçlar birkaç haftada bir yön düzeltir') : tx('Kararlı: cisimler noktanın çevresinde salınır') },
    );
    info.source = tx('Euler 1767, Lagrange 1772; görevler: NASA, ESA, ISRO');
    return info;
  }
  if (e.kind === 'region' && (e.id === 'asteroid-belt' || e.id === 'kuiper-belt')) {
    // Counts: JPL Small-Body Database, December 2026 (classes IMB + MBA + OMB; TNO).
    // Masses: Pitjeva & Pitjev 2018 (main belt 4.0e-4, Kuiper belt ~0.02 Earth masses).
    info.region = true;
    const main = e.id === 'asteroid-belt';
    stats.push(
      { label: tx('Güneş’e uzaklık'), value: main ? tx('~2,1–3,3 AU (Mars ile Jüpiter arası)') : tx('~30–55 AU (Neptün’ün ötesi)') },
      { label: tx('Kataloglanan cisim'), value: main ? tx('~1,5 milyon') : tx('~9.300') },
      { label: tx('Çizilen'), value: main ? tx('En büyük 24.000’e kadar, gerçek yörüngeleriyle') : tx('Yörüngesi iyi bilinen 3.600’e kadar') },
      { label: tx('Toplam kütle'), value: main ? tx('Ay’ın ~%3’ü') : tx('Dünya’nın ~%2’si (tahmin)') },
    );
    info.source = tx('Veriler: NASA/JPL Küçük Cisimler Veritabanı; Pitjeva ve Pitjev 2018');
    return info;
  }
  if (e.kind === 'region' && e.id === 'oort') {
    info.region = true;
    stats.push(
      { label: tx('İç kenar (Hills bulutu)'), value: tx('~2.000 AU') },
      { label: tx('Dış kenar'), value: tx('~100.000 AU (1,6 ışık yılı)') },
      { label: tx('Cisim sayısı'), value: tx('1 km’den büyük yüz milyarlarca (tahmin)') },
      { label: tx('Toplam kütle'), value: tx('Birkaç Dünya kütlesi (tahmin)') },
    );
    info.source = tx('Tahminler: Oort 1950; Dones ve ark. 2004. Doğrudan gözlenmedi.');
    return info;
  }
  if (e.kind === 'region') {
    // Voyager crossings: Stone et al. 2005, 2008, 2013; Burlaga et al. 2019.
    info.region = true;
    stats.push(
      { label: tx('Sonlanma şoku'), value: tx('94 AU (Voyager 1, 2004) · 84 AU (Voyager 2, 2007)') },
      { label: tx('Heliyopoz'), value: tx('121,6 AU (Voyager 1, 2012) · 119 AU (Voyager 2, 2018)') },
    );
    info.source = tx('Veriler: Voyager (NASA/JPL), IBEX');
    return info;
  }
  const sb = SMALL[e.id];
  if (e.id === 'apophis') {
    // The 2029 Earth pass (JPL Horizons), watched at an hour a second.
    info.earthLive = true;
    info.perihelionJd = APOPHIS_PASS_JD;
    info.passageLeadDays = 2;
    info.passageNote = strings().panel.watchPassNote;
  }
  if ((e.kind === 'dwarf' || e.kind === 'asteroid' || e.kind === 'comet') && sb && body) {
    const peri = TEXT.cometPerihelia?.[e.id];
    if (sb.e >= 1) {
      // Open orbit: it passes once. Speed far from the Sun: v∞ = √(GM☉ / |a|).
      const q = Math.abs(sb.aAu) * (sb.e - 1);
      const vInf = Math.sqrt(GM_SUN_KM3_S2 / (Math.abs(sb.aAu) * KM_PER_AU));
      stats.push(
        { label: st.size, value: sizeText(body) },
        { label: st.perihelion, value: au(q) },
        { label: st.eccentricity, value: fixed(sb.e, 3) },
        { label: st.vInfinity, value: `${fixed(vInf, 1)} km/s` },
      );
      if (peri) stats.push({ label: st.perihelionPassage, value: date(new Date(peri.last + 'T12:00:00Z')) });
      if (e.kind !== 'comet') info.passageNote = strings().panel.watchPassageNoteNoTail;
      info.perihelionJd = (sb as { perihelionJd?: number }).perihelionJd ?? null;
      return info;
    }
    if (e.kind === 'comet') {
      const q = sb.aAu * (1 - sb.e);
      const Q = sb.aAu * (1 + sb.e);
      stats.push(
        { label: st.size, value: sizeText(body) },
        { label: st.orbit, value: period(sb.periodDays) },
        { label: st.perihelion, value: au(q) },
        { label: st.aphelion, value: au(Q) },
      );
      // Perihelion dates come from published ephemerides: propagating fixed
      // osculating elements ignores planetary perturbations (off by months).
      info.perihelionJd = (sb as { perihelionJd?: number }).perihelionJd ?? null;
      if (peri) {
        stats.push({ label: st.lastPerihelion, value: date(new Date(peri.last + 'T12:00:00Z')) });
        if (peri.next) stats.push({ label: st.nextPerihelion, value: date(new Date(peri.next + 'T12:00:00Z')) });
      }
      return info;
    }
    const diameter = f?.diameterKm ?? null;
    stats.push({ label: body.desc.triaxialKm ? st.size : st.diameter, value: diameter ? `${num(diameter, 0)} km` : sizeText(body) });
    if (f?.mass1e24kg) stats.push({ label: st.mass, value: kg(f.mass1e24kg) });
    stats.push({ label: st.distanceSun, value: au(sb.aAu) });
    stats.push({ label: st.orbit, value: period(sb.periodDays) });
    if (sb.rotationHours) stats.push({ label: st.day, value: hours(sb.rotationHours) });
    if (f?.meanTempC !== undefined && f?.meanTempC !== null) stats.push({ label: st.temp, value: tempC(f.meanTempC) });
    if (f?.gravity) stats.push({ label: st.gravity, value: gravityText(f.gravity) });
    const moons = TEXT.dwarfMoons[e.id];
    if (moons !== undefined) stats.push({ label: st.moons, value: num(moons, 0) });
    info.compare = comparisons(diameter ?? body.desc.radiusKm.equatorial * 2, f?.mass1e24kg ?? null, f?.gravity ?? null);
  }
  return info;
}
