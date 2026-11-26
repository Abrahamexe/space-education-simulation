import { Vector3 } from 'three';
import { plot } from '../../ui/lab/plot';
import { LEO1_SPEED, MW, VISIBLE } from '../../config/localgroup';
import evidence from '../../data/generated/lgevidence.json';
import { minHaloMassBound } from '../physics/escape';
import { vEsc } from '../physics/potential';
import { massBar } from './massBar';
import { msun, num, slider, type Stop } from './types';
import { tx } from '../../i18n/core.ts';

const leo = evidence.dwarfs.find((d) => d.id === 'leo1')!;
const R_LEO = Math.hypot(...leo.posKpc);

export const leo1Stop: Stop = {
  id: 'leo1',
  title: tx('Kaçış hızı ve Leo I'),
  label: 'gözlem',
  camera: { target: [leo.posKpc[0] / 2, leo.posKpc[1] / 2, leo.posKpc[2] / 2], distKpc: 700, dir: [0.2, -0.85, 0.48] },
  obs: tx`<p><b>Leo I</b> Samanyolu’nun en uzak uydularından biri: merkezden yaklaşık <b>${num(R_LEO)} kpc</b> uzakta ve
  Hubble’ın ölçtüğü öz hareketle birlikte yaklaşık <b>${LEO1_SPEED.value.vKms} km/s</b> hızla gidiyor. Bu kadar uzakta bu kadar
  hızlı bir cisim, Samanyolu’nun kütlesi yetmezse kaçar gider. Bağlı kalması için Samanyolu ne kadar ağır olmalı?</p>`,
  eq: tx`<p class="lg-eq">v<sub>kaçış</sub>(r) = √(−2 Φ(r)), &nbsp; Φ = Φ<sub>hale</sub> + Φ<sub>disk</sub> + Φ<sub>şişkinlik</sub></p>
  <p>Hale NFW profili, disk Miyamoto–Nagai, şişkinlik Hernquist. Leo I bağlıysa <i>v ≤ v<sub>kaçış</sub>(r)</i>: bu, hale kütlesine
  bir <b>alt sınır</b> verir.</p>`,
  sources: [
    { ref: LEO1_SPEED.ref, arxiv: LEO1_SPEED.arxiv },
    { ref: tx('Boylan-Kolchin ve ark. 2013 (Leo I ve Samanyolu kütlesi)'), arxiv: '1210.6046' },
    { ref: MW.ref, arxiv: MW.arxiv },
  ],
  mount({ calc, bar, scene }) {
    const fig = document.createElement('div');
    const read = document.createElement('p');
    read.className = 'lg-read';
    const bound = minHaloMassBound(R_LEO, LEO1_SPEED.value.vKms, MW.value);
    const rs = Array.from({ length: 80 }, (_, i) => 5 * 1.05 ** i).filter((r) => r <= 400);
    const draw = (m200: number) => {
      const mw = { ...MW.value, halo: { ...MW.value.halo, m200 } };
      const v = rs.map((r) => vEsc(mw, r));
      const esc = vEsc(mw, R_LEO);
      fig.innerHTML = plot(
        { min: 5, max: 400, log: true, label: tx('Merkezden uzaklık r (kpc)') },
        { min: 0, max: 700, label: tx('Kaçış hızı (km/s)') },
        [
          { kind: 'line', x: rs, y: v, cls: 's-halo', label: tx('bu hale kütlesiyle kaçış hızı') },
          { kind: 'scatter', x: [R_LEO], y: [LEO1_SPEED.value.vKms], err: [LEO1_SPEED.value.errKms], cls: 's-obs', r: 5, label: tx('Leo I (gözlem)') },
        ],
        tx('Kaçış hızı eğrisi ve Leo I'),
      );
      read.innerHTML = esc >= LEO1_SPEED.value.vKms
        ? tx`Kaçış hızı Leo I’de <b>${num(esc)} km/s</b> ≥ ${LEO1_SPEED.value.vKms}: <b>Leo I bağlı kalır.</b>`
        : tx`Kaçış hızı Leo I’de <b>${num(esc)} km/s</b> &lt; ${LEO1_SPEED.value.vKms}: <b>Leo I kaçar.</b> Hale kütlesini artır.`;
      bar.innerHTML = massBar(VISIBLE.mw.value, bound) +
        tx`<p class="lg-note">Gereken: Leo I’i tutan en küçük hale kütlesi (M<sub>200</sub>, alt sınır) = <b>${bound ? msun(bound) : '—'}</b>. Görünen: ${VISIBLE.mw.ref}.</p>`;
    };
    calc.append(slider({ label: tx('Samanyolu hale kütlesi M₂₀₀'), min: 1e10, max: 3e12, value: 2e11, log: true, fmt: msun, onInput: draw }), fig, read);
    const unlabel = scene.addLabel('Leo I', new Vector3(...leo.posKpc), true);
    return () => unlabel();
  },
};
