/**
 * Şemayı uygular ve ÖRNEK veriyi yükler.
 * Fiyatlar, çıkış tarihleri, stoklar ve seri-yayınevi eşlemeleri uydurmadır.
 * Yerel örnek veri 12 saatten eskiyse tazelenir. Uzak veritabanı yalnızca boşsa doldurulur.
 */
import { sql } from "drizzle-orm";
import { getHandle, rows } from "../src/db/client";
import * as s from "../src/db/schema";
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
// [başlık, yazar, yayınevi no, türler, durum, popülerlik, cilt, etiket fiyatı TL]
const SERIES: [string, string, number, string[], "ongoing" | "completed", number, number, number][] = [
  ["Berserk", "Kentaro Miura", 5, ["Seinen", "Fantastik"], "ongoing", 99, 8, 320],
  ["One Piece", "Eiichiro Oda", 0, ["Shonen", "Fantastik"], "ongoing", 100, 12, 185],
  ["Jujutsu Kaisen", "Gege Akutami", 0, ["Shonen", "Korku"], "completed", 95, 8, 190],
  ["Chainsaw Man", "Tatsuki Fujimoto", 0, ["Shonen", "Korku"], "ongoing", 93, 7, 195],
  ["Death Note", "Tsugumi Ohba", 2, ["Shonen", "Gizem"], "completed", 90, 6, 210],
  ["Vinland Saga", "Makoto Yukimura", 3, ["Seinen"], "completed", 88, 6, 260],
  ["Monster", "Naoki Urasawa", 5, ["Seinen", "Gizem"], "completed", 84, 5, 340],
  ["Uzumaki", "Junji Ito", 4, ["Korku", "Seinen"], "completed", 86, 3, 280],
  ["Haikyu!!", "Haruichi Furudate", 1, ["Shonen", "Spor"], "completed", 80, 7, 180],
  ["Re:Zero", "Tappei Nagatsuki", 6, ["Isekai", "Fantastik"], "ongoing", 76, 5, 200],
  ["Nana", "Ai Yazawa", 4, ["Shoujo", "Romantik"], "ongoing", 74, 4, 240],
  ["Fruits Basket", "Natsuki Takaya", 1, ["Shoujo", "Romantik"], "completed", 72, 6, 220],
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
      console.log("Veritabanı hazır, veri değiştirilmedi.");
      return h.close();
    }
    // Silme yalnızca tüm mağazalar örnekse mümkündür; kullanıcı tablolarına da cilt/seri üzerinden yayılır.
    await h.db.execute(sql`TRUNCATE stores, publishers, genres, series, volumes, listings RESTART IDENTITY CASCADE`);
  }

  await h.db.transaction(async (db) => {
    const pubs = await db.insert(s.publishers).values(PUBLISHERS.map((name) => ({ name, slug: slugify(name) }))).returning();
    const gens = await db.insert(s.genres).values(GENRES.map((name) => ({ name, slug: slugify(name) }))).returning();
    const sts = await db.insert(s.stores).values(STORES.map(([name, homepage, fee, free]) => ({
      name, homepage, slug: slugify(name), adapterKey: slugify(name), sourceType: "sample" as const,
      shippingFee: fee * 100, freeShippingThreshold: free === null ? null : free * 100,
    }))).returning();

    const history: (typeof s.priceHistory.$inferInsert)[] = [];
    for (const [title, author, pub, gs, status, popularity, count, label] of SERIES) {
      const [se] = await db.insert(s.series).values({ title, author, slug: slugify(title), publisherId: pubs[pub].id, status, popularity }).returning();
      await db.insert(s.seriesGenres).values(gs.map((g) => ({ seriesId: se.id, genreId: gens.find((x) => x.name === g)!.id })));
      const newest = int(3, 60);
      const vols = await db.insert(s.volumes).values(Array.from({ length: count }, (_, i) => ({
        seriesId: se.id, number: i + 1, slug: `${slugify(title)}-cilt-${i + 1}`,
        releaseDate: new Date(now - (newest + (count - 1 - i) * 75) * DAY).toISOString().slice(0, 10),
        searchText: fold(`${title} ${i + 1} ${author} ${PUBLISHERS[pub]}`),
      }))).returning();

      for (const v of vols) {
        const dropToday = rnd() < 0.18;
        const soldOut = rnd() < 0.04;
        const chosen = sts.map((st) => ({ st, k: rnd() })).sort((a, b) => a.k - b.k).slice(0, int(3, 7)).map((x) => x.st);
        for (const [i, st] of chosen.entries()) {
          let price = Math.round(label * (0.68 + rnd() * 0.24)) * 100 - 10;
          const points: { price: number; at: number }[] = [];
          for (let d = 92; d > 2; d -= int(8, 20)) {
            points.push({ price, at: now - d * DAY });
            price = Math.max(label * 58, Math.min(label * 100, Math.round((price * (0.93 + rnd() * 0.14)) / 100) * 100 - 10));
          }
          if (dropToday && i === 0) {
            const others = Math.min(price, label * 70);
            points.push({ price: others, at: now - 2 * DAY });
            price = Math.round((others * (0.72 + rnd() * 0.14)) / 100) * 100 - 10;
            points.push({ price, at: now - int(1, 8) * 3_600_000 });
          } else price = points.at(-1)!.price;
          const inStock = !soldOut && rnd() > 0.1;
          const [l] = await db.insert(s.listings).values({
            storeId: st.id, volumeId: v.id, externalId: `ornek-${v.id}`, url: st.homepage,
            rawTitle: `${title} ${v.number}. Cilt`, rawPublisher: PUBLISHERS[pub], rawCategory: "Manga",
            price, listPrice: label * 100, inStock, matchStatus: "auto", matchScore: 1,
          }).returning({ id: s.listings.id });
          points.forEach((p, j) => history.push({
            listingId: l.id, price: p.price, inStock: j === points.length - 1 ? inStock : true, recordedAt: new Date(p.at),
          }));
        }
      }
    }
    // Örnek verinin tazelik damgası: ilk ilanın şimdiki fiyatı.
    const last = history.findLast((x) => x.listingId === history[0].listingId)!;
    history.push({ ...last, recordedAt: new Date(now) });
    for (let i = 0; i < history.length; i += 500) await db.insert(s.priceHistory).values(history.slice(i, i + 500));
    console.log(`Örnek veri yüklendi: ${SERIES.length} seri, ${history.length} fiyat kaydı.`);
  });
  await h.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
