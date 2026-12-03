import type { Metadata } from "next";
import Link from "next/link";
import { curatedShelves, type CuratedSeries } from "@/db/queries";
import { Cover } from "@/components/Cover";
import { MangaCard } from "@/components/MangaCard";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Keşfet: akıllı manga rafları",
  description: "1.200 TL altına tamamlanabilen bitmiş seriler, kısa başyapıtlar, bütçe dostu uzun seriler ve tüm zamanların en düşük fiyatlı ciltleri.",
  alternates: { canonical: "/kesfet" },
};

function SeriesRow({ title, subtitle, list, metric }: { title: string; subtitle: string; list: CuratedSeries[]; metric: (s: CuratedSeries) => string }) {
  if (!list.length) return null;
  return (
    <section>
      <h2 className="page-title">{title}</h2>
      <p className="mt-1 mb-5 text-sm text-muted">{subtitle}</p>
      <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {list.map((s) => (
          <li key={s.id}>
            <Link href={`/seri/${s.slug}`} prefetch={false} className="glass-card group flex h-full flex-col p-2.5">
              <div className="overflow-hidden rounded-xl">
                <Cover title={s.title} url={s.coverUrl} small sizes="(max-width: 640px) 45vw, 180px" />
              </div>
              <p className="mt-2 line-clamp-2 px-0.5 text-sm font-semibold leading-snug group-hover:text-accent2">{s.title}</p>
              <p className="px-0.5 text-xs text-muted">{s.publisher} · {s.volumes} cilt</p>
              <p className="mt-auto px-0.5 pt-2 font-mono text-sm font-bold text-price">{metric(s)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function DiscoverPage() {
  const { underBudget, shortGems, budgetLong, lows } = await curatedShelves();
  return (
    <div className="space-y-14">
      <div>
        <h1 className="page-title">Akıllı raflar & keşfet</h1>
        <p className="mt-1 text-muted">Güncel fiyatlara ve koleksiyon bütçene göre otomatik oluşturulan yaşayan raflar.</p>
      </div>

      <SeriesRow
        title="1.200 TL altına tamamlanabilecek bitmiş seriler"
        subtitle="Tüm ciltleri stokta olan, tek seferde bütçeyi yormadan bitirebileceğin tamamlanmış seriler."
        list={underBudget}
        metric={(s) => `Toplam ${formatPrice(s.totalCost)}`}
      />

      <SeriesRow
        title="Kısa ve tek solukluk seriler"
        subtitle="4 cilt ve altında tamamlanan, koleksiyona hemen eklenebilecek eserler."
        list={shortGems}
        metric={(s) => `${s.volumes} cilt · ${formatPrice(s.totalCost)}`}
      />

      <SeriesRow
        title="Bütçe dostu uzun seriler"
        subtitle="5+ ciltli seriler arasında cilt başına ortalama en düşük fiyatlı olanlar."
        list={budgetLong}
        metric={(s) => `Ort. ${formatPrice(s.avgPrice)} / cilt`}
      />

      {lows.length > 0 && (
        <section>
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="page-title">Tüm zamanların en düşük fiyatındakiler</h2>
              <p className="mt-1 text-sm text-muted">Fiyat geçmişine göre şu an kaydedilen en düşük fiyatta olan ciltler.</p>
            </div>
            <Link href="/ara?dip=1" className="text-sm underline underline-offset-4 hover:text-accent">Tümünü gör →</Link>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:gap-x-5 xl:grid-cols-6">
            {lows.map((v, i) => <MangaCard key={v.id} v={v} eager={i < 6} />)}
          </div>
        </section>
      )}
    </div>
  );
}
