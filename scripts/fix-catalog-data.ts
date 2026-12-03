/**
 * Katalog veri iyileştirme scripti (idempotent & güvenli):
 * 1) Bölünmüş veya yazım hatalı serileri birleştirir (Another, Madoka Hayeletlerin, Seninle İçtiğim Sgara,
 *    Dük İle Gecem, Köpek Olmak İçin..., Solo Leveling, Disney W.I.T.C.H., All You Need Is Kill, Zombie Makeout Club).
 * 2) Türkiye'de gerçekten tamamlanmış seriler ile devam eden serileri doğru biçimde ayırır;
 *    orijinal (JP/KR) cilt sayısı ve durumunu jp_status / jp_volumes alanlarına işler.
 * 3) Gelecek tarihli / ön siparişli ciltlerin is_preorder bayrağını günceller.
 *
 * Kullanım: tsx scripts/fix-catalog-data.ts
 */
import { sql } from "drizzle-orm";
import { getDb, getHandle, rows } from "../src/db/client";
import { fold } from "../src/lib/text";

async function mergeSeries(fromSlug: string, toSlug: string, addAliases: string[] = []) {
  const db = await getDb();
  const [src] = await rows<{ id: number; title: string }>(sql`SELECT id, title FROM series WHERE slug = ${fromSlug} LIMIT 1`);
  const [dst] = await rows<{ id: number; title: string; slug: string; publisherId: number; author: string | null }>(
    sql`SELECT id, title, slug, publisher_id AS "publisherId", author FROM series WHERE slug = ${toSlug} LIMIT 1`,
  );
  if (!src || !dst || src.id === dst.id) return false;

  await db.transaction(async (tx) => {
    const srcVols = await rows<{ id: number; number: number; label: string | null }>(
      sql`SELECT id, number, label FROM volumes WHERE series_id = ${src.id} ORDER BY number, id`,
    );
    for (const v of srcVols) {
      const [existing] = await rows<{ id: number }>(
        sql`SELECT id FROM volumes WHERE series_id = ${dst.id} AND number = ${v.number} LIMIT 1`,
      );
      if (existing) {
        // Aynı cilt numarası hedefte zaten var: tüm ilanları ve kullanıcı kayıtlarını taşı
        await tx.execute(sql`UPDATE listings SET volume_id = ${existing.id}, match_status = 'auto' WHERE volume_id = ${v.id}`);
        await tx.execute(sql`DELETE FROM match_candidates WHERE volume_id = ${v.id}`);
        await tx.execute(sql`INSERT INTO collection_items (user_id, volume_id, read, paid_price, created_at)
          SELECT user_id, ${existing.id}, read, paid_price, created_at FROM collection_items WHERE volume_id = ${v.id}
          ON CONFLICT (user_id, volume_id) DO NOTHING`);
        await tx.execute(sql`DELETE FROM collection_items WHERE volume_id = ${v.id}`);
        await tx.execute(sql`INSERT INTO wishlist_items (user_id, volume_id, created_at)
          SELECT user_id, ${existing.id}, created_at FROM wishlist_items WHERE volume_id = ${v.id}
          ON CONFLICT (user_id, volume_id) DO NOTHING`);
        await tx.execute(sql`DELETE FROM wishlist_items WHERE volume_id = ${v.id}`);
        await tx.execute(sql`INSERT INTO price_alerts (user_id, volume_id, kind, target_price, active, last_notified_at, hit_price, created_at)
          SELECT user_id, ${existing.id}, kind, target_price, active, last_notified_at, hit_price, created_at FROM price_alerts WHERE volume_id = ${v.id}
          ON CONFLICT (user_id, volume_id) DO NOTHING`);
        await tx.execute(sql`DELETE FROM price_alerts WHERE volume_id = ${v.id}`);
        await tx.execute(sql`UPDATE market_listings SET volume_id = ${existing.id}, series_id = ${dst.id} WHERE volume_id = ${v.id}`);
        await tx.execute(sql`DELETE FROM volumes WHERE id = ${v.id}`);
      } else {
        // Cilt hedefte yok: doğrudan hedef seriye taşı
        const newSlug = v.number ? `${dst.slug}-cilt-${v.label ?? v.number}` : `${dst.slug}-tek-cilt`;
        await tx.execute(sql`
          UPDATE volumes
          SET series_id = ${dst.id},
              slug = CASE WHEN EXISTS (SELECT 1 FROM volumes x WHERE x.slug = ${newSlug} AND x.id <> ${v.id}) THEN ${`${newSlug}-${v.id}`} ELSE ${newSlug} END
          WHERE id = ${v.id}`);
      }
    }

    // Seri düzeyindeki kayıtları aktar
    await tx.execute(sql`INSERT INTO favorites (user_id, series_id, created_at)
      SELECT user_id, ${dst.id}, created_at FROM favorites WHERE series_id = ${src.id}
      ON CONFLICT (user_id, series_id) DO NOTHING`);
    await tx.execute(sql`DELETE FROM favorites WHERE series_id = ${src.id}`);

    await tx.execute(sql`INSERT INTO series_genres (series_id, genre_id)
      SELECT ${dst.id}, genre_id FROM series_genres WHERE series_id = ${src.id}
      ON CONFLICT (series_id, genre_id) DO NOTHING`);

    await tx.execute(sql`UPDATE book_notes SET series_id = ${dst.id}
      WHERE series_id = ${src.id}
        AND NOT EXISTS (SELECT 1 FROM book_notes b2 WHERE b2.user_id = book_notes.user_id AND b2.series_id = ${dst.id})`);
    await tx.execute(sql`DELETE FROM book_notes WHERE series_id = ${src.id}`);

    await tx.execute(sql`UPDATE news_items SET series_id = ${dst.id} WHERE series_id = ${src.id}`);
    await tx.execute(sql`UPDATE market_listings SET series_id = ${dst.id} WHERE series_id = ${src.id}`);

    // Takma adlara eski başlığı ekle
    const extraAliases = [...new Set([src.title, ...addAliases])];
    for (const al of extraAliases) {
      await tx.execute(sql`UPDATE series SET aliases = array_append(aliases, ${al}) WHERE id = ${dst.id} AND NOT (${al} = ANY(aliases))`);
    }

    await tx.execute(sql`DELETE FROM series WHERE id = ${src.id}`);
  });

  console.log(`✓ Birleştirildi: ${fromSlug} → ${toSlug}`);
  return true;
}

/** Türkiye'de gerçekten tüm ciltleri yayımlanıp bitmiş seriler ve tek ciltlik tam öyküler. */
const TR_COMPLETED_SLUGS = new Set([
  // Çok ciltli, Türkiye'de tüm ciltleri tamamlanmış seriler
  "olum-defteri-death-note",
  "fullmetal-alchemist-celik-simyaci",
  "iblis-keser",
  "titana-saldiri",
  "titana-saldiri-kayip-kizlar",
  "tokyo-gul",
  "tokyo-gul-re",
  "vadedilmis-yokyer",
  "suikast-sinifi",
  "noragami",
  "horimiya-horisan-ile-miyamurakun",
  "essiz-besizler",
  "disari-daki-kiz",
  "elfen-lied",
  "hellsing",
  "monster",
  "vampir-sovalye",
  "wotakoi",
  "bes-yaprak",
  "limit",
  "orange",
  "uzumaki",
  "tomie",
  "all-you-need-is-kill-1-oldur-yeter",
  "another",
  "yalinayak-gen",
  "genclik-yolculugu",
  "sessizligin-sesi",
  "planetes",
  "cagaster",
  "marry-grave",
  "ano-hana",
  "josee-kaplan-ve-balik",
  "seninle-bir-iklim",
  "the-breaker",
  "buyucu-kiz-madoka-magica-hayaletlerin-ayaklanisi",
  "insanligimi-yitirirken-ithaki-yayinlari",
  "rosario-vampire-tilsimli-kolye-ve-vampir",
  // Tek ciltlik tam hikayeler & tek ciltlik eksiksiz derlemeler (one-shot / complete omnibus)
  "look-back",
  "elveda-eri",
  "gyo",
  "cehennem-yildizi-remina",
  "eriyen-sinif",
  "kara-paradoks",
  "sensor",
  "frankenstein-junji-ito-basyapit-seckisi",
  "urperti-junji-ito-basyapit-seckisi",
  "mezarlar",
  "mimi-nin-dehset-oykuleri",
  "olulerin-ask-hastaligi",
  "kor-noktadaki-venus",
  "junji-ito-nun-kedi-gunlugu-yon-muu",
  "soichi",
  "pankreasini-yemek-istiyorum",
  "yine-ayni-ruyayi-gordum",
  "saniyede-5-santimetre",
  "senin-adin",
  "vitamin",
  "the-ghost-in-the-shell",
  "insanligimi-yitirirken",
  "ates-boceklerinin-isildayan-ormanlarina",
  "kelimeler-bahcesi",
  "yildiz-bekcisi-kopek",
  "benim-biricik-marikom",
  "emanonun-hatiralari",
  "yuruyen-adam",
  "louvre-un-koruyuculari",
  "cthulhu-nun-cagrisi",
  "sekiro-yan-hikaye-olumsuz-hanbei",
  "the-witcher-ronin",
  "yeon-un-mektubu",
  "itiraf",
  "monoton-blue",
  "tadimlik-otobus-hikayeleri",
]);

/** Orijinal (JP/KR) toplam cilt sayısı ve yayın durumu (kullanıcıya TR vs Orijinal farkını şeffafça göstermek için). */
const ORIGINAL_META: Record<string, { jpVolumes: number; jpStatus: "completed" | "ongoing" | "hiatus" }> = {
  "delicious-in-dungeon-zindan-lezzetleri": { jpVolumes: 14, jpStatus: "completed" },
  "sailor-moon": { jpVolumes: 12, jpStatus: "completed" },
  "dr-stone": { jpVolumes: 27, jpStatus: "completed" },
  "given": { jpVolumes: 9, jpStatus: "completed" },
  "sweet-home": { jpVolumes: 12, jpStatus: "completed" },
  "solo-leveling-webtoon": { jpVolumes: 14, jpStatus: "completed" },
  "takopi-nin-ilk-gunahi": { jpVolumes: 2, jpStatus: "completed" },
  "suzume": { jpVolumes: 3, jpStatus: "completed" },
  "kuzey-yildizi-nin-yumrugu": { jpVolumes: 18, jpStatus: "completed" },
  "k-on": { jpVolumes: 4, jpStatus: "completed" },
  "mari-nin-icindeyim": { jpVolumes: 9, jpStatus: "completed" },
  "gash-bell": { jpVolumes: 16, jpStatus: "completed" },
  "maid-sama-baskan-aslinda-bir-hizmetci": { jpVolumes: 18, jpStatus: "completed" },
  "paradise-kiss-cennet-opucugu": { jpVolumes: 5, jpStatus: "completed" },
  "astra-uzak-gezegenlerde": { jpVolumes: 5, jpStatus: "completed" },
  "bakemonogatari": { jpVolumes: 22, jpStatus: "completed" },
  "erased": { jpVolumes: 8, jpStatus: "completed" },
  "relife": { jpVolumes: 15, jpStatus: "completed" },
  "pandora-hearts": { jpVolumes: 24, jpStatus: "completed" },
  "mob-psycho-100": { jpVolumes: 16, jpStatus: "completed" },
  "akira": { jpVolumes: 6, jpStatus: "completed" },
  "kizlarin-kiyamet-yolculugu": { jpVolumes: 6, jpStatus: "completed" },
  "hell-s-paradise-jigokuraku-cehennemdeki-cennet": { jpVolumes: 13, jpStatus: "completed" },
  "liar-game": { jpVolumes: 19, jpStatus: "completed" },
  "btooom": { jpVolumes: 26, jpStatus: "completed" },
  "dengeki-daisy": { jpVolumes: 16, jpStatus: "completed" },
  "old-boy": { jpVolumes: 8, jpStatus: "completed" },
  "black-torch-kara-mesale": { jpVolumes: 5, jpStatus: "completed" },
  "dorohedoro": { jpVolumes: 23, jpStatus: "completed" },
  "ben-bir-kahramanim": { jpVolumes: 22, jpStatus: "completed" },
  "sihirli-kiz-sitesi": { jpVolumes: 16, jpStatus: "completed" },
  "kamisama-kiss-tanrilik-gorevine-basladim": { jpVolumes: 25, jpStatus: "completed" },
  "gecenin-cagrisi": { jpVolumes: 20, jpStatus: "completed" },
  "dead-dead-demons-dededede-destruction": { jpVolumes: 12, jpStatus: "completed" },
  "komi-konusmaktan-korkuyor": { jpVolumes: 37, jpStatus: "completed" },
  "iyi-geceler-punpun": { jpVolumes: 13, jpStatus: "completed" },
  "kaguya-sama-ask-savastir": { jpVolumes: 28, jpStatus: "completed" },
  "your-lie-in-april-nisan-yalani": { jpVolumes: 11, jpStatus: "completed" },
  "mashle": { jpVolumes: 18, jpStatus: "completed" },
  "fire-force-alev-gucu": { jpVolumes: 34, jpStatus: "completed" },
  "beastars": { jpVolumes: 22, jpStatus: "completed" },
  "happiness": { jpVolumes: 10, jpStatus: "completed" },
  "kaiju-no-8-8-no-lu-canavar": { jpVolumes: 16, jpStatus: "completed" },
  "ajin": { jpVolumes: 17, jpStatus: "completed" },
  "ikigami": { jpVolumes: 10, jpStatus: "completed" },
  "banana-fish": { jpVolumes: 19, jpStatus: "completed" },
  "vinland-saga-vinland-destani": { jpVolumes: 29, jpStatus: "completed" },
  "oyuncak-bebek-sevgilim": { jpVolumes: 15, jpStatus: "completed" },
  "shaman-king-saman-kral": { jpVolumes: 35, jpStatus: "completed" },
  "osi-no-ko": { jpVolumes: 16, jpStatus: "completed" },
  "akame-keser": { jpVolumes: 15, jpStatus: "completed" },
  "yalniz-kurt-ve-yavrusu": { jpVolumes: 28, jpStatus: "completed" },
  "tokyo-revengers": { jpVolumes: 31, jpStatus: "completed" },
  "gantz": { jpVolumes: 37, jpStatus: "completed" },
  "jujutsu-kaisen": { jpVolumes: 30, jpStatus: "completed" },
  "haikyu": { jpVolumes: 45, jpStatus: "completed" },
  "fairy-tail": { jpVolumes: 63, jpStatus: "completed" },
  "kuroko-nun-basketbolu": { jpVolumes: 30, jpStatus: "completed" },
  "yedi-olumcul-gunah": { jpVolumes: 41, jpStatus: "completed" },
  "kahramanlik-akademim": { jpVolumes: 42, jpStatus: "completed" },
  "bleach": { jpVolumes: 74, jpStatus: "completed" },
  "naruto": { jpVolumes: 72, jpStatus: "completed" },
  "parazit": { jpVolumes: 8, jpStatus: "completed" },
  "denizin-cocuklari": { jpVolumes: 5, jpStatus: "completed" },
  "buyucu-kiz-madoka-magica": { jpVolumes: 3, jpStatus: "completed" },
  "another": { jpVolumes: 4, jpStatus: "completed" },
  "berserk": { jpVolumes: 42, jpStatus: "ongoing" },
  "one-piece": { jpVolumes: 111, jpStatus: "ongoing" },
  "chainsaw-man": { jpVolumes: 20, jpStatus: "ongoing" },
  "blue-lock": { jpVolumes: 33, jpStatus: "ongoing" },
  "spy-x-family": { jpVolumes: 15, jpStatus: "ongoing" },
  "dandadan": { jpVolumes: 19, jpStatus: "ongoing" },
  "frieren": { jpVolumes: 14, jpStatus: "ongoing" },
  "sakamoto-days-sakamoto-gunleri": { jpVolumes: 21, jpStatus: "ongoing" },
};

async function main() {
  const h = await getHandle();
  const db = await getDb();

  console.log("=== 1. Bölünmüş ve yazım hatalı seriler düzeltiliyor ===");

  // 1a. Another: "Another 1. ve 2. Dönem" → "Another" (cilt 1-2 ve bekleyen 3-4 birleştir)
  const [anotherOld] = await rows<{ id: number; publisherId: number; author: string | null }>(
    sql`SELECT id, publisher_id AS "publisherId", author FROM series WHERE slug IN ('another-1-ve-2-donem', 'another') ORDER BY id LIMIT 1`,
  );
  if (anotherOld) {
    await db.execute(sql`
      UPDATE series
      SET title = 'Another',
          slug = 'another',
          aliases = ARRAY['Another 1. ve 2. Dönem', 'Another 3. ve 4. Dönem']
      WHERE id = ${anotherOld.id}`);
    await db.execute(sql`
      UPDATE volumes
      SET number = 1,
          label = '1-2',
          slug = 'another-cilt-1-2',
          search_text = ${fold(`Another 1-2 1 2 Dönem ${anotherOld.author ?? ""} Gerekli Şeyler`)}
      WHERE series_id = ${anotherOld.id} AND number IN (0, 1)`);

    // Bekleyen "Another 3.&4. Dönem" ilanlarını 3-4 cildine bağla
    const pendingAnother34 = await rows<{ id: number; coverUrl: string | null; rawReleaseDate: string | null }>(
      sql`SELECT id, cover_url AS "coverUrl", raw_release_date::text AS "rawReleaseDate"
          FROM listings
          WHERE lower(raw_title) LIKE '%another%' AND raw_title ~ '(3|4)' AND volume_id IS NULL`,
    );
    if (pendingAnother34.length) {
      const [existing34] = await rows<{ id: number }>(
        sql`SELECT id FROM volumes WHERE series_id = ${anotherOld.id} AND number = 3 LIMIT 1`,
      );
      let vol34Id = existing34?.id;
      if (!vol34Id) {
        const [ins] = await rows<{ id: number }>(sql`
          INSERT INTO volumes (series_id, number, label, slug, cover_url, release_date, search_text)
          VALUES (
            ${anotherOld.id}, 3, '3-4', 'another-cilt-3-4',
            ${pendingAnother34[0].coverUrl},
            ${pendingAnother34[0].rawReleaseDate}::date,
            ${fold(`Another 3-4 3 4 Dönem ${anotherOld.author ?? ""} Gerekli Şeyler`)}
          ) RETURNING id`);
        vol34Id = ins.id;
      }
      for (const l of pendingAnother34) {
        await db.execute(sql`UPDATE listings SET volume_id = ${vol34Id}, match_status = 'auto', match_score = 1 WHERE id = ${l.id}`);
      }
      console.log(`✓ Another: 1-2 & 3-4 ciltleri tek seride birleştirildi (${pendingAnother34.length} yeni ilan bağlandı).`);
    }
  }

  // 1b. Diğer bölünmüş / yazım hatalı serileri birleştir
  await mergeSeries("buyucu-kiz-madoka-magica-hayeletlerin-ayaklanisi", "buyucu-kiz-madoka-magica-hayaletlerin-ayaklanisi");
  await mergeSeries("seninle-ictigim-sgara", "seninle-ictigim-sigara");
  await mergeSeries("duk-ile-gecem", "duk-ile-ilk-gecem");
  await mergeSeries("kopek-olmak-icin-mukemmel-bir-gun", "kopek-olmak-icin-guzel-bir-gun");
  await mergeSeries("solo-leveling-manga", "solo-leveling-webtoon", ["Solo Leveling", "Solo Leveling Manga", "Solo Leveling Webtoon"]);
  await mergeSeries("disney-w-i-t-c-h", "disney-manga-witch", ["Disney W.I.T.C.H.", "Disney Manga - Witch"]);

  // 1c. Başlık temizliği
  await db.execute(sql`UPDATE series SET title = 'All You Need Is Kill / Öldür Yeter' WHERE slug = 'all-you-need-is-kill-1-oldur-yeter'`);
  await db.execute(sql`UPDATE series SET title = 'Solo Leveling' WHERE slug = 'solo-leveling-webtoon'`);
  await db.execute(sql`UPDATE series SET title = 'Disney W.I.T.C.H.' WHERE slug = 'disney-manga-witch'`);
  await db.execute(sql`UPDATE series SET title = 'Zombie Makeout Club' WHERE slug = 'zombie-makeout-club-ikinci-kitap-olum-kafasi'`);
  await db.execute(sql`UPDATE volumes SET number = 2, label = '2' WHERE slug = 'zombie-makeout-club-ikinci-kitap-olum-kafasi-tek-cilt' AND number = 0`);

  console.log("=== 2. Tamamlanmış / Devam Eden seri durumları doğrulanıyor ===");
  const allSeries = await rows<{ id: number; slug: string; title: string; status: string }>(
    sql`SELECT id, slug, title, status::text AS status FROM series`,
  );
  let fixedCompleted = 0;
  let fixedOngoing = 0;

  for (const se of allSeries) {
    const shouldBeCompleted = TR_COMPLETED_SLUGS.has(se.slug);
    const targetStatus = shouldBeCompleted ? "completed" : "ongoing";
    if (se.status !== targetStatus) {
      await db.execute(sql`UPDATE series SET status = ${targetStatus}::series_status WHERE id = ${se.id}`);
      if (targetStatus === "completed") fixedCompleted++;
      else fixedOngoing++;
    }
    const meta = ORIGINAL_META[se.slug];
    if (meta) {
      await db.execute(sql`
        UPDATE series
        SET jp_volumes = coalesce(jp_volumes, ${meta.jpVolumes}),
            jp_status = coalesce(jp_status, ${meta.jpStatus}::series_status)
        WHERE id = ${se.id}`);
    }
  }

  console.log(`✓ Durum güncellendi: ${fixedCompleted} tamamlandı, ${fixedOngoing} devam ediyor olarak düzeltildi.`);

  console.log("=== 3. Ön sipariş ve arama metinleri eşitleniyor ===");
  await db.execute(sql`
    UPDATE listings SET is_preorder = true
    WHERE (raw_release_date IS NOT NULL AND raw_release_date > current_date)
       OR lower(raw_title) LIKE '%ön sipariş%'
       OR lower(raw_title) LIKE '%on siparis%'`);
  await db.execute(sql`
    UPDATE volumes v SET is_preorder = (
      (v.release_date IS NOT NULL AND v.release_date > current_date)
      OR EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id AND l.is_preorder)
    )`);

  // İngilizce haberleri temizle
  const delEn = await db.execute(sql`DELETE FROM news_items WHERE language = 'en'`);
  console.log("✓ İngilizce haber temizliği tamamlandı.", delEn ? "" : "");

  await h.close();
  console.log("=== Katalog iyileştirme tamamlandı! ===");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
