"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createOfferAction, createOrderAction, openThreadAction } from "@/app/ikinci-el/actions";
import { bundleDiscountKurus, bundleShipping, calculateMangastikFees, type DeliveryMode } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";
import { Flash, useMarketAction } from "./useMarketAction";

export type BundleOption = { id: number; title: string; price: number; volumeCount: number; deliveryMode: string; shippingPayer: "alici" | "satici" };

/** İlan sayfası satın alma kutusu: güvenceli sipariş (paket + kupon), fiyat/takas teklifi ve satıcıya mesaj. */
export function ListingBuyBox(props: {
  listingId: number;
  slug: string;
  price: number;
  acceptedOffer: { offerPrice: number; expiresAt: string | null } | null;
  volumeCount: number;
  deliveryMode: DeliveryMode;
  shippingPayer: "alici" | "satici";
  status: string;
  isLoggedIn: boolean;
  isOwner: boolean;
  onVacation: boolean;
  vacationNote: string | null;
  swapOk: boolean;
  swapWants: string | null;
  bundle: { min: number; pct: number; options: BundleOption[] };
  mySwapListings: { id: number; title: string }[];
}) {
  const router = useRouter();
  const { pending, msg, run } = useMarketAction();
  const effectivePrice = props.acceptedOffer?.offerPrice ?? props.price;
  const [method, setMethod] = useState<"kargo" | "elden">(props.deliveryMode === "elden" ? "elden" : "kargo");
  const [mode, setMode] = useState<"none" | "buy" | "offer" | "swap">("none");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [coupon, setCoupon] = useState("");
  const [extras, setExtras] = useState<number[]>([]);
  const [offerTl, setOfferTl] = useState(String(Math.max(20, Math.round((props.price * 0.88) / 100))));
  const [offerMsg, setOfferMsg] = useState("");
  const [swapListingId, setSwapListingId] = useState<number | "">("");
  const [swapText, setSwapText] = useState("");
  const [swapCash, setSwapCash] = useState("0");

  const chosen = props.bundle.options.filter((o) => extras.includes(o.id) && (method === "kargo" ? o.deliveryMode !== "elden" : o.deliveryMode !== "kargo"));
  const itemsTotal = effectivePrice + chosen.reduce((a, o) => a + o.price, 0);
  const bundleDiscount = bundleDiscountKurus(itemsTotal, 1 + chosen.length, props.bundle.min, props.bundle.pct);
  const ship = bundleShipping([props, ...chosen]);
  const fees = useMemo(() => calculateMangastikFees(itemsTotal - bundleDiscount, ship.volumes, method, ship.payer), [itemsTotal, bundleDiscount, ship.volumes, method, ship.payer]);

  if (props.status !== "active") {
    return (
      <div className="rounded-2xl border border-[var(--glass-border)] bg-bg p-4 text-sm font-bold text-muted">
        {props.status === "sold" ? "Bu ilan satıldı." : props.status === "expired" ? "Bu ilanın yayın süresi doldu." : "Bu ilan şu anda başka bir alıcı için rezerve."}
        <Link href="/ikinci-el/takip" className="book-a mt-2 block text-xs">Benzerleri gelince haber almak için arama alarmı kur</Link>
      </div>
    );
  }
  if (props.isOwner) {
    return (
      <div className="space-y-3 rounded-2xl border border-[var(--glass-border)] bg-bg p-4 text-sm">
        <p className="text-muted">Bu senin ilanın.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/ikinci-el/one-cikar/${props.listingId}`} className="btn-primary text-xs">Öne çıkar</Link>
          <Link href="/ikinci-el/panel" className="glass-btn text-xs">İlanlarım &amp; teklifler</Link>
        </div>
      </div>
    );
  }
  if (!props.isLoggedIn) {
    return (
      <div className="space-y-3">
        <Link href={`/giris?don=${encodeURIComponent(`/ikinci-el/${props.slug}`)}`} className="btn-primary w-full text-sm">
          Satın almak, teklif vermek veya mesaj atmak için giriş yap
        </Link>
        <p className="text-center text-xs text-muted">Ücretsiz üyelik · Şeffaf tavanlı ücret · İadede %100 alıcı güvence iadesi</p>
      </div>
    );
  }
  if (props.onVacation) {
    return (
      <div className="space-y-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-yl-bg)] p-4 text-sm text-[var(--mag-yl-ink)]">
        <p className="font-extrabold">Satıcı şu an tatilde</p>
        {props.vacationNote && <p className="text-xs">{props.vacationNote}</p>}
        <p className="text-xs">Döndüğünde sipariş ve teklif alabilecek. İlanı favoriye ekleyerek haberdar olabilirsin.</p>
      </div>
    );
  }

  const placeOrder = (e: React.FormEvent) => {
    e.preventDefault();
    run(
      () => createOrderAction({ listingId: props.listingId, deliveryMethod: method, shippingAddress: address, buyerNote: note, extraListingIds: chosen.map((c) => c.id), couponCode: coupon }),
      (r) => `Sipariş oluşturuldu (${r.orderCode})! Panele yönlendiriliyorsun…`,
      () => setTimeout(() => router.push("/ikinci-el/panel?sekme=alislar"), 800),
    );
  };
  const sendOffer = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => createOfferAction({ listingId: props.listingId, kind: "fiyat", offerPriceTl: Number(offerTl.replace(",", ".")), message: offerMsg }),
      "Teklifin satıcıya iletildi. Satıcı kabul eder, reddeder veya karşı teklif verirse bildirim alacaksın.", () => setMode("none"));
  };
  const sendSwap = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => createOfferAction({ listingId: props.listingId, kind: "takas", offerPriceTl: Number(swapCash.replace(",", ".")) || 0, swapListingId: swapListingId || null, swapText, message: offerMsg }),
      "Takas teklifin iletildi!", () => setMode("none"));
  };

  return (
    <div className="space-y-4">
      {props.acceptedOffer && (
        <div className="rounded-xl bg-[var(--mag-gn-bg)] px-3.5 py-2.5 text-xs font-bold text-[var(--mag-gn-ink)]">
          Sana özel kabul edilmiş fiyat: <b>{formatPrice(props.acceptedOffer.offerPrice)}</b> (liste {formatPrice(props.price)})
          {props.acceptedOffer.expiresAt && <> · {new Date(props.acceptedOffer.expiresAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })} tarihine kadar</>}
        </div>
      )}

      {props.deliveryMode === "ikisi" && (
        <div className="flex gap-2">
          <button type="button" onClick={() => setMethod("kargo")} className={`tab flex-1 text-xs ${method === "kargo" ? "tab-on" : ""}`}>Güvenli Kargo</button>
          <button type="button" onClick={() => setMethod("elden")} className={`tab flex-1 text-xs ${method === "elden" ? "tab-on" : ""}`}>Elden Teslim (%0)</button>
        </div>
      )}

      <dl className="space-y-1.5 rounded-2xl border border-[var(--glass-border)] bg-bg p-3.5 text-xs">
        <div className="flex justify-between"><dt className="text-muted">Ürün bedeli{chosen.length ? ` (${1 + chosen.length} ilan)` : ""}</dt><dd className="font-bold">{formatPrice(itemsTotal)}</dd></div>
        {bundleDiscount > 0 && <div className="flex justify-between text-drop"><dt>Paket indirimi (%{props.bundle.pct})</dt><dd className="font-bold">-{formatPrice(bundleDiscount)}</dd></div>}
        <div className="flex justify-between">
          <dt className="text-muted">Alıcı güvencesi {method === "elden" ? "(elden %0)" : "(%4,9 + 4,90 · tavan 79 TL)"}</dt>
          <dd className="font-bold">{formatPrice(fees.buyerProtectionFee)}</dd>
        </div>
        {method === "kargo" && (
          <div className="flex justify-between">
            <dt className="text-muted">{fees.shippingLabel}</dt>
            <dd className="font-bold">{props.shippingPayer === "satici" ? <span className="text-drop">Ücretsiz (satıcı öder)</span> : formatPrice(fees.shippingFee)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-[var(--glass-border)] pt-2 text-sm font-extrabold">
          <dt>Toplam</dt>
          <dd className="mag-price text-lg text-price">{formatPrice(fees.buyerTotal)}</dd>
        </div>
      </dl>

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => setMode(mode === "buy" ? "none" : "buy")} className="btn-primary col-span-2 text-sm">
          {method === "elden" ? "Elden teslim talep et" : "Güvenle satın al"}
        </button>
        <button type="button" onClick={() => setMode(mode === "offer" ? "none" : "offer")} className="glass-btn text-xs">Teklif ver</button>
        {props.swapOk ? (
          <button type="button" onClick={() => setMode(mode === "swap" ? "none" : "swap")} className="glass-btn text-xs">Takas teklif et</button>
        ) : (
          <button type="button" disabled={pending} onClick={() => run(() => openThreadAction(props.listingId), undefined, (r) => router.push(`/ikinci-el/mesajlar/${r.threadId}`))} className="glass-btn text-xs">Satıcıya sor</button>
        )}
        {props.swapOk && (
          <button type="button" disabled={pending} onClick={() => run(() => openThreadAction(props.listingId), undefined, (r) => router.push(`/ikinci-el/mesajlar/${r.threadId}`))} className="glass-btn col-span-2 text-xs">Satıcıya mesaj gönder</button>
        )}
      </div>

      <Flash msg={msg} />

      {mode === "buy" && (
        <form onSubmit={placeOrder} className="space-y-3 rounded-2xl border border-[var(--glass-border)] bg-bg p-4">
          <p className="text-xs font-extrabold text-ink">
            {method === "elden" ? "Elden teslim rezervasyonu: komisyon ve kargo 0 TL" : "Mangastik Güvenceli Sipariş: satıcı hatasında güvence ücreti de %100 iade"}
          </p>
          {props.bundle.options.length > 0 && (
            <fieldset className="space-y-1.5">
              <legend className="mb-1 text-xs font-bold text-muted">
                Aynı satıcıdan tek kargoda ekle{props.bundle.pct > 0 && props.bundle.min >= 2 ? ` (${props.bundle.min}+ ilanda %${props.bundle.pct} indirim)` : ""}
              </legend>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {props.bundle.options.map((o) => {
                  const disabled = method === "kargo" ? o.deliveryMode === "elden" : o.deliveryMode === "kargo";
                  return (
                    <label key={o.id} className={`flex cursor-pointer items-center justify-between gap-2 text-xs ${disabled ? "opacity-40" : ""}`}>
                      <span className="flex items-center gap-2">
                        <input type="checkbox" disabled={disabled} checked={extras.includes(o.id)} onChange={(e) => setExtras((p) => (e.target.checked ? [...p, o.id] : p.filter((x) => x !== o.id)))} />
                        <span className="line-clamp-1">{o.title}</span>
                      </span>
                      <b>{formatPrice(o.price)}</b>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          {method === "kargo" && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">Teslimat adresi</span>
              <textarea required rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Ad Soyad, açık adres, ilçe/il ve telefon…" className="mag-input w-full" />
              <span className="mt-1 block text-[11px] text-muted">Adresin yalnızca bu siparişin satıcısıyla, gönderim için paylaşılır.</span>
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted">Satıcıya not (isteğe bağlı)</span>
            <input type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={method === "elden" ? "Buluşma zamanı / ilçe tercihi…" : "Kargo veya paketleme notu…"} className="mag-input w-full" />
          </label>
          {method === "kargo" && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">Kupon kodu (isteğe bağlı)</span>
              <input type="text" maxLength={32} value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="ILKALISVERIS" className="mag-input w-full font-mono" />
            </label>
          )}
          <button type="submit" disabled={pending} className="btn-primary w-full text-xs disabled:opacity-50">
            {pending ? "İşleniyor…" : `Siparişi onayla (${formatPrice(fees.buyerTotal)})`}
          </button>
        </form>
      )}

      {mode === "offer" && (
        <form onSubmit={sendOffer} className="space-y-3 rounded-2xl border border-[var(--glass-border)] bg-bg p-4">
          <p className="text-xs font-extrabold text-ink">Fiyat teklifi (satıcı karşı teklif verebilir)</p>
          <div className="flex flex-wrap gap-1.5">
            {[0.9, 0.85, 0.8].map((r) => {
              const tl = Math.max(20, Math.round((props.price * r) / 100));
              return <button key={r} type="button" onClick={() => setOfferTl(String(tl))} className="glass-btn min-h-9 px-2.5 text-xs">-%{Math.round((1 - r) * 100)} ({tl} TL)</button>;
            })}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input type="number" required min={20} max={Math.floor(props.price / 100) - 1} value={offerTl} onChange={(e) => setOfferTl(e.target.value)} placeholder="Teklifin (TL)" className="mag-input w-full" />
            <input type="text" maxLength={300} value={offerMsg} onChange={(e) => setOfferMsg(e.target.value)} placeholder="Kısa mesaj (isteğe bağlı)" className="mag-input w-full" />
          </div>
          <button type="submit" disabled={pending} className="btn-primary w-full text-xs disabled:opacity-50">{pending ? "Gönderiliyor…" : "Teklifi gönder"}</button>
        </form>
      )}

      {mode === "swap" && (
        <form onSubmit={sendSwap} className="space-y-3 rounded-2xl border border-[var(--glass-border)] bg-bg p-4">
          <p className="text-xs font-extrabold text-ink">Takas teklifi</p>
          {props.swapWants && <p className="text-xs text-muted">Satıcının aradıkları: <b>{props.swapWants}</b></p>}
          {props.mySwapListings.length > 0 && (
            <select value={swapListingId} onChange={(e) => setSwapListingId(e.target.value ? Number(e.target.value) : "")} className="mag-select w-full">
              <option value="">Yayındaki ilanlarımdan seç (isteğe bağlı)</option>
              {props.mySwapListings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
          )}
          <input type="text" maxLength={300} value={swapText} onChange={(e) => setSwapText(e.target.value)} placeholder="Karşılığında vereceğin manga(lar): ör. Berserk 1-3, çok iyi kondisyon" className="mag-input w-full" />
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted">Üstüne eklenecek fark (TL, isteğe bağlı)</span>
            <input type="number" min={0} value={swapCash} onChange={(e) => setSwapCash(e.target.value)} className="mag-input w-full" />
          </label>
          <button type="submit" disabled={pending} className="btn-primary w-full text-xs disabled:opacity-50">{pending ? "Gönderiliyor…" : "Takas teklifini gönder"}</button>
        </form>
      )}
    </div>
  );
}
