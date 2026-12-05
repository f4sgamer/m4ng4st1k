"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { CuratedSeries } from "@/db/queries";
import { fold, formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { PageBand, PageHero } from "./PageBand";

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

/** Kriterlere göre canlı katalog ve fiyatlardan manga öneren etkileşimli Öneri Botu (Lacivert + Beyaz + Sarı dergi şeritleri). */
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
    <>
      {/* LACİVERT ŞERİT BAŞLIK (Ana sayfa Öneri Botu şeridiyle 1:1 devamlılık) */}
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Öneri Botu" }]}
        eyebrow={<span className="mag-badge mag-badge-preorder">BETA · CANLI STOK &amp; FİYAT</span>}
        title="Manga Öneri Botu"
        subtitle="Ne okuyacağına karar veremedin mi? Ruh halini, bütçeni ve seri uzunluğunu seç; güncel Türkiye stokları ve en ucuz fiyatlarla sana en uygun mangaları hemen çıkaralım."
      />

      {/* SORU ADIMLARI — BEYAZ KÂĞIT */}
      <PageBand tone="wh">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* 01. Ruh hali */}
          <div className="mag-panel p-4 sm:p-5">
            <p className="mb-3 flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
              <span className="mag-badge mag-badge-preorder">01</span>
              <span>Bugün ne tarz bir manga arıyorsun?</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => { setMood(m.key); setOffset(0); }}
                  className={`tab text-xs ${mood === m.key ? "tab-on" : ""}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 02 & 03. Yayın durumu & Uzunluk */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="mag-panel p-4 sm:p-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                <span className="mag-badge mag-badge-preorder">02</span>
                <span>Yayın durumu</span>
              </p>
              <div className="flex flex-wrap gap-2">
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
                    className={`tab text-xs ${status === k ? "tab-on" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mag-panel p-4 sm:p-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                <span className="mag-badge mag-badge-preorder">03</span>
                <span>Seri uzunluğu</span>
              </p>
              <div className="flex flex-wrap gap-2">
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
                    className={`tab text-xs ${length === k ? "tab-on" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 04 & 05. Bütçe & Anahtar kelime */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="mag-panel p-4 sm:p-5">
              <p className="mb-3 flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                <span className="mag-badge mag-badge-preorder">04</span>
                <span>Toplam seri bütçen</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {BUDGETS.map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => { setMaxKurus(b.max); setOffset(0); }}
                    className={`tab text-xs ${maxKurus === b.max ? "tab-on" : ""}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mag-panel p-4 sm:p-5">
              <label htmlFor="bot-note" className="mb-3 flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                <span className="mag-badge mag-badge-preorder">05</span>
                <span>Tema, yazar veya yayınevi (isteğe bağlı)</span>
              </label>
              <input
                id="bot-note"
                type="text"
                value={note}
                onChange={(e) => { setNote(e.target.value); setOffset(0); }}
                placeholder="Örn: Junji Ito, samuray, Athica, dedektif…"
                className="mag-input w-full"
              />
            </div>
          </div>
        </div>
      </PageBand>

      {/* BOT ÖNERİLERİ — SARI KÂĞIT */}
      <PageBand tone="yl" ariaLabelledBy="bot-oneriler" innerClassName="space-y-5">
        <div className="mag-hd !mb-0">
          <h2 id="bot-oneriler">Sana özel öneriler ({ranked.length})</h2>
          {ranked.length > 6 && (
            <button
              type="button"
              onClick={() => setOffset((o) => (o + 6 >= ranked.length ? 0 : o + 6))}
              className="btn-primary text-xs"
            >
              ↻ Farklı öneriler göster
            </button>
          )}
        </div>

        {!picks.length ? (
          <div className="mag-panel p-8 text-center text-sm text-muted">
            Bu kadar dar kriterde eşleşen seri bulamadım. Bütçeyi veya uzunluk filtresini biraz esnetip tekrar dene!
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {picks.map(({ s, reasons }) => (
              <li key={s.id} className="mag-panel flex flex-col p-4">
                <div className="flex gap-3.5">
                  <Link href={`/seri/${s.slug}`} className="mag-cv w-22 shrink-0 !border-2">
                    <Cover title={s.title} url={s.coverUrl} fillContainer small sizes="88px" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <span className={`mag-badge ${s.completed ? "mag-badge-ok" : "mag-badge-preorder"}`}>
                      {s.completed ? "Tamamlandı" : "Devam"} · {s.volumes} cilt
                    </span>
                    <Link href={`/seri/${s.slug}`} className="mt-1.5 block line-clamp-2 font-display text-base leading-snug hover:underline">
                      {s.title}
                    </Link>
                    <p className="mt-0.5 text-xs font-medium text-muted">{s.publisher}</p>
                    <p className="mag-price mt-2 text-xl text-price">
                      {formatPrice(s.totalCost)}
                    </p>
                    {s.volumes > 1 && (
                      <p className="text-[11px] font-medium text-muted">Ort. {formatPrice(s.avgPrice)} / cilt</p>
                    )}
                  </div>
                </div>

                {reasons.length > 0 && (
                  <p className="mt-3 border-l-4 border-[var(--mag-cover-bg)] bg-bg px-2.5 py-2 text-xs text-muted">
                    <b className="font-extrabold text-ink">Neden önerdim?</b> {reasons.slice(0, 2).join(" · ")}
                  </p>
                )}

                <div className="mt-auto pt-3.5">
                  <Link href={`/seri/${s.slug}`} className="btn-primary w-full text-xs">
                    Fiyatları ve ciltleri gör →
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PageBand>
    </>
  );
}
