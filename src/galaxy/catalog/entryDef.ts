import { AU_PER_PC, SUN_RADIUS_AU, type DeepDef, type Facts, type NebulaDef, type PlanetDef, type PulsarSpin, type StarDef, type SystemDef } from '../../config/deepsky';
import { PC_PER_LY } from '../../config/galaxy';
import { locale, tx } from '../../i18n/core.ts';
import { CATALOGS, type CatalogEntry } from './catalogs';

/**
 * A catalogue entry as something the galaxy view can draw and explain: the same objects the hand-made
 * destinations use, sized, coloured and timed by the catalogue's numbers. What the catalogue does not say
 * is worked out from physics where it can be, drawn for the look where it cannot, and named on the card.
 */
type Drawn = Exclude<DeepDef, NebulaDef>;

/** At most this many significant digits, in the reader's way. */
const n = (x: number, digits = 3): string => Number(x.toPrecision(digits)).toLocaleString(locale, { maximumFractionDigits: 8 });
const whole = (x: number): string => Math.round(x).toLocaleString(locale);
/** A large multiple in words ("30 trilyon"). */
const big = (x: number): string => {
  const words: [number, (v: string) => string][] = [
    [1e15, (v) => tx`${v} katrilyon`],
    [1e12, (v) => tx`${v} trilyon`],
    [1e9, (v) => tx`${v} milyar`],
    [1e6, (v) => tx`${v} milyon`],
  ];
  const w = words.find(([k]) => x >= k);
  return w ? w[1](n(x / w[0], 2)) : n(x, 2);
};
const ly = (pc: number, digits = 2): string => tx`${n(pc / PC_PER_LY, digits)} ışık yılı`;

/** 0..1, the same every time for an entry. */
const pickOf = (e: CatalogEntry) => {
  let h = 0x811c9dc5;
  for (const c of e.name) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return (k: number) => {
    let x = Math.imul(h ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
  };
};

const years = (yr: number): string => (yr >= 1e9 ? tx`${n(yr / 1e9, 2)} milyar yıl` : yr >= 1e6 ? tx`${n(yr / 1e6, 2)} milyon yıl` : tx`${n(yr, 2)} yıl`);

/** Semi-major axis (AU) from the period (days) and the total mass (suns). */
const keplerAu = (days: number, mass: number) => Math.cbrt(mass * (days / 365.25) ** 2);
/** Roche lobe of the lighter star over the separation (Paczyński 1971): a star that spills gas fills it. */
const roche = (q: number) => 0.462 * Math.cbrt(q / (1 + q));

const TEMP: Record<string, number> = { O: 36_000, B: 18_000, A: 8600, F: 6700, G: 5700, K: 4600, M: 3300, L: 1900, T: 1200, W: 60_000 };
/** Temperature from the start of a spectral type ("K2-7V"). */
const tempOf = (spt: string): number | null => {
  const m = /([OBAFGKMLTW])\s*(\d(?:\.\d)?)?/.exec(spt);
  if (!m) return null;
  const order = 'OBAFGKMLT';
  const t = TEMP[m[1]];
  const next = TEMP[order[order.indexOf(m[1]) + 1]];
  return next && m[2] ? t * (next / t) ** ((Number(m[2]) - 3) / 10) : t;
};

const SHAPE = () => tx('Yeri, uzaklığı ve büyüklüğü katalogdan. Bu cismi yakından gösterecek ayrıntıda bir görüntü kullanılmadı: gazın ince dokusu, biçimi ve renkleri, türüne göre çizilmiş bir temsildir.');

type Base = Pick<Drawn, 'id' | 'name' | 'short' | 'ra' | 'dec' | 'distPc'>;
const base = (e: CatalogEntry): Base => ({ id: e.id, name: e.title, short: e.title, ra: e.ra, dec: e.dec, distPc: e.distPc });
const type = (kind: string, e: CatalogEntry) => `${kind} · ${CATALOGS[e.kind].source}`;
type Stat = readonly [string, string];

export function entryDef(e: CatalogEntry): Drawn {
  switch (e.kind) {
    case 'holes':
      return hole(e);
    case 'globulars':
      return globular(e);
    case 'open':
      return open(e);
    case 'remnants':
      return remnant(e);
    case 'planetaries':
      return planetary(e);
    case 'hii':
      return ionised(e);
    case 'pulsars':
      return pulsar(e);
    default:
      return system(e);
  }
}

/** What stands under a name in the lists: the one figure that tells entries of a kind apart. */
export function entryNote(e: CatalogEntry): string {
  switch (e.kind) {
    case 'holes':
      return e.get('dyn') ? tx`${n(e.get('mass') ?? 0, 2)} Güneş kütlesi` : tx('Aday');
    case 'globulars': {
      const f = e.get('feh');
      return f === null ? tx('Küresel küme') : f < -1.5 ? tx('Metalce çok fakir, en yaşlılardan') : f < -0.8 ? tx('Metalce fakir') : tx('Metalce zengin');
    }
    case 'remnants':
      return SNR_TYPE[e.get<string>('type')] ?? tx('Süpernova kalıntısı');
    case 'planetaries':
      return tx`${ly(2 * radiusOf(e))} genişliğinde`;
    case 'hii':
      return tx`${ly(2 * radiusOf(e))} genişliğinde`;
    case 'pulsars': {
      const p = e.get('p')!;
      const turn = p < 1 ? tx`saniyede ${whole(1 / p)} tur` : tx`${n(p, 2)} saniyede bir tur`;
      return e.get('magnetar') ? tx`Magnetar · ${turn}` : turn;
    }
    case 'open': {
      const a = e.get('logAge');
      return a === null ? tx`${whole(e.get('n')!)} yıldız` : tx`${whole(e.get('n')!)} yıldız · ${years(10 ** a)}`;
    }
    default: {
      const k = e.get<readonly unknown[]>('planets').length;
      return tx`${k} gezegen`;
    }
  }
}

/** Radius of a nebula (pc) from its size on the sky. */
function radiusOf(e: CatalogEntry): number {
  const rad = e.kind === 'remnants' ? (e.get('majMin')! / 2) * 60 : e.get('radSec')!;
  return (e.distPc * rad) / 206_265;
}

// ---- Black holes -----------------------------------------------------------------------------------

function hole(e: CatalogEntry): SystemDef {
  const r = pickOf(e);
  const measured = e.get('mass');
  const mass = measured ?? 8;
  const hours = e.get('porbH');
  const days = (hours ?? 8) / 24;
  const spt = e.get<string>('spt');
  const q = e.get('q') ?? 0.08;
  const m2 = Math.max(0.1, q * mass);
  const a = keplerAu(days, mass + m2);
  const temp = tempOf(spt) ?? 4300;
  const lim = e.get<string>('massLim');
  const stats: Stat[] = [
    [tx('Kütle'), measured === null ? tx('ölçülemedi') : tx`${lim === '>' || lim === '>=' ? '> ' : ''}${n(measured, 2)} Güneş kütlesi`],
    [tx('Yörünge'), hours === null ? tx('ölçülemedi') : hours < 48 ? tx`${n(hours)} saat` : tx`${n(hours / 24)} gün`],
    ...(spt ? [[tx('Eş yıldız'), tx`${spt} türü`] as Stat] : []),
    [tx('Keşif'), whole(e.get('year')!).replace(/\D/g, '')],
  ];
  const guess = [measured === null ? tx('kütle (8 Güneş)') : '', hours === null ? tx('yörünge süresi (8 saat)') : '', !spt ? tx('eşin rengi') : ''].filter(Boolean).join(', ');
  return {
    ...base(e),
    kind: 'system',
    category: 'blackhole',
    framePc: (4 * a) / AU_PER_PC,
    stars: [
      { name: tx('Kara delik'), radiusSun: 0, tempK: 0, massSun: mass, blackHole: true },
      { name: tx('Eş yıldız'), radiusSun: (roche(q) * a) / SUN_RADIUS_AU, tempK: temp, massSun: m2, unmeasured: 'assumed' },
    ],
    orbit: { aAu: a, e: 0, iDeg: e.get('inc') ?? 40 + 35 * r(1), OmegaDeg: 360 * r(2), omegaDeg: 0, periodYears: days / 365.25, tP: 2020 },
    accretion: { outerAu: a * 0.4 },
    facts: {
      type: type(e.get('dyn') ? tx('X-ışını ikilisi, kütlesi ölçülmüş kara delik') : tx('X-ışını ikilisi, kara delik adayı'), e),
      stats,
      text: [
        tx`${e.get('year')} yılında aniden parlayan bir X-ışını kaynağı olarak bulundu: kara deliğin, eşinden çaldığı gaz bir diskte birikir ve ara sıra topluca içeri düşer.`,
        e.get('dyn') ? tx('Karanlık cismin kütlesi, eş yıldızın hızından ölçüldü ve bir nötron yıldızı için fazla ağır.') : tx('Davranışı kara deliklere benziyor, ama kütlesi henüz ölçülmediği için aday sayılıyor.'),
        tx('Eş yıldızın büyüklüğü, gaz verebilmesi için doldurması gereken hacimden hesaplandı.'),
        guess ? tx`Ölçülmediği için varsayılanlar: ${guess}.` : '',
      ].filter(Boolean).join(' '),
    },
  };
}

// ---- Clusters -------------------------------------------------------------------------------------

function globular(e: CatalogEntry): Drawn {
  const r = pickOf(e);
  const rh = (e.distPc * (e.get('rhMin') ?? 1.5) * 60) / 206_265;
  const mv = e.get('mv') ?? -6;
  const feh = e.get('feh');
  const light = 10 ** (-0.4 * (mv + 10.3));
  const lum = 10 ** (-0.4 * (mv - 4.83));
  // Plummer sphere: half its light lies within 1.3 scale radii.
  const a = Math.max(0.15, rh / 1.3);
  return {
    ...base(e),
    kind: 'cluster',
    category: 'cluster',
    globular: true,
    framePc: a * 10,
    scalePc: a,
    stars: Math.round(Math.min(150_000, Math.max(2500, 160_000 * light))),
    seed: Math.floor(r(1) * 1e9),
    look: { pop: 'old', bright: 0, blueShare: feh === null ? 0.18 : Math.min(0.34, Math.max(0.03, 0.18 - 0.14 * (feh + 1.4))), dots: Math.round(Math.min(4200, Math.max(160, 4200 * light ** 0.6))) },
    facts: {
      type: type(tx('Küresel küme'), e),
      stats: [
        [tx('Toplam ışık'), tx`Güneş’in ${n(lum, 2)} katı`],
        [tx('Yarı ışık çapı'), ly(2 * rh)],
        ...(feh === null ? [] : [[tx('Metal oranı (Güneş: %100)'), `%${n(100 * 10 ** feh, 2)}`] as Stat]),
        ...(e.get('vt') === null ? [] : [[tx('Gökteki parlaklığı'), `${n(e.get('vt')!)} ${tx('kadir')}`] as Stat]),
      ],
      text: [
        lum > 3e5 ? tx('Galaksinin en büyük küresel kümelerinden: yüz binlerce yaşlı yıldız, kendi kütleçekimiyle bir top gibi bir arada.') : lum > 2e4 ? tx('On binlerce yaşlı yıldızın kendi kütleçekimiyle bir arada durduğu bir top. Küresel kümeler 10–13 milyar yıl önce, Samanyolu daha kurulurken doğdu.') : tx('Sönük, seyrek bir küresel küme: milyarlarca yıl boyunca galaksinin gelgit kuvveti yıldızlarının çoğunu söküp almış olmalı.'),
        feh === null ? '' : feh < -1.5 ? tx('Yıldızları demirce çok fakir: evrende ağır elementler daha azken doğmuşlar. Bu yüzden mavi yıldızı boldur.') : feh > -0.8 ? tx('Yıldızları demirce zengin: galaksinin şişkin merkezinde, daha önce ölmüş yıldızların külleriyle doğmuşlar.') : '',
        e.get('collapsed') ? tx('Çekirdeği çökmüş: merkezinde yıldızlar olağanüstü sıkışık.') : '',
        tx('Yeri, boyu, ışığı ve renk karışımı katalogdan; tek tek yıldızların yeri temsilîdir.'),
      ].filter(Boolean).join(' '),
    },
  };
}

function open(e: CatalogEntry): Drawn {
  const r = pickOf(e);
  const a = Math.max(0.3, e.get('r50')! / 1.3);
  const members = e.get('n')!;
  const age = e.get('logAge');
  const la = age ?? 8.3;
  const pop = la < 6.9 ? 'massive' : la < 8.3 ? 'young' : la < 9.4 ? 'intermediate' : 'old';
  const bright = Math.round(Math.min(26, Math.max(5, 3.2 * Math.log2(members / 8))));
  // Red giants: none before the first stars leave the main sequence, a few among the brightest after.
  const giants = la < 7 ? 0 : Math.round(bright * (la < 8 ? 0.1 : la < 9 ? 0.2 : 0.45) * (0.6 + 0.8 * r(2)));
  const moving = e.get<string>('type') === 'm';
  const mass = e.get('mass');
  const av = e.get('av');
  const alt = e.get<string>('alt');
  return {
    ...base(e),
    kind: 'cluster',
    category: 'cluster',
    globular: false,
    framePc: a * 9,
    scalePc: a,
    stars: Math.round(Math.min(3200, Math.max(140, members * 1.8))),
    seed: Math.floor(r(1) * 1e9),
    look: { pop, bright, giants },
    facts: {
      type: type(moving ? tx('Hareketli yıldız grubu') : tx('Açık küme'), e),
      stats: [
        ...(alt ? [[tx('Öbür adları'), alt] as Stat] : []),
        [tx('Bilinen üyeleri'), tx`${whole(members)} yıldız`],
        ...(age === null ? [] : [[tx('Yaş'), `≈ ${years(10 ** age)}`] as Stat]),
        ...(mass === null ? [] : [[tx('Kütle'), tx`≈ ${n(mass, 2)} Güneş`] as Stat]),
        [tx('Üyelerin yarısının çapı'), ly(2 * e.get('r50')!)],
        ...(av === null ? [] : [[tx('Aradaki tozun kararttığı'), `${n(av, 2)} ${tx('kadir')}`] as Stat]),
      ],
      text: [
        moving ? tx('Birlikte doğmuş ve hâlâ aynı yöne giden, ama artık kütleçekimiyle bağlı olmayan yıldızlar: dağılmakta olan bir küme.') : tx('Aynı buluttan birlikte doğmuş, kütleçekimiyle bir arada duran yıldızlar.'),
        la < 7 ? tx('Çok genç: en ağır, mavi yıldızları hâlâ yanıyor.') : la < 8.3 ? tx('Genç: en parlak yıldızları mavi-beyaz.') : la < 9.4 ? tx('Orta yaşlı: mavi yıldızları çoktan ölmüş, ilk kırmızı devleri belirmiş.') : tx('Çok yaşlı: açık kümelerin çoğu bu yaşa gelmeden dağılır.'),
        tx('Üyelerini Gaia uydusu, birlikte hareket etmelerinden buldu. Yeri, boyu ve yaşı katalogdan; tek tek yıldızların yeri temsilîdir.'),
      ].join(' '),
    },
  };
}

// ---- Nebulae -------------------------------------------------------------------------------------

const SNR_TYPE: Record<string, string> = { S: tx('Kabuk biçimli kalıntı'), F: tx('İçi dolu kalıntı (pulsar rüzgârı)'), C: tx('Kabuk ve içinde pulsar rüzgârı') };

function how(s: string): string {
  if (/star/i.test(s)) return tx('içindeki yıldızlardan');
  if (/parallax/i.test(s) && !/kin/i.test(s)) return tx('paralaks');
  if (/extinction|red clump/i.test(s)) return tx('aradaki tozdan');
  if (/kin|HISA|TP/i.test(s)) return tx('gazın hızından (kinematik)');
  return tx('dolaylı yöntemlerle');
}

function remnant(e: CatalogEntry): Drawn {
  const r = pickOf(e);
  const R = radiusOf(e);
  const maj = e.get('majMin')!;
  const min = e.get('minMin') ?? maj;
  const t = e.get<string>('type');
  const flux = e.get('flux');
  const old = Math.min(1, Math.max(0, Math.log10(R / 2) / 1.05));
  const alt = e.get<string>('alt').replace(/^\((.*)\)$/, '$1');
  return {
    ...base(e),
    kind: 'gas',
    category: 'nebula',
    model: 'remnant',
    radiusPc: R,
    framePc: R * 4.2,
    form: [t === 'F' ? 0.18 : 1, t === 'F' ? 1.1 : t === 'C' ? 0.75 : 0, old, Math.max(0.5, min / maj)],
    seed: r(1) * 50,
    axisDeg: 180 * r(2),
    facts: {
      type: type(SNR_TYPE[t] ?? tx('Süpernova kalıntısı'), e),
      stats: [
        ...(alt ? [[tx('Öbür adı'), alt] as Stat] : []),
        [tx('Genişlik'), ly(2 * R)],
        [tx('Gökteki boyu'), maj === min ? `${n(maj)}′` : `${n(maj)}′ × ${n(min)}′`],
        ...(flux === null ? [] : [[tx('Radyo parlaklığı'), `${n(flux)} Jy (1 GHz)`] as Stat]),
        [tx('Uzaklık ölçümü'), how(e.get<string>('how'))],
      ],
      text: [
        t === 'F' ? tx('Patlamış bir yıldızın geride bıraktığı pulsarın rüzgârıyla dolu bir bulut: ışığı, manyetik alanda dönen çok hızlı elektronlardan gelir.') : t === 'C' ? tx('Patlamış bir yıldızın genişleyen kabuğu; içini, geride kalan pulsarın rüzgârı dolduruyor.') : tx('Patlamış bir yıldızın uzaya yayılan şok dalgası: önüne çıkan gazı süpürüp ısıtarak bir kabuk oluşturuyor.'),
        old < 0.35 ? tx('Küçük boyu genç olduğunu gösteriyor.') : old > 0.75 ? tx('Bu kadar genişlemesi on binlerce yıl sürmüş olmalı; kabuğu parçalanıp yıldızlararası gaza karışıyor.') : '',
        tx('Kalıntıların çoğu yalnızca radyo ve X-ışınlarında görülür; renkler burada temsilîdir.'),
        SHAPE(),
      ].filter(Boolean).join(' '),
    },
  };
}

function planetary(e: CatalogEntry): Drawn {
  const r = pickOf(e);
  const R = radiusOf(e);
  const g = e.get('gmag');
  // Roughly a fifth are two-lobed, the rest round or oval (Parker et al. 2006); which one this is, is not in the catalogue.
  const k = r(3);
  const bi = k < 0.2 ? 1 : k < 0.4 ? 0.35 : 0;
  // They grow by some 20 km/s: 1 pc takes 49 000 years.
  const age = R * 48_900;
  return {
    ...base(e),
    kind: 'gas',
    category: 'nebula',
    model: 'planetary',
    radiusPc: R / 0.62,
    framePc: (R / 0.62) * 3.7,
    form: [bi, 1 + 0.5 * r(4), 0.3 + 0.7 * r(5), 0.5 + 0.08 * r(6)],
    seed: r(1) * 50,
    axisDeg: 180 * r(2),
    tiltDeg: 60 * r(7) - 15,
    gain: 0.9,
    stars: [{ tempK: 90_000, at: [0, 0, 0], size: 0.02 }],
    facts: {
      type: type(tx('Gezegenimsi bulutsu'), e),
      stats: [
        [tx('Genişlik'), ly(2 * R)],
        [tx('Uzaklık aralığı'), `${n(e.get('lo')! / PC_PER_LY, 3)} – ${ly(e.get('hi')!, 3)}`],
        [tx('Yaş'), tx`≈ ${n(age, 1)} yıl (saniyede 20 km genişlemeyle)`],
        ...(g === null ? [] : [[tx('Merkez yıldızı'), `${n(g)} ${tx('kadir')}`] as Stat]),
      ],
      text: [
        tx('Güneş gibi bir yıldızın, ömrünün sonunda uzaya bıraktığı dış katmanları. Ortada kalan sıcak çekirdek gazı mor ötesi ışıkla parlatıyor; içte oksijenin yeşil-mavisi, dışta hidrojen ve azotun kırmızısı.'),
        tx('Uzaklığı, Gaia uydusunun merkezdeki yıldız için ölçtüğü paralaks ile bulutsuların bilinen parlaklık–boyut ilişkisinin birleşiminden.'),
        SHAPE(),
      ].join(' '),
      didYouKnow: tx('Gezegenlerle ilgisi yok: eski teleskoplarda gezegen gibi yuvarlak göründükleri için bu adı aldılar.'),
    },
  };
}

function ionised(e: CatalogEntry): Drawn {
  const r = pickOf(e);
  const R = radiusOf(e);
  const alt = e.get<string>('alt');
  const err = e.get('err');
  const count = R < 1 ? 1 : R < 5 ? 3 : 6;
  return {
    ...base(e),
    kind: 'gas',
    category: 'birth',
    model: 'ionised',
    // The catalogue's radius reaches the outer edge of the warm dust round the gas.
    radiusPc: R,
    framePc: R * 4,
    form: [0.36 + 0.26 * r(3), 0.5 + 0.7 * r(4), 0.1 + 0.8 * r(5), 0.6 + 0.5 * r(6)],
    seed: r(1) * 50,
    stars: Array.from({ length: count }, (_, i) => ({ tempK: i ? 24_000 + 10_000 * r(20 + i) : 37_000, at: [0.26 * (r(30 + i) - 0.5), 0.26 * (r(40 + i) - 0.5), 0.26 * (r(50 + i) - 0.5)] as const, size: i ? 0.03 : 0.05 })),
    facts: {
      type: type(tx('Yıldız doğum bölgesi (iyonlaşmış hidrojen)'), e),
      stats: [
        ...(alt ? [[tx('Öbür adları'), alt] as Stat] : []),
        [tx('Genişlik'), ly(2 * R)],
        ...(err ? [[tx('Uzaklık hatası'), `± ${ly(err)}`] as Stat] : []),
        [tx('Uzaklık ölçümü'), how(e.get<string>('how'))],
      ],
      text: [
        tx('Yeni doğmuş, çok sıcak yıldızların mor ötesi ışığı çevrelerindeki hidrojeni söküp parlatıyor; yıldızların rüzgârı da bulutun içinde bir oyuk açıyor.'),
        R > 15 ? tx('Büyüklüğüne bakılırsa içinde onlarca ağır yıldız olmalı.') : R < 1 ? tx('Küçük boyu, içindeki yıldızın daha yeni parlamaya başladığını gösteriyor.') : '',
        e.get<string>('how') === 'star' ? '' : tx('Çoğu tozun ardında: görünür ışıkta değil, kızılötesinde ve radyoda bulundu.'),
        SHAPE(),
      ].filter(Boolean).join(' '),
    },
  };
}

// ---- Pulsars -------------------------------------------------------------------------------------

function pulsar(e: CatalogEntry): Drawn {
  const r = pickOf(e);
  const p = e.get('p')!;
  const p1 = e.get('p1');
  const down = p1 !== null && p1 > 0;
  const age = down ? p / (2 * p1!) / 3.156e7 : null;
  const field = down ? 3.2e19 * Math.sqrt(p * p1!) : null;
  // Spin-down power (W) for the standard moment of inertia, 1e38 kg m².
  const power = down ? (4 * Math.PI ** 2 * 1e38 * p1!) / p ** 3 : null;
  const [alpha, beta] = [e.get('maginc'), e.get('impang')];
  const magnetar = !!e.get('magnetar');
  const gc = e.get<string>('gc');
  const snr = e.get<string>('snr');
  const pb = e.get('pb');
  const recycled = p < 0.03 && (field ?? 0) < 1e10;
  const tilt = alpha ?? 25 + 50 * r(3);
  const spin = (beamLengthPc: number): PulsarSpin => ({
    positionAngleDeg: 360 * r(1),
    inclinationDeg: Math.min(88, Math.max(8, alpha !== null && beta !== null ? alpha + beta : tilt + 6 * (r(2) - 0.5))),
    magneticDeg: tilt,
    periodS: p,
    shownPeriodS: p,
    beamLengthPc,
  });
  const stats: Stat[] = [
    [tx('Dönüş'), p < 1 ? tx`saniyede ${n(1 / p)} tur` : tx`${n(p)} saniyede bir`],
    ...(age === null ? [] : [[recycled ? tx('Yavaşlama süresi') : tx('Yaş (yavaşlamasından)'), `≈ ${years(age)}`] as Stat]),
    ...(field === null ? [] : [[tx('Manyetik alan'), tx`Dünya’nınkinin ${big(field / 0.5)} katı`] as Stat]),
    ...(power === null ? [] : [[tx('Saçtığı güç'), tx`Güneş’in ${big(power / 3.828e26)} katı`] as Stat]),
    ...(pb === null ? [] : [[tx('Yörünge'), pb < 2 ? tx`${n(pb * 24)} saat` : tx`${n(pb)} gün`] as Stat]),
    [tx('Uzaklık ölçümü'), e.get<string>('how') === 'P' ? tx('paralaks') : e.get<string>('how') === 'A' ? tx('birlikte olduğu cisimden') : tx('radyo sinyalinin gecikmesinden')],
  ];
  const comp = e.get<string>('comp');
  const text = [
    magnetar
      ? tx('Bir magnetar: bilinen en güçlü manyetik alanlara sahip nötron yıldızlarından. Işığının kaynağı dönmesi değil, çözülen manyetik alanı.')
      : recycled
        ? tx('Bir milisaniye pulsarı: eşinden aldığı gazla yeniden hızlanmış, çok yaşlı bir nötron yıldızı.')
        : tx('Patlamış ağır bir yıldızın çekirdeğinden kalan, 20 kilometre çapında bir nötron yıldızı. Manyetik kutuplarından çıkan ışınlar Dünya’yı her turda bir kez süpürüyor.'),
    gc ? tx`${gc.replace(/^47Tuc$/, '47 Tucanae').replace(/^NGC(?=\d)/, 'NGC ').replace(/^Ter(?=\d)/, 'Terzan ').replace(/^M(?=\d)/, 'M ')} küresel kümesinin içinde.` : '',
    snr ? tx`${snr} süpernova kalıntısıyla ilişkili.` : '',
    alpha === null ? tx('Dönüş hızı ölçülmüş değer; ışınların eğimi ve yönü bilinmediği için temsilîdir.') : tx('Dönüş hızı ve ışınların eğimi ölçülmüş değerler; yönü temsilîdir.'),
  ];

  if (pb !== null && pb < 40_000 && !magnetar) {
    // Least mass of the companion from the pulsar's own orbit (inclination 60°, pulsar 1.4 suns).
    const m1 = 1.4;
    const x = e.get('a1');
    let m2 = comp.startsWith('He') ? 0.25 : comp.startsWith('CO') ? 0.8 : comp.startsWith('NS') ? 1.3 : comp.startsWith('UL') ? 0.03 : 0.5;
    if (x) {
      const f = ((4 * Math.PI ** 2) * (x * 299_792_458) ** 3) / (6.6743e-11 * (pb * 86_400) ** 2) / 1.989e30;
      const s3 = 0.866 ** 3;
      for (let i = 0; i < 40; i++) m2 = Math.cbrt((f * (m1 + m2) ** 2) / s3);
    }
    m2 = Math.max(0.002, m2);
    const a = keplerAu(pb, m1 + m2);
    const [kind, star]: [string, Omit<StarDef, 'name' | 'massSun'>] = comp.startsWith('NS')
      ? [tx('nötron yıldızı'), { radiusSun: 2e-5, tempK: 40_000 }]
      : comp.startsWith('UL')
        ? [tx('pulsarın ışınımıyla eriyen, çok hafif bir yıldız'), { radiusSun: Math.min(0.15, (roche(m2 / m1) * a) / SUN_RADIUS_AU), tempK: 3000 }]
        : comp.startsWith('MS')
          ? [tx('sıradan bir yıldız'), { radiusSun: Math.max(0.15, m2 ** 0.8), tempK: Math.min(28_000, 5772 * m2 ** 0.55) }]
          : m2 < 0.08
            ? [tx('çok hafif bir cisim'), { radiusSun: 0.1, tempK: 2400 }]
            : [tx('beyaz cüce'), { radiusSun: 0.01 * Math.cbrt(0.7 / Math.min(m2, 1.3)), tempK: 9000 }];
    text.push(tx`Eşi ${kind}; en az ${n(m2, 2)} Güneş kütlesinde. Yörüngeleri gerçek ölçekte.`);
    return {
      ...base(e),
      kind: 'system',
      category: 'pulsar',
      framePc: (3.2 * a) / AU_PER_PC,
      stars: [
        { name: tx('Pulsar'), radiusSun: 0, tempK: 0, massSun: m1, pulsar: spin((0.35 * a) / AU_PER_PC) },
        { name: tx('Eş'), massSun: m2, unmeasured: 'assumed', ...star },
      ],
      orbit: { aAu: a, e: Math.min(0.95, e.get('ecc') ?? 0), iDeg: 60, OmegaDeg: 360 * r(4), omegaDeg: 360 * r(5), periodYears: pb / 365.25, tP: 2020 },
      facts: { type: type(recycled ? tx('Milisaniye pulsarı (ikili)') : tx('İkili pulsar'), e), stats, text: text.filter(Boolean).join(' ') },
    };
  }
  // The most powerful blow a wind nebula round themselves (from about 1e29 W).
  const windy = !magnetar && (power ?? 0) > 1e29;
  if (windy) text.push(tx('Gücü, çevresinde parlayan bir rüzgâr bulutsusu oluşturmaya yeter; biçimi burada temsilîdir.'));
  return {
    ...base(e),
    kind: 'pulsar',
    category: 'pulsar',
    framePc: 0.05,
    spin: spin(magnetar ? 0.02 : 0.03),
    ...(windy ? { windNebulaPc: 0.012 } : {}),
    magnetar,
    facts: { type: type(magnetar ? tx('Magnetar') : recycled ? tx('Milisaniye pulsarı') : tx('Pulsar'), e), stats, text: text.filter(Boolean).join(' ') },
  };
}

// ---- Planet systems ------------------------------------------------------------------------------

type PlanetRow = readonly [name: string, a: number | null, p: number | null, r: number | null, m: number | null, least: number, e: number | null, teq: number | null, how: string, year: number | null];

const METHOD: Record<string, string> = {
  Transit: tx('yıldızının önünden geçerken'),
  'Radial Velocity': tx('yıldızını sallamasından'),
  Microlensing: tx('kütleçekim merceğiyle'),
  Imaging: tx('doğrudan görüntülenerek'),
  Astrometry: tx('yıldızının gökteki salınımından'),
  'Transit Timing Variations': tx('komşusunun geçiş saatlerini kaydırmasından'),
  'Eclipse Timing Variations': tx('çift yıldızın tutulma saatlerini kaydırmasından'),
};

/** Radius from the mass (Chen & Kipping 2017, their mean lines), Earth radii. */
const radiusFromMass = (m: number) => (m < 2.04 ? 1.008 * m ** 0.279 : m < 132 ? 0.808 * m ** 0.589 : 17.7 * m ** -0.044);

function system(e: CatalogEntry): SystemDef {
  const rows = e.get<readonly unknown[]>('planets') as readonly PlanetRow[];
  const spt = e.get<string>('spt');
  const logL = e.get('logLum');
  const temp = e.get('teff') ?? tempOf(spt);
  const mass = e.get('mass');
  const rad = e.get('rad') ?? (logL !== null && temp ? Math.sqrt(10 ** logL) * (5772 / temp) ** 2 : null) ?? (mass ? mass ** 0.8 : null);
  const missing = [temp === null ? tx('yıldızın sıcaklığı') : '', rad === null ? tx('yıldızın boyu') : ''].filter(Boolean);
  const [T, R, M] = [temp ?? 4500, rad ?? 0.8, mass ?? (rad ?? 0.8)];
  let guessed = 0;
  const planets: PlanetDef[] = [];
  const names = new Set<string>();
  for (const [short, a, p, r, m, least, , , way, year] of rows) {
    const aAu = a ?? (p !== null ? keplerAu(p, M) : null);
    const name = `${e.name} ${short}`;
    if (aAu === null || !(aAu > 0) || names.has(name)) continue;
    names.add(name);
    const radius = r ?? (m !== null ? radiusFromMass(m) : null);
    if (radius === null) guessed++;
    const found = tx`${METHOD[way] ?? tx('dolaylı yoldan')} bulundu${year ? ` (${year})` : ''}`;
    planets.push({
      name,
      aAu,
      periodDays: p ?? 365.25 * Math.sqrt(aAu ** 3 / M),
      radiusEarth: radius ?? 2,
      color: (radius ?? 2) > 6 ? [0.85, 0.72, 0.55] : (radius ?? 2) > 1.7 ? [0.6, 0.72, 0.85] : [0.66, 0.58, 0.5],
      ...(m !== null ? { massEarth: m } : {}),
      measured: least ? tx`En az kütle ölçülebildi; ${found}` : found,
    });
  }
  const left = rows.length - planets.length;
  const wide = Math.max(...planets.map((p) => p.aAu), 6 * R * SUN_RADIUS_AU);
  const years_ = rows.map((r) => r[9]).filter((y): y is number => y !== null);
  const ways = [...new Set(rows.map((r) => r[8]))];
  const stars = e.get('nstar') ?? 1;
  const inc = e.get('inc');
  const facts: Facts = {
    type: type(planets.length > 1 || rows.length > 1 ? tx`${rows.length} gezegenli sistem` : tx('Gezegen sistemi'), e),
    stats: [
      [tx('Gezegen'), String(rows.length)],
      [tx('Yıldızı'), [spt, temp ? `${whole(temp)} K` : ''].filter(Boolean).join(' · ') || tx('ölçülemedi')],
      ...(e.get('rad') === null ? [] : [[tx('Yıldızın boyu'), tx`Güneş’in ${n(R)} katı`] as Stat]),
      ...(mass === null ? [] : [[tx('Yıldızın kütlesi'), tx`Güneş’in ${n(mass)} katı`] as Stat]),
      ...(years_.length ? [[tx('Keşif'), years_.length > 1 && Math.min(...years_) !== Math.max(...years_) ? `${Math.min(...years_)}–${Math.max(...years_)}` : String(years_[0])] as Stat] : []),
      ...(stars > 1 ? [[tx('Sistemdeki yıldız'), String(stars)] as Stat] : []),
    ],
    text: [
      tx`Gezegenleri ${ways.map((w) => METHOD[w] ?? tx('dolaylı yoldan')).join(tx(' ya da '))} bulundu.`,
      stars > 1 ? tx('Yıldızın eşi de var; burada yalnızca gezegenlerin çevresinde döndüğü yıldız çizildi.') : '',
      left > 0 ? tx`${left} gezegenin yörüngesi ölçülemediği için çizilmedi.` : '',
      guessed > 0 ? tx`${guessed} gezegenin boyu bilinmediği için 2 Dünya yarıçapı varsayıldı.` : '',
      missing.length ? tx`Ölçülmediği için varsayılanlar: ${missing.join(', ')}.` : '',
      inc === null ? tx('Yörünge düzleminin eğimi bilinmiyor, temsilîdir.') : '',
      tx('Yörünge boyları ve süreleri katalogdan, yörüngeler çember olarak çizildi; gezegenlerin yüzeyi temsilîdir.'),
    ].filter(Boolean).join(' '),
  };
  return {
    ...base(e),
    kind: 'system',
    category: 'system',
    framePc: (2.4 * wide) / AU_PER_PC,
    stars: [{ name: e.name, radiusSun: R, tempK: T, massSun: M, ...(missing.length ? { unmeasured: 'assumed' as const } : e.get('teff') === null || e.get('rad') === null ? { unmeasured: 'derived' as const } : {}) }],
    ...(planets.length ? { planets, planetInclinationDeg: inc ?? 60 } : {}),
    supergiant: R > 60 && T < 5000,
    facts,
  };
}
