-- Topluluğun ilk sohbet başlatıcıları: "admin" adıyla açılan tartışma başlıkları ve haber yorumları.
-- Yıldızlı baskı değerlendirmesi EKLENMEZ (gerçek deneyime dayanmayan değerlendirme yanıltıcı olur).
-- Yazar: handle'ı "admin" olan yönetici; yoksa kullanıcı adı olmayan ilk yönetici "admin" adını alır;
-- o da yoksa giriş yapılamayan (parolasız) bir "admin" hesabı açılır.
DO $$
DECLARE
  uid uuid;
BEGIN
  SELECT id INTO uid FROM users WHERE handle = 'admin' AND role = 'admin' LIMIT 1;
  IF uid IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE handle = 'admin') THEN
    SELECT id INTO uid FROM users WHERE role = 'admin' AND handle IS NULL ORDER BY created_at LIMIT 1;
    IF uid IS NOT NULL THEN
      UPDATE users SET handle = 'admin' WHERE id = uid;
    ELSE
      INSERT INTO users (email, password_hash, role, handle)
      VALUES ('admin@mangastik.invalid', NULL, 'admin', 'admin')
      ON CONFLICT (email) DO NOTHING
      RETURNING id INTO uid;
    END IF;
  END IF;
  IF uid IS NULL THEN
    RAISE NOTICE 'admin kullanıcısı bulunamadı; topluluk içerikleri eklenmedi';
    RETURN;
  END IF;

  INSERT INTO threads (series_id, user_id, kind, title, body, spoiler_up_to, last_post_at, created_at)
  SELECT s.id, uid, 'discussion', x.title, x.body, x.spoiler, now() - x.ago::interval, now() - x.ago::interval
  FROM (VALUES
    ('berserk',
     'Altın Çağ arkını ilk kez mangadan okuyanlar, anime ile en büyük fark sizce ne?',
     E'1997 animesiyle tanıştım, mangaya çok sonra geçtim. Bence en büyük fark Miura''nın çizimlerinin anlattıkları; bazı sayfalarda tek bir panel bir bölüm kadar şey söylüyor.\n\nSizin için mangaya geçince "bunu animede kaçırmışım" dediğiniz an hangisiydi? Hikâye detayı yazacaksanız spoiler seçeneğini işaretlemeyi unutmayın.',
     NULL::int, '6 days 4 hours 12 minutes'),
    ('jujutsu-kaisen',
     'Jujutsu Kaisen finali hakkında ne düşünüyorsunuz? (spoiler)',
     E'Seri bitti ve hâlâ kafamda dönüp duruyor. Shinjuku savaşının temposunu çok sevdim ama bazı karakterlerin hikâyesi bana biraz aceleye gelmiş gibi geldi.\n\nSizce son bölüm seriye yakıştı mı? En çok kimin sonu içinizi burktu?',
     0, '5 days 7 hours 40 minutes'),
    ('one-piece',
     'One Piece''e sıfırdan başlayacaklara tavsiyeniz ne olur?',
     E'Arkadaşlarımdan en çok gelen soru bu: "1000+ bölüm, nereden başlayayım?"\n\nBen East Blue''yu mangadan okumayı öneriyorum, ilk 12 cilt bayağı hızlı akıyor. Sonra isteyen animeye geçebilir. Siz nasıl başladınız, ilk hangi arkta "tamam, bu seri benim serim" dediniz?',
     NULL, '4 days 22 hours 5 minutes'),
    ('frieren',
     'Frieren neden bu kadar sevildi? Bence cevabı sessiz sayfalarda',
     E'Aksiyon serilerinden sonra Frieren okumak bana çok iyi geldi. Büyük dövüşler yerine küçük anılar, yolda geçen yıllar, bir çiçek tarlası...\n\nSizce Frieren''i diğer fantastik serilerden ayıran şey ne? En sevdiğiniz yolculuk arkadaşı kim?',
     NULL, '3 days 9 hours 51 minutes'),
    ('chainsaw-man',
     'Chainsaw Man: 1. kısım mı 2. kısım mı?',
     E'Denji''nin hikâyesi ile Asa''nın hikâyesi bambaşka tadlar veriyor. Ben ilk kısmın kaosunu biraz özlüyorum ama ikinci kısmın karakter odaklı yanını da hafife almamak lazım.\n\nSiz hangi tarafdasınız? Fujimoto''nun en "ne okudum ben şimdi" dedirten sahnesi hangisiydi?',
     NULL, '2 days 18 hours 27 minutes'),
    ('monster',
     'Monster''ı bitirenler: Johan''ı nasıl yorumluyorsunuz? (spoiler)',
     E'Urasawa''nın en sevdiğim serisi. Bitirdikten sonra birkaç gün aklımdan çıkmadı. Johan gerçekten "doğuştan kötü" müydü, yoksa yaşadıkları mı onu bu hâle getirdi?\n\nFinal sahnesini nasıl yorumladınız, merak ediyorum.',
     0, '1 day 23 hours 3 minutes'),
    ('dandadan',
     'Dandadan''ın çizimleri sizce de manga sayfasında ayrı bir seviye mi?',
     E'Animesi çok iyi ama Yukinobu Tatsu''nun sayfa düzenleri bambaşka. Özellikle hızlı aksiyon sahnelerinde paneller neredeyse sayfadan taşıyor.\n\nDandadan''ı mangadan takip eden var mı? En sevdiğiniz ark hangisi?',
     NULL, '1 day 2 hours 44 minutes'),
    ('akira',
     'Akira''yı okumadan önce filmini izlemek gerekir mi?',
     E'Filmi yıllar önce izlemiştim, mangayı okuyunca aslında hikâyenin ne kadar büyük olduğunu fark ettim. Film mangadaki hikâyenin ancak bir kısmını anlatabiliyor.\n\nSizce önce hangisi? Filmi izleyip mangaya geçenler pişman oldu mu?',
     NULL, '9 hours 18 minutes')
  ) AS x(slug, title, body, spoiler, ago)
  JOIN series s ON s.slug = x.slug
  WHERE NOT EXISTS (SELECT 1 FROM threads t WHERE t.user_id = uid AND t.title = x.title);

  INSERT INTO posts (user_id, news_id, body, created_at)
  SELECT uid, n.id, x.body, greatest(n.published_at + interval '40 minutes', now() - x.ago::interval)
  FROM (VALUES
    ('netflix-one-piece-in-yeni-versiyonunun-fragmanini-ve-yayin-tarihi-609aaf6',
     E'Remake haberi ilk çıktığında "gerek var mıydı" demiştim ama fragmanı görünce fikrim değişmeye başladı. East Blue''yu bugünün animasyon kalitesiyle izlemek güzel olacak. Siz izleyecek misiniz yoksa mangadan mı devam?',
     '5 days 2 hours 30 minutes'),
    ('rebuild-of-evangelion-filmleri-18-aralik-ta-netflix-e-geliyor-dor-6dd8674',
     E'Dört filmi art arda izlemek için tam yılbaşı öncesi denk geldi. Diziyi bilip filmleri izlemeyen varsa 3.0''dan sonra hikâyenin nereye gittiğine şaşıracaksınız, şimdiden söyleyeyim.',
     '3 days 1 hour 10 minutes'),
    ('steel-ball-run-animesi-25-haziran-2027-de-netflix-e-donuyor-jojo--76576df',
     E'Steel Ball Run benim JoJo''daki favori kısmım, sonunda geliyor! Haziran çok uzak ama mangadan okumamış olanlar için bekleme süresi tam bir fırsat bence.',
     '2 days 6 hours 45 minutes'),
    ('spy-x-family-4-sezon-2027-de-crunchyroll-da-platform-yeni-sezonu--8eb8bf5',
     E'Anya''sız bir yıl daha geçmeyecek, iyi haber :) Yeni sezonun mangada hangi bölümleri kapsayacağını tahmin eden var mı?',
     '14 hours 20 minutes')
  ) AS x(slug, body, ago)
  JOIN news_items n ON n.slug = x.slug
  WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.user_id = uid AND p.news_id = n.id);
END $$;
