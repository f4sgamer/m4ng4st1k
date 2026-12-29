/**
 * Şemayı uygular ve ÖRNEK veriyi yükler.
 * Fiyatlar, çıkış tarihleri, stoklar ve seri-yayınevi eşlemeleri uydurmadır.
 * Yerel örnek veri 12 saatten eskiyse tazelenir. Uzak veritabanı yalnızca boşsa doldurulur.
 */
import { sql } from "drizzle-orm";
import { getHandle, rows } from "../src/db/client";
import * as s from "../src/db/schema";
import { applyAnimeGuides } from "../src/ingest/anime-guides";
import { undoMixedCatalogSeries } from "../src/ingest/ai-matcher";
import { dropSmallCovers } from "../src/ingest/covers";
import { mergeDuplicateSeries } from "../src/ingest/merge-series";
import { applyShelves } from "../src/ingest/shelves";
import { fold, slugify } from "../src/lib/text";

const DAY = 86_400_000;
const now = Date.now();
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const PUBLISHERS = ["Gerekli Şeyler", "Marmara Çizgi", "Akıl Çelen", "Kayıp Kıta", "Komikşeyler", "Athica", "Tekinmanga"];
const GENRES = ["Shonen", "Seinen", "Shoujo", "Isekai", "Korku", "Fantastik", "Gizem", "Spor", "Romantik"];
// [ad, site, kargo, ücretsiz kargo eşiği] (TL, uydurma)
const STORES: [string, string, number, number | null][] = [
  ["Kitapyurdu", "https://www.kitapyurdu.com/", 40, 300],
  ["Idefix", "https://www.idefix.com/", 45, 350],
  ["D&R", "https://www.dr.com.tr/", 45, 400],
  ["Amazon.com.tr", "https://www.amazon.com.tr/", 35, 200],
  ["Hepsiburada", "https://www.hepsiburada.com/", 40, 300],
  ["Trendyol", "https://www.trendyol.com/", 40, 250],
  ["BKM Kitap", "https://www.bkmkitap.com/", 50, 400],
  ["Pandora", "https://www.pandora.com.tr/", 60, null],
];
function makeIsbn(idx: number): string {
  const base = `978605${String(100000 + idx).slice(-6)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(base[i]) * (i % 2 ? 3 : 1);
  return base + String((10 - (sum % 10)) % 10);
}

// [başlık, yazar, yayınevi no, türler, durum, popülerlik, cilt, etiket fiyatı TL, jpDurum, jpCilt, animeNotu, animeDevamCilt]
const SERIES: [string, string, number, string[], "ongoing" | "completed", number, number, number, "ongoing" | "completed", number, string | null, number | null][] = [
  ["Berserk", "Kentaro Miura", 5, ["Seinen", "Fantastik"], "ongoing", 99, 8, 320, "ongoing", 42, "1997 animesi Altın Çağ arkını işler; 4. ciltten itibaren kesintisiz devam edebilirsin.", 4],
  ["One Piece", "Eiichiro Oda", 0, ["Shonen", "Fantastik"], "ongoing", 100, 12, 185, "ongoing", 110, "East Blue arkı (1–61. bölüm) 12. ciltte biter; 11. ciltten itibaren Grand Line başlar.", 11],
  ["Jujutsu Kaisen", "Gege Akutami", 0, ["Shonen", "Korku"], "completed", 95, 8, 190, "completed", 30, "1. Sezon 8. cilt ortasında (63. bölüm) biter; 8. ciltten devam edebilirsin.", 8],
  ["Chainsaw Man", "Tatsuki Fujimoto", 0, ["Shonen", "Korku"], "ongoing", 93, 7, 195, "ongoing", 19, "1. Sezon 38. bölümde biter; devamı 5. ciltten başlar.", 5],
  ["Death Note", "Tsugumi Ohba", 2, ["Shonen", "Gizem"], "completed", 90, 6, 210, "completed", 12, "Animesi tüm 12 cildi kapsar; L arkının sonu 6. ciltte.", 6],
  ["Vinland Saga", "Makoto Yukimura", 3, ["Seinen"], "completed", 88, 6, 260, "ongoing", 28, "1. Sezon 4. ciltte biter; Tarla arkı 5. ciltten başlar.", 5],
  ["Monster", "Naoki Urasawa", 5, ["Seinen", "Gizem"], "completed", 84, 5, 340, "completed", 18, "Animesi mangaya birebir sadıktır.", null],
  ["Uzumaki", "Junji Ito", 4, ["Korku", "Seinen"], "completed", 86, 3, 280, "completed", 3, null, null],
  ["Haikyu!!", "Haruichi Furudate", 1, ["Shonen", "Spor"], "completed", 80, 7, 180, "completed", 45, "1. Sezon 8. cilt civarında biter; 5. ciltten itibaren turnuva hızlanır.", 5],
  ["Re:Zero", "Tappei Nagatsuki", 6, ["Isekai", "Fantastik"], "ongoing", 76, 5, 200, "ongoing", 25, "1. Sezon 1. ark 2. ciltte biter; 3. ciltten devam edebilirsin.", 3],
  ["Nana", "Ai Yazawa", 4, ["Shoujo", "Romantik"], "ongoing", 74, 4, 240, "ongoing", 21, null, null],
  ["Fruits Basket", "Natsuki Takaya", 1, ["Shoujo", "Romantik"], "completed", 72, 6, 220, "completed", 23, null, null],
];

async function main() {
  const h = await getHandle();
  await h.migrate();
  const remote = Boolean(process.env.DATABASE_URL);
  const reset = process.argv.includes("--reset");
  const [state] = await rows<{ total: number; real: number; fresh: boolean | null }>(sql`
    SELECT count(*)::int AS total,
           (SELECT count(*)::int FROM stores WHERE source_type <> 'sample') AS real,
           (SELECT max(recorded_at) > now() - interval '12 hours' FROM price_history) AS fresh
    FROM stores`);
  if (state.total > 0) {
    if (state.real > 0 || (remote && !reset) || (state.fresh && !reset)) {
      await applyShelves();
      const mixed = await undoMixedCatalogSeries();
      if (mixed.series) console.log(`Karışık katalog temizliği: ${mixed.series} hatalı seri geri alındı (${mixed.undone} işlem).`);
      const merged = await mergeDuplicateSeries();
      if (merged) console.log(`Tekrar eden seriler birleştirildi: ${merged.moved} cilt taşındı, ${merged.removed} seri kaldırıldı${merged.missing.length ? `; bulunamayan: ${merged.missing.join(", ")}` : ""}.`);
      const small = await dropSmallCovers();
      if (small) console.log(`Düşük çözünürlüklü ${small} kapak kaldırıldı; büyükleri sonraki kapak taramasında aranır.`);
      const ag = await applyAnimeGuides();
      console.log(`Veritabanı hazır. Anime rehberi: ${ag.matched}/${ag.total} seri eşleşti, ${ag.updated} seri güncellendi.`);
      return h.close();
    }
    // Silme yalnızca tüm mağazalar örnekse mümkündür; kullanıcı tablolarına da cilt/seri üzerinden yayılır.
    await h.db.execute(sql`TRUNCATE stores, publishers, genres, series, volumes, listings, market_listings, news_items RESTART IDENTITY CASCADE`);
  }

  await h.db.transaction(async (db) => {
    const pubs = await db.insert(s.publishers).values(PUBLISHERS.map((name) => ({ name, slug: slugify(name) }))).returning();
    const gens = await db.insert(s.genres).values(GENRES.map((name) => ({ name, slug: slugify(name) }))).returning();
    const sts = await db.insert(s.stores).values(STORES.map(([name, homepage, fee, free]) => ({
      name, homepage, slug: slugify(name), adapterKey: slugify(name), sourceType: "sample" as const,
      shippingFee: fee * 100, freeShippingThreshold: free === null ? null : free * 100,
    }))).returning();

    const history: (typeof s.priceHistory.$inferInsert)[] = [];
    let isbnSeq = 1;
    for (const [si, [title, author, pub, gs, status, popularity, count, label, jpStatus, jpVolumes, animeNote, animeResumeVolume]] of SERIES.entries()) {
      const [se] = await db.insert(s.series).values({
        title, author, slug: slugify(title), publisherId: pubs[pub].id, status, popularity,
        jpStatus, jpVolumes, animeNote, animeResumeVolume,
      }).returning();
      await db.insert(s.seriesGenres).values(gs.map((g) => ({ seriesId: se.id, genreId: gens.find((x) => x.name === g)!.id })));
      const newest = int(3, 45);
      const vols = await db.insert(s.volumes).values(Array.from({ length: count }, (_, i) => {
        // İlk birkaç devam eden serinin son cildi ön sipariş / yakında çıksın (takvim testi).
        const upcoming = si < 3 && i === count - 1;
        const releaseAt = upcoming ? now + (6 + si * 7) * DAY : now - (newest + (count - 1 - i) * 55) * DAY;
        const isbn = makeIsbn(isbnSeq++);
        return {
          seriesId: se.id, number: i + 1, slug: `${slugify(title)}-cilt-${i + 1}`, isbn,
          releaseDate: new Date(releaseAt).toISOString().slice(0, 10),
          searchText: fold(`${title} ${i + 1} ${author} ${PUBLISHERS[pub]} ${isbn}`),
        };
      })).returning();

      for (const [vi, v] of vols.entries()) {
        const dropToday = rnd() < 0.18;
        const oop = (si === 0 && vi === 2) || (si === 4 && vi === 3); // 30+ gündür tüm mağazalarda stoksuz (OOP)
        const restocked = (si === 1 && vi === 3) || (si === 3 && vi === 2); // Uzun süre stoksuz kalıp yeni stoka dönen cilt
        const soldOut = oop || (!restocked && rnd() < 0.04);
        const chosen = sts.map((st) => ({ st, k: rnd() })).sort((a, b) => a.k - b.k).slice(0, int(3, 7)).map((x) => x.st);
        for (const [i, st] of chosen.entries()) {
          let price = Math.round(label * (0.68 + rnd() * 0.24)) * 100 - 10;
          const points: { price: number; at: number; inStock?: boolean }[] = [];
          for (let d = 92; d > 2; d -= int(8, 20)) {
            points.push({ price, at: now - d * DAY, inStock: oop && d < 45 ? false : restocked && d < 40 && d > 5 ? false : true });
            price = Math.max(label * 58, Math.min(label * 100, Math.round((price * (0.93 + rnd() * 0.14)) / 100) * 100 - 10));
          }
          if (oop) {
            points.push({ price, at: now - 42 * DAY, inStock: false });
          } else if (restocked && i === 0) {
            points.push({ price, at: now - 35 * DAY, inStock: false });
            points.push({ price, at: now - 6 * 3_600_000, inStock: true });
          } else if (dropToday && i === 0) {
            const others = Math.min(price, label * 70);
            points.push({ price: others, at: now - 2 * DAY, inStock: true });
            price = Math.round((others * (0.72 + rnd() * 0.14)) / 100) * 100 - 10;
            points.push({ price, at: now - int(1, 8) * 3_600_000, inStock: true });
          } else price = points.at(-1)!.price;
          const inStock = oop ? false : restocked ? i === 0 : !soldOut && rnd() > 0.1;
          const [l] = await db.insert(s.listings).values({
            storeId: st.id, volumeId: v.id, externalId: `ornek-${v.id}`, url: st.homepage,
            rawTitle: `${title} ${v.number}. Cilt`, rawPublisher: PUBLISHERS[pub], rawCategory: "Manga",
            isbn: v.isbn, price, listPrice: label * 100, inStock, matchStatus: "auto", matchScore: 1,
          }).returning({ id: s.listings.id });
          points.forEach((p, j) => history.push({
            listingId: l.id, price: p.price, inStock: p.inStock ?? (j === points.length - 1 ? inStock : true), recordedAt: new Date(p.at),
          }));
        }
      }
    }
    // Örnek verinin tazelik damgası: ilk ilanın şimdiki fiyatı.
    const last = history.findLast((x) => x.listingId === history[0].listingId)!;
    history.push({ ...last, recordedAt: new Date(now) });
    for (let i = 0; i < history.length; i += 500) await db.insert(s.priceHistory).values(history.slice(i, i + 500));

    // Örnek manga haberleri (sadece yerel demo veritabanı için).
    const firstSeries = await db.select({ id: s.series.id, slug: s.series.slug }).from(s.series);
    const idOf = (slug: string) => firstSeries.find((x) => x.slug === slug)?.id ?? null;
    await db.insert(s.newsItems).values([
      {
        slug: "berserk-yeni-baski-duyurusu-demo1",
        title: "Berserk serisinin yeni Türkçe baskıları yolda",
        summary: "Kentaro Miura'nın kült karanlık fantezi serisinin eksik ciltleri yeni baskı takvimine alındı.",
        url: "https://kayiprihtim.com/",
        source: "Kayıp Rıhtım",
        language: "tr",
        seriesId: idOf("berserk"),
        publishedAt: new Date(now - 5 * 3_600_000),
      },
      {
        slug: "one-piece-yeni-cilt-rekor-demo2",
        title: "One Piece yeni cildiyle Japonya satış listelerinde zirvede",
        summary: "Eiichiro Oda'nın uzun soluklu macerası yeni cildiyle ilk haftasında milyon barajını aştı.",
        url: "https://www.animenewsnetwork.com/",
        source: "Anime News Network",
        language: "en",
        seriesId: idOf("one-piece"),
        publishedAt: new Date(now - 18 * 3_600_000),
      },
      {
        slug: "chainsaw-man-film-uyarlamasi-demo3",
        title: "Chainsaw Man sinema filminden yeni fragman paylaşıldı",
        summary: "Tatsuki Fujimoto'nun popüler serisinin yeni arkını uyarlayan film için çıkış penceresi netleşti.",
        url: "https://frpnet.net/",
        source: "FRPNET",
        language: "tr",
        seriesId: idOf("chainsaw-man"),
        publishedAt: new Date(now - 36 * 3_600_000),
      },
    ]).onConflictDoNothing();

    console.log(`Örnek veri yüklendi: ${SERIES.length} seri, ${history.length} fiyat kaydı.`);
  });

  // Örnek ikinci el pazar yeri ilanları (yalnızca yerel demo modunda).
  const [demoSeller] = await h.db.insert(s.users).values({
    email: "koleksiyoner@ornek.mangastik.local",
    handle: "raf_koleksiyoner",
    shelfPublic: true,
    emailVerifiedAt: new Date(now),
  }).onConflictDoNothing().returning({ id: s.users.id });
  const sellerId = demoSeller?.id ?? (await rows<{ id: string }>(sql`SELECT id FROM users WHERE handle = 'raf_koleksiyoner' LIMIT 1`))[0]?.id;
  if (sellerId) {
    const { createMarketListing } = await import("../src/lib/market");
    const firstSeries = await rows<{ id: number; slug: string }>(sql`SELECT id, slug FROM series`);
    const idOf = (slug: string) => firstSeries.find((x) => x.slug === slug)?.id ?? null;
    await createMarketListing(sellerId, {
      seriesId: idOf("berserk"),
      isSet: true,
      volumeSpec: "1–3. Cilt",
      volumeCount: 3,
      title: "Berserk 1–3. Cilt Manga Seti — Athica (Sıfır Gibi)",
      description: "Kentaro Miura imzalı, Athica basımı Berserk 1–3. cilt seti. Şeffaf poşetli, sırtında kırılma yok, sigarasız ortamda saklandı.",
      condition: "sifir_gibi",
      conditionTags: ["Şeffaf koruma poşetli", "Sırtında kırılma yok", "Sigarasız ortam"],
      priceTl: 590,
      city: "İstanbul",
      district: "Kadıköy",
      deliveryMode: "ikisi",
      shippingPayer: "alici",
    });
    await createMarketListing(sellerId, {
      seriesId: idOf("chainsaw-man"),
      isSet: false,
      volumeSpec: "1. Cilt",
      volumeCount: 1,
      title: "Chainsaw Man 1. Cilt Manga — Gerekli Şeyler (Çok İyi)",
      description: "Bir kez özenle okundu, ilk baskı. Ankara içi elden teslim (%0 ücret) veya kargo ile gönderilir.",
      condition: "cok_iyi",
      conditionTags: ["1 kez okundu", "İlk baskı"],
      priceTl: 115,
      city: "Ankara",
      district: "Çankaya",
      deliveryMode: "ikisi",
      shippingPayer: "alici",
    });
  }

  await applyShelves();
  const ag = await applyAnimeGuides();
  console.log(`Anime rehberi uygulandı: ${ag.matched}/${ag.total} seri eşleşti, ${ag.updated} seri güncellendi.`);

  await h.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
