import { plot } from '../../ui/lab/plot';
import { VISIBLE } from '../../config/localgroup';
import { predictSpeed, timingCurve, timingMass } from '../physics/timing';
import { massBar } from './massBar';
import { msun, num, slider, type Stop } from './types';
import { tx } from '../../i18n/core.ts';

const R_NOW = 770;
const V_NOW = -109;
const T_NOW = 13.8;

export const timingStop: Stop = {
  id: 'timing',
  title: tx('Zamanlama argümanı'),
  label: 'gözlem',
  camera: { target: [-190, 306, -141], distKpc: 1500, dir: [-0.55, -0.45, 0.7] },
  obs: tx`<p>Evren genişlerken Andromeda (M31) bize <b>yaklaşıyor</b>: radyal hızı yaklaşık <b>−109 km/s</b>, uzaklığı <b>770 kpc</b>.
  Samanyolu ile M31, Büyük Patlama’da birlikte doğup birbirinden uzaklaşmış olmalı. Bugün geri dönüyorlarsa aralarındaki çekim
  genişlemeyi durdurup tersine çevirmiş demektir. Bunun için ne kadar kütle gerekir?</p>`,
  eq: tx`<p class="lg-eq">r = A (1 − cos η), &nbsp; t = B (η − sin η), &nbsp; A³ = G M B²</p>
  <p>Radyal Kepler yörüngesi: <i>r</i> ayrım, <i>t</i> Büyük Patlama’dan beri geçen süre (13,8 Gyr). Bugünkü <i>r</i> ve <i>t</i> verilince
  her <i>M</i> bir bugünkü hız öngörür; gözlenen −109 km/s’yi veren <i>M</i> “zamanlama kütlesi”dir.</p>`,
  sources: [
    { ref: tx('Kahn ve Woltjer 1959, ApJ 130, 705') },
    { ref: tx('Li ve White 2008 (kozmolojik simülasyonlarla ayar)'), arxiv: '0710.3740' },
    { ref: tx('van der Marel ve ark. 2012 (M31 uzaklığı ve hızı)'), arxiv: '1205.6864' },
  ],
  mount({ calc, bar }) {
    const fig = document.createElement('div');
    const read = document.createElement('p');
    read.className = 'lg-read';
    const solved = timingMass(R_NOW, V_NOW, T_NOW);
    const draw = (m: number) => {
      const c = timingCurve(m, R_NOW, T_NOW, 120);
      const p = predictSpeed(m, R_NOW, T_NOW);
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < c.length; i += 2) {
        xs.push(c[i]);
        ys.push(c[i + 1]);
      }
      fig.innerHTML = plot(
        { min: 0, max: 14, label: tx('Büyük Patlama’dan beri (Gyr)') },
        { min: 0, max: 1400, label: tx('Samanyolu–M31 ayrımı (kpc)') },
        [
          ...(xs.length ? [{ kind: 'line' as const, x: xs, y: ys, cls: 's-halo', label: tx('bu kütleyle yörünge') }] : []),
          { kind: 'scatter', x: [T_NOW], y: [R_NOW], cls: 's-obs', r: 5, label: tx('bugün (gözlem)') },
        ],
        tx('Zamanlama argümanı: ayrımın zamana göre değişimi'),
      );
      read.innerHTML = p
        ? tx`Bu kütle bugün <b>${num(p.vKms)} km/s</b> öngörüyor; gözlenen <b>${V_NOW} km/s</b>. ${Math.abs(p.vKms - V_NOW) < 6 ? tx('<b>Tuttu!</b>') : p.vKms > V_NOW ? tx('Kütleyi artır.') : tx('Kütleyi azalt.')}`
        : tx('Bu kütleyle Samanyolu ve M31 hâlâ birbirinden uzaklaşıyor olurdu: <b>bugün yaklaşmaları açıklanamaz</b>. Kütleyi artır.');
      bar.innerHTML = massBar(VISIBLE.pair.value, p && Math.abs(p.vKms - V_NOW) < 6 ? m : solved?.mSun ?? null) +
        tx`<p class="lg-note">Tam çözüm: <b>${solved ? msun(solved.mSun) : '—'}</b>. Görünen madde: ${VISIBLE.pair.ref}.</p>`;
    };
    calc.append(slider({ label: tx('Toplam kütle M'), min: 1e11, max: 2e13, value: 1e12, log: true, fmt: msun, onInput: draw }), fig, read);
    return () => {};
  },
};
