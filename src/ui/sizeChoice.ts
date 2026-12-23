import type { NebulaDef } from '../config/deepsky';
import type { ExtraDef } from '../config/extragalactic';
import { sizeMode } from '../core/sizeMode';
import { trueSize } from '../galaxy/objects/trueSize';
import { strings } from '../i18n';
import { tx, locale } from '../i18n/core.ts';
import { popGroup, segmented } from './popButton';

/** "Ölçek": the Solar System's Sinematik / Gerçek, for the maps beyond it. */
export function sizeChoice(): HTMLElement {
  const t = strings().tools;
  const seg = segmented(t.scale, [
    { label: t.cinematic, title: tx('Cisimler kolay görünsün diye büyütülür'), isOn: () => !sizeMode.real, pick: () => sizeMode.set('cinematic') },
    { label: t.real, title: tx('Cisimler ölçülen boyutlarında, hiçbiri büyütülmez'), isOn: () => sizeMode.real, pick: () => sizeMode.set('real') },
  ]);
  sizeMode.onChange(seg.sync);
  return popGroup(t.scale, seg.el);
}

/** What the card says of a photographed object's drawn size. */
export function sizeNoteOf(d: NebulaDef | ExtraDef | undefined): string | undefined {
  if (!d || !d.image) return undefined;
  const k = trueSize(d);
  if (k === undefined) return tx('Boyutu yaklaşık: fotoğrafın gökyüzündeki boyu ölçülemedi.');
  if (sizeMode.real) return tx('Fotoğraf, gökyüzünde ölçülen boyunda çizildi.');
  if (Math.abs(k - 1) < 0.1) return undefined;
  return tx`Sinematik ölçekte: gerçek boyunun ${(1 / k).toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} katı çizildi.`;
}
