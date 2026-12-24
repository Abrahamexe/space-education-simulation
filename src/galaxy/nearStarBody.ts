import type { Facts, SystemDef } from '../config/deepsky';
import { AU_PER_PC, SUN_RADIUS_AU } from '../config/deepsky';
import { locale, tx } from '../i18n/core.ts';
import { starClass, starPhysics, type NearStar, type NearStars } from './NearStars';

/** A catalogue star's kind from its spectral type or colour and luminosity, e.g. "K türü dev". */
export function starKind(s: NearStar): string {
  const { cls, lum } = starClass(s.absMag, s.bv, s.names?.spect);
  if (lum === 'white') return tx('Beyaz cüce');
  if (lum === 'supergiant') return tx`${cls} türü süperdev`;
  if (lum === 'giant') return tx`${cls} türü dev`;
  if (cls === 'M') return tx('Kırmızı cüce (M türü)');
  return tx`${cls} türü anakol yıldızı`;
}

/** A near star's name: its proper name, Bayer/Flamsteed designation or HIP number, else its kind. */
export function starTitle(s: NearStar): string {
  const n = s.names;
  return n?.name || n?.designation || (n?.hip ? `HIP ${n.hip}` : starKind(s));
}

/**
 * A catalogue star of the N layer as a star system the galaxy view can draw and fly to: true size and
 * colour from its measured brightness and colour (no close-up photo exists of any of them), with the
 * card that says so.
 */
export function nearStarDef(ns: NearStars, i: number): { def: SystemDef; name: string } {
  const s = ns.star(i);
  const kind = starKind(s);
  const name = starTitle(s);
  const { lum } = starClass(s.absMag, s.bv, s.names?.spect);
  const ph = starPhysics(s.absMag, s.bv, lum);
  const n = (x: number, d: number) => x.toLocaleString(locale, { maximumFractionDigits: d, minimumFractionDigits: d });
  const big = (x: number) => (x < 10 ? n(x, x < 0.1 ? 3 : x < 1 ? 2 : 1) : Math.round(x).toLocaleString(locale));
  const facts: Facts = {
    type: `${name === kind ? tx('Yıldız') : kind} · ${s.gaia ? tx('Gaia DR3 kataloğu') : tx('Hipparcos kataloğu')}`,
    stats: [
      ...(s.names?.name && s.names.designation ? [[tx('Bayer / Flamsteed'), s.names.designation] as const] : []),
      ...(s.names?.spect ? [[tx('Tayf türü'), s.names.spect] as const] : []),
      [tx('Görünür parlaklık'), `${n(s.vmag, 1)} ${tx('kadir')}`],
      [tx('Mutlak parlaklık'), `${n(s.absMag, 1)} ${tx('kadir')}`],
      [tx('Sıcaklık'), `≈${(Math.round(ph.tempK / 100) * 100).toLocaleString(locale)} K`],
      [tx('Yarıçap'), tx`Güneş’in ≈${big(ph.radiusSun)} katı`],
      [tx('Toplam ışıma'), tx`Güneş’in ≈${big(ph.lumSun)} katı`],
      [tx('Kütle (tahmini)'), tx`Güneş’in ≈${big(ph.massSun)} katı`],
    ],
    text: `${
      s.gaia
        ? tx('Gaia’nın ölçtüğü yaklaşık iki milyar yıldızdan biri. Konumu ve uzaklığı ESA Gaia uydusunun paralaks ölçümünden; uzak yıldızlarda paralaks küçüldükçe uzaklık belirsizleşir.')
        : tx('Konumu ve uzaklığı Hipparcos uydusunun paralaks ölçümünden (HYG kataloğu).')
    } ${tx('Bu yıldızın yakın çekim fotoğrafı yok: gördüğün gövde, ölçülen renk ve parlaklıktan hesaplanan sıcaklık ve yarıçapla çizilmiş bilimsel bir modeldir (bolometrik düzeltme, Stefan–Boltzmann yasası). Yüzeydeki kaynama, lekeler ve parlamalar Güneş’e benzetilerek canlandırılmıştır.')}`,
  };
  const { ra, dec } = ns.equatorial(i);
  const radiusPc = (ph.radiusSun * SUN_RADIUS_AU) / AU_PER_PC;
  return {
    name,
    def: {
      kind: 'system',
      id: `near-star-${i}`,
      name,
      short: name,
      category: 'system',
      ra,
      dec,
      distPc: s.distPc,
      framePc: radiusPc * 40,
      facts,
      stars: [{ name, radiusSun: ph.radiusSun, tempK: ph.tempK, massSun: ph.massSun, unmeasured: 'derived' }],
      supergiant: lum === 'supergiant' && ph.tempK < 5000,
    },
  };
}
