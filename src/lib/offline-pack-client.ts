"use client";
import type { PricePack } from "./offline-prices";

/** Çevrimdışı fiyat paketi tarayıcının Cache Storage alanında tutulur (sw.js'deki DATA önbelleği). */
const CACHE = "mangastik-data";
const URL_ = "/api/fiyat-paketi";
const MAX_AGE_MS = 6 * 60 * 60 * 1000;
/** Çevrimdışıyken de açılabilmesi için paketle birlikte önbelleğe alınan sayfalar. */
const PAGES = ["/tara", "/kitapligim", "/cevrimdisi"];

let memo: PricePack | null = null;

export async function loadPack(): Promise<PricePack | null> {
  if (memo) return memo;
  if (typeof caches === "undefined") return null;
  try {
    const res = await (await caches.open(CACHE)).match(URL_);
    memo = res ? ((await res.json()) as PricePack) : null;
  } catch { memo = null; }
  return memo;
}

export async function downloadPack(): Promise<PricePack> {
  const res = await fetch(URL_, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const pack = (await res.clone().json()) as PricePack;
  if (typeof caches !== "undefined") await (await caches.open(CACHE)).put(URL_, res);
  memo = pack;
  // Tarayıcı yer açarken verileri silmesin; çevrimdışı sayfalar da hazır olsun.
  void navigator.storage?.persist?.().catch(() => false);
  void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: "precache", urls: PAGES })).catch(() => {});
  return pack;
}

/** Paket yoksa veya eskiyse (çevrimiçiyken) arka planda yeniler. */
export async function ensureFreshPack(): Promise<PricePack | null> {
  const cur = await loadPack();
  if (!navigator.onLine) return cur;
  if (cur && Date.now() - Date.parse(cur.at) < MAX_AGE_MS) return cur;
  try { return await downloadPack(); } catch { return cur; }
}
