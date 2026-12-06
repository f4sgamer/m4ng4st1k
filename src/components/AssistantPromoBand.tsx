"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const QUICK_CHIPS = [
  {
    label: "Karanlık & Kısa",
    prompt: "Karanlık atmosferli, psikolojik derinliği güçlü kısa bir seinen öner",
  },
  {
    label: "1.000 TL Tam Set",
    prompt: "1.000 TL bütçeyle Türkiye'de baştan sona tamamlayabileceğim bir seri öner",
    extra: "&kapsam=tr_stock&butce=1000",
  },
  {
    label: "Yeni Çıkan Aksiyon",
    prompt: "Son dönemde yeni çıkan ve çok konuşulan güncel aksiyon mangaları hangileri?",
  },
  {
    label: "Beni Şaşırt",
    prompt: "Klişelerden uzak, çoğu kişinin bilmediği ama okuyanların hayran kaldığı sürpriz 3 manga öner",
  },
] as const;

export function AssistantPromoBand({ seriesCount }: { seriesCount: number }) {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      router.push("/oneri-asistani");
      return;
    }
    router.push(`/oneri-asistani?sor=${encodeURIComponent(trimmed)}`);
  }

  return (
    <section className="mag-ast-spotlight" aria-labelledby="ai-asistan-vitrin">
      <div className="mag-in">
        <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)] lg:gap-10">
          {/* Sol: Güçlü dergi çağrısı ve tek tıkla ruh hali çipleri */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mag-badge mag-badge-preorder">
                <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="currentColor" aria-hidden>
                  <path d="M12 2l2.1 6.3L20.5 10l-6.4 1.7L12 18l-2.1-6.3L3.5 10l6.4-1.7z" />
                </svg>
                YAPAY ZEKA MANGA REHBERİ
              </span>
              <span className="mag-badge border-white/35 bg-white/10 text-white">
                {seriesCount}+ TR Serisi · Canlı Fiyat &amp; Dünya Keşfi
              </span>
            </div>

            <h2
              id="ai-asistan-vitrin"
              className="font-display text-[clamp(26px,3.3cqw,42px)] leading-[1.08] tracking-[-0.01em] text-white text-balance"
            >
              Ne okuyacağını seçemedin mi?
              <span className="mt-1 block text-[var(--mag-yellow)]">Anlat, sana özel bulalım.</span>
            </h2>

            <p className="max-w-xl text-sm leading-relaxed text-white/85 sm:text-[15px]">
              Sevdiğin bir mangayı, aklındaki atmosferi veya bütçeni doğal dille yaz; yapay zeka hem güncel dünya
              çıkışlarını hem de Türkiye kitapçılarındaki en ucuz stokları tarayıp nokta atışı önersin.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_CHIPS.map((chip) => (
                <Link
                  key={chip.label}
                  href={`/oneri-asistani?sor=${encodeURIComponent(chip.prompt)}${"extra" in chip ? chip.extra : ""}`}
                  className="mag-ast-chip-dark"
                >
                  <span>{chip.label}</span>
                  <span aria-hidden>→</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Sağ: Doğrudan ana sayfadan sorulabilen etkileşimli sohbet kutusu */}
          <div className="space-y-3.5">
            {/* Örnek konuşma balonu önizlemesi */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div className="mag-ast-bubble max-w-sm">
                &ldquo;Chainsaw Man sevdim, 1.500 TL altı tamamlanmış ne önerirsin?&rdquo;
              </div>
              <span className="text-[11px] font-bold text-white/70 sm:text-right">
                Saniyeler içinde canlı fiyatlı öneri kartları
              </span>
            </div>

            <form
              onSubmit={handleSubmit}
              className="border-[3px] border-[var(--mag-yellow)] bg-white p-3.5 text-[#15152b] shadow-[5px_5px_0_rgba(0,0,0,0.45)] sm:p-4 dark:bg-[#15152a] dark:text-[#f4f2ec]"
            >
              <label htmlFor="home-ai-prompt" className="block text-xs font-extrabold uppercase tracking-wide text-muted">
                Asistana hemen sor
              </label>
              <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="home-ai-prompt"
                  type="text"
                  maxLength={300}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Örn: Vinland Saga tarzı sürükleyici, kısa bir seri…"
                  className="mag-input flex-1 md:text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 border-[2.5px] border-[#15152b] bg-[#15152b] px-5 text-sm font-extrabold text-[var(--mag-yellow)] transition-colors hover:bg-[#e1002d] hover:border-[#e1002d] hover:text-white dark:border-[var(--mag-yellow)] dark:bg-[var(--mag-yellow)] dark:text-[#15152b] dark:hover:bg-white dark:hover:border-white"
                >
                  <span>Öneri Al</span>
                  <span aria-hidden>→</span>
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-muted">
                <span>Ücretsiz · Kayıt gerekmez · Kitaplığınla kişiselleşir</span>
                <Link href="/oneri-asistani" className="font-extrabold text-accent2 underline underline-offset-2">
                  Tam ekran aç →
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
