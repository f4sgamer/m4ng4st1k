# PROJE: "MangaFiyat" – Manga Fiyat Karşılaştırma Sitesi

## Amaç
Türkiye'deki online mağazalarda satılan mangaları toplayıp her cilt için en ucuz fiyatı gösteren, Cimri/Akakçe benzeri bir fiyat karşılaştırma sitesi yap. Site SADECE manga satar gibi listeler; roman, çizgi roman (comic), artbook ve diğer kitaplar dışarıda kalmalı.

## Veri Kaynakları
- Mağazalar: Kitapyurdu, Idefix, D&R, Amazon.com.tr, Hepsiburada, Trendyol, BKM Kitap, Pandora ve ileride eklenecek diğerleri.
- Öncelik sırası: 1) resmi API / affiliate feed, 2) XML/ürün feed'i, 3) robots.txt'ye uyan, istek hızı sınırlı scraping.
- Her mağaza için ayrı bir "adapter" modülü olsun (yeni mağaza eklemek kolay olsun).
- Fiyatlar otomatik güncellensin (cron: 6 saatte bir) ve fiyat geçmişi veritabanında saklansın.

## Manga Filtreleme Mantığı
- Kategori adında "manga" geçen ürünleri al.
- Yayınevi listesiyle doğrula: Gerekli Şeyler, Marmara Çizgi, Akıl Çelen, Kayıp Kıta, Komikşeyler, Athica, Tekinmanga, vb. (liste admin panelinden düzenlenebilsin).
- Başlıkta "Cilt", "Vol", "#" gibi cilt numaralarını yakala.
- Aynı mangayı mağazalar arasında eşleştir: önce ISBN, ISBN yoksa "seri adı + cilt no + yayınevi" ile bulanık eşleştirme (fuzzy match).
- Emin olunamayan eşleşmeler admin panelde onaya düşsün.

## Sayfalar
1. Ana sayfa: arama çubuğu, "Bugün en çok düşenler", "Yeni çıkan ciltler", popüler seriler.
2. Liste/arama sayfası: kartlar halinde mangalar; her kartta kapak, seri adı, cilt no, yayınevi, EN UCUZ fiyat ve hangi mağazada olduğu.
3. Filtreler: yayınevi, tür (shonen, seinen, shoujo, isekai, korku...), fiyat aralığı, stokta olanlar, mağaza, kargo bedava, tamamlanmış seri.
4. Sıralama: en ucuz, en çok indirim, en yeni, popülerlik.
5. Ürün detay sayfası: tüm mağazaların fiyat tablosu (ucuzdan pahalıya), kargo dahil toplam fiyat, stok durumu, "Mağazaya git" butonu, 30/90 günlük fiyat geçmişi grafiği.
6. Seri sayfası: serinin tüm ciltleri tek ekranda, "Tüm seriyi en ucuza tamamla" hesaplaması (her cildi en ucuz mağazadan seçip toplam göster).
7. Fiyat alarmı: kullanıcı hedef fiyat girer, düşünce e-posta gelir.
8. Favoriler / koleksiyonum: kullanıcı sahip olduğu ciltleri işaretler, eksik ciltleri ve en ucuz fiyatlarını görür.

## Tasarım (Kahve & Siyah Tema)
- Ana renkler:
  - Arka plan: #0F0D0B (neredeyse siyah)
  - Kart yüzeyi: #1C1814 (koyu kahve-siyah)
  - Kenarlık / ayraç: #3A2E25
  - Vurgu (butonlar, en ucuz fiyat): #C08A5B (karamel kahve)
  - İkincil vurgu: #8B5E3C (koyu kahve)
  - Metin: #F2E8DC (krem), ikincil metin: #A89585
  - İndirim/fiyat düşüşü rozeti: #6FAF7A (yumuşak yeşil, az kullanılsın)
- Hava: sıcak, kahve dükkanı + manga dükkanı karışımı; sade ama karakterli.
- Yazı tipleri: başlıklar için güçlü bir display font (ör. "Bebas Neue" veya "Oswald"), metin için okunaklı bir font (ör. "Inter").
- Kartlarda kapak görseli büyük olsun, hover'da hafif yükselme ve karamel renkli kenarlık.
- En ucuz fiyat her zaman en dikkat çekici öğe olsun.
- Manga hissi için ince detaylar: başlıklarda hafif ekran tonu (halftone) dokusu, rozetlerde konuşma balonu şekli. Abartma.
- Tamamen responsive; önce mobil tasarla (alt sabit arama/filtre çubuğu).
- Hem koyu tema varsayılan olsun; açık tema istenirse krem arka plan + kahve vurgular.

## Teknik Gereksinimler
- Frontend: Next.js + TypeScript + Tailwind CSS
- Backend: Node.js (veya Python) + PostgreSQL
- Scraping: Playwright/Cheerio, kuyruk sistemi (BullMQ), proxy ve hız sınırlama desteği
- Arama: Meilisearch (Türkçe karakter ve yazım hatası toleransı)
- Grafikler: Recharts
- SEO: her manga ve seri için ayrı, sunucu tarafında oluşturulan sayfa; "Berserk 1. Cilt en ucuz fiyat" gibi başlıklar
- Admin panel: mağaza ekle/çıkar, eşleşme onayı, yayınevi listesi, scraper durum ekranı (son çalışma, hata sayısı)

## Gelir Modeli
- Mağaza linkleri affiliate link olsun (tıklama takibi).
- İleride: "öne çıkan mağaza" alanı (açıkça "Sponsorlu" etiketiyle).

## Teslim Sırası
1. Veritabanı şeması ve örnek veriyle çalışan arayüz
2. İlk 2 mağaza adapter'ı + eşleştirme
3. Filtreler, seri sayfası, fiyat geçmişi
4. Fiyat alarmı, kullanıcı hesabı, admin panel

Her adımdan sonra çalışan bir sürüm göster ve devam etmeden önce onay iste.
