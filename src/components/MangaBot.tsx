"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { CuratedSeries } from "@/db/queries";
import { fold, formatPrice } from "@/lib/text";
import { Cover } from "./Cover";

type MoodKey = "any" | "action" | "dark" | "romance" | "mystery" | "cozy" | "fantasy" | "sports";
type StatusPref = "any" | "completed" | "ongoing" | "oneshot";
type LengthPref = "any" | "short" | "medium" | "long";

const MOODS: { key: MoodKey; label: string; genres: string[]; keywords: string[] }[] = [
  { key: "any", label: "Fark etmez (Sürpriz)", genres: [], keywords: [] },
  { key: "action", label: "Bol aksiyon & macera", genres: ["Aksiyon", "Shonen"], keywords: ["aksiyon", "dövüş", "savaş", "shonen", "kahraman"] },
  { key: "dark", label: "Karanlık, korku & gerilim", genres: ["Korku", "Seinen"], keywords: ["karanlık", "korku", "gerilim", "psikolojik", "berserk", "junji"] },
  { key: "romance", label: "Romantik & duygusal", genres: ["Romantik", "Shoujo"], keywords: ["aşk", "romantik", "duygusal", "lise", "shoujo"] },
  { key: "mystery", label: "Gizem & dedektiflik", genres: ["Gizem"], keywords: ["gizem", "dedektif", "suç", "zeka", "ölüm defteri"] },
  { key: "fantasy", label: "Fantastik, bilim kurgu & isekai", genres: ["Fantastik", "Bilim Kurgu", "Isekai"], keywords: ["fantastik", "büyü", "isekai", "bilim kurgu", "ejderha", "uzay"] },
  { key: "cozy", label: "Rahatlatıcı, günlük yaşam & komedi", genres: ["Komedi", "Günlük Yaşam"], keywords: ["komedi", "günlük", "rahat", "tatlı", "kedi", "huzur"] },
  { key: "sports", label: "Spor & rekabet", genres: ["Spor"], keywords: ["spor", "futbol", "basketbol", "voleybol", "rekabet"] },
];

const BUDGETS = [
  { label: "Fark etmez", max: null },
  { label: "350 TL altı", max: 35_000 },
  { label: "750 TL altı", max: 75_000 },
  { label: "1.500 TL altı", max: 150_000 },
  { label: "3.000 TL altı", max: 300_000 },
] as const;

export function scoreSeriesForBot(
  s: CuratedSeries,
  opts: { mood: MoodKey; status: StatusPref; length: LengthPref; maxKurus: number | null; note: string },
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = Math.min(30, Math.round(s.popularity / 400));

  if (opts.status === "completed") {
    if (!s.completed) return { score: -1, reasons: [] };
    score += 20;
    reasons.push("Türkiye'de tamamlanmış seri");
  } else if (opts.status === "ongoing") {
    if (s.completed) return { score: -1, reasons: [] };
    score += 15;
    reasons.push("Devam eden güncel seri");
  } else if (opts.status === "oneshot") {
    if (!(s.completed && s.volumes === 1)) return { score: -1, reasons: [] };
    score += 25;
    reasons.push("Tek ciltte biten tam hikaye");
  }

  if (opts.maxKurus !== null) {
    if (s.totalCost > opts.maxKurus) return { score: -1, reasons: [] };
    score += 18;
    reasons.push(`Toplam ${formatPrice(s.totalCost)} bütçene uygun`);
  }

  if (opts.length === "short") {
    if (s.volumes > 5) return { score: -1, reasons: [] };
    score += 15;
    reasons.push(`${s.volumes} ciltle hızlı okunur`);
  } else if (opts.length === "medium") {
    if (s.volumes < 5 || s.volumes > 15) return { score: -1, reasons: [] };
    score += 15;
    reasons.push(`${s.volumes} cilt ideal uzunluk`);
  } else if (opts.length === "long") {
    if (s.volumes < 15) return { score: -1, reasons: [] };
    score += 15;
    reasons.push(`${s.volumes} ciltlik uzun soluklu macera`);
  }

  const moodDef = MOODS.find((m) => m.key === opts.mood);
  if (moodDef && opts.mood !== "any") {
    const matchedGenres = moodDef.genres.filter((g) => s.genres.includes(g));
    if (matchedGenres.length > 0) {
      score += 32 + matchedGenres.length * 8;
      reasons.push(`${matchedGenres.join(" & ")} türünde`);
    } else {
      score -= 18;
    }
  }

  const cleanNote = fold(opts.note);
  if (cleanNote.length >= 2) {
    const hay = fold(`${s.title} ${s.author ?? ""} ${s.publisher} ${s.genres.join(" ")} ${s.description ?? ""}`);
    const tokens = cleanNote.split(" ").filter((t) => t.length >= 3);
    let hits = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) hits++;
    }
    if (hits > 0) {
      score += hits * 25;
      reasons.push("Aradığın anahtar kelimelerle eşleşti");
    }
  }

  if (s.inStockCount === s.volumes) {
    score += 8;
    if (reasons.length < 2) reasons.push("Tüm ciltleri stokta");
  }

  return { score, reasons };
}

/** Kriterlere göre canlı katalog ve fiyatlardan manga öneren etkileşimli Öneri Botu. */
export function MangaBot({ catalog }: { catalog: CuratedSeries[] }) {
  const [mood, setMood] = useState<MoodKey>("action");
  const [status, setStatus] = useState<StatusPref>("any");
  const [length, setLength] = useState<LengthPref>("any");
  const [maxKurus, setMaxKurus] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [offset, setOffset] = useState(0);

  const ranked = useMemo(() => {
    return catalog
      .map((s) => ({ s, ...scoreSeriesForBot(s, { mood, status, length, maxKurus, note }) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.s.totalCost - b.s.totalCost);
  }, [catalog, mood, status, length, maxKurus, note]);

  const picks = ranked.slice(offset, offset + 6);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="glass-strong p-5 sm:p-7">
        <div className="flex items-start gap-3.5">
          <div className="mob-fab-glow flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="4" y="8" width="16" height="11" rx="4" />
              <path d="M12 4v4M9 13.5h.01M15 13.5h.01M9.5 16.5c1 .8 4 .8 5 0" />
              <circle cx="12" cy="3.5" r="1" fill="currentColor" />
            </svg>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="page-title">Manga Öneri Botu</h1>
              <span className="rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[10px] font-bold text-stone-950 uppercase">
                Beta
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">
              Ne okuyacağına karar veremedin mi? Ruh halini, bütçeni ve seri uzunluğunu seç; güncel Türkiye stokları ve en ucuz fiyatlarla sana en uygun mangaları hemen çıkarayım.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {/* 1. Ruh hali / Tür */}
          <div>
            <p className="mb-2 text-xs font-bold text-ink">1. Bugün ne tarz bir manga arıyorsun?</p>
            <div className="flex flex-wrap gap-1.5">
              {MOODS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => { setMood(m.key); setOffset(0); }}
                  className={`glass-btn rounded-full px-3.5 py-1.5 text-xs ${mood === m.key ? "glass-btn-active" : ""}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Durum & Uzunluk */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold text-ink">2. Yayın durumu</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["any", "Fark etmez"],
                    ["completed", "Tamamlanmış"],
                    ["ongoing", "Devam eden"],
                    ["oneshot", "Tek ciltlik"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => { setStatus(k); setOffset(0); }}
                    className={`glass-btn rounded-full px-3 py-1 text-xs ${status === k ? "glass-btn-active" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-ink">3. Seri uzunluğu</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["any", "Fark etmez"],
                    ["short", "Kısa (1–5 cilt)"],
                    ["medium", "Orta (5–15 cilt)"],
                    ["long", "Uzun (15+ cilt)"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => { setLength(k); setOffset(0); }}
                    className={`glass-btn rounded-full px-3 py-1 text-xs ${length === k ? "glass-btn-active" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Toplam Bütçe */}
          <div>
            <p className="mb-2 text-xs font-bold text-ink">4. Toplam seri bütçen</p>
            <div className="flex flex-wrap gap-1.5">
              {BUDGETS.map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => { setMaxKurus(b.max); setOffset(0); }}
                  className={`glass-btn rounded-full px-3 py-1 text-xs ${maxKurus === b.max ? "glass-btn-active" : ""}`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. İsteğe bağlı serbest anahtar kelime */}
          <div>
            <label htmlFor="bot-note" className="mb-1.5 block text-xs font-bold text-ink">
              5. Eklemek istediğin bir tema, yazar veya yayınevi var mı? (İsteğe bağlı)
            </label>
            <input
              id="bot-note"
              type="text"
              value={note}
              onChange={(e) => { setNote(e.target.value); setOffset(0); }}
              placeholder="Örn: Junji Ito, samuray, Athica, dedektif, okul…"
              className="w-full rounded-2xl border border-line bg-bg/70 px-4 py-2.5 text-sm placeholder:text-muted focus:border-accent2 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Bot Önerileri */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">
            Sana özel öneriler ({ranked.length} eşleşme)
          </h2>
          {ranked.length > 6 && (
            <button
              type="button"
              onClick={() => setOffset((o) => (o + 6 >= ranked.length ? 0 : o + 6))}
              className="glass-btn rounded-full px-4 py-1.5 text-xs"
            >
              ↻ Farklı öneriler göster
            </button>
          )}
        </div>

        {!picks.length ? (
          <div className="glass p-8 text-center text-sm text-muted">
            Bu kadar dar kriterde eşleşen seri bulamadım. Bütçeyi veya uzunluk filtresini biraz esnetip tekrar dene!
          </div>
        ) : (
          <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {picks.map(({ s, reasons }) => (
              <li key={s.id} className="glass-card flex flex-col p-3.5">
                <div className="flex gap-3">
                  <Link href={`/seri/${s.slug}`} className="w-20 shrink-0 overflow-hidden rounded-xl shadow-xs">
                    <Cover title={s.title} url={s.coverUrl} small sizes="80px" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        s.completed ? "bg-[#15803d] text-white" : "bg-amber-400/90 text-stone-950"
                      }`}
                    >
                      {s.completed ? "Tamamlandı" : "Devam Ediyor"} · {s.volumes} cilt
                    </span>
                    <Link href={`/seri/${s.slug}`} className="mt-1 block line-clamp-2 font-display text-base leading-snug font-bold hover:text-accent2">
                      {s.title}
                    </Link>
                    <p className="text-xs text-muted">{s.publisher}</p>
                    <p className="mt-1.5 font-mono text-base font-bold text-price">
                      {formatPrice(s.totalCost)}
                      {s.volumes > 1 && <span className="ml-1 font-sans text-[11px] font-normal text-muted">(ort. {formatPrice(s.avgPrice)})</span>}
                    </p>
                  </div>
                </div>

                {reasons.length > 0 && (
                  <p className="mt-2.5 rounded-xl bg-bg/55 px-2.5 py-1.5 text-[11px] text-muted">
                    <b className="text-accent2">Neden önerdim?</b> {reasons.slice(0, 2).join(" · ")}
                  </p>
                )}

                <div className="mt-auto pt-3">
                  <Link href={`/seri/${s.slug}`} className="glass-btn w-full justify-center py-1.5 text-xs">
                    Fiyatları ve ciltleri gör →
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
