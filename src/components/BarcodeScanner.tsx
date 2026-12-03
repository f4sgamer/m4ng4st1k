"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatPrice, volumeName } from "@/lib/text";

type ScanResult = {
  isbn: string;
  found: boolean;
  volume?: {
    id: number; slug: string; seriesTitle: string; seriesSlug: string;
    number: number; label: string | null; publisher: string; coverUrl: string | null;
    price: number | null; store: string | null; isAllTimeLow: boolean; oop: boolean;
  };
  offers?: { id: number; store: string; price: number; shipping: number | null; inStock: boolean }[];
  status?: { loggedIn: boolean; owned: boolean; read: boolean; wish: boolean };
};

type BarcodeDetectorLike = { detect: (src: HTMLVideoElement) => Promise<{ rawValue?: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
  }
}

export function BarcodeScanner({ sampleIsbns }: { sampleIsbns: { isbn: string; label: string }[] }) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [batch, setBatch] = useState(false);
  const [history, setHistory] = useState<{ isbn: string; name: string; added: boolean }[]>([]);
  const [camOn, setCamOn] = useState(false);
  const [camHint, setCamHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const mutate = useCallback(async (op: "own" | "read" | "wish", volumeId: number, on: boolean) => {
    setSaving(true);
    const r = await fetch("/api/ben", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, volumeId, on }),
    }).catch(() => null);
    setSaving(false);
    if (!r?.ok) return false;
    setResult((cur) => {
      if (!cur?.status) return cur;
      const st = { ...cur.status };
      if (op === "own") { st.owned = on; if (!on) st.read = false; if (on) st.wish = false; }
      if (op === "read") { st.read = on; if (on) { st.owned = true; st.wish = false; } }
      if (op === "wish") st.wish = on;
      return { ...cur, status: st };
    });
    return true;
  }, []);

  const lookup = useCallback(async (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, "");
    if (!clean) return;
    setLoading(true); setError(null);
    try {
      const r = await fetch(`/api/isbn/${encodeURIComponent(clean)}`);
      const data = (await r.json().catch(() => null)) as (ScanResult & { error?: string }) | null;
      if (!r.ok && r.status !== 404) {
        setError(data?.error ?? "Sorgu yapılamadı.");
        setResult(null);
        return;
      }
      if (!data?.found || !data.volume) {
        setResult({ isbn: clean, found: false });
        return;
      }
      setResult(data);
      const name = volumeName(data.volume.seriesTitle, data.volume.number, data.volume.label);
      let added = false;
      if (batch && data.status?.loggedIn && !data.status.owned) {
        added = await mutate("own", data.volume.id, true);
      }
      setHistory((prev) => [{ isbn: clean, name, added }, ...prev.filter((x) => x.isbn !== clean)].slice(0, 20));
    } catch {
      setError("Bağlantı kurulamadı. Çevrimdışıysan Kitaplığım sayfasındaki Fuar Listesini kullanabilirsin.");
    } finally {
      setLoading(false);
    }
  }, [batch, mutate]);

  const startCamera = async () => {
    setCamHint(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamHint("Bu tarayıcıda kamera erişimi desteklenmiyor; aşağıdaki alana ISBN kodunu yazabilirsin.");
      return;
    }
    if (!window.BarcodeDetector) {
      setCamHint("Tarayıcın yerleşik barkod tarayıcıyı (BarcodeDetector) desteklemiyor. Chrome/Edge Android'de kamera taraması çalışır; burada ISBN-13 kodunu elle girebilirsin.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setCamOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); }
      });
      const detector = new window.BarcodeDetector({ formats: ["ean_13"] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const found = await detector.detect(videoRef.current);
          const hit = found[0]?.rawValue;
          if (hit && (hit !== lastScanRef.current.code || Date.now() - lastScanRef.current.at > 4000)) {
            lastScanRef.current = { code: hit, at: Date.now() };
            setCode(hit);
            void lookup(hit);
          }
        } catch { /* kare atlandı */ }
        if (streamRef.current) setTimeout(tick, 350);
      };
      setTimeout(tick, 500);
    } catch {
      setCamHint("Kamera izni verilmedi veya kamera başlatılamadı.");
      stopCamera();
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-line bg-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={camOn ? stopCamera : startCamera}
            className="cursor-pointer bg-accent px-5 py-2.5 font-semibold text-on-accent hover:opacity-85">
            {camOn ? "Kamerayı kapat" : "Kamerayla barkod tara"}
          </button>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} className="size-4 accent-(--c-accent)" />
            <span>Toplu tarama modu (okutulanı anında kitaplığıma ekle)</span>
          </label>
        </div>
        {camHint && <p className="mt-3 text-sm text-muted">{camHint}</p>}
        {camOn && (
          <div className="relative mt-4 max-w-md overflow-hidden border-2 border-accent bg-black">
            <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-[#ffdc00]" />
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void lookup(code); }} className="mt-4 flex max-w-md gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={20}
            placeholder="ISBN-13 (ör. 978605...)" aria-label="ISBN-13 barkodu"
            className="min-w-0 flex-1 border border-line bg-bg px-3 py-2 text-base" />
          <button disabled={loading} className="cursor-pointer bg-accent px-5 py-2 font-semibold text-on-accent hover:opacity-85 disabled:opacity-60">
            {loading ? "Aranıyor…" : "Sorgula"}
          </button>
        </form>
        {sampleIsbns.length > 0 && (
          <p className="mt-3 text-xs text-muted">
            Hızlı dene:{" "}
            {sampleIsbns.map((s, i) => (
              <span key={s.isbn}>
                {i > 0 && " · "}
                <button type="button" onClick={() => { setCode(s.isbn); void lookup(s.isbn); }} className="cursor-pointer underline hover:text-accent">
                  {s.label} ({s.isbn})
                </button>
              </span>
            ))}
          </p>
        )}
      </div>

      {error && <p role="alert" className="border-l-4 border-[#c90d18] bg-card px-4 py-3 text-sm">{error}</p>}

      {result && !result.found && (
        <div className="border border-line bg-card p-5">
          <p className="font-semibold">ISBN {result.isbn} katalogda bulunamadı.</p>
          <p className="mt-1 text-sm text-muted">Seri adını <Link href="/ara" className="underline">arama sayfasında</Link> arayarak kontrol edebilirsin.</p>
        </div>
      )}

      {result?.found && result.volume && (
        <section className="border-2 border-ink bg-card p-5">
          {result.status?.owned && (
            <p className="mb-4 bg-[#ffdc00] px-3 py-2 text-sm font-bold text-[#111]">
              BU CİLT RAFINDA ZATEN VAR! Çift almanı engelledik.
            </p>
          )}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-muted">ISBN {result.isbn} · {result.volume.publisher}</p>
              <h2 className="mt-1 font-display text-2xl font-bold">
                <Link href={`/manga/${result.volume.slug}`} className="hover:underline">
                  {volumeName(result.volume.seriesTitle, result.volume.number, result.volume.label)}
                </Link>
              </h2>
              {result.volume.price !== null ? (
                <p className="mt-2">
                  <span className="text-sm text-muted">İnternette en ucuz: </span>
                  <b className="font-display text-3xl text-price">{formatPrice(result.volume.price)}</b>
                  <span className="ml-2 text-sm text-muted">({result.volume.store})</span>
                  {result.volume.isAllTimeLow && <span className="ml-2 bg-[#00702f] px-1.5 py-0.5 text-xs font-bold text-white">Tarihi dip</span>}
                </p>
              ) : (
                <p className="mt-2 font-semibold text-muted">{result.volume.oop ? "Baskısı tükenmiş olabilir — stokta yok" : "İnternette şu an stokta yok"}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              {result.status?.loggedIn ? (
                <>
                  <button type="button" disabled={saving} onClick={() => void mutate("own", result.volume!.id, !result.status!.owned)}
                    className="cursor-pointer bg-accent px-4 py-2 font-semibold text-on-accent hover:opacity-85">
                    {result.status.owned ? "Kitaplığımdan çıkar" : "Kitaplığıma ekle"}
                  </button>
                  <button type="button" disabled={saving} onClick={() => void mutate("read", result.volume!.id, !result.status!.read)}
                    className="cursor-pointer border border-line px-4 py-2 hover:border-accent">
                    {result.status.read ? "Okundu ✓" : "Okudum"}
                  </button>
                  {!result.status.owned && (
                    <button type="button" disabled={saving} onClick={() => void mutate("wish", result.volume!.id, !result.status!.wish)}
                      className="cursor-pointer border border-line px-4 py-2 hover:border-accent">
                      {result.status.wish ? "İstek listemde ✓" : "İstiyorum"}
                    </button>
                  )}
                </>
              ) : (
                <Link href={`/giris?don=${encodeURIComponent("/tara")}`} className="bg-accent px-4 py-2 font-semibold text-on-accent">
                  Kitaplığına eklemek için giriş yap
                </Link>
              )}
              <Link href={`/manga/${result.volume.slug}`} className="border border-line px-4 py-2 hover:border-accent">Cilt sayfası →</Link>
            </div>
          </div>
          {result.offers && result.offers.length > 0 && (
            <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
              {result.offers.map((o) => (
                <li key={o.id} className={`flex justify-between py-2 ${o.inStock ? "" : "opacity-50"}`}>
                  <span>{o.store} {!o.inStock && "(Stokta yok)"}</span>
                  <a href={`/git/${o.id}`} target="_blank" rel="sponsored nofollow noopener" className="font-semibold hover:underline">
                    {formatPrice(o.price)} →
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {history.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Bu oturumda tarananlar ({history.length})</h2>
          <ul className="divide-y divide-line border-t border-line text-sm">
            {history.map((h) => (
              <li key={h.isbn} className="flex justify-between py-2">
                <span>{h.name} <span className="text-muted">({h.isbn})</span></span>
                {h.added && <span className="font-semibold text-drop">Kitaplığa eklendi</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
