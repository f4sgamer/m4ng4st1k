"use client";
import { useEffect, useRef, useState } from "react";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

/**
 * Telefon kamerasıyla arka kapak ISBN barkodunu okur (tarayıcının yerleşik BarcodeDetector API'si).
 * Desteklemeyen tarayıcılarda düğme hiç gösterilmez; elle giriş her zaman çalışır.
 */
export function BarcodeScanButton({ onDetected }: { onDetected: (code: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia));
  }, []);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let stop = false;
    const Ctor = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
    const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        while (!stop) {
          const codes = await detector.detect(v).catch(() => []);
          const isbn = codes.map((c) => c.rawValue.replace(/\D/g, "")).find((c) => /^97[89]\d{10}$/.test(c));
          if (isbn) {
            onDetected(isbn);
            setOpen(false);
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setErr("Kameraya erişilemedi. Tarayıcı izinlerini kontrol et veya numarayı elle yaz.");
        setOpen(false);
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onDetected]);

  if (!supported) return null;
  return (
    <>
      <button type="button" onClick={() => { setErr(null); setOpen(true); }} className="glass-btn px-3 text-xs" aria-label="Barkodu kamerayla okut">
        📷 Okut
      </button>
      {err && <span role="alert" className="basis-full text-xs font-bold text-price">{err}</span>}
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" role="dialog" aria-label="Barkod okuyucu">
          <div className="w-full max-w-md space-y-3 bg-bg p-3">
            <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full bg-black object-cover" />
            <p className="text-center text-xs font-bold">Arka kapaktaki barkodu çerçeveye hizala…</p>
            <button type="button" onClick={() => setOpen(false)} className="glass-btn w-full text-xs">Kapat</button>
          </div>
        </div>
      )}
    </>
  );
}
