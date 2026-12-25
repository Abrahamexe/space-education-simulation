import { tx } from '../i18n/core.ts';

export interface LightStop {
  id: string;
  /** Gyr since the Big Bang. */
  t: number;
  title: string;
  lead: string;
  text: string;
  words: string;
}

/** The line of time begins here (Gyr); its steps are tenfold ones. */
export const FIRST_T = 1e-4;

export const LIGHT_STOPS: readonly LightStop[] = [
  {
    id: 'fog',
    t: 1.6e-4,
    title: tx('Işık saçan sis'),
    lead: tx('Evrenin her yeri, bir yıldızın yüzeyi gibi parlayan sıcak gazla dolu.'),
    text: tx('Işık serbest elektronlara çarpıp durduğu için uzağa gidemez; içeriden bakan yalnızca parlak bir sis görürdü. Sisin içinde ses dalgaları dolaşıyor.'),
    words: 'plasma big bang büyük patlama plazma sis',
  },
  {
    id: 'light',
    t: 4.2e-4,
    title: tx('İlk ışık'),
    lead: tx('Gaz 3.000 kelvine soğuyor, atomlar oluşuyor ve sis dağılıyor.'),
    text: tx('Işık ilk kez serbestçe yol alıyor. O ışık bugün hâlâ her yönden geliyor: kozmik mikrodalga arka planı. Gerçek pürüzler yüz binde birkaçtı; burada görünsün diye çok büyütüldü.'),
    words: 'first light cmb recombination mikrodalga arka plan kozmik ilk ışık',
  },
  {
    id: 'dark',
    t: 0.03,
    title: tx('Karanlık çağ'),
    lead: tx('İlk ışık genişlemeyle kızılötesine kaydı; daha tek bir yıldız yok.'),
    text: tx('Kütleçekimi bu sırada çalışıyor: karanlık madde biraz yoğun yerlerde toplanıyor, gaz da ardından düşüyor. Mavi, karanlık maddeyi gösterir; gözle görülmezdi.'),
    words: 'dark ages karanlık çağ',
  },
  {
    id: 'stars',
    t: 0.2,
    title: tx('İlk yıldızlar'),
    lead: tx('En yoğun düğümlerde ilk yıldızlar tek tek yanıyor.'),
    text: tx('Yalnızca hidrojen ve helyumdan oluştular. Çoğunun çok büyük olduğu ve birkaç milyon yılda patladığı düşünülüyor; şimdiye dek hiçbiri doğrudan görülmedi. Zamanı kesin değil: 100 ile 250 milyon yıl arası.'),
    words: 'first stars population III cosmic dawn kozmik şafak ilk yıldızlar',
  },
  {
    id: 'bubbles',
    t: 0.65,
    title: tx('Gaz yeniden iyonlaşıyor'),
    lead: tx('Genç galaksiler çevrelerindeki gazı ışıklarıyla parçalıyor; kabarcıklar büyüyüp birleşiyor.'),
    text: tx('Yaklaşık bir milyar yaşında bütün boşluklar birleşti ve morötesi ışık da evrende serbestçe yol almaya başladı. Kabarcıkların boyları ve renkleri çizimdir.'),
    words: 'reionization iyonlaşma kabarcık webb',
  },
  {
    id: 'noon',
    t: 3.3,
    title: tx('Yıldız doğumlarının doruğu'),
    lead: tx('Galaksiler bugünkünün on katına yakın hızla yıldız yapıyor.'),
    text: tx('Ağın ipleri boyunca akan gaz galaksileri besliyor. Bugünkü yıldız kütlesinin yarısı yaklaşık 9 milyar yıl öncesine kadar oluşmuştu.'),
    words: 'cosmic noon star formation öğle',
  },
  {
    id: 'now',
    t: 13.75,
    title: tx('Bugünkü kozmik ağ'),
    lead: tx('İpler, düğümler ve aralarında dev boşluklar.'),
    text: tx('İlk ışıktaki küçücük pürüzlerden kalan yapı bu. Düğümlerde galaksi kümeleri var; boşluklar büyümeyi sürdürüyor.'),
    words: 'cosmic web today kozmik ağ bugün',
  },
];
