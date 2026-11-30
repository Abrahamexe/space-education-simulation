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
