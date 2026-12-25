import { tx } from '../i18n/core.ts';

/** How the scene is looked at: the planets' orbits, the Sun filling the picture, the sky over the Earth, or the gas it sheds. */
export type SunView = 'orbits' | 'sun' | 'earth' | 'nebula';

export interface SunStop {
  id: string;
  /** Its place: an age (years) or a share of the line of time. */
  age?: number;
  at?: number;
  view: SunView;
  /** Half the height of the orbits view (AU). */
  half?: number;
  title: string;
  lead: string;
  text: string;
  words?: string;
}

/** The part of the line each stage takes (public/data/sunlife.json `parts`). */
export const SUN_PARTS: Readonly<Record<string, string>> = {
  birth: tx('Doğum'),
  main: tx('Hidrojen yakan yıldız'),
  sub: tx('İlk devlik'),
  helium: tx('Helyum yakan'),
  second: tx('İkinci devlik'),
  end: tx('Beyaz cüce'),
};

export const SUN_STOPS: readonly SunStop[] = [
  {
    id: 'birth',
    age: 4e5,
    view: 'orbits',
    half: 9,
    title: tx('Doğum diski'),
    lead: tx('Güneş daha yeni doğdu: bugünkünden büyük, serin ve parlak.'),
    text: tx('Henüz çekirdeğinde hidrojen yanmıyor; ısısı büzülmekten geliyor. Çevresindeki gaz ve toz diskinde gezegenler oluşuyor; büyüyen devler yollarını temizleyip boşluklar açıyor. Disk birkaç milyon yılda dağıldı. Biçimi, başka genç yıldızların diskleri örnek alınarak çizildi.'),
    words: 'disk protoplanetary büzülen gaz topu birth protostar t tauri doğum önyıldız',
  },
  {
    id: 'young',
    age: 6e7,
    view: 'orbits',
    half: 1.9,
    title: tx('Sönük genç Güneş'),
    lead: tx('Bugünkünün üçte ikisi kadar parlak. Yeşil kuşak, suyun sıvı kalabileceği yer.'),
    text: tx('Dünya kuşağın dış yarısında kalıyor ama ilk kayalar o çağda sıvı su olduğunu söylüyor. Havadaki sera gazlarının daha bol olması gerekiyordu; tam nasıl olduğu hâlâ tartışılıyor.'),
    words: 'faint young sun paradox genç güneş ikilemi',
  },
  {
    id: 'today',
    age: 4.568e9,
    view: 'orbits',
    half: 1.9,
    title: tx('Bugün'),
    lead: tx('Ömrünün ortasına yakın. Ortadaki nokta, gerçek boyuyla Güneş.'),
    text: tx('Güneş her yüz milyon yılda yaklaşık yüzde bir parlaklaşıyor. Bu, bugünkü iklim değişikliğinden on binlerce kat yavaş bir gidiş; o ısınmanın nedeni Güneş değil, havaya saldığımız karbondioksit.'),
    words: 'today now sun şimdi',
  },
  {
    id: 'oceans',
    age: 5.75e9,
    view: 'earth',
    title: tx('Okyanuslar buharlaşıyor'),
    lead: tx('Güneş yüzde on daha parlak; denizler havaya karışıp uzaya kaçıyor.'),
    text: tx('Hesaplar başlangıcı bundan bir ila bir buçuk milyar yıl sonraya koyuyor. Su buharı ısıyı tuttukça buharlaşma hızlanır. Yaşam için son tarih budur, Güneş’in ölümü değil. Ne kadar süreceği belirsiz.'),
    words: 'oceans evaporate runaway greenhouse son yaşam sera',
  },
  {
    id: 'fuel',
    at: 0.375,
    view: 'sun',
    title: tx('Çekirdekte hidrojen bitti'),
    lead: tx('Beş buçuk milyar yıl sonra: yanma, çekirdeğin çevresindeki bir kabuğa çekiliyor.'),
    text: tx('Bundan sonra dış katmanlar şişer ve soğur. İlk bir buçuk milyar yıl yavaş gider, sonunda hızlanır. Beyaz çember bugünkü Güneş’in boyu.'),
    words: 'hydrogen exhausted subgiant altdev yakıt',
  },
  {
    id: 'mercury',
    at: 0.5745,
    view: 'orbits',
    half: 1.15,
    title: tx('Merkür yutuluyor'),
    lead: tx('Kırmızı devin yüzeyi, Merkür’ün yörüngesine ulaşıyor.'),
    text: tx('Güneş artık yüzlerce kat parlak. Yüzeyi serin olduğu için kızıl, ama alanı o kadar büyük ki iç gezegenlerin göğünü dolduruyor.'),
    words: 'mercury engulfed red giant kırmızı dev',
  },
  {
    id: 'tip',
    at: 0.5999,
    view: 'orbits',
    half: 1.35,
    title: tx('İlk devliğin doruğu'),
    lead: tx('Yarıçapı bugünkünün 170 katı. Venüs de içeride kalıyor.'),
    text: tx('Çekirdekteki helyum birkaç dakika içinde tutuşur ve Güneş küçülür. Kütlesinin yirmide birini rüzgârla yitirdi, bu yüzden gezegenler biraz uzaklaştı. Kütle kaybını daha büyük tutan ve Dünya’nın yarattığı gelgiti hesaba katan bir model (Schröder ve Smith 2008), Dünya’nın da burada yutulduğunu buluyor.'),
    words: 'venus engulfed helium flash red giant tip venüs helyum parlaması',
  },
  {
    id: 'calm',
    at: 0.672,
    view: 'orbits',
    half: 13,
    title: tx('Sakin yüz milyon yıl'),
    lead: tx('Helyum yakan, küçülmüş bir dev. Ilıman kuşak artık Satürn’ün orada.'),
    text: tx('Satürn’ün buzlu uyduları Enceladus ile Titan bu süre içinde erimiş olabilir. Bir yaşamın başlamasına yeter mi, bilinmiyor.'),
    words: 'helium burning horizontal branch saturn titan europa ılıman',
  },
  {
    id: 'sky',
    at: 0.7444,
    view: 'earth',
    title: tx('Dünya’nın son günü'),
    lead: tx('Güneş göğün dörtte birini kaplıyor; yerin gündüz yüzü erimiş kaya.'),
    text: tx('Bu modelde Dünya ilk devlikten kurtulur ve yaklaşık 126 milyon yıl sonra, ikincisinde yutulur. Önce hava, sonra kayalar gider. Dünya’nın kesin yutulup yutulmayacağı, Güneş’in o sırada ne kadar kütle yitireceğine bağlı.'),
    words: 'earth last day engulfed magma son gün yutulma',
  },
  {
    id: 'pulses',
    at: 0.8505,
    view: 'orbits',
    half: 2.6,
    title: tx('Son nabızlar'),
    lead: tx('Güneş birkaç yüz bin yılda bir şişip iniyor; Dünya’nın eski yolunu aşıyor.'),
    text: tx('Çekirdeğin çevresindeki helyum kabuğu parlayıp söner. Her seferinde dış katmanlar uzaya savrulur: Güneş kütlesinin yarıya yakınını burada yitirir. Mars kurtulur ve uzaklaşır.'),
    words: 'thermal pulse agb mars nabız ısıl',
  },
  {
    id: 'nebula',
    at: 0.927,
    view: 'nebula',
    title: tx('Son ışıltı'),
    lead: tx('Savrulan gaz, açığa çıkan yakıcı çekirdeğin ışığıyla parlıyor.'),
    text: tx('Böyle bulutlara gezegenimsi bulutsu denir, gezegenlerle ilgisi yoktur; Halka ve Helis bulutsuları örnektir. Güneş’inki sönük olacak ve on bin yıl kadar sonra dağılacak. Boyu yıllardan ve saniyede 25 kilometrelik bir hızdan hesaplandı; biçimi çizimdir.'),
    words: 'planetary nebula ring helix bulutsu gezegenimsi',
  },
  {
    id: 'dwarf',
    at: 1,
    view: 'sun',
    title: tx('Beyaz cüce'),
    lead: tx('Güneş’in yarısı, Dünya’nın iki katı bir küreye sığdı. Artık hiçbir şey yanmıyor.'),
    text: tx('Bir çay kaşığı yarım tondan ağır gelir. Milyarlarca yıl boyunca yalnızca soğur. Mars, Jüpiter ve ötekiler bugünkünün iki katına yakın uzaklıklarda dönmeyi sürdürür. Model burada bitiyor.'),
    words: 'white dwarf end death ölüm son',
  },
];
