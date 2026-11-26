import evidence from '../../data/generated/lgevidence.json';
import { tx } from '../../i18n/core.ts';

const row = (label: string, n: number, max: number, cls: string, note: string) =>
  `<div class="lg-mass-row"><span>${label}</span><i class="${cls}" style="width: ${Math.min(100, (100 * Math.log10(1 + n)) / Math.log10(1 + max)).toFixed(1)}%"></i><em>${note}</em></div>`;

/** "Open questions on small scales" card: honest about what ΛCDM predicts and what is still argued. */
export const SMALL_SCALE = {
  title: tx('Açık sorular: küçük ölçekler'),
  html: tx`
  <section><h4>Gözlem ve öngörü</h4>
  <p>Soğuk karanlık madde (ΛCDM) Samanyolu büyüklüğünde bir halenin içinde <b>yüzlerce</b> küçük alt-hale öngörür. Görülen uydu
  sayısı ise bundan azdır. Bu fark zamanla büyük ölçüde kapandı, ama bütün ayrıntılar oturmuş değil.</p>
  <div class="lg-mass">
    ${row('1999: klasik uydular', 11, 600, 'lg-mass-vis', '~11')}
    ${row(tx('McConnachie 2012 kataloğu'), evidence.mwSatellites, 600, 'lg-mass-vis', String(evidence.mwSatellites))}
    ${row(tx('Bugün bilinen (DES, Gaia…)'), 60, 600, 'lg-mass-vis', '~60')}
    ${row(tx('Tamlık düzeltmesiyle beklenen'), 220, 600, 'lg-mass-req', '~220')}
    ${row(tx('ΛCDM alt-haleleri (ışıksız dahil)'), 500, 600, 'lg-mass-req', tx('yüzlerce'))}
  </div>
  <p class="lg-note">Logaritmik çubuklar. Beklenen sayı, gökyüzü taramalarının sönük cüceleri ne kadar kaçırdığı hesaba katılarak bulunur.</p></section>
  <section><h4>Eksik uydular</h4>
  <p>1999’da yalnız ~11 uydu biliniyordu (Klypin ve ark. 1999; Moore ve ark. 1999). SDSS, DES ve Gaia çok sönük cüceler buldu;
  tamlık düzeltmesiyle ~220 parlak uydu bekleniyor (Nadler ve ark. 2020). En küçük alt-haleler ise yeniden iyonlaşma yüzünden
  yıldız oluşturamamış, <b>karanlık</b> kalmış olmalı. Bunlar ancak akıntıların bozulmasından ya da mercekten görülebilir.</p></section>
  <section><h4>Çok büyük, batamayacak kadar (too-big-to-fail)</h4>
  <p>Simülasyonlardaki en büyük alt-haleler, en parlak cücelerin iç hızlarından daha yoğun çıkıyordu (Boylan-Kolchin ve ark. 2011).
  Önerilen çözümler: süpernova geri beslemesinin hale merkezlerini gevşetmesi, Samanyolu’nun biraz daha hafif olması ya da kendi
  kendisiyle etkileşen karanlık madde. Tartışma sürüyor.</p></section>
  <section><h4>Uydu düzlemi</h4>
  <p>Samanyolu’nun uydularının çoğu ince bir düzlemde dizilmiş görünüyor (Pawlowski ve ark. 2012). Gaia’nın öz hareketleriyle
  yapılan yeni bir analiz, düzlemin geçici olduğunu ve ΛCDM’de o kadar da nadir olmadığını öne sürdü (Sawala ve ark. 2023).</p></section>
  <section><h4>Kaynak</h4><ul class="lg-src">
    <li>Klypin ve ark. 1999 · <a href="https://arxiv.org/abs/astro-ph/9901240" target="_blank" rel="noopener">arXiv:astro-ph/9901240</a></li>
    <li>Moore ve ark. 1999 · <a href="https://arxiv.org/abs/astro-ph/9907411" target="_blank" rel="noopener">arXiv:astro-ph/9907411</a></li>
    <li>Boylan-Kolchin ve ark. 2011 · <a href="https://arxiv.org/abs/1103.0007" target="_blank" rel="noopener">arXiv:1103.0007</a></li>
    <li>Pawlowski ve ark. 2012 · <a href="https://arxiv.org/abs/1204.5176" target="_blank" rel="noopener">arXiv:1204.5176</a></li>
    <li>Drlica-Wagner ve ark. 2020 (DES uyduları) · <a href="https://arxiv.org/abs/1912.03302" target="_blank" rel="noopener">arXiv:1912.03302</a></li>
    <li>Nadler ve ark. 2020 · <a href="https://arxiv.org/abs/1912.03303" target="_blank" rel="noopener">arXiv:1912.03303</a></li>
    <li>Sawala ve ark. 2023 · <a href="https://arxiv.org/abs/2205.02860" target="_blank" rel="noopener">arXiv:2205.02860</a></li>
  </ul></section>`,
};
