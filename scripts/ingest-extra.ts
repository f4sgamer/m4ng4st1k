/**
 * Haberler ve ikinci el ilanlar için hızlı bağımsız çalıştırıcı:
 *   tsx scripts/ingest-extra.ts [--haber] [--ikinci-el] [--dosya=yol.json]
 */
import { readFileSync } from "node:fs";
import { getHandle } from "../src/db/client";
import { ingestNews } from "../src/ingest/news";
import { crawlSecondhand, saveSecondhandBatch, type RawSecondhand } from "../src/ingest/secondhand";

async function main() {
  const args = process.argv.slice(2);
  const doNews = args.includes("--haber") || (!args.includes("--ikinci-el") && !args.some((a) => a.startsWith("--dosya=")));
  const doSecond = args.includes("--ikinci-el") || args.some((a) => a.startsWith("--dosya="));
  const file = args.find((a) => a.startsWith("--dosya="))?.split("=")[1];
  const h = await getHandle();
  await h.migrate();

  if (doNews) {
    const n = await ingestNews();
    console.log(`Haberler: ${n.added} yeni, ${n.checked} ilgili öğe kontrol edildi.`);
  }
  if (file) {
    const raw = JSON.parse(readFileSync(file, "utf8")) as RawSecondhand[];
    const r = await saveSecondhandBatch(raw);
    console.log(`İkinci el dosya aktarımı: ${r.saved} kaydedildi, ${r.unlisted} listelenmemiş, ${r.excluded} elendi.`);
  } else if (doSecond) {
    const r = await crawlSecondhand();
    for (const row of r.results) console.log(`İkinci el [${row.platform}]: ${row.status}`);
  }
  await h.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
