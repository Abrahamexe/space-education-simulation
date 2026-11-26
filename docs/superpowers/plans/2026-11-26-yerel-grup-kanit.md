# Yerel Grup: karanlık maddenin dinamik kanıtları — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evren haritasından girilen ayrı bir Yerel Grup sahnesi: gözlem katmanı (hacimsel KM haleleri, uydular, akıntılar, röntgen merceği), altı kanıt durağı (canlı hesaplı) ve simülasyon zaman modu (önceden hesaplanmış LMC düşüşü + M31 vitrini, canlı yörünge topluluğu).

**Architecture:** `src/localgroup/` altında: saf fizik (`physics/`, DOM/three yok, birim testli), canlı hesap worker'ı (`lg.worker.ts`, en-son-istek-kazanır), sahne (`LocalGroupScene.ts`, KM filmindeki `Stage` motoru üstünde, birim kpc), çizim parçaları (`render/`), durak paneli (`stops/`). Veri `scripts/build-lg-evidence.mjs` ile (katalog/akıntı), N-cisim `scripts/bake-localgroup.ts` ile (`npm run bake:lg`, DMB1 formatı) üretilir. Sahne Film gibi tam ekran bir kök elemanda açılır; Stage.start ana motoru `gate.ts` ile bekletir.

**Tech Stack:** TypeScript, Three.js r186, postprocessing 6.x, gsap, Vite; testler `node --test` (tip ayıklama, yeni bağımlılık yok).

**Spec:** `docs/superpowers/specs/2026-11-26-yerel-grup-kanit-design.md`

## Global Constraints

- Yeni runtime bağımlılığı yok. Tüm kullanıcı metinleri Türkçe; arayüz E dili (ince çizgiler, gri/yuvarlak yok).
- Gözlem ve simülasyon asla karışmaz: her katman/durak "gözlem" ya da "simülasyon" etiketi taşır.
- KM mavi, gaz pembe, yıldızlar beyaz-altın. KM "görünmeyen şeyin haritası" diye etiketlenir; parlayan madde gibi sunulmaz.
- M31 için "kesin çarpışacak" denmez; birleşme oranı topluluktan gösterilir (Sawala+2025: 10 Gyr'de ~%50).
- Her sayı kaynaklıdır: değer + makale + arXiv/DOI `src/config/localgroup.ts` içinde; durak panelinde gösterilir.
- Canlı hesaplar < 50 ms ve ana iş parçacığının dışında (worker); kaydırıcı sürüklenirken yalnız en son istek işlenir.
- Shader'lar NaN-güvenli (eşit kenarlı `smoothstep` yok, negatif tabanlı `pow` yok); composer'da `SanitizeEffect` bloom'dan önce (Stage'de zaten var). Shader dosyaları atomik yazılır (tmp + mv) ya da Vite yeniden başlatılır.
- Performans: Iris Xe 1920×1080 medium ≤ 16 ms/kare (gerçek kare süresi); high/ultra NVIDIA'da da denenir (scratchpad gpu-probe yöntemi).
- Ön-hesaplanmış veri toplamı ≲ 30 MB.
- Testler `tests/localgroup/` altında, içe aktarma yolları `.ts` uzantılı. `npm test` ve `npm run typecheck` her görevin sonunda temiz.
- Dal: `lg-evidence`. Commit mesajlarında Claude/Co-Authored-By satırı yok (kullanıcı tercihi).
- Lisanslar ve veri kaynakları `docs/CREDITS.md`'ye eklenir.

## Review Focus

1. Kaydırıcı uç değerlerde (ör. zamanlama kütlesi çok küçük → çözüm yok; hale kütlesi 0) → NaN/Infinity değil, "bu kütleyle çözüm yok" yazısı. → Task 2, Task 3 testleri.
2. Kaydırıcı hızla sürüklenince worker kuyruğu birikmemeli; yalnız son değer hesaplanır, eski yanıtlar atılır. → Task 4 `latest` testi.
3. `lmc.bin` / `m31.bin` eksik ya da bozuk → zaman modu Türkçe hata gösterir; gözlem katmanı ve canlı duraklar çalışmaya devam eder. → Task 6 testi + Task 10 adımı.
4. Sahneye tekrar tekrar girip çıkmak WebGL bağlamı sızdırmamalı; çıkışta ana motor evren haritasında, Yerel Grup ölçeğinde yeniden başlar. → Task 7 doğrulama adımı.
5. 390 px genişlik / dokunmatik: durak paneli taşmaz, röntgen merceği parmakla sürüklenir, kaydırıcılar kullanılabilir. → Task 8 ve Task 9 doğrulama adımları.

---

### Task 1: Birimler, potansiyel, hale profilleri, kaynaklı parametreler

**Files:**
- Create: `src/localgroup/physics/units.ts`, `src/localgroup/physics/potential.ts`, `src/config/localgroup.ts`
- Test: `tests/localgroup/potential.test.ts`

**Interfaces:**
- Produces:
  - `units.ts`: kpc, km/s, Gyr, M☉ sistemi. `export const G_KPC = 4.30091e-6` (kpc (km/s)² / M☉), `export const KMS_TO_KPC_PER_GYR = 1.02271`, `export const G_PC = 4.30091e-3`.
  - `potential.ts`:
    - `export interface Nfw { m200: number; c: number }` · `r200(h: Nfw): number` (ρ_crit, H0=67.7) · `nfwMass(h, r)` · `nfwPhi(h, r)` · `nfwAccel(h, x, y, z, out: Float64Array)`
    - `export interface MilkyWay { halo: Nfw; discM: number; discA: number; discB: number; bulgeM: number; bulgeA: number }` (Miyamoto–Nagai disk, Hernquist şişkinlik)
    - `mwPhi(mw, x, y, z): number` · `mwAccel(mw, x, y, z, out)` · `vEsc(mw, r): number` (= √(−2Φ))
    - `projectedNfw(h, R): number` (yüzey yoğunluğu, hacimsel shader'ın CPU karşılığı, Task 8 testleri için)
  - `config/localgroup.ts`: `export interface Sourced<T> { value: T; err?: T; ref: string; arxiv: string }` · `export const HALOS: Record<'mw'|'m31'|'m33'|'lmc', { nfw: Sourced<Nfw>; posKpc: [number,number,number] }>` · `export const MW: Sourced<MilkyWay>` · Galaktosentrik koordinatlar (Güneş x=−8.18 kpc). Değerler: Samanyolu Cautun+2020, LMC Erkal+2019 (~1.4×10¹¹), M31 ve M33 için builder yayımlanmış bir değer seçer ve kaynağını yazar.

- [ ] **Step 1: Failing testler**
  - `nfwMass(h, r200(h))` ≈ `h.m200` (göreli hata < 1e-6).
  - `nfwAccel` sayısal gradyanla (−∂Φ/∂r, merkezi fark) uyuşur, 3 yarıçapta göreli hata < 1e-4.
  - `vEsc(MW.value, 8.2)` 500–600 km/s arasında (Güneş civarı gözlem ~530–580).
  - `nfwPhi(h, 0)` ve `projectedNfw(h, 0)` sonlu (r=0'da NaN yok; çekirdekte r'yi 1e-4 kpc'ye sıkıştır).
- [ ] **Step 2:** `npm test` → yeni testler FAIL.
- [ ] **Step 3:** Modülleri yaz.
- [ ] **Step 4:** `npm test` → PASS; `npm run typecheck` temiz.
- [ ] **Step 5:** `git checkout -b lg-evidence` (ilk görevde), commit `localgroup: units, potentials, sourced halo parameters`.

### Task 2: Zamanlama argümanı ve Wolf tahmincisi

**Files:**
- Create: `src/localgroup/physics/timing.ts`, `src/localgroup/physics/wolf.ts`
- Test: `tests/localgroup/timing.test.ts`, `tests/localgroup/wolf.test.ts`

**Interfaces:**
- Produces:
  - `timingOrbit(mSun: number, tGyr: number, eta: number): { rKpc: number; vKms: number; tGyr: number }` — radyal Kepler, parametrik: r = A(1−cos η), t = B(η − sin η), A³ = G M B², v = (A/B)·sin η/(1−cos η).
  - `timingMass(rKpc: number, vKms: number, tGyr: number): { mSun: number; eta: number } | null` — yaklaşan dal (η ∈ (π, 2π)); önce r/(v t) ile η bulunur (bisection), sonra M. Çözüm yoksa (v ≥ 0 ya da kök yok) `null`.
  - `timingCurve(mSun, tGyr, n): Float64Array` — [t, r] çiftleri, grafik için.
  - `wolfMass(sigmaKms: number, rhPc: number): number` — M½ = 3σ²·r½/G_PC, r½ = 4/3·R_h. `massToLight(m: number, mv: number): number` (L = 10^(−0.4(M_V − 4.83)), M½ için L/2).
- [ ] **Step 1: Failing testler**
  - `timingMass(770, -109, 13.8)` → 3.5e12 < M < 5.5e12 (Li & White 2008, van der Marel+2012 aralığı).
  - Gidiş-dönüş: `timingOrbit(m.mSun, 13.8, m.eta)` → rKpc 770 ± 0.5, vKms −109 ± 0.1.
  - `timingMass(770, +20, 13.8)` → `null`; `timingMass(770, -109, 0)` → `null`.
  - `wolfMass(9.1, 221)` ≈ 1.70e7 (± %2) (Draco).
  - `massToLight(wolfMass(3.7, 29), -1.5)` > 1000 (Segue 1).
- [ ] **Step 2–4:** FAIL → yaz → PASS + typecheck.
- [ ] **Step 5:** Commit `localgroup: timing argument and Wolf mass estimator`.

### Task 3: Kaçış hızı sınırı, yörünge integratörü, Sagittarius püskürtmesi

**Files:**
- Create: `src/localgroup/physics/integrate.ts`, `src/localgroup/physics/escape.ts`, `src/localgroup/physics/stream.ts`
- Test: `tests/localgroup/escape.test.ts`, `tests/localgroup/stream.test.ts`

**Interfaces:**
- Consumes: Task 1 `MilkyWay`, `mwAccel`, `vEsc`, `HALOS.lmc`.
- Produces:
  - `leapfrog(state: Float64Array, accel: (x,y,z,out)=>void, dtGyr: number, steps: number, onStep?: (i)=>void): void` — state [x,y,z,vx,vy,vz] (kpc, kpc/Gyr), KDK.
  - `minHaloMassBound(rKpc: number, vKms: number, mw: MilkyWay): number | null` — `vEsc ≥ v` için en küçük `halo.m200` (bisection 1e10–1e13); bulunamazsa `null`.
  - `sprayStream(opts: { mw: MilkyWay; lmcM?: number; progenitor: Float64Array; progM: number; tBackGyr: number; nPerStep: number }): { stars: Float32Array; prog: Float32Array }` — progenitor geriye integre edilir, sonra ileri; her adımda iç/dış Lagrange noktalarından (r_t = (G m / (Ω² − ∂²Φ/∂r²))^(1/3)) parçacık bırakılır (Fardal+2015 düzeni). LMC verilirse hareket eden Plummer olarak eklenir (LMC yörüngesi de geriye integre).
  - Sgr bugünkü faz-uzayı ve kütlesi `config/localgroup.ts` içinde `SGR` (Vasiliev & Belokurov 2021; builder değerleri makaleden doğrular).
- [ ] **Step 1: Failing testler**
  - Statik `MW` içinde dairesel yörünge 2 Gyr `leapfrog` (dt 1e-3) → enerji göreli sapma < 1e-4.
  - `minHaloMassBound(260, 200, MW.value)` sonlu ve `vEsc` ile tutarlı: o kütlede `vEsc(260)` ≥ 199.9, kütlenin %95'inde < 200.
  - `minHaloMassBound(260, 5000, ...)` → `null`.
  - `sprayStream` (nPerStep 2, tBack 3) → stars uzunluğu > 0, tüm değerler sonlu; parçacıkların progenitöre açısal uzaklık medyanı > 20°; süre < 200 ms (node, gevşek sınır).
- [ ] **Step 2–4:** FAIL → yaz → PASS + typecheck.
- [ ] **Step 5:** Commit `localgroup: escape bound, leapfrog, Sagittarius particle spray`.

### Task 4: M31 yörünge topluluğu + worker + en-son-istek

**Files:**
- Create: `src/localgroup/physics/ensemble.ts`, `src/localgroup/latest.ts`, `src/localgroup/lg.worker.ts`, `src/localgroup/compute.ts`
- Test: `tests/localgroup/ensemble.test.ts`, `tests/localgroup/latest.test.ts`

**Interfaces:**
- Produces:
  - `ensemble.ts`: `export interface EnsembleInput { seed: number; n: number; tEndGyr: number }` · `runEnsemble(inp): { mergedFrac: number; tracks: Float32Array /* n × steps × 3 (M31−MW ayrımı kpc) */; merged: Uint8Array; steps: number }`. Cisimler: MW, M31, M33, LMC; Plummer-yumuşatılmış nokta kütleler + Chandrasekhar dinamik sürtünmesi (lnΛ builder seçer, kaynağıyla). Başlangıç değerleri ve hataları `config/localgroup.ts` `M31_OBS` (van der Marel+2019 / Salomon+2021 öz hareket; kütleler Task 1). Birleşme: ayrım < 20 kpc ve bağıl hız < 50 km/s. Rastgelelik tohumlu (mulberry32).
  - `latest.ts`: `createLatest<I, O>(post: (id: number, inp: I) => void): { request(inp: I): Promise<O | null>; resolve(id: number, out: O): void }` — yeni istek gelince önceki bekleyenler `null` ile çözülür; eski id'li yanıtlar atılır.
  - `lg.worker.ts`: mesajlar `{ id, kind: 'stream' | 'ensemble', input }` → `{ id, output }`.
  - `compute.ts`: `stream(inp)`, `ensemble(inp)` — `createLatest` üstünde tek worker; `dispose()`.
- [ ] **Step 1: Failing testler**
  - `runEnsemble({seed:1,n:64,tEndGyr:10})` iki kez → aynı `mergedFrac` (tohum).
  - Hataları sıfır ve teğet hızı 0 olan özel girişle (config'i geçersiz kılan `overrides` parametresi) → birleşir.
  - Varsayılan girişle `n:200` → 0.2 < mergedFrac < 0.8 (Sawala+2025 ~0.5; dışına çıkarsa builder lnΛ ve hale kütlelerini kaynağa göre gözden geçirir, testi gevşetmez).
  - `latest`: üç `request` art arda, yalnız üçüncüsü çözülürse ilk ikisi `null`, üçüncüsü çıktıyı alır; birinci id'nin geç gelen yanıtı yok sayılır.
- [ ] **Step 2–4:** FAIL → yaz → PASS + typecheck. `n:200, tEnd 10` node'da < 1 s.
- [ ] **Step 5:** Commit `localgroup: M31 orbit ensemble, latest-wins worker`.

### Task 5: Veri: cüce kataloğu, Sagittarius üyeleri, Magellan Akıntısı

**Files:**
- Create: `scripts/build-lg-evidence.mjs`, `src/data/generated/lgevidence.json`, `public/data/localgroup/sgr.bin`, `public/data/localgroup/ms.bin`
- Modify: `package.json` (`"lg:data": "node scripts/build-lg-evidence.mjs"`), `docs/CREDITS.md`
- Test: `tests/localgroup/lgdata.test.ts`

**Interfaces:**
- Produces:
  - `lgevidence.json`: `{ dwarfs: { id, name, sigma, eSigma, rhPc, mv, distKpc, posKpc: [x,y,z], host: 'mw'|'m31'|'none', ref }[], sources: string[] }`. McConnachie 2012 VizieR J/AJ/144/4 tam tablo (σ_*, R_h, M_V, D); güncel değeri olan cüceler için builder daha yeni derleme kullanabilir (kaynak her satırda). `id`ler mevcut `localgroup.json` id'leriyle eşleşir (fotoğraflı olanlar).
  - `sgr.bin`: Float32 [x,y,z (kpc, galaktosentrik)] × N, Gaia tabanlı yayımlanmış Sgr üye kataloğu (Vasiliev & Belokurov 2021 ya da Antoja+2020); ≤ 1 MB.
  - `ms.bin`: Float32 [x,y,z,NHI] × N, Magellan Akıntısı izi (Nidever+2010 ya da HI4PI türevi); mesafe varsayımı (ör. 55 kpc) json'da `msDistanceNote` olarak yazılır ve sahnede gösterilir.
  - İndirmeler `assets-src/localgroup-evidence/` önbelleğine; mevcut `cached()` deseni (VizieR hata sayfasını reddeden) kullanılır.
- [ ] **Step 1: Failing test** — json'da Draco, Segue 1, Fornax, Leo I var; σ > 0, rhPc > 0; `posKpc` sonlu; `sgr.bin` uzunluğu 3'e bölünür ve > 1000 yıldız.
- [ ] **Step 2:** `npm run lg:data` çalıştır; çıktı boyutlarını yaz.
- [ ] **Step 3:** `npm test` → PASS.
- [ ] **Step 4:** Commit `localgroup: dwarf kinematics, Sgr members, Magellanic Stream data`.

### Task 6: N-cisim bake: LMC düşüşü ve M31 vitrini

**Files:**
- Create: `scripts/bake-localgroup.ts`, `src/localgroup/bake/nbody.ts`, `public/data/localgroup/lmc.bin`, `public/data/localgroup/m31.bin`
- Modify: `package.json` (`"bake:lg": "node scripts/bake-localgroup.ts"`), `src/ui/darkmatter/bake/format.ts` yalnız gerekirse (yeni `kind` değerleri: 0 KM, 1 yıldız, 2 LMC/M31 parçacığı)
- Test: `tests/localgroup/bake.test.ts`

**Interfaces:**
- Consumes: Task 1 potansiyelleri (başlangıç koşulları), mevcut `encodeBake/decodeBake`, `groupRange`.
- Produces:
  - `nbody.ts`: `sampleNfw(h: Nfw, n: number, rng): Float32Array` (pos+vel, Eddington ya da Jeans izotropik), `stepTree(state, masses, dt, theta, eps)` (Barnes–Hut; `src/ui/lab/scenes/galaxy.worker.ts` içindeki ağaç fonksiyonu ortak bir modüle taşınıp ikisi de onu kullanır).
  - `lmc.bin`: canlı Samanyolu halesi (+ sabit disk/şişkinlik potansiyeli) ve LMC halesi parçacıkları; −2 Gyr → bugün; gruplar `mwHalo`, `lmc`; ek kanal `rho` (CIC δρ/ρ, mevcut `density.ts`). Son karede LMC konumu gözlenen konuma (~50 kpc) yakın olacak şekilde başlangıç geriye integrasyonla seçilir.
  - `m31.bin`: MW + M31 haleleri ve yıldız diskleri; bugün → +10 Gyr; topluluğun medyan yörüngesine yakın tek örnek (Task 4 `runEnsemble` ile seçilir; seçilen örneğin birleşip birleşmediği header'a yazılır ve sahnede söylenir).
  - Toplam ≤ 30 MB; parçacık sayısı builder seçer (Iris Xe çizim bütçesi: ParticleLayer ölçümüyle).
- [ ] **Step 1: Failing testler**
  - `sampleNfw` 20k parçacık: yarıçap içindeki kütle `nfwMass` ile %3 içinde (0.5, 1, 2 r_s); virial oranı 2K/|W| 0.9–1.1.
  - Küçük bake (N 2000, 50 adım) → `decodeBake(encodeBake(...))` gidiş-dönüş; tüm konumlar sonlu.
  - `decodeBake` bozuk sihirli sözcükte hata atar (mevcut davranış; zaman modu bunu yakalar).
- [ ] **Step 2–3:** FAIL → yaz → PASS.
- [ ] **Step 4:** `npm run bake:lg` çalıştır (uzun sürebilir; `run_in_background`); son karede LMC izi δρ/ρ haritasında LMC'nin arkasında görünüyor mu, kontrol görüntüsü (PNG) üret ve bak. Dosya boyutlarını yaz.
- [ ] **Step 5:** Commit `localgroup: N-body bakes for LMC infall and M31 encounter`.

### Task 7: Sahne kabuğu, giriş/çıkış, galaksiler

**Files:**
- Create: `src/localgroup/LocalGroupScene.ts`, `src/localgroup/render/Galaxies.ts`, `src/localgroup/scene.css`
- Modify: `src/ui/UniverseHud.ts` (Yerel Grup ölçeğinde "Yerel Grup'a gir" düğmesi; Kanıtlar menüsüne "Yerel Grup" başlığı ve 6 satır — Task 11'de doldurulur), `src/universe/UniverseView.ts` (`enterLocalGroup(): Promise<void>` — mevcut `flyTo` ile Yerel Grup merkezine uçuş, sonra çözülme), `src/main.ts` (bağlama)

**Interfaces:**
- Consumes: `Stage` (`src/ui/darkmatter/render/Stage.ts`), `localgroup.json` + `public/textures/localgroup/*.webp`, Task 1 `HALOS`.
- Produces:
  - `export class LocalGroupScene { open(opts?: { stop?: StopId; mode?: 'now' | 'time' }): Promise<void>; close(): void; readonly stage: Stage | null; onClose: (() => void) | null }` — tam ekran kök `.lg-scene` (Film kökünün deseni), Stage `fov 40`, kamera uzaklığı 30–2500 kpc, OrbitControls sınırları buna göre. Esc / "Evrene dön" kapatır; kapanınca Stage `dispose`, `onClose` → UniverseHud haritayı Yerel Grup ölçeğinde bırakır.
  - `export type StopId = 'timing' | 'dwarfs' | 'leo1' | 'sgr' | 'lmcwake' | 'm31future'`
  - `Galaxies`: fotoğraf dörtgenleri (mevcut `UniverseModel.photos` bazı: batı/kuzey/eve-doğru, Samanyolu'ndan görülen yüz), Samanyolu `DISC_IMAGE`, etiketler; boyutlar `widthPc`'den kpc'ye.
  - Üst çubukta katman etiketi: "Gözlem" / "Simülasyon".
- [ ] **Step 1:** Yaz. Dev sunucuda haritadan gir: uçuş → çözülme → sahne; galaksiler doğru boyut/konumda (M31 ~770 kpc, LMC ~50 kpc).
- [ ] **Step 2: Doğrulama (Review Focus 4)** — 10 kez gir/çık; konsolda "Too many active WebGL contexts" yok; çıkışta ana motor çalışıyor (`window.__dmStage` yok, harita kare çiziyor).
- [ ] **Step 3:** `npm run typecheck`, `npm test` temiz. Commit `localgroup: scene shell, entry from the universe map`.

### Task 8: Hacimsel haleler ve röntgen merceği

**Files:**
- Create: `src/localgroup/render/HaloVolume.ts`, `src/shaders/localgroup/halo.vert`, `src/shaders/localgroup/halo.frag`, `src/localgroup/render/XRayLens.ts`
- Test: `tests/localgroup/halo.test.ts`

**Interfaces:**
- Consumes: Task 1 `Nfw`, `r200`, `projectedNfw`.
- Produces:
  - `HaloVolume`: her hale için virial küresini kaplayan küre; fragment'ta ışın yürütme (sabit adım sayısı kalite ön ayarından: low 24, medium 40, high 64), ρ(r) NFW, birikim ∫ρ dl, log eşleme, soğuk mavi; virial kabuğu fresnel kenar. Uniform `uLens: vec3 (ekran x, y, yarıçap px)`, `uLensBoost`.
  - `XRayLens`: imleç/parmak izleyen daire (X tuşu aç/kapa; dokunmatikte sürükle); içinde hale opaklığı ×3, galaksi dörtgenleri ve yıldızlar sönük; kenarında ince çizgi ve "yalnız karanlık madde" etiketi.
  - `export function lineIntegralNfw(h: Nfw, b: number, steps: number): number` (shader'ın CPU ikizi, test için; aynı adım düzeni).
- [ ] **Step 1: Failing test** — `lineIntegralNfw(h, R, 400)` `projectedNfw(h, R)` ile %2 içinde (R = 0.1, 1, 2 r_s); R=0'da sonlu.
- [ ] **Step 2–4:** FAIL → yaz → PASS. Shader'da NaN kuralları; atomik yazım.
- [ ] **Step 5: Doğrulama** — Iris Xe medium tam ekran, dört hale görünürken ≤ 16 ms/kare (gerçek kare süresi); 390 px dokunmatik öykünmede mercek sürüklenir (Review Focus 5).
- [ ] **Step 6:** Commit `localgroup: volumetric halos and X-ray lens`.

### Task 9: Durak paneli ve canlı duraklar 1–4

**Files:**
- Create: `src/localgroup/stops/Panel.ts`, `src/localgroup/stops/timing.ts`, `src/localgroup/stops/dwarfs.ts`, `src/localgroup/stops/leo1.ts`, `src/localgroup/stops/sgr.ts`, `src/localgroup/stops/massBar.ts`, `src/localgroup/render/Streams.ts`
- Test: `tests/localgroup/massBar.test.ts`

**Interfaces:**
- Consumes: Task 2–4 fizik ve `compute.ts`; `src/ui/lab/plot.ts` (`plot`, `Axis`, `Series`); `src/ui/lab/physics.ts` (`sci`, `num`); Task 5 verisi.
- Produces:
  - `export interface Stop { id: StopId; title: string; label: 'gözlem' | 'simülasyon'; camera: { target: [number,number,number]; distKpc: number; dir: [number,number,number] }; mount(el: HTMLElement, scene: LocalGroupScene): () => void }`
  - `Panel`: sağda E dili panel; bölümler sırayla: Gözlem · Denklem · Hesapla (kaydırıcı + canlı grafik) · "Görünen / gereken kütle" çubuğu · Kaynak (ref + arXiv bağlantısı). Önceki/sonraki durak düğmeleri; kamera `Stage` üstünde gsap ile poza uçar.
  - `massBar(visible: number, required: number | null): string` — logaritmik iki çubuk + oran metni; `required === null` → "bu değerlerle çözüm yok".
  - Duraklar: zamanlama (kaydırıcı M, `timingCurve` grafiği, bugünkü (r,v) noktası, `timingMass` sonucu); cüceler (liste + seçilen cüce sahnede vurgulanır, `wolfMass`, M/L); Leo I (`vEsc(r)` eğrisi + Leo I noktası, kaydırıcı hale kütlesi, `minHaloMassBound`); Sagittarius (kaydırıcı hale kütlesi + LMC kütlesi, `compute.stream`, `Streams` model parçacıkları ve Gaia üyeleri iki ayrı tonda).
  - `Streams`: ParticleLayer ile `sgr.bin` (gözlem) ve model parçacıkları; `ms.bin` Magellan Akıntısı (NHI ∝ parlaklık).
- [ ] **Step 1: Failing test** — `massBar(1e11, 4.5e12)` oran metninde "45" geçer; `massBar(1e11, null)` "çözüm yok" içerir; NaN/Infinity metinde yok.
- [ ] **Step 2–4:** FAIL → yaz → PASS.
- [ ] **Step 5: Doğrulama** — her kaydırıcıyı uçtan uca hızla sürükle: grafik takılmaz, NaN görünmez (Review Focus 1, 2); 390 px'te panel alt sayfaya iner ve taşmaz (Review Focus 5).
- [ ] **Step 6:** Commit `localgroup: evidence panel and live stops 1-4`.

### Task 10: Zaman modu ve duraklar 5–6

**Files:**
- Create: `src/localgroup/TimeMode.ts`, `src/localgroup/stops/lmcwake.ts`, `src/localgroup/stops/m31future.ts`, `src/localgroup/render/EnsembleTracks.ts`

**Interfaces:**
- Consumes: Task 6 `lmc.bin`, `m31.bin` (`decodeBake`, `ParticleLayer.setFrames/setVisibility`), Task 4 `compute.ensemble`, Task 9 `Stop`/`Panel`.
- Produces:
  - `TimeMode`: `enter(which: 'lmc' | 'm31'): Promise<void>`, `exit()`, kaydırıcı (Gyr; LMC −2→0, M31 0→+10), oynat/durdur; etiket "Simülasyon"; KM parçacıkları mavi, yıldızlar beyaz-altın; LMC için δρ/ρ ile iz vurgusu. Yükleme hatası → Türkçe hata satırı, gözlem katmanına dönüş düğmesi (Review Focus 3).
  - `lmcwake`: Conroy+2021 karşılaştırma metni ve (erişilebilirse) gözlem haritası; dinamik sürtünme formülü.
  - `m31future`: `EnsembleTracks` (her yörünge ince çizgi; birleşenler bir tonda, birleşmeyenler diğerinde), `mergedFrac` sayacı, vitrin simülasyonunun hangi tür örnek olduğu (birleşen/birleşmeyen) yazılı; "kanıt değil, belirsizlik dersi" etiketi.
- [ ] **Step 1:** Yaz.
- [ ] **Step 2: Doğrulama** — `lmc.bin` adını geçici değiştir → hata satırı görünür, gözlem katmanı ve duraklar 1–4 çalışır; geri al. Iris Xe medium zaman modunda ≤ 16 ms/kare.
- [ ] **Step 3:** `npm run typecheck`, `npm test`. Commit `localgroup: time mode, LMC wake and M31 future stops`.

### Task 11: Küçük ölçek kartı, Kanıtlar menüsü, alıştırmalar, kaynaklar

**Files:**
- Create: `src/localgroup/stops/smallScale.ts`
- Modify: `src/ui/UniverseHud.ts` (Kanıtlar menüsünde "Yerel Grup" başlığı altında 6 durak → `scene.open({ stop })`), `src/ui/lab/content.ts` (EXERCISES'e Yerel Grup soruları: zamanlama kütlesi, Draco M½, Leo I sınırı — sayısal kontrol, ipucu, çözüm), `docs/CREDITS.md`

**Interfaces:**
- Consumes: Task 7 `LocalGroupScene.open`, Task 9 `Panel`.
- Produces: `smallScale` kartı — gözlenen MW uydu sayısı (Task 5 json) ile ΛCDM alt-hale öngörüsü (kaynaklı sayı), too-big-to-fail ve uydu düzlemi açıklamaları; güncel durum (geri besleme, sönük cüce keşifleri, tartışma sürüyor) dürüstçe.
- [ ] **Step 1: Failing test** (`tests/localgroup/exercises.test.ts`) — yeni alıştırmaların beklenen cevapları fizik fonksiyonlarıyla hesaplanınca kendi toleransları içinde (ör. Draco sorusu cevabı = `wolfMass(9.1, 221)` ± tolerans).
- [ ] **Step 2–4:** FAIL → yaz → PASS.
- [ ] **Step 5:** Commit `localgroup: small-scale card, evidence menu, exercises, credits`.

### Task 12: Son doğrulama

- [ ] **Step 1:** `npm test`, `npm run typecheck`, `npm run build` temiz.
- [ ] **Step 2:** Iris Xe 1920×1080 medium: gözlem katmanı, her durak, zaman modu → gerçek kare süreleri tablosu.
- [ ] **Step 3:** NVIDIA high/ultra (scratchpad gpu-probe): sahne siyah değil, konsol temiz.
- [ ] **Step 4:** Review Focus 1–5 maddelerini sırayla elle dene; sonuçları yaz.
- [ ] **Step 5:** Ekran görüntüleri `docs/screenshots/localgroup-*.png`; commit `localgroup: verification screenshots`. Birleştirme kararı kullanıcıya (superpowers:finishing-a-development-branch).
