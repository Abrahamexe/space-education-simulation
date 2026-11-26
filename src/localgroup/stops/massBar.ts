import { tx, locale } from '../../i18n/core.ts';
/**
 * "Visible vs required mass" bars on a log scale (10^6 … 10^14 Msun), with the ratio in words.
 * Pure string builder: no DOM, so it is unit-tested.
 */

const LO = 6;
const HI = 14;

function sciTr(x: number): string {
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  const sup = String(e).replace(/[-0-9]/g, (c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
  return `${m.toLocaleString(locale, { maximumFractionDigits: 1 })} × 10${sup} M☉`;
}

const width = (m: number) => {
  const w = ((Math.log10(Math.max(m, 1)) - LO) / (HI - LO)) * 100;
  return Math.min(100, Math.max(0, w)).toFixed(1);
};

export function massBar(visible: number, required: number | null): string {
  const ok = required !== null && Number.isFinite(required) && required > 0;
  let words: string;
  if (!ok) words = tx('Bu değerlerle çözüm yok: kaydırıcıyı değiştir.');
  else if (required <= visible) words = tx('Görünen madde yetiyor: fazladan kütleye gerek yok.');
  else {
    const r = required / visible;
    words = tx`Gereken kütle görünenin <b>${r >= 10 ? Math.round(r).toLocaleString(locale) : r.toLocaleString(locale, { maximumFractionDigits: 1 })} katı</b>. Aradaki fark görünmeyen kütle: karanlık madde.`;
  }
  return tx`<div class="lg-mass">
  <div class="lg-mass-row"><span>Görünen (yıldız + gaz)</span><i class="lg-mass-vis" style="width: ${width(visible)}%"></i><em>${sciTr(visible)}</em></div>
  <div class="lg-mass-row"><span>Gereken (hareketten)</span>${ok ? `<i class="lg-mass-req" style="width: ${width(required)}%"></i><em>${sciTr(required)}</em>` : '<em>—</em>'}</div>
  <p>${words}</p>
</div>`;
}
