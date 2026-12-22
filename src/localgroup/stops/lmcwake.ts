import { HALOS, LMC_VISIBLE } from '../../config/localgroup';
import { massBar } from './massBar';
import { num, type Stop } from './types';
import { tx } from '../../i18n/core.ts';

export const lmcWakeStop: Stop = {
  id: 'lmcwake',
  title: tx('LMC izi ve dinamik sürtünme'),
  label: 'simülasyon',
  camera: { target: [0, -20, -20], distKpc: 330, dir: [0.75, -0.35, 0.55] },
  obs: tx`<p>Büyük Macellan Bulutu (LMC) Samanyolu’na ilk kez düşüyor ve kendi karanlık madde halesini taşıyor. Samanyolu halesi
  <b>parçacıklardan</b> oluşuyorsa, LMC geçerken onları çeker: arkasında bir yoğunluk <b>izi</b> kalır ve bu iz LMC’yi yavaşlatır
  (dinamik sürtünme). Bütün hale de LMC’ye doğru kayar. Conroy ve ark. 2021, uzak hale yıldızlarında tam bu izi gözledi.</p>
  <p class="lg-note">Mavi: Samanyolu’nun karanlık madde halesi; parlaklık, LMC’siz aynı simülasyona göre yoğunluk fazlası. Camgöbeği: LMC’nin halesi.</p>`,
  eq: tx`<p class="lg-eq">dv/dt = − 4π G² M ρ ln Λ · [erf(X) − 2X e<sup>−X²</sup>/√π] · v / v³, &nbsp; X = v / (√2 σ)</p>
  <p>Chandrasekhar formülü: iz, LMC’nin kütlesi <i>M</i> ve halenin yoğunluğu <i>ρ</i> ile büyür. Karanlık madde ortadan kalksa
  bu iz de olmazdı.</p>`,
  barTitle: tx('LMC: görünen / gereken kütle'),
  sources: [
    { ref: tx('Conroy ve ark. 2021, Nature 592, 534 (halede gözlenen iz)'), arxiv: '2104.09515' },
    { ref: tx('Garavito-Camargo ve ark. 2019 (LMC izinin simülasyonu)'), arxiv: '1902.05089' },
    { ref: HALOS.lmc.nfw.ref, arxiv: HALOS.lmc.nfw.arxiv },
    { ref: tx('Bu sahne: Barnes–Hut N-cisim, LMC’li ve LMC’siz iki koşu (npm run bake:lg)') },
  ],
  mount({ calc, bar, scene }) {
    const read = document.createElement('p');
    read.className = 'lg-read';
    calc.append(read);
    bar.innerHTML =
      massBar(LMC_VISIBLE.value, HALOS.lmc.nfw.value.m200) +
      tx`<p class="lg-note">Gereken: Orphan akıntısının bükülmesinden ölçülen LMC kütlesi. Görünen: ${LMC_VISIBLE.ref}.</p>`;
    const time = scene.time;
    if (!time) return () => {};
    let last = 0;
    time.onTime = (t) => {
      const now = performance.now();
      if (now - last < 250) return;
      last = now;
      const e = time.peakExcess();
      read.innerHTML = tx`Zaman <b>${t >= 0 ? '+' : '−'}${num(Math.abs(t), 2)} Gyr</b>. ${e !== null ? tx`Halenin en yoğun %2’lik kısmı LMC’siz duruma göre en az <b>%${num(100 * e)}</b> daha yoğun.` : ''}`;
    };
    void time.enter('lmc').then((ok) => {
      if (!ok) read.textContent = tx('Simülasyon verisi yüklenemedi.');
    });
    return () => {
      time.onTime = null;
      time.exit();
    };
  },
};
