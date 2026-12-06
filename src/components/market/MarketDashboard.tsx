"use client";
import Link from "next/link";
import { useState } from "react";
import {
  listingAction,
  markNotificationsReadAction,
  orderAction,
  respondOfferAction,
  reviewAction,
  specialOfferAction,
} from "@/app/ikinci-el/actions";
import type { sellerListings } from "@/lib/market";
import type { userMarketDashboard } from "@/lib/market-orders";
import {
  CONDITIONS,
  DISPUTE_REASONS,
  LISTING_STATUS_LABELS,
  MARKET_LIMITS,
  OFFER_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PROMOTION_LABELS,
  type MarketCondition,
  type PromotionKind,
} from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";
import { Flash, useMarketAction } from "./useMarketAction";

type Listings = Awaited<ReturnType<typeof sellerListings>>;
type Dash = Awaited<ReturnType<typeof userMarketDashboard>>;
type Note = { id: number; text: string; href: string | null; read: boolean; createdAt: string };
export type DashTab = "ilanlar" | "teklifler" | "satislar" | "alislar" | "bildirimler";

const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) : "");
const dateTime = (s: string | null) => (s ? new Date(s).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export function MarketDashboard({ tab: initialTab, listings, data, notes, isPro }: { tab: DashTab; listings: Listings; data: Dash; notes: Note[]; isPro: boolean }) {
  const [tab, setTab] = useState<DashTab>(initialTab);
  const { pending, msg, run } = useMarketAction();
  const pendingOffers = data.incomingOffers.filter((o) => o.status === "pending").length;
  const toShip = data.sales.filter((o) => o.status === "awaiting_shipment" || o.status === "disputed").length;
  const unread = notes.filter((n) => !n.read).length;
  const go = (t: DashTab) => {
    setTab(t);
    window.history.replaceState(null, "", `?sekme=${t}`);
    if (t === "bildirimler" && unread) run(() => markNotificationsReadAction());
  };

  const TABS: [DashTab, string][] = [
    ["ilanlar", `İlanlarım (${listings.length})`],
    ["teklifler", `Teklifler${pendingOffers ? ` (${pendingOffers} yeni)` : ""}`],
    ["satislar", `Satışlarım${toShip ? ` (${toShip} bekliyor)` : ""}`],
    ["alislar", `Aldıklarım (${data.purchases.length})`],
    ["bildirimler", `Bildirimler${unread ? ` (${unread})` : ""}`],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="mag-tabs md:flex-wrap">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" onClick={() => go(k)} className={`tab text-xs sm:text-sm ${tab === k ? "tab-on" : ""}`}>{label}</button>
          ))}
        </nav>
        <Link href="/ikinci-el/sat" className="btn-primary text-xs">+ Yeni ilan ver</Link>
      </div>
      <Flash msg={msg} />

      {tab === "ilanlar" && <ListingsTab listings={listings} isPro={isPro} pending={pending} run={run} />}
      {tab === "teklifler" && <OffersTab data={data} pending={pending} run={run} />}
      {tab === "satislar" && <SalesTab data={data} pending={pending} run={run} />}
      {tab === "alislar" && <PurchasesTab data={data} pending={pending} run={run} />}
      {tab === "bildirimler" && (
        <ul className="space-y-2">
          {!notes.length && <li className="mag-panel p-6 text-center text-xs text-muted">Henüz bildirimin yok.</li>}
          {notes.map((n) => (
            <li key={n.id} className={`mag-panel flex flex-wrap items-center justify-between gap-2 p-3 text-xs ${n.read ? "opacity-70" : ""}`}>
              <span>{!n.read && <b className="mr-1 text-price">●</b>}{n.text}</span>
              <span className="flex items-center gap-3 text-muted">
                {dateTime(n.createdAt)}
                {n.href && <Link href={n.href} className="book-a font-bold">Git →</Link>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Run = ReturnType<typeof useMarketAction>["run"];

function ListingsTab({ listings, isPro, pending, run }: { listings: Listings; isPro: boolean; pending: boolean; run: Run }) {
  const [edit, setEdit] = useState<Record<number, string>>({});
  const [special, setSpecial] = useState<Record<number, string>>({});
  if (!listings.length) {
    return (
      <div className="mag-panel p-8 text-center text-sm text-muted">
        Henüz ilan oluşturmadın. <Link href="/ikinci-el/sat" className="book-a">30 saniyede ilk ilanını ver →</Link> veya <Link href="/ikinci-el/toplu" className="book-a">kitaplığından toplu ilan aç →</Link>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {listings.map((l) => {
        const promos = (l.promos ?? []) as { kind: PromotionKind; endsAt: string }[];
        const days = l.expiresAt ? Math.ceil((new Date(l.expiresAt).getTime() - Date.now()) / 86_400_000) : null;
        return (
          <div key={l.id} className={`mag-panel space-y-3 p-4 ${l.flagged ? "border-[var(--mag-cover-bg)]" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className={`mag-badge ${l.status === "active" ? "mag-badge-ok" : "mag-badge-muted"}`}>{LISTING_STATUS_LABELS[l.status] ?? l.status}</span>
                  {l.flagged && <span className="mag-badge mag-badge-new">İncelemede (şikayet)</span>}
                  {promos.map((p) => <span key={p.kind} className="mag-badge mag-badge-yl">★ {PROMOTION_LABELS[p.kind]} · {date(p.endsAt)}</span>)}
                  {l.swapOk && <span className="mag-badge mag-badge-info">Takas</span>}
                  <span className="font-semibold text-muted">{CONDITIONS[l.condition as MarketCondition]?.short} · {l.city}</span>
                </div>
                <Link href={`/ikinci-el/${l.slug}`} className="mt-1.5 block truncate font-extrabold hover:underline">{l.title}</Link>
                <p className="mt-0.5 text-xs text-muted">
                  <span className="mag-price text-lg text-price">{formatPrice(l.price)}</span>
                  {" · "}{l.views} görüntülenme · {l.favorites} favori · {l.offers} teklif
                  {l.status === "active" && days !== null && ` · ${days > 0 ? `${days} gün sonra süresi dolar` : "bugün süresi doluyor"}`}
                </p>
              </div>
              {l.status === "active" && (
                <Link href={`/ikinci-el/one-cikar/${l.id}`} className="btn-primary text-xs">★ Öne çıkar / Yenile</Link>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3 text-xs">
              {(l.status === "active" || l.status === "expired") && (
                <span className="flex items-center gap-1.5">
                  <input type="number" min={20} value={edit[l.id] ?? String(Math.round(l.price / 100))} onChange={(e) => setEdit((p) => ({ ...p, [l.id]: e.target.value }))} className="mag-input w-24 text-xs" aria-label="Yeni fiyat (TL)" />
                  <button type="button" disabled={pending} onClick={() => run(() => listingAction(l.id, "price", { priceTl: Number(edit[l.id] ?? l.price / 100) }), "Fiyat güncellendi. Düşürdüysen favorileyenlere haber verildi.")} className="glass-btn text-xs">Fiyatı kaydet</button>
                </span>
              )}
              {l.status !== "reserved" && (
                <button type="button" disabled={pending} onClick={() => run(() => listingAction(l.id, "swap", { swapOk: !l.swapOk, swapWants: l.swapWants ?? "" }), l.swapOk ? "Takas kapatıldı." : "Takasa açıldı.")} className="glass-btn text-xs">
                  {l.swapOk ? "Takası kapat" : "Takasa aç"}
                </button>
              )}
              {l.status === "active" && (
                <button type="button" disabled={pending} onClick={() => run(() => listingAction(l.id, "sold"), "İlan satıldı olarak işaretlendi.")} className="glass-btn text-xs">Satıldı işaretle</button>
              )}
              {(l.status === "sold" || l.status === "expired") && (
                <button type="button" disabled={pending} onClick={() => run(() => listingAction(l.id, "active"), `İlan ${MARKET_LIMITS.listingDays} gün için yeniden yayında.`)} className="btn-primary text-xs">Ücretsiz yeniden yayınla</button>
              )}
              {l.status !== "reserved" && (
                <button type="button" disabled={pending} onClick={() => { if (confirm("İlan kaldırılsın mı?")) run(() => listingAction(l.id, "removed"), "İlan kaldırıldı."); }} className="glass-btn glass-btn-danger text-xs">Kaldır</button>
              )}
              {l.status === "active" && l.favorites > 0 && (
                isPro ? (
                  <span className="flex items-center gap-1.5">
                    <input type="number" min={20} placeholder="Özel fiyat" value={special[l.id] ?? ""} onChange={(e) => setSpecial((p) => ({ ...p, [l.id]: e.target.value }))} className="mag-input w-24 text-xs" />
                    <button type="button" disabled={pending} onClick={() => run(() => specialOfferAction(l.id, Number(special[l.id])), (r) => `${r.sent} favorileyene özel teklif gönderildi.`)} className="glass-btn text-xs">
                      {l.favorites} favorileyene özel fiyat gönder
                    </button>
                  </span>
                ) : (
                  <Link href="/ikinci-el/cuzdan#pro" className="book-a text-xs">{l.favorites} kişi favoriledi: Pro ile özel fiyat gönder →</Link>
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function OffersTab({ data, pending, run }: { data: Dash; pending: boolean; run: Run }) {
  const [counter, setCounter] = useState<Record<number, string>>({});
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="space-y-3">
        <h2 className="font-display text-lg">Gelen teklifler</h2>
        {!data.incomingOffers.length && <p className="mag-panel p-5 text-xs text-muted">Henüz gelen teklif yok.</p>}
        {data.incomingOffers.map((o) => (
          <div key={o.id} className="mag-panel space-y-2 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold">{o.buyerName}{o.kind === "takas" && " · TAKAS"}</span>
              <span className="mag-badge mag-badge-muted">{OFFER_STATUS_LABELS[o.status] ?? o.status}</span>
            </div>
            <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-extrabold hover:underline">{o.listingTitle}</Link>
            {o.kind === "takas" ? (
              <p>Karşılığında: <b>{o.swapTitle ? <Link className="book-a" href={`/ikinci-el/${o.swapSlug}`}>{o.swapTitle}</Link> : o.swapText}</b>{o.offerPrice > 0 && <> + <b>{formatPrice(o.offerPrice)}</b> fark</>}</p>
            ) : (
              <p>Teklif: <span className="mag-price text-lg text-price">{formatPrice(o.offerPrice)}</span> <span className="text-muted">(liste {formatPrice(o.listingPrice)}{o.counterPrice ? ` · karşı teklifin ${formatPrice(o.counterPrice)}` : ""})</span></p>
            )}
            {o.message && <p className="border-l-4 border-[var(--mag-border)] bg-bg p-2.5 text-muted">&ldquo;{o.message}&rdquo;</p>}
            {o.status === "pending" && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button type="button" disabled={pending} onClick={() => run(() => respondOfferAction(o.id, "accepted"), "Teklif kabul edildi! Alıcıya bildirildi.")} className="btn-primary text-xs">Kabul et</button>
                <button type="button" disabled={pending} onClick={() => run(() => respondOfferAction(o.id, "rejected"), "Teklif reddedildi.")} className="glass-btn text-xs">Reddet</button>
                {o.kind === "fiyat" && (
                  <span className="flex items-center gap-1.5">
                    <input type="number" placeholder="Karşı teklif TL" value={counter[o.id] ?? ""} onChange={(e) => setCounter((p) => ({ ...p, [o.id]: e.target.value }))} className="mag-input w-28 text-xs" />
                    <button type="button" disabled={pending || !counter[o.id]} onClick={() => run(() => respondOfferAction(o.id, "counter", { counterTl: Number(counter[o.id]) }), "Karşı teklif gönderildi.")} className="glass-btn text-xs">Karşı teklif ver</button>
                  </span>
                )}
                {o.expiresAt && <span className="text-muted">Son: {dateTime(o.expiresAt)}</span>}
              </div>
            )}
          </div>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-lg">Verdiğim teklifler</h2>
        {!data.myOffers.length && <p className="mag-panel p-5 text-xs text-muted">Henüz teklif göndermedin.</p>}
        {data.myOffers.map((o) => (
          <div key={o.id} className="mag-panel space-y-2 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <Link href={`/ikinci-el/${o.listingSlug}`} className="text-sm font-extrabold hover:underline">{o.listingTitle}</Link>
              <span className="mag-badge mag-badge-muted">{o.kind === "ozel" ? "Satıcıdan özel fiyat" : OFFER_STATUS_LABELS[o.status] ?? o.status}</span>
            </div>
            <p>{o.kind === "takas" ? "Takas teklifi" : "Teklifin"}: <span className="mag-price text-lg text-price">{formatPrice(o.offerPrice)}</span>{o.sellerReply && <span className="text-muted"> · Satıcı: “{o.sellerReply}”</span>}</p>
            {o.status === "countered" && o.counterPrice && (
              <div className="flex flex-wrap items-center gap-2 border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] p-2.5 text-[var(--mag-yl-ink)]">
                <b>Satıcının karşı teklifi: {formatPrice(o.counterPrice)}</b>
                <button type="button" disabled={pending} onClick={() => run(() => respondOfferAction(o.id, "accept_counter"), "Karşı teklifi kabul ettin! Şimdi bu fiyattan satın alabilirsin.")} className="btn-primary text-xs">Kabul et</button>
                <button type="button" disabled={pending} onClick={() => run(() => respondOfferAction(o.id, "reject_counter"), "Karşı teklif reddedildi.")} className="glass-btn text-xs">Reddet</button>
              </div>
            )}
            {o.status === "accepted" && o.kind !== "takas" && (
              <Link href={`/ikinci-el/${o.listingSlug}`} className="btn-primary inline-flex text-xs">Bu fiyattan satın al →{o.expiresAt ? ` (${dateTime(o.expiresAt)}'e kadar)` : ""}</Link>
            )}
            {o.status === "accepted" && o.kind === "takas" && <Link href="/ikinci-el/mesajlar" className="book-a font-bold">Takası mesajlardan planla →</Link>}
            {(o.status === "pending" || o.status === "countered") && (
              <button type="button" disabled={pending} onClick={() => run(() => respondOfferAction(o.id, "cancelled"), "Teklif geri çekildi.")} className="glass-btn text-xs">Geri çek</button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

function SalesTab({ data, pending, run }: { data: Dash; pending: boolean; run: Run }) {
  const [track, setTrack] = useState<Record<number, { carrier: string; code: string }>>({});
  const [resp, setResp] = useState<Record<number, string>>({});
  return (
    <div className="space-y-3">
      {!data.sales.length && <p className="mag-panel p-6 text-center text-xs text-muted">Henüz satış siparişin yok.</p>}
      {data.sales.map((o) => {
        const tr = track[o.id] ?? { carrier: "Yurtiçi Kargo", code: "" };
        const net = Math.max(0, o.itemPrice - o.bundleDiscount - o.sellerCommission);
        return (
          <div key={o.id} className="mag-panel space-y-2.5 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold">{o.orderCode} · Alıcı: {o.buyerName}</span>
              <span className="mag-badge mag-badge-info">{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
            </div>
            <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-extrabold hover:underline">{o.listingTitle}{o.extraCount ? ` + ${o.extraCount} ilan (paket)` : ""}</Link>
            <p>
              Net kazancın: <span className="mag-price text-lg text-drop">{formatPrice(net)}</span>{" "}
              <span className="text-muted">({o.sellerCommission > 0 ? `komisyon -${formatPrice(o.sellerCommission)}` : "%0 komisyon"}{o.bundleDiscount ? ` · paket indirimi -${formatPrice(o.bundleDiscount)}` : ""})</span> · {o.deliveryMethod === "elden" ? "Elden" : "Kargo"} · {date(o.createdAt)}
            </p>
            {o.shippingAddress && <p className="border-2 border-line bg-bg p-2.5 text-muted"><b>Adres:</b> {o.shippingAddress}</p>}
            {o.buyerNote && <p className="text-muted">Alıcı notu: {o.buyerNote}</p>}
            {o.trackingCode && <p className="font-mono font-bold text-accent2">Kargo: {o.shippingCarrier} — {o.trackingCode}</p>}
            {o.closeNote && <p className="text-muted">{o.closeNote}</p>}
            {o.status === "awaiting_shipment" && o.deliveryMethod === "kargo" && (
              <>
                <p className="font-bold text-price">{MARKET_LIMITS.shipDeadlineDays} gün içinde kargolanmazsa sipariş otomatik iptal olur.</p>
                <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <select value={tr.carrier} onChange={(e) => setTrack((p) => ({ ...p, [o.id]: { ...tr, carrier: e.target.value } }))} className="mag-select w-full sm:w-auto">
                    {["Yurtiçi Kargo", "Aras Kargo", "PTT Kargo", "MNG / DHL eCommerce", "Sürat Kargo", "Kolay Gelsin", "HepsiJet", "Trendyol Express"].map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <input type="text" value={tr.code} onChange={(e) => setTrack((p) => ({ ...p, [o.id]: { ...tr, code: e.target.value } }))} placeholder="Kargo takip numarası" className="mag-input w-full font-mono sm:flex-1" />
                  <button type="button" disabled={pending} onClick={() => run(() => orderAction(o.id, "ship", { carrier: tr.carrier, tracking: tr.code }), "Kargo bilgisi kaydedildi, alıcıya bildirildi.")} className="btn-primary text-xs">Kargoya verdim</button>
                </div>
              </>
            )}
            {o.status === "disputed" && (
              <div className="space-y-2 border-2 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] p-3 text-[var(--mag-pk-ink)]">
                <p className="font-extrabold">Alıcı sorun bildirdi: {DISPUTE_REASONS[o.disputeReason as keyof typeof DISPUTE_REASONS] ?? o.disputeReason}</p>
                {o.disputeDetails && <p>{o.disputeDetails}</p>}
                {o.disputePhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2">{o.disputePhotos.map((p) => <a key={p} href={p} target="_blank" rel="noopener noreferrer" className="book-a">Fotoğraf</a>)}</div>
                )}
                {o.sellerResponse ? (
                  <p><b>Yanıtın:</b> {o.sellerResponse}</p>
                ) : (
                  <>
                    <textarea rows={2} value={resp[o.id] ?? ""} onChange={(e) => setResp((p) => ({ ...p, [o.id]: e.target.value }))} placeholder="Durumu açıkla: paketleme, gönderim, kondisyon…" className="mag-input w-full" />
                    <button type="button" disabled={pending} onClick={() => run(() => orderAction(o.id, "respond", { response: resp[o.id] }), "Yanıtın kaydedildi; ekibimiz inceleyecek.")} className="btn-primary text-xs">Yanıtı gönder</button>
                  </>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {o.threadId && <Link href={`/ikinci-el/mesajlar/${o.threadId}`} className="glass-btn text-xs">Mesajlar</Link>}
              {o.status === "awaiting_shipment" && (
                <button type="button" disabled={pending} onClick={() => { if (confirm("Sipariş iptal edilsin mi? İptaller satıcı puanını etkiler.")) run(() => orderAction(o.id, "cancel"), "Sipariş iptal edildi."); }} className="glass-btn text-xs">İptal et</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PurchasesTab({ data, pending, run }: { data: Dash; pending: boolean; run: Run }) {
  const [review, setReview] = useState<Record<number, { rating: number; comment: string }>>({});
  const [dispute, setDispute] = useState<Record<number, { reason: string; details: string; photos: string[]; open: boolean }>>({});
  const [uploading, setUploading] = useState(false);

  const upload = async (orderId: number, files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    for (const f of Array.from(files).slice(0, 5)) {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch("/api/pazar/foto", { method: "POST", body: fd }).then((r) => r.json()).catch(() => null) as { url?: string } | null;
      if (res?.url) setDispute((p) => { const d = p[orderId]; return { ...p, [orderId]: { ...d, photos: [...d.photos, res.url!].slice(0, 5) } }; });
    }
    setUploading(false);
  };

  return (
    <div className="space-y-3">
      {!data.purchases.length && <p className="mag-panel p-6 text-center text-xs text-muted">Henüz ikinci el siparişin yok. <Link href="/ikinci-el" className="book-a">Pazara göz at →</Link></p>}
      {data.purchases.map((o) => {
        const rv = review[o.id] ?? { rating: 5, comment: "" };
        const dp = dispute[o.id] ?? { reason: "farkli", details: "", photos: [], open: false };
        const canComplete = o.status === "shipped" || (o.status === "awaiting_shipment" && o.deliveryMethod === "elden");
        const autoAt = o.shippedAt ? new Date(new Date(o.shippedAt).getTime() + MARKET_LIMITS.autoCompleteDays * 86_400_000).toISOString() : null;
        return (
          <div key={o.id} className="mag-panel space-y-2.5 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold">{o.orderCode} · Satıcı: {o.sellerName}</span>
              <span className="mag-badge mag-badge-info">{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
            </div>
            <Link href={`/ikinci-el/${o.listingSlug}`} className="block text-sm font-extrabold hover:underline">{o.listingTitle}{o.extraCount ? ` + ${o.extraCount} ilan (paket)` : ""}</Link>
            <p>
              Toplam: <span className="mag-price text-lg text-price">{formatPrice(o.totalPaid)}</span>{" "}
              <span className="text-muted">(Ürün {formatPrice(o.itemPrice - o.bundleDiscount)} + Güvence {formatPrice(o.buyerProtectionFee - o.couponDiscount)}{o.shippingFee > 0 ? ` + Kargo ${formatPrice(o.shippingFee)}` : ""})</span>
            </p>
            {o.trackingCode && <p className="font-mono font-bold text-accent2">Takip: {o.shippingCarrier} — {o.trackingCode}</p>}
            {o.status === "shipped" && autoAt && <p className="text-muted">Sorun bildirmezsen {date(autoAt)} tarihinde otomatik onaylanır.</p>}
            {o.closeNote && <p className="text-muted">{o.closeNote}</p>}
            {o.status === "disputed" && <p className="font-bold text-price">Sorun kaydın incelemede.{o.sellerResponse ? ` Satıcı yanıtı: “${o.sellerResponse}”` : ""}</p>}

            {(o.status === "awaiting_shipment" || o.status === "shipped") && (
              <div className="flex flex-wrap gap-2 pt-1">
                {canComplete && <button type="button" disabled={pending} onClick={() => run(() => orderAction(o.id, "complete"), "Teslimat onaylandı, işlem tamamlandı!")} className="btn-primary text-xs">Sorunsuz teslim aldım ✓</button>}
                <button type="button" onClick={() => setDispute((p) => ({ ...p, [o.id]: { ...dp, open: !dp.open } }))} className="glass-btn glass-btn-danger text-xs">Sorun bildir / İade talep et</button>
                {o.status === "awaiting_shipment" && <button type="button" disabled={pending} onClick={() => run(() => orderAction(o.id, "cancel"), "Sipariş iptal edildi.")} className="glass-btn text-xs">İptal et</button>}
                {o.threadId && <Link href={`/ikinci-el/mesajlar/${o.threadId}`} className="glass-btn text-xs">Mesajlar</Link>}
              </div>
            )}
            {dp.open && (
              <form
                onSubmit={(e) => { e.preventDefault(); run(() => orderAction(o.id, "dispute", { reason: dp.reason, details: dp.details, photos: dp.photos }), "Sorun kaydın açıldı. Satıcı hatasında güvence bedelin dahil %100 iade edilir."); }}
                className="space-y-2 border-2 border-line bg-bg p-3"
              >
                <select value={dp.reason} onChange={(e) => setDispute((p) => ({ ...p, [o.id]: { ...dp, reason: e.target.value } }))} className="mag-select w-full">
                  {Object.entries(DISPUTE_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <textarea required minLength={15} rows={3} value={dp.details} onChange={(e) => setDispute((p) => ({ ...p, [o.id]: { ...dp, details: e.target.value } }))} placeholder="Ne oldu? Ayrıntılı anlat (en az 15 karakter)." className="mag-input w-full" />
                <label className="block text-muted">
                  Kanıt fotoğrafları ({dp.photos.length}/5): <input type="file" accept="image/*" multiple disabled={uploading || dp.photos.length >= 5} onChange={(e) => upload(o.id, e.target.files)} className="text-xs" />
                </label>
                <button type="submit" disabled={pending || uploading} className="btn-primary text-xs">Sorun kaydını gönder</button>
              </form>
            )}

            {o.status === "completed" && !o.hasReview && (
              <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
                <span className="font-extrabold">Satıcıyı puanla:</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((st) => (
                    <button key={st} type="button" aria-label={`${st} yıldız`} onClick={() => setReview((p) => ({ ...p, [o.id]: { ...rv, rating: st } }))} className={`min-h-9 min-w-8 cursor-pointer text-lg ${rv.rating >= st ? "text-[var(--mag-cover-bg)] dark:text-[var(--mag-yellow)]" : "text-muted/35"}`}>★</button>
                  ))}
                </div>
                <input type="text" value={rv.comment} onChange={(e) => setReview((p) => ({ ...p, [o.id]: { ...rv, comment: e.target.value } }))} placeholder="Paketleme ve kondisyon nasıldı?" className="mag-input w-full sm:flex-1" />
                <button type="button" disabled={pending} onClick={() => run(() => reviewAction(o.id, rv.rating, rv.comment), "Değerlendirmen kaydedildi!")} className="btn-primary text-xs">Gönder</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
