# Kosmos

**Türkçe** · [English](README.en.md)

Kosmos, tarayıcıda çalışan sinematik bir 3B evren keşif uygulamasıdır. Dünya'nın yüzeyinden gece gökyüzüne bakarak başlar; Güneş Sistemi'ne, Samanyolu'nun merkezindeki kara deliğe, Yerel Grup galaksilerine, Laniakea üstkümesine ve kozmik ağa kadar tek bir kesintisiz yolculukla uzanır. Her ölçekte gördüğünüz şey gerçek ölçümlerden gelir: gezegen konumları JPL'den, yıldızlar Hipparcos ve Gaia'dan, bulutsu ve galaksi görüntüleri Hubble, Webb ve ESO'dan, evren haritası 300 binden fazla gerçek galaksiden. Güneş Sistemi'ne kara delik ya da yıldız ekleyip sonucu gerçek fizikle izleyebilirsiniz.

![Samanyolu galaksi görünümü](docs/screenshots/samanyolu.jpg)

<table>
  <tr>
    <td><img src="docs/screenshots/saturn.jpg" alt="Satürn ve bilgi kartı"></td>
    <td><img src="docs/screenshots/dunya.jpg" alt="Dünya, bulutlar ve gece şehir ışıkları"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gunes.jpg" alt="Güneş, lekeleri ve fışkırmaları"></td>
    <td><img src="docs/screenshots/galaktik-hareket.jpg" alt="Gezegenlerin galaksi içindeki sarmal izleri"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/gokyuzu.jpg" alt="Gökyüzü: Saklıkent'ten Aslan takımyıldızı, Mars ve Jüpiter"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gokyuzu-su-an.jpg" alt="Göl kıyısından Venüs ve Suyılanı takımyıldızı"></td>
    <td><img src="docs/screenshots/kesfet-menusu.jpg" alt="Keşfet menüsü ve Yaratılış Sütunları"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sgr-a-kara-delik.jpg" alt="Sgr A* kara deliği, ışın izlemeli merceklenme"></td>
    <td><img src="docs/screenshots/yaratilis-sutunlari.jpg" alt="Yaratılış Sütunları, çevresindeki gerçek gök taramasıyla"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/andromeda.jpg" alt="Andromeda, galaksi görünümünde"></td>
    <td><img src="docs/screenshots/oyun-alani.jpg" alt="Fizik oyun alanı: Mars'ın yanında bir kara delik"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m31.jpg" alt="Evren haritasında Andromeda yakından"></td>
    <td><img src="docs/screenshots/yerel-grup-m31-3b.jpg" alt="Andromeda'nın eğik diski yandan"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m33.jpg" alt="Üçgen Galaksisi 3B"></td>
    <td><img src="docs/screenshots/yerel-grup-lmc.jpg" alt="Büyük Macellan Bulutu"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/laniakea.jpg" alt="Laniakea üstkümesi ve galaksi akışı"></td>
    <td><img src="docs/screenshots/kozmik-ag.jpg" alt="Kozmik ağ, boşluklar ve duvarlar"></td>
  </tr>
</table>

## Ölçekler

Alttaki ölçek yolu bütün uygulamanın haritasıdır: **Evren · Kozmik ağ · Laniakea · Yerel Grup · Samanyolu · Güneş Sistemi · Gökyüzü**. Fare tekerleğiyle ya da bu yoldan ölçekler arasında kesintisiz geçilir; kamera bir ölçekten ötekine uçarak gider.

### Bilimsel sekmesi ve ölçme
Güneş Sistemi, Samanyolu, Yerel Grup ve evren haritasındaki cisim kartlarında bulunur.
- **Ölçülen değerler**: konum, uzaklık, paralaks, hız, kırmızıya kayma, kütle; hata payı ve makale bağlantısıyla. Hata payı bulunmayan değerlerde bu yazar.
- **Denklemler**: paralaks, Hubble yasası, Kepler, Stefan–Boltzmann, olay ufku ve diğerleri, cismin kendi sayılarıyla.
- **Durum etiketi**: her satır *ölçüldü*, *hesaplandı* ya da *temsilî* diye işaretlidir.
- **Buradan ölç**: düğmeye basıp ikinci bir cisim seçince aralarındaki uzaklık, gökyüzündeki açı ve ışığın yol süresi karta yazılır.
- **Grafikte göster**: cisim gerçek ölçümlerin arasında görünür: yıldızlar Hertzsprung–Russell, galaksiler Hubble, gezegenler kütle–yarıçap diyagramında.
- **Başka bir evrende**: uzak cisimlerde H₀ ve Ωₘ değiştirilip uzaklığın ve ışık süresinin nasıl değiştiği görülür.
- **CSV indir**: kartın değerleri, kaynaklarıyla birlikte tablo olarak iner.
- **Ölçek** (Görünüm menüsü): Samanyolu ve ötesinde *Sinematik* (büyütülmüş) ya da *Gerçek* boyutlar.

### Dersler
Güneş Sistemi, Samanyolu ve evren menülerinde. On ders, temelden karmaşığa; uygulamanın kendi sahnelerinde geçer. Her adımda anlatım, sayıları yerine konmuş denklem ve soru vardır. Öğrenci bir değeri değiştirip gerçek ölçümlere oturtur ve bulduğu sayıyı yayımlananla karşılaştırır.
1. **Uzaklık merdiveni**: paralakstan Sefelere, Andromeda'ya ve Hubble sabitine.
2. **Işıktan okumak**: Güneş'in sıcaklığı, hidrojenin çizgileri, yıldız türleri ve 3C 273'ün kayması.
3. **Bir yıldızın hayatı**: Orion'dan beyaz cüceye, süpernovaya ve kara deliğe.
4. **Ötegezegen bulmak**: 51 Pegasi'nin sallanması ve HD 189733'ün kararması; gezegenin kütlesi, boyu ve yoğunluğu.
5. **Kara deliği tartmak**: S2'nin yörüngesinden Sgr A*'nın kütlesi, gölgesiyle karşılaştırma.
6. **M33'ün dönüşü**: görünen maddenin yetmediği yer ve karanlık halenin kütlesi.
7. **Mermi Kümesi çarpışması**: gaz dinamiği hesabından şok dalgası, kütlenin gazdan ayrılması ve karanlık maddenin kendine çarpma sınırı.
8. **Genişleyen evren**: 1.580 süpernovadan madde payı ve evrenin yaşı.
9. **İlk ses dalgaları**: donan ses halkası, galaksilerdeki izi ve cetvel olarak kullanılması.
10. **Kozmik ağ**: pürüzlerin büyümesi, başka pürüzlülükte bir evren ve ağın ölçülen büyüme hızı.

### Gökyüzü (planetaryum)
Dünya üzerindeki herhangi bir yerden, seçilen tarih ve saatte çıplak gözle görülecek gökyüzü. Dünya'nın kartındaki **Gökyüzüne bak** düğmesiyle ya da ölçek yolundaki **Gökyüzü** ile açılır.
- **Hassas konumlar**: Güneş, Ay ve gezegenler [astronomy-engine](https://github.com/cosinekitty/astronomy) ile hesaplanır (VSOP87, ELP, IAU 2006 presesyonu, nütasyon, aberasyon, topo-merkezli paralaks; yaklaşık 1 yay dakikası).
- **Yıldızlar**: HYG v4.1 kataloğundan V = 8 kadire kadar 41.487 yıldız, öz hareketleriyle. Yakınlaştırdıkça ESA Gaia DR3'ten 11,5 kadire kadar yaklaşık 1,9 milyon sönük yıldız daha yüklenir; tıklanan yıldızın uzaklığı ve sıcaklığı gösterilir. Adı olan her yıldızın türü yanında yazar (ör. Sabık · beyaz anakol yıldızı).
- **Takımyıldızlar**: çizgiler, IAU sınırları, Türkçe ve Latince adlar, Stellarium'un takımyıldız figürleri.
- **Atmosfer**: Rayleigh, Mie ve ozon saçılmasıyla ay ışıklı gök, göz uyumu, kırılma, sönümleme, yıldız titreşimi ve Bortle ölçeğinde ışık kirliliği.
- **Samanyolu**: ESO/S. Brunier tüm gök panoramasından, yıldızları ayıklanmış parıltı; bulutsular, galaksiler ve kümeler gökte yerlerinde.
- **Ufuk**: gerçek 360° manzara fotoğrafları (yayla, orman, dağ, plato, göl; ekran kartına göre 4K ya da 8K), ufka kadar gece renginde. Yer kendiliğinden konumun yüksekliğine göre seçilir.
- **Projeksiyonlar** (`P`): stereografik (planetaryum, 200°), perspektif ve tüm göğü tek dairede gösteren balıkgözü.
- **Izgaralar**: ufuk (alt-az), ekvatoral, ekliptik, meridyen ve galaktik koordinatlar.
- **Uydular** (`U`): ISS, Tiangong ve en parlak uydular CelesTrak'ın güncel yörüngeleriyle; Dünya'nın gölgesine girince sönerler.
- **Meteorlar** (`Y`): büyük meteor yağmurları radyantlarından, gerçek etkinlik takvimiyle (ZHR).
- **Şu an gökte** (`T`): sol listede Ay ve gezegenler, her birinin yönü ve yüksekliği ya da doğuş saati; açılan listelerde takımyıldızlar, parlak yıldızlar, derin gökyüzü, meteor yağmurları ve geçen uydular.
- **Takımyıldızlar** (`C`): bakılan ya da üzerine gelinen takımyıldız çizimi ve adıyla öne çıkar, ötekiler geride kalır.
- **Gözlem yeri**: şehirler, gözlemevleri, enlem/boylam ya da konum izni (konum cihazdan çıkmaz). Bakış yönü ve yüksekliği sol menüdeki "Konum ve ayarlar"dan sayıyla da girilebilir.
- **Başka dünyalar**: Ay'da Apollo 11, 15 ve 17, Mars'ta Perseverance (Jezero) ve Curiosity (Gale) iniş yerleri. Arazi yörüngeden ölçülmüş yüksekliklerdir; Güneş, Dünya ve yıldızlar o yerin göğünde, seçilen andaki yerindedir.

### Güneş Sistemi
- **Şu an, gerçek zaman**: bilgisayarın yerel saatiyle ve gerçek hızda açılır; gezegenler, uydular ve küçük cisimler JPL Horizons'la karşılaştırılmış yerlerinde durur. Samanyolu da gerçek zamanda açılır; hız düğmesi yörüngeleri hızlandırır.
- **Canlı Güneş**: hareketli plazma yüzeyi, diferansiyel dönme, güneş lekeleri, korona, fışkırmalar ve patlamalar; tamamı prosedürel shader'larla.
- **Gerçekçi gezegenler**: 4K dokular, atmosfer saçılması; Dünya'da bulutlar, gece şehir ışıkları ve okyanus yansıması. Satürn'ün halkaları gezegene, gezegen halkalara gölge düşürür.
- **Gerçek yörüngeler**: gezegenler, uydular, cüce gezegenler ve kuyruklu yıldızlar JPL verileri ve Kepler elemanlarıyla konumlanır. Zaman ileri, geri ve istenen hızda akar.
- **Küçük cisimler**: on binlerce kayadan oluşan asteroit ve Kuiper kuşakları (GPU'da), Truva asteroitleri, Lagrange noktaları; Halley, Hale-Bopp, 67P, NEOWISE, Swift-Tuttle, Encke, Tempel 1, Wild 2 ve Tsuchinshan-ATLAS kuyruklu yıldızları, Güneş'e yaklaştıkça uzayan toz ve iyon kuyruklarıyla.
- **Asteroitler ve uzak dünyalar**: Ceres, Vesta, Pallas, Psyche, Eros, Bennu, Ryugu, Arrokoth, Ida ve uydusu Dactyl; Kamoʻoalewa, Cruithne, 2024 YR4 ve Apophis'in 13 Nisan 2029 geçişi; Plüton, Eris, Haumea, Makemake, Sedna, Gonggong, Orcus, Quaoar, Leleākūhonua ve FarFarOut.
- **Yıldızlararası ziyaretçiler**: 'Oumuamua, 2I/Borisov ve 3I/ATLAS, JPL'nin hiperbolik yörüngeleriyle.
- **Heliosfer**: sonlanma şoku ve heliyopoz, Voyager'ların onları geçtiği noktalarla.
- **Galaktik hareket** (`G`): Güneş Sistemi galaksi içinde yaklaşık 248 km/s ile yol alır; gezegenlerin bu hareketle çizdiği sarmal izler.
- **Yaşanabilir bölgeler** (`B`): Kopparapu (2014) modeliyle.
- **Uzay araçları** (sol menüde ayrı bir yer, `U`): Mariner 2'den Artemis II'ye 103 araç, JPL Horizons verisiyle gerçek konumlarında: Dünya, Ay, Venüs ve Mars çevresinde, Güneş'te, asteroitlerde ve Güneş Sistemi'nin dışına giden yolda. Liste açılınca gerçek ölçeğe geçilir, araçlar izleriyle gezegen yörüngeleri arasında görünür; çıkınca önceki ölçek ve görünüm geri gelir. Bitmiş bir görev seçilince tarih o günlere alınır. Modeli olanlarda NASA 3B modeli, olmayanlarda çizilmiş model var (kartta yazar).
- **Canlı görüntüler**: Hubble ve Webb'in şu an gözlediği hedef (Space Telescope Live), son haftanın kamuya açık kareleri ve hedefin arşiv görüntüleri (MAST); Curiosity ve Perseverance'ın en yeni ham kareleri (NASA/JPL).
- **Bilgi kartları**: her cisim için fiziksel veriler, Dünya ile logaritmik kıyas, uzaklık, ışığın yol süresi ve uydular.
- **Gök olayları** (`O`): tutulmalar, geçişler, karşı konumlar, kavuşumlar, Ay evreleri, mevsimler ve meteor yağmurları; seçilen olay kendi tarihinde ve gerçek ölçekte oynatılır, bulunduğun yerden görülüp görülmediği yazar.
- **Dünya çevresi** (`I`): 20 bini aşkın uydu ve enkaz parçası yörüngesindeki yerinde; uzay istasyonunun bulunduğun yerden geçiş saatleri.
- **Asteroit yaklaşmaları** (`N`): Dünya'nın yakınından geçen asteroitler, JPL'nin hesapladığı yolda, yer eşzamanlı yörünge ve Ay'ın uzaklığıyla yan yana.
- **Uzay havası** (`V`): NOAA'nın canlı Kp dizini ve kutup ışığı kuşağı, Dünya'nın üzerinde.
- **İç yapılar** (`L`): sekiz gezegen, Ay, Europa, Ganymede ve Enceladus kesilip açılır; her katmanın kalınlığı, belirsizliği ve kaynağı kartta yazar.
- **Ünlü kareler** (`T`): uzaydan çekilmiş on bir ünlü fotoğraf, çekildiği yerden ve saatten kurulan canlı sahnenin üzerinde; aradaki çizgi sürüklenince fotoğraf ile sahne karşılaştırılır.
- **Dünya'nın geçmişi** (`Z`): 540 milyon yıl boyunca yürüyen kıtalar, küre üzerinde kesintisiz oynar. Her çağın sıcaklığı, karbondioksiti, gün uzunluğu ve Ay'ın uzaklığı yazar; seçilen şehrin o zamanki yeri işaretlenir.
- **Güneş'in ömrü** (`X`): doğumundan beyaz cüceye 11,5 milyar yıl, bir yıldız modelinin boyları ve parlaklıklarıyla. Kızıl dev Merkür'ü, Venüs'ü ve Dünya'yı yutar; yaşanabilir kuşak dışa kayar; istenirse Dünya'nın üstünden bakılır.
- **Başka göklerde günbatımı** (`C`): Dünya, Ay, Mars, Titan, Satürn, Uranüs, Plüton, Kepler-16b, TRAPPIST-1e ve 55 Cancri e. Göğün rengi elle seçilmez; havanın gazından, tozundan ve yıldızın ışığından sekiz dalga boyunda hesaplanır.
- **Dalış** (`Q`): Galileo sondasıyla Jüpiter'e, Venera 13'le Venüs'e, Huygens'le Titan'a iniş; karşılaştırmak için Dünya. Basınç ve sıcaklık ölçümlerden gelir; ışık bulutların ve gazın içinden hesaplanır, düşüş süresi gerçek sondalarınkine yakındır.

### Samanyolu
- **Hacimli galaksi**: disk, çubuk, şişkinlik ve toz, ekran kartında ışını adım adım izlenen gerçek bir hacimdir; NASA/JPL-Caltech/ESO/R. Hurt haritasını izler, yaklaşınca toz ipleri ve yıldız bulutları belirir. Disk gerçek hız eğrisiyle döner: içteki gaz ve yıldızlar kolların arasından öne geçer, dıştakiler geride kalır. Diskin ölçülmüş S biçimli bükülmesi, etiketli sarmal kollar, küresel kümeler, kendi fotoğraflarından 3B kurulan Macellan Bulutları ve Yay Cüce Gökadası.
- **Ölçülmüş sarmal kollar** (`L`): Reid ve diğ. (2019) maser paralakslarından.
- **Komşu yıldızlar** (`N`): Hipparcos ve Gaia DR3'ten uzaklığı ölçülmüş yaklaşık 620 bin yıldız, Güneş'in çevresinde gerçek 3B konumlarında.
- **Büyük yapılar** (`V`): Yerel Kabarcık, Radcliffe Dalgası, Gould Kuşağı, Fermi kabarcıkları, Smith Bulutu, Yay ve Macellan akıntıları.
- **Sol menü ve arama** (`K` ya da `/`): Samanyolu'nda 122 hedef. Ad ya da türle aranabilir; galaksinin ötesindekiler de aramada çıkar ve evren haritasında açılır.
  - Yıldız doğum bölgeleri, yıldız kümeleri, yıldız sistemleri ve gezegenleri, komşu yıldızlar, değişen, kaçak ve dev yıldızlar, ölen yıldızların bulutsuları, beyaz ve kahverengi cüceler, nötron yıldızları, kara delikler ve galaksinin büyük yapıları.
- **Hacimli bulutsular ve galaksiler**: Hubble ve Webb görüntüleri, nesnenin yapı modelinden çıkarılan bir kabartmaya serilir; Dünya'dan bakınca birebir fotoğraftır, kamera yana döndükçe aynı renklerden ve yapı modelinden kurulan, içinden ışın geçirilen bir hacme dönüşür (arka yüz gözlem değil, modeldir). Samanyolu'ndaki bulutsuların çevresinde, fotoğrafın kendi renkleriyle modellenen hacimli gaz, toz ve yıldızlar sürer (kartta yazar); galaksilerin çevresinde DSS2 gök taraması. Yaklaştıkça 1K'dan 4K'ya ve 16K'ya kadar karolara geçilir.
- **Dalga boyları**: Yengeç, Cassiopeia A, Tarantula ve Yaratılış Sütunları görünür ışıkta, kızılötesinde ve X-ışınında yan yana; üçü birlikte yakınlaşır ve kayar.
- **Kara delikler**: Sgr A* ve çevresindeki S yıldızları, Cygnus X-1, Gaia BH3; Schwarzschild jeodeziklerini ışın izlemeyle çözen merceklenme ve foton halkası. Gaz diski hacimlidir ve her delikte beslenmesine göre farklıdır: Sgr A* sönük ve kalın, TON 618 parlak ve ince; Cygnus X-1 eşinden gaz çeker, Gaia BH'lerin diski yoktur.
- **Yıldızlar ve ötegezegenler**: yüzey yıldızın türüne göre değişir (dev, Güneş benzeri, kırmızı, beyaz ve kahverengi cüce, sıcak yıldız). Her ötegezegenin ölçülmüş yarıçap ve sıcaklığından türetilmiş, kendine özgü temsili bir yüzeyi vardır; sistem görünümünde büyütülerek çizilir, büyütme oranı ekranda yazar, yaklaşınca gerçek boyutuna iner.
- **Takımyıldızlar uzayda**: çizgiler gerçek uzaklıklarına açılır; yandan bakınca bir figürün yıldızlarının birbirinden ne kadar uzak olduğu görülür.
- **Işık küren**: doğduğun günden beri yol alan ışığın ulaştığı yıldızlar ve gezegenleri, bir sonraki yıldıza kalan süreyle.
- **Voyager'ın haritası**: altın plaktaki on dört pulsar uzayda; atışları duyulur, haritanın yapıldığı tarih onlardan bulunur.
- **Yıldız gemisi**: 1 g ivmeyle gerçek yıldızlara yolculuk; görelilikle büzülen, renk değiştiren gök ve gemi ile Dünya'nın ayrılan saatleri.
- **Yıldızlar diziliyor** (`D`): Gaia'nın ölçtüğü 74.717 gerçek komşu yıldız uzaydaki yerinden kalkıp renk ve ışığa göre dizilir; Hertzsprung–Russell diyagramı gözünün önünde kurulur. Ardından çıplak gözle görünen yıldızlar ve 14 milyon yıldan 13 milyar yıla beş küme gelir: ana kolun bittiği yer yaşı söyler.
- **Kara deliğe düşüş** (`Q`): Sgr A*, Cygnus X-1 ve M87*'a serbest düşüş, olay ufkunun içine ve sonuna kadar. Her yönden gelen ışık Schwarzschild denklemiyle geriye izlenir: gölge, ışık halkası, sıkışıp maviye kayan gök. Ufuktan sonrası Sgr A* için gerçek hızında, 28 saniyedir.

### Yerel Grup
- **Yakından 3B**: evren haritasında Yerel Grup'un fotoğrafı olan 25 üyesi sol menüden seçilir; kamera galaksiye Dünya'dan görüldüğü açıdan, önden varır ve galaksi ekranı doldurur. Uzaktan düz fotoğraf olarak görünen galaksi, yaklaştıkça Samanyolu görünümündekiyle aynı 3B sisteme geçer: eğik disk, kenardan disk, küresel cüce ya da derin bulut biçimindeki bir kabartma; yan açılarda biçimi taşıyan yumuşak parçacıklar; 1K'dan 4K'ya geçen görüntü.
- **Bütün bilinen üyeler**: 2012'den sonra bulunan cüceler de Local Volume Database'den (Pace 2025) eklendi; fotoğrafı olmayan cüceler ölçülen boyuna, basıklığına ve ışığına göre yıldız yıldız çizilir.
- **Ölçülmüş biçimler**: her galaksinin yönü ve eğimi fotoğrafındaki ışıktan ölçülür; M31, M33, LMC, NGC 300, NGC 3109 ve WLM için yayımlanmış eğimler kullanılır. NGC 147 ve NGC 185 Pan-STARRS taramasından; Wikimedia Commons'ta fotoğrafı olmayan DDO 125, DDO 190, NGC 4163, IC 4662 ve IC 3104, DESI Legacy Surveys ve DSS2 taramalarından kesilir.
- **Büyütülmüş galaksiler**: uzaktan bakınca galaksiler gerçek yerlerinde ama büyütülmüş çizilir (kaç kat olduğu ekranda yazar); yaklaştıkça gerçek boyutlarına iner.
- **Arka plan**: galaksilerin arkasında 2MRS ve SDSS'in gerçek galaksileri, en geride Hubble Ultra Derin Alanı'nın sönük galaksileri durur.

### Evren haritası
- **Gerçek galaksiler**: yakın evren 2MRS'ten (44 bin galaksi, bütün gök), uzak ağ SDSS'ten (260 bin galaksi), dış kürede WMAP'in mikrodalga arka plan haritası.
- **Laniakea**: galaksilerden hesaplanan kozmik ağ hacim olarak çizilir. Akış çizgileri vardıkları merkezin rengini taşır, üzerlerinden süzülen ışık yönü gösterir; Samanyolu'nun yolu beyazdır. Bir çizgiye tıklayınca hızı ve gittiği yer açılır.
- **Katmanlar**: karanlık madde yoğunluğu (`D`), galaksi akışı (`A`), Laniakea havzası (`L`), sıcak küme gazı (`X`), kozmik boşluklar (`V`); sinematik ve bilimsel görünüm (`B`).
- **Laniakea'nın galaksileri** (`C`): OpenNGC'deki 3.799 galaksi gerçek yerinde bir noktadır; noktaya tıklayınca ya da adı aranınca yanına gidilir. Ünlü 80 galaksi fotoğrafından ya da ölçülen ışığından, ötekiler ölçülen boyundan, eğiminden ve türünden çizilir. Kart hangisinin ölçüldüğünü, hangisinin temsilî olduğunu ve uzaklığın nereden geldiğini yazar.
- **Kütleçekim dalgaları**: LIGO, Virgo ve KAGRA'nın ölçtüğü 350 birleşme; iki kara deliğin son saniyeleri bükülen ışıkla birlikte izlenir ve sesi duyulur.
- **Andromeda ile gelecek**: Samanyolu ile Andromeda'nın önündeki on milyar yıl. Ölçümlerin hata paylarının içinden her zar atışında başka bir gelecek çekilir; yüz binlerce yıldız ekran kartında gerçek kütleçekimle hesaplanır. Dışarıdan ya da Güneş'in gökyüzünden izlenir.
- **Keşfet**: 340 hedef, ait olduğu yere göre dört ölçekte (Yerel Grup, Laniakea, kozmik ağ, gözlenebilir evren): Yerel Grup galaksileri, Macellan Bulutları'ndaki bulutsular ve dev yıldızlar, yakın komşular (M81, M82, Erboğa A), ünlü galaksiler, çarpışan ve tuhaf galaksiler, süper kütleli kara delikler (M31*, M87*, TON 618), kümeler ve üstkümeler (Başak, Saç, Yelken, Saraswati, Yılancı patlaması), duvarlar ve boşluklar (Sloan Büyük Duvarı, Quipu, Dipol İtici, Dev Yay, Büyük Halka) ve en uzak ışıklar (Earendel, MACS0647-JD, Huge-LQG, CMB Soğuk Noktası).

### Fizik oyun alanı (`P`)
Güneş Sistemi'ne yeni cisimler ekleyip sonucu gerçek fizikle izleyin.
- **Cisimler**: kara delik, kuasar, pulsar, magnetar, beyaz cüce, kahverengi cüce, kırmızı cüce, Güneş benzeri yıldız, mavi dev, Wolf-Rayet yıldızı, gezegenler, haydut gezegen, Dokuzuncu Gezegen, yıldızlararası kaya; Sgr A*, M87* ve TON 618 kütleleri tek tıkla.
- **Yerleştirme**: sahneye tıklayıp hız okunu sürükleyerek ya da konum, hız ve kütleyi sayısal formla girerek.
- **Simülasyon**: Web Worker içinde uyarlanabilir adımlı leapfrog integratörü ve sıkı yörüngeler için evrensel değişkenli Kepler çözücüsü. Bir cismin çekimi ve ışığı her gezegene ancak d/c süre sonra ulaşır.
- **Olaylar**: çarpışma ve birleşme, Roche sınırında parçalanma, gelgitle uzama, sistemden fırlama, yörünge yakalama; parçalanma anında zaman kendiliğinden yavaşlar.
- **Dünya paneli**: sıcaklık, X-ışını dozu, gelgit kuvveti, atmosfer kaybı ve çarpışma enerjisi canlı hesaplanır.
- **14 senaryo**: Mars'ın yanında bir kara delik, sistemin içinden geçen yıldız, Güneş yok olsaydı, Dünya'ya Ay büyüklüğünde çarpma, 4 ışık yılı uzakta TON 618, Kuiper Kuşağı'nda pulsar, ikili kara delik ve diğerleri.
- **Zaman**: 1 gün/s ile 100 yıl/s arası hız, +1, +5 ve +100 yıl atlama, başa dönme.

### Kamera ve arayüz
- **Tıkla ve uç**: van Wijk–Nuij yolunda yumuşak yakınlaşma ve kaydırma.
- **Kesintisiz ölçek**: fare tekerleğiyle kilometreden gigaparseke.
- **Yörünge ve serbest kamera** (`M`): imlecin altındaki cismin çevresinde dönme, boşlukta etrafa bakma, sağ tuşla kaydırma; `W` `A` `S` `D` ile serbest uçuş.
- **Sinematik ve gerçek ölçek**: gezegen boyutları ile uzaklıklar arasında tek tıkla geçiş.
- **Diğer**: arama (`/`), katman düğmeleri, uyarlanabilir grafik kalitesi (Düşük, Orta, Yüksek, Ultra), geliştirici paneli, dokunmatik destek.
- **Açılış turu**: ilk açılışta yaklaşık 40 saniyede Güneş, Dünya, Satürn ve Samanyolu; bir tık ya da tuşla biter, menüden yeniden oynatılır.
- **Paylaşma ve fotoğraf** (`J`): her görünüm bağlantı olarak kopyalanır; 2K ya da 4K fotoğrafı arayüzsüz çekilir.

## Kurulum

[Node.js](https://nodejs.org/) 20.19 veya üstü gerekir.

```bash
npm install
npm run dev
```

Ardından tarayıcıda `http://localhost:5173` adresini açın. En iyi sonuç için ekran kartı hızlandırması açık, Chromium tabanlı bir tarayıcı önerilir.

### Komutlar

| Komut | Açıklama |
|---|---|
| `npm run build` | Tip kontrolü ve üretim derlemesi (`dist/`) |
| `npm run preview` | Derlenmiş sürümü yerelde sunar |
| `npm run typecheck` | Yalnız TypeScript kontrolü |
| `npm test` | Birim testleri (`tests/`) |
| `npm run data` | Yörünge ve fiziksel verileri JPL'den yeniden indirir |
| `npm run orbits` | Uyduların, küçük cisimlerin ve ötegezegenlerin bugünkü yerleri (JPL Horizons, NASA Exoplanet Archive) |
| `npm run textures` | Kaynak dokulardan 4K sürümleri üretir |
| `npm run hires` | Bulutsu ve galaksilerin 16K'ya kadar özgün görüntülerini karolara böler (`public/tiles/`) |
| `npm run context` | Bulutsu ve galaksilerin çevresindeki DSS2 gök taramasını indirir |
| `npm run spacecraft`, `npm run spacecraft:models` | Uzay aracı yörüngeleri (JPL Horizons) ve NASA 3B modelleri |
| `npm run stars`, `npm run gaia` | Gökyüzü yıldız kataloğu (HYG) ve Gaia DR3 sönük yıldızları |
| `npm run milkyway`, `npm run conart`, `npm run landscapes` | Gökyüzündeki Samanyolu, takımyıldız figürleri, manzaralar |
| `npm run deepsky`, `npm run extragalactic` | Derin uzay ve galaksi dışı nesne verileri |
| `npm run universe` | Evren haritasının galaksi verileri (2MRS, SDSS) |
| `node scripts/build-galaxy-list.mjs` | Laniakea'nın galaksi listesi (OpenNGC, Cosmicflows, PHANGS) |
| `node scripts/build-lvdb.mjs` | Yerel Grup'un sonradan bulunan cüceleri (Local Volume Database) |
| `node scripts/build-localgroup.mjs` | Yerel Grup görüntüleri: uzak görünüm için düz fotoğraflar, 3B için 1K/4K tam kareler ve ölçülen biçimler |

Ham kaynak dosyaları (`assets-src/`) depoda yoktur; uygulamanın çalışması için gereken her şey `public/` altındadır. Kaynakları yeniden üretmek için `scripts/` altındaki betikler kullanılır.

## Dil

Arayüz ve bütün içerik Türkçe ve İngilizcedir. Dil tarayıcıya göre seçilir; üst çubuktaki **TR · EN** anahtarıyla değiştirilir ve seçim hatırlanır. `?lang=en` ya da `?lang=tr` ile de zorlanabilir.

Metinler kodda Türkçe yazılır ve `tx('…')` ile sarılır; İngilizceleri `src/i18n/en.json` sözlüğündedir. Yeni metinden sonra `npm run i18n:todo` çevrilmemiş metinleri çıkarır, çeviriler `scripts/i18n/out/en/*.tsv` dosyalarına yazılır, ardından `npm run i18n:merge` ve `npm run i18n:wrap`.

## Kısayollar

| Tuş | Güneş Sistemi |
|---|---|
| `←` `→` | Önceki, sonraki cisim |
| `/` veya `Ctrl+K` | Ara |
| `Boşluk` | Zamanı durdur, başlat |
| `W` `A` `S` `D`, `R` `F` | Serbest uçuş (`Shift` ile hızlı) |
| `M` | Serbest kamera |
| `H` | Genel görünüm |
| `Y` `E` `K` | Yörüngeler, etiketler, kuşaklar |
| `G` `B` `U` | Galaktik hareket, yaşanabilir bölgeler, uzay araçları |
| `O` `I` `N` `V` `L` | Gök olayları, Dünya çevresi, asteroit yaklaşmaları, uzay havası, iç yapılar |
| `T` `Z` `X` `C` `Q` | Ünlü kareler, Dünya'nın geçmişi, Güneş'in ömrü, başka göklerde günbatımı, dalış |
| `J` | Fotoğraf çek |
| `P` | Fizik oyun alanı |

| Tuş | Samanyolu |
|---|---|
| `K` | Ara |
| `H` | Genel görünüm |
| `Y` `E` | Yörüngeler, etiketler |
| `L` `V` `N` | Sarmal kollar, büyük yapılar, komşu yıldızlar |
| `G` `B` | Güneş'in yolu, yaşanabilir bölgeler |
| `R` | Rastgele bir yıldıza git |

| Tuş | Evren haritası |
|---|---|
| `1`–`4` | Yerel Grup, Laniakea, kozmik ağ, gözlenebilir evren |
| `D` `A` `L` `X` `V` `G` | Karanlık madde, akış, Laniakea, sıcak gaz, boşluklar, galaksiler |
| `C` | Galaksi kataloğu |
| `B` | Bilimsel görünüm |

| Tuş | Gökyüzü |
|---|---|
| `T` | Şu an gökte listesi |
| `L` | Ayar paneli |
| `P` | Projeksiyon |
| `C` `R` `N` `S` `E` | Takımyıldız çizgileri, figürler, adlar, sınırlar, etiketler |
| `Z` `Q` `K` `M` `W` | Ufuk, ekvatoral, ekliptik, meridyen, galaktik ızgaralar |
| `X` `U` `Y` | Derin uzay, uydular, meteorlar |
| `A` `G` | Atmosfer, zemin |

Her ölçekte `M` serbest kamerayı, `?` yardımı açar; `Esc` bir adım geri gider.

## Teknoloji

- [Three.js](https://threejs.org/) (WebGL2) ve 70'ten fazla özel GLSL shader
- [postprocessing](https://github.com/pmndrs/postprocessing): bloom, ton eşleme, SMAA, kara delik merceklenme geçişi
- [GSAP](https://gsap.com/), [Vite](https://vitejs.dev/), TypeScript
- Logaritmik derinlik tamponu ve kayan orijinle gigaparsek ölçeğinde hassasiyet; farklı birimlerdeki katmanlar (parsek ve megaparsek) eşlenmiş kameralarla çizilir
- Fizik simülasyonu ve bulutsuların derinlik modelleri için Web Worker'lar

## Lisans

Telif hakkı © 2026 Abrahamexe. Tüm hakları saklıdır.

Kaynak kod yalnızca incelenmek üzere açıktır; bu bir açık kaynak lisansı değildir. Kod, tasarım ve depodaki diğer özgün çalışmalar yazılı izin olmadan kopyalanamaz, değiştirilemez, başka projelerde kullanılamaz veya dağıtılamaz. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.

## Kaynaklar

Dokuların, görüntülerin ve bilimsel verilerin kaynakları [docs/CREDITS.md](docs/CREDITS.md) dosyasında listelenir. Gezegen dokuları [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), bulutsu ve galaksi görüntüleri NASA, ESA, CSA, ESO ve NOIRLab kaynaklıdır.
