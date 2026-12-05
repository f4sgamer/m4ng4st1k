import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { filterOptions, labelPct, listPublishers, listVolumes, PAGE_SIZE } from "@/db/queries";
import { FilterPanel } from "@/components/FilterPanel";
import { ListSkeleton } from "@/components/ListSkeleton";
import { MangaCard } from "@/components/MangaCard";
import { PageBand, PageHero } from "@/components/PageBand";
import { SearchForm } from "@/components/SearchForm";
import { activeCount, CLEAR, type Filters, filterUrl, parseFilters, SORTS, type Params, type SortKey } from "@/lib/filters";
import { fold } from "@/lib/text";

type Props = { searchParams: Promise<Params> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseFilters(await searchParams);
  return {
    title: f.q ? `“${f.q}” manga fiyatları` : "Tüm mangalar ve en ucuz fiyatları",
    ...(f.q || activeCount(f) ? { robots: { index: false, follow: true } } : { alternates: { canonical: filterUrl({ ...f, sort: "populer" }, { page: f.page }) } }),
  };
}

export default async function ListPage({ searchParams }: Props) {
  const f = parseFilters(await searchParams);
  return <Suspense key={filterUrl(f, { page: f.page })} fallback={<ListSkeleton />}><List f={f} /></Suspense>;
}

async function List({ f }: { f: Filters }) {
  const [{ items, total, didYouMean }, opts, pubs] = await Promise.all([listVolumes(f), filterOptions(), f.q ? listPublishers() : []]);
  // "athicanın mangaları" gibi aramalarda da yayınevi bulunsun.
  const q = fold(f.q).replace(/ /g, "");
  const pub = q.length > 2 ? pubs.find((p) => { const k = fold(p.name).replace(/ /g, ""); return q.startsWith(k) || k.startsWith(q); }) : undefined;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const name = (list: { slug: string; name: string }[], s: string) => list.find((o) => o.slug === s)?.name ?? s;
  const chips = [
    ...f.tur.map((s) => ({ t: name(opts.tur, s), u: filterUrl(f, { tur: f.tur.filter((x) => x !== s) }) })),
    ...f.yayinevi.map((s) => ({ t: name(opts.yayinevi, s), u: filterUrl(f, { yayinevi: f.yayinevi.filter((x) => x !== s) }) })),
    ...f.magaza.map((s) => ({ t: name(opts.magaza, s), u: filterUrl(f, { magaza: f.magaza.filter((x) => x !== s) }) })),
    ...(f.min !== null || f.max !== null ? [{ t: f.max === null ? `${f.min} TL ve üzeri` : `${f.min ?? 0}–${f.max} TL`, u: filterUrl(f, { min: null, max: null }) }] : []),
    ...(f.stok ? [{ t: "Stokta", u: filterUrl(f, { stok: false }) }] : []),
    ...(f.kargo ? [{ t: "Kargo bedava", u: filterUrl(f, { kargo: false }) }] : []),
    ...(f.dip ? [{ t: "Gerçek indirim", u: filterUrl(f, { dip: false }) }] : []),
    ...(f.yenistok ? [{ t: "Stoka geri dönenler", u: filterUrl(f, { yenistok: false }) }] : []),
    ...(f.bitti ? [{ t: "Tamamlanmış seri", u: filterUrl(f, { bitti: false }) }] : []),
  ];

  const heading = f.q
    ? `“${f.q}” için sonuçlar`
    : f.dip
      ? "Gerçek indirimdeki ciltler"
      : f.yenistok
        ? "Stoka geri dönen ciltler"
        : f.sort === "indirim"
          ? "Liste fiyatının çok altında"
          : f.sort === "yeni"
            ? "Yeni çıkan ciltler"
            : "Tüm ciltler";

  return (
    <>
      <PageHero
        tone="pk"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Cilt Arama & İndirimler" }]}
        title={heading}
        subtitle={`${total} cilt listeleniyor · Mağazalar arası anlık fiyat karşılaştırması`}
      >
        <div className="max-w-2xl pt-1">
          <SearchForm defaultValue={f.q} sort={f.sort} />
        </div>
      </PageHero>

      <PageBand tone="wh">
        {didYouMean && (
          <p className="mag-panel mb-5 border-l-[6px] border-l-[var(--mag-yellow)] px-4 py-3 text-sm font-medium">
            Tam eşleşme bulunamadı; benzer seri sonuçları gösteriliyor:{" "}
            <Link href={filterUrl(f, { q: didYouMean })} className="book-a">{didYouMean}</Link>
          </p>
        )}
        {pub && (
          <p className="mag-panel mb-5 border-l-[6px] border-l-[var(--mag-cover-bg)] px-4 py-3 text-sm font-medium">
            Yayınevi:{" "}
            <Link href={`/yayinevi/${pub.slug}`} className="book-a">{pub.name}</Link>{" "}
            <span className="text-muted">({pub.series} seri)</span>
          </p>
        )}

        <div className="lg:flex lg:gap-8">
          <FilterPanel key={filterUrl(f)} f={f} opts={opts} />

          <div className="min-w-0 flex-1">
            <nav aria-label="Sıralama" className="mag-tabs mb-5 md:flex-wrap md:overflow-visible">
              {(Object.keys(SORTS) as SortKey[]).map((k) => (
                <Link
                  key={k}
                  href={filterUrl(f, { sort: k })}
                  prefetch={false}
                  aria-current={k === f.sort ? "true" : undefined}
                  className={`tab text-xs sm:text-sm ${k === f.sort ? "tab-on" : ""}`}
                >
                  {SORTS[k]}
                </Link>
              ))}
            </nav>

            {chips.length > 0 && (
              <ul aria-label="Seçili filtreler" className="mb-5 flex flex-wrap gap-2">
                {chips.map((c) => (
                  <li key={c.u}>
                    <Link
                      href={c.u}
                      aria-label={`${c.t} filtresini kaldır`}
                      className="glass-btn min-h-9 px-3 py-1 text-xs"
                    >
                      {c.t} <span aria-hidden>✕</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {items.length ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">
                {items.map((v, i) => (
                  <MangaCard
                    key={v.id}
                    v={v}
                    eager={i < 8}
                    note={f.sort === "indirim" ? labelPct(v) : 0}
                    showShip={f.sort === "kargolu"}
                  />
                ))}
              </div>
            ) : (
              <div className="mag-panel p-8 text-center">
                <p className="text-sm text-muted">
                  {chips.length
                    ? "Bu filtrelere uyan cilt yok."
                    : f.q
                      ? "Bu aramayla eşleşen cilt bulamadık. Yalnızca seri adını yazmayı dene."
                      : "Bu sayfada cilt yok."}
                </p>
                <Link href={chips.length ? filterUrl(f, CLEAR) : "/ara"} className="btn-primary mt-4 text-sm">
                  {chips.length ? "Filtreleri temizle" : "Tüm mangalara dön"}
                </Link>
              </div>
            )}

            {pages > 1 && (
              <nav aria-label="Sayfalar" className="mt-10 flex items-center justify-center gap-3">
                {f.page > 1 && (
                  <Link href={filterUrl(f, { page: f.page - 1 })} className="glass-btn px-4 text-sm">
                    ‹ Önceki
                  </Link>
                )}
                <span className="mag-badge mag-badge-muted px-3 py-2 text-xs font-extrabold">
                  {f.page} / {pages}
                </span>
                {f.page < pages && (
                  <Link href={filterUrl(f, { page: f.page + 1 })} className="glass-btn px-4 text-sm">
                    Sonraki ›
                  </Link>
                )}
              </nav>
            )}
          </div>
        </div>
      </PageBand>
    </>
  );
}
