import Link from "next/link";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { AdminForm } from "@/components/AdminForm";
import { AdminTabs, pickTab, Stats } from "@/components/AdminTabs";
import { requireAdmin } from "@/lib/auth";
import { adminOrders } from "@/lib/market-orders";
import { listCoupons, pendingTopups, revenueReport } from "@/lib/market-revenue";
import { CONDITIONS, DISPUTE_REASONS, ORDER_STATUS_LABELS, REPORT_REASONS, type MarketCondition } from "@/lib/market-shared";
import { openReports } from "@/lib/market-social";
import { formatPrice } from "@/lib/text";
import {
  closeMarketReports, createMarketCoupon, decideMarketTopup, grantMarketBalance, removeMarketListing, resolveMarketDispute, runMarketSweepNow,
} from "../islemler";

export const dynamic = "force-dynamic";

export default async function AdminMarketPage({ searchParams }: { searchParams: Promise<{ gun?: string; sekme?: string }> }) {
  await requireAdmin();
  const tab = pickTab((await searchParams).sekme, ["bekleyen", "gelir", "siparisler", "ilanlar", "kampanya"] as const);
  const days = [7, 30, 90, 365].includes(Number((await searchParams).gun)) ? Number((await searchParams).gun) : 30;
  const [rev, topups, orders, reports, coupons, listings] = await Promise.all([
    revenueReport(days),
    pendingTopups(),
    adminOrders(),
    openReports(),
    listCoupons(),
    rows<{ id: number; slug: string; title: string; price: number; status: string; condition: string; city: string; seller: string; promoted: boolean }>(sql`
      SELECT m.id, m.slug, m.title, m.price, m.status, m.condition, m.city, coalesce('@' || u.handle, u.email) AS seller,
        EXISTS (SELECT 1 FROM market_promotions p WHERE p.listing_id = m.id AND p.ends_at > now() AND p.kind <> 'yenile') AS promoted
      FROM market_listings m JOIN users u ON u.id = m.seller_id
      WHERE m.status <> 'removed' ORDER BY m.created_at DESC LIMIT 60`),
  ]);
  const disputes = orders.filter((o) => o.status === "disputed");
  const tiles: [string, string, string?][] = [
    ["Toplam gelir", formatPrice(rev.totalRevenue), "komisyon + güvence + öne çıkarma + Pro"],
    ["Satıcı komisyonu", formatPrice(rev.commission)],
    ["Alıcı güvencesi (net)", formatPrice(rev.protection)],
    ["Öne çıkarma", formatPrice(rev.promotionRevenue)],
    ["Pro abonelik", formatPrice(rev.subscriptionRevenue), `${rev.activePro} aktif Pro`],
    ["İşlem hacmi (GMV)", formatPrice(rev.gmv), `${rev.completed} tamamlanan · ort. ${formatPrice(rev.aov)}`],
    ["Onaylı yükleme", formatPrice(rev.topupsApproved), `${rev.topupsPendingCount} bekleyen (${formatPrice(rev.topupsPending)})`],
    ["Cüzdan yükümlülüğü", formatPrice(rev.walletLiability), "kullanıcı bakiyeleri toplamı"],
  ];

  return (
    <div className="space-y-4">
      <AdminTabs base="/yonetim/ikinci-el" active={tab} tabs={[
        { key: "bekleyen", label: "Bekleyenler", count: topups.length + disputes.length + reports.length }, { key: "gelir", label: "Gelir" },
        { key: "siparisler", label: "Siparişler" }, { key: "ilanlar", label: "İlanlar" }, { key: "kampanya", label: "Kupon ve bakiye" },
      ]} />

      {tab === "gelir" && <section className="space-y-4">
        <div className="yp-bar justify-between">
          <nav className="yp-bar" aria-label="Dönem">
            {[7, 30, 90, 365].map((d) => <Link key={d} href={`?sekme=gelir&gun=${d}`} aria-current={d === days ? "page" : undefined} className={`glass-btn ${d === days ? "glass-btn-active" : ""}`}>{d} gün</Link>)}
          </nav>
          <span title="Süresi dolan teklif ve ilanlar, otomatik onay ve iptaller, Pro yenilemeleri"><AdminForm action={runMarketSweepNow} submit="Bakımı şimdi çalıştır" variant="secondary" /></span>
        </div>
        <Stats items={tiles} />
        <p className="text-xs text-muted">Açık sipariş: {rev.open}, incelemede: {rev.disputed}. Satış kazançları cüzdana yazılmaz; bakiye yalnızca onaylı yükleme, kupon ve yönetici tanımıyla artar.</p>
      </section>}

      {tab === "bekleyen" && <section className="space-y-3">
        <h2 className="mag-section-h2">Bekleyen bakiye yüklemeleri ({topups.length})</h2>
        <p className="text-xs text-muted">Banka hesabında açıklamasında referans kodu olan havaleyi gördükten sonra onayla.</p>
        <div className="yp-table">
          <table className="adm">
            <thead><tr><th>Referans</th><th>Kullanıcı</th><th>Tutar</th><th>Bonus</th><th>Tarih</th><th /></tr></thead>
            <tbody>
              {topups.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono font-bold">{t.reference}</td>
                  <td className="text-xs">{t.user}</td>
                  <td>{formatPrice(t.amount)}</td>
                  <td className="text-xs">{t.bonus ? `+${formatPrice(t.bonus)}` : "–"}</td>
                  <td className="text-xs text-muted">{new Date(t.createdAt).toLocaleString("tr-TR")}</td>
                  <td><div className="flex flex-wrap justify-end gap-2">
                    <AdminForm action={decideMarketTopup} submit="Onayla" confirm={`${t.user} hesabına ${formatPrice(t.amount)} tanımlansın mı?`} values={{ id: t.id, approve: "1" }} />
                    <AdminForm action={decideMarketTopup} submit="Reddet" variant="secondary" values={{ id: t.id, approve: "0" }}>
                      <input name="note" placeholder="Sebep" className="mag-input w-32 text-xs" />
                    </AdminForm>
                  </div></td>
                </tr>
              ))}
              {!topups.length && <tr><td colSpan={6} className="py-5 text-center text-muted">Bekleyen talep yok.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>}

      {tab === "bekleyen" && <section className="space-y-3">
        <h2 className="mag-section-h2">Anlaşmazlıklar ({disputes.length})</h2>
        {!disputes.length ? <p className="text-sm text-muted">İncelemede sipariş yok.</p> : disputes.map((o) => (
          <article key={o.id} className="mag-panel space-y-2 p-4 text-sm">
            <p className="font-bold"><span className="font-mono">{o.orderCode}</span> · {o.title} · {o.buyer} ← {o.seller} · {formatPrice(o.totalPaid)}</p>
            <p><b>Alıcı:</b> {DISPUTE_REASONS[o.disputeReason as keyof typeof DISPUTE_REASONS] ?? o.disputeReason ?? "–"}{o.disputeDetails ? ` — ${o.disputeDetails}` : ""}</p>
            {o.disputePhotos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {o.disputePhotos.map((ph) => <a key={ph} href={ph} target="_blank" rel="noreferrer"><img src={ph} alt="Kanıt" className="h-20 w-20 rounded-md border border-line object-cover" /></a>)}
              </div>
            )}
            <p><b>Satıcı yanıtı:</b> {o.sellerResponse ?? <span className="text-muted">henüz yanıt yok</span>}</p>
            {o.risk.length > 0 && <p className="flex flex-wrap gap-1">{o.risk.map((r) => <span key={r} className="mag-badge mag-badge-new">{r}</span>)}</p>}
            <div className="flex flex-wrap gap-3">
              <AdminForm action={resolveMarketDispute} submit="Alıcıya %100 iade" variant="danger" confirm={`${o.orderCode}: ${formatPrice(o.totalPaid)} alıcıya iade edilsin mi?`} values={{ id: o.id, decision: "buyer_refund" }}>
                <input name="note" placeholder="Karar notu" className="mag-input w-48 text-xs" />
              </AdminForm>
              <AdminForm action={resolveMarketDispute} submit="Satıcıya serbest bırak" variant="secondary" confirm={`${o.orderCode}: ödeme satıcıya bırakılsın mı?`} values={{ id: o.id, decision: "seller_release" }}>
                <input name="note" placeholder="Karar notu" className="mag-input w-48 text-xs" />
              </AdminForm>
            </div>
          </article>
        ))}
      </section>}

      {tab === "bekleyen" && <section className="space-y-3">
        <h2 className="mag-section-h2">Şikayet edilen ilanlar ({reports.length})</h2>
        <div className="yp-table">
          <table className="adm">
            <thead><tr><th>İlan</th><th>Satıcı</th><th>Şikayet</th><th>Detay</th><th /></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.listingId}>
                  <td><Link href={`/ikinci-el/${r.slug}`} className="font-bold underline">{r.title}</Link>{r.flagged && <span className="mag-badge mag-badge-new ml-2">Otomatik gizlendi</span>}</td>
                  <td className="text-xs">{r.seller}</td>
                  <td className="text-xs">{r.count}× {r.reasons.map((x) => REPORT_REASONS[x as keyof typeof REPORT_REASONS] ?? x).join(", ")}</td>
                  <td className="max-w-64 text-xs text-muted">{r.details.slice(0, 3).join(" · ")}</td>
                  <td><div className="flex flex-wrap justify-end gap-2">
                    <AdminForm action={closeMarketReports} submit="Yayında kalsın" variant="secondary" values={{ id: r.listingId, action: "keep" }} />
                    <AdminForm action={closeMarketReports} submit="Kaldır" variant="danger" confirm={`${r.title} yayından kaldırılsın mı?`} values={{ id: r.listingId, action: "remove" }} />
                  </div></td>
                </tr>
              ))}
              {!reports.length && <tr><td colSpan={5} className="py-5 text-center text-muted">Açık şikayet yok.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>}

      {tab === "siparisler" && <section className="space-y-3">
        <div className="yp-table">
          <table className="adm">
            <thead><tr><th>Kod</th><th>İlan</th><th>Alıcı / Satıcı</th><th>Ödenen</th><th>Durum</th><th>Risk</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono font-bold">{o.orderCode}</td>
                  <td className="font-semibold">{o.title}</td>
                  <td className="text-xs text-muted">{o.buyer} ← {o.seller}</td>
                  <td className="whitespace-nowrap">{formatPrice(o.totalPaid)}</td>
                  <td><span className={`mag-badge ${o.status === "disputed" ? "mag-badge-new" : o.status === "completed" ? "mag-badge-ok" : "mag-badge-yl"}`}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</span></td>
                  <td className="text-[11px] text-price">{o.risk.join(", ")}</td>
                </tr>
              ))}
              {!orders.length && <tr><td colSpan={6} className="py-5 text-center text-muted">Henüz sipariş yok.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>}

      {tab === "kampanya" && <section className="grid items-start gap-4 lg:grid-cols-2">
        <div className="mag-panel space-y-3 p-4">
          <h2 className="mag-section-h2">Kupon oluştur</h2>
          <p className="text-xs text-muted">“Bakiye” kuponu cüzdana TL ekler (kazanım kampanyası). “Güvence” kuponu siparişte alıcı güvence bedelinden yüzde düşer.</p>
          <AdminForm action={createMarketCoupon} submit="Oluştur" reset className="grid gap-2 sm:grid-cols-2">
            <input name="code" required placeholder="KOD (ör. HOSGELDIN)" className="mag-input text-xs" />
            <select name="kind" className="mag-select text-xs"><option value="bakiye">Bakiye (TL)</option><option value="guvence">Güvence indirimi (%)</option></select>
            <input name="value" required placeholder="Değer (TL veya %)" className="mag-input text-xs" />
            <input name="maxUses" type="number" min={1} defaultValue={100} placeholder="En fazla kullanım" className="mag-input text-xs" />
            <input name="days" type="number" min={1} placeholder="Geçerlilik (gün, boş: süresiz)" className="mag-input text-xs" />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="firstOrderOnly" /> Yalnızca ilk sipariş</label>
          </AdminForm>
          <ul className="space-y-1 text-xs">
            {coupons.map((c) => (
              <li key={c.id} className="flex justify-between border-b border-line py-1">
                <span className="font-mono font-bold">{c.code}</span>
                <span>{c.kind === "bakiye" ? formatPrice(c.value) : `%${c.value} güvence`} · {c.uses}/{c.maxUses}{c.firstOrderOnly ? " · ilk sipariş" : ""}{c.expiresAt ? ` · ${new Date(c.expiresAt).toLocaleDateString("tr-TR")}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mag-panel space-y-3 p-4">
          <h2 className="mag-section-h2">Bakiye tanımla</h2>
          <p className="text-xs text-muted">Telafi, kampanya veya kartla manuel ödeme için.</p>
          <AdminForm action={grantMarketBalance} submit="Tanımla" reset className="grid gap-2">
            <input name="user" required placeholder="Kullanıcı adı veya e-posta" className="mag-input text-xs" />
            <input name="amount" required placeholder="Tutar (TL)" className="mag-input text-xs" />
            <input name="note" placeholder="Not (kullanıcı görür)" className="mag-input text-xs" />
          </AdminForm>
        </div>
      </section>}

      {tab === "ilanlar" && <section className="space-y-3">
        <div className="yp-table">
          <table className="adm">
            <thead><tr><th>İlan</th><th>Satıcı</th><th>Durum</th><th>Fiyat</th><th /></tr></thead>
            <tbody>
              {listings.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/ikinci-el/${l.slug}`} className="font-bold underline underline-offset-2 hover:text-accent2">{l.title}</Link>
                    <span className="ml-2 text-xs text-muted">{CONDITIONS[l.condition as MarketCondition]?.short} · {l.city}</span>
                    {l.promoted && <span className="mag-badge mag-badge-yl ml-2">Öne çıkan</span>}
                  </td>
                  <td className="text-xs text-muted">{l.seller}</td>
                  <td><span className={`mag-badge ${l.status === "active" ? "mag-badge-ok" : "mag-badge-muted"}`}>{l.status}</span></td>
                  <td className="mag-price text-sm text-price">{formatPrice(l.price)}</td>
                  <td>
                    <AdminForm action={removeMarketListing} submit="Kaldır" variant="danger" confirm={`${l.title} yayından kaldırılsın mı?`} values={{ id: l.id }}>
                      <input name="reason" placeholder="Sebep" className="mag-input w-28 text-xs" />
                    </AdminForm>
                  </td>
                </tr>
              ))}
              {!listings.length && <tr><td colSpan={5} className="py-5 text-center text-muted">Henüz üye ilanı yok.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>}
    </div>
  );
}
