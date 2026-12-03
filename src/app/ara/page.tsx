import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { filterOptions, labelPct, listPublishers, listVolumes, PAGE_SIZE } from "@/db/queries";
import { ListSkeleton } from "@/components/ListSkeleton";
import { FilterPanel } from "@/components/FilterPanel";
import { MangaCard } from "@/components/MangaCard";
import { SearchForm } from "@/components/SearchForm";
import { fold } from "@/lib/text";
import { activeCount, CLEAR, type Filters, filterUrl, parseFilters, SORTS, type Params, type SortKey } from "@/lib/filters";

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
    ...(f.dip ? [{ t: "Tarihi dip", u: filterUrl(f, { dip: false }) }] : []),
    ...(f.yenistok ? [{ t: "Stoka geri dönenler", u: filterUrl(f, { yenistok: false }) }] : []),
    ...(f.bitti ? [{ t: "Tamamlanmış seri", u: filterUrl(f, { bitti: false }) }] : []),
  ];
  return (
    <>
      <h1 className="page-title">{f.q ? `“${f.q}” için sonuçlar` : f.dip ? "Tarihi dip fiyatlı ciltler" : f.yenistok ? "Stoka geri dönen ciltler" : f.sort === "indirim" ? "İndirimdekiler" : "Tüm ciltler"}</h1>
      <p className="mt-1 mb-5 text-muted">{`${total} cilt`}</p>
      {didYouMean && (
        <p className="mb-5 border-l-4 border-accent bg-card px-4 py-2.5 text-sm">
          Tam eşleşme bulunamadı; benzer seri sonuçları gösteriliyor: <Link href={filterUrl(f, { q: didYouMean })} className="font-semibold underline underline-offset-4">{didYouMean}</Link>
        </p>
      )}
      {pub && <p className="mb-6 border-y border-line py-3">Yayınevi: <Link href={`/yayinevi/${pub.slug}`} className="font-semibold text-accent underline underline-offset-4">{pub.name}</Link> <span className="text-muted">({pub.series} seri)</span></p>}
      <div className="mb-5 md:hidden"><SearchForm defaultValue={f.q} sort={f.sort} /></div>
      <div className="lg:flex lg:gap-8">
        <FilterPanel key={filterUrl(f)} f={f} opts={opts} />
        <div className="min-w-0 flex-1">
          <nav aria-label="Sıralama" className="mb-5 flex flex-wrap gap-x-5 gap-y-1 border-b border-line">
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <Link key={k} href={filterUrl(f, { sort: k })} prefetch={false} aria-current={k === f.sort ? "true" : undefined}
                className={`tab ${k === f.sort ? "tab-on" : ""}`}>
                {SORTS[k]}
              </Link>
            ))}
          </nav>
          {chips.length > 0 && (
            <ul aria-label="Seçili filtreler" className="mb-5 flex flex-wrap gap-2">
              {chips.map((c) => (
                <li key={c.u}><Link href={c.u} aria-label={`${c.t} filtresini kaldır`} className="block bg-card px-3 py-1.5 text-sm hover:text-accent">{c.t} ×</Link></li>
              ))}
            </ul>
          )}
          {items.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:gap-x-5 xl:grid-cols-5">
              {items.map((v, i) => <MangaCard key={v.id} v={v} eager={i < 8} note={f.sort === "indirim" ? labelPct(v) : 0} showShip={f.sort === "kargolu"} />)}
            </div>
          ) : (
            <p className="border border-line bg-card p-8 text-center text-muted">
              {chips.length ? "Bu filtrelere uyan cilt yok." : f.q ? "Bu aramayla eşleşen cilt bulamadık. Yalnızca seri adını yazmayı dene." : "Bu sayfada cilt yok."}{" "}
              <Link href={chips.length ? filterUrl(f, CLEAR) : "/ara"} className="text-accent underline">{chips.length ? "Filtreleri temizle" : "Tüm mangalara dön"}</Link>
            </p>
          )}
          {pages > 1 && (
            <nav aria-label="Sayfalar" className="mt-8 flex items-center justify-center gap-4">
              {f.page > 1 && <Link href={filterUrl(f, { page: f.page - 1 })} className="border border-line px-4 py-2 hover:border-accent">Önceki</Link>}
              <span className="text-sm text-muted">{`${f.page} / ${pages}`}</span>
              {f.page < pages && <Link href={filterUrl(f, { page: f.page + 1 })} className="border border-line px-4 py-2 hover:border-accent">Sonraki</Link>}
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
