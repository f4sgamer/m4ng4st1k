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
      <section className="mag-panel p-5">
        <h2 className="mag-section-h2">Mangastik İkinci El Pazaryeri Moderasyonu</h2>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t-2 border-line pt-4">
          <div>
            <dt className="text-xs font-bold text-muted">Yayındaki ilan</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">{listings.filter((l) => l.status === "active").length}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Toplam sipariş</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">{orders.length}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">İncelemedeki itiraz</dt>
            <dd className="mt-0.5 font-display text-2xl text-price">{orders.filter((o) => o.status === "disputed").length}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="mag-section-h2">Siparişler ve İade Talepleri</h2>
        <div className="mag-panel overflow-x-auto p-4">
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
                  <td className="font-mono font-bold">{o.orderCode}</td>
                  <td className="font-semibold">{o.title}</td>
                  <td className="text-xs text-muted">{o.buyer} ← {o.seller}</td>
                  <td className="whitespace-nowrap">
                    <span className="mag-price text-sm text-ink">{formatPrice(o.itemPrice)}</span>{" "}
                    <span className="text-xs font-bold text-muted">+ {formatPrice(o.buyerProtectionFee)}</span>
                  </td>
                  <td>
                    <span className={`mag-badge ${o.status === "disputed" ? "mag-badge-new" : o.status === "completed" ? "mag-badge-ok" : "mag-badge-yl"}`}>
                      {ORDER_STATUS_LABELS[o.status] ?? o.status}
                    </span>
                  </td>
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
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="mag-section-h2">Üye İlanları</h2>
        <div className="mag-panel overflow-x-auto p-4">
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
                    <Link href={`/ikinci-el/${l.slug}`} className="font-bold underline underline-offset-2 hover:text-accent2">{l.title}</Link>
                    <span className="ml-2 text-xs text-muted">{CONDITIONS[l.condition as MarketCondition]?.short} · {l.city}</span>
                  </td>
                  <td className="text-xs text-muted">{l.seller}</td>
                  <td>
                    <span className={`mag-badge ${l.status === "active" ? "mag-badge-ok" : "mag-badge-muted"}`}>{l.status}</span>
                  </td>
                  <td className="mag-price text-sm text-price">{formatPrice(l.price)}</td>
                  <td><AdminForm action={removeMarketListing} submit="Kaldır" plain values={{ id: l.id }} /></td>
                </tr>
              ))}
              {!listings.length && (
                <tr><td colSpan={5} className="py-5 text-center text-muted">Henüz üye ilanı yok.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
