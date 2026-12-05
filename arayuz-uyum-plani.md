# Mangastik — Alt Sayfa Arayüz Uyumu & Mobil Uyumluluk Planı (`arayuz-uyum-plani.md`)

> **Hedef:** Ana sayfaya (`src/app/page.tsx`) **dokunmadan**, sitenin geri kalan tüm sayfalarını, paylaşılan bileşenlerini, koyu temasını ("Gece Baskısı") ve mobil/tablet deneyimini ana sayfanın **"Haftalık Manga Dergisi"** tasarım diliyle %100 uyumlu hale getirmek.
> **Kapsam:** Ana sayfa hariç tüm **40 rota / layout / durum dosyası**, **36 arayüz bileşeni** ve **2 temel stil dosyası** (`src/app/globals.css`, `src/app/library.css`).
> **Durum:** Tamamlandı — Faz 1–8 uygulandı; `typecheck`, `test` (113/113) ve `build` doğrulandı.

---

## 0. Uygulayıcı Ajan İçin Kesin Kurallar ve Tasarım Kısıtları

1. **Ana Sayfayı Koru:** `src/app/page.tsx` ve ona ait `.mag-cov`, `.mag-mast`, `.mag-panels`, `.mag-bl`, `.mag-drop`, `.mag-row`, `.mag-sets`, `.mag-bot` sınıflarının masaüstü ve mobil görünümünde **sıfır görsel regresyon** olmalıdır. Paylaşılan kabuk (`SiteChrome`, `globals.css`) değiştiğinde ana sayfa birebir aynı görünmeye devam etmelidir.
2. **Tek Faz, Tek Doğrulama:** Her faz bağımsızdır; her fazın sonunda `npm run typecheck`, `npm test` ve `npm run build` hatasız geçmelidir.
3. **Next.js 16.5 / Tailwind v4 Kuralı:** `params` ve `searchParams` her zaman `Promise` olarak `await` edilir; koyu tema seçicisi `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *))` olarak `globals.css` içindedir.
4. **Haftalık Manga Dergisi Tasarım Yasaları (Tüm Alt Sayfalarda Zorunlu):**
   - **Sıfır Yuvarlama (Keskin Baskı Köşeleri):** Kartlar, kapaklar, butonlar, sekmeler, rozetler, inputlar, çekmeceler ve modallar **`border-radius: 0` (veya en fazla `2px`)** kullanır. `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-full` kaldırılır. *İstisna:* Yalnızca dairesel liste kapağı (`.mag-th`), konuşma balonu (`.mag-bl`), kâğıt/renk tonu seçici noktaları ve canlı durum noktası dairesel olabilir.
   - **Düz Baskı Estetiği (Cam/Bulanıklık Yok):** `backdrop-blur-*`, yumuşak gradyanlar ve bulanık `shadow-md`/`shadow-xl`/`shadow-2xl` kaldırılır. Hiyerarşi; **tam genişlik renkli kâğıt bantları** (`.mag-pk`, `.mag-yl`, `.mag-bu`, `.mag-gn`, `.mag-wh`, `.mag-bot`, `.mag-cov`), **2px–3px sert çerçeveler** (`currentColor` / `var(--mag-border)`), **tipografi ölçeği** ve **hover renk tersine çevirme / alt çizgi** ile kurulur.
   - **Fiyat Tipografisi = `font-display` (`Dela Gothic One`):** Ana sayfadaki `.mag-pr` ve `.mag-pp` ile uyumlu olarak **tüm ürün/seri/ilan/toplam fiyatları `font-display` ile** gösterilir. `font-mono` yalnızca ISBN, sipariş kodu, affiliate URL şablonu ve teknik veriler için saklanır.
   - **Faux-Bold Yasağı:** `Dela Gothic One` yalnızca `400` ağırlığında yüklenir (`src/app/layout.tsx:10`). `font-display` kullanılan hiçbir öğeye `font-bold` veya `font-semibold` eklenmez (`font-normal` / weight `400`); aksi halde tarayıcı sahte kalınlaştırma yaparak harfleri bozar.
   - **Renk Token Disiplini:** Hardcoded eski renkler (`#ffdc00`, `#c90d18`, `#d6372a`, `#15803d`, `#b45309`, `#1d4ed8`, `#e0594d`, `bg-amber-400/95`, `text-stone-950`, `accent-amber-700` vb.) kaldırılır; yalnızca `globals.css` dergi değişkenleri ve semantik rozet sınıfları kullanılır.
5. **Mobil Arayüz Yasaları (Tüm Fazlarda Zorunlu):**
   - **iOS Auto-Zoom Önleme:** Mobil görünümde (`< 768px`) tüm `<input>`, `<select>`, `<textarea>` öğeleri en az **`16px` (`text-base md:text-sm`)** yazı boyutunda olmalıdır.
   - **Dokunma Hedefleri:** Tüm etkileşimli buton, sekme, ok, kapatma ve filtre öğeleri mobilde en az **`40px × 40px`** (tercihen `44px`) dokunma alanına sahip olmalıdır.
   - **Alt Bar Çakışma Yasağı:** `MobileBar` (`fixed bottom-0 z-50 md:hidden`, görünürlük `< 768px`) hiçbir sayfa içeriğini, altbilgiyi veya açılır filtre/modal çekmecesini örtmemelidir.
   - **Yatay Taşma Yasağı:** `360px` genişliğinde hiçbir sayfada `document.documentElement.scrollWidth > window.innerWidth` olmamalıdır.
   - **Safe-Area Desteği:** Sabit alt çubuk ve tam ekran/alttan açılan çekmeceler `env(safe-area-inset-bottom)` ve `dvh` (`max-h-[88dvh]`, `max-h-[92dvh]`) kullanmalıdır.

---

## 1. Mevcut Durum Denetimi: Ana Sayfa vs. Alt Sayfalar

### 1.1 Görsel & Mimari Tutarsızlıklar

| Alan | Ana Sayfa (`src/app/page.tsx`) | Mevcut Alt Sayfalar | Planlanan Hedef |
|---|---|---|---|
| **Sayfa Kabuğu (`SiteChrome.tsx:81`)** | `<main className="flex-1">` ile kenardan kenara renkli kâğıt şeritleri | `<main className="wrap flex-1 py-5 md:py-9">` içine hapsedilmiş; tek düz beyaz/koyu zemin | Tüm sayfalarda tam genişlik `<main className="flex-1">`; her alt sayfada renkli dergi başlık bandı + `.mag-sec` bölümleri |
| **Kart & Yüzey Stili** | Düz `.mag-it` + `3px solid currentColor` kapak (`.mag-cv`), `.mag-toc` çizgili liste, `.mag-sets` ortak çerçeveli ızgara | `.glass` / `.glass-card` (4px gölgeli kutular), 132× `rounded-full`, 32× `rounded-2xl`, 29× `rounded-xl`, 11× `rounded-lg`, 3× `backdrop-blur-*` | Keskin `0–2px` köşeli `.mag-panel`, `.mag-it`, `.mag-toc`, `.mag-sets` primitifleri; `backdrop-blur` ve yumuşak gölge sıfır |
| **Fiyat Tipografisi** | `Dela Gothic One` (`.mag-pr`, `.mag-pp`, `.mag-bl b`) | 14+ dosyada `font-mono` (JetBrains Mono) | Tüm fiyatlar `font-display` (`.mag-pr` / `.mag-pp`) |
| **Başlık Ağırlığı** | `font-family: var(--font-display); font-weight: 400;` | `font-display font-bold` / `font-semibold` (faux-bold) | Tüm `font-display` başlıklarında `font-weight: 400` |
| **Rozetler & Etiketler** | Köşeye sıfır oturan keskin `.mag-tag` (`--mag-pk-tag-bg`) | `rounded-full` haplar + hardcoded `bg-amber-400/95`, `bg-[#15803d]`, `bg-[#b45309]` | Keskin köşeli semantik `.mag-badge` ve `.mag-tag` sınıfları |
| **Arama Çubuğu** | `.mag-sf` (`3px solid`, keskin input + siyah/sarı blok buton) | `SearchForm` `variant="default"` → `.glass-pill` + içe gömülü buton; takvim/keşfet → `rounded-full` input | Tüm sayfalarda `.mag-sf` ve `.mag-input` standartları |
| **Form / Giriş Sayfaları** | Dengeli `.mag-in` düzeni | `.narrow` (`max-width: 30rem`) ortalanmamış, masaüstünde sola yapışık, çerçevesiz | Ortalanmış (`mx-auto`) dergi kâğıdı form kartları + başlık şeridi |
| **Altbilgi Boşluğu (`SiteChrome.tsx:85`)** | Kırmızı `.mag-ft` son şeride bitişik | Alt sayfalarda `mt-14` ile beyaz boşluk bırakıyor | Tam genişlik şeritlerle bitişik, ek boşluk yok |
| **Ölü Kod / Tanımsız CSS** | Temiz | `src/components/AutoCarousel.tsx` (kullanılmıyor), `PriceChart.tsx:31` `.book-h` (tanımsız CSS) | Ölü bileşen ve tanımsız sınıf temizlenecek |

### 1.2 Tespit Edilen Kritik Mobil Sorunlar (Kod Referanslı)

1. **[KRİTİK] Filtre Çekmecesi × Mobil Alt Bar Çakışması (`src/components/FilterPanel.tsx:50-52` vs `src/components/MobileBar.tsx:285`):**
   - `FilterPanel` mobilde `fixed inset-x-0 bottom-0 z-40 rounded-t-3xl` olarak açılıyor; `MobileBar` ise `z-50` ile **onun üstünde** kalıyor. **"Sonuçları göster" butonu alt barın altında kalarak tıklanamıyor.**
2. **[KRİTİK] `641px–767px` Kırılım Boşluğunda Altbilgi Örtüşmesi (`src/app/globals.css:967,1016` vs `src/components/MobileBar.tsx:285`):**
   - `MobileBar` `md:hidden` (`< 768px`) boyunca görünürken `.mag-ft { padding-bottom: 104px; }` yalnızca `@container (max-width: 640px)` içinde tanımlı. `641px–767px` genişlikteki cihazlarda alt bar altbilgiyi ve son içerikleri kapatıyor.
3. **[YÜKSEK] Mobilde Çift Navigasyon ve Yapışkan Üst Çubuk Yükseklik Kaybı (`src/components/SiteChrome.tsx:38-67`, `src/app/globals.css:890-905`):**
   - Alt sayfalarda `mag-topbar-sticky` mobilde 2 satıra (`marka + aksiyonlar` + altta yatay `<nav>`) yayılarak ~98px yapışkan alan tutuyor; altta da ~72–88px `MobileBar` var. 667px telefon ekranının **~%28'i sabit çubuklara** gidiyor ve aynı linkler iki yerde tekrar ediyor.
4. **[YÜKSEK] iOS Otomatik Yakınlaştırma (Auto-Zoom) Tetikleyen `< 16px` Form Elemanları:**
   - `CalendarView.tsx:400,407` (`text-xs` arama input ve yayınevi select),
   - `DiscoverExplorer.tsx:153,185,196` (`text-xs` sıralama select ve Min/Max TL input),
   - `BookActions.tsx` + `library.css:139` (`.alarm input` `0.95rem` ≈ `15.2px`),
   - `PersonalNotebook.tsx:617` (`text-xs` font select),
   - `ListingActions.tsx:218`, `MarketDashboard.tsx:334` (`text-xs` input/textarea).
5. **[YÜKSEK] Yetersiz Dokunma Hedefleri (`< 40px`):**
   - `VolumeDetailView.tsx:219,229` (`h-6 w-6` = 24px cilt sayfalama okları),
   - `PersonalNotebook.tsx:664,681,845,919` (`h-6 w-6` = 24px boyut/döndürme tutamaçları, `py-0.5 text-[11px]` düğmeler),
   - `SellWizard.tsx:549` (`h-6 w-6` fotoğraf silme),
   - `SeriesCompleter.tsx`, `DiscoverExplorer.tsx`, `CalendarView.tsx` içindeki `py-1 text-[11px]` çipler (~26px yükseklik).
6. **[YÜKSEK] `PersonalNotebook.tsx` Mobil Tuval ve Modal Sorunları (`src/components/PersonalNotebook.tsx:470-935`):**
   - Tuval üzerinde sürükleme/döndürme/boyutlandırma (`onPointerDown`) yapılırken `touch-action: none` eksik → mobilde sayfa kaymasıyla çakışıyor.
   - Modal `max-h-[92vh]` (iOS dinamik adres çubuğu için `dvh` olmalı); 3 katmanlı araç çubuğu mobilde tuvalin yarısını yutuyor.
   - `PersonalBookcase.tsx:169-187`: Dar kitap sırtları (`spineSize`) dokunmayı zorlaştırıyor.
7. **[ORTA] Dar Ekranda Yerleşim Sıkışmaları ve Taşmalar:**
   - `BookActions.tsx:138-168` & `library.css:133-137`: `.alarm` mutlak konumlu (`position: absolute; left: 0`), mobilde sağa taşma riski taşıyor.
   - `VolumeDetailView.tsx:452-515`: Mağaza satırında uzun ad + çoklu rozet + fiyat + `Git ›` yan yana 360px'de sıkışıyor.
   - `SeriesCompleter.tsx:105`: Mobilde `order-1` ile tüm mağaza sepeti bloğu ciltlerin üstüne binerek 2–3 ekran kaydırma gerektiriyor; `window.open` döngüsü (`İlk 5 cildi aç`) mobil pop-up engelleyicisine takılıyor.
   - `haberler/[slug]/page.tsx:191`: `md:grid-cols-6` (`768px` tablette 6 sütun ≈ 110px kartlar — çok dar).
   - `haberler/[slug]/page.tsx:166-183`: İlgili seri kartındaki `Seriye git ›` butonu mobilde seri başlığını 8–10 karaktere sıkıştırıyor.
   - `CalendarView.tsx:496-530`: Liste satırında tek satır `truncate` + rozet + fiyat yüzünden manga adı mobilde kesiliyor.
   - `HeaderSearch.tsx:120`: Genişleyen arama kutusu `1000px–1200px` dar masaüstünde üst menü linkleriyle sıkışıyor.
   - `SellWizard.tsx:702`: `sticky top-20` mobilde `lg:sticky` ile sınırlandırılmamış.
   - `yonetim/eslesmeler:36`, `yonetim/seriler:26`, `yonetim/magazalar:28`, `yonetim/ortaklik:152`: Sabit `w-72` / `min-w-72` / `min-w-64` form alanları 360px ekranda taşıyor.
   - `yonetim/layout.tsx:21`: Aktif sekme (`tab-on` / `aria-current`) hiç işaretlenmiyor.

---

## 2. Alt Sayfalar İçin "Haftalık Manga Dergisi" Tasarım Sistemi Mimarisi

### 2.1 Ana Sayfa ↔ Alt Sayfa Renk Kimliği Eşlemesi

Ana sayfadaki her renkli geri dönüşüm kâğıdı şeridi, kendi alt sayfasının imza başlık rengi olarak devam ettirilecek. Böylece kullanıcı ana sayfadan bir bölüme tıkladığında aynı derginin o renkli sayfasına geçmiş hissi yaşayacak:

| Bölüm / Rota | Başlık Bandı Rengi (Açık / Koyu) | Ana Sayfa Karşılığı | Gövde Şerit Akışı |
|---|---|---|---|
| `/ara` (Arama & İndirimler) | **Pembe kâğıt (`.mag-pk`)** | "Liste fiyatının çok altında" | Pembe başlık + arama/sıralama → Beyaz filtre/sonuç bandı |
| `/manga` (Tüm Seriler) & `/yayinevi`, `/yayinevi/[slug]` | **Sarı kâğıt (`.mag-yl`)** | "Yeni çıkan ciltler" & kitaplık rafı | Sarı başlık + filtre/sekme → Beyaz dergi kataloğu / yayınevi vitrini |
| `/takvim` | **Mavi kâğıt (`.mag-bu`)** | "Aylık takvim" | Mavi başlık + ay/sekme seçici → Beyaz etkileşimli ızgara + `.mag-toc` gün listesi |
| `/haberler` & `/haberler/[slug]` | **Yeşil kâğıt (`.mag-gn`)** | "Manga haberleri" | Yeşil başlık + kaynak şeridi → Beyaz haber akışı / editoryal okuma → İlgili mangalar sarı/beyaz şerit |
| `/kesfet` | **Beyaz / Sarı kâğıt (`.mag-yl`)** | "Başla ve bitir: tamamlanan seriler" | Sarı bütçe & durum keşif paneli → Beyaz tamamlanan seriler ızgarası → **Pembe (`.mag-pk`)** "Gerçek indirimdeki ciltler" şeridi |
| `/oneri-botu` | **Lacivert şerit (`.mag-bot`)** | "Öneri Botu" alt şeridi | Lacivert başlık + sarı vurgu → Beyaz/açık etkileşimli tercih paneli → Sarı/beyaz öneri kartları |
| `/manga/[slug]` (Cilt Detay) | **Kırmızı ince şerit / Beyaz sahne** | Kapak + Fiyat odaklı sahne | Üst konum + cilt seçici → Beyaz 2 sütun ürün sahnesi (`.mag-cv` kapak + dev `font-display` fiyat + `.mag-toc` mağaza satırları) → Beyaz fiyat geçmişi → **Yeşil (`.mag-gn`)** ilgili haberler → (açıksa) Sarı ikinci el şeridi |
| `/seri/[slug]` (Seri & Tamamlama) | **Sarı kâğıt (`.mag-yl`)** seri künyesi | Seri vitrini | Sarı seri künye bandı → Beyaz cilt ızgarası + yapışkan tamamlama sepeti → Pazaryeri bağlantıları → **Yeşil (`.mag-gn`)** ilgili haberler |
| `/kitapligim`, `/kitapligim/takip`, `/kitapligim/alarmlar`, `/raf/[handle]` | **Sarı kâğıt (`.mag-yl`)** / **Kırmızı** raf şeridi | Kitaplık rafı (`--shelf: #fbe27a`) | Sarı başlık + `AccountTabs` + `font-display` istatistikler → Beyaz kitaplık rafı + istek listesi + eksikler |
| `/tara` (Barkod / ISBN) | **Lacivert şerit (`.mag-bot`)** | Yardımcı araç şeridi | Lacivert başlık → Beyaz kamera/ISBN kutusu → Sonuç kartı (sarı raf uyarısı + `font-display` fiyat) |
| `/hesap`, `/giris`, `/kayit`, `/sifre`, `/dogrula` | **Kırmızı dergi şeridi (`.mag-cov`)** kompakt başlık | Dergi kapağı | Ortalanmış beyaz/koyu 3px çerçeveli dergi form kartları |
| `/gizlilik`, `not-found.tsx`, `error.tsx` | **Kırmızı / Lacivert** kompakt başlık | Editoryal baskı | Temiz tek sütun dergi okuma/durum kartı |
| `/ikinci-el/*` | **Sarı (`.mag-yl`) + Lacivert (`.mag-bot`)** | İkinci el pazaryeri | Sarı değer önerisi & arama şeridi → Beyaz ilan ızgarası / detay / 30 sn satış sihirbazı / ücret hesaplayıcı |
| `/yonetim/*` | **Lacivert (`.mag-bot`)** kompakt şerit | Yönetim merkezi | Lacivert başlık + aktif sekme vurgulu nav → Beyaz/koyu yüksek kontrastlı yönetim tabloları |

### 2.2 Yeni Ortak CSS Primitifleri ve Paylaşılan Bileşenler

`src/app/globals.css` içine eklenecek ve eski `.glass*` karmaşasının yerini alacak ortak dergi sınıfları:

- **Sayfa Şeridi & Başlık Bandı:**
  - `.mag-subhero`: Tam genişlik alt sayfa başlık bandı (`padding: 28px 0 32px`, mobilde `20px 0 24px`, `border-bottom: 3px solid var(--mag-border)`). Renk sınıfıyla birleşir: `.mag-subhero.mag-pk`, `.mag-subhero.mag-yl`, `.mag-subhero.mag-bu`, `.mag-subhero.mag-gn`, `.mag-subhero.mag-bot`, `.mag-subhero.mag-cov`, `.mag-subhero.mag-wh`.
  - `.mag-crumb`: Ekmek kırıntısı (`font-size: 13px`, `font-weight: 700`, mevcut renk akışına uyumlu `opacity: 0.85`).
  - `.mag-page-h1`: `font-family: var(--font-display); font-weight: 400; font-size: clamp(26px, 4cqw, 48px); line-height: 1.08; letter-spacing: -0.01em; text-wrap: balance;` (mevcut `.page-title` buna hizalanır).
  - `.mag-band`: Alt sayfa içerik bölümü (`padding: 36px 0 44px`, mobilde `24px 0 32px`), arka plan `.mag-wh` / `.mag-pk` / `.mag-yl` / `.mag-bu` / `.mag-gn` alır; içerde `.mag-in` konteyneri bulunur.
- **Paylaşılan Yüzeyler & Formlar (Sıfır Yuvarlama, Gölgesiz veya Minimal Baskı Hattı):**
  - `.mag-panel` (eski `.glass` / `.glass-strong` revizyonu): `background: var(--c-card); border: 2.5px solid var(--mag-border); border-radius: 0; box-shadow: none;` — vurgulu paneller için `.mag-panel-hard` (`border-width: 3px; box-shadow: 4px 4px 0 var(--mag-border);`, yalnızca birincil özet/aksiyon kutularında ölçülü kullanım).
  - `.mag-input` / `.mag-select`: `border: 2.5px solid var(--mag-border); border-radius: 0; background: var(--mag-sf-bg); color: var(--c-text); min-height: 44px; padding: 0 12px; font-size: 16px;` (`@media (min-width: 768px) { font-size: 14.5px; min-height: 40px; }`).
  - `.mag-tabs`: Mobilde yatay kaydırmalı (`overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity;`) veya sarılabilir, her öğe `min-height: 40px`, `border: 2px solid var(--mag-border)`, aktif sekmede ters kontrast (`background: var(--c-accent); color: var(--c-on-accent)`).
  - `.mag-badge` (keskin köşeli semantik rozetler): `.mag-badge-preorder` (`bg: var(--mag-yellow); color: #15152b`), `.mag-badge-new` (`bg: var(--mag-cover-bg); color: #fff`), `.mag-badge-drop` (`bg: var(--mag-pk-tag-bg); color: var(--mag-pk-tag-ink)`), `.mag-badge-ok` (`bg: var(--mag-gn-bg); color: var(--mag-gn-ink); border: 1.5px solid currentColor`), `.mag-badge-info` (`bg: var(--mag-bu-bg); color: var(--mag-bu-ink); border: 1.5px solid currentColor`), `.mag-badge-muted` (`bg: var(--mag-ink); color: var(--c-bg)`).
  - `.mag-btn` / `.mag-btn-primary` / `.mag-btn-yellow` / `.mag-btn-active` / `.mag-btn-danger`: Hepsi `border-radius: 0`, `border: 2px solid`, `min-height: 40px` (mobilde `42px`), `font-weight: 800`, net hover durumlu.
  - `.mag-drawer`: Mobil alttan açılan dergi çekmecesi (`z-[60]`, `border-top: 3px solid var(--mag-border)`, `border-radius: 0`, `padding-bottom: calc(1rem + env(safe-area-inset-bottom))`, `max-h-[88dvh]`).
- **Yeni İnce Yardımcı Bileşen (`src/components/PageBand.tsx`):**
  - Sunucu ve istemci bileşenlerinde tekrar eden `<section className="mag-subhero mag-..."> <div className="mag-in"> ... </div> </section>` şablonunu tek bir temiz bileşende (`PageHero`, `PageBand`) toplar; breadcrumb, başlık, alt açıklama, sağ aksiyon alanı ve alt sekme yuvası (`footer`) tutarlı hizalanır.

---

## 3. Fazlara Bölünmüş Uygulama Planı

### Faz 1 — Dergi Tasarım Sistemi Temeli, Global Kabuk (`SiteChrome`) ve Mobil Navigasyon Revizyonu

**Amaç:** Ana sayfayı bozmadan tüm alt sayfaların tam genişlik renkli bantlar kullanabilmesini sağlamak, mobil alt bar / üst çubuk çakışmalarını ve kırılım boşluklarını kökten çözmek, paylaşılan çekirdek bileşenleri dergi diline uyarlamak.

**Dokunulacak Dosyalar:**
- `src/app/globals.css`
- `src/app/library.css`
- `src/components/PageBand.tsx` *(yeni)*
- `src/components/SiteChrome.tsx`
- `src/components/MobileBar.tsx`
- `src/components/HeaderSearch.tsx`
- `src/components/AccountMenu.tsx`
- `src/components/ThemeToggle.tsx`
- `src/components/SearchForm.tsx`
- `src/components/StoreLogo.tsx`
- `src/components/Cover.tsx`
- `src/components/AdBanner.tsx`
- `src/components/AutoCarousel.tsx` *(silinecek — hiçbir yerde kullanılmıyor)*

**Masaüstü & Tasarım Uyum Adımları:**
1. **`globals.css` & `library.css` Güncellemesi:**
   - Bölüm 2.2'deki `.mag-subhero`, `.mag-band`, `.mag-crumb`, `.mag-page-h1`, `.mag-panel`, `.mag-panel-hard`, `.mag-input`, `.mag-select`, `.mag-tabs`, `.mag-badge-*`, `.mag-btn-*`, `.mag-drawer` sınıflarını ekle.
   - Mevcut `.glass`, `.glass-strong`, `.glass-card`, `.glass-pill`, `.glass-btn`, `.btn-primary`, `.tab`, `.line-input` sınıflarının `border-radius` değerlerini `0` yap, `.glass` gölgesini kaldır (`box-shadow: none`) veya tek tip ince baskı kenarlığına (`border: 2.5px solid var(--mag-border)`) çek; böylece henüz sırası gelmeyen fazlardaki sayfalar bile ilk fazdan itibaren keskin dergi diline yaklaşır.
   - `.page-title` kuralını `font-weight: 400` ile sabitle.
2. **`SiteChrome.tsx` Tam Genişlik Geçişi:**
   - `<main className="flex-1">` her rotada tam genişlik olacak (`.wrap` artık `SiteChrome` tarafından zorlanmayacak; her alt sayfa kendi içinde `PageHero` + `PageBand` veya `.mag-in` kullanacak). *Not:* Faz 1 sonunda Faz 2–7 henüz taşınmadan önce alt sayfaların kenarlara yapışmaması için iki seçenekten biri seçilir: ya Faz 1'de geçici olarak alt sayfa sarmalayıcısı (`mag-sub-default`) korunup her faz taşındıkça kaldırılır ya da tüm alt sayfalar Faz 1'de minimum `.mag-in py-6` sarmalayıcısına alınır — **önerilen:** `SiteChrome` üzerinde bir `FULL_BLEED_PREFIXES` listesi veya her fazda sayfa kendi `PageBand`'ine geçtikçe kenar boşluğunu devralması (en güvenli, sıfır kırık geçiş!).
   - Footer'daki `isHome ? "" : "mt-14"` kaldırılacak; her sayfa son şeridiyle kırmızı `.mag-ft` arasında kesintisiz baskı birleşimi sağlanacak.
3. **Ortak Bileşenlerin Dergi Uyumlanması:**
   - `SearchForm.tsx`: `variant="default"` olduğunda da `.mag-sf` (keskin 3px çerçeveli dergi arama kutusu) kullanacak; öneri listesi (`role="listbox"`) keskin `3px` çerçeveli, `shadow-xl` yerine düz `4px 4px 0 var(--mag-border)` baskı gölgeli ve `font-display` fiyatlı olacak.
   - `HeaderSearch.tsx`: Açılır arama kutusu `1000px–1240px` dar masaüstünde üst nav linklerini sıkıştırmamak için açıldığında `absolute right-0` (veya overlay) modunda üst barın sağında temizçe açılsın; klavye erişilebilirliği (`Escape`, ok tuşları) korunsun.
   - `AccountMenu.tsx`: Açılır menüde `shadow-2xl` yerine `3px solid var(--mag-border)` + `4px 4px 0` baskı gölgesi; aktif rota vurgusu ve tutarlı `min-h-10` satırlar.
   - `StoreLogo.tsx`: `rounded-lg` / `rounded-xl` ve `linear-gradient` + yumuşak `shadow-sm` kaldırılıp keskin `rounded-none` (veya `2px`) + `2px solid var(--mag-border)` dergi pulu/mührü görünümüne geçirilsin.
   - `AdBanner.tsx`: `rounded-2xl border-line/60 bg-bg/40` yerine keskin `border-2 border-dashed border-[var(--mag-border)]` dergi ilan kutusu stili.
   - `AutoCarousel.tsx`: Kullanılmadığı doğrulandıktan sonra kaldır.

**Mobil Uyumluluk Adımları:**
1. **Kırılım Boşluğunu Kapat (`641px–767px`):**
   - `globals.css` içine `@media (max-width: 767px) { .mag-ft { padding-bottom: calc(96px + env(safe-area-inset-bottom)); } }` kuralını ekle (yalnızca `@container (max-width: 640px)` içinde kalmasın!). Böylece `MobileBar` (`md:hidden`) ile altbilgi boşluğu birebir aynı kırılımda (`767px`) çalışır.
2. **Mobilde Tek Satır Üst Çubuk (Çift Navigasyonun Giderilmesi):**
   - `SiteChrome.tsx`: Alt sayfalarda (`!isHome`) `< 768px` (`max-md`) ekranlarda üst bardaki ikinci satır `<nav>` (`Seriler, Takvim, Haberler, Keşfet...`) gizlensin (`hidden md:flex`) — çünkü mobilde tüm bu rotalar zaten `MobileBar` (alt bar + ortadaki merkez menü çekmecesi) ile parmak altında! Üst çubuk alt sayfalarda mobilde tek satır (`~54px`): `[Mangastik] ... [Tema] [Giriş/Hesabım]` olarak kalır, ~45px dikey alan kazanılır.
   - Ana sayfada (`isHome`) üst çubuktaki yatay kaydırılabilir menü **aynen korunur** (ana sayfa görünümü bozulmaz).
   - `MobileBar.tsx`: Merkez menü çekmecesine (`CENTER_MENU_ITEMS` ve alt 2'li ızgaraya) eksik olan `İkinci El` (`showSecondhand` prop'u ile, `layout.tsx`'den geçirilecek) ve `Öneri Botu` / `Seriler` tutarlılığı eklensin; çekmecedeki `shadow-2xl` kaldırılıp `border-[3px] border-[var(--mag-border)]` dergi stiline getirilsin; tüm butonlar `min-h-11` (`44px`) olsun.
   - `MobileBar` `z-index` katman hiyerarşisi standartlaştırılsın:
     - Yapışkan üst çubuk (`mag-topbar-sticky`): `z-30`
     - Mobil alt bar (`MobileBar` nav): `z-40`
     - Mobil alt bar çekmecesi (menü/arama/hesap): `z-50`
     - Sayfa içi tam ekran/alt çekmeceler (`FilterPanel`, `PersonalNotebook` modalı): `z-[60]` (her zaman `MobileBar` üstünde!).

**Kabul Kriterleri:**
- Ana sayfa (`/`), 1440px, 1000px ve 390px'de mevcut haliyle görsel olarak birebir aynı.
- `360px`, `640px`, `720px`, `768px` genişliklerinde altbilgi telif/Oyapar satırı `MobileBar` altında kalmıyor.
- Alt sayfalarda mobil üst bar tek satır (`<= 58px`).
- `npm run typecheck && npm test && npm run build` temiz geçer.

---

### Faz 2 — Katalog, Arama, Filtreler ve Yayınevleri (`/manga`, `/ara`, `/yayinevi`, `/yayinevi/[slug]`)

**Amaç:** Kullanıcının en sık kullandığı katalog ve arama sayfalarını ana sayfadaki pembe/sarı dergi vitrini estetiğine getirmek ve `FilterPanel` mobil z-index çakışmasını düzeltmek.

**Dokunulacak Dosyalar:**
- `src/components/MangaCard.tsx`
- `src/components/SeriesCatalog.tsx`
- `src/components/FilterPanel.tsx`
- `src/components/ListSkeleton.tsx`
- `src/app/ara/page.tsx`
- `src/app/ara/loading.tsx`
- `src/app/manga/page.tsx`
- `src/app/yayinevi/page.tsx`
- `src/app/yayinevi/[slug]/page.tsx`

**Masaüstü & Tasarım Uyum Adımları:**
1. **`MangaCard.tsx` Dergi Kartına Standardizasyon:**
   - Dış `.glass-card` kutusunu kaldırıp (veya düz baskı varyantına geçirip) ana sayfadaki `.mag-it` + `.mag-cv` (`3px solid currentColor` kapak, altında `font-extrabold` başlık, `font-display` `.mag-pr` fiyat, `.mag-sm` yayınevi/mağaza satırı) yapısına tam uyarla; üst köşe rozetini keskin `.mag-tag` / `.mag-badge-*` sınıflarına çek (hardcoded hex'leri temizle).
   - İndirimli ciltlerde eski fiyat üstü çizili (`<s>`) ve kargo dahil alt satırı `.mag-sm` ile okunaklı kalsın.
2. **`/ara` (`src/app/ara/page.tsx` + `FilterPanel.tsx` + `ListSkeleton.tsx`):**
   - Üstte **Pembe kâğıt (`.mag-subhero.mag-pk`)** başlık bandı: başlık (`“X” için sonuçlar` / `Gerçek indirimdekiler` / `Tüm ciltler`), toplam cilt sayısı, ve içinde doğrudan `.mag-sf` dergi arama kutusu!
   - "Bunu mu demek istediniz?" (`didYouMean`) ve yayınevi hızlı geçiş şeridi (`pub`) keskin `2.5px` çerçeveli dergi bilgi şeridine çevrilsin.
   - Gövdede **Beyaz kâğıt (`.mag-band.mag-wh`)**: Solda masaüstü keskin çerçeveli `FilterPanel`, sağda dergi sıralama sekmeleri (`.mag-tabs`), seçili filtre çipleri (keskin `×` etiketleri), 2–5 sütunlu `MangaCard` ızgarası ve keskin dergi sayfalama çubuğu (`.mag-pager`).
   - `ListSkeleton.tsx`: Üst pembe başlık bandı iskeleti + kenar boşluğu `lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8` ile gerçek layout'la birebir hizalansın (`lg:ml-68` hatasını kaldır).
3. **`/manga` & `SeriesCatalog.tsx`:**
   - Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** başlık bandı (`Tüm manga serileri`, seri sayısı, sağda `.mag-input` filtre + `.mag-select` sıralama, altta `.mag-tabs` raf/tür sekmeleri).
   - Gövde (`.mag-band.mag-wh`): Kartlarda `rounded-xl` kaldırılıp `.mag-cv` (`3px` kapak çerçevesi), fiyat `font-mono` → `font-display` (`.mag-pr`) ve alt satır `.mag-sm`.
4. **`/yayinevi` & `/yayinevi/[slug]`:**
   - `/yayinevi`: Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** başlık bandı (`Yayınevleri`, toplam yayınevi & seri sayısı). Gövdede `.mag-sets` ruhuna uygun `3px solid var(--mag-border)` ortak veya ayrık keskin yayınevi vitrin kartları; `.pub-shelf` içindeki kapaklarda dergi çerçevesi, başlıkta `font-display` (weight 400).
   - `/yayinevi/[slug]`: `SeriesCatalog` sarı başlık bandı içinde breadcrumb (`Ana sayfa / Yayınevleri / <Ad>`) ile tek bütün görünüm.

**Mobil Uyumluluk Adımları:**
1. **`FilterPanel.tsx` Kritik Düzeltme:**
   - Backdrop `z-[55]`, çekmece `<form>` **`z-[60]`** olacak → artık `MobileBar` (`z-40`) üzerine açılır, **"Sonuçları göster" butonu her zaman görünür ve tıklanabilir!**
   - `rounded-t-3xl` ve `backdrop-blur-xs` kaldırılır; `.mag-drawer` (`border-t-[3px]`, `rounded-none`, `max-h-[88dvh]`, `pb-[calc(1rem+env(safe-area-inset-bottom))]`) kullanılır.
   - Kapatma butonu `min-h-11 min-w-11` (`44px`), checkbox satırları `min-h-11` (`py-2.5`) rahat dokunma aralığında.
   - Fiyat aralığı inputları `text-base md:text-sm` (`rounded-none`, `.mag-input`).
2. **`/ara` Mobil Araç Çubuğu:**
   - Mobilde `Filtrele (N)` butonu ile yatay kaydırmalı sıralama sekmeleri (`.mag-tabs`) tek kompakt araç çubuğunda birleştirilir; 2–3 satıra sarıp ilk sonuçları aşağı itmesi önlenir.
   - Üstteki pembe başlık bandında `.mag-sf` arama kutusu zaten bulunduğu için `ara/page.tsx:55`'teki tekrarlayan `md:hidden` `<SearchForm>` kaldırılır.
3. **`SeriesCatalog.tsx` Mobil Filtre Alanı:**
   - Mobilde arama inputu ve sıralama select'i tam genişlik (`grid-cols-1 sm:flex`), `text-base md:text-sm`; kategori sekmeleri `.mag-tabs` yatay kaydırmalı + sağ kenarda hafif kaydırma ipucu.

**Kabul Kriterleri:**
- 360px ekranda `/ara` → "Filtrele" açıldığında "Sonuçları göster" butonu tam görünür ve `MobileBar` arkasında kalmaz.
- `/manga`, `/ara`, `/yayinevi` kartlarında sıfır `rounded-xl`/`rounded-full` ve sıfır `font-mono` fiyat.
- Tüm input/select'ler mobilde `>= 16px`.

---

### Faz 3 — Cilt Detay (`/manga/[slug]`) ve Seri Tamamlama (`/seri/[slug]`)

**Amaç:** Sitenin en kritik dönüşüm sayfaları olan ürün fiyat karşılaştırma (`/manga/[slug]`) ve seri tamamlama (`/seri/[slug]`) ekranlarını keskin dergi estetiğine, `font-display` fiyat hiyerarşisine ve kusursuz mobil deneyime kavuşturmak.

**Dokunulacak Dosyalar:**
- `src/app/manga/[slug]/page.tsx`
- `src/components/VolumeDetailView.tsx`
- `src/components/BookActions.tsx`
- `src/components/PriceChart.tsx`
- `src/components/MarketplaceLinks.tsx`
- `src/app/seri/[slug]/page.tsx`
- `src/components/SeriesCompleter.tsx`

**Masaüstü & Tasarım Uyum Adımları:**
1. **`VolumeDetailView.tsx` & `manga/[slug]/page.tsx`:**
   - **Üst Dergi Şeridi (`.mag-band.mag-yl` ince şerit veya `.mag-wh` + `border-b-[3px]`):** Konum (`.mag-crumb`), `‹ Önceki cilt` / `Sonraki cilt ›` keskin dergi düğmeleri ve cilt geçiş çip şeridi (`.chip` keskin köşe korunur, `rounded-full` kaldırılır).
   - **Ana Ürün Sahnesi (`.mag-band.mag-wh`):**
     - Sol sütun: `rounded-xl shadow-md` yerine `.mag-cv` (`3px solid var(--mag-border)`) keskin kapak çerçevesi; başlık `font-display` (weight 400 — `font-bold` silinir); künye tablosu net `2px` ayrım çizgili; "Anime sonrası nereden devam etmeli?" kutusu sarı kâğıt vurgulu (`bg-[var(--mag-yl-bg)] text-[var(--mag-yl-ink)] border-2 border-current`).
     - Sağ sütun — **En Ucuz Fiyat Kutusu:** `.mag-panel-hard` içinde dev `font-display` fiyat (`clamp(30px, 3.6cqw, 46px)`), keskin `.mag-badge-*` rozetler (hardcoded `#15803d`/`#b45309`/`amber-400` silinir), kargo etiketi keskin kutu, tam genişlik/belirgin `.btn-primary` veya `.mag-go` CTA.
     - **Mağaza Karşılaştırma Listesi:** `.stores` satırları ana sayfa `.mag-toc` çizgi ritmine çekilir (`2px solid var(--mag-border)`), en ucuz satır `--best-bg` + `--best-border` + keskin `★ EN UCUZ` etiketi; fiyatlar `font-display`, sağdaki `Git ›` butonu keskin dergi butonu (`.glass-btn` / `bg-[var(--c-drop)]`).
     - **`MarketplaceLinks.tsx`:** `rounded-full` rozet ve butonlar keskin dergi stiline çevrilir; stoksuz durumda sarı kâğıt çerçeve vurgusu (`--mag-yellow`).
   - **Fiyat Geçmişi (`PriceChart.tsx`):**
     - Tanımsız `.book-h` sınıfı kaldırılır; dış çerçeve `.mag-panel` ile bütünleşir (çift çerçeve kaldırılır — şu an `VolumeDetailView` `.glass` içine `PriceChart` tekrar `border border-line bg-card p-4` koyuyor!).
     - Recharts `<Tooltip contentStyle>` `borderRadius: 0`, `border: "2px solid var(--mag-border)"`, `background: "var(--c-card-solid)"` yapılarak dergi estetiğine ve koyu temaya tam uyarlanır.
     - En düşük fiyat değeri `font-display` ile vurgulanır.
   - **Alt İlgili Bölümler (Tam Genişlik Renkli Dergi Şeritleri!):**
     - **İlgili Haberler:** Ana sayfadaki gibi **Yeşil kâğıt (`.mag-sec.mag-gn`)** + `.mag-toc.mag-nw` listesi!
     - **İkinci El İlanları (`SHOW_SECONDHAND` açıksa):** **Sarı kâğıt (`.mag-sec.mag-yl`)** şeridi + keskin çerçeveli ilan kartları (`font-display` fiyat).
2. **`seri/[slug]/page.tsx` & `SeriesCompleter.tsx`:**
   - Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** seri künye bandı: breadcrumb, `font-display` seri adı, keskin durum rozeti (`Türkiye'de Tamamlandı` / `Devam Ediyor`), yazar/yayınevi/TR-JP cilt bilgisi, keskin tür etiketleri ve seri özeti.
   - **`SeriesCompleter.tsx`:** Tüm 18 adet `rounded-full` ve 3 adet `rounded-2xl` kaldırılır; toplam fiyat ve her cilt/sepet fiyatı `font-mono` → `font-display`; kargo eşiği ilerleme çubuğu keskin `border-2` dergi barı; cilt kartları `.mag-cv` (`3px` kapak) + alt aksiyon butonlarıyla temiz hizalanır.
   - İlgili haberler ana sayfadaki **Yeşil kâğıt (`.mag-sec.mag-gn`)** şeridine alınır.

**Mobil Uyumluluk Adımları:**
1. **`BookActions.tsx` & `library.css` (`.alarm` Formu):**
   - `.alarm` mobilde `position: absolute` yerine `static w-full mt-2` (veya geniş açılır kart) olarak aksiyon butonlarının hemen altında tam genişlikte açılsın; taşma/kesilme tamamen biter.
   - Input font boyutu `16px` (`text-base`), kaydet/kaldır/vazgeç butonları `min-h-10` dokunma hedefinde.
2. **`VolumeDetailView.tsx` Mobil İyileştirmeleri:**
   - Cilt sayfalama okları (`‹` / `›`) `h-6 w-6` → **`h-10 w-10`** (`40px`), cilt çipleri `.chip` mobilde `min-w-[2.75rem] h-10` (`40px`).
   - Mağaza satırı (`360px` telefonlar için): Üstte `[Logo + Mağaza Adı + ★ En Ucuz]  [Fiyat]`, altta `[Kargo bilgisi]  [Git ›]` veya esnek `flex-wrap` ile hiçbir mağaza adı 8 harfte ezilmez.
   - `PriceChart.tsx`: Mobilde `YAxis width={48}`, legend butonları `min-h-9`, "Tablo olarak göster" açıldığında yatay kaydırma ipucu.
3. **`SeriesCompleter.tsx` Mobil Akışı:**
   - Mobilde (`< lg`) dev sepet kutusu cilt listesini 2–3 ekran aşağı itmemeli: Üstte **kompakt özet şeridi** (toplam `font-display` fiyat + kaç cilt / kaç mağaza + "Mağaza sepetlerini aç/kapat" akordeon butonu; varsayılan olarak 1 mağaza varsa açık, 2+ mağaza varsa ilk mağaza veya özet görünümde açılır).
   - "İlk 5 cildi aç ↗" butonu mobilde pop-up engelleyiciye takıldığı için `hidden md:inline-flex` yapılır; mobilde her cilt linki büyük (`min-h-9`) doğrudan dokunulabilir satır/etiket olarak sunulur.
   - Aralık butonları (`Tümü`, `İlk 5 cilt`, `Son 5 cilt`) `min-h-10` yatay kaydırmalı tek satır şerit (`.mag-tabs`).

**Kabul Kriterleri:**
- `/manga/[slug]` 390px ekranda ilk görünümde kapak + başlık + en ucuz `font-display` fiyat + CTA + en az 2 mağaza satırı net okunur; fiyat alarmı açıldığında taşma ve iOS zoom olmaz.
- `/seri/[slug]` 390px ekranda 1 kaydırma içinde cilt kartlarına ulaşılır; toplam fiyat ve sepet fiyatları `font-display`.
- `PriceChart` çift çerçeve kaldırılmış ve koyu temada yüksek kontrastlı.

---

### Faz 4 — Takvim (`/takvim`), Haberler (`/haberler/*`), Keşfet (`/kesfet`) ve Öneri Botu (`/oneri-botu`)

**Amaç:** Ana sayfada özel renkli kâğıt bantlarına sahip bu 4 ana özelliği, kendi renk şeritleriyle ana sayfanın doğal devamı haline getirmek ve mobil form/ızgara sorunlarını gidermek.

**Dokunulacak Dosyalar:**
- `src/app/takvim/page.tsx`
- `src/components/CalendarView.tsx`
- `src/app/haberler/page.tsx`
- `src/app/haberler/[slug]/page.tsx`
- `src/app/kesfet/page.tsx`
- `src/components/DiscoverExplorer.tsx`
- `src/app/oneri-botu/page.tsx`
- `src/components/MangaBot.tsx`

**Masaüstü & Tasarım Uyum Adımları:**
1. **`/takvim` (`CalendarView.tsx`) — Mavi Kâğıt Kimliği (`.mag-bu`):**
   - Üstte **Mavi kâğıt (`.mag-subhero.mag-bu`)** kontrol bandı: Sekmeler (`Aylık Takvim`, `Ön Siparişler`, `Takip Ettiklerim`) `.mag-tabs`, ay değiştirici (`← Önceki / Bu ay / Sonraki →`) keskin butonlarla, `font-display` ay başlığı, cilt sayısı + `font-display` tahmini toplam bütçe, altta hızlı 6 aylık şerit (keskin butonlar).
   - Masaüstü 7 sütunlu takvim ızgarası: `rounded-xl` yerine ana sayfa `.mag-sets` tarzı ortak `2.5px` çerçeveli, keskin hücreli dergi takvim tablosu (bugün hücresi sarı `--mag-yellow` vurgulu, seçili gün ters lacivert/sarı).
   - Günlük çıkış listesi (`view === "list"`): Ana sayfadaki **`.mag-toc`** satır stili (54px dairesel `.mag-th` kapak + başlık/yayınevi/mağaza + sağda `font-display` `.mag-pp` fiyat) — ana sayfa takvim bölümüyle 1:1 görsel devamlılık!
   - Kart görünümü (`view === "grid"`) ve Ön Siparişler sekmesi: Standart `MangaCard` (Faz 2'de dergi stiline çekilmiş) yeniden kullanılır; kod tekrarı ve `rounded-xl`/`font-mono` kalıntıları ortadan kalkar.
2. **`/haberler` & `/haberler/[slug]` — Yeşil Kâğıt Kimliği (`.mag-gn`):**
   - `/haberler`: Üstte **Yeşil kâğıt (`.mag-subhero.mag-gn`)** başlık bandı ("Her saat otomatik güncellenir" keskin canlı rozeti, `Türkçe Manga Haberleri` başlığı, "Sadece mangası katalogda olanlar" keskin düğmesi, kaynak filtre `.mag-tabs`).
   - Haber kartları: Keskin `2.5px` çerçeveli dergi makale kartı, görsel altında `border-b-[2.5px]` ayırıcı, `highlight` alıntısı sol `4px` yeşil/kırmızı şeritli (`rounded-xl` yok), ilgili manga kutusu keskin `.mag-cv` küçük kapak + `font-display` fiyat.
   - `/haberler/[slug]`: Üstte **Yeşil kâğıt (`.mag-subhero.mag-gn`)** makale başlık bandı (breadcrumb, kaynak rozeti, tarih, `font-display` makale başlığı). Gövdede beyaz dergi okuma kolonu (`max-w-3xl`), `highlight` alıntı kutusu dergi baskı çerçevesiyle, paragraflarda yüksek okunabilirlik (`text-ink/90`, geniş satır aralığı), kaynakta oku CTA'sı `.btn-primary`.
   - "Haberde geçen mangalar" bölümü: **Sarı kâğıt (`.mag-sec.mag-yl`)** şeridinde ilgili seriler + ilgili ciltler (`MangaCard`).
3. **`/kesfet` (`DiscoverExplorer.tsx` + `kesfet/page.tsx`) — Sarı + Beyaz + Pembe Şerit Akışı:**
   - Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** keşif & bütçe kontrol bandı: Canlı katalog rozeti, `Keşfet & Bütçene Göre Seri Bul`, sağda Lacivert/Sarı Öneri Botu kısayolu, durum sekmeleri (`.mag-tabs`), bütçe presetleri, Min–Max TL, sıralama ve yatay kaydırmalı tür şeridi — tümü keskin dergi kontrolleriyle.
   - Gövde (`.mag-band.mag-wh`): Tamamlanan/devam eden seri kartları `.mag-cv` (`3px` kapak çerçevesi), keskin durum köşe etiketi (`.mag-tag` / `.mag-badge-*`) ve `font-display` toplam fiyat (cilt başı ort. `.mag-sm`).
   - Alt bölüm (`drops`): Ana sayfadaki gibi **Pembe kâğıt (`.mag-sec.mag-pk`)** tam genişlik şerit + `.mag-hd` başlık (`Gerçek indirimdeki ciltler` / `Tümünü gör`) + `MangaCard` ızgarası!
4. **`/oneri-botu` (`MangaBot.tsx`) — Lacivert Şerit Kimliği (`.mag-bot`):**
   - Üstte **Lacivert şerit (`.mag-subhero.mag-bot`)** başlık bandı: Ana sayfadaki `.mag-bot` şeridiyle 1:1 devamlılık! Keskin sarı (`--mag-yellow`) bot amblemi, `Manga Öneri Botu`, keskin `BETA` etiketi.
   - Tercih adımları (`1–5`): Beyaz kâğıt (`.mag-band.mag-wh`) içinde keskin `2.5px` çerçeveli numaralı soru blokları (`01`..`05`), seçili seçenekler ters kontrast (lacivert/sarı), serbest metin alanı `.mag-input`.
   - Öneri sonuçları: **Sarı kâğıt (`.mag-sec.mag-yl`)** şeridinde `.mag-hd` (`Sana özel öneriler` + `↻ Farklı öneriler göster`), keskin kapaklı kartlar, `font-display` toplam fiyat ve keskin "Neden önerdim?" not şeridi.

**Mobil Uyumluluk Adımları:**
1. **`CalendarView.tsx` Mobil:**
   - Arama inputu ve yayınevi select'i `text-base md:text-sm` + `.mag-input` (iOS zoom biter); filtre çubuğu mobilde temiz 2 satırlı grid (`grid-cols-[1fr_auto]`).
   - Liste satırında (`.mag-toc`) başlık `truncate` yerine `line-clamp-2` yapılarak uzun manga adları mobilde kesilmeden okunur.
   - Mobil gün seçici yatay şeridinde tüm düğmeler `min-h-10`, seçili gün otomatik merkeze/görünür alana odaklı.
2. **`haberler/[slug]/page.tsx` Mobil/Tablet:**
   - İlgili ciltler ızgarası `grid-cols-2 sm:grid-cols-3 md:grid-cols-6` → **`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`** (768px tablette 3 sütun, kartlar ezilmez).
   - İlgili seri kartında `Seriye git ›` butonu mobilde alt satıra veya kompakt sağ oka (`›`) döner, seri başlığı 2 satıra kadar rahat okunur.
3. **`DiscoverExplorer.tsx` Mobil:**
   - Durum sekmeleri (`.mag-tabs`) tek satır yatay kaydırmalı kısa/net etiketlerle (`Tamamlanmış (X)`, `Devam Eden (X)`, `Tek Cilt (X)`, `Tümü (X)`).
   - `Min TL – Max TL` alanları mobilde `w-20 text-xs` yerine tam genişlik `grid-cols-2 gap-2` ve `text-base md:text-sm`!
   - Sıralama `<select>` `text-base md:text-sm`.
4. **`MangaBot.tsx` Mobil:**
   - Seçenek düğmeleri `min-h-10` rahat dokunma aralığında; öneri kartlarında kapak + bilgi bloğu 360px'de taşmayacak şekilde esnek.

**Kabul Kriterleri:**
- `/takvim` mavi, `/haberler` yeşil, `/kesfet` sarı+pembe, `/oneri-botu` lacivert başlık şeridiyle ana sayfa bölümleriyle birebir renk uyumu gösterir.
- 390px iOS/mobil simülasyonunda hiçbir input/select `< 16px` değildir; tüm ızgaralarda sıfır sıkışma/taşma.

---

### Faz 5 — Kişisel Kitaplık, Herkese Açık Raf, Takip, Alarmlar ve Barkod Tarayıcı

**Amaç:** Kullanıcının kendi koleksiyon deneyimini (özel kitaplık, 360° not defteri, takip, fiyat/stok alarmları, barkod tarayıcı) dergi estetiğiyle bütünleştirmek ve özellikle `PersonalNotebook` + `PersonalBookcase` mobil etkileşimini dokunmatik cihazlarda gerçekten kullanılabilir kılmak.

**Dokunulacak Dosyalar:**
- `src/components/AccountTabs.tsx`
- `src/app/kitapligim/page.tsx`
- `src/app/kitapligim/takip/page.tsx`
- `src/app/kitapligim/alarmlar/page.tsx`
- `src/app/raf/[handle]/page.tsx`
- `src/components/PersonalBookcase.tsx`
- `src/components/PersonalNotebook.tsx`
- `src/components/AlertList.tsx`
- `src/components/FollowShelfButton.tsx`
- `src/components/OfflineFairSync.tsx`
- `src/app/tara/page.tsx`
- `src/components/BarcodeScanner.tsx`
- `src/app/library.css` *(kitaplık/sırt mobil iyileştirmeleri)*

**Masaüstü & Tasarım Uyum Adımları:**
1. **`AccountTabs.tsx`:** Dergi `.mag-tabs` şeridine geçer (`border: 2px solid`, keskin köşe, aktif sekme ters kontrast, mobilde yatay kaydırmalı).
2. **`/kitapligim` (`kitapligim/page.tsx`) & `OfflineFairSync.tsx`:**
   - Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** koleksiyon başlık & istatistik bandı: `AccountTabs`, 4 metrik (`Kitaplığındaki cilt`, `Seri sayısı`, `Tahmini raf değeri`, `İstek / Eksik`) `.mag-sets` tarzı 3px çerçeveli 4'lü kutuda ve tüm rakamlar `font-display` (weight 400). Hızlı aksiyon düğmeleri keskin `.mag-btn` (`rounded-full` kaldırılır).
   - `OfflineFairSync.tsx`: Eski düz `border-line bg-card` buton/kutu yerine keskin dergi paneli + `.mag-toc` liste satırları.
   - Gövde (`.mag-band.mag-wh`): `PersonalBookcase` (mevcut sarı raflı, lacivert çerçeveli `.bookcase` estetiği zaten dergi diline çok yakın; sadece `shelf-pop` içindeki `rounded-lg` kaldırılıp `2px` çerçeve verilir).
   - İstek listesi ve Eksik ciltler: Kartlarda `rounded-xl` yerine `.mag-cv` (`3px` kapak) ve `font-display` fiyat; istek listesi indirimi keskin `.mag-tag`.
3. **`/kitapligim/takip`, `/kitapligim/alarmlar` (`AlertList.tsx`), `/raf/[handle]` (`FollowShelfButton.tsx`):**
   - `/kitapligim/takip`: Sarı üst band (`AccountTabs` + başlık + paylaşılabilir raf linki); takip edilen kitaplık kartları keskin `2.5px` çerçeveli, 4'lü kapak önizlemesi `.mag-cv` (`rounded-lg` yok), favori seriler standart dergi seri kartı (`font-display` fiyat).
   - `/kitapligim/alarmlar` & `AlertList.tsx`: Sarı üst band (`AccountTabs` + `Alarmlarım` başlığı); `AlertList` satırları ana sayfa `.mag-toc` çizgi stiline (`2px solid`, `font-display` hedef/güncel fiyat, keskin durum rozeti ve keskin `Sil` butonu) geçirilir.
   - `/raf/[handle]` & `FollowShelfButton.tsx`: Sarı üst band (koleksiyoncu `@handle`, özet istatistikler, keskin `FollowShelfButton` — `rounded-full` kaldırılır) + beyaz gövdede `PersonalBookcase`.
4. **`PersonalNotebook.tsx` (Dergi Not Defteri):**
   - Modal dış kabuğu: `backdrop-blur-md` kaldırılıp düz `bg-black/65`, modal kutusu `border-[3px] border-[var(--mag-border)] rounded-none`.
   - Başlık çubuğu, araç çubuğu ve seçili öğe biçimlendirme çubuğu keskin `.mag-btn` / `.mag-select` ile uyarlanır; hardcoded `accent-amber-700`, `bg-stone-900`, `bg-amber-700` yerine dergi renk değişkenleri kullanılır.
   - Not kâğıdı tuvali: `rounded-2xl` → `rounded-none border-[2.5px] border-[var(--mag-border)]` (kâğıt tonları ve çizgili defter ruhu aynen korunur!).
5. **`/tara` (`tara/page.tsx` + `BarcodeScanner.tsx`):**
   - Üstte **Lacivert şerit (`.mag-subhero.mag-bot`)** başlık bandı (`Barkod (ISBN) tara` + kısa fuar/kitapçı açıklaması).
   - Gövde (`.mag-band.mag-wh`): Kamera + ISBN arama formu `.mag-sf` stilinde, eski `#ffdc00` ve `#c90d18` renkleri `--mag-yellow` ve `--mag-cover-bg` değişkenlerine çekilir; sonuç kartı `3px` çerçeveli, "BU CİLT RAFINDA ZATEN VAR!" sarı uyarı bandı (`--mag-yellow`), teklif satırları `.mag-toc` çizgili ve `font-display` fiyatlı.

**Mobil Uyumluluk Adımları:**
1. **`PersonalBookcase.tsx` + `library.css`:**
   - Mobilde (`< 640px`) `.bookcase` üstüne isteğe bağlı **Raf / Liste geçişi** veya `.spine` için minimum `min-width: 2.5rem` (`40px`) dokunma genişliği ve `.shelf-rows` padding optimizasyonu eklenir; kullanıcı parmakla istediği kitaba zahmetsiz dokunup not defterini açabilir.
2. **`PersonalNotebook.tsx` Mobil Revizyonu (Kritik):**
   - Modal kapsayıcı: `z-[60]` (`MobileBar` üstünde), mobilde `p-0 sm:p-5`, iç kutu `h-[100dvh] sm:h-auto sm:max-h-[92dvh]` (tam ekran çalışma alanı!).
   - Serbest tuval (`canvasRef`): **`touch-action: none`** (seçili öğe sürüklenirken/döndürülürken sayfa kayması engellenir) + mobilde rahat görünürlük için `min-h-[20rem]`.
   - Araç çubuğu mobilde 3 satıra taşmak yerine tek kompakt yatay kaydırmalı araç çubuğu + seçili öğe düzenleme alt paneli şeklinde düzenlenir; tüm tutamaçlar (`↻`, `⤢`, `−`, `+`) en az `36px–40px` dokunma boyutunda ve `select` `text-base md:text-xs`.
3. **`BarcodeScanner.tsx` Mobil:**
   - Kamera videosu tam genişlik (`w-full max-w-md`), örnek ISBN kısayolları satır içi minik link yerine dokunulabilir keskin `.mag-btn` çipleri (`min-h-9`).
4. **`AlertList.tsx` & `kitapligim/page.tsx` Mobil:**
   - İstatistik 4'lü kutusu mobilde `grid-cols-2`, her metrik net ve taşmadan sığar; aksiyon linkleri düzenli 2 sütun veya sarılan `min-h-10` düğmelerle; `AlertList` satırları mobilde 2 satırlı kart benzeri net hizalamayla (silme butonu `min-h-10`).

**Kabul Kriterleri:**
- Mobilde `/kitapligim` üzerinden bir kitaba dokunup `PersonalNotebook` açıldığında tam ekran `dvh` açılır, `MobileBar` altta görünmez/örtüşmez, öğe parmakla sürüklenirken sayfa kaymaz.
- `/tara` içinde eski `#ffdc00`/`#c90d18` hex rengi kalmaz.
- `/kitapligim/alarmlar` ve `/kitapligim/takip` ana sayfa çizgi/kart diliyle uyumlu.

---

### Faz 6 — Hesap, Kimlik Doğrulama, Gizlilik ve Durum Sayfaları

**Amaç:** Şu an ekranın sol kenarına yapışık ve stilsiz duran giriş/kayıt/hesap/gizlilik/hata sayfalarını ortalanmış, keskin çerçeveli ve ana sayfa dergi karakterini taşıyan temiz ekranlara dönüştürmek.

**Dokunulacak Dosyalar:**
- `src/components/AccountForms.tsx`
- `src/app/giris/page.tsx`
- `src/app/kayit/page.tsx`
- `src/app/sifre/page.tsx`
- `src/app/dogrula/page.tsx`
- `src/app/hesap/page.tsx`
- `src/app/gizlilik/page.tsx`
- `src/app/not-found.tsx`
- `src/app/error.tsx`

**Masaüstü & Tasarım Uyum Adımları:**
1. **`AccountForms.tsx`:**
   - `Field` inputları `.mag-input` (`border: 2.5px solid var(--mag-border)`, `min-height: 44px`, `text-base`), etiketler `font-bold text-xs uppercase tracking-wide`.
   - Hata mesajı `border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] text-[var(--mag-pk-ink)] p-3 font-bold` (hardcoded `#d6372a` silinir).
   - Başarı mesajı `border-l-4 border-[var(--c-drop)] bg-[var(--mag-gn-bg)] text-[var(--mag-gn-ink)] p-3 font-bold`.
   - Submit butonları `.btn-primary` (ve `danger` için `.glass-btn-danger` dergi stili, tam genişlik veya `min-h-11`).
2. **Kimlik Sayfaları (`/giris`, `/kayit`, `/sifre`, `/dogrula`):**
   - Üstte kompakt **Kırmızı dergi şeridi (`.mag-subhero.mag-cov`)** veya sayfa içinde üst şeritli ortalanmış dergi kartı (`mx-auto max-w-md border-[3px] border-[var(--mag-border)] bg-[var(--c-card)]`):
     - Kartın üstünde kırmızı/sarı başlık şeridi (`Giriş yap` / `Hesap aç` / `Parolamı unuttum` / `E-postanı doğrula`), gövdede form, altta net bağlantılar (`Hesap aç`, `Parolamı unuttum`, `Hesabım var`).
3. **`/hesap` (`hesap/page.tsx`):**
   - Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** bandı (`AccountTabs` + `Profil Ayarları` + doğrulama durumu rozeti).
   - Gövdede (`.mag-band.mag-wh`, `max-w-3xl`) 4 ayrı keskin `.mag-panel` kartı: (1) E-posta & Oturum, (2) Paylaşılabilir Raf & Bildirimler, (3) Parola Değiştir, (4) Hesabı Sil (kırmızı kenarlıklı tehlikeli alan).
4. **`/gizlilik` (`gizlilik/page.tsx`):**
   - Üstte kompakt **Lacivert veya Kırmızı** dergi başlık bandı (`Gizlilik ve aydınlatma metni`).
   - Gövdede `.mag-band.mag-wh` içinde `max-w-3xl` editoryal metin düzeni, her bölüm `border-t-2 border-[var(--mag-border)] pt-6`, alt başlıklar `font-display` (weight 400).
5. **`not-found.tsx` & `error.tsx`:**
   - Ana sayfadaki konuşma balonu (`.mag-bl` esintili 404 / HATA rozeti) ve kırmızı/sarı dergi kapağı vurgusuyla karakterli durum ekranı; altında `Ana sayfaya dön` (`.mag-go` / `.btn-primary`) ve `Tüm seriler` / `Tekrar dene` düğmeleri.

**Mobil Uyumluluk Adımları:**
- Auth kartları mobilde kenarlarda `16px` boşlukla tam genişlikte, tüm inputlar `16px` (`text-base`), butonlar `w-full min-h-11`.
- `/hesap` sayfasında `AccountTabs` yatay kaydırmalı, çıkış ve tehlikeli alan butonları yanlışlıkla dokunmayı önleyecek net boşluklarla ayrılır.

**Kabul Kriterleri:**
- `/giris`, `/kayit`, `/sifre`, `/dogrula` masaüstünde ortalanmış, mobilde kenarlara tam dengeli oturur.
- `AccountForms.tsx` içinde hiçbir hardcoded `#d6372a` kalmaz.
- 404 ve hata sayfaları dergi görsel kimliğiyle uyumludur.

---

### Faz 7 — İkinci El Pazaryeri (`/ikinci-el/*`) ve Yönetim Paneli (`/yonetim/*`)

**Amaç:** Arka planda hazır tutulan İkinci El Pazaryeri'ni (`SHOW_SECONDHAND=1` ile açıldığında sıfır tutarsızlık göstermesi için) ve admin panelini dergi estetiği ile mobil uyumluluğa tam kavuşturmak.

**Dokunulacak Dosyalar:**
- `src/app/ikinci-el/page.tsx`
- `src/app/ikinci-el/[slug]/page.tsx`
- `src/app/ikinci-el/sat/page.tsx`
- `src/app/ikinci-el/panel/page.tsx`
- `src/app/ikinci-el/komisyonlar/page.tsx`
- `src/components/SellWizard.tsx`
- `src/components/ListingActions.tsx`
- `src/components/MarketDashboard.tsx`
- `src/components/CommissionCalculator.tsx`
- `src/app/yonetim/layout.tsx`
- `src/components/AdminNav.tsx` *(yeni — aktif sekme vurgulu istemci nav)*
- `src/components/AdminForm.tsx`
- `src/app/yonetim/page.tsx`
- `src/app/yonetim/ortaklik/page.tsx`
- `src/app/yonetim/magazalar/page.tsx`
- `src/app/yonetim/eslesmeler/page.tsx`
- `src/app/yonetim/yayinevleri/page.tsx`
- `src/app/yonetim/seriler/page.tsx`
- `src/app/yonetim/ikinci-el/page.tsx`

**Masaüstü & Tasarım Uyum Adımları:**
1. **İkinci El Pazaryeri (`/ikinci-el/*`):**
   - `/ikinci-el`: Üstte **Sarı kâğıt (`.mag-subhero.mag-yl`)** pazaryeri başlık bandı (değer önerisi + 3 avantaj `.mag-sets` tarzı çerçeveli 3'lü kutuda + arama/filtre formu `.mag-input`/`.mag-select`). Gövde (`.mag-band.mag-wh`): Hızlı filtre `.mag-tabs`, ilan kartlarında `rounded-xl`, `rounded-full`, `backdrop-blur-xs`, `bg-stone-950/80`, `bg-[#15803d]` kaldırılıp `.mag-cv` keskin fotoğraf çerçevesi + keskin `.mag-tag`/`.mag-badge-*` + `font-display` fiyat!
   - `/ikinci-el/[slug]` & `ListingActions.tsx`: Fotoğraf galerisi keskin `2.5px` çerçeveli, tüm `rounded-2xl` / `rounded-xl` / `rounded-full` kaldırılır, fiyatlar `font-display`, döküm listesi net çizgili.
   - `/ikinci-el/sat` & `SellWizard.tsx`: Sarı üst başlık bandı + 4 adımlı keskin `.mag-panel` formları, sağdaki net kazanç özet kutusu `font-display` rakamlarla.
   - `/ikinci-el/komisyonlar` & `CommissionCalculator.tsx`: Sarı üst band + keskin hesaplayıcı kartı (`accent-amber-700` → `accent-[var(--mag-cover-bg)]`, `rounded-2xl` → keskin çerçeve, `font-display` satıcı net & alıcı toplam tutarları) + `.adm` dergi çizgili tarife tablosu.
   - `/ikinci-el/panel` & `MarketDashboard.tsx`: Sarı üst band (`AccountTabs`) + keskin sekme/kartlar.
2. **Yönetim Paneli (`/yonetim/*`):**
   - `yonetim/layout.tsx` + yeni `AdminNav.tsx`: Üstte kompakt **Lacivert şerit (`.mag-subhero.mag-bot`)** (`Yönetim`) ve altında `usePathname()` ile **aktif sekme vurgulu** (`.tab-on` / `aria-current="page"`) `.mag-tabs` menüsü.
   - `AdminForm.tsx`: Hardcoded `#e0594d` yerine `text-[var(--c-price)]`, butonlar `.btn-primary` / `.glass-btn`.
   - `yonetim/page.tsx`, `ortaklik`, `magazalar`, `eslesmeler`, `yayinevleri`, `seriler`, `ikinci-el`: `.adm` tabloları net `2px` başlık alt çizgili, `ortaklik` içindeki `rounded-full` ve `rounded-lg` keskin `.mag-badge-*` ve `.mag-panel`'e dönüştürülür; özet istatistikler `.mag-sets` çerçeveli kutuda `font-display` sayılarla.

**Mobil Uyumluluk Adımları:**
1. **`SellWizard.tsx`:** `aside` üzerindeki `sticky top-20` → **`lg:sticky lg:top-20`** olarak düzeltilir (mobilde yapışkan çakışma kalkar); fotoğraf silme butonu `h-8 w-8` (`32–36px`) büyütülür; tüm input/select/textarea `text-base md:text-sm`.
2. **`CommissionCalculator.tsx`:** Mobilde 5 sütunlu örnek fiyat tablosu için `sm:hidden` yığılmış özet kartları (veya net kaydırma göstergesi + dar `min-w`) eklenir; fiyat preset butonları `min-h-10`.
3. **`ListingActions.tsx` & `MarketDashboard.tsx`:** Tüm input/textarea `text-base md:text-sm`, butonlar `min-h-10`.
4. **`yonetim/*` Mobil:**
   - Sabit genişlikli taşan alanlar düzeltilir: `adm-in w-72` → `w-full sm:w-72`, `min-w-72` → `min-w-0 w-full sm:min-w-72`, `min-w-64` → `min-w-0 w-full sm:min-w-64`, `w-48`/`w-52`/`w-64` → `w-full sm:w-...`.
   - Tablo konteynerleri `overflow-x-auto` + sağda kaydırılabilirlik ipucu (`whitespace-nowrap` başlıklar).

**Kabul Kriterleri:**
- `NEXT_PUBLIC_SHOW_SECONDHAND=1` ortamında `/ikinci-el`, `/ikinci-el/sat`, `/ikinci-el/komisyonlar`, `/ikinci-el/panel`, `/ikinci-el/[slug]` sayfalarının tamamı dergi dilinde ve 360px mobilde taşmasız.
- `/yonetim/*` aktif sekmesi görünür; 360px ekranda form alanları taşmaz.

---

### Faz 8 — Koyu Tema ("Gece Baskısı"), Mobil Regresyon ve Otomatik Kod Denetimi

**Amaç:** Tüm fazlar tamamlandıktan sonra açık ve koyu temada her kırılımın tutarlılığını, kontrastını, erişilebilirliğini ve ana sayfa regresyonsuzluğunu sistematik biçimde doğrulamak.

**Kontrol & Temizlik Adımları:**
1. **Otomatik Kod Tabanı Hijyen Taraması (Sıfır Kalıntı Hedefi):**
   - `grep -rnE "rounded-(2xl|3xl|xl|lg)" src/app src/components` → yalnızca açıkça belgelenmiş istisna varsa kalır (hedef: **0**).
   - `grep -rn "backdrop-blur" src/app src/components` → **0**.
   - `grep -rnE "font-display[^\"']*font-(bold|semibold)" src/app src/components` → **0** (faux-bold yasağı).
   - `grep -rnE "bg-(amber|stone|emerald)-|#[0-9a-fA-F]{6}" src/app src/components` → yalnızca `StoreLogo.tsx` marka renkleri, `Cover.tsx` fallback paleti, `PersonalNotebook.tsx` sticker SVG'leri ve `opengraph-image.tsx` (Satori) içinde kalır; UI bileşenlerinde **0** hardcoded renk.
   - `grep -rn "font-mono" src/app src/components` → yalnızca ISBN, sipariş kodu, affiliate URL/kod ve istatistik teknik alanlarında kalır; fiyat gösteriminde **0**.
2. **Koyu Tema ("Gece Baskısı") Kontrast Kontrolü:**
   - Her renkli kâğıt bandı (`.mag-pk`, `.mag-yl`, `.mag-bu`, `.mag-gn`, `.mag-wh`, `.mag-bot`, `.mag-cov`) `[data-theme="dark"]` altında WCAG AA (`>= 4.5:1`) metin kontrastı açısından kontrol edilir.
   - `PriceChart` çizgi/eksen/tooltip, `PersonalBookcase` raf/etiket, `BookActions` alarm kutusu, `FilterPanel` çekmecesi, `MobileBar` çekmeceleri koyu temada doğrulanır.
3. **Kırılım × Sayfa Mobil Test Matrisi:**
   - Test genişlikleri: **`360×800`** (küçük Android), **`390×844`** (iPhone), **`640×800`** (sınır), **`720×900`** (eski 641–767 boşluğu!), **`768×1024`** (tablet), **`1024×768`** (dar masaüstü), **`1440×900`** (geniş masaüstü).
   - Her genişlikte doğrulanan kontroller:
     - `scrollWidth <= innerWidth` (sıfır yatay taşma).
     - `MobileBar` (`< 768px`) hiçbir içerik, altbilgi veya filtre/modal butonuyla çakışmıyor.
     - Ana sayfa (`/`) görsel olarak değişmedi.
     - Tüm formlarda odaklanınca yakınlaştırma tetiklenmiyor (`font-size >= 16px`).
4. **Derleme & Test Doğrulaması:**
   - `npm run typecheck`
   - `npm test`
   - `npm run build`

---

## 4. Hızlı Başvuru: Tüm Rotalar İçin Uyum Haritası

| Rota | Faz | Üst Band Rengi | Temel Bileşenler | Öncelikli Mobil Madde |
|---|---|---|---|---|
| `/` *(DOKUNULMAZ)* | Referans | Kırmızı `.mag-cov` | `page.tsx`, `SearchForm` | Mevcut düzen korunur |
| `/manga` | Faz 2 | Sarı `.mag-yl` | `SeriesCatalog` | Tam genişlik arama/sıralama (`16px`) + `.mag-tabs` |
| `/ara` | Faz 2 | Pembe `.mag-pk` | `FilterPanel`, `MangaCard`, `ListSkeleton` | **`FilterPanel` `z-[60]` (`MobileBar` üstü)** + tek satır araç çubuğu |
| `/yayinevi` | Faz 2 | Sarı `.mag-yl` | `yayinevi/page.tsx` | 1–2 sütun keskin vitrin kartı |
| `/yayinevi/[slug]` | Faz 2 | Sarı `.mag-yl` | `SeriesCatalog` | Breadcrumb + `SeriesCatalog` mobil düzeni |
| `/manga/[slug]` | Faz 3 | Beyaz + İnce Şerit | `VolumeDetailView`, `BookActions`, `PriceChart`, `MarketplaceLinks` | Inline `.alarm` (`16px`), `40px` oklar, 360px mağaza satırı |
| `/seri/[slug]` | Faz 3 | Sarı `.mag-yl` | `SeriesCompleter`, `MarketplaceLinks` | Kompakt açılır mobil sepet özeti (ciltlere hızlı erişim) |
| `/takvim` | Faz 4 | Mavi `.mag-bu` | `CalendarView` | `16px` arama/select, `line-clamp-2` liste başlıkları, `.mag-toc` |
| `/haberler` | Faz 4 | Yeşil `.mag-gn` | `haberler/page.tsx` | Kaynak `.mag-tabs` + esnek kart alt aksiyonları |
| `/haberler/[slug]` | Faz 4 | Yeşil `.mag-gn` | `haberler/[slug]/page.tsx`, `MangaCard` | `lg:grid-cols-6` (tablette 3 sütun), seri kartı başlık koruması |
| `/kesfet` | Faz 4 | Sarı `.mag-yl` + Pembe `.mag-pk` | `DiscoverExplorer`, `MangaCard` | `grid-cols-2` Min/Max TL (`16px`), yatay `.mag-tabs` |
| `/oneri-botu` | Faz 4 | Lacivert `.mag-bot` | `MangaBot` | `min-h-10` seçenek düğmeleri, esnek öneri kartları |
| `/kitapligim` | Faz 5 | Sarı `.mag-yl` | `AccountTabs`, `PersonalBookcase`, `PersonalNotebook`, `OfflineFairSync` | **Tam ekran `dvh` not defteri + `touch-action: none` + `40px` sırt/tutamaç** |
| `/kitapligim/takip` | Faz 5 | Sarı `.mag-yl` | `AccountTabs`, `FollowShelfButton` | Esnek topluluk raf kartları |
| `/kitapligim/alarmlar` | Faz 5 | Sarı `.mag-yl` | `AccountTabs`, `AlertList` | `.mag-toc` satır düzeni + `min-h-10` silme butonu |
| `/raf/[handle]` | Faz 5 | Sarı `.mag-yl` | `PersonalBookcase`, `FollowShelfButton` | Salt-okunur mobil not defteri + raf dokunma hedefleri |
| `/tara` | Faz 5 | Lacivert `.mag-bot` | `BarcodeScanner` | Tam genişlik kamera + dokunulabilir örnek ISBN butonları |
| `/hesap` | Faz 6 | Sarı `.mag-yl` | `AccountTabs`, `AccountForms` | 4 keskin ayar kartı, `16px` inputlar |
| `/giris`, `/kayit`, `/sifre`, `/dogrula` | Faz 6 | Kırmızı `.mag-cov` kart başlığı | `AccountForms` | Ortalanmış `max-w-md` dergi kartı, tam genişlik mobil form |
| `/gizlilik` | Faz 6 | Lacivert `.mag-bot` | `gizlilik/page.tsx` | Editoryal tek sütun okuma düzeni |
| `404` & `Hata` | Faz 6 | Kırmızı / Sarı | `not-found.tsx`, `error.tsx` | Konuşma balonu + dergi CTA |
| `/ikinci-el/*` | Faz 7 | Sarı `.mag-yl` | `SellWizard`, `ListingActions`, `MarketDashboard`, `CommissionCalculator` | `lg:sticky` düzeltmesi, mobil tarife kartları, `16px` alanlar |
| `/yonetim/*` | Faz 7 | Lacivert `.mag-bot` | `AdminNav`, `AdminForm`, 7 alt sayfa | Aktif sekme vurgusu, `w-full sm:w-*` form genişlikleri |
