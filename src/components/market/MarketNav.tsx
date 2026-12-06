import Link from "next/link";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

const ITEMS = [
  ["/ikinci-el/panel", "Panel"],
  ["/ikinci-el/mesajlar", "Mesajlar"],
  ["/ikinci-el/takip", "Favoriler & Alarmlar"],
  ["/ikinci-el/cuzdan", "Cüzdan & Pro"],
  ["/ikinci-el/istatistik", "İstatistik"],
  ["/ikinci-el/ayarlar", "Satıcı Ayarları"],
  ["/ikinci-el/toplu", "Toplu İlan"],
] as const;

/** İkinci el kullanıcı alanı alt menüsü; okunmamış mesaj/bildirim ve bekleyen teklif sayılarıyla. */
export async function MarketNav({ userId, at }: { userId: string; at: string }) {
  const [c] = await rows<{ messages: number; notes: number; offers: number; balance: number }>(sql`
    SELECT
      (SELECT coalesce(sum(CASE WHEN buyer_id = ${userId} THEN buyer_unread ELSE seller_unread END), 0)::int FROM market_threads WHERE buyer_id = ${userId} OR seller_id = ${userId}) AS messages,
      (SELECT count(*)::int FROM market_notifications WHERE user_id = ${userId} AND read_at IS NULL) AS notes,
      (SELECT count(*)::int FROM market_offers o JOIN market_listings l ON l.id = o.listing_id WHERE l.seller_id = ${userId} AND o.status = 'pending') AS offers,
      coalesce((SELECT balance FROM market_wallets WHERE user_id = ${userId}), 0)::int AS balance`);
  const badge = (href: string) =>
    href === "/ikinci-el/mesajlar" ? c?.messages : href === "/ikinci-el/panel" ? (c?.notes ?? 0) + (c?.offers ?? 0) : 0;
  return (
    <nav aria-label="İkinci el hesabım" className="mag-tabs md:flex-wrap">
      {ITEMS.map(([href, label]) => {
        const n = badge(href);
        return (
          <Link key={href} href={href} aria-current={href === at ? "page" : undefined} className={`tab text-xs sm:text-sm ${href === at ? "tab-on" : ""}`}>
            {label}
            {n ? <span className="ml-1 inline-grid min-w-5 place-items-center rounded-full bg-[var(--mag-cover-bg)] px-1 text-[10px] text-white">{n}</span> : null}
            {href === "/ikinci-el/cuzdan" && c?.balance ? <span className="ml-1 text-[10px] opacity-80">({(c.balance / 100).toFixed(0)} TL)</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
