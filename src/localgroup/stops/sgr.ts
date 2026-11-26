import { plot } from '../../ui/lab/plot';
import { LMC_NOW, MW, SGR, VISIBLE } from '../../config/localgroup';
import { massBar } from './massBar';
import { armsOnly, streamMismatch } from '../physics/streamFit';
import { msun, num, slider, type Stop } from './types';
import { tx } from '../../i18n/core.ts';

export const sgrStop: Stop = {
  id: 'sgr',
  title: tx('Sagittarius akıntısı'),
  label: 'gözlem',
  camera: { target: [0, 0, 0], distKpc: 260, dir: [-0.15, -0.95, 0.27] },
  obs: tx`<p>Sagittarius cüce galaksisi Samanyolu’nun çekimiyle parçalanıyor; koparılan yıldızlar gökyüzünü saran iki kol oluşturuyor.
  Beyaz noktalar Gaia’nın ölçtüğü <b>~55 000 akıntı yıldızı</b> (uzaklıklı). Turuncu noktalar senin seçtiğin Samanyolu kütlesiyle
  hesaplanan <b>model</b> akıntı. Kolların nereye kadar uzandığı ve ne kadar büküldüğü, onları tutan kütleye bağlı.</p>`,
  eq: tx`<p class="lg-eq">r<sub>t</sub> = ( G m / (Ω² − ∂²Φ/∂r²) )<sup>1/3</sup></p>
  <p>Parçacık püskürtme: cüce 3 Gyr geriye, sonra bugüne integre edilir; her adımda gelgit yarıçapı <i>r<sub>t</sub></i>’deki
  iç ve dış Lagrange noktalarından yıldız bırakılır. Samanyolu sabit tutulur (yansıma hareketi yok); LMC isteğe bağlı.</p>`,
  sources: [
    { ref: SGR.ref, arxiv: SGR.arxiv },
    { ref: tx('Fardal ve ark. 2015 (parçacık püskürtme)'), arxiv: '1410.1861' },
    { ref: tx('Law ve Majewski 2010 (Sgr ve hale biçimi)'), arxiv: '1003.1132' },
  ],
  mount({ calc, bar, scene }) {
    const streams = scene.streams;
    const fig = document.createElement('div');
    const read = document.createElement('p');
    read.className = 'lg-read';
    const tried: { m: number; d: number }[] = [];
    let m200 = 1e12;
    let lmcM = 1.38e11;
    let alive = true;
    let obsArms: Float32Array | null = null;
    const run = async () => {
      read.textContent = tx('Hesaplanıyor…');
      const mw = { ...MW.value, halo: { ...MW.value.halo, m200 } };
      const out = await scene.compute.stream({
        mw,
        progenitor: SGR.value.state,
        progM: SGR.value.massSun,
        tBackGyr: 3,
        nPerStep: 2,
        ...(lmcM > 0 ? { lmcM, lmcState: LMC_NOW.value.state } : {}),
      });
      if (!out || !alive) return;
      streams?.setModel(out.stars);
      if (!obsArms && streams?.sgrPositions) obsArms = armsOnly(streams.sgrPositions, SGR.value.state);
      const d = obsArms ? streamMismatch(armsOnly(out.stars, SGR.value.state), obsArms) : NaN;
      if (Number.isFinite(d)) tried.push({ m: m200, d });
      const best = tried.reduce((a, b) => (b.d < a.d ? b : a), tried[0] ?? { m: m200, d });
      read.innerHTML = Number.isFinite(d)
        ? tx`Uyumsuzluk <b>${num(d, 1)} kpc</b>: gözlenen kol yıldızlarının modele ortalama uzaklığı, artı modelin dışarı taşan yıldızları (küçük = iyi uyum). En iyi deneme: ${msun(best.m)}.`
        : tx('Akıntı verisi yüklenemedi.');
      fig.innerHTML = plot(
        { min: 2e11, max: 3e12, log: true, label: tx('Samanyolu hale kütlesi M₂₀₀ (M☉)') },
        { min: 0, max: Math.max(10, ...tried.map((t) => t.d)) * 1.1, label: tx('Uyumsuzluk (kpc)') },
        [{ kind: 'scatter', x: tried.map((t) => t.m), y: tried.map((t) => t.d), cls: 's-halo', r: 4, label: 'denemelerin' }],
        tx('Akıntı uyumu ile hale kütlesi'),
      );
      bar.innerHTML = massBar(VISIBLE.mw.value, best.m) + tx`<p class="lg-note">Gereken: şimdiye kadar en iyi uyan hale kütlesi. Görünen: ${VISIBLE.mw.ref}.</p>`;
    };
    calc.append(
      slider({ label: tx('Samanyolu hale kütlesi M₂₀₀'), min: 2e11, max: 3e12, value: m200, log: true, fmt: msun, onInput: (v) => { m200 = v; void run(); } }),
      slider({ label: tx('LMC kütlesi'), min: 0, max: 2.5e11, value: lmcM, step: 1e10, fmt: (v) => (v > 0 ? msun(v) : tx('yok')), onInput: (v) => { lmcM = v; void run(); } }),
      read,
      fig,
    );
    return () => {
      alive = false;
      streams?.setModel(null);
    };
  },
};
