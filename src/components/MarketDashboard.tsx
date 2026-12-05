"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CONDITIONS, ORDER_STATUS_LABELS, type MarketCondition } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

type DashProps = {
  data: {
    myListings: { id: number; slug: string; title: string; price: number; status: string; condition: string; city: string; createdAt: string }[];
    incomingOffers: { id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; buyerName: string; offerPrice: number; message: string | null; status: string }[];
    myOffers: { id: number; listingId: number; listingTitle: string; listingSlug: string; listingPrice: number; offerPrice: number; status: string; sellerReply: string | null }[];
    sales: {
      id: number; orderCode: string; listingTitle: string; listingSlug: string; buyerName: string;
      itemPrice: number; sellerCommission: number; totalPaid: number; deliveryMethod: string; status: string;
      shippingCarrier: string | null; trackingCode: string | null; shippingAddress: string | null; buyerNote: string | null;
    }[];
    purchases: {
      id: number; orderCode: string; listingTitle: string; listingSlug: string; sellerName: string;
      itemPrice: number; buyerProtectionFee: number; shippingFee: number; totalPaid: number; deliveryMethod: string; status: string;
      shippingCarrier: string | null; trackingCode: string | null; hasReview: boolean;
    }[];
  };
};

export function MarketDashboard({ data }: DashProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"ilanlar" | "teklifler" | "satislar" | "alislar">("ilanlar");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [trackingByOrder, setTrackingByOrder] = useState<Record<number, { carrier: string; code: string }>>({});
  const [reviewByOrder, setReviewByOrder] = useState<Record<number, { rating: number; comment: string }>>({});

  const callApi = async (url: string, body: Record<string, unknown>, okText: string) => {
    setBusy(JSON.stringify(body));
    setMsg(null);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const out = (await res.json()) as { ok?: boolean; error?: string };
    setBusy(null);
    if (!res.ok) {
      setMsg(out.error ?? "İşlem başarısız.");
      return;
    }
    setMsg(okText);
    router.refresh();
  };

  const pendingOffers = data.incomingOffers.filter((o) => o.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="mag-tabs md:flex-wrap">
          <button type="button" onClick={() => setTab("ilanlar")} className={`tab text-xs sm:text-sm ${tab === "ilanlar" ? "tab-on" : ""}`}>
            İlanlarım ({data.myListings.length})
          </button>
          <button type="button" onClick={() => setTab("teklifler")} className={`tab text-xs sm:text-sm ${tab === "teklifler" ? "tab-on" : ""}`}>
            Teklifler {pendingOffers > 0 ? `(${pendingOffers} yeni)` : ""}
          </button>
          <button type="button" onClick={() => setTab("satislar")} className={`tab text-xs sm:text-sm ${tab === "satislar" ? "tab-on" : ""}`}>
            Satışlarım ({data.sales.length})
          </button>
          <button type="button" onClick={() => setTab("alislar")} className={`tab text-xs sm:text-sm ${tab === "alislar" ? "tab-on" : ""}`}>
            Aldıklarım ({data.purchases.length})
          </button>
        </nav>
        <Link href="/ikinci-el/sat" className="btn-primary text-xs">
          + Yeni İlan Ver
        </Link>
      </div>

      {msg && (
        <p className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-yl-bg)] px-4 py-2.5 text-xs font-extrabold text-[var(--mag-yl-ink)]">
          {msg}
        </p>
      )}

      {tab === "ilanlar" && (
        <div className="space-y-3">
          {!data.myListings.length ? (
            <div className="mag-panel p-8 text-center text-sm text-muted">
              Henüz ilan oluşturmadın. <Link href="/ikinci-el/sat" className="book-a">30 saniyede ilk ilanını ver →</Link>
            </div>
          ) : (
            data.myListings.map((l) => (
              <div key={l.id} className="mag-panel flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`mag-badge ${l.status === "active" ? "mag-badge-ok" : "mag-badge-muted"}`}>
                      {l.status === "active" ? "Yayında" : l.status === "reserved" ? "Rezerve" : "Satıldı"}
                    </span>
                    <span className="font-semibold text-muted">{CONDITIONS[l.condition as MarketCondition]?.short ?? l.condition} · {l.city}</span>
                  </div>
                  <Link href={`/ikinci-el/${l.slug}`} className="mt-1.5 block truncate font-extrabold hover:underline">
                    {l.title}
                  </Link>
                  <p className="mag-price mt-0.5 text-lg text-price">{formatPrice(l.price)}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {l.status === "active" && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/ilan", { action: "sold", listingId: l.id }, "İlan satıldı olarak işaretlendi.")}
                      className="glass-btn text-xs"
                    >
                      Satıldı işaretle
                    </button>
                  )}
                  {l.status === "sold" && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/ilan", { action: "active", listingId: l.id }, "İlan yeniden yayına alındı.")}
                      className="glass-btn text-xs"
                    >
                      Yeniden yayınla
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => callApi("/api/pazar/ilan", { action: "removed", listingId: l.id }, "İlan kaldırıldı.")}
                    className="glass-btn glass-btn-danger text-xs"
                  >
                    Kaldır
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "teklifler" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className="font-display text-lg">Gelen Teklifler ({data.incomingOffers.length})</h2>
            {!data.incomingOffers.length && <p className="mag-panel p-5 text-xs text-muted">Henüz gelen teklif yok.</p>}
            {data.incomingOffers.map((o) => (
              <div key={o.id} className="mag-panel space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold">{o.buyerName}</span>
                  <span className="mag-badge mag-badge-muted">{o.status}</span>
                </div>
                <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-extrabold hover:underline">{o.listingTitle}</Link>
                <p>
                  Teklif: <span className="mag-price text-lg text-price">{formatPrice(o.offerPrice)}</span>{" "}
                  <span className="text-muted">(liste: {formatPrice(o.listingPrice)})</span>
                </p>
                {o.message && <p className="border-l-4 border-[var(--mag-border)] bg-bg p-2.5 text-muted">&ldquo;{o.message}&rdquo;</p>}
                {o.status === "pending" && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/teklif", { action: "accepted", offerId: o.id }, "Teklif kabul edildi!")}
                      className="btn-primary text-xs"
                    >
                      Kabul et
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/teklif", { action: "rejected", offerId: o.id }, "Teklif reddedildi.")}
                      className="glass-btn text-xs"
                    >
                      Reddet
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg">Verdiğim Teklifler ({data.myOffers.length})</h2>
            {!data.myOffers.length && <p className="mag-panel p-5 text-xs text-muted">Henüz teklif göndermedin.</p>}
            {data.myOffers.map((o) => (
              <div key={o.id} className="mag-panel space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/ikinci-el/${o.listingSlug}`} className="text-sm font-extrabold hover:underline">{o.listingTitle}</Link>
                  <span className="mag-badge mag-badge-muted">{o.status}</span>
                </div>
                <p>
                  Teklifin: <span className="mag-price text-lg text-price">{formatPrice(o.offerPrice)}</span>
                </p>
                {o.status === "accepted" && (
                  <Link href={`/ikinci-el/${o.listingSlug}`} className="btn-primary inline-flex text-xs">
                    Kabul edilen fiyattan satın al →
                  </Link>
                )}
                {o.status === "pending" && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => callApi("/api/pazar/teklif", { action: "cancelled", offerId: o.id }, "Teklif iptal edildi.")}
                    className="glass-btn text-xs"
                  >
                    Geri çek
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === "satislar" && (
        <div className="space-y-3">
          {!data.sales.length && <p className="mag-panel p-6 text-center text-xs text-muted">Henüz satış siparişin yok.</p>}
          {data.sales.map((o) => {
            const tr = trackingByOrder[o.id] ?? { carrier: "Yurtiçi Kargo", code: "" };
            return (
              <div key={o.id} className="mag-panel space-y-2.5 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold">{o.orderCode} · Alıcı: {o.buyerName}</span>
                  <span className="mag-badge mag-badge-info">{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
                </div>
                <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-extrabold hover:underline">{o.listingTitle}</Link>
                <p>
                  Net kazancın: <span className="mag-price text-lg text-drop">{formatPrice(Math.max(0, o.itemPrice - o.sellerCommission))}</span>{" "}
                  <span className="text-muted">({o.sellerCommission > 0 ? `komisyon -${formatPrice(o.sellerCommission)}` : "%0 komisyon"})</span> · Teslimat: <b>{o.deliveryMethod === "elden" ? "Elden" : "Kargo"}</b>
                </p>
                {o.shippingAddress && <p className="border-2 border-line bg-bg p-2.5 text-muted"><b>Adres:</b> {o.shippingAddress}</p>}
                {o.buyerNote && <p className="text-muted">Alıcı notu: {o.buyerNote}</p>}
                {o.trackingCode && <p className="font-mono font-bold text-accent2">Kargo: {o.shippingCarrier} — {o.trackingCode}</p>}

                {o.status === "awaiting_shipment" && o.deliveryMethod === "kargo" && (
                  <div className="grid gap-2 pt-1 sm:flex sm:flex-wrap sm:items-center">
                    <select
                      value={tr.carrier}
                      onChange={(e) => setTrackingByOrder((p) => ({ ...p, [o.id]: { ...tr, carrier: e.target.value } }))}
                      className="mag-select w-full sm:w-auto"
                    >
                      <option>Yurtiçi Kargo</option>
                      <option>Aras Kargo</option>
                      <option>PTT Kargo</option>
                      <option>MNG / DHL eCommerce</option>
                      <option>Sürat Kargo</option>
                    </select>
                    <input
                      type="text"
                      value={tr.code}
                      onChange={(e) => setTrackingByOrder((p) => ({ ...p, [o.id]: { ...tr, code: e.target.value } }))}
                      placeholder="Kargo takip numarası"
                      className="mag-input w-full font-mono sm:flex-1"
                    />
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "ship", orderId: o.id, carrier: tr.carrier, tracking: tr.code }, "Kargo bilgisi kaydedildi.")}
                      className="btn-primary text-xs"
                    >
                      Kargoya verdim
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "alislar" && (
        <div className="space-y-3">
          {!data.purchases.length && <p className="mag-panel p-6 text-center text-xs text-muted">Henüz ikinci el siparişin yok.</p>}
          {data.purchases.map((o) => {
            const rv = reviewByOrder[o.id] ?? { rating: 5, comment: "" };
            return (
              <div key={o.id} className="mag-panel space-y-2.5 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold">{o.orderCode} · Satıcı: {o.sellerName}</span>
                  <span className="mag-badge mag-badge-info">{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
                </div>
                <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-extrabold hover:underline">{o.listingTitle}</Link>
                <p>
                  Toplam: <span className="mag-price text-lg text-price">{formatPrice(o.totalPaid)}</span>{" "}
                  <span className="text-muted">(Ürün {formatPrice(o.itemPrice)} + Güvence {formatPrice(o.buyerProtectionFee)}{o.shippingFee > 0 ? ` + Kargo ${formatPrice(o.shippingFee)}` : ""})</span>
                </p>
                {o.trackingCode && <p className="font-mono font-bold text-accent2">Takip: {o.shippingCarrier} — {o.trackingCode}</p>}

                {(o.status === "awaiting_shipment" || o.status === "shipped") && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "complete", orderId: o.id }, "Teslimat onaylandı, işlem tamamlandı!")}
                      className="btn-primary text-xs"
                    >
                      Sorunsuz teslim aldım ✓
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "dispute", orderId: o.id }, "İade/sorun kaydı açıldı. Satıcı hatasında güvence bedelin de %100 iade edilir.")}
                      className="glass-btn glass-btn-danger text-xs"
                    >
                      Sorun bildir / İade talep et
                    </button>
                    {o.status === "awaiting_shipment" && (
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => callApi("/api/pazar/siparis", { action: "cancel", orderId: o.id }, "Sipariş iptal edildi.")}
                        className="glass-btn text-xs"
                      >
                        İptal et
                      </button>
                    )}
                  </div>
                )}

                {o.status === "completed" && !o.hasReview && (
                  <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
                    <span className="font-extrabold">Satıcıyı puanla:</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setReviewByOrder((p) => ({ ...p, [o.id]: { ...rv, rating: st } }))}
                          className={`min-h-9 min-w-8 cursor-pointer text-lg ${rv.rating >= st ? "text-[var(--mag-cover-bg)] dark:text-[var(--mag-yellow)]" : "text-muted/35"}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={rv.comment}
                      onChange={(e) => setReviewByOrder((p) => ({ ...p, [o.id]: { ...rv, comment: e.target.value } }))}
                      placeholder="Paketleme ve kondisyon nasıldı?"
                      className="mag-input w-full sm:flex-1"
                    />
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "review", orderId: o.id, rating: rv.rating, comment: rv.comment }, "Değerlendirmen kaydedildi!")}
                      className="btn-primary text-xs"
                    >
                      Gönder
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
