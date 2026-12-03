import Link from "next/link";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { AdminForm } from "@/components/AdminForm";
import { requireAdmin } from "@/lib/auth";
import { CONDITIONS, ORDER_STATUS_LABELS, type MarketCondition } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";
import { refundDisputedOrder, removeMarketListing } from "../islemler";

export default async function AdminMarketPage() {
  await requireAdmin();
  const [listings, orders] = await Promise.all([
    rows<{ id: number; slug: string; title: string; price: number; status: string; condition: string; city: string; seller: string }>(sql`
      SELECT m.id, m.slug, m.title, m.price, m.status, m.condition, m.city,
             coalesce('@' || u.handle, u.email) AS seller
      FROM market_listings m JOIN users u ON u.id = m.seller_id
      WHERE m.status <> 'removed'
      ORDER BY m.created_at DESC LIMIT 60`),
    rows<{ id: number; orderCode: string; title: string; itemPrice: number; buyerProtectionFee: number; status: string; buyer: string; seller: string }>(sql`
      SELECT o.id, o.order_code AS "orderCode", l.title, o.item_price AS "itemPrice",
             o.buyer_protection_fee AS "buyerProtectionFee", o.status,
             coalesce('@' || ub.handle, ub.email) AS buyer,
             coalesce('@' || us.handle, us.email) AS seller
      FROM market_orders o
      JOIN market_listings l ON l.id = o.listing_id
      JOIN users ub ON ub.id = o.buyer_id
      JOIN users us ON us.id = o.seller_id
      ORDER BY o.created_at DESC LIMIT 40`),
  ]);

  return (
    <div className="space-y-8">
      <section className="glass p-5">
        <h2 className="font-display text-lg font-semibold">Mangastik İkinci El Pazaryeri Moderasyonu</h2>
        <p className="mt-1 text-sm text-muted">
          Yayındaki ilan: <b className="text-ink">{listings.filter((l) => l.status === "active").length}</b> ·
          Toplam sipariş: <b className="text-ink">{orders.length}</b> ·
          İncelemedeki itiraz: <b className="text-price">{orders.filter((o) => o.status === "disputed").length}</b>
        </p>
      </section>

      <section className="overflow-x-auto">
        <h2 className="mb-3 font-display text-lg font-semibold">Siparişler ve İade Talepleri</h2>
        <table className="adm">
          <thead>
            <tr>
              <th>Kod</th>
              <th>İlan</th>
              <th>Alıcı / Satıcı</th>
              <th>Tutar + Güvence</th>
              <th>Durum</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="font-mono font-semibold">{o.orderCode}</td>
                <td>{o.title}</td>
                <td className="text-xs">{o.buyer} ← {o.seller}</td>
                <td className="font-mono text-xs">{formatPrice(o.itemPrice)} + {formatPrice(o.buyerProtectionFee)}</td>
                <td className="text-xs">{ORDER_STATUS_LABELS[o.status] ?? o.status}</td>
                <td>
                  {o.status === "disputed" && (
                    <AdminForm action={refundDisputedOrder} submit="%100 İade Onayla" plain values={{ id: o.id }} />
                  )}
                </td>
              </tr>
            ))}
            {!orders.length && (
              <tr><td colSpan={6} className="py-5 text-center text-muted">Henüz sipariş yok.</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto">
        <h2 className="mb-3 font-display text-lg font-semibold">Üye İlanları</h2>
        <table className="adm">
          <thead>
            <tr>
              <th>İlan</th>
              <th>Satıcı</th>
              <th>Durum</th>
              <th>Fiyat</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {listings.map((l) => (
              <tr key={l.id}>
                <td>
                  <Link href={`/ikinci-el/${l.slug}`} className="font-medium underline">{l.title}</Link>
                  <span className="ml-2 text-xs text-muted">{CONDITIONS[l.condition as MarketCondition]?.short} · {l.city}</span>
                </td>
                <td className="text-xs">{l.seller}</td>
                <td className="text-xs">{l.status}</td>
                <td className="font-mono">{formatPrice(l.price)}</td>
                <td><AdminForm action={removeMarketListing} submit="Kaldır" plain values={{ id: l.id }} /></td>
              </tr>
            ))}
            {!listings.length && (
              <tr><td colSpan={5} className="py-5 text-center text-muted">Henüz üye ilanı yok.</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
