import type { Facts } from '../../config/deepsky';
import { locale, tx } from '../../i18n/core.ts';
import { acrossLy, paintOf, shapeOf, type DistanceSource, type GalaxyEntry, type Shape } from './entry.ts';

const SHAPE: Record<Shape, string> = {
  elliptical: tx('Eliptik galaksi'),
  lens: tx('Merceksi galaksi'),
  spiral: tx('Sarmal galaksi'),
  barred: tx('Çubuklu sarmal galaksi'),
  irregular: tx('Düzensiz galaksi'),
  unknown: tx('Galaksi · türü belirsiz'),
};

export const kindOf = (e: GalaxyEntry): string => SHAPE[shapeOf(e.type)];

const FROM_SPEED = tx('uzaklaşma hızından (H₀ = 70): birkaç milyon ışık yılı yanılabilir');
const HOW: Record<DistanceSource, string> = {
  M: tx('ölçüldü (Cosmicflows-4)'),
  N: tx('ölçüldü (Cosmicflows-3)'),
  P: tx('ölçüldü (PHANGS)'),
  C: tx('içinde olduğu kümeninki'),
  K: FROM_SPEED,
  Z: FROM_SPEED,
};

/** The papers behind it, for the scientific tab. */
export const SOURCE: Record<DistanceSource, string> = {
  M: 'Cosmicflows-4 (Tully+ 2023)',
  N: 'Cosmicflows-3 (Tully+ 2016)',
  P: 'PHANGS (Leroy+ 2021)',
  C: tx('kümenin uzaklığı'),
  K: tx('2MRS, uzaklaşma hızından'),
  Z: tx('OpenNGC, uzaklaşma hızından'),
};

export const LIST_SOURCE = tx('OpenNGC (M. Verga, CC BY-SA 4.0); uzaklıklar Cosmicflows-4 ve 3, PHANGS, 2MRS');

const f = (v: number, d = 1) => v.toLocaleString(locale, { maximumFractionDigits: d });

/** Two figures for a width: the catalogue's edge is no sharper than that. */
export const wide = (ly: number): string => tx`${Number(ly.toPrecision(2)).toLocaleString(locale)} ışık yılı`;

export function factsOf(e: GalaxyEntry): Facts {
  const p = paintOf(e);
  const stats: [string, string][] = [
    [tx('Uzaklığı nereden?'), HOW[e.how]],
    [tx('Çap'), wide(acrossLy(e))],
    [tx('Gökyüzündeki boyu'), `${f(e.maj)}′ × ${f(e.min)}′`],
  ];
  if (e.mag !== null) stats.push([tx('Görünen parlaklık'), tx`${f(e.mag)} kadir`]);
  if (p && p.look !== 'irregular') stats.push([tx('Bize göre eğimi'), p.incDeg > 80 ? tx('yandan') : tx`yaklaşık ${f(Math.round(p.incDeg / 5) * 5, 0)}°`]);
  if (e.cz !== null) stats.push([tx('Hızı'), e.cz >= 0 ? tx`${f(e.cz, 0)} km/s uzaklaşıyor` : tx`${f(-e.cz, 0)} km/s yaklaşıyor`]);
  const drawn = p
    ? tx('Görüntü bir fotoğraf değil: ölçülen boyundan, basıklığından, eğiminden ve türünden çizildi. Kollarının, toz şeritlerinin ve yıldız kümelerinin yerleri temsilîdir.')
    : tx('Görüntü bir fotoğraf değil: ölçülen boyundan ve basıklığından çizildi. Işığının dağılımı ve küresel kümeleri bu tür galaksilerin ortalamasıdır.');
  return { type: e.type ? `${kindOf(e)} · ${e.type}` : kindOf(e), stats, text: drawn };
}
