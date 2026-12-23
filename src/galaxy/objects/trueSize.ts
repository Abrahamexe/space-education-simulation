import type { NebulaDef } from '../../config/deepsky';
import type { ExtraDef } from '../../config/extragalactic';

/**
 * A picture's measured width over the width it is staged at (NebulaDef.onSky); undefined when the
 * picture could not be matched to a survey. Pure (tested); PictureSizes applies it.
 */
export function trueSize(d: NebulaDef | ExtraDef): number | undefined {
  return ('image' in d && typeof d.image === 'object' ? d.image.onSky : (d as NebulaDef).onSky)?.[1];
}

type OnSky = NonNullable<NebulaDef['onSky']>;
const rescaled = ([roll, , right = 0, up = 0]: OnSky, k: number): OnSky => [roll, 1, right / k, up / k];

/** The object as staged, or at its measured size (its frame with it, so that it fills the view as before). */
export function sizedDef<T extends NebulaDef | ExtraDef>(d: T, real: boolean): T {
  const k = trueSize(d);
  if (!real || k === undefined) return d;
  if ('kind' in d) {
    const n = d as NebulaDef;
    return { ...n, widthPc: n.widthPc * k, framePc: n.framePc * k, stagedWidthPc: n.widthPc, onSky: rescaled(n.onSky!, k) } as T;
  }
  const x = d as ExtraDef;
  const im = x.image!;
  return { ...x, framePc: x.framePc * k, image: { ...im, widthPc: im.widthPc * k, stagedWidthPc: im.widthPc, onSky: rescaled(im.onSky!, k) } } as T;
}
