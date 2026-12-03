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
        <nav className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setTab("ilanlar")} className={`tab ${tab === "ilanlar" ? "tab-on" : ""}`}>
            İlanlarım ({data.myListings.length})
          </button>
          <button type="button" onClick={() => setTab("teklifler")} className={`tab ${tab === "teklifler" ? "tab-on" : ""}`}>
            Teklifler {pendingOffers > 0 ? `(${pendingOffers} yeni)` : ""}
          </button>
          <button type="button" onClick={() => setTab("satislar")} className={`tab ${tab === "satislar" ? "tab-on" : ""}`}>
            Satışlarım ({data.sales.length})
          </button>
          <button type="button" onClick={() => setTab("alislar")} className={`tab ${tab === "alislar" ? "tab-on" : ""}`}>
            Aldıklarım ({data.purchases.length})
          </button>
        </nav>
        <Link href="/ikinci-el/sat" className="btn-primary px-4 py-1.5 text-xs">
          + Yeni İlan Ver
        </Link>
      </div>

      {msg && <p className="glass px-4 py-2.5 text-xs font-semibold text-accent2">{msg}</p>}

      {tab === "ilanlar" && (
        <div className="space-y-3">
          {!data.myListings.length ? (
            <div className="glass p-8 text-center text-sm text-muted">
              Henüz ilan oluşturmadın. <Link href="/ikinci-el/sat" className="book-a">30 saniyede ilk ilanını ver →</Link>
            </div>
          ) : (
            data.myListings.map((l) => (
              <div key={l.id} className="glass flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2.5 py-0.5 font-bold ${l.status === "active" ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300" : "bg-bg text-muted"}`}>
                      {l.status === "active" ? "Yayında" : l.status === "reserved" ? "Rezerve" : "Satıldı"}
                    </span>
                    <span className="text-muted">{CONDITIONS[l.condition as MarketCondition]?.short ?? l.condition} · {l.city}</span>
                  </div>
                  <Link href={`/ikinci-el/${l.slug}`} className="mt-1 block truncate font-semibold hover:text-accent2">
                    {l.title}
                  </Link>
                  <p className="font-mono text-base font-bold text-price">{formatPrice(l.price)}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {l.status === "active" && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/ilan", { action: "sold", listingId: l.id }, "İlan satıldı olarak işaretlendi.")}
                      className="glass-pill cursor-pointer px-3 py-1 font-semibold"
                    >
                      Satıldı işaretle
                    </button>
                  )}
                  {l.status === "sold" && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/ilan", { action: "active", listingId: l.id }, "İlan yeniden yayına alındı.")}
                      className="glass-pill cursor-pointer px-3 py-1 font-semibold"
                    >
                      Yeniden yayınla
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => callApi("/api/pazar/ilan", { action: "removed", listingId: l.id }, "İlan kaldırıldı.")}
                    className="cursor-pointer rounded-full bg-red-600/12 px-3 py-1 font-semibold text-red-700 dark:text-red-300"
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
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold">Gelen Teklifler ({data.incomingOffers.length})</h2>
            {!data.incomingOffers.length && <p className="glass p-5 text-xs text-muted">Henüz gelen teklif yok.</p>}
            {data.incomingOffers.map((o) => (
              <div key={o.id} className="glass space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{o.buyerName}</span>
                  <span className="rounded-full bg-bg px-2.5 py-0.5 font-semibold">{o.status}</span>
                </div>
                <Link href={`/ikinci-el/${o.listingSlug}`} className="block font-semibold text-sm hover:text-accent2">{o.listingTitle}</Link>
                <p>
                  Teklif: <b className="font-mono text-base text-price">{formatPrice(o.offerPrice)}</b>{" "}
                  <span className="text-muted">(liste: {formatPrice(o.listingPrice)})</span>
                </p>
                {o.message && <p className="rounded-xl bg-bg/60 p-2 text-muted">&ldquo;{o.message}&rdquo;</p>}
                {o.status === "pending" && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/teklif", { action: "accepted", offerId: o.id }, "Teklif kabul edildi!")}
                      className="btn-primary px-4 py-1 text-xs"
                    >
                      Kabul et
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/teklif", { action: "rejected", offerId: o.id }, "Teklif reddedildi.")}
                      className="glass-pill cursor-pointer px-4 py-1 text-xs font-semibold"
                    >
                      Reddet
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold">Verdiğim Teklifler ({data.myOffers.length})</h2>
            {!data.myOffers.length && <p className="glass p-5 text-xs text-muted">Henüz teklif göndermedin.</p>}
            {data.myOffers.map((o) => (
              <div key={o.id} className="glass space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <Link href={`/ikinci-el/${o.listingSlug}`} className="font-semibold text-sm hover:text-accent2">{o.listingTitle}</Link>
                  <span className="rounded-full bg-bg px-2.5 py-0.5 font-semibold">{o.status}</span>
                </div>
                <p>
                  Teklifin: <b className="font-mono text-base text-price">{formatPrice(o.offerPrice)}</b>
                </p>
                {o.status === "accepted" && (
                  <Link href={`/ikinci-el/${o.listingSlug}`} className="btn-primary inline-flex px-4 py-1.5 text-xs">
                    Kabul edilen fiyattan satın al →
                  </Link>
                )}
                {o.status === "pending" && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => callApi("/api/pazar/teklif", { action: "cancelled", offerId: o.id }, "Teklif iptal edildi.")}
                    className="glass-pill cursor-pointer px-3 py-1 text-xs"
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
          {!data.sales.length && <p className="glass p-6 text-center text-xs text-muted">Henüz satış siparişin yok.</p>}
          {data.sales.map((o) => {
            const tr = trackingByOrder[o.id] ?? { carrier: "Yurtiçi Kargo", code: "" };
            return (
              <div key={o.id} className="glass space-y-2.5 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold">{o.orderCode} · Alıcı: {o.buyerName}</span>
                  <span className="glass-pill px-3 py-0.5 font-semibold">{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
                </div>
                <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-semibold hover:text-accent2">{o.listingTitle}</Link>
                <p>
                  Net kazancın: <b className="font-mono text-base text-drop">{formatPrice(Math.max(0, o.itemPrice - o.sellerCommission))}</b>{" "}
                  <span className="text-muted">({o.sellerCommission > 0 ? `komisyon -${formatPrice(o.sellerCommission)}` : "%0 komisyon"})</span> · Teslimat: <b>{o.deliveryMethod === "elden" ? "Elden" : "Kargo"}</b>
                </p>
                {o.shippingAddress && <p className="rounded-xl bg-bg/60 p-2.5 text-muted"><b>Adres:</b> {o.shippingAddress}</p>}
                {o.buyerNote && <p className="text-muted">Alıcı notu: {o.buyerNote}</p>}
                {o.trackingCode && <p className="font-mono text-accent2">Kargo: {o.shippingCarrier} — {o.trackingCode}</p>}

                {o.status === "awaiting_shipment" && o.deliveryMethod === "kargo" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={tr.carrier}
                      onChange={(e) => setTrackingByOrder((p) => ({ ...p, [o.id]: { ...tr, carrier: e.target.value } }))}
                      className="line-input text-xs"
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
                      className="line-input flex-1 font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "ship", orderId: o.id, carrier: tr.carrier, tracking: tr.code }, "Kargo bilgisi kaydedildi.")}
                      className="btn-primary px-4 py-1.5 text-xs"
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
          {!data.purchases.length && <p className="glass p-6 text-center text-xs text-muted">Henüz ikinci el siparişin yok.</p>}
          {data.purchases.map((o) => {
            const rv = reviewByOrder[o.id] ?? { rating: 5, comment: "" };
            return (
              <div key={o.id} className="glass space-y-2.5 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold">{o.orderCode} · Satıcı: {o.sellerName}</span>
                  <span className="glass-pill px-3 py-0.5 font-semibold">{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
                </div>
                <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-semibold hover:text-accent2">{o.listingTitle}</Link>
                <p>
                  Toplam: <b className="font-mono text-base text-price">{formatPrice(o.totalPaid)}</b>{" "}
                  <span className="text-muted">(Ürün {formatPrice(o.itemPrice)} + Güvence {formatPrice(o.buyerProtectionFee)}{o.shippingFee > 0 ? ` + Kargo ${formatPrice(o.shippingFee)}` : ""})</span>
                </p>
                {o.trackingCode && <p className="font-mono text-accent2">Takip: {o.shippingCarrier} — {o.trackingCode}</p>}

                {(o.status === "awaiting_shipment" || o.status === "shipped") && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "complete", orderId: o.id }, "Teslimat onaylandı, işlem tamamlandı!")}
                      className="btn-primary px-4 py-1.5 text-xs"
                    >
                      Sorunsuz teslim aldım ✓
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "dispute", orderId: o.id }, "İade/sorun kaydı açıldı. Satıcı hatasında güvence bedelin de %100 iade edilir.")}
                      className="glass-pill cursor-pointer px-4 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300"
                    >
                      Sorun bildir / İade talep et
                    </button>
                    {o.status === "awaiting_shipment" && (
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => callApi("/api/pazar/siparis", { action: "cancel", orderId: o.id }, "Sipariş iptal edildi.")}
                        className="glass-pill cursor-pointer px-3 py-1.5 text-xs"
                      >
                        İptal et
                      </button>
                    )}
                  </div>
                )}

                {o.status === "completed" && !o.hasReview && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                    <span className="font-semibold">Satıcıyı puanla:</span>
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setReviewByOrder((p) => ({ ...p, [o.id]: { ...rv, rating: st } }))}
                          className={`cursor-pointer text-base ${rv.rating >= st ? "text-amber-500" : "text-muted/35"}`}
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
                      className="line-input flex-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => callApi("/api/pazar/siparis", { action: "review", orderId: o.id, rating: rv.rating, comment: rv.comment }, "Değerlendirmen kaydedildi!")}
                      className="btn-primary px-4 py-1 text-xs"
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
