import type { Metadata } from "next";
import Link from "next/link";
import { listSecondhand, secondhandStats } from "@/db/queries";
import { PlatformBadge } from "@/components/PlatformBadge";
import { SITE_URL } from "@/lib/config";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "İkinci el manga ilanları — Sahibinden, Letgo, Dolap, Gardrops",
  description:
    "Sahibinden, Letgo, Dolap ve Gardrops platformlarındaki ikinci el manga ilanlarını seri adına göre ara, filtrele ve sıfır fiyatlarla kıyasla.",
  alternates: { canonical: "/ikinci-el" },
};

const PLATFORMS = [
  ["", "Tüm platformlar"],
  ["sahibinden", "Sahibinden"],
  ["letgo", "Letgo"],
  ["dolap", "Dolap"],
  ["gardrops", "Gardrops"],
] as const;

type Props = { searchParams: Promise<{ q?: string; platform?: string; tur?: string; sayfa?: string }> };

export default async function SecondhandPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const platform = sp.platform?.trim() ?? "";
  const isUnlisted = sp.tur === "listelenmemis";
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const limit = 24;

  const [{ items, total }, stats] = await Promise.all([
    listSecondhand({ q, platform, unlisted: isUnlisted, page, limit }),
    secondhandStats(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const href = (overrides: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { q, platform, tur: isUnlisted ? "listelenmemis" : "", sayfa: "", ...overrides };
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
    }
    const qs = p.toString();
    return qs ? `/ikinci-el?${qs}` : "/ikinci-el";
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "İkinci El Manga", item: `${SITE_URL}/ikinci-el` },
    ],
  };

  return (
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      {/* Başlık ve Arama */}
      <section className="glass-strong p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="page-title">İkinci El Manga İlanları</h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted">
              Sahibinden, Letgo, Dolap ve Gardrops üzerindeki çizgi roman &amp; manga ilanları başlık ve açıklamalarına göre sınıflandırılır.
              Aradığın serinin adını yazarak ikinci el fırsatları hemen bul.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-muted">
            <span className="glass-pill px-3 py-1">
              Eşleşen: <b className="text-ink">{stats.matched}</b>
            </span>
            <span className="glass-pill px-3 py-1">
              Listelenmemiş: <b className="text-ink">{stats.unlisted}</b>
            </span>
          </div>
        </div>

        <form action="/ikinci-el" method="get" className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {platform && <input type="hidden" name="platform" value={platform} />}
          {isUnlisted && <input type="hidden" name="tur" value="listelenmemis" />}
          <input
            type="search"
            name="q"
            defaultValue={q}
            aria-label="İkinci el manga ara"
            placeholder="İkinci elde manga ara: Berserk, One Piece, Jujutsu Kaisen…"
            className="line-input flex-1"
          />
          <button type="submit" className="btn-primary shrink-0 px-6 text-sm">
            İlanlarda ara
          </button>
          {(q || platform) && (
            <Link href={isUnlisted ? "/ikinci-el?tur=listelenmemis" : "/ikinci-el"} className="glass-pill inline-flex items-center justify-center px-4 py-2 text-xs font-semibold">
              Temizle
            </Link>
          )}
        </form>
      </section>

      {/* Zorunlu Kullanıcı Uyarı Kutusu */}
      <aside
        role="note"
        className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3.5 text-xs leading-relaxed text-ink sm:px-5 sm:text-sm"
      >
        <strong className="font-semibold text-amber-800 dark:text-amber-300">Önemli Uyarı:</strong>{" "}
        İkinci el ilanları harici platformlardan otomatik sınıflandırılarak listelenir. Bazı ilanlar manga olmayabilir, toplu set/tek cilt fiyatı
        hatalı girilmiş olabilir ya da ilan kaynak sitede satılmış/değişmiş olabilir. Satın almadan önce ürün durumunu ve güncel fiyatı mutlaka
        ilgili platformda kontrol edin. &ldquo;Özel ilan&rdquo; veya &ldquo;bu ilanı satın almayın&rdquo; ibareli kayıtlar otomatik olarak filtrelenir.
      </aside>

      {/* Kategori Sekmeleri: Eşleşen vs Listelenmemiş */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="İlan sınıflandırması" className="flex flex-wrap gap-1.5">
          <Link href={href({ tur: "" })} className={`tab ${!isUnlisted ? "tab-on" : ""}`}>
            Eşleşen Manga İlanları ({stats.matched})
          </Link>
          <Link href={href({ tur: "listelenmemis" })} className={`tab ${isUnlisted ? "tab-on" : ""}`}>
            Listelenmemiş İlanlar ({stats.unlisted})
          </Link>
        </nav>

        <nav aria-label="Platform filtresi" className="flex flex-wrap gap-1.5">
          {PLATFORMS.map(([key, label]) => (
            <Link
              key={key || "all"}
              href={href({ platform: key })}
              className={`glass-pill px-3 py-1 text-xs font-semibold ${
                platform === key ? "!border-accent2 !bg-accent !text-on-accent" : "text-muted"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {isUnlisted && (
        <p className="text-xs text-muted">
          Başlığında ve açıklamasında belirli bir seri adı yer almayan genel manga / çizgi roman ilanları bu ayrı kategoride toplanır.
        </p>
      )}

      {/* İlan Kartları */}
      {!items.length ? (
        <div className="glass p-10 text-center">
          <p className="font-display text-lg font-semibold">Bu filtrede henüz aktif ikinci el ilan bulunmuyor</p>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
            {q
              ? `"${q}" aramasına uyan ikinci el ilan bulunamadı. Farklı bir seri adı deneyebilir veya diğer sekmeye bakabilirsin.`
              : "Sahibinden, Letgo, Dolap ve Gardrops platformlarındaki yeni ilanlar tarama akışı ve veri beslemeleri geldikçe burada otomatik listelenir."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id}>
              <article className="glass-card flex h-full flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <PlatformBadge platform={item.platform} />
                  <div className="flex items-center gap-1.5 text-[11px] text-muted">
                    {item.matchSource === "description" && (
                      <span className="rounded-full bg-bg px-2 py-0.5 font-medium" title="Seri adı ilan açıklamasından tespit edildi">
                        Açıklamadan eşleşti
                      </span>
                    )}
                    {item.city && <span className="truncate">{item.city}</span>}
                  </div>
                </div>

                <h2 className="mt-2.5 text-base leading-snug font-semibold">
                  <Link href={`/ikinci-el/${item.slug}`} prefetch={false} className="hover:text-accent2">
                    {item.title}
                  </Link>
                </h2>

                {item.seriesSlug && item.seriesTitle && (
                  <p className="mt-1 text-xs text-muted">
                    Seri:{" "}
                    <Link href={`/seri/${item.seriesSlug}`} className="book-a">
                      {item.seriesTitle}
                    </Link>
                    {item.volumeNumber ? ` · ${item.volumeNumber}. cilt` : ""}
                  </p>
                )}

                {item.description && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">{item.description}</p>
                )}

                <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                  <div>
                    <p className="font-mono text-lg font-bold text-price">
                      {item.price !== null ? formatPrice(item.price) : "Fiyat yok"}
                    </p>
                    {item.condition && <p className="text-[11px] text-muted">{item.condition}</p>}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Link href={`/ikinci-el/${item.slug}`} prefetch={false} className="glass-pill px-3 py-1 font-semibold">
                      Detay
                    </Link>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                      className="btn-primary px-3 py-1 text-xs"
                    >
                      İlana git ↗
                    </a>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {/* Sayfalama */}
      {totalPages > 1 && (
        <nav aria-label="Sayfalar" className="flex items-center justify-center gap-3 pt-2 text-sm">
          {page > 1 && (
            <Link href={href({ sayfa: String(page - 1) })} className="glass-pill px-4 py-1.5 font-semibold">
              ‹ Önceki
            </Link>
          )}
          <span className="text-muted">
            Sayfa {page} / {totalPages}
          </span>
          {page < totalPages && (
            <Link href={href({ sayfa: String(page + 1) })} className="glass-pill px-4 py-1.5 font-semibold">
              Sonraki ›
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
