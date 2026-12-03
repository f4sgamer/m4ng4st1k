/**
 * Otomatik manga haberleri için bağımsız çalıştırıcı:
 *   tsx scripts/ingest-extra.ts
 */
import { getHandle } from "../src/db/client";
import { ingestNews } from "../src/ingest/news";

async function main() {
  const h = await getHandle();
  await h.migrate();
  const n = await ingestNews();
  console.log(`Haberler: ${n.added} yeni, ${n.checked} ilgili öğe kontrol edildi.`);
  await h.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
