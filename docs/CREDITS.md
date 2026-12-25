# Kaynaklar ve Lisanslar

Bu projede kullanılan tüm dış dokular, veriler ve kod parçaları burada listelenir.

## Dokular

| Dosya | Kaynak | Lisans | Not |
|---|---|---|---|
| `public/textures/stars/2k_stars_milky_way.jpg` (2048×1024, 246 KB) | [Solar System Scope](https://www.solarsystemscope.com/textures/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Samanyolu panoraması, galaktik koordinatlarda. İlk yüklemede kullanılır. |
| `public/textures/stars/8k_stars_milky_way.jpg` (8192×4096, 1.9 MB) | [Solar System Scope](https://www.solarsystemscope.com/textures/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Aynı panoramanın yüksek çözünürlüğü; arka planda yüklenip değiştirilir. |
| `public/textures/mercury/2k_mercury.jpg` (853 KB) | Solar System Scope | CC BY 4.0 | Merkür yüzeyi; kabartma bu dokunun parlaklığından türetilir. |
| `public/textures/{mercury,mars,jupiter,saturn}/4k_*.jpg` | Solar System Scope 8K kaynaklarından 4K'ya küçültüldü (`scripts/prepare-textures.mjs`) | CC BY 4.0 | Yakın planda yüklenir, uzaklaşınca bellekten atılır. 8K kaynaklar `assets-src/` altında. |
| `public/textures/venus/4k_venus_atmosphere.jpg` | Solar System Scope | CC BY 4.0 | Venüs bulut tepesi, yakın plan. |
| `public/textures/venus/2k_venus_atmosphere.jpg` (224 KB) | Solar System Scope | CC BY 4.0 | Venüs bulut tepesi. |
| `public/textures/earth/2k_earth_{daymap,nightmap,clouds}.jpg` (1,6 MB) | Solar System Scope | CC BY 4.0 | Dünya gündüz, gece ışıkları, bulutlar. |
| `public/textures/earth/2k_earth_normal_map.png`, `2k_earth_specular_map.jpg` | Solar System Scope (TIFF → PNG/JPG dönüştürüldü) | CC BY 4.0 | Normal harita ve okyanus maskesi. |
| `public/textures/earth/4k_*` (6,3 MB) | Solar System Scope 8K kaynaklarından 4K'ya küçültüldü (`scripts/prepare-textures.mjs`) | CC BY 4.0 | Yakın planda yüklenir. 8K kaynaklar `assets-src/` altında. |
| `public/textures/mars/2k_mars.jpg` (733 KB) | Solar System Scope | CC BY 4.0 | |
| `public/textures/jupiter/2k_jupiter.jpg` (487 KB) | Solar System Scope | CC BY 4.0 | |
| `public/textures/saturn/2k_saturn.jpg`, `8k_saturn_ring_alpha.png` | Solar System Scope | CC BY 4.0 | Halka dokusunun yarıçap aralığı (70 800–140 830 km) dokudaki Cassini/Encke boşluklarına göre hesaplandı. |
| `public/textures/uranus/2k_uranus.jpg`, `public/textures/neptune/2k_neptune.jpg` | Solar System Scope | CC BY 4.0 | |
| `public/textures/moon/2k_moon.jpg` (1 MB), `4k_moon.jpg` (2,6 MB, 8K kaynaktan küçültüldü) | Solar System Scope | CC BY 4.0 | Ay yüzeyi; 4K yakın planda yüklenir, uzaklaşınca bellekten atılır. |
| `public/textures/earth/8k_earth_{daymap,nightmap,clouds}.webp`, `moon/8k_moon.webp`, `mars/8k_mars.webp`, `mercury/8k_mercury.webp` | Solar System Scope 8K haritaları, Wikimedia Commons'taki kopyalarından (`npm run planets:fetch`, `npm run planets:build`) | CC BY 4.0 | WebP'ye çevrildi; yalnızca Yüksek ve Ultra kalitede, cisme çok yaklaşınca yüklenir. |
| `public/textures/moons/*_{low,4k}.webp` (Io, Europa, Ganymede, Callisto, Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Iapetus, Phoebe, Triton, Plüton, Charon, Phobos, Deimos) | [USGS Astrogeology](https://astrogeology.usgs.gov/) küresel mozaikleri (Galileo, Voyager, Cassini, New Horizons, Viking); renkli haritası bulunanlar Wikimedia Commons'taki NASA/JPL haritalarından: Enceladus, Dione | Kamu malı (NASA/USGS) | Siyah beyaz mozaikler ölçülen ortalama renge göre renklendirildi (tahmin). Hiçbir aracın görmediği bölgeler çevrelerinden ve karşı enlemin dokusundan tahminle dolduruldu; bilgi kartında yazar. |

> Atıf: "Textures by Solar System Scope (solarsystemscope.com), CC BY 4.0". Uygulamada sağ üstteki menünün kaynaklar metninde de gösterilir.

Haritası olmayan uydular, cüce gezegenler, asteroitler ve kuyruklu yıldız çekirdekleri **prosedüreldir**: şekilleri ve ortalama renkleri ölçümlere dayanır, yüzey ayrıntısı değildir (Solar System Scope'un cüce gezegen dokuları 'fictional' olarak işaretli olduğu için kullanılmadı).

Yakın plandaki ince yüzey ayrıntısı, kutup ışıkları, Satürn halkasındaki buz parçaları, Satürn'ün kuzey kutbundaki altıgen ve kuyruklu yıldızların gaz örtüsü ile kuyrukları da **prosedüreldir**; buz parçaları ve kutup ışıkları gerçekte olduğundan büyük çizilir.

Uranüs ve Neptün halkaları, Neptün fırtınaları ve gaz devlerindeki akış/türbülans **prosedüreldir**.

Güneş yüzeyi, korona, fışkırmalar, nebula tonu ve parçacık yıldızları **prosedüreldir**; dış doku kullanmaz.

## Bilimsel veriler

| Değer | Kaynak |
|---|---|
| Güneş yarıçapı (695 700 km), kütle, sidereal dönme süresi (25,38 gün), ekliptiğe eğiklik (7,25°), efektif sıcaklık (5772 K) | NASA GSFC, *Sun Fact Sheet* — nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html |
| Güneş kuzey kutbu (α₀ = 286,13°, δ₀ = 63,87°) ve ana meridyen (W = 84,176° + 14,1844°·d) | Archinal ve ark. 2018, *Celest. Mech. Dyn. Astr.* 130:22 (IAU WGCCRE 2015 raporu) |
| Diferansiyel dönme katsayıları (A = 14,713, B = −2,396, C = −1,787 °/gün) | Snodgrass & Ulrich 1990, *ApJ* 351, 309 |
| Astronomik birim (149 597 870,7 km) | IAU 2012 Karar B2 |
| Işık hızı (299 792,458 km/s) | SI tanımı |
| Ekliptik eğikliği J2000 (84381,406″) | IAU 2006 presesyon modeli (Capitaine ve ark. 2003) |
| Ekvatoral → galaktik dönüşüm matrisi | ESA 1997, *The Hipparcos and Tycho Catalogues*, Cilt 1, §1.5.3 |
| Gezegen yörünge elemanları (a, e, I, L, ϖ, Ω ve yüzyıllık değişimleri) | JPL SSD, *Keplerian Elements for Approximate Positions of the Major Planets* (E. M. Standish), Tablo 1 (1800–2050): çizilen elipsin biçimi |
| Gezegenlerin ve Ay'ın o andaki yeri | [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT): VSOP87 ve ELP; JPL Horizons'la karşılaştırıldı |
| Uyduların ve küçük cisimlerin o andaki yeri (`src/data/generated/orbits.json`) | JPL Horizons (`scripts/fetch-ephemeris.mjs`, `scripts/build-orbits.mjs`). Uydular 1990–2050 konumlarına oturtuldu: büyüklerde 0,1°'nin altında, en kötüsü Dimorphos (~3°). Asteroit ve kuyruklu yıldızlarda iki yılda bir yörünge öğesi. Dactyl, Hiʻiaka ve Namaka'nın yörüngedeki yeri bilinmiyor, temsilî |
| Ötegezegenlerin yörüngedeki yeri (`src/data/generated/exo-phases.json`) | NASA Exoplanet Archive, `ps` tablosu: geçiş ya da enberi zamanları (`scripts/build-exo-phases.mjs`). Zamanı ölçülmemiş olanlar temsilî |
| Gezegen kutup yönleri ve ana meridyenleri (α₀, δ₀, W) | IAU WGCCRE (Archinal ve ark. 2011, 2018); periyodik terimler dahil edilmedi (Neptün'de ~0,5° fark) |
| Ekvator/kutup yarıçapları, eksen eğiklikleri | NASA GSFC *Planetary Fact Sheet* |
| Dünya atmosferi Rayleigh/Mie katsayıları ve ölçek yükseklikleri | Bruneton & Neyret 2008, *Precomputed Atmospheric Scattering* (deniz seviyesi değerleri) |
| Uranüs ve Neptün halka yarıçapları | NASA GSFC *Uranian / Neptunian Rings Fact Sheet* |
| Bilgi panelindeki gezegen, Ay, Plüton ve Güneş sayıları (kütle, çap, yerçekimi, sıcaklık, gün uzunluğu, uydu sayısı…) | NASA GSFC *Planetary Fact Sheet* ve *Sun Fact Sheet*, 2026-10-05'te çekildi (`src/data/generated/facts.json`) |
| Uydu yörünge elemanları (a, e, ω, M, i, Ω, P, apsis/düğüm presesyon süreleri, Laplace düzlemi kutupları) | JPL SSD *Planetary Satellite Mean Elements* (ssd.jpl.nasa.gov/sats/elem) |
| Uydu ortalama yarıçapları ve GM değerleri (kütle = GM/G, yüzey çekimi = GM/R²) | JPL SSD *Planetary Satellite Physical Parameters*; G için CODATA 2018 |
| Cüce gezegen ve Halley yörünge elemanları, Ceres boyutları, dönme süreleri | JPL *Small-Body Database* API (ssd-api.jpl.nasa.gov/sbdb.api) |
| Halley son ve sonraki günberi tarihleri (9 Şubat 1986, 28 Temmuz 2061) | NASA / JPL Horizons. |
| Ceres ve Plüton kutup yönleri / ana meridyenleri | Archinal ve ark. 2018 (IAU WGCCRE) |
| Plüton yarıçapı (1188,3 km) | Nimmo ve ark. 2017, *Icarus* 287 (New Horizons) |
| Asteroit, cüce gezegen adayı, kuyruklu yıldız ve yıldızlararası cisim yörüngeleri ('Oumuamua, 2I/Borisov, 3I/ATLAS hiperbolik) | JPL *Small-Body Database* API; boyut ve dönmeler SBDB ile `src/data/asteroids.json`, `dwarf-planets.json`, `comets.json` içindeki `_sources` alanlarında adı geçen yayınlar |
| Apophis'in 13 Nisan 2029 Dünya geçişi | JPL Horizons (`scripts/fetch-apophis.mjs`): geçişten önce ve sonra oskülasyon elemanları, ±6 gün Dünya merkezli konumlar; en yakın geçiş Dünya merkezinden 38.042 km |
| Gök olaylarının zamanları | [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT) ile hesaplanır; yayımlanmış tarihlerle sınandı |
| Asteroit yaklaşmaları (`public/data/asteroids.json`) | JPL yakın yaklaşma tablosu (ssd-api.jpl.nasa.gov/cad.api) ve JPL Horizons (`scripts/fetch-asteroids.mjs`). Çapı ölçülmemiş olanların boyu parlaklıktan kestirilir |
| Uydular ve enkaz | ABD Uzay Kuvvetleri kataloğu: [CelesTrak](https://celestrak.org) ve onun açık kopyası [tle.ivanstanojevic.me](https://tle.ivanstanojevic.me) (`scripts/fetch-earthsats.mjs`) |
| Kp dizini ve kutup ışığı kuşağı (OVATION modeli) | [NOAA Uzay Hava Durumu Tahmin Merkezi](https://www.swpc.noaa.gov), tarayıcıda canlı |
| Hyperion, Phoebe, Proteus yörüngeleri ve yarıçapları | JPL SSD uydu tabloları; şekiller Thomas ve ark. 2007, Castillo-Rogez ve ark. 2012, Karkoschka 2003 |
| Haumea üç eksenli boyutları ve halkası | Ortiz ve ark. 2017, *Nature* 550, 219 |
| Makemake çapı | Ortiz ve ark. 2012, *Nature* 491, 566 |
| Eris çapı | Sicardy ve ark. 2011, *Nature* 478, 493 |
| Phobos, Deimos üç eksenli boyutları | Thomas 1989, *Icarus* 77 |
| Amalthea üç eksenli boyutları | Thomas ve ark. 1998, *Icarus* 135 |
| Nereid dönme süresi (11,594 sa) | Kiss ve ark. 2016, *MNRAS* 457 (Kepler K2) |
| Asteroit kuşağındaki Kirkwood boşlukları (3:1, 5:2, 7:3, 2:1) | Jüpiter ile ortalama hareket rezonansları; kuşaktaki tek tek kayaların yörüngeleri istatistiksel olarak üretilmiştir (gerçek asteroit kataloğu değildir) |
| Diğer gezegenlerin atmosfer renkleri, akış profilleri | Görsel yaklaşım (bilimsel veri olarak gösterilmez) |
| Yıldız parlaklık dağılımı ve sıcaklık karışımı | Görsel yaklaşım (bilimsel veri olarak gösterilmez) |

## İç yapılar (src/config/interiors.ts)

Katmanların renkleri temsilîdir; kalınlıklar aşağıdaki çalışmalardandır, aralık verilenlerde çizilen değer kartta yazar.

| Cisim | Kaynak |
|---|---|
| Merkür | Hauck ve ark. 2013 (JGR); Sori 2018 (EPSL); Genova ve ark. 2019 (GRL) |
| Venüs | James ve ark. 2013 (JGR); Margot ve ark. 2021 (Nature Astronomy) |
| Dünya | PREM, Dziewonski & Anderson 1981; Anzellini ve ark. 2013 (Science) |
| Mars | Kim ve ark. 2023 (GRL); Khan ve ark. 2023, Samuel ve ark. 2023, Bi ve ark. 2025 (Nature) |
| Jüpiter | Wahl ve ark. 2017 (GRL); Militzer ve ark. 2022 (PSJ); French ve ark. 2012 (ApJS) |
| Satürn | Mankovich & Fuller 2021 (Nature Astronomy) |
| Uranüs, Neptün | Podolak ve ark. 1995 (PSS); Nettelmann ve ark. 2013 (PSS); Helled ve ark. 2020 (SSR) |
| Ay | Wieczorek ve ark. 2013 (Science); Weber ve ark. 2011 (Science) |
| Europa | Anderson ve ark. 1998 (Science); Juno MWR 2025 (Nature Astronomy) |
| Ganymede | Vance ve ark. 2014 (PSS); Kimura ve ark. 2019 (GALA/JUICE) |
| Enceladus | Thomas ve ark. 2016 (Icarus); Beuthe ve ark. 2016 (GRL) |

## Ay ve Mars yüzeyi (scripts/fetch-worlds.mjs, build-worlds.mjs)

| Ne | Kaynak |
|---|---|
| Ay: iniş yerlerinin yüksekliği ve yer dokusu | LROC NAC stereo modelleri ve ortofotoları (NASA/GSFC/Arizona State Üniversitesi) |
| Ay: uzak arazi | LOLA lazer altimetresi (NASA/GSFC, USGS) |
| Mars: Jezero ve Gale | HiRISE stereo modelleri ve ortofotoları (NASA/JPL/Arizona Üniversitesi, USGS) |
| Mars: uzak arazi | HRSC–MOLA birleşimi (ESA/DLR/FU Berlin, NASA/GSFC, USGS) |
| Apollo iniş yerleri | Wagner ve ark. 2017 (LROC) |

## Üç dalga boyunda bulutsular (scripts/build-bands.mjs)

| Bulutsu | Görünür ışık | Kızılötesi | X-ışını |
|---|---|---|---|
| Yengeç | NASA/STScI (Hubble) | NASA/JPL-Caltech (Spitzer) | NASA/CXC/SAO (Chandra) |
| Cassiopeia A | NASA/ESA/STScI (Hubble) | NASA/ESA/CSA/STScI/Milisavljevic ve ark. (Webb), NASA/JPL-Caltech (Spitzer) | NASA/CXC/SAO |
| Tarantula | NASA/STScI (Hubble) | NASA/JPL/PSU/L. Townsley ve ark. (Spitzer) | NASA/CXC/PSU/L. Townsley ve ark. |
| Yaratılış Sütunları | NASA, ESA/Hubble ve Hubble Heritage Ekibi ([heic1501a](https://esahubble.org/images/heic1501a/)), Webb karesine yıldızlarından oturtuldu | NASA/ESA/CSA/STScI (Webb) | NASA/CXC/SAO |

## Kod

| Parça | Kaynak | Lisans |
|---|---|---|
| 3B/4B simplex gürültü (`src/shaders/common/noise.glsl`) | Ian McEwan, Stefan Gustavson — Ashima Arts, [webgl-noise](https://github.com/ashima/webgl-noise) | MIT |
| `hash33` "Hash without Sine" | David Hoskins, [Shadertoy 4djSRW](https://www.shadertoy.com/view/4djSRW) | MIT |
| Kara cisim renk yaklaşımı (`src/utils/color.ts`) | Tanner Helland, Mitchell Charity'nin tablosuna uyum | Algoritma açıklaması, serbest kullanım |
| Mulberry32 PRNG (`src/utils/random.ts`) | Tommy Ettinger | Kamu malı |

## Kütüphaneler

| Paket | Lisans |
|---|---|
| [three.js](https://threejs.org) | MIT |
| [postprocessing](https://github.com/pmndrs/postprocessing) (pmndrs) | Zlib |
| [GSAP](https://gsap.com) | GSAP Standard License (ücretsiz, ticari kullanım dahil) |
| [lil-gui](https://lil-gui.georgealways.com) (yalnızca geliştirme) | MIT |
| [Vite](https://vitejs.dev), [TypeScript](https://www.typescriptlang.org) | MIT, Apache-2.0 |
| [sharp](https://sharp.pixelplumbing.com) (yalnızca doku hazırlama scripti) | Apache-2.0 |
| [Barlow, Barlow Condensed](https://github.com/jpt/barlow) (Jeremy Tribby), `@fontsource` ile | SIL Open Font License 1.1 |
| [IBM Plex Mono](https://github.com/IBM/plex), `@fontsource` ile | SIL Open Font License 1.1 |
| [Phosphor Icons](https://phosphoricons.com) (`@phosphor-icons/core`) | MIT |
| [Astronomy Engine](https://github.com/cosinekitty/astronomy) (Don Cross) — Gökyüzü görünümünde Güneş, Ay, gezegen konumları, presesyon, nütasyon, tutulma arama | MIT |

## Gökyüzü görünümü (src/surface, scripts/build-stars.mjs)

| Ne | Kaynak | Lisans |
|---|---|---|
| Yıldız kataloğu (V ≤ 8, 41 487 yıldız): konum, parlaklık, B−V, öz hareket, adlar | [HYG Database v4.1](https://github.com/astronexus/HYG-Database) (David Nash; Hipparcos, Yale Bright Star, Gliese) | CC BY-SA 4.0 — türetilmiş `public/data/stars/stars.bin`, `stars.json` aynı lisansla paylaşılır |
| Samanyolu (gökyüzü görünümü) | [ESO/S. Brunier, "The Milky Way panorama" (eso0932a)](https://www.eso.org/public/images/eso0932a/); yıldızları medyan süzgeçle silinip 4096×2048'e küçültüldü (scripts/build-milkyway.mjs) | CC BY 4.0 |
| Takımyıldız çizgileri, IAU sınırları (Delporte 1930, J2000), adlar (Türkçe dahil) | [d3-celestial](https://github.com/ofrohn/d3-celestial) (Olaf Frohn) | BSD-3-Clause |
| Takımyıldız figürleri (85 çizim) ve her birinin üç çapa yıldızı | [Stellarium](https://github.com/Stellarium/stellarium) "modern" gök kültürü: çizimler Johan Meuris; gri tonlu JPEG'e çevrildi (scripts/build-conart.mjs) | Çizimler: Free Art License 1.3; index.json: CC BY-SA 4.0 |
| Sönük yıldızlar (G 8,2–11,5, ~1,9 milyon) ve paralaksları | [ESA Gaia DR3](https://www.cosmos.esa.int/web/gaia/dr3) (Gaia Collaboration 2023), Gaia arşivi TAP (scripts/build-gaia-stars.mjs); G, BP−RP → V, B−V: Riello vd. 2021 | CC BY-SA 3.0 IGO — türetilmiş `gaia-a.bin`, `gaia-b.bin` aynı lisansla |
| Manzaralar: Ağaçlı yayla, Orman, Dağ eteği, Yüksek plato, Göl kıyısı | [Poly Haven](https://polyhaven.com/hdris) HDRI'ları `immenstadter_horn`, `forest_slope`, `alps_field`, `drakensberg_solitary_mountain`, `lakeside` (8K); gökyüzü kesildi (scripts/build-landscapes.mjs) | CC0 |
| Uydu yörünge öğeleri (en parlak uydular, uzay istasyonları) | [CelesTrak](https://celestrak.org) GP verisi, tarayıcıda 6 saatte bir | Kamuya açık |
| Meteor yağmurları: radyant, zirve, ZHR, hız, ana gök cismi | IAU Meteor Data Center; etkinlik profili Jenniskens 1994 | — |
| Stereografik ve balıkgözü projeksiyonu | Stellarium'daki gibi (tasarım), kendi uygulamamız | — |
| Atmosfer saçılması | Nishita vd. 1993 tek saçılma modeli; Rayleigh/Mie/ozon katsayıları Bruneton & Neyret 2008 | — |
| Kırılma, hava kütlesi | Saemundsson 1986; Kasten & Young 1989 | — |
| B−V → sıcaklık | Ballesteros 2012 | — |
| Işık kirliliği ölçeği | Bortle 2001 (Sky & Telescope) | — |

## Galaksi görünümü

| Ne | Kaynak | Lisans |
|---|---|---|
| Samanyolu yukarıdan görünüm (`public/textures/galaxy/`, 5600 px kaynaktan 4K/2K) | NASA/JPL-Caltech/ESO/R. Hurt, sanatçı çizimi, Spitzer kızılötesi taramalarına dayalı ([eso1339g](https://www.eso.org/public/images/eso1339g/), [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Artist%E2%80%99s_impression_of_the_Milky_Way.jpg)) | Kamu malı |
| Güneş–merkez uzaklığı R0 = 8178 pc | GRAVITY Collaboration 2019, A&A 625, L10 | — |
| Güneş'in düzlem üstü yüksekliği 20,8 pc | Bennett & Bovy 2019, MNRAS 482, 1417 | — |
| Güneş'in galaktik hızı (U, V, W) + Θ0 | Schönrich, Binney & Dehnen 2010; Reid ve ark. 2019 | — |
| Macellan Bulutları ve Yay Cüce Gökadası uzaklıkları | Pietrzyński ve ark. 2019; Graczyk ve ark. 2020; Vasiliev & Belokurov 2020 | — |
| Yakın yıldız konum ve uzaklıkları | Hipparcos / Gaia DR3 | — |
| Yaşanabilir bölge sınırları (sera kaçağı, en büyük sera, erken Venüs, erken Mars) | Kopparapu ve ark. 2013, ApJ 765, 131; 2014, ApJL 787, L29 | — |
| Galaktik çubuk/şişkinlik boyutu ve açısı | Wegg & Gerhard 2013; Bland-Hawthorn & Gerhard 2016 | — |
| Küresel küme sayısı ve dağılımı | Harris 1996 (2010 sürümü) | — |
| Uzak gökada arka planı | Prosedürel (gerçek bir katalog değil, temsili) | — |
| Derin uzay görselleri (`public/textures/deepsky/*_4k.jpg`, `*_1k.jpg`; `scripts/fetch-deepsky.mjs`) | NASA, ESA, CSA, STScI — Hubble ve Webb yayınları, Wikimedia Commons: Yengeç (J. Hester, A. Loll), Orion (M. Robberto, Hubble Orion Treasury), Yaratılış Sütunları (Webb NIRCam), Halka ve Güney Halka (Webb), Kozmik Uçurumlar (Webb), Sarmal (C.R. O'Dell), Kedi Gözü (J.P. Harrington, K.J. Borkowski), Kelebek (Hubble SM4 ERO), Atbaşı (Hubble Heritage), Cassiopeia A (Webb MIRI, D. Milisavljevic), Eta Karina (J. Morse), Westerlund 2 (Hubble Heritage, A. Nota), Lagün (NASA/ESA/STScI), Trifid (J. DePasquale), Kuğu İlmeği (NASA/JPL-Caltech, GALEX) | Kamu malı |
| Derin uzay görselleri, 2026-11 eklemeleri (`public/textures/deepsky/`, `scripts/fetch-deepsky.mjs`; 16K karolar `scripts/build-hires.mjs`) — Wikimedia Commons | Kabarcık NGC 7635 (NASA, ESA, Hubble Heritage Team), Eskimo NGC 2392 (NASA, ESA, A. Fruchter, ERO Team), Kum Saati MyCn 18 (R. Sahai, J. Trauger, WFPC2 Science Team, NASA; altyazı paneli kırpıldı), Tycho SN 1572 (NASA/CXC/Rutgers/J. Warren & J. Hughes), Kepler SN 1604 (NASA/CXC/NCSU/S. Reynolds ve ark.) | Kamu malı |
| Rozet NGC 2237 (`rosette`) | CTIO/NOIRLab/DOE/NSF/AURA, DECam (noirlab2424a) | CC BY 4.0 |
| Hilal NGC 6888 (`crescent`) | T.A. Rector (NRAO/AUI/NSF ve NOIRLab/NSF/AURA) | CC BY 4.0 |
| Halter M27 (`dumbbell`) | Bill Schoening/NOIRLab/NSF/AURA | CC BY 4.0 |
| Kalp IC 1805 (`heart`) | J. Pedro Bento | CC BY 4.0 |
| Kuzey Amerika ve Pelikan NGC 7000 (`northamerica`) | KPNO/NOIRLab/NSF/AURA/Adam Block | CC BY 4.0 |
| Galaksi dışı görseller (`public/textures/extragalactic/*_4k.jpg`, `*_1k.jpg`; `scripts/fetch-extragalactic.mjs`) — Wikimedia Commons | NASA, ESA, CSA, STScI ve Hubble Heritage Team (STScI/AURA): Girdap M51, Sombrero M104, M87 jeti, NGC 1300, Antenler, Puro M82, Hoag Nesnesi, Araba Tekerleği (Webb), Stephan Beşlisi (Webb), Webb'in İlk Derin Alanı (SMACS 0723) | Kamu malı |
| Galaksi dışı görseller — ESA/Hubble (doğrudan esahubble.org) | ESA/Hubble & NASA: İribaş Galaksisi (heic0206a), Fareler (heic0206b), Arp 220 (heic0810bf), Pandora Kümesi / Abell 2744 (heic1401a, Frontier Fields), Abell 370 (heic1711a), Kozmik At Nalı (potw1151a) | CC BY 4.0 |
| Bulutsu görselleri — ESA/Hubble (doğrudan esahubble.org, `scripts/fetch-deepsky.mjs`) | ESA/Hubble & NASA: Bumerang Bulutsusu (heic0301a), Kırmızı Dikdörtgen (potw1007a), Yumurta Bulutsusu (heic2604a), SN 1987A (heic1704a) | CC BY 4.0 |
| Fırıldak M101 (`m101`) | ESA & NASA; K.D. Kuntz, F. Bresolin, J. Trauger, J. Mould, Y.-H. Chu; CFHT/NOAO | CC BY 4.0 |
| Erboğa A (`cena`, eso0903a) | ESO/WFI (optik); MPIfR/ESO/APEX/A. Weiss ve ark. (milimetre altı); NASA/CXC/CfA/R. Kraft ve ark. (X ışını) | CC BY 4.0 |
| Andromeda M31 (`m31`, "Andromeda Galaxy (with h-alpha)") | Adam Evans (Flickr) | CC BY 2.0 |
| Üçgen M33 (`m33`, eso1424a, VST; 16K karolar) | ESO | CC BY 4.0 |
| 3C 273 (`q3c273`) | ESA/Hubble & NASA | CC BY 2.0 |
| Derin uzay görselleri, 2026-12 eklemeleri — Wikimedia Commons | RS Puppis (`rspup`; NASA, ESA, Hubble Heritage, Hubble/Europe Collab.), Zeta Ophiuchi yay şoku (`zetaoph`; NASA/JPL-Caltech, Spitzer), Rho Ophiuchi (`rhooph`; NASA, ESA, CSA, STScI, K. Pontoppidan, Webb) | Kamu malı |
| Alevli Yıldız Bulutsusu IC 405 (`aeaur`) | Chuck Ayoub | CC0 |
| Karina Bulutsusu (`carinaneb`, VST) | ESO; teşekkür: VPHAS+ Consortium/Cambridge Astronomical Survey Unit | CC BY 4.0 |
| Kartal Bulutsusu M16 (`eagle`, WFI mozaiği) | ESO | CC BY 4.0 |
| Boğa karanlık bulutu B211/B213 (`taurus`, eso1209ec) | ESO/APEX (MPIfR/ESO/OSO)/A. Hacar ve ark./Digitized Sky Survey 2 | CC BY 4.0 |
| Galaksi dışı, 2026-12 eklemeleri — ESA/Hubble (doğrudan) | ESA/Hubble & NASA: Bode M81 (heic0710a), Earendel ve Gündoğumu Yayı (heic2203a; B. Welch, D. Coe), NGC 4993 / GW170817 (heic1717c) | CC BY 4.0 |
| Galaksi dışı, 2026-12 eklemeleri — ESA/Webb (doğrudan) | ESA/Webb, NASA & CSA: NGC 1365 (weic2403f, PHANGS, J. Lee), MoM-z14 alanı (weic2603c, COSMOS), El Gordo (elgordo1; J. Diego, B. Frye ve ark.) | CC BY 4.0 |
| Heykeltıraş Cüce Galaksisi (`sculptor`, eso1007b) | ESO | CC BY 4.0 |
| Galaksi dışı, 2026-12 ikinci tur — ESA/Hubble (doğrudan) | ESA/Hubble & NASA: Kara Göz M64 (opo0404a; NASA ve Hubble Miras Ekibi), Hanny’nin Voorwerp’i (heic1102a; W. Keel, Galaxy Zoo Ekibi), Herkül A (opo1247a; NASA, ESA, S. Baum, C. O’Dea, R. Perley, W. Cotton, Hubble Miras Ekibi, NRAO/AUI/NSF), Anka Kümesi (opo1944a; NASA, CXC, M. McDonald), NGC 1052-DF2 (heic1806a; P. van Dokkum) | CC BY 4.0 / kamu malı (NASA) |
| Heykeltıraş Galaksisi NGC 253 (`ngc253`, eso1152a) | ESO / INAF-VST / OmegaCAM; A. Grado, L. Limatola | CC BY 4.0 |
| Tarantula Bulutsusu (`tarantula`, weic2212a, Webb NIRCam; 14K karolar) | NASA, ESA, CSA, STScI, Webb ERO Yapım Ekibi | CC BY 4.0 |
| Fomalhaut toz kuşakları (`fomalhaut`, weic2312a) | NASA, ESA, CSA; A. Gáspár (Arizona Üniv.), A. Pagan (STScI) | CC BY 4.0 |
| HL Boğa diski (`hltau`, eso1436a) | ALMA (ESO/NAOJ/NRAO) | CC BY 4.0 |
| Barnard 68 (`barnard68`, eso0102b) | ESO | CC BY 4.0 |
| Kömür Çuvalı'nın bir parçası (`coalsack`, eso1539a, Wikimedia Commons) | ESO | CC BY 4.0 |
| T Tauri ve NGC 1555 (`ttauri`, noao-ttau, Wikimedia Commons) | NOIRLab/NSF/AURA | CC BY 4.0 |
| Westerlund 1 (`westerlund1`, potm2409a, Wikimedia Commons) | ESA/Webb, NASA & CSA; M. Zamani (ESA/Webb), EWOCS ekibi | CC BY 4.0 |
| Başak Kümesi merkezi / Markarian Zinciri (`virgo`, noao-02346) | NOIRLab/NSF/AURA | CC BY 4.0 |
| Perseus Kümesi (`perseus`, Euclid) | ESA/Euclid/Euclid Consortium/NASA, görüntü işleme J.-C. Cuillandre (CEA Paris-Saclay), G. Anselmi | CC BY-SA 3.0 IGO |
| Malin 1 (`malin1`, DESI Legacy Survey DR10) | Legacy Surveys / D. Lang (Perimeter Institute) | CC BY-SA 4.0 |
| Yeni yıldız ve galaksi verileri | Algol: Baron ve ark. 2012 · Mira: Perrin ve ark. 2004 · δ Cep: Mérand ve ark. 2005, Anderson ve ark. 2016 · RS Pup: Kervella ve ark. 2014 · 40 Eri BC: Mason ve ark. 2017 · Luhman 16: Garcia ve ark. 2017, Lazorenko & Sahlmann 2018 · WISE 0855: Luhman 2014, Webb (2024) · S5-HVS1: Koposov ve ark. 2020 · AE Aur / μ Col: Hoogerwerf ve ark. 2001 · ζ Oph: Neuhäuser ve ark. 2020 · Uzak cisimlerin eş hareketli uzaklıkları: Planck 2018 ΛCDM | — |
| Yıldız sistemleri | Alfa Cen: Pourbaix & Boffin 2016 · Sirius: Bond ve ark. 2017 · TRAPPIST-1: Agol ve ark. 2021 · Proxima: Anglada-Escudé 2016, Faria 2022 · Cygnus X-1: Miller-Jones ve ark. 2021 · Gaia BH3: Gaia Collaboration 2024 · Betelgeuse: Joyce ve ark. 2020 · Çift Pulsar: Kramer ve ark. 2021 · Omega Cen: Baumgardt & Vasiliev 2021, Häberle ve ark. 2024 | — |
| Sgr A* kütlesi 4,3 milyon M☉ | GRAVITY Collaboration 2019 | — |
| S yıldızlarının yörünge öğeleri | Gillessen ve ark. 2017, ApJ 837, 30; S2: GRAVITY 2018 | — |
| Yengeç pulsarı dönme ekseni yönü | Ng & Romani 2004, ApJ 601, 479 | — |
| Bulutsu derinlik modelleri (kabuk, çanak, sütun, fıçı) | Hester 2008; O'Dell 2001; O'Dell ve ark. 2013 | — |

Bu cisimlerin ölçülmüş 3B modelleri yoktur. Bulutsular, Hubble görüntülerinin piksellerinden ve yayımlanmış yapı bilgisinden üretilmiş temsili 3B parçacık bulutlarıdır. Kara delikler Schwarzschild uzay-zamanında ışın izlenerek çizilir (ışığın gerçek yörünge denklemi); birikim diskleri sanatsal temsildir.

Galaksinin uzak yarısı toz yüzünden doğrudan haritalanamamıştır; görseldeki o bölge bilimsel bir tahmindir.

## Uzay araçları

| Varlık | Kaynak | Lisans | Not |
|---|---|---|---|
| Konum ve hızlar (`public/data/spacecraft/*.bin`, `src/data/generated/spacecraft.json`) | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) (`scripts/fetch-spacecraft.mjs`) | Kamu malı (NASA/JPL) | Ekliptik J2000 durum vektörleri; Güneş merkezli yolculuk, gezegen merkezli geçiş ve turlar, Dünya merkezli yörüngeler. Örnekler arasında Kepler (iki cisim) ya da Hermite ara değerlemesi. Hubble ve ISS verisi Aralık / Kasım 2026'da, Chandra Mart 2027'de biter; sonrasında araç gizlenir. |
| Hubble, James Webb, Chandra, Spitzer, Kepler, TESS, ISS, Voyager, Pioneer 10, Parker, Juno, Cassini, MESSENGER, Galileo, Ulysses, Dawn, OSIRIS-REx, Rosetta modelleri (`public/models/spacecraft/*.glb`) | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | NASA: telif yok, serbest kullanım | `scripts/prepare-spacecraft-models.mjs` ile sadeleştirildi (meshopt, WebP ≤ 2048 px). Pioneer 11 için Pioneer 10, Voyager 2 için Voyager modeli kullanılır. |
| ACE, Aqua, Aura, Clementine, Deep Impact, Deep Space 1, DSCOVR, InSight, Jason-2 (Jason-3 için), LADEE, LRO, Mars Exploration Rover (Spirit, Opportunity), Mars Odyssey, MAVEN, Mir, MMS, MRO, NEAR, OCO-2, Roman, SDO, SOHO, Stardust, STEREO, Swift, Terra, Wind, WMAP modelleri | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | NASA: telif yok, serbest kullanım | `scripts/prepare-spacecraft-models.mjs`. MAVEN'ın ağı sadeleştirildi; Terra'nın dosyasında eksik olan panel resimleri çıkarıldı. |
| New Horizons modeli | [science.nasa.gov 3D Resources](https://science.nasa.gov/?p=140363) | NASA: telif yok | |
| Perseverance modeli | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) (Mars 2020 Perseverance Rover) | NASA: telif yok | |
| Curiosity modeli | [science.nasa.gov 3D Resources](https://science.nasa.gov/resource/curiosity-rover-3d-model/) | NASA: telif yok | Ağ %40'a sadeleştirildi. |
| Gaia, Euclid, Europa Clipper, JUICE, Lucy, DART, Hera, BepiColombo, Orion (Artemis I) | Kodda kurulan **şematik** modeller (`src/spacecraft/schematic.ts`) | — | Ücretsiz resmi model bulunmadığından yayımlanmış yerleşim çizimlerine dayalı basit yaklaşımlar. |
| Tiangong, GOES-19, SMAP, NISAR, NuSTAR, SPHEREx, WISE, GALEX, XMM-Newton, INTEGRAL, Herschel, Planck, LISA Pathfinder, IMAP, Aditya-L1, Solar Orbiter, Genesis, BioSentinel, Tesla Roadster, GRAIL, Chandrayaan-2 ve 3, CAPSTONE, Danuri, Mariner 2, Venus Express, Akatsuki, Pathfinder, Phoenix, Mars Express, Mangalyaan, TGO, Hope, Tianwen-1, ESCAPADE, MMX, Hayabusa 1 ve 2, Psyche | Kodda kurulan **şematik** modeller (`src/spacecraft/schematic.ts`, ölçüler `src/config/spacecraftMore.ts`) | — | Gövde, panel, çanak ve direk ölçüleri yaklaşık; küçük aygıtların yeri temsilî. |
| Hubble ve Webb'in şu anki hedefi (canlı, depolanmaz) | [Space Telescope Live](https://spacetelescopelive.org/) (STScI planlama verisi) | — | `src/spacecraft/LiveObservation.ts`; geliştirme / önizleme sunucusunun proxy'si üzerinden. |
| Hubble ve Webb'in son açık görüntüleri ve hedef arşivi (canlı, depolanmaz) | [MAST](https://mast.stsci.edu/) (STScI) önizleme JPEG'leri | Kamu malı (NASA/STScI) | `src/spacecraft/LiveImages.ts`; yalnız `PUBLIC` veri hakkı olan 3. düzey kalibre görüntüler. |
| Curiosity ve Perseverance ham görüntüleri (canlı, depolanmaz) | [NASA/JPL-Caltech raw images](https://mars.nasa.gov/) | NASA/JPL-Caltech: telif yok | İşlenmemiş kareler, yayımlandıkları gibi. |

## Metinler

Bilgi panelindeki Türkçe tanıtım metinleri ve "Biliyor muydunuz?" bilgileri bu proje için özgün olarak yazılmıştır (`src/i18n/content.tr.json`); içerdikleri olgular NASA, ESA ve JPL'in kamuya açık görev ve bilgi sayfalarıyla uyumludur.

## Evren haritası (src/universe, scripts/build-universe.mjs)

| Veri | Kaynak | Lisans / kullanım |
|---|---|---|
| 2MRS galaksi kataloğu | Huchra ve ark. 2012, ApJS 199, 26 (VizieR J/ApJS/199/26) | Bilimsel veri, kaynak gösterilerek |
| SDSS DR17 tayf galaksileri | Sloan Digital Sky Survey (SkyServer) | SDSS veri kullanım koşulları, kaynak gösterilerek |
| Cosmicflows-4 grup uzaklıkları | Tully ve ark. 2023, ApJ 944, 94 (VizieR J/ApJ/944/94) | Bilimsel veri, kaynak gösterilerek |
| MCXC X-ışını kümeleri | Piffaretti ve ark. 2011, A&A 534, A109 | Bilimsel veri, kaynak gösterilerek |
| Yerel Grup kataloğu | McConnachie 2012, AJ 144, 4 (VizieR J/AJ/144/4) | Bilimsel veri, kaynak gösterilerek |
| CMB haritası (WMAP 9 yıl ILC) | NASA / WMAP Bilim Ekibi (LAMBDA) | Kamu malı |

## Yerel Grup fotoğrafları (scripts/build-localgroup.mjs, Wikimedia Commons)

| Galaksi | Kaynak | Lisans |
|---|---|---|
| Andromeda (M31) | Adam Evans | CC BY 2.0 |
| Üçgen (M33) | ESO (eso1424a) | CC BY 4.0 |
| Büyük Macellan Bulutu | ESO | CC BY 4.0 |
| Küçük Macellan Bulutu | CTIO/NOIRLab/NSF/AURA/SMASH/D. Nidever | CC BY 4.0 |
| M32 (morötesi görüntü; eski yıldızlarının sarısıyla renklendirildi) | NASA/ESA | Kamu malı |
| NGC 205 | KPNO/NOIRLab/NSF/AURA/Adam Block | CC BY 4.0 |
| NGC 185, NGC 147 | Pan-STARRS1 Surveys (STScI; CDS hips2fits ile kesildi). Önlerindeki Samanyolu yıldızları kısıldı, rengi eşitlendi | Kaynak gösterilerek |
| Yerel Grup'un arkasındaki derin alan (`deepfield.webp`, `scripts/build-deepfield.mjs`) | NASA, ESA, S. Beckwith (STScI) ve HUDF Ekibi (heic0611b) | CC BY 4.0 |
| NGC 6822 | ESA/Euclid/Euclid Consortium/NASA | CC BY-SA 3.0 IGO |
| IC 1613, NGC 55, NGC 300, Sculptor | ESO | CC BY 4.0 |
| Fornax | ESO/Digitized Sky Survey 2 | CC BY 4.0 |
| IC 10, Sextans A, Sextans B | P. Massey/Lowell Obs., K. Olsen/NOIRLab | CC BY 4.0 |
| WLM | Local Group Survey Team, T.A. Rector/NOIRLab | CC BY 4.0 |
| NGC 3109 | DES/DOE/FNAL/DECam/CTIO/NOIRLab/NSF/AURA | CC BY 4.0 |
| IC 5152 | Legacy Surveys / D. Lang | CC BY 4.0 |
| DDO 125, DDO 190, NGC 4163 | DESI Legacy Imaging Surveys DR10 (CDS hips2fits ile kesildi) | CC BY 4.0 |
| IC 4662, IC 3104 | Digitized Sky Survey 2 (STScI/NASA/AURA, Caltech/Palomar, UKSTU; CDS hips2fits ile kesildi) | Kaynak gösterilerek |

Uzaktan görünen düz sürümlerde gökyüzü arka planı çıkarılıp kırpıldı. Yakından görünen 3B sürümler fotoğrafın tamamını kullanır; galaksinin eğimi ve yönü fotoğraftaki ışığın ikinci momentlerinden ölçüldü, eğimler gerektiğinde yayımlanmış değerlerle (M31 Walterbos ve Kennicutt 1987; M33 Corbelli ve Schneider 1997; LMC van der Marel ve Kallivayalil 2014; NGC 300 Puche ve diğ. 1990; NGC 3109 Jobin ve Carignan 1990; WLM Leaman ve diğ. 2012) düzeltildi.

## Laniakea ve Yerel Grup'un galaksileri (scripts/fetch-extragalactic.mjs, build-galaxy-list.mjs, build-lvdb.mjs)

Fotoğraflar galaksinin çevresine kırpıldı ve küçültüldü; yönleri ve genişlikleri DSS2, Pan-STARRS ve Legacy taramalarındaki yıldızlarla, ESO 137-001, ESO 510-G13 ve NGC 7252 için arşivin verdiği değerlerle belirlendi. Adres bilgisi `scripts/laniakea-pictures.json` dosyasındadır.

| Görüntü (arşivdeki adı) | Kaynak | Lisans |
|---|---|---|
| M61 (NGC 4303) (potw1901a), M77 (NGC 1068) (eso1720a), Güney Fırıldağı (M83) (eso0825a), M95 (NGC 3351) (potw1212a), M99 (NGC 4254) (potw2123a), İğne Gözü Galaksisi (NGC 247) (eso1107a), NGC 1055 (eso1707a), NGC 1097 (eso0438d), NGC 1232 (eso9845d), NGC 1313 (eso0643a), Fırın A (NGC 1316) (eso1411a), NGC 2207 ve IC 2163 (ngc2207), NGC 3190 (eso0617a), Kayıp Galaksi (NGC 4535) (potw1312a), NGC 4945 (eso0931a), Kondor Galaksisi (NGC 6872) (eso9924b), NGC 7793 (eso0914b) | ESO | CC BY 4.0 |
| M58 (NGC 4579) (noao-m58), M90 (NGC 4569) (noao-m90), M91 (NGC 4548) (noao-m91), M98 (NGC 4192) (noao-m98), İğ Galaksisi (M102, NGC 5866) (noao-m102), M108 (NGC 3556) (noao-m108), M109 (NGC 3992) (noao-m109) | NOIRLab/NSF/AURA | CC BY 4.0 |
| Hamburger Galaksisi (NGC 3628) (noao-ngc3628), NGC 3718 (noao-ngc3718), NGC 4214 (noao-ngc4214), Hokey Sopası (NGC 4656) (noao-ngc4656) | T.A. Rector (University of Alaska Anchorage) and H. Schweiker (WIYN and NOIRLab/NSF/AURA) | CC BY 4.0 |
| NGC 1512 (noirlab2210a), İspanyol Dansçı (NGC 1566) (noirlab2208a), NGC 1672 (iotw2205a) | Dark Energy Survey/DOE/FNAL/DECam/CTIO/NOIRLab/NSF/AURA Image processing: T.A. Rector (University of Alaska Anchorage/NSF NOIRLab), J. Miller (Gemini Observatory/NSF NOIRLab), M. Zamani & D. de Martin (NSF NOIRLab) | CC BY 4.0 |
| Ayçiçeği Galaksisi (M63) (noao-m63hugo), İğne Galaksisi (NGC 4565) (noao-n4565hugo) | KPNO/NOIRLab/NSF/AURA/Bruce Hugo and Leslie Gaul/Adam Block | CC BY 4.0 |
| M66 (NGC 3627) (noao-m66hapeman), NGC 3079 (noao-n3079hapeman_2) | KPNO/NOIRLab/NSF/AURA/Jeff Hapeman/Adam Block | CC BY 4.0 |
| M100 (NGC 4321) (eso1042c), NGC 2997 (eso1042f) | ESO/P. Grosbøl | CC BY 4.0 |
| NGC 7424 (gemini0604b), IC 5332 (gemini-ic5332final) | International Gemini Observatory | CC BY 4.0 |
| M65 (NGC 3623) (noao-m65greiner) | KPNO/NOIRLab/NSF/AURA/Doc. G. and Dick Goddard/Adam Block | CC BY 4.0 |
| Hayalet Galaksi (M74) (gemini0607a) | International Gemini Observatory/GMOS Commissioning Team | CC BY 4.0 |
| M88 (NGC 4501) (noao-m88quinn) | KPNO/NOIRLab/NSF/AURA/Jim Quinn/Adam Block | CC BY 4.0 |
| M94 (NGC 4736) (noao-m94) | Hillary Mathis, N.A.Sharp/NOIRLab/NSF/AURA | CC BY 4.0 |
| M96 (NGC 3368) (noirlab2620a) | DESI Legacy Imaging Surveys/LBNL/DOE & KPNO/CTIO/NOIRLab/NSF/AURA Image processing: M. Rodriguez (Gemini Observatory/NSF NOIRLab), J. Miller (Gemini Observatory/NSF NOIRLab), T.A. Rector (University of Alaska Anchorage/NSF NOIRLab) & M. Zamani (NSF NOIRLab) | CC BY 4.0 |
| M106 (NGC 4258) (noirlab2112a) | KPNO/NOIRLab/NSF/AURA Acknowledgment: PI: M.T. Patterson (New Mexico State University) Image processing: T.A. Rector (University of Alaska Anchorage), M. Zamani & D. de Martin | CC BY 4.0 |
| NGC 660 (gemini1210a) | International Gemini Observatory/AURA | CC BY 4.0 |
| NGC 891 (iotw2023a) | KPNO/NOIRLab/NSF/AURA Acknowledgments: PI: M.T. Patterson (New Mexico State University) Image processing: Travis Rector (University of Alaska Anchorage), Mahdi Zamani & Davide de Martin | CC BY 4.0 |
| NGC 1433 (noirlab2628e) | Dark Energy Survey/DOE/FNAL/DECam/CTIO/NOIRLab/NSF/AURA Acknowledgment: PIs: G. Narayan & T. Murphey (University of Illinois at Urbana-Champaign) Image processing: M. Zamani & D. de Martin (NSF NOIRLab) | CC BY 4.0 |
| NGC 1792 (eso0338b) | ESO/P. Barthel | CC BY 4.0 |
| NGC 1808 (iotw2320b) | Dark Energy Survey/DOE/FNAL/DECam/CTIO/NOIRLab/NSF/AURA Image processing: R. Colombari and M. Zamani (NSF NOIRLab) | CC BY 4.0 |
| NGC 2403 (iotw2221a) | KPNO/NOIRLab/NSF/AURA/M. T. Patterson (New Mexico State University) Image processing: T.A. Rector (University of Alaska Anchorage/NSF NOIRLab), M. Zamani & D. de Martin (NSF NOIRLab) | CC BY 4.0 |
| UFO Galaksisi (NGC 2683) (noao-n2683matthews) | KPNO/NOIRLab/NSF/AURA/Doug Matthews/Adam Block | CC BY 4.0 |
| Sarmal Yay Galaksisi (NGC 2685) (iotw2415a) | International Gemini Observatory/NOIRLab/NSF/AURA/L. Bassino Image processing: J. Miller (Gemini Observatory/NSF NOIRLab), M. Rodriguez (Gemini Observatory/NSF NOIRLab), & M. Zamani (NSF NOIRLab) | CC BY 4.0 |
| NGC 2841 (noao-n2841kukol) | KPNO/NOIRLab/NSF/AURA/Peter Kukol/Adam Block | CC BY 4.0 |
| NGC 3621 (eso1104a) | ESO and Joe DePasquale | CC BY 4.0 |
| NGC 4449 (noirlab2416a) | International Gemini Observatory/NOIRLab/NSF/AURA Image Processing: J. Miller (International Gemini Observatory/NSF NOIRLab), M. Rodriguez (International Gemini Observatory/NSF NOIRLab), T.A. Rector (University of Alaska Anchorage/NSF NOIRLab), M. Zamani (NSF NOIRLab) Acknowledgements: PI: P. Frank Winkler (Middlebury College), Knox S. Long (STScI/Eureka Scientific Inc), and William P. Blair (Johns Hopkins University) | CC BY 4.0 |
| Kelebek Galaksileri (NGC 4567 ve 4568) (noirlab2219a) | International Gemini Observatory/NOIRLab/NSF/AURA Image processing: T.A. Rector (University of Alaska Anchorage/NSF NOIRLab), J. Miller (Gemini Observatory/NSF NOIRLab), M. Zamani (NSF NOIRLab) & D. de Martin (NSF NOIRLab) | CC BY 4.0 |
| Balina Galaksisi (NGC 4631) (noao-n4631vickery) | KPNO/NOIRLab/NSF/AURA/John Vickery and Jim Matthes/Adam Block | CC BY 4.0 |
| NGC 4725 (noao-n4725needham) | KPNO/NOIRLab/NSF/AURA/Rick Needham/Flynn Haase | CC BY 4.0 |
| NGC 5033 (noao-n5033stuffings) | KPNO/NOIRLab/NSF/AURA/Jeff and Mike Stuffings/Adam Block | CC BY 4.0 |
| Kıymık Galaksisi (NGC 5907) (noao-n5907ehrhorn) | KPNO/NOIRLab/NSF/AURA/Brad Ehrhorn/Adam Block | CC BY 4.0 |
| NGC 6744 (iotw2434a) | Dark Energy Survey/DOE/FNAL/DECam/CTIO/NOIRLab/NSF/AURA Image processing: R. Colombari & M. Zamani (NSF NOIRLab) | CC BY 4.0 |
| Havai Fişek Galaksisi (NGC 6946) (noao-ngc6946kpno) | KPNO/NOIRLab/NSF/AURA/T.A. Rector (University of Alaska Anchorage)/H. Schweiker (WIYN) | CC BY 4.0 |
| Barış İçin Atom Galaksisi (NGC 7252) (potw1806a) | NASA & ESA, Acknowledgement: Judy Schmidt (Geckzilla) | CC BY 4.0 |
| NGC 7331 (iotw2451a) | International Gemini Observatory/NOIRLab/NSF/AURA Image Processing: J. Miller (International Gemini Observatory/NSF NOIRLab), M. Rodriguez (International Gemini Observatory/NSF NOIRLab) & M. Zamani (NSF NOIRLab) | CC BY 4.0 |
| Küçük Sombrero (NGC 7814) (noao-n7814block) | KPNO/NOIRLab/NSF/AURA/Adam Block | CC BY 4.0 |
| Gizli Galaksi (IC 342) (noao0703a) | NOIRLab/NSF/AURA/T.A. Rector (NSF NOIRLab/University of Alaska Anchorage) & H. Schweiker (WIYN/NSF NOIRLab) | CC BY 4.0 |
| ESO 137-001 (eso1437e) | NASA, ESA, CXC | CC BY 4.0 |
| ESO 510-G13 (opo0123a) | NASA/ESA and The Hubble Heritage Team (STScI/AURA) | CC BY 4.0 |

| Veri | Kaynak | Lisans |
|---|---|---|
| 3.799 galaksinin adı, yeri, türü, boyu ve parlaklığı (`public/data/universe/galaxies.json.z`) | [OpenNGC](https://github.com/mattiaverga/OpenNGC) (Mattia Verga) | CC BY-SA 4.0; türetilen dosya da aynı lisansladır |
| Uzaklıklar | Cosmicflows-4 (Tully ve ark. 2023, VizieR J/ApJ/944/94); Cosmicflows-3 (Tully ve ark. 2016, J/AJ/152/50); PHANGS–ALMA (Leroy ve ark. 2021, J/ApJS/257/43); ölçülmemişse 2MRS ya da OpenNGC'deki hızdan, H0 = 70 | Kaynak gösterilerek |
| Yerel Grup'un 2012'den sonra bulunan cüceleri | [Local Volume Database](https://github.com/apace7/local_volume_database) v1.1.3 (Pace 2025, OJAp 8) | CC0 |
| Eliptik galaksilerin yarı ışık yarıçapı | ATLAS3D (Cappellari ve ark. 2011); RC3 (de Vaucouleurs ve ark. 1991) | — |
| Küresel küme sayıları | Harris, Harris & Alessi 2013 | — |

Fotoğrafı olmayan galaksiler bu ölçülerden çizilir (`src/universe/catalog/paint.ts`); kolların ve toz şeritlerinin yerleri temsilîdir.

## Haritadaki küme görüntüleri (scripts/build-cluster-pictures.mjs)

| Görüntü | Kaynak | Lisans |
|---|---|---|
| Mermi Kümesi (Webb + Chandra, 2025) | NASA, ESA, CSA, STScI, CXC; J. Jee, S. Cha, K. Finner | Kamu malı |
| Abell 1689 | NASA, ESA, E. Jullo, P. Natarajan, J.-P. Kneib | Kamu malı |
| Saç Kümesi | CTIO/NOIRLab/DOE/NSF/AURA | CC BY 4.0 |

## Samanyolu katalogları (scripts/build-catalogs.mjs, src/galaxy/catalog)

Uzaklığı ölçülmemiş cisimler alınmadı. Cisimlerin yeri, uzaklığı ve büyüklüğü katalogdan; yakından görünüşleri türlerine göre çizilmiş temsillerdir (kartlarında yazar).

| Tür | Kaynak |
|---|---|
| Kara delikler (X-ışını ikilileri) | BlackCAT, Corral-Santana ve ark. 2016 (VizieR J/A+A/587/A61) |
| Küresel kümeler | Harris 1996 (2010 sürümü) |
| Açık kümeler | Hunt & Reffert 2024 (Gaia DR3), yüksek nitelikli örneklem |
| Süpernova kalıntıları | Green 2025; uzaklıklar Ranasinghe & Leahy 2022 |
| Gezegenimsi bulutsular | Chornay & Walton 2021 (Gaia EDR3) |
| Yıldız doğum bölgeleri (H II) | WISE kataloğu, Anderson ve ark. 2014 (VizieR J/ApJS/212/1); Foster & Brunt 2015 |
| Pulsarlar | ATNF Pulsar Kataloğu 2.9.0, Manchester ve ark. 2005 |
| Gezegen sistemleri | NASA Ötegezegen Arşivi (NASA Exoplanet Archive), 2026-12-22 |

## Bilimsel sekmesi (scripts/build-science.mjs, src/data/generated/science.json)

Değerler hata paylarıyla alındı. Kaynakların %25'ten fazla ayrıştığı ya da veri bulunamayan cisimlerde hata payı yazılmadı.

| Veri | Kaynak |
|---|---|
| Yıldız paralaksları ve hızları | Gaia DR3 (Gaia Collaboration 2023); Hipparcos, van Leeuwen 2007 |
| Galaksi uzaklıkları ve hızları | Cosmicflows-4, Tully ve ark. 2023 |
| Yerel Grup | McConnachie 2012 |
| Küresel kümeler | Baumgardt & Vasiliev 2021 |
| Açık kümeler | Hunt & Reffert 2024 |
| Gezegenimsi bulutsular | Chornay & Walton 2021 |
| Süpernova kalıntıları | Ranasinghe & Leahy 2022 |
| Galaksi kümelerinin kütleleri | MCXC, Piffaretti ve ark. 2011 |
| Kuasarların kırmızıya kayması | Véron-Cetty & Véron 2010 |
| Ötegezegenler | NASA Ötegezegen Arşivi (NASA Exoplanet Archive) ve kartta adı geçen makaleler |
| Kara delik kütleleri, uzak galaksiler | Tekil makaleler; her değerin bağlantısı kartında |
| Güneş Sistemi | JPL DE440, JPL uydu tabloları, JPL Küçük Cisimler Veritabanı, NASA GSFC, IAU 2015 |

## Kart grafikleri (scripts/build-charts.mjs, public/data/charts.json)

| Veri | Kaynak |
|---|---|
| Gezegenler: kütlesi ve yarıçapı ayrı ayrı, %30'dan iyi ölçülmüş 1.248 gezegen | NASA Ötegezegen Arşivi (pscomppars), 2026-12-24 |
| Yıldızlar: sıcaklığı ve yarıçapı hata payıyla bilinen 4.259 gezegenli yıldız | NASA Ötegezegen Arşivi (pscomppars), 2026-12-24 |
| Galaksiler: uzaklığı kırmızıya kaymadan bağımsız ölçülmüş 1.751 galaksi | Cosmicflows-4, Tully ve ark. 2023 (VizieR J/ApJ/944/94) |

## Uzaklık merdiveni dersi (scripts/build-ladder.mjs, src/data/generated/ladder.json)

| Veri | Kaynak |
|---|---|
| Proxima'nın paralaksı | Gaia DR3 (ESA/Gaia/DPAC) |
| Delta Cephei'nin ışık eğrisi, 92 ölçüm | ESA 1997, Hipparcos Kataloğu, HIP 110991 |
| Delta Cephei'nin paralaksı | Benedict ve ark. 2002 (arXiv astro-ph/0206214) |
| Sefelerin dönem–parlaklık bağıntısı | Benedict ve ark. 2007 (arXiv astro-ph/0612465) |
| Andromeda'daki V1'in ışık eğrisi, 129 plaka | Hubble 1929; sayısallaştıran Templeton ve ark. 2011 (arXiv 1111.0262), şekil 5'ten geri okundu |
| Andromeda'nın uzaklığı | Li ve ark. 2021 (arXiv 2107.08029) |
| SN 2011fe'nin V ışık eğrisi, 64 gece | Richmond & Smith 2012 (arXiv 1203.4013) |
| Hubble sabiti | Riess ve ark. 2022 (arXiv 2112.04510); Planck 2018 |

## Mermi Kümesi dersi (src/ui/lessons/bullet.ts, scripts/bake-bullet.ts)

Çarpışma, bu proje için yazılmış bir gaz dinamiği hesabıdır; galaksilerin yerleri ve gazın ince pürüzleri temsilîdir.

| Veri | Kaynak |
|---|---|
| Çarpışmanın kurulumu | Springel & Farrar 2007 (arXiv astro-ph/0703232) |
| Mach sayısı | Markevitch 2006 (arXiv astro-ph/0511345) |
| Kütle ile gazın ayrılması | Clowe ve ark. 2006 (arXiv astro-ph/0608407) |
| Karanlık maddenin çarpışma sınırı | Randall ve ark. 2008 (arXiv 0704.0261) |

## Öteki dersler (scripts/build-lessons.mjs, public/data/lessons.json)

| Veri | Kaynak |
|---|---|
| Güneş, Vega, λ Leporis ve VB 8'in tayfları | CALSPEC, Hubble'ın ölçü yıldızları (STScI) |
| 3C 273'ün tayfı | Brown ve ark. 2019, AGN tayf atlası |
| Yıldızların yolları ve ömürleri | PARSEC 1.2S, Bressan ve ark. 2012 |
| Aldebaran, Sirius B, Yengeç, Cygnus X-1 | Heiter ve ark. 2015; Joyce ve ark. 2018, Bond ve ark. 2017; Bietenholz & Nugent 2015; Miller-Jones ve ark. 2021 |
| 51 Pegasi'nin hızları, 256 ölçüm | Butler ve ark. 2006 (Lick), NASA Ötegezegen Arşivi |
| HD 189733'ün geçişi | TESS, 41. bölge (NASA/MIT, MAST); Agol ve ark. 2010; Torres ve ark. 2008 |
| S2'nin 144 konumu | Gillessen ve ark. 2017, şekilden okundu; GRAVITY 2018, 2019 |
| Sgr A*'nın halkası | Olay Ufku Teleskobu 2022 |
| M33'ün dönme eğrisi | Corbelli ve ark. 2014 (arXiv 1409.2665), şekilden okundu |
| 1.580 süpernova | Pantheon+, Scolnic ve ark. 2022; Brout ve ark. 2022 |
| Galaksi çiftlerinin bağıntısı | BOSS, Ross ve ark. 2017 (arXiv 1607.03145), şekilden okundu; Alam ve ark. 2017 |
| Ağın büyüme hızı | SDSS/eBOSS, Alam ve ark. 2021 (arXiv 2007.08991) |

## Dünya'nın geçmişi (scripts/build-paleo.mjs, public/data/paleo)

| Veri | Kaynak |
|---|---|
| Kıtaların yükseklik haritaları, 0–540 milyon yıl | Scotese & Wright 2018, PALEOMAP PaleoDEM (EarthByte, CC BY 4.0) |
| Levhaların dönmeleri ve sınırları | PALEOMAP levha modeli, Scotese 2016 (EarthByte, CC BY 4.0) |
| Buz örtüleri | PALEOMAP PaleoAtlas, Scotese 2016 |
| Sıcaklık ve karbondioksit | Judd ve ark. 2024, Science 385, eadk3705 (PhanDA, CC BY 4.0) |
| Günün uzunluğu, Ay'ın uzaklığı | Farhat ve ark. 2022, A&A 665, L1 (AstroGeo22) |
| Yok oluşların büyüklüğü | Barnosky ve ark. 2011, Nature 471, 51 |
| Dönem sınırları | Uluslararası Stratigrafi Kurulu çizelgesi, 2024/12 |

Haritalardan ince kabartma, bitki ve çöl renkleri çizimdir.

## Ünlü kareler (scripts/build-frames.mjs, public/data/frames)

Fotoğraflar NASA'nın kamuya açık görüntü arşivindendir (images.nasa.gov).

| Kare | Kaynak |
|---|---|
| Ay'ın arkasından tutulma, Dünya batarken | art002e009301, art002e009287: NASA / Artemis II |
| Ay, Dünya'nın önünden geçiyor | NASA / NOAA, DSCOVR EPIC |
| Plüton'un kalbi | PIA19952: NASA / JHUAPL / SwRI |
| Dünya'nın gülümsediği gün | PIA17172: NASA / JPL-Caltech / SSI |
| Mars'tan bakınca | PIA10244: NASA / JPL-Caltech / University of Arizona |
| Soluk mavi nokta | PIA23645: NASA / JPL-Caltech |
| İki hilal, Neptün, Jüpiter, Dünya ile Ay | PIA02215, PIA01492, PIA00144, PIA00013: NASA / JPL |
| Güneş'in dış ışığının parlaklığı | Koutchmy & Lamy 1985 |

## Uzaydaki takımyıldızlar, ışık küren, Voyager'ın haritası, yıldız gemisi

| Veri | Kaynak |
|---|---|
| Takımyıldız çizgileri | d3-celestial |
| Yıldızların yeri ve hızı | HYG v4.1 (Hipparcos) |
| Yakın yıldızların gezegenleri | NASA Ötegezegen Arşivi (pscomppars) |
| On dört pulsarın dönemi ve yavaşlaması | ATNF Pulsar Kataloğu (Manchester ve ark. 2005) |
| Yıldız gemisinin göğü | ESO/S. Brunier panoraması; yıldızlar HYG ve Gaia DR3 |

## Güneş'in ömrü (scripts/build-sunlife.mjs, public/data/sunlife.json)

| Veri | Kaynak |
|---|---|
| Yarıçap, parlaklık, sıcaklık, kütle | MIST v1.2, 1 Güneş kütlesi (Choi ve ark. 2016; Dotter 2016; MESA: Paxton ve ark.), bugünkü Güneş'e oranlandı |
| Dünya'nın yutulması, karşılaştırma | Schröder & Smith 2008 |
| Yaşanabilir kuşak | Kopparapu ve ark. 2014 |
| Güneş'in bulutsusunun sönüklüğü | Gesicki ve ark. 2018 |

## Başka göklerde günbatımı (src/physics/skies.ts, src/config/sunsets.ts, src/shaders/sunsets)

| Veri | Kaynak |
|---|---|
| Gazların ışığı saçması | Bucholtz 1995; Dünya'nın havası: ABD standart atmosferi 1976 |
| Tozun ve sisin ışığı saçması | Mie kuramı (Bohren & Huffman 1983) |
| Mars tozu | Tomasko ve ark. 1999; Wolff ve ark. 2009 |
| Titan'ın sisi | Tomasko ve ark. 2008 (Huygens) |
| Metanın soğurması (Uranüs) | Karkoschka 1994; karşılaştırma: Villanueva 2020 (NASA Goddard) |
| Plüton'un havası ve sisi | Gladstone ve ark. 2016; Cheng ve ark. 2017 (New Horizons) |
| Kepler-16 | Doyle ve ark. 2011 |
| TRAPPIST-1 | Agol ve ark. 2021 |
| 55 Cancri e | Bourrier ve ark. 2018; Hu ve ark. 2024 |
| Ay ve Mars'taki arazi | LRO NAC ve LOLA (NASA/GSFC/ASU); HiRISE ve HRSC–MOLA |
| Hesap yöntemi | Bruneton & Neyret 2008; Hillaire 2020; renk eşleme: Wyman ve ark. 2013 |

Kestirim: Plüton ile TRAPPIST-1e'nin arazisi, bulutların biçimi, Kepler-16b ile TRAPPIST-1e'nin havası, lavın görünüşü.

## Kütleçekim dalgaları (scripts/build-mergers.mjs, public/data/universe/mergers.json)

| Veri | Kaynak |
|---|---|
| 350 birleşme: kütleler, uzaklıklar | GWTC, LIGO, Virgo ve KAGRA; Gravitational Wave Open Science Center (gwosc.org, CC BY 4.0) |

## Andromeda ile gelecek (src/physics/localGroupFutures.ts, src/physics/fallingStars.ts)

| Veri | Kaynak |
|---|---|
| Yerler, hızlar, kütleler, hata payları; dinamik sürtünme | Sawala ve ark. 2025 (Nature Astronomy, arXiv 2408.00064); sürtünme: Chandrasekhar, Jethwa ve ark. 2016 |
| Samanyolu'nun ve Andromeda'nın diski ile şişkinliği | Bland-Hawthorn & Gerhard 2016; Tamm ve ark. 2012 |
| Üçgen Galaksisi, Büyük Macellan Bulutu | Corbelli ve ark. 2014; van der Marel & Kallivayalil 2014 |
| Samanyolu'nun üstten görünüşü | NASA/JPL-Caltech/ESO/R. Hurt (çizim) |
| Güneş'ten görünen Samanyolu | ESO/S. Brunier panoraması |

## İlk ışık (src/physics/earlyUniverse.ts, src/universe/shows/FirstLightScene.ts)

| Veri | Kaynak |
|---|---|
| Evrenin yaşı, boyu ve sıcaklığı | Planck 2018 (ΛCDM); bugünkü sıcaklık 2,7255 K: Fixsen 2009 |
| Yıldız doğumlarının doruğu | Madau & Dickinson 2014 |
| Maddenin akışı | Zeldoviç yaklaşımı, rastgele başlangıç; gerçek galaksilerin haritası değildir |
| Sisin dokusu, ilk yıldızlar, iyonlaşma kabarcıkları | Çizim |

## Dalış (src/physics/dives.ts, src/config/dives.ts, src/shaders/dives)

| Veri | Kaynak |
|---|---|
| Jüpiter'de basınç ve sıcaklık | Galileo sondası: Seiff ve ark. 1998 |
| Jüpiter'in bulut katları | Denge modeli: Atreya ve ark. 1999 |
| Venüs'te basınç ve sıcaklık | VIRA: Seiff ve ark. 1985 |
| Venüs'ün bulutları | Pioneer Venus: Knollenberg & Hunten 1980 |
| Titan'da basınç ve sıcaklık | Huygens HASI: Fulchignoni ve ark. 2005 |
| Titan'ın sisi | Huygens DISR: Tomasko ve ark. 2008 |
| Metanın soğurması | Karkoschka 1994 |
| Dünya'nın havası | ABD standart atmosferi 1976 |
| Bulutların biçimi, şimşekler, yerin ayrıntıları | Temsilî |

## Yıldızlar diziliyor (public/data/stars/hr, scripts/build-hr.mjs)

| Veri | Kaynak |
|---|---|
| Yakın yıldızların yeri, rengi, parlaklığı | Gaia Yakın Yıldızlar Kataloğu: Smart ve ark. 2021 (ESA/Gaia/DPAC); rastgele seçilmiş %28 |
| Kümelerin üyeleri | Gaia DR3'ten burada seçildi (ESA/Gaia/DPAC) |
| Küme yaşları ve kızarma | Gaia Collaboration, Babusiaux ve ark. 2018; h ve χ Persei: Currie ve ark. 2010; NGC 6397: Brown ve ark. 2018 |
| Çıplak gözle görünen yıldızlar | Hipparcos, HYG v4.1 |
| Renkten sıcaklığa | Pecaut & Mamajek 2013 |
| Gaia'nın renklerine çevirme | Evans ve ark. 2018 |
| Kümelerin uzaydaki derinliği | Kestirim |

## Kara deliğe düşüş (src/physics/blackfall.ts, src/config/falls.ts, src/shaders/fall)

| Veri | Kaynak |
|---|---|
| Işığın yolu, sapması ve renk kayması | Schwarzschild metriği, Painlevé–Gullstrand gözlemcisi (serbest düşen); burada hesaplanır |
| Sgr A*'ın kütlesi | GRAVITY Collaboration 2022 |
| S yıldızlarının yönü | GRAVITY; Gillessen ve ark. 2017 |
| Cygnus X-1 ve eşi | Miller-Jones ve ark. 2021 |
| M87*'ın kütlesi | Event Horizon Telescope Collaboration 2019 |
| Samanyolu'nun oradan görünüşü | Uygulamanın galaksi modeli (NASA/JPL-Caltech/ESO/R. Hurt haritası) |
| Gazın biçimi ve rengi, öbür yıldızlar | Temsilî |
