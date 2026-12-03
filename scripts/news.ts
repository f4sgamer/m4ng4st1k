/**
 * Saatlik Türkçe manga haber güncelleyici: tsx scripts/news.ts
 * Yalnızca haber kaynaklarını çeker ve katalogdaki mangalarla eşleştirir (~10 sn).
 */
import { getHandle } from "../src/db/client";
import { ingestNews } from "../src/ingest/news";

async function main() {
  const h = await getHandle();
  const r = await ingestNews();
  console.log(`Haberler: ${r.added} yeni, ${r.updated} güncellendi, ${r.matched} manga eşleşti (${r.checked} öğe tarandı).`);
  await h.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
