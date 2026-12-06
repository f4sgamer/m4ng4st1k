#!/usr/bin/env node
/**
 * Site haritasındaki URL'leri IndexNow ile Bing / Yandex / Seznam / Naver'e bildirir (bağımlılıksız; Node 18+).
 *   node scripts/indexnow.mjs           → son 3 günde değişen sayfalar + ana sayfalar
 *   node scripts/indexnow.mjs --all     → site haritasındaki tüm URL'ler
 *   node scripts/indexnow.mjs --days=7  → son 7 gün
 */
const SITE = (process.env.SITE_URL || "https://mangastik.com").replace(/\/$/, "");
const KEY = process.env.INDEXNOW_KEY || "1ca0538edafcd3c65b21935282f858d9";
const all = process.argv.includes("--all");
const days = Number((process.argv.find((a) => a.startsWith("--days=")) || "--days=3").split("=")[1]) || 3;

const res = await fetch(`${SITE}/sitemap.xml`, { headers: { "user-agent": "MangastikIndexNow/1.0" } });
if (!res.ok) throw new Error(`sitemap HTTP ${res.status}`);
const xml = await res.text();
const since = Date.now() - days * 86_400_000;
const urls = [];
for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
  const loc = m[1].match(/<loc>([^<]+)<\/loc>/)?.[1]?.trim();
  if (!loc) continue;
  const lm = m[1].match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
  const core = !lm; // lastmod'suz sabit sayfalar (ana sayfa, türler vb.)
  if (all || core || Date.parse(lm) >= since) urls.push(loc.replace(/&amp;/g, "&"));
}
console.log(`IndexNow: ${urls.length} URL gönderilecek (${all ? "tümü" : `son ${days} gün`})`);
const host = new URL(SITE).host;
for (let i = 0; i < urls.length; i += 10_000) {
  const batch = urls.slice(i, i + 10_000);
  const r = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: KEY, keyLocation: `${SITE}/indexnow.txt`, urlList: batch }),
  });
  console.log(`  ${i + batch.length}/${urls.length} → HTTP ${r.status}`);
  if (r.status >= 400 && r.status !== 429) {
    console.error(await r.text());
    process.exitCode = 1;
  }
}
