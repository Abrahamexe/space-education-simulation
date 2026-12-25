import { tx } from '../i18n/core.ts';

export interface Hole {
  id: string;
  name: string;
  swatch: string;
  words: string;
  /** Mass (suns). */
  suns: number;
  /** One line under the title, at the start. */
  lead: string;
  /** What a body feels on the way in, for the stop at the horizon and the last one. */
  horizon: string;
  end: string;
  /** The gas: outer edge (GM/c²), half thickness over distance, clumps, light it lets through; the temperature it is drawn with (K), brightness. */
  gas: { out: number; thick: number; clump: number; dens: number; kelvin: number; bright: number };
  source: string;
  guess: string;
}

/** Stops of the fall: distance (GM/c²; the horizon at 2), seconds from the one before, where one looks (deg up from the hole), opening of the eye. */
export const STOPS = [
  { r: 40, s: 0, look: 3, fov: 44, name: '', text: tx('Motor yok, tutunacak yer yok: yalnız düşüyorsun. Ağırlığını hissetmezsin. Kara delik arkasındaki göğü büküyor; diskin arka yüzü bu yüzden yukarı kalkmış gibi görünür.') },
  { r: 14, s: 14, look: 9, fov: 60, name: tx('Diskin üstünde'), text: tx('Gaz soldan sana doğru, sağdan senden uzağa akıyor. Gelen yan daha parlak ve mavi, giden yan sönük ve kızıldır. Gölgeyi saran ince parlak çizgi, deliğin çevresinde bir ya da birkaç tur atıp gözüne gelen ışıktır.') },
  { r: 6, s: 12, look: 18, fov: 68, name: tx('Son kararlı yörünge'), text: tx('Bundan içeride hiçbir şey dönerek duramaz; gaz da burada bitip içeri dökülür. Işık hızının yarısını geçtin.') },
  { r: 3, s: 11, look: 32, fov: 74, name: tx('Işık halkası'), text: tx('Bu uzaklıkta ışık bile çember çizebilir: burada durabilsen kendi enseni görürdün. Gölge büyüyor ama göğün ancak onda birini kaplıyor.') },
  { r: 2, s: 11, look: 46, fov: 78, name: tx('Olay ufku'), text: '' },
  { r: 1, s: 18.2, look: 60, fov: 82, name: tx('Ufkun içinde'), text: tx('Dışarıyı hâlâ görüyorsun: yıldızların ışığı seninle birlikte içeri düşüyor. Ama senin ışığın artık dışarı çıkamaz. Merkez bir yer değil, geleceğin: ondan kaçınmak yarından kaçınmak gibidir.') },
  { r: 0.06, s: 9.8, look: 80, fov: 84, name: tx('Son an'), text: '' },
] as const;

export const HOLES: readonly Hole[] = [
  {
    id: 'sgra',
    name: 'Sgr A*',
    swatch: '#ffb066',
    words: 'sagittarius a yay a galaksi merkezi milky way centre black hole kara delik',
    suns: 4.3e6,
    lead: tx('Samanyolu’nun merkezine serbest düşüş: ufkun içine, sonuna kadar.'),
    horizon: tx('Ne bir duvar ne bir çarpma: ufku geçerken hiçbir şey hissetmezsin. Karanlık da sarmaz; gölge göğün yalnız sekizde biri kadardır. Buradan sona 28 saniye var ve görüntü artık gerçek hızında.'),
    end: tx('Gölge göğün yarısını kaplar ve hiç daha fazlasını kaplamaz. Yıldızların ışığı ufkunda ince, parlak bir çembere sıkışır. Seni esneten çekim son saniyede dayanılmaz olur. Merkezde bildiğimiz fizik susar.'),
    gas: { out: 26, thick: 0.034, clump: 1, dens: 1.5, kelvin: 3900, bright: 0.095 },
    source: tx('Kütle: GRAVITY 2022. Gökyüzü: Samanyolu, uygulamanın galaksi modelinden bu nokta için hesaplandı; S yıldızları bugünkü gerçek yönlerinde.'),
    guess: tx('gazın biçimi, sıcaklığı ve rengi (gerçekte daha kalın, seyrek ve sönük), merkezdeki öbür yıldızların yeri; deliğin dönüşü katılmadı'),
  },
  {
    id: 'cygx1',
    name: 'Cygnus X-1',
    swatch: '#8fb4ff',
    words: 'kuğu x-1 cygnus stellar black hole yıldız kütleli kara delik blue supergiant mavi süperdev',
    suns: 21.2,
    lead: tx('Küçük bir kara deliğe düşüş: gökte dev mavi eşi, çevrende ondan koparılan gaz.'),
    horizon: tx('Buraya canlı gelinmez. Küçük kara delik daha acımasızdır: ayaklarını başından çok daha güçlü çeker ve seni binlerce kilometre önce koparır. Ufuktan sona saniyenin yedi binde biri kaldı.'),
    end: tx('Mavi yıldızın ışığı ufkunda bir çembere sıkışır. Gölge göğün yarısına yaklaşır ve orada durur. Merkezde bildiğimiz fizik susar.'),
    gas: { out: 26, thick: 0.02, clump: 0.85, dens: 2.6, kelvin: 13000, bright: 0.15 },
    source: tx('Kütle, eşinin boyu ve uzaklığı: Miller-Jones ve ark. 2021. Gökyüzü: Samanyolu, uygulamanın galaksi modelinden bu nokta için hesaplandı.'),
    guess: tx('gazın biçimi ve rengi (gerçekte milyonlarca derece, ışığının çoğu X ışını), düşüşün yönü; bu delik çok hızlı döner, dönüşü katılmadı'),
  },
  {
    id: 'm87',
    name: 'M87*',
    swatch: '#ff8a4a',
    words: 'm87 virgo başak event horizon telescope supermassive süper kütleli kara delik',
    suns: 6.5e9,
    lead: tx('Fotoğrafı çekilen ilk kara delik. Ufku Güneş Sistemi’nden büyük.'),
    horizon: tx('Bu kadar büyük bir delikte ufuktan geçiş en sakinidir: çekim başını ve ayaklarını neredeyse aynı çeker. Önünde daha 12 saat var; ne yaparsan yap, daha fazlası yok.'),
    end: tx('Gölge göğün yarısını kaplar ve hiç daha fazlasını kaplamaz. Yıldızların ışığı ufkunda bir çembere sıkışır. Merkezde bildiğimiz fizik susar.'),
    gas: { out: 30, thick: 0.045, clump: 1, dens: 1.1, kelvin: 3300, bright: 0.105 },
    source: tx('Kütle: Event Horizon Telescope 2019.'),
    guess: tx('gökteki yıldızlar (M87 kızıl, yaşlı yıldızlarla dolu bir galaksidir), gazın biçimi ve rengi; fışkırttığı madde çizilmedi, deliğin dönüşü katılmadı'),
  },
];
