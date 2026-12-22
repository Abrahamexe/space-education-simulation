import { M31_OBS } from '../../config/localgroup';
import { EnsembleTracks } from '../render/EnsembleTracks';
import { num, type Stop } from './types';
import { tx } from '../../i18n/core.ts';

const N = 200;
const T_END = 10;

export const m31FutureStop: Stop = {
  id: 'm31future',
  title: tx('M31’in geleceği: belirsizlik'),
  label: 'simülasyon',
  camera: { target: [-190, 306, -141], distKpc: 1700, dir: [-0.6, -0.4, 0.7] },
  obs: tx`<p>Andromeda bize yaklaşıyor, ama <b>yandan</b> ne kadar hızlı kaydığı (teğet hızı) çok belirsiz: 57 ± 33 km/s.
  Kütleler de ancak %20–30 kesinlikle biliniyor. Bu yüzden “4,5 milyar yıl sonra kesin çarpışacak” demek artık doğru değil.
  Sawala ve ark. 2025, M33 ve LMC’yi de hesaba katınca 10 milyar yılda birleşme olasılığını <b>yaklaşık %50</b> buldu.</p>
  <p class="lg-note">Çizgiler: ölçüm hataları içinde ${N} olası gelecek (M31’in Samanyolu’na göre yolu). Turuncu: birleşir, mavi-gri:
  birleşmez. Işıltılı haleler: merkez değerlerle tek bir tam N-cisim örnek.</p>`,
  eq: tx`<p class="lg-eq">a<sub>i</sub> = Σ<sub>j</sub> G M<sub>j</sub>(&lt;r) r̂ / r² + a<sub>sürtünme</sub></p>
  <p>Dört hale (Samanyolu, M31, M33, LMC) birbirini çeker; iç içe geçince dinamik sürtünme yörünge enerjisini alır. Başlangıç
  değerleri her örnekte ölçüm hatalarından rastgele çekilir (Monte Carlo).</p>`,
  barTitle: tx('Birleşme olasılığı'),
  sources: [
    { ref: tx('Sawala ve ark. 2025, Nature Astronomy (Yerel Grup’un geleceği)'), arxiv: '2408.00064' },
    { ref: M31_OBS.ref, arxiv: '1805.04079' },
    { ref: tx('van der Marel ve ark. 2012 (eski “kesin çarpışma” sonucu)'), arxiv: '1205.6865' },
    { ref: tx('Bu sahne: yarı-analitik topluluk + Barnes–Hut N-cisim örneği (npm run bake:lg)') },
  ],
  mount({ calc, bar, scene }) {
    const read = document.createElement('p');
    read.className = 'lg-read';
    read.textContent = tx`${N} olası gelecek hesaplanıyor…`;
    calc.append(read);
    let tracks: EnsembleTracks | null = null;
    let alive = true;
    const time = scene.time;
    void (async () => {
      const ok = await time?.enter('m31');
      const meta = time?.baked?.header.meta;
      const r = await scene.compute.ensemble({ seed: 1, n: N, tEndGyr: T_END });
      if (!alive || !r || !scene.stage) return;
      tracks = new EnsembleTracks(r, T_END);
      scene.stage.scene.add(tracks.group);
      const pct = Math.round(100 * r.mergedFrac);
      const tm = Array.from(r.tMerge).filter(Number.isFinite).sort((a, b) => a - b);
      const median = tm.length ? tm[tm.length >> 1] : null;
      read.innerHTML = tx`10 Gyr içinde birleşen örnekler: <b>%${pct}</b> (${N} örnekten ${Math.round(r.mergedFrac * N)})${median !== null ? tx`; birleşenlerin ortanca zamanı <b>${num(median, 1)} Gyr</b>` : ''}.` +
        (ok && meta ? tx` Parçacıklı örnek (merkez değerler) ${Number(meta.merged) ? tx`<b>${num(Number(meta.tMerge), 1)} Gyr</b>’da birleşiyor` : tx('10 Gyr içinde <b>birleşmiyor</b>')}.` : '');
      bar.innerHTML = tx`<div class="lg-mass"><div class="lg-mass-row"><span>Birleşir (10 Gyr)</span><i class="lg-mass-merge" style="width: ${pct}%"></i><em>%${pct}</em></div>
        <div class="lg-mass-row"><span>Birleşmez</span><i class="lg-mass-apart" style="width: ${100 - pct}%"></i><em>%${100 - pct}</em></div>
        <p>Bu bir kanıt değil, <b>belirsizlik dersi</b>: aynı ölçümler hem birleşen hem birleşmeyen geleceklerle uyumlu.</p></div>`;
      if (time) {
        const prev = time.onTime;
        time.onTime = (t) => {
          prev?.(t);
          tracks?.setTime(t);
        };
      }
    })();
    return () => {
      alive = false;
      tracks?.dispose();
      if (time) {
        time.onTime = null;
        time.exit();
      }
    };
  },
};
