import type { Metadata } from "next";
import Link from "next/link";
import { listNews } from "@/db/queries";
import { SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Türkçe Manga Haberleri — Yeni Baskılar, Duyurular ve Gündem",
  description:
    "Türkçe kaynaklardan en güncel manga haberleri, yeni baskı duyuruları, anime uyarlamaları ve seri güncellemeleri otomatik olarak Mangastik'te.",
  alternates: { canonical: "/haberler" },
};

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(new Date(iso));

type Props = { searchParams: Promise<{ sayfa?: string }> };

export default async function NewsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const limit = 18;
  const { items, total } = await listNews({ page, limit });
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const href = (sayfa: number) => (sayfa > 1 ? `/haberler?sayfa=${sayfa}` : "/haberler");

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Manga Haberleri", item: `${SITE_URL}/haberler` },
    ],
  };

  return (
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      <section className="glass-strong p-5 sm:p-7">
        <h1 className="page-title">Türkçe Manga Haberleri</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted">
          Yeni Türkçe baskılar, seri finalleri, anime uyarlamaları ve mangaka duyuruları güvenilir Türkçe kaynaklardan özetlenerek anlık derlenir.
        </p>
      </section>

      {!items.length ? (
        <div className="glass p-10 text-center text-sm text-muted">
          Henüz Türkçe haber kaydı yok. Haber akışı düzenli aralıklarla otomatik güncellenir.
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((n) => (
            <li key={n.id}>
              <article className="glass-card flex h-full flex-col overflow-hidden">
                {n.imageUrl && (
                  <Link href={`/haberler/${n.slug}`} prefetch={false} className="block aspect-[16/9] overflow-hidden bg-bg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={n.imageUrl}
                      alt={n.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition duration-300 hover:scale-[1.03]"
                    />
                  </Link>
                )}
                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-accent2">{n.source}</span>
                    <time dateTime={n.publishedAt} className="text-muted">{fmtDate(n.publishedAt)}</time>
                  </div>

                  <h2 className="mt-2 font-display text-lg leading-snug font-semibold">
                    <Link href={`/haberler/${n.slug}`} prefetch={false} className="hover:text-accent2">
                      {n.title}
                    </Link>
                  </h2>

                  {n.highlight && (
                    <p className="mt-2.5 rounded-xl border-l-2 border-accent2 bg-bg/55 px-3 py-2 text-xs leading-relaxed font-medium text-ink">
                      {n.highlight}
                    </p>
                  )}

                  {n.summary && (
                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted">{n.summary}</p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-xs">
                    {n.seriesSlug && n.seriesTitle ? (
                      <Link href={`/seri/${n.seriesSlug}`} className="glass-btn rounded-full px-3 py-1 text-[11px] text-accent2">
                        {n.seriesTitle} fiyatları →
                      </Link>
                    ) : (
                      <Link href={`/haberler/${n.slug}`} prefetch={false} className="font-semibold text-accent2 hover:underline">
                        Özeti oku →
                      </Link>
                    )}
                    <a
                      href={`/haber-git/${n.id}`}
                      target="_blank"
                      rel="sponsored nofollow noopener"
                      className="glass-btn rounded-full px-3 py-1 text-[11px]"
                    >
                      Devamı ({n.source}) ↗
                    </a>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav aria-label="Sayfalar" className="flex items-center justify-center gap-3 pt-2 text-sm">
          {page > 1 && (
            <Link href={href(page - 1)} className="glass-btn rounded-full px-4 py-1.5 text-xs">
              ‹ Önceki
            </Link>
          )}
          <span className="text-muted">Sayfa {page} / {totalPages}</span>
          {page < totalPages && (
            <Link href={href(page + 1)} className="glass-btn rounded-full px-4 py-1.5 text-xs">
              Sonraki ›
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
