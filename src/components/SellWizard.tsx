"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateMangastikFees,
  compareCompetitors,
  CONDITIONS,
  CONDITION_TAGS,
  DELIVERY_MODES,
  generateListingCopy,
  suggestFairUsedPrice,
  TURKEY_CITIES,
  type DeliveryMode,
  type MarketCondition,
} from "@/lib/market-shared";
import { formatPrice, volumeShort } from "@/lib/text";

type SeriesOption = {
  id: number;
  slug: string;
  title: string;
  author: string | null;
  publisher: string;
  coverUrl: string | null;
  minRetailPrice: number | null;
  volumeCount: number;
};

type VolumeOption = {
  id: number;
  number: number;
  label: string | null;
  isbn: string | null;
  retailPrice: number | null;
  coverUrl: string | null;
};

export type ShelfQuickPick = {
  seriesId: number;
  title: string;
  author: string | null;
  publisher: string;
  ownedCount: number;
  ownedNumbers: number[];
  minRetailPrice: number | null;
  coverUrl: string | null;
};

/**
 * 30 Saniyede İkinci El Manga Satış Sihirbazı (/ikinci-el/sat).
 * - Katalog arama, ISBN okuma veya kullanıcının kendi kitaplığından tek tıkla seçim
 * - Otomatik SEO başlık ve dürüst açıklama üretimi
 * - Sıfır piyasa fiyatı rehberi + canlı %0 satıcı kazanç & rakip karşılaştırması
 */
export function SellWizard({
  shelfPicks,
  initialSeries,
  initialVolumes,
}: {
  shelfPicks: ShelfQuickPick[];
  initialSeries: SeriesOption | null;
  initialVolumes: VolumeOption[];
}) {
  const router = useRouter();
  const [entryTab, setEntryTab] = useState<"katalog" | "isbn" | "kitapligim">(initialSeries ? "katalog" : shelfPicks.length ? "kitapligim" : "katalog");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SeriesOption[]>([]);
  const [searching, setSearching] = useState(false);

  const [isbn, setIsbn] = useState("");
  const [isbnMsg, setIsbnMsg] = useState<string | null>(null);

  const [series, setSeries] = useState<SeriesOption | null>(initialSeries);
  const [volumes, setVolumes] = useState<VolumeOption[]>(initialVolumes);
  const [isSet, setIsSet] = useState(false);
  const [volumeId, setVolumeId] = useState<number | null>(initialVolumes[0]?.id ?? null);
  const [volumeSpec, setVolumeSpec] = useState(initialVolumes[0] ? volumeShort(initialVolumes[0].number, initialVolumes[0].label) : "1. Cilt");
  const [volumeCount, setVolumeCount] = useState(1);

  const [condition, setCondition] = useState<MarketCondition>("cok_iyi");
  const [tags, setTags] = useState<string[]>(["Sırtında kırılma yok", "Sigarasız ortam"]);
  const [city, setCity] = useState<string>("İstanbul");
  const [district, setDistrict] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("ikisi");
  const [shippingPayer, setShippingPayer] = useState<"alici" | "satici">("alici");

  const [priceTl, setPriceTl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [manualCopy, setManualCopy] = useState(false);

  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Katalog canlı araması
  useEffect(() => {
    const t = setTimeout(() => {
      setSearching(true);
      fetch(`/api/pazar/katalog?q=${encodeURIComponent(query)}`)
        .then((r) => (r.ok ? r.json() : { series: [] }))
        .then((d: { series: SeriesOption[] }) => {
          setResults(d.series ?? []);
          setSearching(false);
        })
        .catch(() => setSearching(false));
    }, 180);
    return () => clearTimeout(t);
  }, [query]);

  const selectSeries = useCallback(async (s: SeriesOption, presetSpec?: { isSet: boolean; spec: string; count: number }) => {
    setSeries(s);
    setError(null);
    const res = await fetch(`/api/pazar/katalog?seriesId=${s.id}`).then((r) => (r.ok ? r.json() : { volumes: [] })) as { volumes: VolumeOption[] };
    const vols = res.volumes ?? [];
    setVolumes(vols);
    if (presetSpec) {
      setIsSet(presetSpec.isSet);
      setVolumeSpec(presetSpec.spec);
      setVolumeCount(presetSpec.count);
      setVolumeId(presetSpec.isSet ? null : vols[0]?.id ?? null);
    } else if (vols.length > 0) {
      setIsSet(false);
      setVolumeId(vols[0].id);
      setVolumeSpec(volumeShort(vols[0].number, vols[0].label));
      setVolumeCount(1);
    } else {
      setIsSet(false);
      setVolumeId(null);
      setVolumeSpec("1. Cilt");
      setVolumeCount(1);
    }
    setManualCopy(false);
  }, []);

  const lookupIsbn = async () => {
    setIsbnMsg(null);
    const clean = isbn.replace(/[^0-9Xx]/g, "");
    if (clean.length < 10) {
      setIsbnMsg("Geçerli 10 veya 13 haneli ISBN gir (ör: 978605...).");
      return;
    }
    const res = (await fetch(`/api/pazar/katalog?isbn=${encodeURIComponent(clean)}`).then((r) => r.json())) as {
      match: {
        seriesId: number; seriesTitle: string; author: string | null; publisher: string;
        volumeId: number; number: number; label: string | null; retailPrice: number | null; coverUrl: string | null;
      } | null;
    };
    if (!res.match) {
      setIsbnMsg("Bu ISBN katalogda bulunamadı; yukarıdan seri adıyla arayabilirsin.");
      return;
    }
    const m = res.match;
    setSeries({
      id: m.seriesId, slug: "", title: m.seriesTitle, author: m.author, publisher: m.publisher,
      coverUrl: m.coverUrl, minRetailPrice: m.retailPrice, volumeCount: 1,
    });
    const volsRes = (await fetch(`/api/pazar/katalog?seriesId=${m.seriesId}`).then((r) => r.json())) as { volumes: VolumeOption[] };
    setVolumes(volsRes.volumes ?? []);
    setIsSet(false);
    setVolumeId(m.volumeId);
    setVolumeSpec(volumeShort(m.number, m.label));
    setVolumeCount(1);
    setManualCopy(false);
    setIsbnMsg(`Bulundu: ${m.seriesTitle} — ${volumeShort(m.number, m.label)}`);
  };

  // Seçili cildin/serinin güncel en ucuz sıfır fiyatı
  const activeRetailPrice = useMemo(() => {
    if (!isSet && volumeId) {
      const v = volumes.find((x) => x.id === volumeId);
      if (v?.retailPrice) return v.retailPrice;
    }
    return series?.minRetailPrice ?? null;
  }, [isSet, volumeId, volumes, series]);

  const fairGuide = useMemo(
    () => suggestFairUsedPrice(activeRetailPrice, condition, isSet ? volumeCount : 1),
    [activeRetailPrice, condition, isSet, volumeCount],
  );

  // Otomatik başlık & açıklama üretimi
  const regenerateCopy = useCallback(() => {
    if (!series) return;
    const gen = generateListingCopy({
      seriesTitle: series.title,
      publisher: series.publisher,
      author: series.author,
      isSet,
      volumeSpec,
      condition,
      conditionTags: tags,
      city,
      deliveryMode,
      shippingPayer,
    });
    setTitle(gen.title);
    setDescription(gen.description);
    setManualCopy(false);
  }, [series, isSet, volumeSpec, condition, tags, city, deliveryMode, shippingPayer]);

  useEffect(() => {
    if (!manualCopy && series) regenerateCopy();
  }, [manualCopy, series, regenerateCopy]);

  const toggleTag = (t: string) => {
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 5 - photos.length);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    setError(null);
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/pazar/foto", { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (res.ok && data.url) {
        setPhotos((prev) => [...prev, data.url!].slice(0, 5));
      } else {
        setError(data.error ?? "Fotoğraf yüklenemedi.");
      }
    }
    setUploading(false);
  };

  const numericPrice = Number(priceTl.replace(",", "."));
  const priceKurus = Number.isFinite(numericPrice) && numericPrice >= 20 ? Math.round(numericPrice * 100) : 0;
  const fees = calculateMangastikFees(priceKurus, isSet ? volumeCount : 1, deliveryMode === "elden" ? "elden" : "kargo", shippingPayer);
  const comp = useMemo(() => (priceKurus >= 3000 ? compareCompetitors(priceKurus, isSet ? volumeCount : 1) : []), [priceKurus, isSet, volumeCount]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !description.trim()) {
      setError("Başlık ve açıklama gerekli.");
      return;
    }
    if (!priceKurus || priceKurus < 2000) {
      setError("Fiyat en az 20 TL olmalı.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/pazar/ilan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          seriesId: series?.id ?? null,
          volumeId: isSet ? null : volumeId,
          isSet,
          volumeSpec,
          volumeCount: isSet ? volumeCount : 1,
          title,
          description,
          condition,
          conditionTags: tags,
          priceTl: numericPrice,
          city,
          district,
          deliveryMode,
          shippingPayer,
          photos,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; slug?: string; error?: string };
      if (!res.ok || !data.slug) {
        setError(data.error ?? "İlan yayınlanamadı.");
        setSubmitting(false);
        return;
      }
      router.push(`/ikinci-el/${data.slug}`);
      router.refresh();
    } catch {
      setError("Bağlantı hatası, tekrar dene.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="space-y-6">
        {/* ADIM 1: Katalog / ISBN / Kitaplığım Seçimi */}
        <section className="glass-strong p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">1. Hangi mangayı satıyorsun?</h2>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setEntryTab("katalog")} className={`tab text-xs ${entryTab === "katalog" ? "tab-on" : ""}`}>
                Katalogdan seç
              </button>
              <button type="button" onClick={() => setEntryTab("isbn")} className={`tab text-xs ${entryTab === "isbn" ? "tab-on" : ""}`}>
                ISBN ile bul
              </button>
              {shelfPicks.length > 0 && (
                <button type="button" onClick={() => setEntryTab("kitapligim")} className={`tab text-xs ${entryTab === "kitapligim" ? "tab-on" : ""}`}>
                  Kitaplığımdan ({shelfPicks.length})
                </button>
              )}
            </div>
          </div>

          {entryTab === "katalog" && (
            <div className="mt-4 space-y-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Seri adı yaz: Berserk, One Piece, Jujutsu Kaisen…"
                className="line-input w-full"
              />
              <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                {results.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSeries(s)}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                      series?.id === s.id ? "border-accent2 bg-accent/10" : "border-line bg-bg/50 hover:border-accent2"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{s.title}</p>
                      <p className="truncate text-xs text-muted">
                        {s.publisher} · {s.volumeCount} cilt
                        {s.minRetailPrice ? ` · Sıfırı ${formatPrice(s.minRetailPrice)}~` : ""}
                      </p>
                    </div>
                  </button>
                ))}
                {!searching && results.length === 0 && (
                  <p className="col-span-2 py-3 text-xs text-muted">
                    Aradığın seri katalogda yoksa aşağıda başlığı doğrudan kendin yazabilirsin.
                  </p>
                )}
              </div>
            </div>
          )}

          {entryTab === "isbn" && (
            <div className="mt-4 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="Arka kapak barkod numarası (978...)"
                  className="line-input flex-1 font-mono"
                />
                <button type="button" onClick={lookupIsbn} className="btn-primary px-5 text-xs">
                  Bul
                </button>
              </div>
              {isbnMsg && <p className="text-xs font-medium text-accent2">{isbnMsg}</p>}
            </div>
          )}

          {entryTab === "kitapligim" && (
            <div className="mt-4 grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
              {shelfPicks.map((p) => {
                const nums = p.ownedNumbers;
                const isMulti = nums.length > 1;
                const spec = isMulti ? `${nums[0]}–${nums[nums.length - 1]}. Cilt (${nums.length} cilt)` : `${nums[0] ?? 1}. Cilt`;
                return (
                  <button
                    key={p.seriesId}
                    type="button"
                    onClick={() =>
                      selectSeries(
                        { id: p.seriesId, slug: "", title: p.title, author: p.author, publisher: p.publisher, coverUrl: p.coverUrl, minRetailPrice: p.minRetailPrice, volumeCount: p.ownedCount },
                        { isSet: isMulti, spec, count: nums.length || 1 },
                      )
                    }
                    className={`cursor-pointer rounded-2xl border p-3 text-left transition ${
                      series?.id === p.seriesId ? "border-accent2 bg-accent/10" : "border-line bg-bg/50 hover:border-accent2"
                    }`}
                  >
                    <p className="truncate text-sm font-semibold">{p.title}</p>
                    <p className="text-xs text-muted">Rafında: {spec}</p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Seçili seri için Tek Cilt / Set seçimi */}
          {series && (
            <div className="mt-5 rounded-2xl border border-line bg-bg/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-accent2">Seçili seri</p>
                  <p className="font-display text-lg font-bold">{series.title}</p>
                  <p className="text-xs text-muted">{series.author ? `${series.author} · ` : ""}{series.publisher}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSet(false);
                      setVolumeCount(1);
                      if (volumes[0]) {
                        setVolumeId(volumes[0].id);
                        setVolumeSpec(volumeShort(volumes[0].number, volumes[0].label));
                      }
                    }}
                    className={`tab text-xs ${!isSet ? "tab-on" : ""}`}
                  >
                    Tek Cilt
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSet(true);
                      setVolumeId(null);
                      setVolumeCount(3);
                      setVolumeSpec("1–3. Cilt");
                    }}
                    className={`tab text-xs ${isSet ? "tab-on" : ""}`}
                  >
                    Çoklu Set
                  </button>
                </div>
              </div>

              {!isSet && volumes.length > 0 ? (
                <div className="mt-3">
                  <label className="block text-xs text-muted">Hangi cilt?</label>
                  <select
                    value={volumeId ?? ""}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      const v = volumes.find((x) => x.id === id);
                      setVolumeId(v?.id ?? null);
                      if (v) setVolumeSpec(volumeShort(v.number, v.label));
                    }}
                    className="line-input mt-1 w-full sm:w-72"
                  >
                    {volumes.map((v) => (
                      <option key={v.id} value={v.id}>
                        {volumeShort(v.number, v.label)}
                        {v.retailPrice ? ` (Sıfırı ${formatPrice(v.retailPrice)})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="block text-xs text-muted">Cilt aralığı / bilgisi</span>
                    <input
                      type="text"
                      value={volumeSpec}
                      onChange={(e) => setVolumeSpec(e.target.value)}
                      placeholder="ör: 1–5. Cilt veya 1, 2, 4. Cilt"
                      className="line-input mt-1 w-full"
                    />
                  </label>
                  <label>
                    <span className="block text-xs text-muted">Toplam cilt adedi</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={volumeCount}
                      onChange={(e) => setVolumeCount(Math.max(1, Number(e.target.value) || 1))}
                      className="line-input mt-1 w-full"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ADIM 2: Kondisyon & Detay Çipleri */}
        <section className="glass p-5 sm:p-6">
          <h2 className="font-display text-xl font-bold">2. Kondisyon ve detaylar</h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {(Object.keys(CONDITIONS) as MarketCondition[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCondition(k)}
                className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                  condition === k ? "border-accent2 bg-accent/10" : "border-line bg-bg/40 hover:border-accent2"
                }`}
              >
                <p className="text-sm font-bold">{CONDITIONS[k].label}</p>
                <p className="mt-0.5 text-xs text-muted">{CONDITIONS[k].desc}</p>
              </button>
            ))}
          </div>

          <p className="mt-4 text-xs font-semibold text-muted">Tek tıkla öne çıkan detayları işaretle (açıklamaya otomatik eklenir):</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CONDITION_TAGS.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTag(t)}
                  className={`glass-pill cursor-pointer px-3 py-1 text-xs font-medium ${
                    on ? "!border-accent2 !bg-accent !text-on-accent" : "text-muted"
                  }`}
                >
                  {on ? "✓ " : "+ "}{t}
                </button>
              );
            })}
          </div>
        </section>

        {/* ADIM 3: Fotoğraflar */}
        <section className="glass p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold">3. Gerçek fotoğraflar (önerilen)</h2>
              <p className="text-xs text-muted">Ön kapak, sırt ve sayfa kenarlarını göstermek satış hızını 3 kat artırır (en fazla 5 fotoğraf).</p>
            </div>
            <button
              type="button"
              disabled={uploading || photos.length >= 5}
              onClick={() => fileRef.current?.click()}
              className="glass-pill cursor-pointer px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
            >
              {uploading ? "Yükleniyor…" : `+ Fotoğraf ekle (${photos.length}/5)`}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          {photos.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3">
              {photos.map((url, i) => (
                <div key={url} className="relative h-28 w-24 overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Fotoğraf ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((x) => x !== url))}
                    aria-label="Fotoğrafı kaldır"
                    className="absolute top-1 right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/75 text-xs text-white"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ADIM 4: Otomatik Başlık, Açıklama, Fiyat & Teslimat */}
        <section className="glass p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">4. Fiyat, teslimat ve otomatik metin</h2>
            {series && (
              <button type="button" onClick={regenerateCopy} className="glass-pill cursor-pointer px-3.5 py-1 text-xs font-semibold text-accent2">
                ✨ Başlık &amp; açıklamayı otomatik oluştur
              </button>
            )}
          </div>

          {/* Fiyat + Akıllı Piyasa Rehberi */}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="block text-xs font-semibold text-muted">Satış fiyatın (TL) — Cebine %100 net girer</span>
              <input
                type="number"
                min={20}
                max={50000}
                step={1}
                required
                value={priceTl}
                onChange={(e) => setPriceTl(e.target.value)}
                placeholder="ör: 140"
                className="line-input mt-1 w-full font-mono text-lg font-bold"
              />
            </label>

            {fairGuide && activeRetailPrice && (
              <div className="rounded-2xl border border-line bg-bg/60 p-3 text-xs">
                <p className="text-muted">
                  Sıfır en ucuz piyasa: <b className="font-mono text-ink">{formatPrice(activeRetailPrice * (isSet ? volumeCount : 1))}</b>
                </p>
                <p className="mt-1 text-muted">Hızlı satış için önerilen aralık:</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    ["Hızlı", fairGuide.min],
                    ["İdeal", fairGuide.ideal],
                    ["Üst", fairGuide.max],
                  ].map(([lbl, k]) => (
                    <button
                      key={String(lbl)}
                      type="button"
                      onClick={() => setPriceTl(String(Math.round(Number(k) / 100)))}
                      className="glass-pill cursor-pointer px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                    >
                      {lbl}: {formatPrice(Number(k))}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Şehir & Teslimat */}
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label>
              <span className="block text-xs text-muted">Şehir</span>
              <select value={city} onChange={(e) => setCity(e.target.value)} className="line-input mt-1 w-full">
                {TURKEY_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="block text-xs text-muted">İlçe (isteğe bağlı)</span>
              <input
                type="text"
                maxLength={60}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Kadıköy, Çankaya…"
                className="line-input mt-1 w-full"
              />
            </label>
            <label>
              <span className="block text-xs text-muted">Teslimat yöntemi</span>
              <select value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)} className="line-input mt-1 w-full">
                {(Object.keys(DELIVERY_MODES) as DeliveryMode[]).map((k) => (
                  <option key={k} value={k}>{DELIVERY_MODES[k].label}</option>
                ))}
              </select>
            </label>
          </div>

          {deliveryMode !== "elden" && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-muted">Kargoyu kim ödesin?</span>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "alici"} onChange={() => setShippingPayer("alici")} />
                Alıcı öder (önerilen)
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "satici"} onChange={() => setShippingPayer("satici")} />
                Ben öderim (Ücretsiz Kargo rozeti)
              </label>
            </div>
          )}

          {/* Başlık ve Açıklama (Otomatik doldurulur, serbestçe düzenlenebilir) */}
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="block text-xs font-semibold text-muted">İlan başlığı (otomatik oluşturuldu, düzenleyebilirsin)</span>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setManualCopy(true);
                }}
                placeholder="Berserk 1. Cilt Manga — Athica (Çok İyi)"
                className="line-input mt-1 w-full"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-muted">İlan açıklaması</span>
              <textarea
                required
                rows={5}
                maxLength={2000}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setManualCopy(true);
                }}
                placeholder="Kitabın baskı, kondisyon ve teslimat bilgilerini yaz…"
                className="mt-1 w-full rounded-2xl border border-line bg-bg/60 p-3.5 text-sm outline-none focus:border-accent2"
              />
            </label>
          </div>

          {error && (
            <p className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="btn-primary mt-5 w-full py-3.5 text-sm disabled:opacity-50">
            {submitting ? "İlan yayınlanıyor…" : "İlanı %0 Komisyonla Yayınla →"}
          </button>
        </section>
      </div>

      {/* Sağ Sütun: Canlı Kazanç & Rakip Karşılaştırma Paneli */}
      <aside className="glass-strong sticky top-20 space-y-4 p-5">
        <div>
          <p className="text-xs font-semibold text-accent2">Satıcı Kazanç Özeti</p>
          <p className="mt-1 font-mono text-3xl font-bold text-drop">
            {priceKurus ? formatPrice(fees.sellerNet) : "—"}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Satıcı komisyonu: <b className="text-drop">0,00 TL (%0)</b>
          </p>
        </div>

        {priceKurus > 0 && (
          <dl className="space-y-1.5 border-t border-line pt-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted">İlan fiyatı</dt>
              <dd className="font-mono font-semibold">{formatPrice(fees.itemPrice)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Satıcı komisyonu</dt>
              <dd className="font-mono font-semibold text-drop">0,00 TL</dd>
            </div>
            {deliveryMode !== "elden" && (
              <>
                <div className="flex justify-between">
                  <dt className="text-muted">Alıcı güvencesi (%4,9 · max 49 TL)</dt>
                  <dd className="font-mono">{formatPrice(fees.buyerProtectionFee)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">{fees.shippingLabel}</dt>
                  <dd className="font-mono">{formatPrice(fees.shippingFee)} ({shippingPayer === "satici" ? "satıcı" : "alıcı"})</dd>
                </div>
              </>
            )}
            <div className="flex justify-between border-t border-line pt-2 font-semibold">
              <dt>Alıcının toplam ödeyeceği</dt>
              <dd className="font-mono text-price">{formatPrice(fees.buyerTotal)}</dd>
            </div>
          </dl>
        )}

        {comp.length > 0 && (
          <div className="space-y-2 border-t border-line pt-3 text-xs">
            <p className="font-semibold text-ink">Aynı fiyatta diğer sitelerde:</p>
            {comp.slice(1).map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl bg-bg/60 px-3 py-2">
                <span className="font-medium">{c.name}</span>
                <span className="text-right font-mono text-[11px] text-muted">
                  Sana: <b className="text-ink">{formatPrice(c.sellerNet)}</b> · Alıcı: {formatPrice(c.buyerTotal)}
                </span>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-muted">
          Habersiz &ldquo;Bestseller / Profesyonel Satıcı&rdquo; kesintisi yok. Satıcı hatasında alıcının güvence bedeli de %100 iade edilir.
        </p>
      </aside>
    </form>
  );
}
