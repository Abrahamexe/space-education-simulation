import { tx } from '../i18n/core.ts';

/** Geological periods, oldest last: upper boundary in million years (International Chronostratigraphic Chart, v2024/12). */
export const PERIODS: readonly { name: string; from: number; to: number }[] = [
  { name: tx('Kuvaterner'), from: 2.58, to: 0 },
  { name: tx('Neojen'), from: 23.04, to: 2.58 },
  { name: tx('Paleojen'), from: 66, to: 23.04 },
  { name: tx('Kretase'), from: 143.1, to: 66 },
  { name: tx('Jura'), from: 201.4, to: 143.1 },
  { name: tx('Triyas'), from: 251.9, to: 201.4 },
  { name: tx('Permiyen'), from: 298.9, to: 251.9 },
  { name: tx('Karbonifer'), from: 358.86, to: 298.9 },
  { name: tx('Devoniyen'), from: 419.62, to: 358.86 },
  { name: tx('Silüriyen'), from: 443.1, to: 419.62 },
  { name: tx('Ordovisiyen'), from: 486.85, to: 443.1 },
  { name: tx('Kambriyen'), from: 540, to: 486.85 },
];

/** Places of today to be followed back, by the ids of public/data/paleo/paleo.json. */
export const PLACES: readonly { id: string; name: string }[] = [
  { id: 'istanbul', name: tx('İstanbul') },
  { id: 'ankara', name: tx('Ankara') },
  { id: 'antalya', name: tx('Antalya') },
  { id: 'erzurum', name: tx('Erzurum') },
  { id: 'london', name: tx('Londra') },
  { id: 'berlin', name: tx('Berlin') },
  { id: 'moscow', name: tx('Moskova') },
  { id: 'cairo', name: tx('Kahire') },
  { id: 'nairobi', name: tx('Nairobi') },
  { id: 'cape', name: tx('Cape Town') },
  { id: 'delhi', name: tx('Yeni Delhi') },
  { id: 'beijing', name: tx('Pekin') },
  { id: 'tokyo', name: tx('Tokyo') },
  { id: 'sydney', name: tx('Sidney') },
  { id: 'newyork', name: tx('New York') },
  { id: 'losangeles', name: tx('Los Angeles') },
  { id: 'saopaulo', name: tx('São Paulo') },
];

/** A moment worth stopping at. */
export interface Epoch {
  id: string;
  /** Million years ago. */
  age: number;
  title: string;
  /** One line, shown as time passes it. */
  lead: string;
  text: string;
  /** Where to look: a place of the data file, or a point of that age's map (°). */
  at?: { place: string; name: string } | { lat: number; lon: number };
  /** One of the five great extinctions. */
  dying?: boolean;
  words?: string;
}

export const EPOCHS: readonly Epoch[] = [
  {
    id: 'cambrian', age: 530, title: tx('Kambriyen patlaması'), at: { lat: -20, lon: 150 }, words: 'cambrian explosion trilobite',
    lead: tx('Denizler hayvanlarla doluyor; karalar bomboş kaya ve kum.'),
    text: tx('Birkaç on milyon yıl içinde bugünkü hayvan gruplarının çoğunun ataları ortaya çıktı. Karada henüz ot bile yok: uzaydan bakınca kıtalar Mars gibi kahverengi.'),
  },
  {
    id: 'plants', age: 465, title: tx('Bitkiler karaya çıkıyor'), at: { lat: -10, lon: 130 }, words: 'land plants',
    lead: tx('Kıyılarda ve ırmak boylarında ilk yosunumsu bitkiler.'),
    text: tx('Karadaki ilk bitkilerin izi, kayalarda bulunan sporlardır. Kıtaların yeşermesi yüz milyon yıl kadar sürdü; haritadaki yeşil de o hızla yayılır.'),
  },
  {
    id: 'ordovician', age: 445, title: tx('Birinci büyük yok oluş'), at: { lat: -50, lon: 0 }, dying: true, words: 'ordovician extinction ice age',
    lead: tx('Güney kutbundaki büyük kıta buzla kaplandı, deniz çekildi.'),
    text: tx('Kuzey Afrika o sırada kutuptaydı: buzulların çizdiği kayalar bugün Sahra’da duruyor. Sığ denizler kuruyunca deniz türlerinin tahminen %86’sı yok oldu.'),
  },
  {
    id: 'forest', age: 385, title: tx('İlk ormanlar'), at: { place: 'cairony', name: tx('Cairo ormanı') }, words: 'first forest devonian cairo gilboa',
    lead: tx('Ağaçlar kıtaları yeşile boyuyor; havadaki karbondioksit azalıyor.'),
    text: tx('Bilinen en eski orman tabanlarından biri New York eyaletindeki Cairo kasabasında: 385 milyon yıllık kökler hâlâ kayada görünür. İşaret, o yerin o zamanki konumudur.'),
  },
  {
    id: 'fish', age: 375, title: tx('Balıklar karaya çıkıyor'), at: { lat: 0, lon: -20 }, words: 'tiktaalik tetrapod',
    lead: tx('Yüzgeçleri bacağa dönen balıklar sığ sularda.'),
    text: tx('Kanada’nın kuzeyinde bulunan Tiktaalik’in boynu ve bilekleri vardı. O sırada orası ekvatora yakın, ırmaklarla kaplı bir ovaydı. Bütün dört ayaklılar, biz de, bu soydan geliyoruz.'),
  },
  {
    id: 'coal', age: 305, title: tx('Kömür ormanları ve buz çağı'), at: { lat: -5, lon: 0 }, words: 'carboniferous coal ice age',
    lead: tx('Ekvatorda bataklık ormanları, güneyde kıta boyu buz.'),
    text: tx('Bugün yakılan kömürün büyük bölümü bu ormanlardan kaldı. Havadaki oksijen bugünkünden çoktu; kanat açıklığı 70 santimetreyi bulan yusufçuklar yaşadı.'),
  },
  {
    id: 'pangaea', age: 280, title: tx('Pangea: tek kıta'), at: { lat: 0, lon: 10 }, words: 'pangaea pangea supercontinent',
    lead: tx('Bütün büyük karalar birleşti; çevresinde tek bir okyanus var.'),
    text: tx('Kuzey Amerika ile Afrika’nın çarpışması, bugün aşınmış hâli Appalaş Dağları olan bir sıradağ yükseltti. Kıtanın ortası denizden o kadar uzaktı ki yağmur ulaşmıyordu.'),
  },
  {
    id: 'permian', age: 252, title: tx('En büyük yok oluş'), at: { place: 'siberia', name: tx('Sibirya yanardağları') }, dying: true, words: 'permian extinction great dying siberian traps',
    lead: tx('Sibirya’da yanardağlar yüz binlerce yıl boyunca lav ve gaz püskürttü.'),
    text: tx('Isınan, asitlenen ve oksijeni tükenen denizlerde türlerin tahminen %81 ile %96’sı yok oldu. Hayat hiçbir zaman sona bu kadar yaklaşmadı.'),
  },
  {
    id: 'dinosaurs', age: 231, title: tx('İlk dinozorlar'), at: { lat: -40, lon: -20 }, words: 'dinosaur triassic',
    lead: tx('Kurak Pangea’da küçük, iki ayaklı sürüngenler.'),
    text: tx('En eski dinozorların kemikleri Arjantin’in kuzeybatısındaki 231 milyon yıllık kayalardan çıktı. Kıtalar bitişik olduğu için torunları her yere yürüyerek yayıldı.'),
  },
  {
    id: 'atlantic', age: 200, title: tx('Atlas Okyanusu açılıyor'), at: { place: 'newyork', name: tx('New York') }, dying: true, words: 'atlantic triassic extinction camp',
    lead: tx('Pangea yarılıyor; yarıktan çıkan lav bir yok oluşu daha başlattı.'),
    text: tx('New York ile Fas o sırada komşuydu. Yarık bugün de yılda birkaç santimetre açılıyor. Triyas sonundaki yok oluşta türlerin tahminen %80’i gitti; yerlerini dinozorlar doldurdu.'),
  },
  {
    id: 'greenhouse', age: 92, title: tx('Sera dünyası'), at: { lat: 30, lon: -30 }, words: 'cretaceous greenhouse hothouse sea level',
    lead: tx('Kutuplarda buz yok; deniz kıtaların içine girdi.'),
    text: tx('Son 100 milyon yılın en sıcak dönemlerinden biri. Kuzey Amerika’yı sığ bir deniz ikiye böldü, Avrupa bir takımadaydı, Antarktika’da ormanlar vardı. Bugünkü Türkiye’nin çoğu Tetis Okyanusu’nun kıyısında ya da altındaydı.'),
  },
  {
    id: 'chicxulub', age: 66, title: tx('Dinozorların son günü'), at: { place: 'chicxulub', name: tx('Çarpma yeri: Chicxulub') }, dying: true, words: 'chicxulub asteroid impact dinosaur extinction kpg',
    lead: tx('On kilometre kadar bir asteroit Meksika kıyısındaki sığ denize düştü.'),
    text: tx('Krater 180 kilometre genişliğinde ve bugün yerin altında. Havaya kalkan toz ve kükürt Güneş’i örttü; türlerin tahminen %76’sı yok oldu. Kuşlar, sağ kalan dinozorlardır.'),
  },
  {
    id: 'petm', age: 56, title: tx('Ani ısınma'), at: { lat: 60, lon: -10 }, words: 'petm paleocene eocene thermal maximum',
    lead: tx('Birkaç bin yılda 5 derece kadar ısındı; toparlanması 150 bin yıl sürdü.'),
    text: tx('Havaya hızla karbon karışınca ne olduğunu gösteren en iyi örnek. Bugünkü salım, o zamankinden kat kat hızlı.'),
  },
  {
    id: 'himalaya', age: 45, title: tx('Hindistan Asya’ya çarpıyor'), at: { place: 'everest', name: tx('Everest’in yeri') }, words: 'india asia collision himalaya everest',
    lead: tx('Güneyden kopan Hindistan binlerce kilometre yol aldı ve Asya’ya bindirdi.'),
    text: tx('Yılda 15 santimetreyi bulan hızıyla kıtaların en hızlısıydı. Çarpışma sürüyor: Himalayalar hâlâ yükseliyor. Everest’in tepesindeki kireçtaşı eski bir deniz tabanıdır.'),
  },
  {
    id: 'antarctica', age: 34, title: tx('Antarktika donuyor'), at: { lat: -70, lon: 60 }, words: 'antarctica ice sheet oligocene',
    lead: tx('Güney kıtası yalnız kaldı; çevresinde dönen soğuk akıntı onu dondurdu.'),
    text: tx('Havadaki karbondioksit azaldı, Güney Amerika ile Avustralya uzaklaştı. O gün doğan buz örtüsü küçülüp büyüyerek bugüne geldi; içindeki buz çok daha genç, ama dünyanın tatlı suyunun yarıdan çoğu orada.'),
  },
  {
    id: 'messinian', age: 6, title: tx('Akdeniz kuruyor'), at: { lat: 38, lon: 15 }, words: 'messinian mediterranean salinity crisis akdeniz',
    lead: tx('Cebelitarık kapandı; Akdeniz büyük ölçüde buharlaştı.'),
    text: tx('5,97 ile 5,33 milyon yıl önce arasında denizin tabanında bir kilometreyi aşan tuz birikti. Atlas Okyanusu’nun suyu geri dönünce havza yeniden doldu. Haritalar 5 milyon yıl arayla çizildiği için kuruma burada görünmez.'),
  },
  {
    id: 'today', age: 0, title: tx('Bugün'), words: 'today present',
    lead: tx('Kıtalar durmadı: her yıl birkaç santimetre daha.'),
    text: tx('Bu bütün yolculuk, Dünya’nın yaşının son sekizde biri. Daha öncesi için kıtaların yeri çok daha az biliniyor; burada gösterilmiyor.'),
  },
];
