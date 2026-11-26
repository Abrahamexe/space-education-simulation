import { Vector3 } from 'three';
import { plot } from '../../ui/lab/plot';
import { VISIBLE } from '../../config/localgroup';
import evidence from '../../data/generated/lgevidence.json';
import { massToLight, wolfMass } from '../physics/wolf';
import { massBar } from './massBar';
import { msun, num, slider, type Stop } from './types';
import { tx } from '../../i18n/core.ts';

type Dwarf = (typeof evidence.dwarfs)[number];
const lum = (mv: number) => 10 ** (-0.4 * (mv - 4.83));
const DWARFS = evidence.dwarfs.filter((d) => d.host === 'mw' && d.id !== 'sagittariusdsph').sort((a, b) => a.mv - b.mv);

export const dwarfsStop: Stop = {
  id: 'dwarfs',
  title: tx('Cüce küresel galaksiler'),
  label: 'gözlem',
  camera: { target: [0, 0, 0], distKpc: 420, dir: [-0.5, -0.6, 0.62] },
  obs: tx`<p>Samanyolu’nun uydusu olan cüce galaksilerde yıldızlar dönmez, rastgele kaynaşır. Tayftan ölçülen
  <b>hız dağılımı σ</b> (yıldızların hızlarının ne kadar saçıldığı) ve galaksinin <b>yarı-ışık yarıçapı</b>, içerdeki kütleyi verir.
  Yıldızlar bu hızlarda dağılmadan kalıyorsa, onları tutan kütle oradadır.</p>`,
  eq: tx`<p class="lg-eq">M½ = 3 σ² r½ / G = 4 σ² R<sub>h</sub> / G</p>
  <p>Wolf tahmincisi: <i>r½ ≈ 4/3 R<sub>h</sub></i> üç boyutlu yarı-ışık yarıçapı. Yörünge şeklinden en az etkilenen yarıçap bu olduğu
  için sonuç sağlamdır. Kütle/ışık oranı M/L: Güneş için 1, yaşlı yıldız toplulukları için ~2.</p>`,
  sources: [
    { ref: tx('Wolf ve ark. 2010 (kütle tahmincisi)'), arxiv: '0908.2995' },
    { ref: 'McConnachie 2012 (σ, R_h, M_V)', arxiv: '1204.1562' },
    { ref: tx('Simon 2019 (ultra-sönük cüceler derlemesi)'), arxiv: '1901.05465' },
  ],
  mount({ calc, bar, scene }) {
    let sel: Dwarf = DWARFS.find((d) => d.id === 'draco') ?? DWARFS[0];
    let sigma = sel.sigma;
    const pick = document.createElement('label');
    pick.className = 'lg-slider';
    pick.innerHTML = tx`<span>Cüce galaksi</span><select>${DWARFS.map((d) => `<option value="${d.id}"${d.id === sel.id ? ' selected' : ''}>${d.name}</option>`).join('')}</select>`;
    const sWrap = document.createElement('div');
    const info = document.createElement('p');
    info.className = 'lg-read';
    const fig = document.createElement('div');
    let unlabel = () => {};

    const draw = () => {
      const m = wolfMass(sigma, sel.rhPc);
      const ml = massToLight(m, sel.mv);
      const vis = (VISIBLE.upsilonStar * lum(sel.mv)) / 2;
      info.innerHTML = tx`σ = <b>${num(sigma, 1)} km/s</b> (ölçülen ${num(sel.sigma, 1)} ± ${num(sel.eSigma, 1)}), R<sub>h</sub> = <b>${num(sel.rhPc)} pc</b>, M<sub>V</sub> = ${num(sel.mv, 1)} → M½ = <b>${msun(m)}</b>, M/L ≈ <b>${num(ml)}</b>`;
      const xs = DWARFS.map((d) => lum(d.mv));
      const ys = DWARFS.map((d) => massToLight(wolfMass(d.sigma, d.rhPc), d.mv));
      fig.innerHTML = plot(
        { min: 1e2, max: 1e8, log: true, label: tx('Parlaklık L (L☉)') },
        { min: 0.5, max: 1e5, log: true, label: tx('Kütle/ışık M/L (yarı-ışık içinde)') },
        [
          { kind: 'line', x: [1e2, 1e8], y: [2, 2], cls: 's-vis', label: tx('yalnız yıldızlar (M/L ≈ 2)') },
          { kind: 'scatter', x: xs, y: ys, cls: 's-dim', r: 3, label: tx('Samanyolu cüceleri') },
          { kind: 'scatter', x: [lum(sel.mv)], y: [ml], cls: 's-obs', r: 6, label: sel.name },
        ],
        tx('Cüce galaksilerde kütle/ışık oranı ile parlaklık'),
      );
      bar.innerHTML = massBar(vis, m) + tx`<p class="lg-note">Görünen: yıldızlar, M/L = ${VISIBLE.upsilonStar} ile (yarı-ışık içindeki ışığın kütlesi).</p>`;
    };
    const select = (d: Dwarf) => {
      sel = d;
      sigma = d.sigma;
      sWrap.replaceChildren(
        slider({ label: tx('Hız dağılımı σ'), min: Math.max(0.5, d.sigma * 0.3), max: d.sigma * 2, value: d.sigma, fmt: (v) => `${num(v, 1)} km/s`, onInput: (v) => { sigma = v; draw(); } }),
      );
      unlabel();
      unlabel = scene.addLabel(d.name, new Vector3(...d.posKpc), true);
      draw();
    };
    pick.querySelector('select')!.addEventListener('change', (e) => select(DWARFS.find((d) => d.id === (e.target as HTMLSelectElement).value)!));
    calc.append(pick, sWrap, info, fig);
    select(sel);
    return () => unlabel();
  },
};
