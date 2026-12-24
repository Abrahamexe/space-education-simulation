import { H0, OMEGA_M } from '../config/universe';
import { comovingIn, lookbackGyr } from '../physics/formulas';
import { lang, pct, tx } from '../i18n/core.ts';
import { num } from './format';

/** The live parts of the Bilimsel tab: another H₀ and Ωₘ, and the table as a file. */

/** The same redshift in a universe with other numbers. */
function read(z: number, h0: number, om: number): string {
  const d = comovingIn(z, h0, om);
  const change = 100 * (d / comovingIn(z, H0, OMEGA_M) - 1);
  const shift = Math.abs(change) < 0.05 ? '' : ` (${change > 0 ? '+' : '−'}${pct(num(Math.abs(change), 1))})`;
  return tx`Uzaklık ${num(d, d < 100 ? 1 : 0)} Mpc${shift} · ışık ${num(lookbackGyr(z, h0, om), 2)} milyar yıldır yolda`;
}

export const cosmoHtml = (z: number): string => `<div class="sci-eq sci-cosmo" data-cosmo="${z}"><h4>${tx('Başka bir evrende ne olurdu?')}</h4>
  <label><span>H₀</span><input type="range" min="60" max="80" step="0.5" value="${H0}"><output>${num(H0, 1)}</output></label>
  <label><span>Ωₘ</span><input type="range" min="0.1" max="1" step="0.01" value="${OMEGA_M}"><output>${num(OMEGA_M, 2)}</output></label>
  <p class="sci-num" role="status">${read(z, H0, OMEGA_M)}</p><p class="sci-note">${tx`Planck uydusu H₀ = ${num(67.4)}, Sefe ve süpernova ölçümleri (SH0ES) ${num(73, 0)} buluyor. Harita ${H0} ile çizili kalır.`}</p></div>`;

document.addEventListener('input', (e) => {
  const box = (e.target as HTMLElement).closest?.<HTMLElement>('[data-cosmo]');
  if (!box) return;
  const [h0, om] = [...box.querySelectorAll('input')].map((i) => Number(i.value));
  const [a, b] = [...box.querySelectorAll('output')];
  a.textContent = num(h0, 1);
  b.textContent = num(om, 2);
  box.querySelector('[role=status]')!.textContent = read(Number(box.dataset.cosmo), h0, om);
});

/** Turkish numbers carry decimal commas: the columns are then parted by semicolons, as Excel expects. */
const SEP = lang === 'tr' ? ';' : ',';
const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-csv]');
  const pane = b?.closest<HTMLElement>('.ct-pane');
  if (!pane) return;
  const name = pane.parentElement?.closest('.galaxy-card, .panel')?.querySelector('h1, h2, h3')?.textContent?.trim() ?? 'kosmos';
  const lines = [[tx('Büyüklük'), tx('Değer'), tx('Durum'), tx('Kaynak'), tx('Bağlantı')]];
  for (const row of pane.querySelectorAll('dl.sci > div')) {
    if (row.closest('[data-measure]')) continue;
    const from = row.querySelector<HTMLElement>('dd a, dd span');
    lines.push([row.querySelector('dt')!.firstChild!.textContent!, row.querySelector('dd')!.firstChild!.textContent!, row.querySelector('dt i')?.textContent ?? '', from?.textContent ?? '', from instanceof HTMLAnchorElement ? from.href : '']);
  }
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines.map((l) => l.map(cell).join(SEP)).join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]+/g, '-')}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});
