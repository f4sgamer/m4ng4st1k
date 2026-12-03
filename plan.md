# Mangastik — Küresel Vizyon Geliştirme Planı (`plan.md`)

> **Hedef:** Mangastik’i klasik bir fiyat karşılaştırma sitesinden çıkarıp, Türkiye’nin **Mangacollec + Deku Deals + Letterboxd** birleşimi olan benzersiz manga koleksiyon, keşif ve akıllı satın alma platformuna dönüştürmek.
> **Durum:** Faz 1–8 tamamlandı (`drizzle/0005_vizyon.sql`, `npm run typecheck`, `npm test` (86/86) ve `npm run build` doğrulandı). Canlı üretim geçişi için kalan yalnızca ortam gizlileri (`DATABASE_URL`, `SMTP_URL`, `MAIL_FROM`, `NEXT_PUBLIC_DEMO=0`) ve ileride pazaryeri (Amazon/Hepsiburada/Trendyol) resmi affiliate feed entegrasyonlarıdır.

---

## 0. Ajan İçin Token Tasarrufu ve Çalışma Kuralları

Bu plan, sonraki uygulayıcı ajanın (ör. Gemini 4 Neon XHigh) tüm repoyu baştan taramadan **en düşük token maliyetiyle** adım adım ilerlemesi için hazırlanmıştır:

1. **Tek Faz, Tek Oturum / Commit:** Her faz bağımsızdır ve tek başına `npm run typecheck && npm test` geçmelidir. Birden fazla fazı aynı anda karıştırma; istenen fazı bitirip doğrula.
2. **Sadece İlgili Dosyaları Oku:** Her fazın altında **Dokunulacak Dosyalar** tam yollarıyla verilmiştir. İlgisiz dizinleri tarama.
3. **Next.js 16.5 Kuralı (`AGENTS.md`):** Next.js 16.5 kullanılıyor (`React 19`, `Tailwind CSS v4`, `Drizzle ORM 0.45`, `PGlite` yerel DB). Yeni Next.js API’leri yazmadan önce gerekirse `node_modules/next/dist/docs/` altına bak; `params` ve `searchParams` her zaman `Promise` olarak `await` edilir.
4. **Mevcut Tasarım Dilini Koru:** Mevcut sarı (`#FFDC00`) / siyah / beyaz kitaplık ve açık kitap estetiği (`src/app/globals.css`, `src/app/library.css`) korunur; yeni kütüphane eklemeden önce mevcut bileşenleri (`Bookcase`, `OpenBook`, `Cover`, `PriceChart`) yeniden kullan.
5. **Para ve Metin Kuralları:**
   - Tüm fiyatlar veritabanında **kuruş (integer)** cinsindendir (`18500` = `185,00 TL`).
   - Formatlama ve arama normalizasyonu için `src/lib/text.ts` (`formatPrice`, `fold`, `slugify`, `volumeName`, `volumeShort`) kullan.
6. **Migration Kuralı:** `src/db/schema.ts` değiştiğinde `npm run db:generate` ile yeni migration üret (son mevcut migration: `0004_hesap.sql`). Örnek veri üreteci `scripts/setup.ts` yeni alanları desteklemeli.
7. **Doğrulama Komutları:**
   - Tip kontrolü: `npm run typecheck`
   - Birim testleri: `npm test` (Vitest — 5 dosya, 80 test)
   - Yerel DB kurulum/sıfırlama: `npm run db:reset`

---

## 1. Mevcut Mimari Hızlı Haritası

| Katman | Dosya / Dizin | Görevi |
|---|---|---|
| Veritabanı Şeması | `src/db/schema.ts` | `stores`, `publishers`, `genres`, `series`, `seriesGenres`, `volumes`, `listings`, `priceHistory`, `matchCandidates`, `scraperRuns`, `users`, `sessions`, `authTokens`, `mailOutbox`, `favorites`, `collectionItems`, `priceAlerts`, `clickEvents`, `sponsoredSlots` |
| DB İstemcisi & Sorgular | `src/db/client.ts`, `src/db/queries.ts`, `src/db/admin.ts` | PGlite (yerel) veya `DATABASE_URL` (Postgres), katalog/arama/yönetim sorguları |
| İş Mantığı | `src/lib/complete.ts`, `src/lib/alerts.ts`, `src/lib/history.ts`, `src/lib/mine.ts`, `src/lib/detail.ts`, `src/lib/auth.ts`, `src/lib/shelf.ts`, `src/lib/filters.ts`, `src/lib/pricing.ts` | Seri tamamlama, alarmlar, fiyat geçmişi, kullanıcı rafı, oturum/scrypt, raf yerleşimi, filtre URL’leri |
| Veri Toplama (Ingest) | `src/ingest/registry.ts`, `adapters.ts`, `stores.ts`, `http.ts`, `parse.ts`, `match.ts`, `run.ts`, `live.ts` | 8 mağaza adaptörü, `PoliteClient` (`robots.txt` + hız sınırı), ISBN + bulanık eşleştirme, 20 dk TTL canlı tazeleme |
| Arayüz Bileşenleri | `src/components/Bookcase.tsx`, `OpenBook.tsx`, `BookStage.tsx`, `SeriesCompleter.tsx`, `PriceChart.tsx`, `BookActions.tsx`, `MobileBar.tsx` | Dikey sırtlı kitaplık, 3D açık kitap, seri tamamlama, Recharts grafik, mobil alt bar |
| Sayfalar & API | `src/app/` | `/`, `/manga`, `/manga/[slug]`, `/seri/[slug]`, `/ara`, `/yayinevi`, `/kitapligim`, `/kitapligim/alarmlar`, `/hesap`, `/yonetim/*`, `/git/[id]`, `/api/cilt/[slug]`, `/api/ben/*` |

---

## 2. Fazlara Bölünmüş Uygulama Planı

### Faz 1 — Gerçek İndirim Zekâsı & Kargo-Dahil Akıllı Sepet Optimizasyonu
**İlham:** *Deku Deals* (sahte indirime karşı tarihi dip analizi + gerçek toplam maliyet)

**Ne Yapılacak:**
1. **Tarihi Dip (Historical Low) & İndirim Skoru:**
   - `price_history` üzerinden her cilt için son 90 gün ve tüm zamanların en düşük fiyatı (`allTimeLow`, `low90d`) hesapla.
   - Kartlara ve açık kitap sayfasına **"Tüm zamanların en düşüğü"** / **"Son 90 günün en düşüğü"** rozeti ekle.
   - `/ara` sayfasına **"Sadece tarihi dipte olanlar"** filtresi ve **"Kargo dahil en ucuz"** sıralaması ekle.
2. **Kargo Dahil Gerçek Sepet Optimizasyonu (`completeSeries`):**
   - `src/lib/complete.ts` içindeki mevcut greedy (her cildi en ucuz mağazadan al) algoritmasını geliştir: kargo bedava eşiklerini (`freeShippingThreshold`) ve mağaza kargo ücretlerini (`shippingFee`) hesaba katarak **kargo dahil en ucuz mağaza kombinasyonunu** (ör. 5 cildi 4 mağaza yerine 2 mağazada toplayıp kargoyu sıfırlayan plan) bul.
   - Küçük mağaza kümesi (≤ 12 mağaza) için bitmask / branch-and-bound ile milisaniyeler içinde kesin optimum hesapla; `SeriesCompleter.tsx` üzerinde "Önerilen (kargo dahil en ucuz)", "En ucuz ürün toplamı" ve "Tek mağaza" kıyasını göster.
3. **Canlı Fiyat API Koruması:**
   - `src/app/api/cilt/[slug]/route.ts` `POST` ucuna `src/lib/auth.ts` içindeki `allow(key, max, minutes)` hız sınırını (IP bazlı) ekle.

**Dokunulacak Dosyalar:**
- `src/lib/complete.ts` (optimizasyon algoritması)
- `src/lib/step3.test.ts` (kargo-dahil optimizasyon testleri)
- `src/lib/history.ts`, `src/db/queries.ts` (tarihi dip sorguları)
- `src/lib/filters.ts`, `src/app/ara/page.tsx`, `src/components/FilterPanel.tsx`
- `src/components/SeriesCompleter.tsx`, `src/components/OpenBook.tsx`, `src/components/MangaCard.tsx`
- `src/app/api/cilt/[slug]/route.ts`

**Kabul Kriterleri:**
- Kargo eşiğiyle daha ucuza gelen 2-mağazalı senaryo birim testle kanıtlanır.
- Tarihi dip rozeti hem ana sayfada hem `/ara` ve `/manga/[slug]` ekranında görünür.
- `npm run typecheck && npm test` yeşil.

---

### Faz 2 — Baskısı Tükenenler (OOP) & “Stoka Girince Haber Ver” Radarı
**İlham:** *Manga-News* (reprint takibi), *Deku Deals* (restock bildirimleri)

**Ne Yapılacak:**
1. **OOP (Out of Print / Baskısı Tükenmiş Olabilir) Tespiti:**
   - Tüm aktif mağazalarda `inStock = false` olan ve son stoklu görünümünden bu yana belirli gün (ör. 30 gün) geçmiş ciltleri otomatik "Baskısı tükenmiş olabilir" olarak işaretle.
   - Bir cilt uzun aradan sonra tekrar herhangi bir mağazada stoka girdiğinde **"Stoka geri döndü"** listesinde öne çıkar (ana sayfa rafı + `/ara` filtresi).
2. **Stok Alarmı (`stock_alerts` veya `price_alerts` genişletmesi):**
   - `price_alerts` tablosuna `kind: text("kind").notNull().default("price")` (`"price"` | `"stock"`) ekle (`targetPrice` stok alarmında `0` veya nullable).
   - Stokta olmayan ciltlerin `BookActions.tsx` alanında tek tıkla **"Stoka girince haber ver"** butonu göster.
   - `src/lib/alerts.ts` içindeki `checkAlerts()` fonksiyonu stok alarmlarını da tetikleyip e-posta kuyruğuna (`mailOutbox`) atsın.
3. **İstek Listesi İndirim Radarı:**
   - Kullanıcının "İstiyorum" listesindeki ciltlerden herhangi biri tarihi dip gördüğünde veya ≥ %25 düştüğünde haftalık/anlık özet e-posta seçeneği.

**Dokunulacak Dosyalar:**
- `src/db/schema.ts` + yeni Drizzle migration (`0005_...`)
- `src/lib/alerts.ts`, `src/lib/mine.ts`
- `src/components/BookActions.tsx`, `src/components/AlertList.tsx`
- `src/app/kitapligim/alarmlar/page.tsx`, `src/app/page.tsx`, `src/db/queries.ts`
- Test: `src/lib/lib.test.ts` veya yeni `src/lib/alerts.test.ts`

**Kabul Kriterleri:**
- Stoksuz bir ciltte "Stoka girince haber ver" kurulabiliyor, stok `true` olunca `checkAlerts` alarmı tetikliyor.
- Ana sayfada "Stoka geri dönenler" / "Tarihi dipte olanlar" rafları çalışıyor.

---

### Faz 3 — Koleksiyonculuk 2.0: Okudum / Sende Var / İstiyorum + Japonya vs. Türkiye Durumu + Anime Köprüsü
**İlham:** *Mangacollec*, *Whakoom*, *MangaUpdates*

**Ne Yapılacak:**
1. **Zengin Koleksiyon Durumları:**
   - `collection_items` tablosuna `read: boolean("read").notNull().default(false)` ve `paidPrice: integer("paid_price")` (opsiyonel, tasarruf hesabı için) ekle; ayrıca `wishlist_items` (veya `collection_items.status: 'owned' | 'want'`) ile **Sende Var / Okudum / İstiyorum** üçlüsünü ayır.
   - `/kitapligim` ekranında **Backlog takibi** (*"64 cildin var, 48'ini okudun, 16'sı sırada"*) ve **Toplam Raf Değeri** (sahip olunan ciltlerin güncel en düşük piyasa değeri toplamı + yayınevi/tür dağılımı).
2. **Japonya vs. Türkiye Seri Bilgisi & Anime Adaptasyon Köprüsü:**
   - `series` tablosuna opsiyonel alanlar ekle:
     - `jpStatus` (`ongoing` | `completed` | `hiatus`), `jpVolumes` (integer)
     - `animeNote` (text, ör. `"1. Sezon → 4. Cilt sonu"`), `animeResumeVolume` (integer, ör. `5`)
   - `/seri/[slug]` ve `OpenBook.tsx` ekranında: *"Japonya'da 22 ciltte tamamlandı · Türkiye'de 14 cilt"* ve varsa *"Animeyi bitirdiysen 5. ciltten devam et → [5. ciltten sona kadar en ucuza tamamla]"* tek tık aksiyonu (`SeriesCompleter` ilk 4 cildi otomatik dışarıda bırakır).
   - Yönetim panelindeki `/yonetim/seriler` sayfasından bu alanlar düzenlenebilir olsun.

**Dokunulacak Dosyalar:**
- `src/db/schema.ts` + migration
- `src/lib/mine.ts`, `src/app/api/ben/*`
- `src/app/kitapligim/page.tsx`, `src/components/BookActions.tsx`, `src/components/OpenBook.tsx`, `src/components/SeriesCompleter.tsx`
- `src/app/seri/[slug]/page.tsx`, `src/app/yonetim/seriler/*`, `src/app/yonetim/islemler.ts`
- `scripts/setup.ts` (örnek serilere `jpVolumes`, `animeResumeVolume` örnek verisi)

**Kabul Kriterleri:**
- Kullanıcı bir cildi "Bende var" ve "Okudum" olarak ayrı ayrı işaretleyebiliyor.
- "Anime sonrası devam et" butonu `SeriesCompleter` üzerinde ilgili cilt aralığını otomatik seçiyor.

---

### Faz 4 — Kişisel Çıkış Takvimi (“Pull List”) & Aylık Manga Bütçesi
**İlham:** *League of Comic Geeks*, *Mangacollec Planning*

**Ne Yapılacak:**
1. **Genel ve Kişisel Çıkış Takvimi (`/takvim`):**
   - `volumes.releaseDate` verisine göre ay/hafta bazlı çıkış takvimi sayfası oluştur.
   - Giriş yapmış kullanıcılar için **"Sadece takip ettiğim seriler"** sekmesi: favori veya kitaplığında cildi bulunan serilerin yakın zamanda çıkan / duyurulan yeni ciltlerini listeler.
   - **Aylık Bütçe Özeti:** *"Bu ay takip ettiğin serilerden X yeni cilt çıktı/çıkıyor — tahmini en ucuz tutar: Y TL."*
2. **Duyurulan / Ön Sipariş Cilt Desteği:**
   - Gelecek tarihli (`releaseDate > today`) ciltler takvimde "Yakında" etiketiyle gösterilir.

**Dokunulacak Dosyalar:**
- Yeni sayfa: `src/app/takvim/page.tsx`
- `src/db/queries.ts` (aylık/haftalık çıkış sorgusu)
- `src/app/layout.tsx`, `src/components/MobileBar.tsx` (navigasyon bağlantısı)

**Kabul Kriterleri:**
- `/takvim` sayfası hem misafir hem girişli kullanıcı için çalışır, ay değiştirilebilir, kişisel sekmede tahmini bütçe doğru hesaplanır.

---

### Faz 5 — Kitapçı & Fuar Silahı: Kamera Barkod (ISBN) Tarayıcı + Çevrimdışı PWA
**İlham:** *Mangacollec*, *Whakoom*

**Ne Yapılacak:**
1. **Tarayıcı İçi ISBN Barkod Tarayıcı (`/tara`):**
   - Telefon kamerasından `EAN-13` (ISBN-13) barkodu okuyabilen hafif bileşen (`BarcodeDetector` API + desteklemeyen tarayıcılar için hafif fallback / manuel ISBN girişi).
   - Barkod okunduğunda `/api/isbn/[code]` ucundan anında sonucu döndür:
     - Kitaplığında zaten var mı? (**"Bu cilt sende zaten var!"** uyarısı)
     - İnternetteki en ucuz fiyat + mağaza listesi (kitapçı/fuar etiketiyle anında kıyas)
     - Tek dokunuşla **"Kitaplığıma Ekle"** / **"İstek Listeme Ekle"** / **"Toplu Tarama Modu"** (evdeki rafı seri şekilde okutmak için).
2. **PWA & Çevrimdışı Fuar Listesi:**
   - `src/app/manifest.ts` + hafif bir service worker (veya `localStorage` önbellekli çevrimdışı "Fuar / Eksiklerim" görünümü) ile telefon ana ekranına eklenebilme ve internet çekmeyen fuarda eksik cilt + taban fiyat listesine erişim.

**Dokunulacak Dosyalar:**
- Yeni API: `src/app/api/isbn/[code]/route.ts`
- Yeni sayfa & bileşen: `src/app/tara/page.tsx`, `src/components/BarcodeScanner.tsx`
- `src/app/manifest.ts`, `src/components/MobileBar.tsx`

**Kabul Kriterleri:**
- Geçerli bir ISBN-13 girildiğinde/tarandığında eşleşen cilt, en ucuz fiyat ve "sende var mı" durumu anında döner.
- Manifest geçerli, mobilde tek elle rahat kullanılır.

---

### Faz 6 — Kişisel Görsel Kitaplık Paylaşımı (`/raf/[handle]`), Dinamik OG Kartları & Kürasyonlu Raflar
**İlham:** *Letterboxd*, *Whakoom*, *StoryGraph*

**Ne Yapılacak:**
1. **Herkese Açık Kişisel Raf (`/raf/[handle]`):**
   - `users` tablosuna `handle` (unique, opsiyonel) ve `shelfPublic: boolean` (varsayılan `false`) ekle.
   - Kullanıcı `/hesap` üzerinden kullanıcı adını ve raf görünürlüğünü açtığında, sahip olduğu ciltler Mangastik’in mevcut dikey sırtlı [`Bookcase`](file:///home/antigravity/f4sgamer/mangastik/src/components/Bookcase.tsx) tasarımıyla `/raf/[handle]` adresinde sergilenir (istatistik şeridi: toplam cilt, okunan oran, favori yayınevi).
   - CSV/JSON koleksiyon dışa aktarma butonu (`/api/ben/disa-aktar`).
2. **Dinamik Sosyal Medya Kartları (`opengraph-image`):**
   - `src/app/manga/[slug]/opengraph-image.tsx` ve `src/app/raf/[handle]/opengraph-image.tsx` ile WhatsApp/Discord/X paylaşımlarında kapak + en ucuz fiyat + mağaza adını (veya kişisel raf özetini) otomatik PNG kart olarak üret.
3. **Kürasyonlu Akıllı Raflar (`/kesfet` veya ana sayfa):**
   - Dinamik hesaplanan tematik raflar:
     - *"1.000 TL Altına Tamamlanabilecek Bitmiş Seriler"*
     - *"Tek Ciltlik Başyapıtlar"*
     - *"Bütçe Dostu Uzun Seriler (en düşük ortalama cilt fiyatı)"*
     - *"Tüm Zamanların En Düşük Fiyatındakiler"*

**Dokunulacak Dosyalar:**
- `src/db/schema.ts` + migration (`handle`, `shelfPublic`)
- `src/app/raf/[handle]/page.tsx`, `src/app/raf/[handle]/opengraph-image.tsx`
- `src/app/manga/[slug]/opengraph-image.tsx`
- `src/app/kesfet/page.tsx`, `src/app/hesap/page.tsx`, `src/app/api/ben/disa-aktar/route.ts`

**Kabul Kriterleri:**
- Gizli profil `404` döner; açık profil `/raf/[handle]` üzerinde dikey sırtlı kişisel kitaplığı gösterir.
- OG görsel uçları `image/png` ve `200 OK` döner.

---

### Faz 7 — Akıllı Arama (Anlık Öneri + Yazım Hatası Toleransı)
**İlham:** *Meilisearch / PostgreSQL `pg_trgm`*

**Ne Yapılacak:**
1. **Anlık Arama Önerisi (Autocomplete):**
   - `GET /api/ara/oneri?q=...` ucu: ilk 5 seri + ilk 5 cilt + eşleşen yayınevini kapak ve en ucuz fiyatla hızlıca döner.
   - `SearchForm.tsx` içine klavye (↑/↓/Enter/Esc) destekli hafif öneri kutusu ekle.
2. **Yazım Hatası Toleransı:**
   - Mevcut `fold()` normalizasyonuna ek olarak Postgres `pg_trgm` (veya PGlite uyumlu JS trigram/Dice fallback — `src/ingest/parse.ts` içindeki `similarity()` zaten hazır!) ile `"jujitsu kaysen"` → `"Jujutsu Kaisen"`, `"bersek"` → `"Berserk"` eşleşmelerini yakala.

**Dokunulacak Dosyalar:**
- Yeni API: `src/app/api/ara/oneri/route.ts`
- `src/components/SearchForm.tsx`
- `src/db/queries.ts`

**Kabul Kriterleri:**
- Arama kutusuna 2+ harf yazılınca 200ms içinde öneriler açılır; 1-2 harf hatalı yazımlarda doğru seri bulunur.

---

### Faz 8 — Canlıya Hazırlık: Yeni Mağaza Adaptörleri, Sponsorlu Alan & Otomatik Tarama
**İlham:** *SARTNAME.md tamamlama + sürdürülebilir gelir modeli*

**Ne Yapılacak:**
1. **Eksik Mağaza Adaptörleri:**
   - Öncelik 1 (klasik kitapçılar, `robots.txt` uyumlu): `BKM Kitap`, `Pandora` (`src/ingest/stores.ts` + `stores.test.ts`).
   - Öncelik 2 (pazaryerleri — resmi API / affiliate XML feed ile): `Amazon.com.tr`, `Hepsiburada`, `Trendyol`.
   - İleride ikinci el / baskısı tükenenler için ayrı `condition: "new" | "used"` ayrımıyla sahaf adaptörü (ör. `NadirKitap`).
2. **Sponsorlu Mağaza Arayüzü:**
   - Veritabanında zaten var olan `sponsoredSlots` tablosunu `/yonetim` panelinden yönetilebilir yap ve ilgili mağazayı açıkça **"Sponsorlu"** etiketiyle öne çıkar.
3. **Otomatik 6 Saatlik Tarama & Canlı Konfigürasyon:**
   - `.github/workflows/ingest.yml` (veya sunucu cron betiği) ile 6 saatte bir `npm run ingest` çalıştırma şablonu.
   - `NEXT_PUBLIC_DEMO=0`, gerçek `DATABASE_URL` ve SMTP (`SMTP_URL`, `MAIL_FROM`) üretim kontrol listesi.

**Dokunulacak Dosyalar:**
- `src/ingest/stores.ts`, `src/ingest/registry.ts`, `src/ingest/stores.test.ts`
- `src/db/admin.ts`, `src/app/yonetim/*`
- `.github/workflows/ingest.yml`

---

## 3. Önerilen Uygulama Sırası (Etki / Efor Dengesi)

| Sıra | Faz | Neden Bu Sırada? |
|---|---|---|
| 1 | **Faz 1** (Tarihi Dip + Kargo-Dahil Sepet + API Rate Limit) | Mevcut veriyle anında çalışır, siteyi diğer fiyat sitelerinden hemen ayırır. |
| 2 | **Faz 2** (OOP + Stok Alarmı) | Manga koleksiyoncularının en büyük acısına doğrudan çözüm; küçük şema değişikliği. |
| 3 | **Faz 3** (Okudum/İstiyorum + Japonya Durumu + Anime Köprüsü) | Koleksiyon ve keşif derinliğini katlar, benzersiz kimlik yaratır. |
| 4 | **Faz 4** (Çıkış Takvimi & Aylık Bütçe) | Kullanıcıyı siteye her hafta geri getiren alışkanlık motoru. |
| 5 | **Faz 5** (Kamera ISBN Tarama + PWA) | Kitapçıda/fuarda ağızdan ağıza yayılacak killer feature. |
| 6 | **Faz 6** (Paylaşılabilir Raf + OG Kartları + Kürasyon) | Sıfır reklam maliyetiyle organik/sosyal büyüme motoru. |
| 7 | **Faz 7** (Anlık Arama & Yazım Hatası Toleransı) | Katalog büyüdükçe dönüşümü ve hızı korur. |
| 8 | **Faz 8** (Yeni Mağazalar + Sponsorlu Alan + Cron) | Canlı trafik ve gelir modeli ölçeklemesi. |
