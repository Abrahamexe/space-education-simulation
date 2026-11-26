import { timingMass } from './physics/timing.ts';
import { wolfMass } from './physics/wolf.ts';
import { minHaloMassBound } from './physics/escape.ts';
import { G_KPC } from './physics/units.ts';
import { MW } from '../config/localgroup.ts';
import { tx, locale } from '../i18n/core.ts';

/** Same shape as the lab's Exercise (src/ui/lab/content.ts), kept here so it stays Node-testable. */
export interface LgExercise {
  id: string;
  q: string;
  answer?: { value: number; tol: number; unit: string };
  hint: string;
  solution: string;
}

const sci = (x: number) => {
  const e = Math.floor(Math.log10(x));
  const sup = String(e).replace(/[-0-9]/g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
  return `${(x / 10 ** e).toLocaleString(locale, { maximumFractionDigits: 2 })} × 10${sup}`;
};

const timing = timingMass(770, -109, 13.8)!;
const draco = wolfMass(9.1, 221);
const leoPoint = (196 ** 2 * 260) / (2 * G_KPC);
const leoFull = minHaloMassBound(260, 196, MW.value);

export const LG_EXERCISES: LgExercise[] = [
  {
    id: 'lg1',
    q: tx('M31 bize 770 kpc uzaklıktan −109 km/s ile yaklaşıyor; evren 13,8 Gyr yaşında. Samanyolu ile M31 Büyük Patlama’da birlikte başlayıp radyal bir Kepler yörüngesinde düşüyorsa toplam kütleleri kaç M☉? (ör. 4e12)'),
    answer: { value: timing.mSun, tol: 0.15, unit: 'M☉' },
    hint: tx('r = A(1 − cos η), t = B(η − sin η), A³ = G M B². v t / r = sin η (η − sin η) / (1 − cos η)² eşitliğinden η’yı (π ile 2π arasında) bul.'),
    solution: tx`η ≈ ${timing.eta.toLocaleString(locale, { maximumFractionDigits: 2 })} → A = r / (1 − cos η), B = t / (η − sin η), M = A³ / (G B²) ≈ ${sci(timing.mSun)} M☉. Yıldızların toplamı ~1,6 × 10¹¹ M☉: kütlenin %95’ten fazlası görünmüyor.`,
  },
  {
    id: 'lg2',
    q: tx('Draco cüce galaksisinde yıldızların hız dağılımı σ = 9,1 km/s, yarı-ışık yarıçapı R<sub>h</sub> = 221 pc. Yarı-ışık yarıçapı içindeki kütle kaç M☉?'),
    answer: { value: draco, tol: 0.1, unit: 'M☉' },
    hint: tx('Wolf tahmincisi: M½ = 4 σ² R<sub>h</sub> / G, G = 4,30 × 10⁻³ pc (km/s)² / M☉'),
    solution: tx`M½ = 4 × 9,1² × 221 / 4,30 × 10⁻³ ≈ ${sci(draco)} M☉. Draco’nun bu yarıçap içindeki ışığı ~1 × 10⁵ L☉: M/L yüzlerce.`,
  },
  {
    id: 'lg3',
    q: tx('Leo I, Samanyolu merkezinden 260 kpc uzakta 196 km/s ile gidiyor. Samanyolu’nun bütün kütlesi merkezde bir nokta olsaydı, Leo I’in bağlı kalması için en az kaç M☉ gerekirdi?'),
    answer: { value: leoPoint, tol: 0.1, unit: 'M☉' },
    hint: tx('Bağlı kalmak: ½ v² ≤ G M / r → M ≥ v² r / (2G); G = 4,30 × 10⁻⁶ kpc (km/s)² / M☉'),
    solution: tx`M ≥ 196² × 260 / (2 × 4,30 × 10⁻⁶) ≈ ${sci(leoPoint)} M☉. Uzamış bir NFW halesiyle (disk ve şişkinlik dahil) sınır M₂₀₀ ≈ ${leoFull ? sci(leoFull) : '—'} M☉ çıkar. Samanyolu’nun yıldız + gazı ~7 × 10¹⁰ M☉.`,
  },
];
