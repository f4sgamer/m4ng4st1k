/** Mağaza okuyucusunu dener, veritabanına yazmaz: tsx scripts/probe.ts [anahtar...] → .data/crawl/<anahtar>.json */
import { mkdirSync, writeFileSync } from "node:fs";
import { ADAPTERS } from "../src/ingest/registry";
import { PoliteClient } from "../src/ingest/http";
import type { RawItem } from "../src/ingest/adapters";
import { mangaFilter } from "../src/ingest/parse";

const keys = process.argv.slice(2);
mkdirSync(".data/crawl", { recursive: true });
(async () => { await Promise.all(ADAPTERS.filter((a) => (keys.length ? keys.includes(a.key) : a.catalogOnly)).map(async (a) => {
  const http = new PoliteClient(a.origin, 5000);
  const items = new Map<string, RawItem>();
  let pages = 0;
  try {
    for (const list of a.lists ?? [undefined])
      for (let p = 1, last = 1; p <= last; p++) {
        const r = a.parsePage(await http.get(a.pageUrl(p, list)));
        pages++;
        last = Math.min(Math.max(last, r.lastPage), 300);
        r.items.forEach((i) => items.set(i.externalId, i));
        if (!r.items.length) { console.log(a.key, list ?? "", "sayfa", p, "boş"); if (p === 1) break; }
      }
  } catch (e) { console.log(a.key, "HATA", e instanceof Error ? e.message : e); }
  writeFileSync(`.data/crawl/${a.key}.json`, JSON.stringify([...items.values()]));
  console.log(a.key, pages, "sayfa", items.size, "ürün", [...items.values()].filter((i) => mangaFilter(i).ok).length, "süzgeçten geçti", [...items.values()].filter((i) => i.inStock).length, "stokta");
})); })();
