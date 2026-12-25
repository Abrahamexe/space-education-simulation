# Kosmos

**Türkçe** · [English](README.en.md)

Kosmos, tarayıcıda çalışan bir 3B evren gezginidir. Dünya'da bir tepeden gece göğüne bakarsınız; oradan Güneş Sistemi'ne, Samanyolu'nun merkezindeki kara deliğe, komşu galaksilere, Laniakea üstkümesine ve gözlenebilir evrenin kenarına kadar kesintisiz uçarsınız.

Gördüğünüz yerler ve boylar ölçümlerden gelir: gezegenler JPL'den, yıldızlar Hipparcos ve Gaia'dan, bulutsular Hubble, Webb ve ESO'dan, evren haritası 300 binden fazla gerçek galaksiden. Neyin ölçüldüğü, neyin hesaplandığı ve neyin temsilî olduğu her cismin kartında yazar.

![Samanyolu, sarmal kollarının adlarıyla](docs/screenshots/galaksi.jpg)

## İçindekiler

- [Başlarken](#başlarken)
- [Yedi ölçek](#yedi-ölçek)
- [Güneş Sistemi](#güneş-sistemi) · [sahneleri](#güneş-sisteminin-sahneleri)
- [Gökyüzü](#gökyüzü)
- [Samanyolu](#samanyolu) · [sahneleri](#samanyolunun-sahneleri)
- [Yerel Grup](#yerel-grup)
- [Evren haritası](#evren-haritası)
- [Dersler](#dersler)
- [Fizik oyun alanı](#fizik-oyun-alanı)
- [Ölçme ve bilimsel veriler](#ölçme-ve-bilimsel-veriler)
- [Kamera, paylaşma ve dil](#kamera-paylaşma-ve-dil)
- [Kısayollar](#kısayollar)
- [Geliştirme](#geliştirme)
- [Bilinen sınırlar](#bilinen-sınırlar)
- [Lisans ve kaynaklar](#lisans-ve-kaynaklar)

## Başlarken

[Node.js](https://nodejs.org/) 20.19 ya da üstü gerekir. Depo, dokular ve görüntü karolarıyla birlikte yaklaşık 800 MB'tır.

```bash
git clone https://github.com/Abrahamexe/space-education-simulation.git
cd space-education-simulation
npm install
npm run dev
```

Ardından `http://localhost:5173` adresini açın. En iyi sonuç için Chrome ya da Edge gibi Chromium tabanlı bir tarayıcı kullanın ve donanım hızlandırmasını açık tutun. Grafik kalitesi (Düşük, Orta, Yüksek, Ultra) ekran kartına göre seçilir; menüden değiştirilebilir. Telefonda da çalışır.

İlk açılışta yaklaşık 40 saniyelik bir tur Güneş'ten Dünya'ya, Satürn'e ve Samanyolu'na götürür. Bir tık ya da tuş turu bitirir.

**Nasıl gezilir?** Bir cisme tıklayınca kamera oraya uçar. Tekerlek yakınlaştırır, sürüklemek çevirir. Soldaki menü bulunduğunuz yerdeki her şeyi listeler, `/` arama açar, alttaki çubuk ölçek değiştirir, `Esc` bir adım geri gider.

## Yedi ölçek

Alttaki ölçek yolu bütün uygulamanın haritasıdır. Kamera bir ölçekten ötekine uçarak geçer.

| Ölçek | Ne görülür |
|---|---|
| **Gökyüzü** | Dünya'nın herhangi bir yerinden, istenen tarihte gece göğü; Ay ve Mars'ta beş iniş yeri |
| **Güneş Sistemi** | Gezegenler, uydular, kuyruklu yıldızlar, asteroitler ve 103 uzay aracı |
| **Samanyolu** | Hacimli galaksi, yaklaşık 620 bin komşu yıldız, bulutsular, kara delikler, ötegezegenler |
| **Yerel Grup** | Andromeda, Üçgen, Macellan Bulutları ve cüce galaksiler |
| **Laniakea** | Üstkümemiz, galaksi akışları ve 3.799 galaksilik liste |
| **Kozmik ağ** | Duvarlar, iplikler ve boşluklar |
| **Evren** | Gözlenebilir evrenin kenarı ve kozmik mikrodalga arka plan |

## Güneş Sistemi

Uygulama bilgisayarın saatiyle ve gerçek hızda açılır. Zaman durdurulabilir, geri alınabilir, istenen hızda akıtılabilir ya da bir tarihe götürülebilir.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/gunes.jpg" alt="Güneş ve bilgi kartı"><br><sub>Güneş: lekeler, korona ve fışkırmalar</sub></td>
    <td width="50%"><img src="docs/screenshots/dunya.jpg" alt="Dünya, bulutlar ve kutup ışığı"><br><sub>Dünya: bulutlar, atmosfer ve kutup ışığı</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/saturn.jpg" alt="Satürn, halkaları ve uyduları"><br><sub>Satürn: gezegen halkalara, halkalar gezegene gölge düşürür</sub></td>
    <td><img src="docs/screenshots/araclar.jpg" alt="Uzay araçlarının gezegen yörüngeleri arasındaki yolları"><br><sub>Uzay araçlarının yolları, gerçek ölçekte</sub></td>
  </tr>
</table>

- **Güneş**: hareketli plazma yüzeyi, enleme göre değişen dönme hızı, lekeler, korona, fışkırmalar ve patlamalar.
- **Gezegenler ve uydular**: yakında 4K, güçlü ekran kartlarında 8K yüzey haritaları; atmosfer saçılması, Dünya'da gece şehir ışıkları ve okyanus parıltısı, kutup ışıkları.
- **Gerçek yörüngeler**: konumlar JPL Horizons verileri ve Kepler elemanlarıyla hesaplanır.
- **Küçük cisimler**: asteroit ve Kuiper kuşakları, Truva asteroitleri, Lagrange noktaları; Halley, Hale-Bopp, 67P ve NEOWISE gibi kuyruklu yıldızlar, Güneş'e yaklaştıkça uzayan kuyruklarıyla.
- **Uzak dünyalar**: Plüton, Eris, Haumea, Makemake, Sedna, Arrokoth ve ötekiler.
- **Yıldızlararası ziyaretçiler**: 'Oumuamua, 2I/Borisov ve 3I/ATLAS, hiperbolik yörüngelerinde.
- **Heliosfer** (sonlanma şoku ve heliyopoz), **yaşanabilir bölge** (`B`) ve Güneş Sistemi'nin galaksi içindeki yolu: **galaktik hareket** (`G`).
- **Sinematik ve gerçek ölçek**: açılışta gezegenler görülebilsin diye büyütülmüştür; tek tıkla gerçek boylara ve uzaklıklara geçilir.

### Uzay araçları ve Dünya çevresi

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/voyager.jpg" alt="Voyager 1 modeli ve bilgi kartı"><br><sub>Voyager 1, yaklaşık 173 AU uzakta</sub></td>
    <td width="50%"><img src="docs/screenshots/uydular.jpg" alt="Dünya'yı saran uydular ve enkaz parçaları"><br><sub>20.072 uydu, roket gövdesi ve enkaz parçası</sub></td>
  </tr>
</table>

- **103 uzay aracı** (`U`): Mariner 2'den Artemis II'ye, JPL Horizons'taki yollarında. Bitmiş bir görev seçilince tarih o günlere gider. Modeli olanlarda NASA'nın 3B modeli kullanılır; olmayanlar için çizilmiş model vardır ve kartta yazar.
- **Canlı görüntüler**: Hubble ve Webb'in o anda gözlediği hedef ve son yayımlanan kareleri; Curiosity ve Perseverance'ın en yeni ham fotoğrafları.
- **Dünya çevresi** (`I`): uydular ve enkaz yörüngelerindeki yerlerinde. Uzaktan nokta, yaklaşınca gerçek boyunda modeldir. Uzay istasyonunun bulunduğunuz yerden geçeceği saatler de listelenir.

### Güneş Sistemi'nin sahneleri

Hepsi sol menüdedir; harfler kısayollarıdır.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/tutulma.jpg" alt="2 Ağustos 2027 tutulmasında Ay'ın gölgesi Dünya'nın üzerinde"><br><sub><b>Gök olayları</b>: 2 Ağustos 2027 tam Güneş tutulması</sub></td>
    <td width="50%"><img src="docs/screenshots/kareler.jpg" alt="Cassini'nin Satürn fotoğrafı ile canlı sahne yan yana"><br><sub><b>Ünlü kareler</b>: solda Cassini'nin fotoğrafı, sağda canlı sahne</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/icyapi.jpg" alt="Dünya'nın kesilip açılmış iç katmanları"><br><sub><b>İç yapılar</b>: kabuktan iç çekirdeğe Dünya</sub></td>
    <td><img src="docs/screenshots/pangea.jpg" alt="280 milyon yıl önce Pangea"><br><sub><b>Dünya'nın geçmişi</b>: 280 milyon yıl önce Pangea</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gunesomru.jpg" alt="Kızıl dev olmuş Güneş"><br><sub><b>Güneş'in ömrü</b>: kızıl dev evresi</sub></td>
    <td><img src="docs/screenshots/gunbatimi.jpg" alt="Mars'ta mavi günbatımı"><br><sub><b>Başka göklerde günbatımı</b>: Mars</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/dalis.jpg" alt="Jüpiter'in bulutlarına iniş"><br><sub><b>Dalış</b>: Galileo sondasının yolunda Jüpiter'in bulutları</sub></td>
  </tr>
</table>

| Sahne | Tuş | Ne yapar |
|---|---|---|
| **Gök olayları** | `O` | Tutulmalar, geçişler, kavuşumlar, Ay evreleri ve meteor yağmurları; seçilen olay kendi tarihinde ve gerçek ölçekte oynar, bulunduğunuz yerden görülüp görülmediği yazar. |
| **Asteroit yaklaşmaları** | `N` | Dünya'nın yakınından geçen asteroitler, JPL'nin hesapladığı yolda; yer eşzamanlı yörünge ve Ay'ın uzaklığıyla karşılaştırılır. |
| **Uzay havası** | `V` | NOAA'nın canlı Kp dizini ve kutup ışığı kuşağı. |
| **İç yapılar** | `L` | Sekiz gezegen, Ay, Europa, Ganymede ve Enceladus kesilip açılır; her katmanın kalınlığı, belirsizliği ve kaynağı yazar. |
| **Ünlü kareler** | `T` | Uzaydan çekilmiş on bir fotoğraf, çekildiği yer ve saatten kurulan sahneyle karşılaştırılır. |
| **Dünya'nın geçmişi** | `Z` | 540 milyon yıl boyunca kıtalar; her çağın sıcaklığı, karbondioksiti, gün uzunluğu ve seçtiğiniz şehrin o zamanki yeri. |
| **Güneş'in ömrü** | `X` | Doğumundan beyaz cüceye 11,5 milyar yıl, bir yıldız modelinin boyları ve parlaklıklarıyla. |
| **Başka göklerde günbatımı** | `C` | Dünya'dan 55 Cancri e'ye on dünya. Göğün rengi, havanın içeriğinden ve yıldızın ışığından sekiz dalga boyunda hesaplanır. |
| **Dalış** | `Q` | Galileo ile Jüpiter'e, Venera 13'le Venüs'e, Huygens'le Titan'a iniş; karşılaştırmak için Dünya. |

## Gökyüzü

Dünya'nın istenen yerinden, istenen tarih ve saatte görülecek gökyüzü.

![Saklıkent'ten bir ağustos gecesi: Samanyolu, Yay ve Akrep](docs/screenshots/gokyuzu.jpg)

- **Konumlar**: Güneş, Ay ve gezegenler [astronomy-engine](https://github.com/cosinekitty/astronomy) ile yaklaşık 1 yay dakikası doğrulukta.
- **Yıldızlar**: 8 kadire kadar 41.487 yıldız; yakınlaştırınca Gaia DR3'ten 11,5 kadire kadar yaklaşık 1,9 milyon yıldız daha.
- **Takımyıldızlar**: çizgiler, resmî sınırlar, adlar ve çizimler; baktığınız takımyıldız öne çıkar.
- **Hava**: ay ışığı, alacakaranlık, kırılma, yıldız titreşimi ve Bortle ölçeğinde ışık kirliliği.
- **Ufuk**: yayla, orman, dağ, plato ve göl kıyısından gerçek 360° fotoğraflar.
- **Hareketliler**: ISS, Tiangong ve parlak uydular güncel yörüngeleriyle; meteor yağmurları kendi takvimleriyle.
- **Görünüm**: üç projeksiyon, beş koordinat ızgarası, bulutsu ve galaksiler. Konum izni verirseniz konumunuz cihazdan çıkmaz.
- **Başka dünyalar**: Ay'da Apollo 11, 15 ve 17; Mars'ta Perseverance ve Curiosity'nin iniş yerleri. Arazi, yörüngeden ölçülmüş yüksekliklerdir.

![Mars'ta Jezero Krateri'nden bakış](docs/screenshots/jezero.jpg)

## Samanyolu

Galaksinin diski, çubuğu ve tozu, ekran kartında ışın ışın izlenen bir hacimdir. Ölçülmüş hız eğrisiyle döner; içteki yıldızlar dıştakilerin önüne geçer.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/sgra.jpg" alt="Sgr A* kara deliği ve bükülen ışık"><br><sub>Sgr A*: ışığın bükülmesi kara delik denklemiyle hesaplanır</sub></td>
    <td width="50%"><img src="docs/screenshots/sutunlar.jpg" alt="Yaratılış Sütunları"><br><sub>Yaratılış Sütunları (Webb, 2022)</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/orion.jpg" alt="Orion Bulutsusu"><br><sub>Orion Bulutsusu</sub></td>
    <td><img src="docs/screenshots/trappist.jpg" alt="TRAPPIST-1 gezegen sistemi"><br><sub>TRAPPIST-1 ve yedi gezegeni</sub></td>
  </tr>
</table>

- **122 seçilmiş hedef**: yıldız doğum bölgeleri, kümeler, gezegen sistemleri, dev ve değişen yıldızlar, beyaz cüceler, pulsarlar, kara delikler ve büyük yapılar. Her başlığın sonundaki "Tüm katalog" satırı, uzaklığı ölçülmüş yaklaşık 15 bin cisme açılır (`C` haritada gösterir).
- **Komşu yıldızlar** (`N`): Hipparcos ve Gaia DR3'ten yaklaşık 620 bin yıldız, gerçek 3B yerlerinde.
- **Sarmal kollar** (`L`): Reid ve diğ. (2019) ölçümlerinden. **Büyük yapılar** (`V`): Yerel Kabarcık, Radcliffe Dalgası, Fermi kabarcıkları, yıldız akıntıları.
- **Bulutsular**: Dünya'dan bakınca fotoğrafın kendisidir; yana döndükçe aynı renklerden kurulan bir hacme dönüşür. Arka yüz gözlem değil modeldir. Büyük görüntüler yaklaştıkça 16K'ya kadar keskinleşir.
- **Dalga boyları**: Yengeç, Cassiopeia A, Tarantula ve Yaratılış Sütunları görünür ışıkta, kızılötesinde ve X-ışınında yan yana.
- **Kara delikler**: her birinin gaz diski beslenmesine göre farklıdır; Cygnus X-1 eşinden gaz çeker, Gaia kara deliklerinin diski yoktur.
- **Ötegezegenler**: yüzeyleri ölçülmüş boy ve sıcaklıktan türetilmiş temsilî görünümlerdir.

### Samanyolu'nun sahneleri

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/takimyildiz.jpg" alt="Avcı takımyıldızının yıldızları ve uzaklıkları"><br><sub><b>Takımyıldızlar</b>: Avcı, yıldızlarının uzaklıklarıyla</sub></td>
    <td width="50%"><img src="docs/screenshots/isikkuren.jpg" alt="Gagarin'in uçuşundan beri yayılan ışık küresi"><br><sub><b>Işık küren</b>: Gagarin'in uçtuğu günün ışığı nereye vardı?</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/plak.jpg" alt="Voyager plağındaki pulsar haritası uzayda"><br><sub><b>Voyager'ın haritası</b>: plaktaki on dört pulsar</sub></td>
    <td><img src="docs/screenshots/gemi.jpg" alt="Işık hızına yakın bir gemiden görülen gök"><br><sub><b>Yıldız gemisi</b>: ışık hızına çok yakınken gök öne toplanır</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/hr.jpg" alt="74.717 yıldızdan kurulan Hertzsprung–Russell diyagramı"><br><sub><b>Yıldızlar diziliyor</b>: 74.717 gerçek yıldız</sub></td>
    <td><img src="docs/screenshots/dusus.jpg" alt="Sgr A*'ya düşerken görülen gölge ve gaz diski"><br><sub><b>Kara deliğe düşüş</b>: Sgr A*'nın diskinin üstünde</sub></td>
  </tr>
</table>

- **Takımyıldızlar uzayda**: 88 takımyıldızın çizgileri gerçek uzaklıklarına açılır. "Yandan bak" yıldızların birbirinden ne kadar uzak olduğunu gösterir; zaman çubuğu 200 bin yıl içinde şekillerin nasıl bozulduğunu. Listedeki bir yıldıza tıklayınca yanına gidilir.
- **Işık küren**: doğduğunuz günden beri yol alan ışığın ulaştığı yıldızlar ve gezegenler, sıradaki yıldıza kalan süreyle.
- **Voyager'ın haritası**: pulsarların atışları duyulur; haritanın yapıldığı tarih onlardan bulunur.
- **Yıldız gemisi**: 1 g ivmeyle gerçek yıldızlara yolculuk. Gök görelilikle büzülür ve renk değiştirir, geminin saati Dünya'nınkinden ayrılır.
- **Yıldızlar diziliyor** (`D`): yıldızlar uzaydaki yerlerinden kalkıp Hertzsprung–Russell diyagramını kurar; ardından beş küme, yaşın diyagramdan nasıl okunduğunu gösterir.
- **Kara deliğe düşüş** (`Q`): Sgr A*, Cygnus X-1 ve M87*'a, olay ufkunun içine kadar serbest düşüş. Her yönden gelen ışık Schwarzschild denklemiyle geriye izlenir.

## Yerel Grup

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/yerelgrup.jpg" alt="Yerel Grup galaksileri"><br><sub>Yerel Grup: yerler gerçek, galaksiler büyütülmüş</sub></td>
    <td width="50%"><img src="docs/screenshots/m31.jpg" alt="Andromeda galaksisi yakından"><br><sub>Andromeda (M31)</sub></td>
  </tr>
</table>

- **Üyeler**: 172 galaksi, sonradan bulunan cücelerle birlikte. Fotoğrafı olmayanlar ölçülen boyuna, basıklığına ve ışığına göre yıldız yıldız çizilir.
- **Yakından 3B**: fotoğraf, yaklaştıkça galaksinin ölçülmüş eğimiyle kurulan bir diske ya da küresel buluta dönüşür.
- **Büyütme**: uzaktan bakınca galaksiler büyütülür, kaç kat olduğu ekranda yazar; yaklaşınca gerçek boylarına iner.

![Andromeda ve Samanyolu birbirine yaklaşırken](docs/screenshots/gelecek.jpg)

**Andromeda ile gelecek**: iki galaksinin önündeki on milyar yıl. Çarpışıp çarpışmayacakları kesin değildir; her zar atışında ölçümlerin hata payı içinden başka bir gelecek çekilir ve yüz binlerce yıldız kütleçekimiyle hesaplanır.

**İlk ışık**: Büyük Patlama’dan 100 bin yıl sonraki parlak sisten ilk yıldızlara ve bugünkü kozmik ağa, tek bir zaman çizgisinde.

## Evren haritası

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/laniakea.jpg" alt="Laniakea üstkümesi ve galaksi akışları"><br><sub>Laniakea ve galaksi akışları</sub></td>
    <td width="50%"><img src="docs/screenshots/ag.jpg" alt="Kozmik ağ"><br><sub>Kozmik ağ: her nokta bir galaksi</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/evren.jpg" alt="Kozmik mikrodalga arka plan küresi"><br><sub>Gözlenebilir evrenin kenarı: mikrodalga arka plan</sub></td>
    <td><img src="docs/screenshots/dalgalar.jpg" alt="GW150914: birleşmek üzere olan iki kara delik"><br><sub>GW150914: ölçülen ilk kütleçekim dalgası</sub></td>
  </tr>
</table>

- **Galaksiler**: yakın evrende 2MRS'ten 44 bin, uzak ağda SDSS'ten 260 bin gerçek galaksi; dış kürede WMAP'in mikrodalga haritası.
- **Laniakea**: akış çizgileri galaksilerin nereye çekildiğini gösterir, vardıkları merkezin rengini taşır. Samanyolu'nun yolu beyazdır.
- **Katmanlar**: karanlık madde (`D`), akış (`A`), Laniakea'nın sınırı (`L`), sıcak gaz (`X`), boşluklar (`V`), galaksiler (`G`); sinematik ya da bilimsel görünüm (`B`).
- **3.799 galaksilik liste** (`C`): OpenNGC'den, hepsi gerçek yerinde. Fotoğrafı olmayanlar ölçülen boyundan, eğiminden ve türünden çizilir; kart bunu yazar.
- **340 hedef**: ünlü ve çarpışan galaksiler, süper kütleli kara delikler, kümeler, duvarlar, boşluklar ve en uzak ışıklar.
- **Kütleçekim dalgaları**: LIGO, Virgo ve KAGRA'nın ölçtüğü 350 birleşme; son saniyeleri izlenir, sesi duyulur.

## Dersler

Üst çizgideki **Dersler** düğmesindedir. On ders temelden karmaşığa gider. Her adımda kısa bir anlatım, sayıları yerine konmuş bir denklem ve bir soru vardır; öğrenci bir değeri değiştirip gerçek ölçümlere oturtur, sonra bulduğunu yayımlanan değerle karşılaştırır.

![Mermi Kümesi dersi: sıcak gaz ve karanlık madde ayrılırken](docs/screenshots/ders.jpg)

| | Ders | Konu |
|---|---|---|
| 1 | **Uzaklık merdiveni** | Paralakstan Sefelere, Andromeda'ya ve Hubble sabitine |
| 2 | **Işıktan okumak** | Güneş'in sıcaklığı, hidrojen çizgileri, yıldız türleri, 3C 273'ün kayması |
| 3 | **Bir yıldızın hayatı** | Orion'dan beyaz cüceye, süpernovaya ve kara deliğe |
| 4 | **Ötegezegen bulmak** | 51 Pegasi'nin sallanması ve HD 189733'ün kararması |
| 5 | **Kara deliği tartmak** | S2 yıldızının yörüngesinden Sgr A*'nın kütlesi |
| 6 | **M33'ün dönüşü** | Görünen maddenin yetmediği yer ve karanlık hale |
| 7 | **Mermi Kümesi çarpışması** | Kütlenin gazdan ayrılması ve karanlık maddenin sınırı |
| 8 | **Genişleyen evren** | 1.580 süpernovadan evrenin içeriği ve yaşı |
| 9 | **İlk ses dalgaları** | Donan ses halkası ve bir cetvel olarak kullanılması |
| 10 | **Kozmik ağ** | Pürüzlerin büyümesi ve ağın ölçülen büyüme hızı |

## Fizik oyun alanı

`P` ile açılır. Güneş Sistemi'ne yeni bir cisim koyar, sonucu fizikle izlersiniz.

![Oyun alanı: Güneş Sistemi'nden geçen bir yıldız yörüngeleri bozuyor](docs/screenshots/oyun-alani.jpg)

- **Cisimler**: kara delik, kuasar, pulsar, magnetar, beyaz, kahverengi ve kırmızı cüce, mavi dev, Wolf-Rayet yıldızı, gezegenler ve yıldızlararası kaya. Tıklayıp hız okunu sürükleyerek ya da sayı girerek yerleştirilir.
- **Simülasyon**: uyarlanabilir adımlı leapfrog çözücü. Bir cismin çekimi ve ışığı gezegenlere ışık hızıyla ulaşır.
- **Olaylar**: çarpışma, birleşme, Roche sınırında parçalanma, gelgitle uzama, sistemden fırlama.
- **Dünya paneli**: sıcaklık, X-ışını dozu, gelgit kuvveti ve atmosfer kaybı canlı hesaplanır.
- **14 hazır senaryo**: Mars'ın yanında bir kara delik, sistemden geçen bir yıldız, Güneş'in yok olması, 4 ışık yılı uzakta TON 618 ve diğerleri.

## Ölçme ve bilimsel veriler

Cisim kartlarının **Bilimsel** sekmesinde:

- **Ölçülen değerler**, hata payı ve makale bağlantısıyla. Hata payı bilinmiyorsa bu yazar.
- **Denklemler**, cismin kendi sayılarıyla: paralaks, Hubble yasası, Kepler, Stefan–Boltzmann, olay ufku.
- Her satırda **ölçüldü**, **hesaplandı** ya da **temsilî** etiketi.
- **Buradan ölç**: iki cismin arasındaki uzaklık, gökteki açı ve ışığın yol süresi.
- **Grafikte göster**: cismin Hertzsprung–Russell, Hubble ya da kütle–yarıçap diyagramındaki yeri.
- **Başka bir evrende**: H₀ ve Ωₘ değişince uzaklık nasıl değişir?
- **CSV indir**: kartın değerleri, kaynaklarıyla.

### Veriler nereden geliyor?

| Konu | Kaynak |
|---|---|
| Gezegen, uydu, küçük cisim ve uzay aracı yörüngeleri | NASA/JPL Horizons, JPL SBDB |
| Gezegen yüzeyleri | Solar System Scope, NASA, USGS |
| Yıldızlar | HYG v4.1 (Hipparcos), ESA Gaia DR3 |
| Ötegezegenler | NASA Exoplanet Archive ve makaleler |
| Bulutsu ve galaksi görüntüleri | NASA, ESA, CSA, ESO, NOIRLab, Pan-STARRS, DESI Legacy Surveys, DSS2 |
| Galaksiler ve evren haritası | 2MRS, SDSS, Cosmicflows-4, OpenNGC, Local Volume Database, WMAP |
| Kütleçekim dalgaları | LIGO, Virgo, KAGRA |
| Uydular ve uzay havası | CelesTrak, NOAA |

Bütün kaynaklar ve lisansları: [docs/CREDITS.md](docs/CREDITS.md).

## Kamera, paylaşma ve dil

- **Serbest kamera** (`M`): cismin çevresine bağlı kalmadan gezinme; `W` `A` `S` `D` ile uçuş.
- **Paylaşma**: her görünüm bağlantı olarak kopyalanır. Açan, aynı yeri aynı tarihte görür.
- **Fotoğraf** (`J`): arayüzsüz 2K ya da 4K görüntü.
- **Dil**: Türkçe ve İngilizce. Tarayıcıya göre seçilir, menüden değiştirilir; `?lang=tr` ya da `?lang=en` ile zorlanabilir.

## Kısayollar

Her görünümde `/` arama, `?` yardım, `M` serbest kamera, `Esc` geri.

<details>
<summary><b>Güneş Sistemi</b></summary>

| Tuş | İşlev |
|---|---|
| `←` `→` | Önceki, sonraki cisim |
| `Boşluk` | Zamanı durdur, başlat |
| `W` `A` `S` `D`, `R` `F` | Serbest uçuş (`Shift` ile hızlı) |
| `H` | Genel görünüm |
| `Y` `E` `K` | Yörüngeler, etiketler, kuşaklar |
| `G` `B` `U` | Galaktik hareket, yaşanabilir bölgeler, uzay araçları |
| `O` `I` `N` `V` `L` | Gök olayları, Dünya çevresi, asteroit yaklaşmaları, uzay havası, iç yapılar |
| `T` `Z` `X` `C` `Q` | Ünlü kareler, Dünya'nın geçmişi, Güneş'in ömrü, günbatımları, dalış |
| `J` | Fotoğraf |
| `P` | Fizik oyun alanı |

</details>

<details>
<summary><b>Samanyolu</b></summary>

| Tuş | İşlev |
|---|---|
| `K` | Ara |
| `H` | Genel görünüm |
| `Boşluk` | Zamanı durdur, başlat |
| `Y` `E` | Yörüngeler, etiketler |
| `L` `V` `N` | Sarmal kollar, büyük yapılar, komşu yıldızlar |
| `C` | Katalog cisimleri |
| `G` `B` | Güneş'in yolu, yaşanabilir bölgeler |
| `D` `Q` | Yıldızlar diziliyor, kara deliğe düşüş |
| `R` | Rastgele bir yıldıza git |

</details>

<details>
<summary><b>Evren haritası</b></summary>

| Tuş | İşlev |
|---|---|
| `1`–`4` | Yerel Grup, Laniakea, kozmik ağ, gözlenebilir evren |
| `D` `A` `L` `X` `V` `G` | Karanlık madde, akış, Laniakea, sıcak gaz, boşluklar, galaksiler |
| `C` | Galaksi listesi |
| `E` | Etiketler |
| `B` | Bilimsel görünüm |

</details>

<details>
<summary><b>Gökyüzü</b></summary>

| Tuş | İşlev |
|---|---|
| `T` | Sol liste |
| `L` | Ayar paneli |
| `P` | Projeksiyon |
| `C` `R` `N` `S` `E` | Takımyıldız çizgileri, çizimler, adlar, sınırlar, etiketler |
| `Z` `Q` `K` `M` `W` | Ufuk, ekvatoral, ekliptik, meridyen, galaktik ızgaralar |
| `X` `U` `Y` | Derin uzay, uydular, meteorlar |
| `A` `G` | Atmosfer, zemin |

</details>

## Geliştirme

### Teknoloji

- [Three.js](https://threejs.org/) (WebGL2), TypeScript ve [Vite](https://vitejs.dev/); 100'den fazla özel GLSL shader dosyası.
- [postprocessing](https://github.com/pmndrs/postprocessing) (parlama, ton eşleme, kenar yumuşatma) ve [GSAP](https://gsap.com/).
- Kilometreden gigaparseke hassasiyet için logaritmik derinlik tamponu, kayan orijin ve farklı birimlerde eşlenmiş kameralar.
- Fizik simülasyonu ve bulutsu modelleri Web Worker'larda çalışır.

### Klasörler

| Klasör | İçerik |
|---|---|
| `src/bodies`, `src/spacecraft` | Güneş Sistemi cisimleri ve uzay araçları |
| `src/surface` | Gökyüzü görünümü |
| `src/galaxy` | Samanyolu |
| `src/localgroup`, `src/universe` | Yerel Grup ve evren haritası |
| `src/playground`, `src/physics` | Oyun alanı ve fizik |
| `src/ui` | Arayüz, sahneler (`shows`) ve dersler (`lessons`) |
| `src/shaders` | GLSL kodu |
| `src/i18n` | Çeviri |
| `scripts` | Veri ve görüntü hazırlama betikleri |
| `tests` | Birim testleri ve arayüz envanteri |

### Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Tip kontrolü ve üretim derlemesi (`dist/`) |
| `npm run preview` | Derlenmiş sürümü yerelde sunar |
| `npm run typecheck` | Yalnız TypeScript kontrolü |
| `npm test` | Birim testleri |
| `npm run i18n:missing` | İngilizcesi eksik metinler |

<details>
<summary><b>Verileri yeniden üreten komutlar</b></summary>

Çalıştırmak için gereken her şey `public/` altında hazırdır; bunlar yalnız kaynakları yenilemek içindir. Ham dosyalar (`assets-src/`) depoda yoktur.

| Komut | Açıklama |
|---|---|
| `npm run data` | Yörünge ve fiziksel veriler (JPL) |
| `npm run orbits` | Uyduların, küçük cisimlerin ve ötegezegenlerin bugünkü yerleri |
| `npm run textures` | 4K gezegen dokuları |
| `npm run planets:fetch`, `npm run planets:build` | Uydu ve cüce gezegen haritaları |
| `npm run spacecraft`, `npm run spacecraft:models` | Uzay aracı yörüngeleri ve NASA modelleri |
| `npm run stars`, `npm run gaia` | Gökyüzünün yıldızları (HYG, Gaia DR3) |
| `npm run milkyway`, `npm run conart`, `npm run landscapes` | Gökyüzündeki Samanyolu, takımyıldız çizimleri, manzaralar |
| `npm run deepsky`, `npm run extragalactic`, `npm run context` | Bulutsu ve galaksi görüntüleri |
| `npm run hires` | 16K'ya kadar görüntüleri karolara böler |
| `npm run universe` | Evren haritası (2MRS, SDSS) |
| `node scripts/build-localgroup.mjs`, `node scripts/build-lvdb.mjs` | Yerel Grup görüntüleri ve cüceleri |
| `node scripts/build-galaxy-list.mjs` | Laniakea'nın galaksi listesi |

</details>

### Metin eklemek

Metinler kodda Türkçe yazılır ve `tx('…')` ile sarılır; İngilizceleri `src/i18n/en.json` sözlüğüne eklenir. `npm run i18n:missing` eksik kalanları listeler.

## Bilinen sınırlar

- **Canlı veriler** (uzay havası, güncel uydu yörüngeleri, teleskop ve gezici görüntüleri) internet ister. Hubble ve Webb'in canlı gözlemleri Vite sunucusunun aracılığıyla gelir; `dist/` klasörü yalın bir dosya sunucusuna konursa bu bölüm çalışmaz.
- **Bulutsu ve galaksilerin arka yüzleri** gözlenemez; modelden gelir.
- **Ötegezegenlerin yüzeyleri** temsilîdir.
- **Uydu ve roket gövdelerinin boyları** yaklaşıktır.
- **Uzak yıldızların uzaklığı** yüzde onlarca belirsiz olabilir; takımyıldızların 3B şekli de bundan etkilenir.

## Lisans ve kaynaklar

Telif hakkı © 2026 Abrahamexe. Tüm hakları saklıdır.

Kaynak kod yalnızca incelenmek üzere açıktır; bu bir açık kaynak lisansı değildir. Kod, tasarım ve depodaki diğer özgün çalışmalar yazılı izin olmadan kopyalanamaz, değiştirilemez, başka projelerde kullanılamaz veya dağıtılamaz. Ayrıntılar: [LICENSE](LICENSE).

Dokuların, görüntülerin ve bilimsel verilerin kaynakları kendi lisanslarıyla [docs/CREDITS.md](docs/CREDITS.md) dosyasındadır.
