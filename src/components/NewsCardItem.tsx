import Link from "next/link";
import type { NewsCard } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { formatPrice } from "@/lib/text";

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(new Date(iso));

/** Haber listesi kartı (/haberler ve /anime-fuarlari ortak). */
export function NewsCardItem({ n }: { n: NewsCard }) {
  return (
    <article className="glass-card flex h-full min-w-0 flex-col overflow-hidden">
      {n.imageUrl && (
        <Link
          href={`/haberler/${n.slug}`}
          prefetch={false}
          className="block aspect-[16/9] overflow-hidden border-b-[2.5px] border-[var(--mag-border)] bg-bg"
        >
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
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="mag-badge mag-badge-ok">{n.source}</span>
            {n.topic === "fuar" && (
              <Link href="/anime-fuarlari" prefetch={false} className="mag-badge mag-badge-ink">
                Fuar & Etkinlik
              </Link>
            )}
          </span>
          <time dateTime={n.publishedAt} className="font-semibold text-muted">{fmtDate(n.publishedAt)}</time>
        </div>

        <h2 className="mt-2.5 break-words font-display text-lg leading-snug">
          <Link href={`/haberler/${n.slug}`} prefetch={false} className="hover:underline">
            {n.title}
          </Link>
        </h2>

        {n.highlight && (
          <p className="mt-3 border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-gn-bg)] px-3 py-2 text-xs leading-relaxed font-semibold text-[var(--mag-gn-ink)]">
            {n.highlight}
          </p>
        )}

        {n.summary && (
          <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-muted">{n.summary}</p>
        )}

        {/* Haberle ilgili katalog mangası */}
        {n.seriesSlug && n.seriesTitle && (
          <Link
            href={`/seri/${n.seriesSlug}`}
            prefetch={false}
            className="mt-3.5 flex items-center gap-3 border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] p-2.5 text-[var(--mag-yl-ink)] transition-opacity hover:opacity-90"
          >
            <div className="mag-cv w-10 shrink-0 !border-2">
              <Cover title={n.seriesTitle} url={n.seriesCoverUrl} fillContainer small sizes="40px" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold tracking-wide uppercase opacity-80">İlgili Manga</p>
              <p className="truncate text-xs font-extrabold">{n.seriesTitle}</p>
              <p className="text-[11px] font-bold opacity-85">
                {n.seriesVolumes ? `${n.seriesVolumes} cilt` : "Seri"}
                {n.seriesMinPrice !== null ? (
                  <>
                    {" · "}
                    <span className="mag-price text-xs">{formatPrice(n.seriesMinPrice)}~</span>
                  </>
                ) : null}
              </p>
            </div>
            <span className="shrink-0 text-xs font-extrabold">Fiyatlar ›</span>
          </Link>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t-2 border-line pt-3.5 text-xs">
          <Link href={`/haberler/${n.slug}`} prefetch={false} className="book-a">
            Haberi oku →
          </Link>
          <a
            href={`/haber-git/${n.id}`}
            target="_blank"
            rel="sponsored nofollow noopener"
            className="glass-btn min-h-9 px-3 py-1 text-xs"
          >
            {n.source} ↗
          </a>
        </div>
      </div>
    </article>
  );
}
