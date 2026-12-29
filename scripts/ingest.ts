/**
 * Fiyat güncelleme: tsx scripts/ingest.ts [mağaza...] [--isbn=200] [--kapak=300] [--dosya=klasör]
 * --dosya: önceden alınmış <mağaza>.json dosyalarını kullanır (siteye istek atmaz).
 * --yok: mağazaları taramaz, yalnızca eşleştirme/tür/kapak adımlarını çalıştırır.
 * --yalniz-kapak: yalnızca kapakları arar ve indirir. --kapak-dakika=25: her kapak adımının süre sınırı.
 * --yeniden-eslestir: kataloğu ilanlardan yeniden kurar (kullanıcı verisi varsa reddeder).
 */
import { existsSync, readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { getDb, getHandle, rows } from "../src/db/client";
import { ADAPTERS } from "../src/ingest/registry";
import { downloadCovers, findCoversByIsbn } from "../src/ingest/covers";
import { applyGenres } from "../src/ingest/genres";
import { applyAnimeGuides } from "../src/ingest/anime-guides";
import { applyShelves, fillTones } from "../src/ingest/shelves";
import { checkAlerts } from "../src/lib/alerts";
import { queueWishlistDrops } from "../src/lib/wishlist-mail";
import { flushMail, mailReady } from "../src/lib/mail";
import { ingestNews } from "../src/ingest/news";
import { syncCatalogMetadata } from "../src/ingest/catalog-sync";
import { runAiAutoMatcher } from "../src/ingest/ai-matcher";
import { deactivateBrokenStores, ingestStore, matchAll, purgeSample, refreshRanks, removeEmpty, syncPreorders } from "../src/ingest/run";

async function rebuild() {
  const [c] = await rows<{ n: number }>(sql`SELECT ((SELECT count(*) FROM favorites) + (SELECT count(*) FROM collection_items) + (SELECT count(*) FROM price_alerts))::int AS n`);
  if (c.n) throw new Error("Kullanıcı verisi var: yeniden eşleştirme yapılmadı.");
  await (await getDb()).transaction(async (tx) => {
    await tx.execute(sql`UPDATE listings SET volume_id = NULL, match_status = 'pending', match_score = NULL WHERE match_status IN ('auto','pending')`);
    await tx.execute(sql`DELETE FROM match_candidates`);
    await tx.execute(sql`DELETE FROM volumes v WHERE NOT EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id)`);
    await tx.execute(sql`DELETE FROM series s WHERE NOT EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id)`);
  });
  await matchAll();
  for (const st of await rows<{ id: number }>(sql`SELECT id FROM stores ORDER BY id`)) await refreshRanks(st.id);
}

/** Mağaza kapakları → bulunamayanlar için ISBN araması → aramadan çıkanlar. */
async function covers(limit: number, isbnLimit: number, minutes: number) {
  await downloadCovers(limit, minutes);
  try { await findCoversByIsbn(isbnLimit, minutes); } catch (e) { console.error("ISBN kapak araması:", e); }
  await downloadCovers(limit, minutes);
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
  const names = args.filter((a) => !a.startsWith("--"));
  const h = await getHandle();
  await h.migrate();
  const coverMinutes = Number(opt("kapak-dakika") ?? 25);
  if (args.includes("--yalniz-kapak")) {
    await covers(Number(opt("kapak") ?? 500), Number(opt("isbn-kapak") ?? 300), coverMinutes);
    await h.close();
    process.exit(0);
  }
  await purgeSample();
  await deactivateBrokenStores();
  let failed = 0;
  if (args.includes("--yeniden-eslestir")) await rebuild();
  if (!args.includes("--yok"))
    for (const a of ADAPTERS.filter((x) => !names.length || names.includes(x.key))) {
      const file = opt("dosya") && `${opt("dosya")}/${a.key}.json`;
      if (file && !existsSync(file)) continue;
      try {
        await ingestStore(a, { items: file ? JSON.parse(readFileSync(file, "utf8")) : undefined, isbnBudget: Number(opt("isbn") ?? 0) });
      } catch (e) { failed++; console.error(`${a.store.name}:`, e); }
    }
  else await matchAll();
  if (!args.includes("--no-ai")) {
    try {
      const ai = await runAiAutoMatcher({
        trigger: "ingest",
        maxItems: Number(opt("ai-limit") ?? 250),
        skipPostEnrich: true,
      });
      console.log(`AI Eşleştirme (${ai.engine}): ${ai.summary}`);
    } catch (e) { console.error("AI Eşleştirme:", e); }
  }
  await removeEmpty();
  await syncPreorders();
  await applyGenres();
  try {
    const sync = await syncCatalogMetadata(Number(opt("anilist") ?? 30));
    console.log(`Katalog senkron: ${sync.enriched} seri zenginleştirildi, ${sync.statusUpdated} yayın durumu güncellendi.`);
  } catch (e) { console.error("Katalog senkron:", e); }
  await applyShelves();
  const ag = await applyAnimeGuides();
  console.log(`Anime rehberi: ${ag.matched}/${ag.total} seri eşleşti, ${ag.updated} seri güncellendi.`);
  await fillTones();
  // E-posta ayarlı değilken çalıştırılmaz: iletiler kuyrukta eskir, ciltler ise bildirilmiş sayılırdı.
  if (mailReady()) {
    try { console.log(`İstek listesi: ${await queueWishlistDrops()} okura indirim e-postası hazırlandı.`); } catch (e) { console.error("İstek listesi e-postası:", e); }
  }
  console.log(`Alarm: ${await checkAlerts()} gerçekleşti, ${await flushMail(200)} e-posta gönderildi.`);
  try {
    const n = await ingestNews();
    console.log(`Haberler: ${n.added} yeni haber (${n.checked} tarandı).`);
  } catch (e) { console.error("Haber taraması:", e); }
  if (opt("kapak")) await covers(Number(opt("kapak")), Number(opt("isbn-kapak") ?? 300), coverMinutes);
  await h.close();
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
