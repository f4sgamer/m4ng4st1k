-- Fuar takvimi: kitap, anime ve çizgi roman fuarları (yönetim panelinden düzenlenir).
-- Başlangıç verisi Aralık 2026'da resmî/kamuya açık kaynaklardan derlendi; slug çakışırsa
-- yönetimde yapılmış düzenlemeler korunur (ON CONFLICT DO NOTHING).
CREATE TABLE IF NOT EXISTS "fairs" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "kind" text DEFAULT 'kitap' NOT NULL,
  "city" text NOT NULL,
  "venue" text NOT NULL,
  "address" text,
  "start_date" date,
  "end_date" date,
  "note" text,
  "organizer" text,
  "website" text,
  "source_name" text,
  "source_url" text,
  "verified" boolean DEFAULT false NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fairs_start_idx" ON "fairs" ("start_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fairs_city_idx" ON "fairs" ("city");--> statement-breakpoint
INSERT INTO "fairs" ("slug", "name", "kind", "city", "venue", "address", "start_date", "end_date", "note", "organizer", "website", "source_name", "source_url", "verified") VALUES
('ankara-kitap-fuari-2026', '24. Ankara Kitap Fuarı', 'kitap', 'Ankara', 'ATO Congresium', 'Söğütözü, Çankaya / Ankara', '2026-12-04', '2026-12-13', 'Konuk ülke Fransa. Her gün 10.00–20.00 arası açık.', 'Eylül Fuarcılık', NULL, 'Anadolu Ajansı', 'https://www.aa.com.tr/tr/kultur/24-ankara-kitap-fuari-kapilarini-acti/4148094', true),
('uluslararasi-istanbul-kitap-fuari-2026', '43. Uluslararası İstanbul Kitap Fuarı', 'kitap', 'İstanbul', 'Tüyap Fuar ve Kongre Merkezi', 'Cumhuriyet Mah. Eski Hadımköy Yolu Cad. No: 9/1, Büyükçekmece / İstanbul', '2026-12-12', '2026-12-20', 'Onur yazarı Latife Tekin. Tema: "Edebiyatın Gerçeği, Gerçeğin Edebiyatı".', 'TÜYAP', 'https://tuyapkitapfuarlari.com.tr/istanbul', 'TÜYAP Kitap Fuarları', 'https://tuyapkitapfuarlari.com.tr/', true),
('cukurova-kitap-fuari-2027', 'Çukurova Kitap Fuarı', 'kitap', 'Adana', 'Adana Uluslararası Fuar ve Kongre Merkezi', NULL, '2027-01-09', '2027-01-17', NULL, 'TÜYAP', 'https://tuyapkitapfuarlari.com.tr/adana', 'TÜYAP Fuar Takvimi', 'https://tuyap.com.tr/fuar-takvimi', true),
('turkiye-kitap-ve-kultur-fuari-istanbul-2027', '44. Türkiye Kitap ve Kültür Fuarı (İstanbul)', 'kitap', 'İstanbul', 'Fatih Camii Avlusu', 'Fatih / İstanbul', '2027-02-12', '2027-03-01', 'Açık hava fuarı; aynı tarihlerde Ankara''da da düzenlenir.', 'Vakıf Fuarcılık', NULL, 'TOBB Fuar Takvimi', 'https://fuarlar.tobb.org.tr/FuarTakvimi/2027', false),
('turkiye-kitap-ve-kultur-fuari-ankara-2027', '44. Türkiye Kitap ve Kültür Fuarı (Ankara)', 'kitap', 'Ankara', 'Hacı Bayram Camii Avlusu', 'Ulus, Altındağ / Ankara', '2027-02-12', '2027-03-01', 'Açık hava fuarı; aynı tarihlerde İstanbul''da da düzenlenir.', 'Vakıf Fuarcılık', NULL, 'TOBB Fuar Takvimi', 'https://fuarlar.tobb.org.tr/FuarTakvimi/2027', false),
('bursa-kitap-fuari-2027', 'Bursa Kitap Fuarı', 'kitap', 'Bursa', 'Merinos Atatürk Kongre ve Kültür Merkezi Fuar Alanı', 'Merinos, Osmangazi / Bursa', '2027-04-10', '2027-04-18', NULL, 'TÜYAP', 'https://tuyapkitapfuarlari.com.tr/bursa', 'TÜYAP Fuar Takvimi', 'https://tuyap.com.tr/fuar-takvimi', true),
('izmir-kitap-fuari-2027', '9. İzmir Kitap Fuarı (İZKİTAP)', 'kitap', 'İzmir', 'Kültürpark (İzmir Uluslararası Fuar Alanı)', 'Kültürpark, Konak / İzmir', '2027-04-16', '2027-04-25', 'Tarih fuar takvimi sitelerinden alındı; 8. fuar Eylül 2026''da yapılmıştı. Resmî duyuruyu kontrol et.', 'İzmir Büyükşehir Belediyesi / İZFAŞ', NULL, 'Fuar takvimleri', 'https://albibilet.com/fuarlar/2027/', false),
('eskisehir-kitap-fuari-2027', 'Eskişehir Kitap Fuarı', 'kitap', 'Eskişehir', 'Eskişehir Ticaret Odası – Tüyap Fuar Merkezi', NULL, '2027-05-08', '2027-05-16', NULL, 'TÜYAP', 'https://tuyap.com.tr/fuarlar/eskisehir-kitap-fuari', 'TÜYAP Fuar Takvimi', 'https://tuyap.com.tr/fuar-takvimi', true),
('diyarbakir-kitap-fuari-2027', 'Diyarbakır Kitap Fuarı', 'kitap', 'Diyarbakır', 'Mezopotamya Uluslararası Fuar ve Kongre Merkezi', NULL, '2027-09-25', '2027-10-03', NULL, 'TÜYAP', 'https://tuyapkitapfuarlari.com.tr/', 'TÜYAP Fuar Takvimi', 'https://tuyap.com.tr/fuar-takvimi', true),
('antalya-kitap-fuari-2027', '17. Antalya Kitap Fuarı', 'kitap', 'Antalya', 'Cam Piramit Sabancı Kongre ve Fuar Merkezi', NULL, '2027-10-01', '2027-10-10', 'Tarih, 16. fuarın kapanışında düzenleyiciler tarafından duyuruldu.', 'Antalya Büyükşehir Belediyesi', NULL, 'Basın haberleri', 'https://www.ereglionder.com.tr/antalya-kitap-fuari-rekorla-kapanis-yapti', true),
('denizli-kitap-fuari-2027', 'Denizli Kitap Fuarı', 'kitap', 'Denizli', 'EGS Fuar Alanı', NULL, '2027-10-16', '2027-10-24', NULL, 'TÜYAP', 'https://tuyapkitapfuarlari.com.tr/', 'TÜYAP Fuar Takvimi', 'https://tuyap.com.tr/fuar-takvimi', true),
('kocaeli-kitap-fuari', 'Uluslararası Kocaeli Kitap Fuarı', 'kitap', 'Kocaeli', 'Kocaeli Kongre Merkezi', 'Yenidoğan Mah. Salim Dervişoğlu Cad. No: 16 Sekapark, İzmit / Kocaeli', NULL, NULL, '2027 tarihi henüz açıklanmadı. 16. fuar 3–11 Ekim 2026''da yapıldı.', 'Kocaeli Büyükşehir Belediyesi', NULL, 'Basın haberleri', 'https://www.ekonomim.com/sehirler/kocaeli-kitap-fuari-16-kez-kapilarini-aciyor-haberi-921496', false)
ON CONFLICT ("slug") DO NOTHING;
