import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { fold, slugify } from "@/lib/text";
import type { RawItem, StoreAdapter } from "./adapters";
import { PoliteClient } from "./http";
import { Matcher } from "./match";
import { ADAPTERS } from "./registry";
import { isbn13, mangaFilter, parseTitle, publisherKey } from "./parse";

/** Şartnamedeki liste + yalnızca/çoğunlukla manga basan yayınevleri. Diğerleri onay bekler. */
const ALLOWED = [
  "Gerekli Şeyler", "Marmara Çizgi", "Akıl Çelen", "Kayıp Kıta", "Komikşeyler", "Athica", "Tekinmanga",
  "Kurukafa", "Tokyo Manga", "Beta Byou", "Otto Manga", "Senpai",
  "Artemis Yayınları", "Dex Kitap", "İthaki Yayınları", "Satori", "Desen Yayınları", "Süpersonik Komiks", "Yolgezer Yayınları", "Yakamoz Yayıncılık",
  "Hayalperest Kitap", "Uykulu Kahve Yayınları", "Yuzu", "Aydere Kitap", "Pamiray Yayınları", "Yordam Kitap", "Everest Yayınları",
  "Aile Yayınları", "Aba Yayınları", "Eksik Parça Yayınları", "Jbc Yayıncılık", "Remzi Kitabevi",
];
/** Manga dışında kitap da basan yayınevlerinden yalnızca bu başlıklar alınır. */
const ONLY = new Map(Object.entries({
  "Desen Yayınları": /^yalınayak gen(?! - bitmeyen savaş \()/i, "Hayalperest Kitap": /apple black|hammer|t[ıi]tank[iı]ng|clock str/i,
  "Yordam Kitap": /manga/i, "Everest Yayınları": /manga/i, "Aba Yayınları": /manga/i, "Aile Yayınları": /manga/i,
  "Eksik Parça Yayınları": /zombie makeout/i, "Jbc Yayıncılık": /ronin/i, "Remzi Kitabevi": /manga/i, "Süpersonik Komiks": /bulutların|great trailers|horti|mamiya|ojojojo/i,
}).map(([k, v]) => [publisherKey(k), v]));
const ALLOWED_KEYS = new Map(ALLOWED.map((n) => [publisherKey(n), n]));

const titleCase = (n: string) => n === n.toLocaleUpperCase("tr-TR")
  ? n.toLocaleLowerCase("tr-TR").replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toLocaleUpperCase("tr-TR")) : n;

/** Yalnızca örnek veri varsa siler; gerçek mağaza kaydı varsa hiçbir şeye dokunmaz. */
export async function purgeSample() {
  const [c] = await rows<{ sample: number; real: number }>(sql`
    SELECT count(*) FILTER (WHERE source_type = 'sample')::int AS sample, count(*) FILTER (WHERE source_type <> 'sample')::int AS real FROM stores`);
  if (c.sample > 0 && c.real === 0) {
    await (await getDb()).execute(sql`TRUNCATE stores, publishers, genres, series, volumes, listings RESTART IDENTITY CASCADE`);
    console.log("Örnek veri silindi.");
  }
}

async function ensureStore(a: StoreAdapter) {
  const db = await getDb();
  await db.insert(s.stores).values({
    ...a.store, adapterKey: a.key, sourceType: "scrape",
  }).onConflictDoNothing();
  return (await db.select().from(s.stores).where(eq(s.stores.slug, a.store.slug)))[0];
}

/**
 * Tek mağaza taramasının üst süresi. 6 saatlik zamanlanmış iş tüm mağazaları sırayla tarar;
 * yavaş bir mağaza (ör. 8 listeli Kitap Ambarı) işi zaman aşımına sokup alarm, haber ve kapak
 * adımlarını hiç çalıştırmıyordu. Süre dolunca taranan kadarı kaydedilir, tarama "eksik" sayılır
 * (eksik taramada görülmeyen ürünler stoktan düşülmez).
 */
export const CRAWL_BUDGET_MS = Number(process.env.INGEST_STORE_BUDGET_MS) || 12 * 60_000;

async function crawl(a: StoreAdapter, http: PoliteClient) {
  const items = new Map<string, RawItem>();
  let errors = 0, lastError: string | null = null, complete = true;
  const deadline = Date.now() + CRAWL_BUDGET_MS;
  scan: for (const list of a.lists ?? [undefined])
    for (let p = 1, last = 1; p <= last; p++) {
      if (Date.now() > deadline) {
        complete = false;
        lastError = `Süre sınırı (${Math.round(CRAWL_BUDGET_MS / 60_000)} dk) doldu; tarama kısmi kaydedildi`;
        break scan;
      }
      try {
        const r = a.parsePage(await http.get(a.pageUrl(p, list)));
        if (p === 1 && !r.items.length) {
          if (a.lists) break;
          throw new Error("İlk sayfada ürün yok: sayfa yapısı değişmiş olabilir");
        }
        if (p === 1 || a.catalogOnly || a.pagedUntilEmpty) last = Math.min(Math.max(last, r.lastPage), 300);
        // Bazı mağazalar toplamı fazla bildirir: boş sayfa listenin sonudur.
        if (!r.cards && (a.catalogOnly || a.pagedUntilEmpty)) break;
        if (!r.cards) { complete = false; lastError = `Sayfa ${p} boş`; if (++errors > 5) break scan; }
        r.items.forEach((i) => items.set(i.externalId, i));
      } catch (e) {
        errors++; complete = false;
        lastError = e instanceof Error ? e.message : String(e);
        if (p === 1 || (e as Error).constructor.name === "BlockedError" || errors > 5) break scan;
      }
    }
  return { items: [...items.values()], errors, lastError, complete };
}

export async function ingestStore(a: StoreAdapter, opts: { items?: RawItem[]; isbnBudget?: number } = {}) {
  const db = await getDb();
  const store = await ensureStore(a);
  if (!store.active) return console.log(`${store.name}: pasif, atlandı.`);
  const [run] = await db.insert(s.scraperRuns).values({ storeId: store.id }).returning();
  const http = new PoliteClient(a.origin, store.minRequestIntervalMs);
  try {
    const c = opts.items ? { items: opts.items, errors: 0, lastError: null, complete: true } : await crawl(a, http);
    let kept = [...new Map(c.items.map((i) => [i.externalId, i])).values()].filter((i) => mangaFilter(i).ok);
    if (a.catalogOnly || a.allowedPublishersOnly) {
      const ok = new Set((await db.select().from(s.publishers).where(eq(s.publishers.allowed, true))).map((p) => publisherKey(p.name)));
      kept = kept.filter((i) => i.publisher && ok.has(publisherKey(i.publisher)));
    }
    const updated = await saveListings(store.id, kept, c.complete);
    const isbn = await fillIsbns(store.id, http, opts.isbnBudget ?? 0);
    await matchAll();
    if (!a.catalogOnly) await refreshRanks(store.id, kept);
    const runStatus = c.errors + isbn.errors || !c.complete ? (c.items.length ? "partial" : "failed") : "success";
    await db.update(s.scraperRuns).set({
      status: runStatus, finishedAt: new Date(),
      itemsSeen: c.items.length, itemsUpdated: updated, errorCount: c.errors + isbn.errors, lastError: c.lastError ?? isbn.lastError,
    }).where(eq(s.scraperRuns.id, run.id));
    console.log(`${store.name}: ${c.items.length} ürün, ${kept.length} manga, ${updated} değişiklik, ${isbn.done} ISBN, ${c.errors + isbn.errors} hata`, c.lastError ?? "");
    // Art arda 3 taramada 0 ürünle hata veren çalışmayan mağazayı otomatik pasife al
    if (runStatus === "failed") {
      const recent = await rows<{ status: string; itemsSeen: number }>(sql`
        SELECT status, items_seen AS "itemsSeen" FROM scraper_runs
        WHERE store_id = ${store.id} ORDER BY id DESC LIMIT 3`);
      if (recent.length >= 3 && recent.every((r) => r.status === "failed" && r.itemsSeen === 0)) {
        await db.update(s.stores).set({ active: false }).where(eq(s.stores.id, store.id));
        console.warn(`${store.name}: art arda 3 başarısız tarama nedeniyle otomatik pasife alındı.`);
      }
    }
  } catch (e) {
    await db.update(s.scraperRuns).set({ status: "failed", finishedAt: new Date(), errorCount: 1, lastError: String(e).slice(0, 500) }).where(eq(s.scraperRuns.id, run.id));
    throw e;
  }
}

/** Kodda aktif bağdaştırıcısı kaldırılmış veya 0 stoklu kırık mağazaları otomatik pasife alır. */
export async function deactivateBrokenStores() {
  const db = await getDb();
  const validKeys = ADAPTERS.map((a) => a.key);
  await db.execute(sql`
    UPDATE stores SET active = false
    WHERE active = true AND source_type = 'scrape'
      AND (adapter_key IS NULL OR adapter_key NOT IN (${sql.join(validKeys.map((k) => sql`${k}`), sql`, `)}))`);
}

async function saveListings(storeId: number, items: RawItem[], complete: boolean) {
  const db = await getDb();
  const now = new Date();
  const old = new Map((await db.select().from(s.listings).where(eq(s.listings.storeId, storeId))).map((l) => [l.externalId, l]));
  let changed = 0;
  for (const i of items) {
    const o = old.get(i.externalId);
    const set = {
      url: i.url, rawTitle: i.title, rawPublisher: i.publisher, rawAuthor: i.author, rawCategory: i.category, rawReleaseDate: i.releaseDate,
      coverUrl: i.coverUrl, price: i.price, listPrice: i.listPrice && i.listPrice >= i.price ? i.listPrice : null,
      inStock: i.inStock, isPreorder: Boolean(i.isPreorder), lastSeenAt: now,
    };
    await db.transaction(async (tx) => {
      const [l] = o
        ? await tx.update(s.listings).set(set).where(eq(s.listings.id, o.id)).returning({ id: s.listings.id })
        : await tx.insert(s.listings).values({ ...set, storeId, externalId: i.externalId, isbn: isbn13(i.isbn) }).returning({ id: s.listings.id });
      if (!o || o.price !== i.price || o.inStock !== i.inStock) {
        changed++;
        await tx.insert(s.priceHistory).values({ listingId: l.id, price: i.price, inStock: i.inStock, recordedAt: now });
      }
    });
  }
  // Tam ve makul taramada listeden düşen ürünler stok dışı sayılır.
  if (complete && items.length >= old.size * 0.8) {
    const seen = new Set(items.map((i) => i.externalId));
    const gone = [...old.values()].filter((o) => o.inStock && !seen.has(o.externalId));
    if (gone.length) {
      await db.update(s.listings).set({ inStock: false }).where(inArray(s.listings.id, gone.map((x) => x.id)));
      await db.insert(s.priceHistory).values(gone.map((x) => ({ listingId: x.id, price: x.price, inStock: false, recordedAt: now })));
    }
  }
  await syncPreorders();
  return changed;
}

/** Ciltlerin ön sipariş bayrağını güncel ilanlara ve gelecekteki çıkış tarihlerine göre eşitler. */
export async function syncPreorders() {
  await (await getDb()).execute(sql`
    UPDATE volumes v SET is_preorder = (
      (v.release_date IS NOT NULL AND v.release_date > current_date)
      OR EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id AND l.is_preorder)
    )`);
}

/** Ürün sayfasındaki barkodu (gtin13) alır; her çalışmada sınırlı sayıda. */
async function fillIsbns(storeId: number, http: PoliteClient, budget: number) {
  const db = await getDb();
  let done = 0, errors = 0, lastError: string | null = null;
  if (budget <= 0) return { done, errors, lastError };
  const todo = await rows<{ id: number; url: string; volumeId: number | null }>(sql`
    SELECT l.id, l.url, l.volume_id AS "volumeId" FROM listings l LEFT JOIN publishers p ON p.id = l.publisher_id
    WHERE l.store_id = ${storeId} AND l.isbn IS NULL AND l.isbn_checked_at IS NULL AND l.in_stock AND coalesce(p.allowed, true)
    ORDER BY (l.match_status = 'pending') DESC, l.id LIMIT ${budget}`);
  for (const t of todo) {
    try {
      const isbn = isbn13((await http.get(t.url)).match(/"gtin13"\s*:\s*"(\d{13})"/)?.[1]);
      await db.update(s.listings).set({ isbn, isbnCheckedAt: new Date() }).where(eq(s.listings.id, t.id));
      if (!isbn) continue;
      done++;
      if (t.volumeId) {
        const [owner] = await db.select({ id: s.volumes.id }).from(s.volumes).where(eq(s.volumes.isbn, isbn));
        if (!owner) await db.update(s.volumes).set({ isbn }).where(and(eq(s.volumes.id, t.volumeId), isNull(s.volumes.isbn)));
        else if (owner.id !== t.volumeId)
          await db.update(s.listings).set({ volumeId: owner.id, matchStatus: "auto", matchScore: 1 }).where(eq(s.listings.id, t.id));
      }
    } catch (e) {
      errors++; lastError = String(e).slice(0, 300);
      if ((e as Error).constructor.name === "BlockedError" && /reddetti/.test(lastError)) break;
      if (errors > 5) break;
      await db.update(s.listings).set({ isbnCheckedAt: new Date() }).where(eq(s.listings.id, t.id));
    }
  }
  return { done, errors, lastError };
}

/** Eşleşmemiş (reddedilmemiş) ilanları kataloğa bağlar. */
export async function matchAll() {
  const db = await getDb();
  const pubs = new Map((await db.select().from(s.publishers)).map((p) => [publisherKey(p.name), p]));
  for (const p of pubs.values()) if (!p.allowed && !p.decidedByAdmin && ALLOWED_KEYS.has(publisherKey(p.name))) {
    await db.update(s.publishers).set({ allowed: true }).where(eq(s.publishers.id, p.id));
    p.allowed = true;
  }
  const todo = await rows<{ id: number; storeId: number; title: string; author: string | null; publisher: string | null; isbn: string | null; cover: string | null; released: string | null; price: number }>(sql`
    SELECT id, store_id AS "storeId", raw_title AS title, raw_author AS author, raw_publisher AS publisher, isbn,
           cover_url AS cover, raw_release_date::text AS released, price
    FROM listings WHERE match_status = 'pending' AND volume_id IS NULL`);
  const extra = new Set(ADAPTERS.filter((a) => a.catalogOnly).map((a) => a.key));
  const catalogOnly = new Set((await db.select().from(s.stores)).filter((x) => extra.has(x.adapterKey ?? "")).map((x) => x.id));
  /** Aynı cildin bilinen fiyatlarının ortalaması: büyük sapma, set veya özel baskı demektir. */
  const usual = new Map((await rows<{ id: number; price: number }>(sql`SELECT volume_id AS id, avg(price)::float8 AS price FROM listings WHERE volume_id IS NOT NULL GROUP BY 1`)).map((x) => [x.id, x.price]));
  const m = new Matcher();
  const allSeries = new Map((await db.select().from(s.series)).map((x) => [x.id, x]));
  allSeries.forEach((x) => m.addSeries(x));
  (await db.select().from(s.volumes)).forEach((v) => m.addVolume(v));
  (await rows<{ a: number; b: number }>(sql`SELECT DISTINCT v.series_id AS a, l.store_id AS b FROM listings l JOIN volumes v ON v.id = l.volume_id`))
    .forEach((x) => m.markStore(x.a, x.b));
  const slugs = new Set([...allSeries.values()].map((x) => x.slug));

  // Numaralı ciltler önce: numarasız başlıklar var olan serilerle karşılaştırılabilsin.
  todo.sort((a, b) => a.storeId - b.storeId || Number(parseTitle(a.title).number === null) - Number(parseTitle(b.title).number === null) || a.id - b.id);
  for (const t of todo) {
    if (!t.publisher) continue;
    const key = publisherKey(t.publisher);
    let pub = pubs.get(key);
    if (!pub) {
      const name = ALLOWED_KEYS.get(key) ?? titleCase(t.publisher);
      let slug = slugify(name) || key;
      if ([...pubs.values()].some((p) => p.slug === slug)) slug += `-${pubs.size}`;
      [pub] = await db.insert(s.publishers).values({ name, slug, aliases: [t.publisher], allowed: ALLOWED_KEYS.has(key) }).returning();
      pubs.set(key, pub);
    }
    await db.update(s.listings).set({ publisherId: pub.id }).where(eq(s.listings.id, t.id));
    if (!pub.allowed || !(ONLY.get(key)?.test(t.title) ?? true)) continue;

    const d = m.decide({ ...t, publisherId: pub.id, catalogOnly: catalogOnly.has(t.storeId) });
    const avg = d.kind === "volume" && d.reason !== "isbn" && catalogOnly.has(t.storeId) ? usual.get(d.volumeId) : undefined;
    if (d.kind === "volume" && avg && (t.price > avg * 2 || t.price < avg * 0.4)) {
      await db.insert(s.matchCandidates).values({ listingId: t.id, volumeId: d.volumeId, score: d.score, reasons: ["fiyat çok farklı"] }).onConflictDoNothing();
      continue;
    }
    if (d.kind === "pending") {
      if (d.candidates.length)
        await db.insert(s.matchCandidates).values(d.candidates.map((c) => ({ listingId: t.id, ...c, reasons: [d.reason] }))).onConflictDoNothing();
      continue;
    }
    let seriesId: number, volumeId: number;
    if (d.kind === "volume") {
      volumeId = d.volumeId;
      seriesId = (await db.select({ x: s.volumes.seriesId }).from(s.volumes).where(eq(s.volumes.id, volumeId)))[0].x;
    } else {
      if (d.kind === "newSeries") {
        let slug = slugify(d.title);
        if (slugs.has(slug)) slug = `${slug}-${pub.slug}`;
        for (let n = 2; slugs.has(slug); n++) slug = `${slugify(d.title)}-${pub.slug}-${n}`;
        slugs.add(slug);
        const [se] = await db.insert(s.series).values({ title: d.title, aliases: d.aliases, author: t.author, slug, publisherId: pub.id }).returning();
        allSeries.set(se.id, se); m.addSeries(se); seriesId = se.id;
      } else seriesId = d.seriesId;
      const se = allSeries.get(seriesId)!;
      const isbn = t.isbn && !m.volumeByIsbn(t.isbn) ? t.isbn : null;
      const isSet = Boolean(d.isSet);
      let slug = isSet ? `${se.slug}-${slugify(d.label ?? "kutu-set") || "kutu-set"}` : d.number ? `${se.slug}-cilt-${d.label ?? d.number}` : `${se.slug}-tek-cilt`;
      if (isSet && !/kutu|set/.test(slug.slice(se.slug.length))) slug += "-kutu-set";
      const base = slug;
      if (isSet) for (let n = 2; (await db.select({ id: s.volumes.id }).from(s.volumes).where(eq(s.volumes.slug, slug))).length; n++) slug = `${base}-${n}`;
      const [v] = await db.insert(s.volumes).values({
        seriesId, number: d.number, label: d.label, slug, isbn, isSet,
        searchText: fold(`${se.title} ${se.aliases.join(" ")} ${d.label ?? (d.number || "")} ${se.author ?? ""} ${pub.name}`),
      }).returning();
      m.addVolume(v); volumeId = v.id;
    }
    m.markStore(seriesId, t.storeId);
    await db.update(s.listings).set({ volumeId, matchStatus: "auto", matchScore: d.kind === "newSeries" ? 1 : d.score }).where(eq(s.listings.id, t.id));
    await db.update(s.volumes).set({
      coverUrl: sql`coalesce(${s.volumes.coverUrl}, ${t.cover})`,
      releaseDate: sql`coalesce(${s.volumes.releaseDate}, ${t.released}::date)`,
    }).where(eq(s.volumes.id, volumeId));
  }
  // Bu turda yeni bağlanan ön sipariş ilanlarının cildi de hemen "ön sipariş" görünsün.
  await syncPreorders();
  // Kapağı olmayan ciltlere, bağlı ilanlardan sonradan gelen kapak işlenir (ilk eşleşmede kapak yoksa boş kalıyordu).
  await db.execute(sql`
    UPDATE volumes v SET cover_url = (SELECT l.cover_url FROM listings l WHERE l.volume_id = v.id AND l.cover_url IS NOT NULL ORDER BY l.id LIMIT 1)
    WHERE v.cover_url IS NULL AND EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id AND l.cover_url IS NOT NULL)`);
}

/** Mağaza listesindeki sıra, gerçek tıklama verisi birikene kadar popülerlik göstergesidir. */
export async function refreshRanks(storeId: number, items?: { externalId: string }[]) {
  const db = await getDb();
  const vol = await rows<{ ext: string; seriesId: number }>(sql`
    SELECT l.external_id AS ext, v.series_id AS "seriesId" FROM listings l JOIN volumes v ON v.id = l.volume_id WHERE l.store_id = ${storeId} ORDER BY l.id`);
  const byExt = new Map(vol.map((v) => [v.ext, v.seriesId]));
  const best = new Map<number, number>();
  (items ?? vol.map((v) => ({ externalId: v.ext }))).forEach((i, n) => { const id = byExt.get(i.externalId); if (id && !best.has(id)) best.set(id, 10_000 - n); });
  for (const [id, popularity] of best) await db.update(s.series).set({ popularity }).where(eq(s.series.id, id));
}

/** ISBN ile birleşen kayıtlardan geriye kalan, hiçbir ilanı ve kullanıcısı olmayan ciltleri siler. */
export async function removeEmpty() {
  const db = await getDb();
  await db.execute(sql`DELETE FROM volumes v WHERE NOT EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id)
    AND NOT EXISTS (SELECT 1 FROM collection_items c WHERE c.volume_id = v.id) AND NOT EXISTS (SELECT 1 FROM price_alerts a WHERE a.volume_id = v.id)`);
  await db.execute(sql`DELETE FROM series s WHERE NOT EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id) AND NOT EXISTS (SELECT 1 FROM favorites f WHERE f.series_id = s.id)`);
}
