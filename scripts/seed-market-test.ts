/**
 * İkinci el pazaryeri için gerçek katalog serilerine bağlı 6 örnek test ilanı ekler (veya --temizle ile siler).
 *   tsx scripts/seed-market-test.ts
 *   tsx scripts/seed-market-test.ts --temizle
 */
import { eq, sql } from "drizzle-orm";
import { getDb, getHandle, rows } from "../src/db/client";
import * as s from "../src/db/schema";
import { createMarketListing } from "../src/lib/market";
import { generateListingCopy, type MarketCondition } from "../src/lib/market-shared";

const TEST_EMAIL = "test.pazar@mangastik.local";
const TEST_HANDLE = "test_koleksiyoner";

async function main() {
  const h = await getHandle();
  await h.migrate();
  const db = await getDb();

  if (process.argv.includes("--temizle")) {
    const [u] = await rows<{ id: string }>(sql`SELECT id FROM users WHERE email = ${TEST_EMAIL} LIMIT 1`);
    if (u) {
      await db.delete(s.marketListings).where(eq(s.marketListings.sellerId, u.id));
      console.log("Test ilanları temizlendi.");
    } else {
      console.log("Silinecek test hesabı bulunamadı.");
    }
    await h.close();
    return;
  }

  let [u] = await rows<{ id: string }>(sql`SELECT id FROM users WHERE email = ${TEST_EMAIL} LIMIT 1`);
  if (!u) {
    const inserted = await db.insert(s.users).values({
      email: TEST_EMAIL,
      handle: TEST_HANDLE,
      shelfPublic: true,
      emailVerifiedAt: new Date(),
    }).returning({ id: s.users.id });
    u = inserted[0];
  }

  const existing = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM market_listings WHERE seller_id = ${u.id} AND status = 'active'`);
  if ((existing[0]?.n ?? 0) >= 6) {
    console.log(`Zaten ${existing[0].n} aktif test ilanı mevcut, yenisi eklenmedi.`);
    await h.close();
    return;
  }

  // Veritabanındaki en popüler gerçek serilerden (en az 1 kapağı ve stoklu fiyatı olan) 6 seri seç.
  const candidates = await rows<{
    id: number; title: string; author: string | null; publisher: string;
    firstVolId: number; firstVolNum: number; minPrice: number; volCount: number;
  }>(sql`
    SELECT s.id, s.title, s.author, p.name AS publisher,
      (SELECT v.id FROM volumes v WHERE v.series_id = s.id ORDER BY v.number ASC LIMIT 1) AS "firstVolId",
      (SELECT v.number FROM volumes v WHERE v.series_id = s.id ORDER BY v.number ASC LIMIT 1) AS "firstVolNum",
      (SELECT min(l.price)::int FROM volumes v JOIN listings l ON l.volume_id = v.id AND l.in_stock AND l.match_status IN ('auto','approved') JOIN stores st ON st.id = l.store_id AND st.active WHERE v.series_id = s.id) AS "minPrice",
      (SELECT count(*)::int FROM volumes v WHERE v.series_id = s.id) AS "volCount"
    FROM series s JOIN publishers p ON p.id = s.publisher_id AND p.allowed
    WHERE EXISTS (
      SELECT 1 FROM volumes v JOIN listings l ON l.volume_id = v.id AND l.in_stock
      WHERE v.series_id = s.id AND coalesce(v.cover_file, v.cover_url) IS NOT NULL
    )
    ORDER BY s.popularity DESC, "volCount" DESC
    LIMIT 6`);

  const specs: {
    isSet: boolean; count: number; condition: MarketCondition; tags: string[];
    city: string; district: string; delivery: "ikisi" | "kargo" | "elden"; payer: "alici" | "satici"; discount: number;
  }[] = [
    { isSet: true, count: 4, condition: "sifir_gibi", tags: ["Şeffaf koruma poşetli", "Sırtında kırılma yok", "Sigarasız ortam"], city: "İstanbul", district: "Kadıköy", delivery: "ikisi", payer: "alici", discount: 0.66 },
    { isSet: false, count: 1, condition: "cok_iyi", tags: ["1 kez okundu", "Sırtında kırılma yok"], city: "Ankara", district: "Çankaya", delivery: "ikisi", payer: "alici", discount: 0.58 },
    { isSet: true, count: 3, condition: "cok_iyi", tags: ["Şeffaf koruma poşetli", "İlk baskı"], city: "İzmir", district: "Karşıyaka", delivery: "kargo", payer: "satici", discount: 0.62 },
    { isSet: false, count: 1, condition: "iyi", tags: ["1 kez okundu", "Hafif sararma var"], city: "Bursa", district: "Nilüfer", delivery: "ikisi", payer: "alici", discount: 0.48 },
    { isSet: true, count: 5, condition: "sifir_gibi", tags: ["Şeffaf koruma poşetli", "Sigarasız ortam", "Poster / ayraç dahil"], city: "İstanbul", district: "Beşiktaş", delivery: "ikisi", payer: "alici", discount: 0.70 },
    { isSet: false, count: 1, condition: "cok_iyi", tags: ["Sigarasız ortam", "Sırtında kırılma yok"], city: "Eskişehir", district: "Tepebaşı", delivery: "elden", payer: "alici", discount: 0.55 },
  ];

  let added = 0;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const sp = specs[i % specs.length];
    const isSet = sp.isSet && c.volCount >= 3;
    const count = isSet ? Math.min(sp.count, c.volCount) : 1;
    const volumeSpec = isSet ? `1–${count}. Cilt` : `${c.firstVolNum}. Cilt`;
    const baseRetail = c.minPrice || 18000;
    const priceTl = Math.max(45, Math.round((baseRetail * count * sp.discount) / 500) * 5);

    const copy = generateListingCopy({
      seriesTitle: c.title,
      publisher: c.publisher,
      author: c.author,
      isSet,
      volumeSpec,
      condition: sp.condition,
      conditionTags: sp.tags,
      city: sp.city,
      deliveryMode: sp.delivery,
      shippingPayer: sp.payer,
    });

    const res = await createMarketListing(u.id, {
      seriesId: c.id,
      volumeId: isSet ? null : c.firstVolId,
      isSet,
      volumeSpec,
      volumeCount: count,
      title: copy.title,
      description: `${copy.description}\n\n(Örnek test ilanıdır — Yönetim Paneli > İkinci El üzerinden tek tıkla kaldırılabilir.)`,
      condition: sp.condition,
      conditionTags: sp.tags,
      priceTl,
      city: sp.city,
      district: sp.district,
      deliveryMode: sp.delivery,
      shippingPayer: sp.payer,
    });
    if (res.ok) {
      added++;
      console.log(`+ [${priceTl} TL] ${copy.title} -> /ikinci-el/${res.slug}`);
    } else {
      console.log(`- ${copy.title}: ${res.error}`);
    }
  }
  console.log(`Toplam ${added} test ilanı eklendi.`);
  await h.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
