import measured from '../data/generated/science.json';
import { H0, OMEGA_M, comovingMpc } from '../config/universe';
import type { ClusterDef, DeepDef, NebulaDef, PlanetDef, PulsarSpin, StarDef } from '../config/deepsky';
import type { ExtraDef } from '../config/extragalactic';
import { LANIAKEA_GALAXIES } from '../config/laniakea';
import { FRAME } from '../universe/catalog/paint';
import * as F from '../physics/formulas';
import { trueSize } from '../galaxy/objects/trueSize';
import { tx } from '../i18n/core.ts';
import { chartHtml, type ChartRef } from './charts';
import { cosmoHtml } from './scienceTools';
import { au, fixed, num, period, sci, sig } from './format';

/**
 * The "Bilimsel" tab of the cards: what was measured, with its error margin and paper
 * (science.json, scripts/build-science.mjs), and what follows from it, with the equation and the
 * numbers put in. Every row says which of the two it is, and what is only drawn that way.
 */

export type Status = 'measured' | 'derived' | 'drawn';
const STATUS: Record<Status, string> = { measured: tx('ölçüldü'), derived: tx('hesaplandı'), drawn: tx('temsilî') };

type Cited = readonly [...number[], string];
interface Measured {
  dist?: readonly [value: number, minus: number, plus: number, ref: string, method: string];
  plx?: readonly [number, number, string];
  rv?: readonly [number, number, string];
  vcmb?: readonly [number, string];
  z?: Cited;
  m500?: readonly [number, string];
  hole?: Cited;
}
const OBJECTS = measured.objects as unknown as Record<string, Measured>;
const PLANETS = measured.planets as unknown as Record<string, Partial<Record<'period' | 'radius' | 'mass' | 'msini', readonly [number, number, number, string]>>>;
const REFS = measured.refs as Record<string, { label: string; url: string }>;

export interface Row {
  label: string;
  value: string;
  status: Status;
  /** Paper (key of science.json's refs), or a source in words. */
  ref?: string;
  source?: string;
}
export interface Equation {
  title: string;
  /** Symbols, and the same with the numbers in. */
  law: string;
  worked: string;
  /** What to make of it. */
  note?: string;
}
export interface Sheet {
  rows: Row[];
  equations: Equation[];
  /** Where it stands among the others of its kind. */
  chart?: ChartRef;
  /** Redshift: opens the "other H₀ and Ωₘ" block. */
  z?: number;
}

const METHOD: Record<string, string> = {
  plx: tx('paralaks'),
  fit: tx('Gaia paralaksı ve yıldız hareketleri'),
  kin: tx('kalıntının hızı ve soğurması'),
  ceph: tx('Sefe değişenleri'),
  trgb: tx('kırmızı dev kolunun ucu'),
  maser: tx('su maseri'),
  sbf: tx('yüzey parlaklığı dalgalanması'),
  sn: tx('Tip Ia süpernova'),
  tf: tx('Tully–Fisher ilişkisi'),
  fp: tx('temel düzlem'),
  mean: tx('birkaç yöntemin ortalaması'),
};

/** A value to the digits its error allows: "787,6 ± 27", or "14,32 +0,08 −0,20". */
export function withError(v: number, minus?: number, plus?: number, f: (x: number) => string = (x) => (minus && plus ? fixed(x, digits(minus, plus)) : num(x, 4))): string {
  if (!minus || !plus) return f(v);
  return Math.abs(minus - plus) <= 0.15 * Math.max(minus, plus) ? `${f(v)} ± ${f(Math.max(minus, plus))}` : `${f(v)} +${f(plus)} −${f(minus)}`;
}
const digits = (a?: number, b?: number) => {
  const e = Math.min(a ?? Infinity, b ?? Infinity);
  return Math.max(0, Math.min(6, 1 - Math.floor(Math.log10(e))));
};
/** Parsecs with their errors, in the unit that reads best. */
function parsecs(v: number, minus?: number, plus?: number): string {
  const [k, unit] = v >= 1e6 ? [1e6, 'Mpc'] : v >= 1e4 ? [1e3, 'kpc'] : [1, 'pc'];
  return `${minus && plus ? withError(v / k, minus / k, plus / k) : sig(v / k, 4)} ${unit}`;
}
/** A black hole's mass, plain or as a power of ten. */
const mass = (v: number, minus?: number, plus?: number): string => {
  if (v < 1e4) return `${withError(v, minus, plus)} M☉`;
  const e = 10 ** Math.floor(Math.log10(v));
  return `${minus && plus ? `(${withError(v / e, minus / e, plus / e)})` : sig(v / e, 3)} × ${sci(e, 1).replace(/^1 × /, '')} M☉`;
};
const refOf = (c: readonly unknown[] | undefined) => c?.[c.length - 1] as string | undefined;
const errs = (c: Cited): [number | undefined, number | undefined] => [c.length > 2 ? (c[1] as number) : undefined, c.length > 3 ? (c[2] as number) : c.length > 2 ? (c[1] as number) : undefined];

export interface Subject {
  /** Keys it may have in the table, the most exact first. */
  ids: readonly string[];
  name?: string;
  ra?: number;
  dec?: number;
  distPc?: number;
  z?: number;
  def?: DeepDef | ExtraDef;
  /** The one body of a system the card is about. */
  star?: StarDef;
  planet?: { def: PlanetDef; host: StarDef; id: string };
  hole?: boolean;
  /** Its mass, for a hole without a def of its own (Sgr A*). */
  holeMass?: number;
  /** Whose place on the sky it has, where that is another catalogue. */
  placedBy?: string;
  /** Its distance with the error, for a thing that is not in science.json. */
  dist?: Measured['dist'];
  /** Whose catalogue it comes from, when no paper of its own is known. */
  source?: string;
  /** A place on the map without a body: a wall, a void. */
  region?: boolean;
}

/** The distance and its larger error (pc), for the measuring tool. */
export function distanceError(ids: readonly string[]): number | undefined {
  const d = ids.map((i) => OBJECTS[i]?.dist).find(Boolean);
  return d && Math.max(d[1], d[2]);
}

export function sheetOf(s: Subject): Sheet {
  const m: Measured = Object.assign({}, ...[...s.ids].reverse().map((i) => OBJECTS[i] ?? {}));
  const rows: Row[] = [];
  const equations: Equation[] = [];
  const row = (label: string, value: string, status: Status, ref?: string, source?: string) => rows.push({ label, value, status, ref, source });
  if (s.planet) {
    return { rows, equations, chart: planetSheet(s.planet, rows, equations) };
  }

  // ---- Where it is ------------------------------------------------------------------------
  if (s.ra !== undefined && s.dec !== undefined) {
    const a = F.sexagesimal(s.ra / 15, 1);
    const d = F.sexagesimal(s.dec, 0);
    const [l, b] = F.galactic(s.ra, s.dec);
    const sep = (x: string) => x.replace('.', num(0.1, 1).charAt(1));
    row(tx('Sağ açıklık · dik açıklık (J2000)'), `${tx`${a.a}sa ${a.b}dk ${sep(a.c)}sn`} · ${d.sign}${d.a}° ${d.b}′ ${d.c}″`, s.region ? 'derived' : 'measured', undefined, s.region ? tx('bölgenin ortası') : (s.placedBy ?? s.source));
    row(tx('Galaktik boylam · enlem'), `l ${num(l, 2)}° · b ${num(b, 2)}°`, 'derived');
  }
  const dist = m.dist ?? s.dist;
  if (m.plx) row(tx('Paralaks'), `${withError(m.plx[0], m.plx[1], m.plx[1])} mas`, 'measured', m.plx[2]);
  if (dist) {
    row(tx`Uzaklık (${METHOD[dist[4]]})`, parsecs(dist[0], dist[1], dist[2]), dist[4] === 'plx' ? 'derived' : 'measured', dist[3]);
    // The map keeps one distance for each thing: say so where the measurement is clearly another.
    if (s.distPc && Math.abs(s.distPc - dist[0]) > 2 * Math.max(dist[1], dist[2], dist[0] * 0.02)) row(tx('Haritada çizilen uzaklık'), parsecs(s.distPc), 'measured', undefined, tx('kartın Özet bölümündeki değer; ölçümler birbirinden ayrılıyor'));
  } else if (s.distPc && !s.region && !(m.z || s.z)) row(tx('Uzaklık'), parsecs(s.distPc), 'measured', undefined, s.source ?? tx('hata payı bu kaynaklarda yok'));
  if (m.rv) row(tx('Dikine hız'), `${withError(m.rv[0], m.rv[1], m.rv[1])} km/s`, 'measured', m.rv[2]);
  if (m.vcmb) row(tx('Uzaklaşma hızı (CMB’ye göre)'), `${num(m.vcmb[0], 0)} km/s`, 'measured', m.vcmb[1]);

  if (m.plx) {
    equations.push({ title: tx('Paralakstan uzaklık'), law: 'd = 1 / ϖ', worked: `1000 / ${sig(m.plx[0], 5)} mas = ${sig(F.parallaxPc(m.plx[0]), 4)} pc`, note: tx('Dünya Güneş’in çevresinde dönerken yıldız gökyüzünde ϖ kadar kayar.') });
  } else if (dist && dist[0] > 2e4) {
    const mu = F.distanceModulus(dist[0]);
    equations.push({ title: tx('Uzaklık modülü'), law: 'm − M = 5 log₁₀(d / 10 pc)', worked: `5 log₁₀(${sci(dist[0] / 10, 3)}) = ${num(mu, 2)} ${tx('kadir')}`, note: tx('Görünen parlaklık ile gerçek parlaklık arasındaki fark uzaklığı verir.') });
  }

  // ---- Redshift ------------------------------------------------------------------------------
  const z = (m.z?.[0] as number | undefined) ?? s.z;
  if (z !== undefined) {
    row(tx('Kırmızıya kayma'), `z = ${m.z ? withError(z, ...errs(m.z)) : sig(z, 4)}`, 'measured', refOf(m.z), m.z ? undefined : tx('haritanın kullandığı değer'));
    redshift(z, rows, equations);
  }
  if (m.m500 && !s.hole) row(tx('Kütle (M₅₀₀, X-ışınından)'), mass(m.m500[0]), 'derived', m.m500[1]);

  // ---- What it is -------------------------------------------------------------------------------
  const d = s.def;
  const at = dist?.[0] ?? s.distPc;
  // Far away the map's distance is today's; angles go by the distance when the light set out.
  const far = z !== undefined && z >= 0.1 ? 1 + z : 1;
  const holeMass = s.holeMass ?? holeOf(d);
  if (holeMass && (s.hole || !(d && 'kind' in d && d.kind === 'cluster'))) {
    const M = (m.hole?.[0] as number | undefined) ?? holeMass;
    row(tx('Kara deliğin kütlesi'), m.hole ? mass(M, ...errs(m.hole)) : mass(M), 'measured', refOf(m.hole), m.hole ? undefined : tx('hata payı bu kaynaklarda yok'));
    blackHole(M, at, far, equations);
  }
  if (!s.hole) {
    if (s.star && !s.star.blackHole) (s.star.pulsar ? spin(s.star.pulsar, rows, equations) : star(s.star, rows, equations));
    else if (d && 'kind' in d) {
      if (d.kind === 'pulsar') spin(d.spin, rows, equations);
      else if (d.kind === 'nebula' && d.pulsar) spin(d.pulsar, rows, equations);
      else if (d.kind === 'system') {
        const main = d.stars.find((x) => !x.blackHole && !x.pulsar);
        if (main && d.stars.length === 1) star(main, rows, equations);
        if (d.orbit) {
          const { aAu, periodYears } = d.orbit;
          row(tx('Yörünge'), tx`a = ${au(aAu)} · e = ${num(d.orbit.e, 3)} · P = ${period(periodYears * 365.25)}`, 'measured');
          equations.push({ title: tx('Kepler’in üçüncü yasası'), law: 'M₁ + M₂ = a³ / P²', worked: `${sig(aAu, 4)}³ / ${sig(periodYears, 4)}² = ${sig(F.keplerMassSun(aAu, periodYears), 3)} M☉`, note: tx`Kartta kullanılan kütlelerin toplamı: ${sig(d.stars.reduce((t, x) => t + x.massSun, 0), 3)} M☉.` });
        }
      }
    }
    if (d && at) width(d, at, far, rows, equations);
  }
  let chart: ChartRef | undefined;
  const lone = s.star ?? (d && 'kind' in d && d.kind === 'system' && d.stars.length === 1 ? d.stars[0] : undefined);
  if (lone && !s.hole && !lone.blackHole && !lone.pulsar && lone.unmeasured !== 'assumed' && lone.radiusSun > 0 && lone.tempK > 0) chart = { kind: 'hr', name: lone.name, x: lone.tempK, y: F.luminositySun(lone.radiusSun, lone.tempK) };
  else if (m.vcmb && dist && dist[0] > 2e6 && m.vcmb[0] > 0) chart = { kind: 'hubble', name: s.name ?? (d && 'short' in d ? d.short : ''), x: dist[0] / 1e6, y: m.vcmb[0] };
  const drawn = drawnOf(d, s.hole);
  if (drawn && !s.region) row(tx('Görüntü'), drawn, 'drawn');
  return { rows, equations, chart, z: s.hole ? undefined : z };
}

function holeOf(d: DeepDef | ExtraDef | undefined): number | undefined {
  if (!d) return undefined;
  if ('hole' in d) return d.hole?.massSun;
  if (!('kind' in d)) return undefined;
  if (d.kind === 'cluster') return (d as ClusterDef).blackHoleMassSun;
  return d.kind === 'system' ? d.stars.find((x) => x.blackHole)?.massSun : undefined;
}

function redshift(z: number, rows: Row[], equations: Equation[]): void {
  const v = z * F.C_KMS;
  if (z < 0.1) {
    equations.push({ title: tx('Hubble yasası'), law: 'd ≈ c z / H₀', worked: `${num(v, 0)} km/s / ${H0} = ${sig(v / H0, 3)} Mpc`, note: tx`H₀ = ${H0} km/s/Mpc alındı; ölçümler 67 ile 73 arasında değişiyor.` });
    return;
  }
  const d = comovingMpc(z);
  rows.push({ label: tx('Işığın yolda geçirdiği süre'), value: tx`${num(F.lookbackGyr(z, H0, OMEGA_M), 2)} milyar yıl`, status: 'derived' });
  equations.push(
    { title: tx('Bugünkü uzaklık'), law: 'd = (c / H₀) ∫₀ᶻ dz′ / √(Ωₘ(1+z′)³ + Ω_Λ)', worked: `z = ${sig(z, 4)} → ${num(d, 0)} Mpc`, note: tx`Düz evren: H₀ = ${H0} km/s/Mpc, Ωₘ = ${num(OMEGA_M)}, Ω_Λ = ${num(1 - OMEGA_M)}.` },
    { title: tx('Evrenin o günkü boyu'), law: 'a = 1 / (1 + z)', worked: `1 / ${sig(1 + z, 4)} = ${sig(1 / (1 + z), 3)}`, note: tx('Işık yola çıktığında galaksiler arası uzaklıklar bugünkünün bu kadarıydı.') },
  );
}

function blackHole(M: number, pc: number | undefined, far: number, equations: Equation[]): void {
  const rs = F.schwarzschildKm(M);
  const size = (km: number) => (km > 3e7 ? au(km / 149_597_870.7) : `${sig(km, 3)} km`);
  equations.push({ title: tx('Olay ufkunun yarıçapı'), law: 'r = 2 G M / c²', worked: `${sig(2.953, 4)} km × ${M < 1e4 ? sig(M, 3) : sci(M, 3)} = ${size(rs)}`, note: tx('Dönmeyen bir kara delik için. Dönüyorsa ufuk daha küçüktür.') });
  if (!pc) return;
  const w = F.shadowUas(M, pc / far);
  equations.push({ title: tx('Gölgenin gökyüzündeki çapı'), law: far > 1 ? 'θ = √27 · 2 G M (1 + z) / (c² d)' : 'θ = √27 · 2 G M / (c² d)', worked: `${w >= 0.01 ? sig(w, 3) : sci(w, 2)} ${tx('mikroyay saniyesi')}`, note: w > 30 ? tx('Olay Ufku Teleskobu’nun ayırabildiği büyüklükte.') : tx('Olay Ufku Teleskobu’nun ayırabildiği ~20 mikroyay saniyesinden küçük.') });
}

const HOW: Record<'measured' | 'derived' | 'assumed', { status: Status; source: string }> = {
  measured: { status: 'measured', source: tx('hata payı bu kaynaklarda yok') },
  derived: { status: 'derived', source: tx('renginden, tayf türünden, parlaklığından ya da kütlesinden') },
  assumed: { status: 'drawn', source: tx('ölçülmedi; görüntü için tahmin edildi') },
};

function star(s: StarDef, rows: Row[], equations: Equation[]): void {
  if (!(s.radiusSun > 0 && s.tempK > 0)) return;
  rows.push({ label: tx('Sıcaklık · yarıçap'), value: `${num(s.tempK, 0)} K · ${sig(s.radiusSun, 3)} R☉`, ...HOW[s.unmeasured ?? 'measured'] });
  if (s.unmeasured === 'assumed') return;
  const L = F.luminositySun(s.radiusSun, s.tempK);
  const peak = F.wienNm(s.tempK);
  equations.push(
    { title: tx('Işıma gücü (Stefan–Boltzmann)'), law: 'L = 4π R² σ T⁴', worked: `${sig(s.radiusSun, 3)}² × (${num(s.tempK, 0)} / ${num(F.T_SUN_K, 0)})⁴ = ${L >= 1e5 || L < 1e-3 ? sci(L, 3) : sig(L, 3)} L☉` },
    { title: tx('En parlak olduğu dalga boyu (Wien)'), law: 'λ = b / T', worked: `${num(2_897_772, 0)} nm K / ${num(s.tempK, 0)} K = ${num(peak, 0)} nm`, note: peak < 380 ? tx('Morötesi: gözle görülmez.') : peak > 750 ? tx('Kızılötesi: gözle görülmez.') : tx('Görünür ışıkta.') },
  );
}

function spin(p: PulsarSpin, rows: Row[], equations: Equation[]): void {
  rows.push({ label: tx('Dönme süresi'), value: p.periodS < 1 ? `${sig(p.periodS * 1000, 5)} ms` : tx`${sig(p.periodS, 5)} sn`, status: 'measured' });
  equations.push(
    { title: tx('Dağılmaması için en düşük yoğunluk'), law: 'ρ > 3π / (G P²)', worked: `${sci(F.spinDensity(p.periodS), 2)} kg/m³`, note: p.periodS < 1 ? tx('Beyaz cüceler ~10⁹ kg/m³ yoğunluğunda: kısa dönme süresi bir nötron yıldızını gösterir.') : undefined },
    { title: tx('Işık silindirinin yarıçapı'), law: 'r = c P / 2π', worked: `${sig(F.lightCylinderKm(p.periodS), 3)} km`, note: tx('Yıldızla birlikte dönen manyetik alan burada ışık hızına ulaşır.') },
  );
}

/** A galaxy of the full list: its picture is painted, not photographed. */
const painted = (d: DeepDef | ExtraDef): boolean => !('kind' in d) && !!d.image?.file.startsWith('painted/');
/** Too few stars in the survey to match them: the archive's own field and turn. */
const BY_ARCHIVE: ReadonlySet<string> = new Set(['eso137', 'eso510', 'ngc7252']);
function matchedBy(d: DeepDef | ExtraDef): string {
  if (painted(d)) return 'OpenNGC';
  if (BY_ARCHIVE.has(d.id)) return tx('fotoğraf arşivinin verdiği alan');
  return LANIAKEA_GALAXIES.some((g) => g.id === d.id) ? tx('gökyüzü taramasıyla eşleştirildi (DSS2, Pan-STARRS ya da Legacy)') : tx('DSS2 taramasıyla eşleştirildi');
}

/** The picture's true width, from its angle on the sky. */
function width(d: DeepDef | ExtraDef, pc: number, far: number, rows: Row[], equations: Equation[]): void {
  const k = trueSize(d as NebulaDef);
  const w = 'kind' in d ? (d as NebulaDef).widthPc : d.image?.widthPc;
  if (k === undefined || !w) return;
  const rad = (w * k) / d.distPc / (painted(d) ? FRAME : 1);
  const deg = (rad * 180) / Math.PI;
  const angle = deg >= 1 ? `${sig(deg, 3)}°` : deg >= 1 / 60 ? `${sig(deg * 60, 3)}′` : `${sig(deg * 3600, 3)}″`;
  rows.push({ label: painted(d) ? tx('Gökyüzündeki boyu') : tx('Fotoğrafın gökyüzündeki genişliği'), value: angle, status: 'measured', source: matchedBy(d) });
  equations.push({ title: tx('Açıdan gerçek genişlik'), law: far > 1 ? 's = θ d / (1 + z)' : 's = θ d', worked: `${sci(rad, 3)} rad × ${parsecs(pc)}${far > 1 ? ` / ${sig(far, 4)}` : ''} = ${parsecs((rad * pc) / far)}` });
}

function planetSheet({ def: p, host, id }: NonNullable<Subject['planet']>, rows: Row[], equations: Equation[]): ChartRef | undefined {
  const m = PLANETS[id] ?? {};
  const none = tx('hata payı bu kaynaklarda yok');
  const put = (label: string, c: readonly [number, number, number, string] | undefined, unit: string, own?: number) => {
    if (c) rows.push({ label, value: `${withError(c[0], c[1], c[2])} ${unit}`, status: 'measured', ref: c[3] });
    else if (own) rows.push({ label, value: `${sig(own, 4)} ${unit}`, status: 'measured', source: none });
  };
  put(tx('Yörünge süresi'), m.period, tx('gün'), p.periodDays);
  if (m.radius) put(tx('Yarıçap'), m.radius, 'R⊕');
  else rows.push({ label: tx('Yarıçap'), value: `${sig(p.radiusEarth, 3)} R⊕`, status: 'derived', source: tx('hata payı bu kaynaklarda yok; geçişi görülmeyen gezegenlerde kütleden tahmin') });
  if (m.mass) put(tx('Kütle'), m.mass, 'M⊕');
  else if (m.msini) put(tx('En az kütle (M sin i)'), m.msini, 'M⊕');
  else if (p.massEarth) rows.push({ label: tx('Kütle'), value: `${sig(p.massEarth, 3)} M⊕`, status: 'measured', source: none });
  const P = (m.period?.[0] ?? p.periodDays) / 365.25;
  equations.push({ title: tx('Yörüngenin boyu (Kepler)'), law: 'a = ∛(M★ P²)', worked: `∛(${sig(host.massSun, 3)} × ${sig(P, 4)}²) = ${au(F.keplerAu(host.massSun, P))}`, note: tx`Kartta: ${au(p.aAu)}.` });
  if (host.tempK > 0 && !host.pulsar) equations.push({ title: tx('Denge sıcaklığı'), law: 'T = T★ √(R★ / 2a) (1 − A)^¼', worked: `${num(F.equilibriumK(host.tempK, host.radiusSun, p.aAu), 0)} K`, note: tx('A = 0,3 (Dünya gibi yansıtan yüzey) ve atmosfersiz sayıldı; gerçek sıcaklık farklı olabilir.') });
  const M = m.mass?.[0];
  const R = m.radius?.[0];
  if (M && R) equations.push({ title: tx('Ortalama yoğunluk'), law: 'ρ = 3 M / (4π R³)', worked: `${num(5514 * (M / R ** 3), 0)} kg/m³`, note: tx('Dünya 5.514, su 1.000 kg/m³: yoğunluk gezegenin neden yapıldığını söyler.') });
  rows.push({ label: tx('Görüntü'), value: tx('yüzeyi ve rengi: hiçbir ötegezegenin yüzeyi görüntülenemedi'), status: 'drawn' });
  // Both measured, not one worked out from the other.
  return M && R ? { kind: 'mr', name: p.name, x: M, y: R } : undefined;
}

/** What in the picture was not observed. */
function drawnOf(d: DeepDef | ExtraDef | undefined, hole?: boolean): string | undefined {
  if (hole) return tx('diskin rengi ve parlaklığı; ışığın bükülmesi denklemlerden');
  if (!d) return undefined;
  if (painted(d)) return tx('kolları, toz şeritleri ve yıldız kümeleri: ölçülen türüne ve boyuna göre çizildi');
  if (!('kind' in d)) return d.image ? tx('derinliği: fotoğraf biçim modeline oturtuldu') : tx('biçimi ve rengi: ölçülen boyuna göre çizildi');
  switch (d.kind) {
    case 'nebula':
      return tx('derinliği ve çevresindeki gaz: fotoğraf biçim modeline oturtuldu');
    case 'system':
      return tx('yüzeylerin görünüşü; boyları ve yörüngeleri ölçümden');
    case 'cluster':
      return tx('yıldızların tek tek yerleri; kümenin boyu ve yıldız dağılımı ölçümden');
    case 'gas':
      return tx('gazın biçimi; yeri ve boyu ölçümden');
    default:
      return tx('ışın demetlerinin görünüşü; dönme süresi ölçümden');
  }
}

// ---- The Solar System's bodies -------------------------------------------------------------------

export interface SolarFigures {
  /** km³/s². */
  /** Name and place among the planets, for the mass–radius chart. */
  planet?: string;
  star?: boolean;
  gm?: number;
  /** Mean radius (km). */
  radiusKm?: number;
  aKm?: number;
  e?: number;
  iDeg?: number;
  periodDays?: number;
  /** What it goes round: km³/s². */
  parentGm?: number;
  source: string;
}

/** km³/s² and km, IAU 2015 / JPL DE440. */
const GM_EARTH = 398_600.4;
const R_EARTH_KM = 6371;

export function solarSheet(s: SolarFigures): Sheet {
  const rows: Row[] = [];
  const equations: Equation[] = [];
  const put = (label: string, value: string) => rows.push({ label, value, status: 'measured', source: s.source });
  if (s.gm) put('GM', `${s.gm >= 1e6 ? sci(s.gm, 4) : sig(s.gm, 5)} km³/s²`);
  if (s.radiusKm) put(tx('Ortalama yarıçap'), `${sig(s.radiusKm, 5)} km`);
  if (s.aKm) put(tx('Yarı büyük eksen (a)'), s.aKm > 2e7 ? au(s.aKm / 149_597_870.7) : `${num(s.aKm, 0)} km`);
  if (s.e !== undefined) put(tx('Dış merkezlik (e)'), num(s.e, 4));
  if (s.iDeg !== undefined) put(tx('Yörünge eğikliği (i)'), `${num(s.iDeg, 2)}°`);
  if (s.gm && s.radiusKm) {
    const [gm, R] = [s.gm, s.radiusKm];
    equations.push(
      { title: tx('Yüzey çekimi'), law: 'g = G M / R²', worked: `${sig(F.gravityMs2(gm, R), 3)} m/s²` },
      { title: tx('Kurtulma hızı'), law: 'v = √(2 G M / R)', worked: `${sig(F.escapeKms(gm, R), 3)} km/s`, note: tx('Yüzeyden bu hızla fırlatılan bir şey geri düşmez.') },
      { title: tx('Ortalama yoğunluk'), law: 'ρ = 3 M / (4π R³)', worked: `${num(F.densityKgM3(gm, R), 0)} kg/m³` },
    );
  }
  if (s.aKm && s.parentGm && (s.e ?? 0) < 1) equations.push({ title: tx('Kepler’in üçüncü yasası'), law: 'P = 2π √(a³ / G M)', worked: period(F.keplerDays(s.aKm, s.parentGm + (s.gm ?? 0))), note: s.periodDays ? tx`Ölçülen: ${period(s.periodDays)}.` : undefined });
  const chart: ChartRef | undefined = s.star
    ? { kind: 'hr', name: tx('Güneş'), x: F.T_SUN_K, y: 1 }
    : s.planet && s.gm && s.radiusKm
      ? { kind: 'mr', name: s.planet, x: s.gm / GM_EARTH, y: s.radiusKm / R_EARTH_KM }
      : undefined;
  return { rows, equations, chart };
}

// ---- Markup -----------------------------------------------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A true minus sign before a number. */
const minus = (s: string) => s.replace(/(^|[\s(])-(?=\d)/g, '$1−');

/** The pane: the measuring row, the measured values, the equations. */
export function sheetHtml(s: Sheet, measure = true): string {
  const from = (r: Row) => {
    const p = r.ref ? REFS[r.ref] : undefined;
    return p ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.label)}</a>` : r.source ? `<span>${esc(r.source)}</span>` : '';
  };
  const rows = s.rows.map((r) => `<div><dt>${esc(r.label)}<i data-st="${r.status}">${STATUS[r.status]}</i></dt><dd>${esc(minus(r.value))}${from(r)}</dd></div>`).join('');
  const eqs = s.equations.map((e) => `<div class="sci-eq"><h4>${esc(e.title)}</h4><p class="sci-law">${esc(e.law)}</p><p class="sci-num">${esc(minus(e.worked))}</p>${e.note ? `<p class="sci-note">${esc(e.note)}</p>` : ''}</div>`).join('');
  const cosmo = s.z && s.z > 0.003 ? cosmoHtml(s.z) : '';
  const save = rows ? `<div class="sci-save"><button type="button" class="sci-btn" data-csv>${tx('CSV indir')}</button></div>` : '';
  return `${measure ? '<div class="sci-measure" data-measure></div>' : ''}${chartHtml(s.chart)}${rows ? `<dl class="sci">${rows}</dl>` : ''}${eqs}${cosmo}${save}`;
}
