# Yerel Grup: karanlık maddenin dinamik kanıtları

Tarih: 2026-11-26 · Durum: taslak (kullanıcı onayı bekleniyor)

## Niyet ve neden

Kullanıcı projeyi daha profesyonel ve astrofizik öğrencisine görsel kaynak olacak tarafa çekmek istiyor. Dört yön
seçildi (Yerel Grup haleleri, baryon döngüsü + TNG, Ly-α/WHIM, öğrenci araçları); bu belge ilk fazdır.

Hedef kitle ve kullanım: **galaksi dinamiği dersi**. Öğrenci Yerel Grup sahnesinden çıktığında **karanlık maddeyi
bir kanıt zinciri olarak** anlamış olmalı: hareket ölçülür → kütle hesaplanır → görünen kütleyle karşılaştırılır →
aradaki fark karanlık maddedir. Görsel kaliteden ödün verilmez (kullanıcı açıkça istedi).

Bugünkü durum: evren haritasında (src/universe/UniverseView.ts, Mpc birimi) Yerel Grup gerçek veriyle duruyor
(McConnachie 2012 konumları, 20 galaksi gerçek fotoğrafla, src/data/generated/localgroup.json). KM yoğunluk haritası
4 Mpc yumuşatmalı 128³; Samanyolu halesi (~0,3 Mpc) orada hiç görünmüyor. KM filmi motoru (src/ui/darkmatter/:
render/Stage.ts bloom/ACES/vinyet/grain, ParticleLayer, bake/format.ts DMB1, gate.ts ana motoru bekletme) hazır ve
Iris Xe'de ölçülmüş.

## Hedefler

- **G1 Ayrı Yerel Grup sahnesi.** Evren haritasından "Yerel Grup'a gir" ile uçuş + çözülme geçişiyle girilir
  (galaksi girişindeki gibi; asla otomatik değil). Sahne Stage motorunu kullanır, birim kpc.
- **G2 Bugün katmanı (gözlem).** Samanyolu, M31, M33, LMC KM haleleri hacimsel, yumuşak mavi (NFW, virial yarıçapı
  ince kabuk); uydu galaksiler gerçek konumlarında, mevcut fotoğraflarla; Sagittarius akıntısı Gaia üyeleriyle;
  Magellan Akıntısı. Her şey "gözlem" etiketli.
- **G3 Röntgen merceği.** İmleç altında daire: içinde yalnız KM (hale yoğunluğu), dışında normal görünüm. Klavye
  ile aç/kapa; dokunmatikte sürüklenebilir daire.
- **G4 Altı kanıt durağı.** Ortak akış: gözlem → denklem → öğrencinin kaydırıcıyla hesabı → "görünen kütle /
  gereken kütle" çubuğu → kaynak (makale + DOI/arXiv).
  1. **Zamanlama argümanı** (Kahn & Woltjer 1959; Li & White 2008). M31 ~110 km/s yaklaşıyor, ~770 kpc uzakta.
     Kaydırıcı: Yerel Grup kütlesi. Radyal Kepler yörüngesi Büyük Patlama'dan bugüne çizilir; bugünkü (r, v_r)
     ile uyuşan kütle bulunur (~4–5×10¹² M☉). Yıldız kütlesi toplamı karşılaştırılır.
  2. **Cüce küresel galaksiler.** Wolf+2010 tahmincisi M½ = 3σ²r½/G = 4σ²R_h/G (r½ = 3B yarı-ışık yarıçapı ≈ 4/3 R_h).
     Draco, Segue 1, Fornax vb. seçilir; M/L değerleri listelenir (Segue 1 binlerce). Bu duraktaki cüceler sahnede
     vurgulanır.
  3. **Kaçış hızı ve Leo I.** Leo I ~260 kpc'de, galaktosentrik ~200 km/s. Kaydırıcı: Samanyolu hale kütlesi;
     v_esc(r) eğrisi çizilir; Leo I'in bağlı kalması için alt sınır gösterilir.
  4. **Sagittarius akıntısı.** Kaydırıcı: Samanyolu hale kütlesi (isteğe bağlı: LMC kütlesi). Canlı "parçacık
     püskürtme" (particle-spray) modeli akıntıyı üretir; Gaia üyelerinin üstüne çizilir; oturan değer bulunur.
  5. **LMC izi ve dinamik sürtünme.** Zaman modunda (G5). Hale parçacıklardan oluştuğu için LMC'nin arkasında
     yoğunluk izi (Chandrasekhar izi) ve halenin toplu tepkisi oluşur. Conroy+2021 gözlemi (uzak halo yıldızlarında
     ölçülen fazlalık) karşılaştırılır.
  6. **M31'in geleceği.** Ölçüm hataları içinde birkaç yüz olası yörünge (Samanyolu, M31, M33, LMC nokta-kütle
     + dinamik sürtünme). Birleşme oranı sayaçta (Sawala+2025: 10 Gyr'de ~%50). Bu bir "kanıt" değil,
     belirsizlik dersi olarak sunulur.
- **G5 Zaman modu (simülasyon).** Sahnenin yerini alır, kaydırıcıyla oynatılır, "simülasyon" etiketli.
  Geçmiş −2 Gyr → bugün: LMC'nin düşüşü (önceden hesaplanmış N-cisim). Gelecek bugün → +10 Gyr: M31 vitrin
  simülasyonu (önceden hesaplanmış N-cisim) + canlı yörünge topluluğu.
- **G6 Küçük ölçek sorunları kartı.** Eksik uydular, too-big-to-fail, uydu düzlemi: gözlenen cüceler ile ΛCDM'in
  öngördüğü alt-hale sayısı/yoğunluğu yan yana; güncel durum (çözümler: geri besleme, sönük cüce keşifleri,
  tartışma sürüyor) dürüstçe yazılır.
- **G7 Ders entegrasyonu.** Mevcut "Kanıtlar" menüsüne "Yerel Grup" başlığı (6 durak); her durak doğrudan sahneyi o
  durakta açar. Alıştırmalar'a (src/ui/lab/content.ts EXERCISES) Yerel Grup soruları (sayısal kontrol, ipucu,
  çözüm). Denklemler laboratuvardaki gibi açık yazılır.
- **G8 Performans.** Iris Xe 1920×1080 medium: ≤ 16 ms/kare (KM filmiyle aynı ölçüm yöntemi, gerçek kare süresi).
  high/ultra kalite NVIDIA'da da test edilir (siyah ekran dersi: scratchpad gpu-probe yöntemi).

## Hedef dışı

- Faz-uzayı tabakası kostikleri (soğuk KM'nin katlanma kabukları). Yerel Grup'ta gözlenmedi; "gözlem" katmanında
  gerçek gibi durur ve yanıltır. İleride simülasyon görselleştirmesi olarak ayrı düşünülebilir.
- Ana evren haritasında (UniverseView) hale çizimi. Harita yalnızca giriş düğmesi ve geçiş alır.
- Baryon döngüsü / TNG, Ly-α / WHIM, öğrenci araçları (sonraki fazlar).
- Sesli anlatım, İngilizce çeviri.
- Yeni bilimsel iddia; her sayı yayımlanmış bir kaynağa dayanır.

## Karşı-hedefler (çalışsa bile başarısızlık sayılır)

- Gözlem ile simülasyon karışır: öğrenci neyin ölçüldüğünü, neyin modellendiğini ayırt edemez.
- "M31 4,5 Gyr'de kesin çarpışacak" gibi eskimiş kesinlik.
- KM'nin parladığı, ışık saçtığı izlenimi: hale mavisi "görünmeyen şeyin haritası" diye açıkça etiketlenir
  (mevcut konvansiyon: KM mavi, gaz pembe).
- Kaydırıcı değişince sonuç gecikmeli ya da donuk (canlı hesaplar < 50 ms, ana iş parçacığını kilitlemez).
- Görsel kalite KM filminin altında kalır.

## Kısıtlar

- Three.js + mevcut postprocessing; yeni ağır bağımlılık yok.
- Iris Xe hedefi; ön-hesaplanmış veri toplamı ≲ 30 MB (mevcut galaxy.bin 15 MB).
- Türkçe metin, mevcut E arayüz dili (ince çizgiler, gri/yuvarlak yok).
- Görsel/veri lisansları docs/CREDITS.md'ye girer.
- Testler: `npm test` (node --test, tests/**/*.test.ts).

## Yaklaşımlar

1. **Her şey evren haritasının içinde.** Kesintisiz yakınlaşma. Eksi: sahne Mpc ve milyonlarca nokta için ayarlı;
   kpc hacimsel hale/akıntı/bloom için ayrı ayar; harita zaten ağır, Iris Xe riski.
2. **Yerel Grup kendi sahnesinde (seçilen).** Stage motoru (bloom, ACES, vinyet, grain), ParticleLayer, DMB1
   formatı, mercek kodu yeniden kullanılır; kpc birim, hassasiyet sorunu yok. Eksi: giriş geçişi ayrı tasarlanır.
3. **Karma.** Haleler haritada, duraklar ayrı sahnede. Eksi: aynı haleyi iki motorda yazmak, görünüş ayrışır.

Kullanıcı 2'yi seçti: kaliteden ödün vermemenin en kısa yolu, kanıtlanmış motor, ağır haritaya dokunmuyor.

## Kullanıcının kararları

- Canlı keşif (film ya da laboratuvar değil); öğrenci kendisi gezer.
- Ayrı Yerel Grup sahnesi (yaklaşım 2).
- Amaç: galaksi dinamiği dersi, KM kanıtı. Altı durak yukarıdaki haliyle onaylandı.
- Bugün (gözlem) / zaman modu (simülasyon) ayrımı.
- Görsel kaliteden ödün yok.

## Hesaplama ayrımı

- **Canlı (tarayıcı, worker gerekirse):** zamanlama argümanı (radyal Kepler, parametrik çözüm), Wolf tahmincisi,
  v_esc(r) (NFW + disk + şişkinlik), Sagittarius particle-spray (Samanyolu potansiyelinde progenitor yörüngesi +
  Lagrange noktalarından püskürtme, birkaç bin parçacık), M31 yörünge topluluğu (birkaç yüz örnek, Monte Carlo
  ölçüm hataları, Chandrasekhar sürtünmesi yaklaşımı).
- **Önceden hesaplanmış (çevrimdışı, `npm run bake:lg`):** LMC düşüşü (canlı Samanyolu halesi N-cisim + LMC
  halesi, −2 Gyr → bugün); M31 vitrin (iki hale + yıldız diskleri, bugün → +10 Gyr, topluluğun medyan
  yörüngesine yakın bir örnek). DMB1 formatı genişletilerek (kind kanalı: KM / yıldız / LMC).
- Saf fizik modülleri (src/localgroup/physics/*) DOM/three içermez ve birim testlidir (zamanlama kütlesi literatürle,
  Wolf kütlesi yayımlanmış değerlerle, v_esc, yörünge enerjisi korunumu).

## Veri

- McConnachie 2012 (VizieR J/AJ/144/4) tam tablo: σ_*, R_h, M_V, v_h (bugünkü localgroup.tsv bu sütunları
  içermiyor; build script genişletilir). Güncellemeler varsa (Simon 2019 cüce derlemesi) tercih edilir.
- Hale kütleleri ve profilleri: Samanyolu (Cautun+2020 ya da benzeri), M31, M33, LMC (Erkal+2019). Builder kesin
  kaynakları seçer ve her sayının kaynağını config'e yazar.
- M31 uzaklık/hız/öz hareket: van der Marel+2019 / Salomon+2021; topluluk ayarları Sawala+2025'e göre.
- Sagittarius üyeleri: Gaia tabanlı yayımlanmış katalog (ör. Vasiliev & Belokurov 2021 ya da Antoja+2020).
- Magellan Akıntısı: Nidever+2010 ya da HI4PI tabanlı yayımlanmış iz/kolon yoğunluğu.
- LMC izi gözlemi: Conroy+2021; sayısal harita erişilebilirse üst üste konur, değilse yalnız kaynakla anlatılır.

## Görsel dil

- KM haleleri: ışın yürütmeli hacimsel NFW yoğunluğu (yoğunluk ∝ ∫ρ dl, logaritmik eşleme), soğuk mavi, ince
  virial kabuğu (fresnel benzeri kenar). Röntgen merceği içinde opaklık artar, galaksiler söner.
- Galaksiler: mevcut gerçek fotoğraf dörtgenleri (localgroup.webp), Samanyolu mevcut DISC_IMAGE.
- Akıntılar: ince ışık izi parçacıkları (ParticleLayer), gözlenen üyeler küçük parlak noktalar; model ile gözlem
  ayrı renk tonu.
- Zaman modu: KM parçacıkları mavi, yıldızlar beyaz-altın; LMC izi yoğunluk kontrastıyla (δρ/ρ) vurgulanır.
- Durak paneli sağda (E dili), grafikler src/ui/lab/plot.ts ile; denklemler düz metin + üst/alt simge.

## Builder'a kalanlar

- Giriş geçişinin ayrıntısı (uçuş süresi, çözülme), kamera sınırları ve durak kamera pozları.
- N-cisim bake parametreleri (parçacık sayısı, adım, yumuşatma) — Iris Xe çizim bütçesi ve ≲ 30 MB içinde.
- Röntgen merceğinin dokunmatik davranışı.
- Kesin literatür değerleri ve hata payları (her biri kaynaklı).
- Alıştırma soru metinleri.

## Okuyucu kontrolünde verilen kararlar (Claude'un kararları, kullanıcı kontrol etsin)

- Faz-uzayı kostikleri kapsam dışı (gözlenmedi, yanıltıcı olur).
- Evren haritası yalnız giriş düğmesi alır; hale haritada çizilmez.
- Durak sırası: zamanlama → cüceler → Leo I → Sagittarius → LMC izi → M31 geleceği (kolaydan zora, en sonda
  belirsizlik).
- LMC izi ve M31 vitrini önceden hesaplanır; topluluk canlıdır.
- Kaynak dosyalar src/localgroup/ altında; komut `npm run bake:lg`.
