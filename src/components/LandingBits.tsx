import Link from "next/link";
import type { CuratedSeries, StoreCheapestShare, VolumeCard } from "@/db/queries";
import { MangaCard } from "@/components/MangaCard";
import { LANDING_PAGES } from "@/lib/landing";
import { formatPrice } from "@/lib/text";

/** Açılış sayfalarında bölüm başlığı + isteğe bağlı açıklama ve bağlantı. */
export function LandingSection({
  id,
  title,
  lead,
  more,
  tone = "",
  children,
}: {
  id: string;
  title: string;
  lead?: React.ReactNode;
  more?: { href: string; label: string };
  tone?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`mag-sec ${tone} border-t-[3px] border-[var(--mag-border)]`} aria-labelledby={id}>
      <div className="mag-in">
        <div className="mag-hd">
          <div>
            <h2 id={id}>{title}</h2>
            {lead && <p className="mag-sm mt-1 max-w-3xl">{lead}</p>}
          </div>
          {more && <Link href={more.href}>{more.label}</Link>}
        </div>
        {children}
      </div>
    </section>
  );
}

export function VolumeGrid({ items }: { items: VolumeCard[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {items.map((v, i) => (
        <MangaCard key={v.id} v={v} eager={i < 6} />
      ))}
    </div>
  );
}

/** Seri bazında toplam / cilt başı maliyet tablosu. */
export function SeriesCostTable({ items, caption }: { items: CuratedSeries[]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-[var(--mag-border)] text-left">
            <th scope="col" className="py-2 pr-3">Seri</th>
            <th scope="col" className="py-2 pr-3">Yayınevi</th>
            <th scope="col" className="py-2 pr-3 text-right">Cilt</th>
            <th scope="col" className="py-2 pr-3 text-right">Cilt başı</th>
            <th scope="col" className="py-2 text-right">Tüm seri</th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id} className="border-b border-[var(--mag-border)]/40">
              <td className="py-2 pr-3 font-bold">
                <Link href={`/seri/${s.slug}`} prefetch={false} className="hover:underline">
                  {s.title}
                </Link>
                {s.completed && <span className="mag-sm ml-1.5">· tamamlandı</span>}
              </td>
              <td className="py-2 pr-3">{s.publisher}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{s.volumes}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(s.avgPrice)}</td>
              <td className="py-2 text-right font-extrabold tabular-nums">
                {formatPrice(s.totalCost)}
                {s.inStockCount < s.volumes && <span className="mag-sm block font-medium">{s.inStockCount} cilt stokta</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StoreShareTable({ items }: { items: StoreCheapestShare[] }) {
  const total = items.reduce((a, x) => a + x.wins, 0) || 1;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-sm">
        <caption className="sr-only">Kitapçılara göre en ucuz teklif sayısı</caption>
        <thead>
          <tr className="border-b-2 border-[var(--mag-border)] text-left">
            <th scope="col" className="py-2 pr-3">Kitapçı</th>
            <th scope="col" className="py-2 pr-3 text-right">En ucuz olduğu cilt</th>
            <th scope="col" className="py-2 pr-3 text-right">Pay</th>
            <th scope="col" className="py-2 text-right">Stoktaki manga</th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.slug} className="border-b border-[var(--mag-border)]/40">
              <td className="py-2 pr-3 font-bold">{s.store}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{s.wins.toLocaleString("tr-TR")}</td>
              <td className="py-2 pr-3 text-right tabular-nums">%{Math.round((s.wins / total) * 100)}</td>
              <td className="py-2 text-right tabular-nums">{s.offers.toLocaleString("tr-TR")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FaqList({ id = "sss", items }: { id?: string; items: { q: string; a: string }[] }) {
  return (
    <LandingSection id={id} title="Sıkça sorulan sorular">
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => (
          <details key={item.q} className="glass-card p-4" open>
            <summary className="cursor-pointer text-sm font-extrabold">
              <h3 className="inline">{item.q}</h3>
            </summary>
            <p className="mt-2 text-sm leading-relaxed">{item.a}</p>
          </details>
        ))}
      </div>
    </LandingSection>
  );
}

/** Diğer açılış sayfalarına + ana kataloğa iç bağlantılar. */
export function RelatedLandings({ current }: { current: string }) {
  return (
    <LandingSection id="ilgili" title="Ucuza manga almak için diğer rehberler">
      <nav aria-label="Manga fiyat rehberleri" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {LANDING_PAGES.filter((p) => p.path !== current).map((p) => (
          <Link key={p.path} href={p.path} className="glass-card block p-4 hover:underline">
            <b className="block">{p.label}</b>
            <span className="mag-sm">{p.blurb}</span>
          </Link>
        ))}
        <Link href="/manga" className="glass-card block p-4 hover:underline">
          <b className="block">Tüm Türkçe Manga Serileri</b>
          <span className="mag-sm">A'dan Z'ye seri listesi ve her cildin en ucuz fiyatı</span>
        </Link>
        <Link href="/takvim" className="glass-card block p-4 hover:underline">
          <b className="block">Manga Çıkış Takvimi</b>
          <span className="mag-sm">Bu ay ve gelecek ay çıkacak Türkçe mangalar</span>
        </Link>
      </nav>
    </LandingSection>
  );
}
