"use client";
import { useRouter } from "next/navigation";
import { createListingAction } from "@/app/ikinci-el/actions";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateMangastikFees,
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
 * - Sıfır piyasa fiyatı rehberi + canlı net kazanç & şeffaf tarife dökümü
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
  const [swapOk, setSwapOk] = useState(false);
  const [swapWants, setSwapWants] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const lookupIsbn = async (value?: string) => {
    setIsbnMsg(null);
    const clean = (value ?? isbn).replace(/[^0-9Xx]/g, "");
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
    const files = Array.from(e.target.files ?? []).slice(0, 8 - photos.length);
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
        setPhotos((prev) => [...prev, data.url!].slice(0, 8));
      } else {
        setError(data.error ?? "Fotoğraf yüklenemedi.");
      }
    }
    setUploading(false);
  };

  const numericPrice = Number(priceTl.replace(",", "."));
  const priceKurus = Number.isFinite(numericPrice) && numericPrice >= 20 ? Math.round(numericPrice * 100) : 0;
  const fees = calculateMangastikFees(priceKurus, isSet ? volumeCount : 1, deliveryMode === "elden" ? "elden" : "kargo", shippingPayer);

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
      const res = await createListingAction({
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
        swapOk,
        swapWants,
      });
      if (!res.ok) {
        setError(res.error);
        setSubmitting(false);
        return;
      }
      router.push(`/ikinci-el/${res.slug}?yeni=1`);
    } catch {
      setError("Bağlantı hatası, tekrar dene.");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="space-y-6">
        {/* ADIM 1: Katalog / ISBN / Kitaplığım Seçimi */}
        <section className="mag-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl">1. Hangi mangayı satıyorsun?</h2>
            <div className="mag-tabs md:flex-wrap">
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
                className="mag-input w-full"
              />
              <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                {results.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSeries(s)}
                    className={`flex min-h-14 cursor-pointer items-center gap-3 border-2 p-3 text-left transition-colors ${
                      series?.id === s.id
                        ? "border-[var(--c-accent)] bg-[var(--mag-yl-bg)] text-[var(--mag-yl-ink)]"
                        : "border-[var(--mag-border)] bg-bg hover:bg-[var(--mag-yl-bg)]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold">{s.title}</p>
                      <p className="truncate text-xs opacity-80">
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
                  className="mag-input flex-1 font-mono"
                />
                <BarcodeScanButton
                  onDetected={(code) => {
                    setIsbn(code);
                    void lookupIsbn(code);
                  }}
                />
                <button type="button" onClick={() => void lookupIsbn()} className="btn-primary px-5 text-xs">
                  Bul
                </button>
              </div>
              {isbnMsg && <p className="text-xs font-bold text-accent2">{isbnMsg}</p>}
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
                    className={`min-h-14 cursor-pointer border-2 p-3 text-left transition-colors ${
                      series?.id === p.seriesId
                        ? "border-[var(--c-accent)] bg-[var(--mag-yl-bg)] text-[var(--mag-yl-ink)]"
                        : "border-[var(--mag-border)] bg-bg hover:bg-[var(--mag-yl-bg)]"
                    }`}
                  >
                    <p className="truncate text-sm font-extrabold">{p.title}</p>
                    <p className="text-xs opacity-80">Rafında: {spec}</p>
                  </button>
                );
              })}
            </div>
          )}

          {series && (
            <div className="mt-5 border-2 border-[var(--mag-border)] bg-bg p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold tracking-wide text-accent2 uppercase">Seçili seri</p>
                  <p className="font-display text-lg">{series.title}</p>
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
                  <label className="mb-1 block text-xs font-bold text-muted">Hangi cilt?</label>
                  <select
                    value={volumeId ?? ""}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      const v = volumes.find((x) => x.id === id);
                      setVolumeId(v?.id ?? null);
                      if (v) setVolumeSpec(volumeShort(v.number, v.label));
                    }}
                    className="mag-select w-full sm:w-72"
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
                    <span className="mb-1 block text-xs font-bold text-muted">Cilt aralığı / bilgisi</span>
                    <input
                      type="text"
                      value={volumeSpec}
                      onChange={(e) => setVolumeSpec(e.target.value)}
                      placeholder="ör: 1–5. Cilt veya 1, 2, 4. Cilt"
                      className="mag-input w-full"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block text-xs font-bold text-muted">Toplam cilt adedi</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={volumeCount}
                      onChange={(e) => setVolumeCount(Math.max(1, Number(e.target.value) || 1))}
                      className="mag-input w-full"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ADIM 2: Kondisyon & Detay Çipleri */}
        <section className="mag-panel p-5 sm:p-6">
          <h2 className="font-display text-xl">2. Kondisyon ve detaylar</h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {(Object.keys(CONDITIONS) as MarketCondition[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCondition(k)}
                className={`cursor-pointer border-2 p-3.5 text-left transition-colors ${
                  condition === k
                    ? "border-[var(--c-accent)] bg-[var(--mag-yl-bg)] text-[var(--mag-yl-ink)]"
                    : "border-[var(--mag-border)] bg-bg hover:bg-[var(--mag-yl-bg)]"
                }`}
              >
                <p className="text-sm font-extrabold">{CONDITIONS[k].label}</p>
                <p className="mt-0.5 text-xs opacity-80">{CONDITIONS[k].desc}</p>
              </button>
            ))}
          </div>

          <p className="mt-4 text-xs font-extrabold text-muted">Tek tıkla öne çıkan detayları işaretle (açıklamaya otomatik eklenir):</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CONDITION_TAGS.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTag(t)}
                  className={`tab min-h-9 text-xs ${on ? "tab-on" : ""}`}
                >
                  {on ? "✓ " : "+ "}{t}
                </button>
              );
            })}
          </div>
        </section>

        {/* ADIM 3: Fotoğraflar */}
        <section className="mag-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl">3. Gerçek fotoğraflar (önerilen)</h2>
              <p className="text-xs text-muted">En fazla 8 fotoğraf. Önerilen çekim listesi: <b>1)</b> ön kapak <b>2)</b> sırt <b>3)</b> arka kapak <b>4)</b> sayfa kenarları <b>5)</b> varsa kusur yakın çekimi. Kusuru gösteren ilanlar daha az iade alır ve daha hızlı satılır.</p>
            </div>
            <button
              type="button"
              disabled={uploading || photos.length >= 8}
              onClick={() => fileRef.current?.click()}
              className="glass-btn text-xs disabled:opacity-40"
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
                <div key={url} className="relative h-32 w-26 overflow-hidden border-2 border-[var(--mag-border)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Fotoğraf ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((x) => x !== url))}
                    aria-label="Fotoğrafı kaldır"
                    className="absolute top-0 right-0 flex h-9 w-9 cursor-pointer items-center justify-center bg-[var(--mag-cover-bg)] text-sm font-extrabold text-white"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ADIM 4: Otomatik Başlık, Açıklama, Fiyat & Teslimat */}
        <section className="mag-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl">4. Fiyat, teslimat ve otomatik metin</h2>
            {series && (
              <button type="button" onClick={regenerateCopy} className="glass-btn text-xs text-accent2">
                Başlık &amp; açıklamayı yenile
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-xs font-extrabold uppercase">Satış fiyatın (TL)</span>
              <input
                type="number"
                min={20}
                max={50000}
                step={1}
                required
                value={priceTl}
                onChange={(e) => setPriceTl(e.target.value)}
                placeholder="ör: 140"
                className="mag-input w-full font-display text-xl"
              />
            </label>

            {fairGuide && activeRetailPrice && (
              <div className="border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] p-3 text-xs text-[var(--mag-yl-ink)]">
                <p>
                  Sıfır en ucuz piyasa:{" "}
                  <b className="mag-price text-sm">{formatPrice(activeRetailPrice * (isSet ? volumeCount : 1))}</b>
                </p>
                <p className="mt-1 opacity-85">Hızlı satış için önerilen aralık:</p>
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
                      className="glass-btn min-h-9 px-2.5 text-[11px]"
                    >
                      {lbl}: {formatPrice(Number(k))}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label>
              <span className="mb-1 block text-xs font-bold text-muted">Şehir</span>
              <select value={city} onChange={(e) => setCity(e.target.value)} className="mag-select w-full">
                {TURKEY_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1 block text-xs font-bold text-muted">İlçe (isteğe bağlı)</span>
              <input
                type="text"
                maxLength={60}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Kadıköy, Çankaya…"
                className="mag-input w-full"
              />
            </label>
            <label>
              <span className="mb-1 block text-xs font-bold text-muted">Teslimat yöntemi</span>
              <select value={deliveryMode} onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)} className="mag-select w-full">
                {(Object.keys(DELIVERY_MODES) as DeliveryMode[]).map((k) => (
                  <option key={k} value={k}>{DELIVERY_MODES[k].label}</option>
                ))}
              </select>
            </label>
          </div>

          {deliveryMode !== "elden" && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className="text-muted">Kargoyu kim ödesin?</span>
              <label className="flex min-h-10 cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "alici"} onChange={() => setShippingPayer("alici")} className="accent-(--c-accent)" />
                Alıcı öder (önerilen)
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-1.5">
                <input type="radio" checked={shippingPayer === "satici"} onChange={() => setShippingPayer("satici")} className="accent-(--c-accent)" />
                Ben öderim (Ücretsiz Kargo rozeti)
              </label>
            </div>
          )}

          <div className="mt-3 space-y-2 border-2 border-line bg-bg p-3 text-xs">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 font-bold">
              <input type="checkbox" checked={swapOk} onChange={(e) => setSwapOk(e.target.checked)} className="accent-(--c-accent)" />
              Takasa açığım (alıcılar karşılığında manga + istersen fark teklif edebilir)
            </label>
            {swapOk && (
              <input
                type="text"
                maxLength={200}
                value={swapWants}
                onChange={(e) => setSwapWants(e.target.value)}
                placeholder="Ne arıyorsun? ör: Vinland Saga 5–8, Chainsaw Man set"
                className="mag-input w-full"
              />
            )}
          </div>

          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-extrabold uppercase">İlan başlığı (otomatik oluşturuldu, düzenleyebilirsin)</span>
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
                className="mag-input w-full"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-extrabold uppercase">İlan açıklaması</span>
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
                className="mag-input w-full"
              />
            </label>
          </div>

          {error && (
            <p className="mt-3 border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-4 py-2.5 text-xs font-bold text-[var(--mag-pk-ink)]">
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="btn-primary mt-5 w-full py-3.5 text-sm disabled:opacity-50">
            {submitting ? "İlan yayınlanıyor…" : "İlanı Yayınla →"}
          </button>
        </section>
      </div>

      {/* Sağ Sütun: Canlı Satıcı Kazancı & Şeffaf Ücret Özeti */}
      <aside className="mag-panel-hard space-y-4 p-5 lg:sticky lg:top-20 lg:z-10">
        <div>
          <p className="text-xs font-extrabold tracking-wide text-accent2 uppercase">Tahmini Net Kazancın</p>
          <p className="mag-price mt-1 text-3xl text-drop">
            {priceKurus ? formatPrice(fees.sellerNet) : "—"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {deliveryMode === "elden"
              ? "Elden teslimde komisyon 0,00 TL (%0)"
              : "Güvenli kargoda satıcı komisyonu yalnızca %5 (tavan 125 TL)"}
          </p>
        </div>

        {priceKurus > 0 && (
          <dl className="space-y-1.5 border-t-2 border-line pt-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted">İlan fiyatı</dt>
              <dd className="font-bold">{formatPrice(fees.itemPrice)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Satıcı komisyonu</dt>
              <dd className="font-bold">{fees.sellerCommission > 0 ? `-${formatPrice(fees.sellerCommission)}` : "0,00 TL"}</dd>
            </div>
            {deliveryMode !== "elden" && (
              <>
                <div className="flex justify-between">
                  <dt className="text-muted">Alıcı güvencesi (%4,9 + 4,90 TL)</dt>
                  <dd className="font-bold">{formatPrice(fees.buyerProtectionFee)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">{fees.shippingLabel}</dt>
                  <dd className="font-bold">{formatPrice(fees.shippingFee)} ({shippingPayer === "satici" ? "satıcı" : "alıcı"})</dd>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between border-t-2 border-[var(--mag-border)] pt-2 font-extrabold">
              <dt>Alıcının toplam ödeyeceği</dt>
              <dd className="mag-price text-base text-price">{formatPrice(fees.buyerTotal)}</dd>
            </div>
          </dl>
        )}

        <div className="space-y-1.5 border-t-2 border-line pt-3 text-xs leading-relaxed text-muted">
          <p>✓ Habersiz statü değişikliği veya sürpriz ek kesinti yok.</p>
          <p>✓ Sabit manga paket kargosu sayesinde şube desi sürprizi yaşanmaz.</p>
          <p>✓ Satıcı hatasında alıcı güvencesi de %100 iade edilir.</p>
        </div>
      </aside>
    </form>
  );
}
