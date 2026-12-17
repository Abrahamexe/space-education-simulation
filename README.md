# Kosmos

**Türkçe** · [English](README.en.md)

Tarayıcıda çalışan, sinematik kalitede bir 3D evren keşif uygulaması. Dünya'nın yüzeyinden gökyüzüne bakmaktan başlayıp gezegenlere, Samanyolu'nun merkezindeki kara deliğe, Yerel Grup'a ve kozmik ağa kadar kesintisiz gezinebilirsiniz. Güneş Sistemi'ne kara delik, pulsar ya da yıldız ekleyip sonucu gerçek fizikle izleyebilirsiniz. Her şey gerçek verilere dayanır; görüntüler oyuncak gibi değil, belgesel gibi görünsün diye tasarlandı.

![Samanyolu](docs/screenshots/samanyolu.jpg)

<table>
  <tr>
    <td><img src="docs/screenshots/saturn.jpg" alt="Satürn ve bilgi paneli"></td>
    <td><img src="docs/screenshots/dunya.jpg" alt="Dünya"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sgr-a-kara-delik.jpg" alt="Sgr A* kara deliği"></td>
    <td><img src="docs/screenshots/yaratilis-sutunlari.jpg" alt="Yaratılış Sütunları"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gunes.jpg" alt="Güneş"></td>
    <td><img src="docs/screenshots/andromeda.jpg" alt="Andromeda Galaksisi"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/gokyuzu.jpg" alt="Gökyüzü görünümü: Samanyolu ve takımyıldızlar"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/kozmik-ag.jpg" alt="Kozmik ağ ve boşluklar"></td>
    <td><img src="docs/screenshots/yerel-grup.jpg" alt="Yerel Grup kanıtları"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m31.jpg" alt="Yerel Grup: Andromeda yakından, önden"></td>
    <td><img src="docs/screenshots/yerel-grup-m31-3b.jpg" alt="Yerel Grup: Andromeda'nın eğik diski yandan"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m33.jpg" alt="Yerel Grup: Üçgen Galaksisi 3B"></td>
    <td><img src="docs/screenshots/yerel-grup-lmc.jpg" alt="Yerel Grup: Büyük Macellan Bulutu"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/galaktik-hareket.jpg" alt="Galaktik hareket izleri"></td>
    <td><img src="docs/screenshots/oyun-alani.jpg" alt="Fizik oyun alanı"></td>
  </tr>
</table>

## Öne çıkanlar

### Gökyüzü (planetaryum)
Dünya üzerindeki herhangi bir yerden, simülasyon anındaki gece gökyüzü: konum ve tarih seçilir, o yerden çıplak gözle görülecek yıldızlar ve gezegenler gösterilir. Saat kaç olursa olsun gök gece hâliyle çizilir (Güneş'in ışığı katılmaz). Dünya'nın kartındaki **Gökyüzüne bak** düğmesiyle ya da alttaki ölçek yolundan **Gökyüzü** ile açılır.
- **Hassas konumlar**: Güneş, Ay ve gezegenler [astronomy-engine](https://github.com/cosinekitty/astronomy) ile hesaplanır (VSOP87, ELP, IAU 2006 presesyonu, nütasyon, aberasyon, topo-merkezli paralaks; ~1 yay dakikası).
- **Yıldızlar**: HYG v4.1 kataloğundan V = 8 kadirine kadar 41 487 yıldız, öz hareketleriyle; yakınlaştırdıkça ESA Gaia DR3'ten 11,5 kadire kadar ~1,9 milyon sönük yıldız daha (tıklanınca uzaklığı ve sıcaklığı). Takımyıldız çizgileri, IAU sınırları ve adları (Türkçe ve Latince). Adı olan her yıldızın yanında ne tür bir yıldız olduğu yazar (ör. Betelgeuse · kırmızı süperdev); gezegenler ve Ay ayrı renkte, parlaklıklarıyla etiketlenir.
- **Atmosfer**: ay ışıklı gök (Rayleigh, Mie ve ozon saçılması), göz uyumu, kırılma, sönümleme, yıldız titreşimi, Bortle ışık kirliliği.
- **Gerçek görünür boyutlar**: Ay ve gezegenler IAU dönme modelleriyle yönlenir, evreleri ve librasyonları görünür.
- **Samanyolu**: ESO/S. Brunier tüm gök panoramasından, yıldızları ayıklanmış parıltı. Bulutsu, galaksi ve kümeler gökte yerlerinde.
- **Ufuk**: ışık kirliliğine göre tepeler, ormanlar ya da ışıklı pencereli şehir siluetleri; uzak şehirlerin ışık kubbeleri. Ya da gerçek 360° manzara fotoğrafları (çayır, orman, dağ, göl), gece ışığıyla aydınlanmış.
- **Projeksiyon** (`P`): stereografik (planetaryum, 200°), perspektif ya da tüm göğü tek dairede gösteren balıkgözü.
- **Takımyıldız figürleri** (`R`): Stellarium'un takımyıldız çizimleri yıldızlarına oturmuş hâlde.
- **Uydular** (`U`): ISS, Tiangong ve en parlak uydular CelesTrak'ın güncel yörüngeleriyle; Dünya'nın gölgesine girince sönerler.
- **Meteorlar** (`Y`): büyük meteor yağmurları radyantlarından, gerçek etkinlik takvimiyle (ZHR) kayar.
- **Şu an gökte** (`T`): Ay'ın evresi ve doğuşu, görünen gezegenler ve nereye bakılacağı, yüksekteki takımyıldızlar, en parlak yıldızlar.
- **Gözlem yeri**: şehirler, gözlemevleri, enlem/boylam ya da konum izni (konum cihazdan çıkmaz).

### Güneş Sistemi
- **Canlı Güneş**: hareketli plazma yüzeyi, diferansiyel dönme, güneş lekeleri, korona, fışkırmalar ve patlamalar. Tamamı prosedürel shader'larla üretilir.
- **Gerçekçi gezegenler**: 4K dokular, atmosfer saçılması, Dünya'da bulutlar, gece şehir ışıkları ve okyanus yansıması.
- **Gölgeler**: Satürn halkaları gezegene, gezegen halkalara gölge düşürür. Uydu gölgeleri gerçek oranlardadır.
- **Gerçek yörüngeler**: gezegen, uydu, cüce gezegen ve kuyruklu yıldız konumları JPL verileri ve Kepler elemanlarıyla hesaplanır. Zaman ileri, geri ve istenen hızda akar.
- **Asteroit ve Kuiper kuşakları**: on binlerce bireysel kaya GPU üzerinde ilerletilir ve akıcı kalır.
- **Kuyruklu yıldızlar**: Halley, Hale-Bopp, 67P, NEOWISE, Perseid'lerin kaynağı Swift-Tuttle, Encke, Deep Impact'in Tempel 1'i, Stardust'ın Wild 2'si ve 2024'ün Tsuchinshan-ATLAS'ı; Güneş'e yaklaştıkça uzayan toz ve iyon kuyrukları. Geçişlerini tek tıkla izleyebilirsiniz.
- **Asteroitler ve uzak cisimler**: Vesta, Pallas, Psyche, Eros, Bennu, Ryugu, Arrokoth, uydusu Dactyl ile Ida, Lutetia, Mathilde; Dünya'nın yarı-uydusu Kamoʻoalewa, Cruithne ve 2024 YR4; cüce gezegen adayları Sedna, Gonggong, Orcus ve halkalı Quaoar; Kuiper kuşağının ötesinde sednoid Leleākūhonua ve gözlenen en uzak cisim FarFarOut.
- **Küçük uydular**: Satürn'ün halka çobanları Pan, Daphnis, Prometheus, Pandora ve yörünge değiştiren Janus–Epimetheus; Plüton'un Styx, Nix, Kerberos ve Hydra'sı; Haumea'nın Hiʻiaka ve Namaka'sı, Eris'in Dysnomia'sı; Hyperion, Phoebe ve Proteus.
- **Lagrange noktaları**: Güneş–Dünya L1 (SOHO) ve L2 (Webb) ile L3, L4, L5; Dünya ile birlikte hareket eder.
- **Yıldızlararası ziyaretçiler**: 'Oumuamua, 2I/Borisov ve 3I/ATLAS, JPL'nin hiperbolik yörüngeleriyle.
- **Apophis 2029**: 13 Nisan 2029'da Dünya'nın 38.000 km yakınından geçişi, JPL Horizons verisiyle ve canlı Dünya uzaklığıyla.
- **Heliosfer**: sonlanma şoku ve heliyopoz; Voyager'ların onları geçtiği yerlerle.
- **Galaktik hareket**: Güneş Sistemi galaksi içinde ~248 km/s ile yol alır. Gezegenlerin bu hareketle çizdiği sarmal izler gösterilir.
- **Yaşanabilir bölgeler**: Kopparapu (2014) modeliyle hesaplanır. Güneş Sistemi'nde ve galaksideki yıldız sistemlerinde gösterilir.
- **Teleskoplar ve sondalar**: Hubble, James Webb, Chandra, Spitzer, Kepler, TESS, Gaia, Euclid, ISS, Voyager 1–2, Pioneer 10–11, New Horizons, Parker, Juno, Cassini, Europa Clipper, JUICE, MESSENGER, Galileo, Ulysses, Dawn (Vesta ve Ceres çevresinde), OSIRIS-REx (Bennu), Rosetta (67P), Merkür yörüngesindeki BepiColombo, Ay'ın çevresinden dönen Artemis I (Orion) ve iniş yerlerinde Mars'la birlikte dönen gezginler Curiosity ve Perseverance, JPL Horizons verisiyle gerçek konumlarında. NASA 3D modelleri, yolculuk izleri, Dünya'dan sinyal gecikmesi (U).
- **Canlı görüntüler**: Hubble ve Webb'in şu an gözlediği hedef (Space Telescope Live), son bir haftada kamuya açılan gerçek kareleri ve hedefin arşiv görüntüleri (MAST); Curiosity ve Perseverance'ın Mars'tan gelen en yeni ham kamera kareleri (NASA/JPL). Teleskop verileri `npm run dev` ya da `npm run preview` sunucusunun proxy'si üzerinden alınır.
- **Bilgi kartları**: her cisim için Dünya ile kıyas, uzaklık, ışığın yol süresi, uydular ve "Biliyor muydunuz?" notları.

### Samanyolu
- **3D galaksi**: çubuk, şişkinlik, 16 katmanlı disk ve toz şeritleri. Diskin ölçülmüş S biçimli bükülmesi. Etiketli sarmal kollar, yakın yıldızlar, 150 küresel küme, Macellan Bulutları ve Yay Cüce Gökadası.
- **Güneş komşuluğu yıldız yıldız** (`N`): uzaklığı ölçülmüş Hipparcos ve Gaia DR3 yıldızları Güneş'in çevresinde gerçek 3B konumlarında, gerçek parlaklık ve renkleriyle.
- **Ölçülmüş sarmal kollar** (`L`): Reid ve diğ. (2019) maser paralakslarından kolların gerçek konumları.
- **Kesintisiz geçiş**: Güneş Sistemi'nden fare tekerleğiyle uzaklaşınca galaksi görünümü açılır. Güneş'e dalınca geri dönülür.
- **Keşfet menüsü** (`K`): galaksi içinde ve dışında toplam ~60 hedef, her biri için zengin bilgi kartı.
  - **Kara delikler**: Sgr A* ve çevresindeki S yıldızları (gerçek yörüngeler; S2 tayfsal çözümünden, diğerleri parlaklıklarından tahminle yakından çizilir), Cygnus X-1, Gaia BH3.
  - **Bulutsular**: Yengeç, Orion, Yaratılış Sütunları, Kozmik Uçurumlar, Lagün, Trifid, Atbaşı, Halka, Kedi Gözü, Kelebek, Eta Karina, Cassiopeia A, evrenin en soğuk yeri Bumerang, Kırmızı Dikdörtgen, Yumurta Bulutsusu, SN 1987A ve daha fazlası. Hubble ve Webb görüntülerinden derinlik katmanlarıyla oluşturulmuş hacimli modeller.
  - **Yıldız sistemleri**: Alfa Centauri, Proxima Centauri ve gezegenleri, Sirius, TRAPPIST-1'in yedi gezegeni, Betelgeuse. Uç dünyalar: lav gezegeni 55 Cancri e, en sıcak gezegen KELT-9b, yıldızına yutulan WASP-12b, iki güneşli Kepler-16b, Beta Pictoris ve Tabby'nin yıldızı. Yakın komşular: Kapteyn, Teegarden, Gliese 581; doğrudan görüntülenen HR 8799, sekiz gezegenli Kepler-90 ve dev halkalı J1407b. Yıldızlar Güneş ile aynı canlı yüzey shader'larıyla çizilir.
  - **Pulsarlar**: Vela, ilk keşfedilen pulsar, Çift Pulsar, bir magnetar ve ilk ötegezegenlerin bulunduğu PSR B1257+12. Dönen ışınlarıyla.
  - **Dev yıldızlar ve kümeler**: UY Scuti, VY Canis Majoris, Stephenson 2-18, Tabanca Yıldızı, P Cygni, Omega Centauri, Ülker, Westerlund 1 (Webb); değişen yıldızlar T Tauri ve patlaması beklenen T Coronae Borealis.
  - **Yakın güneşler ve genç diskler**: Tau Ceti, Epsilon Eridani, Kepler-22, mavi sıcak Jüpiter HD 189733b, Fomalhaut'un toz kuşakları (Webb), HL Boğa'nın gezegen doğuran diski (ALMA), karanlık bulutlar Barnard 68 ve Kömür Çuvalı, Tarantula Bulutsusu.
  - **Büyük yapılar** (`V`): Güneş'i saran Yerel Kabarcık, Radcliffe Dalgası, Gould Kuşağı, Fermi kabarcıkları, galaksiye düşen Smith Bulutu, Yay ve Macellan akıntıları; gerçek konumlarında ışıyan nokta bulutları.

### Samanyolu'nun ötesi
- **Gerçek uzaklıklarda 23 nesne**: Andromeda, Üçgen, Girdap, Fırıldak, Sombrero, M87, Erboğa A, Puro, NGC 1300, Antenler, Stephan Beşlisi, Araba Tekerleği, Hoag Nesnesi, İribaş, Fareler, Arp 220, 3C 273 kuasarı, Webb'in İlk Derin Alanı ve kütle çekimsel mercekler: Pandora Kümesi, Abell 370, Kozmik At Nalı. 2026'da eklenenler: Heykeltıraş (NGC 253), Kara Göz (M64), karanlık maddesiz DF2 ve neredeyse tamamı karanlık madde olan Dragonfly 44, dev IC 1101, Hanny'nin Voorwerp'i, Herkül A, en büyük radyo galaksisi Alcyoneus, Anka Kümesi. 2026 Aralık: mercekle büyütülmüş erken galaksi MACS0647-JD.
- **Dev kara delikler**: M87*, M31*, Sombrero*, Erboğa A*, 3C 273, Holmberg 15A* ve 5,6 milyar parsek uzaktaki TON 618.
- **Interstellar tarzı kara delikler**: Schwarzschild jeodeziklerini ışın izleme ile çözen kütleçekimsel merceklenme, ince yığılma diski ve foton halkası.
- **Evren haritası**: her nokta gerçek bir galaksi. Yakın evren 2MRS (44 bin galaksi, bütün gök), uzak ağ SDSS (260 bin galaksi). Galaksilerden hesaplanan karanlık madde yoğunluğu (`D`), galaksi akışı (`A`), Laniakea havzası (`L`), ünlü kozmik boşluklar (`V`) ve dış kürede WMAP'in mikrodalga arka plan haritası. Sol menüdeki Keşfet listesi yakından uzağa: Yerel Grup galaksileri, kümeler ve üstkümeler (Yelken, Saraswati, Yılancı patlaması), duvarlar ve boşluklar (Quipu, Dipol İtici, Dev Yay, Büyük Halka), en uzak ışıklar (Huge-LQG, CMB Soğuk Noktası).
- **Yerel Grup yakından (3B)**: evren haritasında Yerel Grup'un fotoğrafı olan 25 üyesi sol menüden seçilir; kamera galaksiye Dünya'dan görüldüğü açıdan, önden varır. Uzaktan düz fotoğraf olan galaksi, yaklaştıkça Samanyolu görünümündeki bulutsu ve galaksilerle aynı 3B sisteme geçer: fotoğrafın tamamı galaksinin yapısına göre biçimlenmiş bir kabartmaya serilir (eğik disk, kenardan disk, küresel cüce, derin bulut), yan açılarda yumuşak parçacıklar biçimi taşır, yaklaştıkça 1K'dan 4K'ya ve karolara geçilir. Diskin yönü ve eğimi fotoğraftaki ışıktan ölçülür; M31, M33, LMC, NGC 300, NGC 3109 ve WLM için yayımlanmış eğimler kullanılır. Commons'ta fotoğrafı olmayan DDO 125, DDO 190, NGC 4163, IC 4662 ve IC 3104, DESI Legacy Surveys ve DSS2 taramalarından kesilir. Arkada 2MRS ve SDSS'in gerçek galaksileri derin bir alan oluşturur.
- **Yerel Grup kanıtları**: evren haritasından girilen sahne, karanlık maddeyi hareketlerden ölçer. Cüce galaksilerin kinematiği, Yay akıntısı, Macellan Akıntısı, M31'in yörünge topluluğu ve N-cisim simülasyonuyla Samanyolu–Andromeda birleşmesi (~9,4 milyar yıl sonra). Hacimli haleler ve X-ışını merceği (`X`), alıştırmalar.
- **Karanlık madde filmi ve 3D laboratuvar**: evren haritasındaki "Film" düğmesi, Mermi Kümesi çarpışmasını sinematik olarak anlatır. Gaz çarpışıp yavaşlar, karanlık madde içinden geçer, yeri kütleçekimsel mercekle bulunur. Laboratuvardaki sahne (`T`) aynı çarpışmayı 3D olarak canlı simüle eder.

### Fizik oyun alanı (`P`)
Güneş Sistemi'ne yeni cisimler ekleyip ne olacağını gerçek fizikle izleyin.
- **Eklenebilen cisimler**: kara delik, kuasar, pulsar, magnetar, beyaz cüce, kahverengi cüce, kırmızı cüce, Güneş benzeri yıldız, mavi dev, Wolf-Rayet yıldızı, Jüpiter ve Dünya benzeri gezegen, haydut gezegen, varsayımsal Dokuzuncu Gezegen, Ay boyutunda cisim, yıldızlararası kaya. Sgr A*, M87* ve TON 618 kütleleri tek tıkla seçilir.
- **Yerleştirme**: sahneye tıklayıp hız okunu sürükleyin ya da konum, hız ve kütleyi sayısal formla girin.
- **N-cisim simülasyonu**: Web Worker içinde uyarlanabilir adımlı leapfrog integratörü. Sıkı yörüngeler için evrensel değişkenli Kepler çözücüsü.
- **Işık hızında kütleçekim**: yeni bir cismin çekimi ve ışığı her gezegene ancak d/c süre sonra ulaşır. Yok olan bir cisim, haberi ulaşana kadar çekmeye devam eder.
- **Olaylar**: çarpışma ve birleşme, Roche sınırında parçalanma, gelgitle uzama ve spagettileşme, sistemden fırlama, yörünge yakalama. Parçalanma anında zaman otomatik yavaşlar.
- **Dünya iklim paneli**: sıcaklık, ısıl eylemsizlik, X-ışını dozu, gelgit kuvveti, atmosfer kaybı ve çarpışma enerjisi canlı hesaplanır.
- **Beklenen etki**: her eklemeden sonra çekimin ne zaman ulaşacağı, hangi gezegenlerin koparılacağı ve en yakın geçiş tahmin edilir.
- **14 hazır senaryo**: Dünya'nın dibinden geçen kara delik, 4 ışık yılı uzaktaki TON 618, Kuiper Kuşağı'nda pulsar, Güneş yok olsaydı, Dünya'ya Ay büyüklüğünde çarpma, ikili kara delik, Dokuzuncu Gezegen, yakındaki magnetar ve daha fazlası.
- **Zaman kontrolü**: 1 gün/s ile 100 yıl/s arası hız, +1, +5 ve +100 yıl atlama, "Bugüne dön".

![Keşfet menüsü](docs/screenshots/kesfet-menusu.jpg)

### Kamera ve arayüz
- **Tıkla ve uç**: van Wijk–Nuij yolu ile yumuşak yakınlaşma ve kaydırma. Varışta kamera hedefin gök kuzeyine hizalanır.
- **Kesintisiz ölçek**: fare tekerleğiyle kilometreden gigaparseke kadar zoom.
- **Serbest kamera** (`M`): imlecin altındaki cismin etrafında döner, boşlukta etrafına bakar, sağ tuşla kaydırır, savrulma momentumu vardır.
- **Serbest uçuş**: `W` `A` `S` `D` ile uzayda uçun.
- **Sinematik ve gerçek ölçek**: gezegen boyutları ile uzaklıklar arasında tek tıkla geçiş.
- **Diğer**: arama, katman açma/kapama, uyarlanabilir grafik kalitesi (Düşük, Orta, Yüksek, Ultra), dokunmatik destek.

## Kurulum

[Node.js](https://nodejs.org/) 20.19 veya üstü gerekir.

```bash
npm install
npm run dev
```

Ardından tarayıcıda `http://localhost:5173` adresini açın. En iyi sonuç için ekran kartı hızlandırması açık bir Chromium tabanlı tarayıcı önerilir.

### Diğer komutlar

| Komut | Açıklama |
|---|---|
| `npm run build` | Tip kontrolü ve üretim derlemesi (`dist/`) |
| `npm run preview` | Derlenmiş sürümü yerelde sunar |
| `npm run typecheck` | Sadece TypeScript kontrolü |
| `npm run data` | Yörünge ve fiziksel verileri JPL'den yeniden indirir |
| `npm run textures` | Yüksek çözünürlüklü kaynak dokulardan 4K sürümleri üretir |
| `npm run hires` | Bulutsu ve galaksilerin orijinal (16K'ya kadar) görüntülerini indirip karolara böler (`public/tiles/`, ~170 MB, repoda hazır gelir; yalnız yeniden üretmek için) |
| `npm run spacecraft` | Teleskop ve sondaların yörüngelerini JPL Horizons'tan yeniden indirir |
| `npm run spacecraft:models` | NASA 3D modellerini sadeleştirip `public/models/spacecraft/` altına yazar |
| `npm test` | Birim testleri (`tests/`) |
| `npm run stars` | Gökyüzü görünümünün yıldız kataloğunu (HYG, takımyıldızlar) üretir |
| `npm run milkyway` | Gökyüzündeki Samanyolu panoramasını (ESO) hazırlar |
| `npm run gaia` | Gaia DR3'ten sönük yıldızları indirip katmanlara ayırır (önce `npm run stars`) |
| `npm run conart` | Stellarium takımyıldız çizimlerini hazırlar |
| `npm run landscapes` | Poly Haven panoramalarından gökyüzü kesilmiş manzaraları üretir |
| `npm run deepsky`, `npm run extragalactic` | Derin uzay ve galaksi dışı nesne verilerini indirir |
| `npm run universe` | Evren haritasının galaksi verilerini (2MRS, SDSS) üretir |
| `node scripts/build-localgroup.mjs` | Yerel Grup görüntülerini üretir: uzak görünüm için düz fotoğraflar, 3B sürümler için 1K/4K tam kareler ve her galaksinin ölçülen biçimi |
| `npm run lg:data`, `npm run bake:lg` | Yerel Grup verilerini ve M31 N-cisim simülasyonunu hazırlar |
| `npm run bake:dm` | Karanlık madde laboratuvarının simülasyonunu önceden hesaplar |

Ham kaynak dosyaları (`assets-src/`) depoya dahil değildir. Uygulamanın çalışması için gereken her şey `public/` altındadır. Kaynakları yeniden üretmek için `scripts/` altındaki indirme betiklerini kullanın.

## Dil

Arayüz ve bütün içerik Türkçe ve İngilizcedir. Dil tarayıcıya göre seçilir (Türkçe tarayıcıda TR, diğerlerinde EN); üst çizgideki **TR · EN** anahtarıyla değiştirilir ve seçim hatırlanır. `?lang=en` ya da `?lang=tr` ile de zorlanabilir.

Metinler kodda Türkçe yazılır ve `tx('…')` ile sarılır; İngilizceleri `src/i18n/en.json` sözlüğündedir. Yeni metin ekleyince: `npm run i18n:todo` çevrilmemiş metinleri `scripts/i18n/out/work/` altına döker, çeviriler `scripts/i18n/out/en/*.tsv` dosyalarına yazılır, ardından `npm run i18n:merge` ve `npm run i18n:wrap`.

## Kısayollar

| Tuş | İşlev |
|---|---|
| `0`–`9` | Güneş ve gezegenler |
| `←` `→` | Önceki, sonraki cisim |
| `/` veya `Ctrl+K` | Ara |
| `Boşluk` | Zamanı durdur, başlat |
| `W` `A` `S` `D`, `R` `F` | Serbest uçuş (`Shift` ile hızlı) |
| `M` | Serbest kamera |
| `H` | Genel görünüm |
| `Y` `E` `K` | Yörüngeler, etiketler, kuşaklar |
| `G` | Galaktik hareket |
| `B` | Yaşanabilir bölgeler |
| `P` | Fizik oyun alanı |
| `K` (galakside) | Keşfet menüsü |
| `L` (galakside) | Ölçülmüş sarmal kollar |
| `V` (galakside) | Büyük yapılar |
| `T` `O` `D` (gökyüzünde) | Şu an gökte, olaylar, dersler |
| `L` (gökyüzünde) | Ayar paneli |
| `D` `A` `L` `V` (evrende) | Karanlık madde, akış, Laniakea, boşluklar |
| `?` | Yardım |
| `Esc` | Geri |

## Teknolojiler

- [Three.js](https://threejs.org/) (WebGL2) ve 70'ten fazla özel GLSL shader
- [postprocessing](https://github.com/pmndrs/postprocessing): bloom, tone mapping, SMAA, kara delik merceklenme geçişi
- [GSAP](https://gsap.com/): arayüz animasyonları
- [Vite](https://vitejs.dev/) ve TypeScript
- Logaritmik derinlik tamponu ve kayan orijin ile gigaparsek ölçeğinde hassasiyet; farklı birimlerdeki katmanlar (parsek ve megaparsek) eşlenmiş kameralarla çizilir
- Fizik simülasyonu ve bulutsuların derinlik modelleri için Web Worker

## Lisans

Telif hakkı © 2026 Abrahamexe. Tüm hakları saklıdır.

Kaynak kod yalnızca incelenmek üzere açıktır; bu bir açık kaynak lisansı değildir. Kod, tasarım ve depodaki diğer özgün çalışmalar yazılı izin olmadan kopyalanamaz, değiştirilemez, başka projelerde kullanılamaz veya dağıtılamaz. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.

## Kaynaklar ve lisanslar

Dokular, görüntüler ve bilimsel verilerin kaynakları [docs/CREDITS.md](docs/CREDITS.md) dosyasında listelenir. Gezegen dokuları [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), galaksi ve derin uzay görüntüleri NASA, ESA, CSA ve ESO kaynaklıdır.
