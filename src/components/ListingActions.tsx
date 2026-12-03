"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { calculateMangastikFees, type DeliveryMode } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

/**
 * İlan detay sayfasındaki Satın Al / Güvenli Rezervasyon ve Sistem İçi Teklif Ver aksiyonları.
 */
export function ListingActions({
  listingId,
  slug,
  price,
  acceptedOfferPrice,
  volumeCount,
  deliveryMode,
  shippingPayer,
  status,
  isLoggedIn,
  isOwner,
}: {
  listingId: number;
  slug: string;
  price: number;
  acceptedOfferPrice: number | null;
  volumeCount: number;
  deliveryMode: DeliveryMode;
  shippingPayer: "alici" | "satici";
  status: string;
  isLoggedIn: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const effectivePrice = acceptedOfferPrice ?? price;
  const [method, setMethod] = useState<"kargo" | "elden">(deliveryMode === "elden" ? "elden" : "kargo");
  const [mode, setMode] = useState<"none" | "buy" | "offer">("none");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [offerTl, setOfferTl] = useState(String(Math.max(20, Math.round((price * 0.88) / 100))));
  const [offerMsg, setOfferMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string } | null>(null);

  const fees = calculateMangastikFees(effectivePrice, volumeCount, method, shippingPayer);

  if (status !== "active") {
    return (
      <div className="rounded-2xl border border-line bg-bg/60 p-4 text-sm font-semibold text-muted">
        {status === "sold" ? "Bu ilan satıldı." : "Bu ilan şu anda başka bir alıcı için rezerve durumda."}
      </div>
    );
  }

  if (isOwner) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-bg/60 p-4 text-sm">
        <span className="text-muted">Bu senin ilanın. Teklifleri ve durumunu panelden yönetebilirsin.</span>
        <Link href="/ikinci-el/panel" className="btn-primary px-4 py-1.5 text-xs">
          İlanlarım &amp; Teklifler →
        </Link>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="space-y-3">
        <Link href={`/giris?don=${encodeURIComponent(`/ikinci-el/${slug}`)}`} className="btn-primary w-full py-3 text-sm">
          Satın almak veya teklif vermek için giriş yap →
        </Link>
        <p className="text-center text-xs text-muted">
          Ücretsiz üyelik · Satıcıya %0 komisyon · İadede %100 alıcı güvence iadesi
        </p>
      </div>
    );
  }

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await fetch("/api/pazar/siparis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        listingId,
        deliveryMethod: method,
        shippingAddress: address,
        buyerNote: note,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; orderCode?: string; error?: string };
    setBusy(false);
    if (!res.ok) {
      setFeedback({ err: data.error ?? "Sipariş oluşturulamadı." });
      return;
    }
    setFeedback({ ok: `Sipariş oluşturuldu (${data.orderCode})! Panele yönlendiriliyorsun…` });
    setTimeout(() => {
      router.push("/ikinci-el/panel");
      router.refresh();
    }, 900);
  };

  const sendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await fetch("/api/pazar/teklif", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        listingId,
        offerPriceTl: Number(offerTl.replace(",", ".")),
        message: offerMsg,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setBusy(false);
    if (!res.ok) {
      setFeedback({ err: data.error ?? "Teklif gönderilemedi." });
      return;
    }
    setFeedback({ ok: "Teklifin satıcıya iletildi! Onaylandığında İkinci El Panelinde görünecek." });
    setMode("none");
  };

  return (
    <div className="space-y-4">
      {acceptedOfferPrice && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          Kabul edilen teklifin aktif: <b>{formatPrice(acceptedOfferPrice)}</b> (liste fiyatı {formatPrice(price)} yerine)!
        </div>
      )}

      {/* Teslimat Seçimi & Şeffaf Ücret Özeti */}
      {deliveryMode === "ikisi" && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMethod("kargo")}
            className={`tab flex-1 text-xs ${method === "kargo" ? "tab-on" : ""}`}
          >
            Güvenli Kargo
          </button>
          <button
            type="button"
            onClick={() => setMethod("elden")}
            className={`tab flex-1 text-xs ${method === "elden" ? "tab-on" : ""}`}
          >
            Elden Teslim (%0 ücret)
          </button>
        </div>
      )}

      <dl className="space-y-1.5 rounded-2xl border border-line bg-bg/55 p-3.5 text-xs">
        <div className="flex justify-between">
          <dt className="text-muted">Ürün bedeli (satıcıya %100 net)</dt>
          <dd className="font-mono font-semibold">{formatPrice(fees.itemPrice)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Alıcı güvencesi {method === "elden" ? "(elden %0)" : "(%4,9 · max 49 TL)"}</dt>
          <dd className="font-mono">{formatPrice(fees.buyerProtectionFee)}</dd>
        </div>
        {method === "kargo" && (
          <div className="flex justify-between">
            <dt className="text-muted">{fees.shippingLabel}</dt>
            <dd className="font-mono">
              {shippingPayer === "satici" ? <span className="text-drop">Ücretsiz (satıcı öder)</span> : formatPrice(fees.shippingFee)}
            </dd>
          </div>
        )}
        <div className="flex justify-between border-t border-line pt-2 text-sm font-bold">
          <dt>Toplam</dt>
          <dd className="font-mono text-price">{formatPrice(fees.buyerTotal)}</dd>
        </div>
      </dl>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <button type="button" onClick={() => setMode(mode === "buy" ? "none" : "buy")} className="btn-primary py-3 text-sm">
          {method === "elden" ? "Elden teslim talep et" : "Güvenle sipariş ver"}
        </button>
        <button type="button" onClick={() => setMode(mode === "offer" ? "none" : "offer")} className="glass-pill cursor-pointer py-3 text-sm font-semibold">
          Teklif ver (Pazarlık)
        </button>
      </div>

      {feedback?.ok && (
        <p className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {feedback.ok}
        </p>
      )}
      {feedback?.err && (
        <p className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
          {feedback.err}
        </p>
      )}

      {mode === "buy" && (
        <form onSubmit={placeOrder} className="space-y-3 rounded-2xl border border-line bg-bg/75 p-4">
          <p className="text-xs font-semibold text-ink">
            {method === "elden"
              ? "Elden teslim rezervasyonu — komisyon ve kargo 0 TL"
              : "Mangastik Güvenceli Sipariş — Satıcı hatasında güvence ücreti de %100 iade"}
          </p>
          {method === "kargo" && (
            <label className="block">
              <span className="block text-xs text-muted">Teslimat adresi</span>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ad Soyad, açık adres, ilçe/il ve telefon…"
                className="mt-1 w-full rounded-xl border border-line bg-bg p-2.5 text-xs"
              />
            </label>
          )}
          <label className="block">
            <span className="block text-xs text-muted">Satıcıya not (isteğe bağlı)</span>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={method === "elden" ? "Buluşma zamanı / ilçe tercihi…" : "Kargo veya paketleme notu…"}
              className="line-input mt-1 w-full text-xs"
            />
          </label>
          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-xs disabled:opacity-50">
            {busy ? "İşleniyor…" : `Siparişi Onayla (${formatPrice(fees.buyerTotal)})`}
          </button>
        </form>
      )}

      {mode === "offer" && (
        <form onSubmit={sendOffer} className="space-y-3 rounded-2xl border border-line bg-bg/75 p-4">
          <p className="text-xs font-semibold text-ink">Sistem içi teklif gönder (özel ilan açmaya gerek yok!)</p>
          <div className="flex flex-wrap gap-1.5">
            {[0.9, 0.85, 0.8].map((r) => {
              const tl = Math.max(20, Math.round((price * r) / 100));
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setOfferTl(String(tl))}
                  className="glass-pill cursor-pointer px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                >
                  -%{Math.round((1 - r) * 100)} ({tl} TL)
                </button>
              );
            })}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="number"
              required
              min={20}
              max={Math.floor(price / 100) - 1}
              value={offerTl}
              onChange={(e) => setOfferTl(e.target.value)}
              placeholder="Teklifin (TL)"
              className="line-input font-mono text-sm"
            />
            <input
              type="text"
              maxLength={300}
              value={offerMsg}
              onChange={(e) => setOfferMsg(e.target.value)}
              placeholder="Kısa mesaj (isteğe bağlı)"
              className="line-input text-xs"
            />
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-xs disabled:opacity-50">
            {busy ? "Gönderiliyor…" : "Teklifi Gönder"}
          </button>
        </form>
      )}
    </div>
  );
}
