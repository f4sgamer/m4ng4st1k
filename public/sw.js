/* Mangastik service worker: uygulama olarak yüklenebilme + çevrimdışı çalışma.
 *
 * - Sayfalar (gezinme istekleri): önce ağ; ağ yoksa en son görülen sürüm, o da yoksa /cevrimdisi.
 * - /_next/static (içerik özetli dosya adları), ikonlar, fontlar: önce önbellek.
 * - Kapak görselleri (/_next/image, /kapak): önbellekten hemen göster, arkada tazele.
 * - Çevrimdışı fiyat paketi sayfa tarafından "mangastik-data" önbelleğine yazılır.
 * - API, yönetim, hesap, yönlendirme ve POST istekleri hiç önbelleğe alınmaz.
 */
const VERSION = "v4";
const STATIC = `mangastik-static-${VERSION}`;
const PAGES = `mangastik-pages-${VERSION}`;
const IMAGES = `mangastik-images-${VERSION}`;
const META = "mangastik-meta";
// Çevrimdışı fiyat paketi (src/lib/offline-pack-client.ts yazar); kişisel değildir, oturum değişince silinmez.
const DATA = "mangastik-data";
const OFFLINE_URL = "/cevrimdisi";
const PRECACHE = [OFFLINE_URL, "/icon-192.png", "/icon-512.png", "/icon.svg"];
const MAX_PAGES = 60;
const MAX_IMAGES = 300;

// Kişisel veya anlık olması gereken, çevrimdışı gösterilmemesi gereken yollar.
const NO_CACHE = /^\/(api|yonetim|hesap|giris|kayit|sifre|dogrula|git|pazaryeri-git|haber-git|bildirimler|sohbet|tartisma|ikinci-el\/(panel|mesajlar|cuzdan|ayarlar|istatistik|takip|toplu|one-cikar))(\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([STATIC, PAGES, IMAGES, META, DATA]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mangastik-") && !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Oturum değişince (çıkış / başka hesap) önceki kullanıcının sayfaları silinir.
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "precache" && Array.isArray(data.urls)) {
    const urls = data.urls.filter((u) => typeof u === "string" && u.startsWith("/") && !NO_CACHE.test(u));
    event.waitUntil(caches.open(PAGES).then((c) => Promise.all(urls.map((u) => c.add(u).catch(() => {})))));
    return;
  }
  if (data.type !== "session") return;
  event.waitUntil(
    (async () => {
      const meta = await caches.open(META);
      const prev = await meta.match("/__session");
      const prevId = prev ? await prev.text() : null;
      const id = data.id || "";
      if (prevId !== null && prevId !== id) {
        await caches.delete(PAGES);
        await caches.open(PAGES).then((c) => c.addAll(PRECACHE)).catch(() => {});
      }
      await meta.put("/__session", new Response(id));
    })(),
  );
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function pageRequest(request) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(request);
    if (res.ok && res.type === "basic" && !res.redirected && !NO_CACHE.test(new URL(request.url).pathname)) {
      await cache.put(request, res.clone());
      trim(PAGES, MAX_PAGES + PRECACHE.length);
    }
    return res;
  } catch (err) {
    const hit = (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true }));
    return hit || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const net = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone()).then(() => trim(cacheName, max));
      return res;
    })
    .catch(() => hit || Response.error());
  return hit || net;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NO_CACHE.test(url.pathname)) return;
  // React Server Component istekleri (istemci tarafı gezinme) ağa gider; çevrimdışıysa
  // Next.js tam sayfa yüklemeye düşer ve o istek aşağıdaki sayfa önbelleğinden karşılanır.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(pageRequest(request));
  } else if (url.pathname.startsWith("/_next/static/") || /^\/(icon[^/]*|apple-icon[^/]*|favicon\.ico|logos\/.*)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request, STATIC));
  } else if (url.pathname.startsWith("/_next/image") || url.pathname.startsWith("/kapak/")) {
    event.respondWith(staleWhileRevalidate(request, IMAGES, MAX_IMAGES));
  }
});
