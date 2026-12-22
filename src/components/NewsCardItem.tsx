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

/** Haber listesi kartı: görsel, başlık, özet ve varsa haberdeki manganın fiyatı. */
export function NewsCardItem({ n }: { n: NewsCard }) {
  return (
    <article className="flex h-full min-w-0 flex-col">
      {n.imageUrl && (
        <Link href={`/haberler/${n.slug}`} prefetch={false} tabIndex={-1} aria-hidden className="mb-3 block aspect-[16/9] overflow-hidden bg-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={n.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        </Link>
      )}
      <p className="text-[13px] text-muted">
        <time dateTime={n.publishedAt}>{fmtDate(n.publishedAt)}</time>,{" "}
        <a href={`/haber-git/${n.id}`} target="_blank" rel="sponsored nofollow noopener" className="hover:underline">
          {n.source}
        </a>
      </p>
      <h2 className="mt-1 text-lg leading-snug font-extrabold text-balance break-words">
        <Link href={`/haberler/${n.slug}`} prefetch={false} className="hover:underline">
          {n.title}
        </Link>
      </h2>
      {(n.summary || n.highlight) && (
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{n.summary || n.highlight}</p>
      )}

      {/* Haberle ilgili katalog mangası */}
      {n.seriesSlug && n.seriesTitle && (
        <Link href={`/seri/${n.seriesSlug}`} prefetch={false} className="group mt-auto flex items-center gap-3 pt-4">
          <span className="relative block h-14 w-[38px] shrink-0 overflow-hidden">
            <Cover title={n.seriesTitle} url={n.seriesCoverUrl} fillContainer small compact sizes="40px" />
          </span>
          <span className="min-w-0 text-[13px] leading-snug">
            <b className="block truncate font-bold group-hover:underline">{n.seriesTitle}</b>
            <span className="text-muted">
              {n.seriesVolumes ? `${n.seriesVolumes} cilt` : "Seri"}
              {n.seriesMinPrice !== null && `, en ucuz cildi ${formatPrice(n.seriesMinPrice)}`}
            </span>
          </span>
        </Link>
      )}
    </article>
  );
}
