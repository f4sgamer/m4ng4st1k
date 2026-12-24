"use client";
import { useEffect, useState } from "react";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/**
 * Service worker'ı kaydeder (çevrimdışı çalışma) ve oturum değişince eski kullanıcının
 * önbelleğe alınmış sayfalarının silinmesi için SW'ye haber verir.
 */
export function PwaRegister({ sessionKey }: { sessionKey: string | null }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => reg.active?.postMessage({ type: "session", id: sessionKey ?? "" }))
      .catch(() => {});
  }, [sessionKey]);
  return null;
}

/** "Uygulamayı yükle" düğmesi: Android/masaüstünde yükleme penceresini açar, iOS'ta adımları gösterir. */
export function InstallAppButton({ className }: { className?: string }) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!prompt && !ios)) return null;

  return (
    <span className="relative inline-block">
      <button
        type="button"
        className={className}
        onClick={async () => {
          if (prompt) {
            await prompt.prompt();
            await prompt.userChoice.catch(() => null);
            setPrompt(null);
          } else {
            setHint((h) => !h);
          }
        }}
      >
        Uygulamayı yükle
      </button>
      {hint && (
        <span role="status" className="absolute bottom-full left-0 z-10 mb-2 block w-64 rounded-2xl border border-[var(--glass-border)] bg-card p-3 text-xs font-medium text-ink shadow">
          Safari&apos;de <b>Paylaş</b> düğmesine dokun, ardından <b>Ana Ekrana Ekle</b>&apos;yi seç.
        </span>
      )}
    </span>
  );
}
