"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PublicAiStatus } from "@/lib/ai-config";
import type { AssistantResponse, AssistantScope, AssistantStatusPref, EnrichedRecommendation } from "@/lib/assistant";
import { formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { PageBand, PageHero } from "./PageBand";

type UiMessage =
  | { id: string; role: "user"; content: string }
  | {
      id: string;
      role: "assistant";
      content: string;
      recommendations: EnrichedRecommendation[];
      followUps: string[];
      meta?: AssistantResponse["meta"];
    };

const STARTER_PROMPTS = [
  {
    tag: "Atmosfer",
    text: "Karanlık atmosferli, psikolojik derinliği güçlü kısa bir seinen öner",
  },
  {
    tag: "Yeni Çıkanlar",
    text: "Son dönemde yeni çıkan ve çok konuşulan güncel aksiyon mangaları hangileri?",
  },
  {
    tag: "Bütçe Dostu",
    text: "1.000 TL bütçeyle Türkiye'de baştan sona tamamlayabileceğim bir seri arıyorum",
  },
  {
    tag: "Sıcak & Rahat",
    text: "Günlük yaşam ve hafif komedi karışımı, yormayan sıcak bir manga öner",
  },
  {
    tag: "Gizem & Zekâ",
    text: "Dedektiflik, zekâ oyunları ve ters köşe dolu gizem mangaları öner",
  },
  {
    tag: "Kısa & Vurucu",
    text: "1–5 cilt arasında biten, tek oturuşta içine çeken unutulmaz bir hikâye arıyorum",
  },
] as const;

const BUDGET_OPTIONS: { label: string; value: number | null }[] = [
  { label: "Bütçe: Serbest", value: null },
  { label: "500 TL altı", value: 500 },
  { label: "1.000 TL altı", value: 1000 },
  { label: "2.000 TL altı", value: 2000 },
  { label: "3.500 TL altı", value: 3500 },
];

function globalStatusLabel(s: EnrichedRecommendation["globalStatus"]): string | null {
  if (s === "completed") return "Tamamlandı";
  if (s === "ongoing") return "Devam";
  if (s === "hiatus") return "Arada";
  if (s === "upcoming") return "Yakında";
  return null;
}

/** Güvenli basit paragraf + **kalın** metin işleyici (HTML enjeksiyonu olmadan). */
function FormattedReply({ text }: { text: string }) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-ink sm:text-[15px]">
      {paragraphs.map((para, idx) => {
        const parts = para.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={idx} className="whitespace-pre-line">
            {parts.map((part, pi) =>
              part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
                <strong key={pi} className="font-extrabold text-ink">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={pi}>{part}</span>
              ),
            )}
          </p>
        );
      })}
    </div>
  );
}

function RecommendationCard({ rec }: { rec: EnrichedRecommendation }) {
  if (rec.inCatalog && rec.slug) {
    return (
      <li className="mag-panel flex flex-col p-3.5 sm:p-4">
        <div className="flex gap-3">
          <Link href={`/seri/${rec.slug}`} className="mag-cv w-20 shrink-0 !border-2 sm:w-22">
            <Cover title={rec.title} url={rec.coverUrl} fillContainer small sizes="88px" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mag-badge mag-badge-ok !px-1.5 !py-0.5 !text-[10px]">TR Stokta</span>
              <span className={`mag-badge !px-1.5 !py-0.5 !text-[10px] ${rec.completed ? "mag-badge-muted" : "mag-badge-preorder"}`}>
                {rec.completed ? "Tamamlandı" : "Devam"}
                {rec.volumes ? ` · ${rec.volumes} cilt` : ""}
              </span>
            </div>
            <Link
              href={`/seri/${rec.slug}`}
              className="mt-1.5 block line-clamp-2 font-display text-base leading-snug hover:underline"
            >
              {rec.title}
            </Link>
            {rec.publisher && <p className="mt-0.5 truncate text-xs font-medium text-muted">{rec.publisher}</p>}
            {rec.totalCost !== null && (
              <p className="mag-price mt-2 text-lg text-price sm:text-xl">{formatPrice(rec.totalCost)}</p>
            )}
            {rec.volumes && rec.volumes > 1 && rec.avgPrice !== null && (
              <p className="text-[11px] font-medium text-muted">Ort. {formatPrice(rec.avgPrice)} / cilt</p>
            )}
          </div>
        </div>

        <p className="mt-3 border-l-4 border-[var(--mag-cover-bg)] bg-bg px-2.5 py-2 text-xs leading-relaxed text-muted">
          <b className="font-extrabold text-ink">Neden sana uygun?</b> {rec.reason}
        </p>

        {(rec.moodTag || rec.genres.length > 0) && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {rec.moodTag && <span className="mag-badge mag-badge-yl !px-1.5 !py-0.5 !text-[10px]">{rec.moodTag}</span>}
            {rec.genres.slice(0, 2).map((g) => (
              <span key={g} className="mag-badge mag-badge-muted !px-1.5 !py-0.5 !text-[10px]">
                {g}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-3.5">
          <Link href={`/seri/${rec.slug}`} className="btn-primary w-full text-xs">
            Fiyatları ve ciltleri gör →
          </Link>
        </div>
      </li>
    );
  }

  const stText = globalStatusLabel(rec.globalStatus);
  const subBadge = [rec.startYear ? String(rec.startYear) : null, stText, rec.volumes ? `${rec.volumes} cilt` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="mag-panel flex flex-col p-3.5 sm:p-4">
      <div className="flex gap-3">
        <Link href={rec.searchHref} className="mag-cv w-20 shrink-0 !border-2 sm:w-22">
          <Cover title={rec.title} url={rec.coverUrl} fillContainer sizes="88px" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mag-badge mag-badge-info !px-1.5 !py-0.5 !text-[10px]">Dünya / Yeni</span>
            {(subBadge || rec.estimatedInfo) && (
              <span className="mag-badge mag-badge-muted !px-1.5 !py-0.5 !text-[10px]">
                {subBadge || rec.estimatedInfo}
              </span>
            )}
          </div>
          <Link
            href={rec.searchHref}
            className="mt-1.5 block line-clamp-2 font-display text-base leading-snug hover:underline"
          >
            {rec.title}
          </Link>
          {rec.altTitle && <p className="mt-0.5 truncate text-xs font-medium text-muted">{rec.altTitle}</p>}
          {rec.averageScore && (
            <p className="mt-1.5 text-xs font-extrabold text-ink">AniList Puanı: {rec.averageScore}/100</p>
          )}
          <p className="mt-1 text-[11px] font-medium text-muted">Türkiye kataloğunda henüz stokta değil</p>
        </div>
      </div>

      <p className="mt-3 border-l-4 border-[var(--mag-bu-ink)] bg-bg px-2.5 py-2 text-xs leading-relaxed text-muted">
        <b className="font-extrabold text-ink">Neden sana uygun?</b> {rec.reason}
      </p>

      {(rec.moodTag || rec.genres.length > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {rec.moodTag && <span className="mag-badge mag-badge-yl !px-1.5 !py-0.5 !text-[10px]">{rec.moodTag}</span>}
          {rec.genres.slice(0, 2).map((g) => (
            <span key={g} className="mag-badge mag-badge-muted !px-1.5 !py-0.5 !text-[10px]">
              {g}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-3.5">
        <Link href={rec.searchHref} className="glass-btn flex-1 justify-center px-3 py-2 text-xs">
          Mangastik&apos;te ara →
        </Link>
        {rec.anilistUrl && (
          <a
            href={rec.anilistUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-btn px-2.5 py-2 text-xs"
            title="AniList sayfasını aç"
          >
            AniList ↗
          </a>
        )}
      </div>
    </li>
  );
}

/** Yapay zeka destekli, canlı katalog + dünya mangalarını birleştiren sohbet tabanlı Manga Öneri Asistanı. */
export function MangaAssistant({
  aiStatus,
  liveSeriesCount,
  libraryCount,
  isAdmin,
}: {
  aiStatus: PublicAiStatus;
  liveSeriesCount: number;
  libraryCount: number;
  isAdmin: boolean;
}) {
  const [scope, setScope] = useState<AssistantScope>("all");
  const [status, setStatus] = useState<AssistantStatusPref>("any");
  const [maxBudgetTl, setMaxBudgetTl] = useState<number | null>(null);
  const [useLibrary, setUseLibrary] = useState(libraryCount > 0);

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (messages.length > 0 || loading) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [messages.length, loading]);

  async function sendMessage(rawText: string, overrideScope?: AssistantScope, baseHistory?: UiMessage[]) {
    const text = rawText.trim();
    if (!text || loading || !aiStatus.ready) return;

    const effectiveScope = overrideScope ?? scope;
    const historyBase = baseHistory ?? messages;
    const userMsg: UiMessage = { id: `u-${Date.now()}`, role: "user", content: text };
    const nextHistory = [...historyBase, userMsg];

    setMessages(nextHistory);
    setInput("");
    setError(null);
    setLastPrompt(text);
    setLoading(true);

    try {
      const apiMessages = nextHistory.slice(-10).map((m) => {
        if (m.role === "assistant" && m.recommendations.length > 0) {
          const picked = m.recommendations.map((r) => r.title).join(", ");
          return { role: m.role, content: `${m.content}\n[Önerilen seriler: ${picked}]` };
        }
        return { role: m.role, content: m.content };
      });
      const res = await fetch("/api/asistan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          scope: effectiveScope,
          status,
          maxBudgetTl,
          useLibrary: libraryCount > 0 && useLibrary,
        }),
      });
      const data = (await res.json().catch(() => null)) as (AssistantResponse & { error?: string }) | null;
      if (!res.ok || !data || data.error) {
        setError(data?.error || "Asistan şu an yanıt veremedi. Lütfen tekrar dene.");
        return;
      }

      const assistantMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
        followUps: Array.isArray(data.followUps) ? data.followUps : [],
        meta: data.meta,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setError("Bağlantı hatası oluştu. İnternet bağlantını kontrol edip tekrar dene.");
    } finally {
      setLoading(false);
    }
  }

  function retryLast() {
    if (!lastPrompt || loading) return;
    const last = messages[messages.length - 1];
    const base = last?.role === "user" ? messages.slice(0, -1) : messages;
    void sendMessage(lastPrompt, undefined, base);
  }

  function resetChat() {
    if (loading) return;
    setMessages([]);
    setError(null);
    setLastPrompt(null);
    inputRef.current?.focus();
  }

  return (
    <>
      {/* LACİVERT ŞERİT BAŞLIK */}
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Öneri Asistanı" }]}
        eyebrow={
          <>
            <span className="mag-badge mag-badge-preorder">YAPAY ZEKA DESTEKLİ</span>
            <span className="mag-badge border-white/40 bg-white/10 text-white">
              Canlı TR Kataloğu ({liveSeriesCount} seri) + Dünya Mangaları
            </span>
          </>
        }
        title="Manga Öneri Asistanı"
        subtitle="Sabit listeler yok. Sevdiğin serileri, ruh halini, bütçeni veya yeni çıkan seri arayışını doğal dille yaz; yapay zeka hem güncel dünya mangalarını hem de canlı Türkiye fiyatlarını inceleyip sana özel önersin."
        actions={
          messages.length > 0 ? (
            <button type="button" onClick={resetChat} disabled={loading} className="mag-in1 text-xs disabled:opacity-50">
              ↻ Yeni sohbet
            </button>
          ) : undefined
        }
      />

      {/* ASİSTAN ÇALIŞMA ALANI — BEYAZ KÂĞIT */}
      <PageBand tone="wh" innerClassName="space-y-5">
        {!aiStatus.ready ? (
          <div className="mx-auto max-w-3xl mag-panel-hard p-6 sm:p-8 space-y-4">
            <span className="mag-badge mag-badge-yl">KURULUM BEKLENİYOR</span>
            <h2 className="mag-section-h2">Yapay Zeka Öneri Asistanı hazırlanıyor</h2>
            <p className="text-sm leading-relaxed text-muted">
              {aiStatus.enabled
                ? "Öneri Asistanı sabit site dosyalarından hazır öneri yapmak yerine gerçek yapay zeka ve canlı veritabanı ile çalışır. Şu an sunucuda aktif bir yapay zeka API anahtarı tanımlanmamış."
                : "Öneri Asistanı şu an yönetici tarafından geçici olarak kapatılmış."}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {isAdmin && (
                <Link href="/yonetim/asistan" className="btn-primary text-xs sm:text-sm">
                  Yönetim Panelinden AI Anahtarını Bağla →
                </Link>
              )}
              <Link href="/kesfet" className="glass-btn px-4 py-2 text-xs sm:text-sm">
                Canlı kataloğu Keşfet sayfasında incele →
              </Link>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-5">
            {/* KAPSAM VE HIZLI KISIT ŞERİDİ */}
            <div className="mag-panel p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Öneri kapsamı">
                  <button
                    type="button"
                    onClick={() => setScope("all")}
                    className={`tab text-xs ${scope === "all" ? "tab-on" : ""}`}
                  >
                    Tüm Mangalar (Dünya + TR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope("tr_stock")}
                    className={`tab text-xs ${scope === "tr_stock" ? "tab-on" : ""}`}
                  >
                    Sadece TR Stokta
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="asistan-durum">
                    Yayın durumu
                  </label>
                  <select
                    id="asistan-durum"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AssistantStatusPref)}
                    className="mag-select !py-1 md:!min-h-9 md:text-xs"
                  >
                    <option value="any">Durum: Tümü</option>
                    <option value="completed">Tamamlanmış</option>
                    <option value="ongoing">Devam eden</option>
                    <option value="oneshot">Tek ciltlik</option>
                  </select>

                  <label className="sr-only" htmlFor="asistan-butce">
                    Bütçe
                  </label>
                  <select
                    id="asistan-butce"
                    value={maxBudgetTl ?? ""}
                    onChange={(e) => setMaxBudgetTl(e.target.value ? Number(e.target.value) : null)}
                    className="mag-select !py-1 md:!min-h-9 md:text-xs"
                  >
                    {BUDGET_OPTIONS.map((b) => (
                      <option key={b.label} value={b.value ?? ""}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs text-muted">
                <span>
                  {scope === "all"
                    ? "Yarın çıkacak yeni mangalar dahil tüm serileri önerir; Mangastik'te olanların canlı TR fiyatını otomatik bağlar."
                    : "Yalnızca şu an Türkiye kitapçılarında stokta ve canlı fiyatı bulunan Mangastik serilerinden önerir."}
                </span>
                {libraryCount > 0 && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-ink">
                    <input
                      type="checkbox"
                      checked={useLibrary}
                      onChange={(e) => setUseLibrary(e.target.checked)}
                    />
                    Kitaplığıma göre kişiselleştir ({libraryCount} seri)
                  </label>
                )}
              </div>
            </div>

            {/* SOHBET ALANI */}
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="mag-panel bg-[var(--mag-yl-bg)] p-4 sm:p-5">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--mag-yl-ink)]">
                    Nasıl sorabilirsin?
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink">
                    Sevdiğin 2–3 manga veya animeyi söyle, &ldquo;bütçem 1.200 TL&rdquo; de, &ldquo;yeni çıkan bilim kurgu mangaları
                    neler?&rdquo; diye sor veya aklındaki atmosferi tarif et. Asistan sabit listeler yerine canlı kaynaklarla sana
                    özel yanıt hazırlar.
                  </p>
                </div>

                <div>
                  <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-muted">
                    Örnek başlangıç soruları — tıkla veya aşağıdan kendi sorunu yaz
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.text}
                        type="button"
                        onClick={() => void sendMessage(item.text)}
                        disabled={loading}
                        className="mag-panel group flex cursor-pointer flex-col items-start gap-1.5 p-3.5 text-left transition-colors hover:bg-[var(--mag-yl-bg)] disabled:opacity-50"
                      >
                        <span className="mag-badge mag-badge-preorder !px-1.5 !py-0.5 !text-[10px]">{item.tag}</span>
                        <span className="text-sm font-bold leading-snug text-ink group-hover:underline">
                          &ldquo;{item.text}&rdquo;
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5" aria-live="polite">
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-2xl break-words border-[2.5px] border-[var(--mag-border)] bg-[var(--mag-bot-bg)] px-4 py-3 text-sm font-medium leading-relaxed text-white sm:text-[15px]">
                        <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-[var(--mag-yellow)]">
                          Sen
                        </span>
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  ) : (
                    <article key={msg.id} className="mag-panel min-w-0 space-y-4 break-words p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-line pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mag-badge mag-badge-ink">Öneri Asistanı</span>
                          {msg.meta && (
                            <span className="text-[11px] font-bold text-muted">{msg.meta.providerLabel} AI</span>
                          )}
                        </div>
                        {msg.meta && (
                          <div className="flex flex-wrap gap-1.5">
                            <span className="mag-badge mag-badge-muted !px-1.5 !py-0.5 !text-[10px]">
                              Canlı TR ({msg.meta.catalogSize} seri)
                            </span>
                            {msg.meta.usedLiveAniList && (
                              <span className="mag-badge mag-badge-info !px-1.5 !py-0.5 !text-[10px]">Canlı AniList</span>
                            )}
                            {msg.meta.usedWebSearch && (
                              <span className="mag-badge mag-badge-ok !px-1.5 !py-0.5 !text-[10px]">Canlı Web</span>
                            )}
                            {msg.meta.personalized && (
                              <span className="mag-badge mag-badge-yl !px-1.5 !py-0.5 !text-[10px]">Kitaplığına göre</span>
                            )}
                          </div>
                        )}
                      </div>

                      <FormattedReply text={msg.content} />

                      {msg.recommendations.length > 0 && (
                        <ul
                          className={`grid grid-cols-1 gap-4 pt-1 ${
                            msg.recommendations.length === 1
                              ? "max-w-md"
                              : msg.recommendations.length === 2
                                ? "sm:grid-cols-2"
                                : "sm:grid-cols-2 lg:grid-cols-3"
                          }`}
                        >
                          {msg.recommendations.map((rec) => (
                            <RecommendationCard key={rec.id} rec={rec} />
                          ))}
                        </ul>
                      )}

                      {msg.followUps.length > 0 && (
                        <div className="border-t border-line pt-3">
                          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted">
                            Sohbete devam et
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {msg.followUps.map((q) => (
                              <button
                                key={q}
                                type="button"
                                disabled={loading}
                                onClick={() => void sendMessage(q)}
                                className="glass-btn px-3 py-1.5 text-left text-xs disabled:opacity-50"
                              >
                                {q} →
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  ),
                )}

                {loading && (
                  <div className="mag-panel flex items-center gap-3 p-4 text-sm font-bold text-ink" role="status">
                    <span className="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-[var(--mag-border)] border-t-transparent" aria-hidden />
                    <span>
                      Yapay zeka canlı kataloğu{scope === "all" && aiStatus.webSearch ? " ve güncel dünya mangalarını" : ""} inceliyor…
                    </span>
                  </div>
                )}

                {error && (
                  <div className="mag-panel flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-price p-4 text-sm">
                    <p className="font-bold text-price">{error}</p>
                    {lastPrompt && (
                      <button type="button" onClick={retryLast} className="glass-btn px-3 py-1.5 text-xs">
                        ↻ Tekrar dene
                      </button>
                    )}
                  </div>
                )}

                <div ref={endRef} />
              </div>
            )}

            {/* MESAJ GÖNDERME KUTUSU */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="mag-panel-hard p-3.5 sm:p-4"
            >
              <label htmlFor="asistan-girdi" className="sr-only">
                Öneri Asistanına mesajın
              </label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <textarea
                  ref={inputRef}
                  id="asistan-girdi"
                  rows={2}
                  maxLength={600}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder="Ne tarz bir manga arıyorsun? Sevdiğin serileri, atmosferi, bütçeni veya yeni çıkan isteklerini yaz…"
                  className="mag-input !min-h-[68px] flex-1 resize-none leading-snug"
                  disabled={loading}
                />
                <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <span className="text-[11px] font-medium text-muted">{input.length}/600</span>
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    className="btn-primary min-h-11 px-5 text-sm disabled:opacity-50"
                  >
                    {loading ? "Düşünüyor…" : "Asistana Sor →"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </PageBand>
    </>
  );
}
