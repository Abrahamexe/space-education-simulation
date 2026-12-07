import { tx } from '../i18n/core.ts';

/**
 * Words for the sky, the way one would point it out to someone standing next to you:
 * "güneydoğuda, alçakta", "ilk dördün", "en parlak nokta". Pure; tested in node.
 */

const DIRS = [tx('kuzey'), tx('kuzeydoğu'), tx('doğu'), tx('güneydoğu'), tx('güney'), tx('güneybatı'), tx('batı'), tx('kuzeybatı')];
const DIRS_AT = [tx('kuzeyde'), tx('kuzeydoğuda'), tx('doğuda'), tx('güneydoğuda'), tx('güneyde'), tx('güneybatıda'), tx('batıda'), tx('kuzeybatıda')];
const DIRS_SHORT = [tx('K'), tx('KD'), tx('D'), tx('GD'), tx('G'), tx('GB'), tx('B'), tx('KB')];

function sector(azDeg: number): number {
  return Math.round((((azDeg % 360) + 360) % 360) / 45) % 8;
}

/** "güneydoğu" */
export function direction(azDeg: number): string {
  return DIRS[sector(azDeg)];
}
/** "güneydoğuda" */
export function directionAt(azDeg: number): string {
  return DIRS_AT[sector(azDeg)];
}
/** "GD" */
export function directionShort(azDeg: number): string {
  return DIRS_SHORT[sector(azDeg)];
}

/** "ufka yakın" / "alçakta" / "orta yükseklikte" / "yüksekte" / "tam tepede". */
export function heightWords(altDeg: number): string {
  if (altDeg < 0) return tx('ufkun altında');
  if (altDeg < 10) return tx('ufka yakın');
  if (altDeg < 30) return tx('alçakta');
  if (altDeg < 60) return tx('orta yükseklikte');
  if (altDeg < 80) return tx('yüksekte');
  return tx('tam tepede');
}

/** "güneydoğuda, alçakta (18°)" */
export function whereInSky(azDeg: number, altDeg: number): string {
  if (altDeg >= 80) return `${heightWords(altDeg)} (${Math.round(altDeg)}°)`;
  return `${directionAt(azDeg)}, ${heightWords(altDeg)} (${Math.round(altDeg)}°)`;
}

/**
 * Moon phase name from the illuminated fraction and whether it is waxing (elongation east of the Sun).
 * New < 3 %, crescent < 47 %, quarter 47–53 %, gibbous < 97 %, full ≥ 97 %.
 */
export function moonPhaseName(fraction: number, waxing: boolean): string {
  if (fraction < 0.03) return tx('yeni ay');
  if (fraction < 0.47) return waxing ? tx('büyüyen hilal') : tx('küçülen hilal');
  if (fraction <= 0.53) return waxing ? tx('ilk dördün') : tx('son dördün');
  if (fraction < 0.97) return waxing ? tx('büyüyen şişkin ay') : tx('küçülen şişkin ay');
  return tx('dolunay');
}

/** One line on how a planet looks to the naked eye. */
export function planetLook(id: string, mag: number): string {
  const bright = mag < -3 ? tx('gökteki en parlak nokta') : mag < -1.5 ? tx('en parlak yıldızlardan da parlak') : mag < 1 ? tx('parlak') : mag < 6 ? tx('gözle zor seçilir') : tx('yalnızca dürbünle');
  const look: Record<string, string> = {
    Mercury: tx('Güneş\'e hep yakın, alacakaranlıkta alçakta'),
    Venus: tx('beyaz, titremeyen, "Çoban Yıldızı"'),
    Mars: tx('belirgin turuncu-kırmızı'),
    Jupiter: tx('krem rengi, sabit ışık; dürbünle 4 uydusu'),
    Saturn: tx('soluk sarı; küçük teleskopla halkaları'),
    Uranus: tx('soluk yeşilimsi'),
    Neptune: tx('mavi, teleskop gerekir'),
  };
  return `${bright} · ${look[id] ?? ''}`;
}

/** Twilight phase from the Sun's altitude. */
export function skyPhase(sunAlt: number): string {
  if (sunAlt > 0) return tx('Gündüz');
  if (sunAlt > -6) return tx('Sivil alacakaranlık');
  if (sunAlt > -12) return tx('Denizcilik alacakaranlığı');
  if (sunAlt > -18) return tx('Astronomik alacakaranlık');
  return tx('Gece');
}

const STAR_COLOR: Record<string, string> = {
  O: tx('mavi'),
  B: tx('mavi-beyaz'),
  A: tx('beyaz'),
  F: tx('sarımsı beyaz'),
  G: tx('sarı'),
  K: tx('turuncu'),
  M: tx('kırmızı'),
};
/** Catalogue spectra that are known to be wrong or empty for famous stars. */
const SPECT_FIX: Record<string, string> = { Capella: 'G8III', Sirius: 'A1V', Polaris: 'F7Ib' };

/**
 * What kind of star a spectrum says it is, in plain words: "kırmızı süperdev", "sarı cüce",
 * "mavi-beyaz anakol yıldızı". Colour from the temperature class (O…M), size from the
 * luminosity class (I…V); "yıldız" when the spectrum says too little.
 */
export function starKind(spect: string, name = ''): string {
  const s = (SPECT_FIX[name] ?? spect ?? '').trim();
  if (!s) return tx('yıldız');
  if (/^D[ABOQZCX]?/.test(s) && !/^D[a-z]/.test(s)) return tx('beyaz cüce');
  if (/^W[NCRO]?/.test(s)) return tx('Wolf-Rayet yıldızı');
  if (/^(C|R|N)\d|^S\d/.test(s)) return tx('karbon yıldızı');
  const letter = s.match(/[OBAFGKM]/)?.[0];
  const color = letter ? STAR_COLOR[letter] : '';
  // The luminosity class: longest numerals first (III before II before I).
  const lc = s.match(/(Ia\+|Iab|Ia|Ib|III|II|IV|VI|V|I)(?![IV])/)?.[1] ?? '';
  let size = '';
  if (lc.startsWith('I') && !lc.startsWith('II') && !lc.startsWith('IV')) size = tx('süperdev');
  else if (lc === 'II') size = tx('parlak dev');
  else if (lc === 'III') size = tx('dev');
  else if (lc === 'IV') size = tx('altdev');
  else if (lc === 'VI') size = tx('altcüce');
  else if (lc === 'V') size = letter && 'GKM'.includes(letter) ? tx('cüce') : tx('anakol yıldızı');
  if (!color) return size || tx('yıldız');
  return size ? `${color} ${size}` : tx`${color} yıldız`;
}
