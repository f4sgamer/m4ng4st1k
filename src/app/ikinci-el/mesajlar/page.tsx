import type { Metadata } from "next";
import Link from "next/link";
import { MarketNav } from "@/components/market/MarketNav";
import { PageBand, PageHero } from "@/components/PageBand";
import { requireUser } from "@/lib/auth";
import { listThreads } from "@/lib/market-social";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mesajlarım", robots: { index: false } };

export default async function MessagesPage() {
  const user = await requireUser("/ikinci-el/mesajlar");
  const threads = await listThreads(user.id);
  return (
    <>
      <PageHero tone="yl" crumbs={[{ label: "İkinci El Pazarı", href: "/ikinci-el" }, { label: "Mesajlar" }]} title="Mesajlarım" subtitle="İlanlar hakkındaki tüm konuşmaların. İletişim bilgileri güvenliğin için otomatik gizlenir.">
        <MarketNav userId={user.id} at="/ikinci-el/mesajlar" />
      </PageHero>
      <PageBand tone="wh">
        {!threads.length ? (
          <p className="mag-panel p-8 text-center text-sm text-muted">Henüz mesajın yok. Bir ilan sayfasında “Satıcıya sor” ile konuşma başlatabilirsin.</p>
        ) : (
          <ul className="space-y-2">
            {threads.map((t) => (
              <li key={t.id}>
                <Link href={`/ikinci-el/mesajlar/${t.id}`} className={`mag-panel flex items-center gap-3 p-3 hover:bg-bg ${t.unread ? "border-[var(--mag-cover-bg)]" : ""}`}>
                  <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-line bg-bg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {t.photo && <img src={t.photo} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center justify-between gap-2 text-xs">
                      <b>{t.otherName}</b>
                      <span className="text-muted">{t.role === "alici" ? "Satıcı" : "Alıcı"} · {new Date(t.lastMessageAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })}</span>
                    </p>
                    <p className="truncate text-sm font-extrabold">{t.listingTitle} · {formatPrice(t.listingPrice)}</p>
                    <p className="truncate text-xs text-muted">{t.lastBody}</p>
                  </div>
                  {t.unread > 0 && <span className="grid min-w-6 place-items-center rounded-full bg-[var(--mag-cover-bg)] px-1.5 text-xs font-bold text-white">{t.unread}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PageBand>
    </>
  );
}
