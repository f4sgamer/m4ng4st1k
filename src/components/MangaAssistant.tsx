"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PublicAiStatus } from "@/lib/ai-config";
import type { AssistantResponse, AssistantScope, AssistantStatusPref, EnrichedRecommendation } from "@/lib/assistant";
import { formatPrice } from "@/lib/text";
import { Cover } from "./Cover";
import { PageBand } from "./PageBand";

export type AssistantShowcaseCover = {
  title: string;
  slug: string;
  coverUrl: string;
  price: number | null;
};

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

/** Keşfet içindeki sohbetin saklandığı yer: seriye girip dönünce öneriler kaybolmasın. */
const CHAT_KEY = "kesfet-sohbet";

type MoodCard = {
  title: string;
  prompt: string;
  scope?: AssistantScope;
  budget?: number | null;
};

export const MOOD_CARDS: MoodCard[] = [
  {
    title: "Karanlık ve psikolojik",
    prompt: "Karanlık atmosferli, psikolojik derinliği güçlü kısa bir seinen öner",
  },
  {
    title: "Yeni ve çok konuşulan",
    prompt: "Son dönemde yeni çıkan ve çok konuşulan güncel aksiyon mangaları hangileri?",
  },
  {
    title: "1.000 TL'ye tam seri",
    prompt: "1.000 TL bütçeyle Türkiye'de baştan sona tamamlayabileceğim bir seri arıyorum",
    scope: "tr_stock",
    budget: 1000,
  },
  {
    title: "Tek oturuşta bitsin",
    prompt: "1–5 cilt arasında biten, tek oturuşta içine çeken bir hikâye arıyorum",
  },
  {
    title: "Kafa dağıtmalık",
    prompt: "Günlük yaşam ve hafif komedi karışımı, yormayan bir manga öner",
  },
  {
    title: "Gizem ve akıl oyunları",
    prompt: "Dedektiflik, zekâ oyunları ve ters köşe dolu gizem mangaları öner",
  },
];

const FALLBACK_SIMILAR_TITLES = [
  "Chainsaw Man",
  "Berserk",
  "Vagabond",
  "Vinland Saga",
  "Jujutsu Kaisen",
  "Frieren",
  "Death Note",
  "One Piece",
];

const SURPRISE_PROMPTS = [
  "Klişelerden uzak, çoğu kişinin bilmediği ama okuyanların hayran kaldığı 3 farklı türde gizli cevher manga öner",
  "Hem çizimleriyle büyüleyen hem hikâyesiyle ters köşe yapan sürpriz 3 manga seç",
  "Son yılların en özgün ve sürükleyici, başlar başlamaz içine çeken 3 manga öner",
];

const BUDGET_CHIPS: { label: string; value: number | null }[] = [
  { label: "Serbest", value: null },
  { label: "500₺", value: 500 },
  { label: "1.000₺", value: 1000 },
  { label: "2.000₺", value: 2000 },
  { label: "3.500₺", value: 3500 },
];

const LOADING_STEPS = [
  "Canlı Türkiye kataloğu ve en ucuz mağaza fiyatları taranıyor…",
  "Güncel dünya mangaları ve AniList verileri kontrol ediliyor…",
  "Zevkine ve filtrelerine en uygun seriler seçiliyor…",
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

function RecommendationCard({
  rec,
  onAskSimilar,
  disabled,
}: {
  rec: EnrichedRecommendation;
  onAskSimilar: (title: string) => void;
  disabled: boolean;
}) {
  if (rec.inCatalog && rec.slug) {
    return (
      <li className="glass-card flex flex-col p-3.5 sm:p-4">
        <div className="flex gap-3">
          <Link href={`/seri/${rec.slug}`} className="mag-cv w-20 shrink-0 sm:w-22">
            <Cover title={rec.title} url={rec.coverUrl} fillContainer small sizes="88px" />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              href={`/seri/${rec.slug}`}
              className="block line-clamp-2 text-base leading-snug font-extrabold hover:underline"
            >
              {rec.title}
            </Link>
            <p className="mt-0.5 text-[13px] text-muted">
              {[rec.publisher, rec.volumes ? `${rec.volumes} cilt` : null, rec.completed ? "tamamlandı" : "devam ediyor"].filter(Boolean).join(", ")}
            </p>
            {rec.totalCost !== null && (
              <p className="mag-price mt-2 text-lg text-price sm:text-xl">{formatPrice(rec.totalCost)}</p>
            )}
            {rec.volumes && rec.volumes > 1 && rec.avgPrice !== null && (
              <p className="text-xs text-muted">Cilt başı {formatPrice(rec.avgPrice)}</p>
            )}
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed">
          {rec.reason}
        </p>


        <div className="mt-auto flex flex-col gap-1.5 pt-3.5">
          <Link href={`/seri/${rec.slug}`} className="btn-primary w-full text-xs">
            Fiyatları ve ciltleri gör
          </Link>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAskSimilar(rec.title)}
            className="glass-btn !min-h-8 w-full justify-center py-1 text-xs disabled:opacity-50"
          >
            Buna benzer öner
          </button>
        </div>
      </li>
    );
  }

  const stText = globalStatusLabel(rec.globalStatus);
  const subBadge = [rec.startYear ? String(rec.startYear) : null, stText, rec.volumes ? `${rec.volumes} cilt` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="glass-card flex flex-col p-3.5 sm:p-4">
      <div className="flex gap-3">
        <Link href={rec.searchHref} className="mag-cv w-20 shrink-0 sm:w-22">
          <Cover title={rec.title} url={rec.coverUrl} fillContainer sizes="88px" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            href={rec.searchHref}
            className="block line-clamp-2 text-base leading-snug font-extrabold hover:underline"
          >
            {rec.title}
          </Link>
          {rec.altTitle && <p className="mt-0.5 truncate text-[13px] text-muted">{rec.altTitle}</p>}
          {(subBadge || rec.estimatedInfo) && <p className="mt-0.5 text-[13px] text-muted">{subBadge || rec.estimatedInfo}</p>}
          {rec.averageScore && (
            <p className="mt-0.5 text-[13px] text-muted">AniList puanı {rec.averageScore}/100</p>
          )}
          <p className="mt-1 text-[13px] font-bold">Türkçesi kataloğumuzda yok</p>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed">
        {rec.reason}
      </p>


      <div className="mt-auto space-y-1.5 pt-3.5">
        <div className="flex flex-wrap gap-2">
          <Link href={rec.searchHref} className="glass-btn flex-1 justify-center px-3 py-2 text-xs">
            Mangastik&apos;te ara
          </Link>
          {rec.anilistUrl && (
            <a
              href={rec.anilistUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-btn px-2.5 py-2 text-xs"
              title="AniList sayfasını aç"
            >
              AniList
            </a>
          )}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onAskSimilar(rec.title)}
          className="glass-btn !min-h-8 w-full justify-center py-1 text-xs disabled:opacity-50"
        >
          Buna benzer öner
        </button>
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
  featuredCovers = [],
  popularTitles = [],
  initialQuery = "",
  initialScope = "all",
  initialStatus = "any",
  initialBudget = null,
  onClose,
}: {
  aiStatus: PublicAiStatus;
  liveSeriesCount: number;
  libraryCount: number;
  isAdmin: boolean;
  featuredCovers?: AssistantShowcaseCover[];
  popularTitles?: string[];
  initialQuery?: string;
  initialScope?: AssistantScope;
  initialStatus?: AssistantStatusPref;
  initialBudget?: number | null;
  /** Verilirse asistan Keşfet'in içinde çalışır: başlık sahnesi yok, sohbet sekme boyunca saklanır. */
  onClose?: () => void;
}) {
  const embedded = Boolean(onClose);
  const [scope, setScope] = useState<AssistantScope>(initialScope);
  const [status, setStatus] = useState<AssistantStatusPref>(initialStatus);
  const [maxBudgetTl, setMaxBudgetTl] = useState<number | null>(initialBudget);
  const [useLibrary, setUseLibrary] = useState(libraryCount > 0);

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const autoSentRef = useRef(false);

  const similarList = popularTitles.length >= 4 ? popularTitles : FALLBACK_SIMILAR_TITLES;

  // Yükleme metinlerini sırayla değiştir
  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % LOADING_STEPS.length);
    }, 2400);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    const end = endRef.current;
    if (!end || (messages.length === 0 && !loading)) return;
    // Uzun yanıt başından okunsun; sona kaydırınca ilk öneri ekranın üstünde kalıyordu.
    const reply = !loading && messages[messages.length - 1]?.role === "assistant" ? end.previousElementSibling : null;
    const tall = reply && reply.getBoundingClientRect().height > window.innerHeight - 180;
    (reply ?? end).scrollIntoView({ behavior: "smooth", block: tall ? "start" : "nearest" });
  }, [messages.length, loading]);

  // Ana sayfa / seri sayfası / keşfet'ten ?sor=... ile gelindiyse otomatik soruyu gönder
  useEffect(() => {
    if (autoSentRef.current || !initialQuery || !aiStatus.ready) return;
    autoSentRef.current = true;
    if (!embedded) {
      try {
        const cleanUrl = window.location.pathname;
        window.history.replaceState(null, "", cleanUrl);
      } catch {
        // ignore history errors
      }
    }
    void sendMessage(initialQuery, {
      scope: initialScope,
      status: initialStatus,
      budget: initialBudget,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, aiStatus.ready]);

  // Gömülü sohbet: soru yoksa sekmede saklı sohbeti aç, o da yoksa Keşfet'e dön.
  useEffect(() => {
    if (!onClose || initialQuery) return;
    let saved: UiMessage[] = [];
    try {
      const raw = JSON.parse(sessionStorage.getItem(CHAT_KEY) ?? "[]");
      if (Array.isArray(raw)) saved = raw;
    } catch {
      // depolama kapalı ya da bozuk
    }
    if (saved.length && aiStatus.ready) setMessages(saved);
    else onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Yalnızca yanıtlanmış sohbet saklanır; yarım kalan soru geri dönünce boşta durmasın.
    if (!embedded || messages[messages.length - 1]?.role !== "assistant") return;
    try {
      sessionStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-10)));
    } catch {
      // depolama kapalı
    }
  }, [embedded, messages]);

  async function sendMessage(
    rawText: string,
    overrides?: { scope?: AssistantScope; status?: AssistantStatusPref; budget?: number | null },
    baseHistory?: UiMessage[],
  ) {
    const text = rawText.trim();
    if (!text || loading || !aiStatus.ready) return;

    const effectiveScope = overrides?.scope ?? scope;
    const effectiveStatus = overrides?.status ?? status;
    const effectiveBudget = overrides && "budget" in overrides ? (overrides.budget ?? null) : maxBudgetTl;

    if (overrides?.scope) setScope(overrides.scope);
    if (overrides?.status) setStatus(overrides.status);
    if (overrides && "budget" in overrides) setMaxBudgetTl(overrides.budget ?? null);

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
          status: effectiveStatus,
          maxBudgetTl: effectiveBudget,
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

  function triggerSurprise() {
    const pick = SURPRISE_PROMPTS[Math.floor(Math.random() * SURPRISE_PROMPTS.length)];
    void sendMessage(pick);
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

  const hasChat = messages.length > 0;

  const composerForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void sendMessage(input);
      }}
      className="mag-panel-hard overflow-hidden"
    >
      <div className="space-y-3 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label htmlFor="asistan-girdi" className="font-bold">
            {hasChat ? "Başka ne istersin?" : "Ne okumak istiyorsun?"}
          </label>
          {libraryCount > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={useLibrary}
                onChange={(e) => setUseLibrary(e.target.checked)}
                className="accent-accent2"
              />
              Kitaplığıma göre ({libraryCount} seri)
            </label>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <textarea
            ref={inputRef}
            id="asistan-girdi"
            rows={hasChat ? 2 : 3}
            maxLength={600}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder={
              hasChat
                ? "Örn: Daha kısa olsun, ya da sadece Türkiye'de stokta olanları göster…"
                : "Örn: Berserk ve Vinland Saga sevdim, 1.500 TL altı tamamlanmış sürükleyici bir seri öner…"
            }
            className="mag-input !min-h-[76px] flex-1 resize-none leading-snug"
            disabled={loading}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
            <div className="flex w-full gap-2 sm:w-auto">
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="btn-primary min-h-11 flex-1 px-5 text-sm disabled:opacity-50 sm:flex-none"
              >
                {loading ? "Düşünüyor…" : "Öneri Al"}
              </button>
              {!hasChat && (
                <button
                  type="button"
                  onClick={triggerSurprise}
                  disabled={loading}
                  className="glass-btn min-h-11 shrink-0 px-3.5 text-xs font-extrabold disabled:opacity-50"
                  title="Rastgele sürpriz manga önerisi iste"
                >
                  Beni Şaşırt
                </button>
              )}
            </div>
            <span className="text-[11px] font-medium text-muted">{input.length}/600</span>
          </div>
        </div>

        {/* Satır içi hızlı filtreler */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Öneri kapsamı">
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`tab text-xs ${scope === "all" ? "tab-on" : ""}`}
            >
              Dünya + TR
            </button>
            <button
              type="button"
              onClick={() => setScope("tr_stock")}
              className={`tab text-xs ${scope === "tr_stock" ? "tab-on" : ""}`}
            >
              Sadece TR Stok
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold text-muted">Bütçe:</span>
            {BUDGET_CHIPS.map((b) => {
              const active = maxBudgetTl === b.value;
              return (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => setMaxBudgetTl(b.value)}
                  className={`min-h-10 cursor-pointer rounded-xl border-2 px-3 py-1 text-xs font-extrabold transition-colors md:min-h-0 md:px-2 md:py-0.5 md:text-[11px] ${
                    active
                      ? "border-[var(--mag-border)] bg-[var(--mag-yellow)] text-[#15152b]"
                      : "border-line bg-bg text-muted hover:border-[var(--mag-border)] hover:text-ink"
                  }`}
                >
                  {b.label}
                </button>
              );
            })}

            <label className="sr-only" htmlFor="asistan-durum">
              Yayın durumu
            </label>
            <select
              id="asistan-durum"
              value={status}
              onChange={(e) => setStatus(e.target.value as AssistantStatusPref)}
              className="mag-select !min-h-10 !py-0.5 text-base md:!min-h-8 md:text-xs"
            >
              <option value="any">Durum: Tümü</option>
              <option value="completed">Tamamlanmış</option>
              <option value="ongoing">Devam eden</option>
              <option value="oneshot">Tek ciltlik</option>
            </select>
          </div>
        </div>
      </div>
    </form>
  );

  const chatFlow = (
    <>
    <div className="space-y-5" aria-live="polite">
      {messages.map((msg) =>
        msg.role === "user" ? (
          <div key={msg.id} className="flex justify-end">
            <div className="max-w-2xl break-words rounded-xl bg-[var(--mag-bu-bg)] px-4 py-3 text-[15px] leading-relaxed text-[var(--mag-bu-ink)]">
              <p className="whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ) : (
          <article key={msg.id} className="mag-panel min-w-0 scroll-mt-20 scroll-mb-24 space-y-4 break-words p-4 sm:p-5">
            {msg.meta?.recognized && msg.meta.recognized.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="text-muted">Tanınan manga:</span>
                {msg.meta.recognized.map((r) =>
                  r.href ? (
                    <a
                      key={r.title}
                      href={r.href}
                      {...(r.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="mag-badge mag-badge-info !px-1.5 !py-0.5 !text-[10px] hover:underline"
                    >
                      {r.title}
                    </a>
                  ) : (
                    <span key={r.title} className="mag-badge mag-badge-info !px-1.5 !py-0.5 !text-[10px]">
                      {r.title}
                    </span>
                  ),
                )}
              </div>
            )}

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
                  <RecommendationCard
                    key={rec.id}
                    rec={rec}
                    disabled={loading}
                    onAskSimilar={(title) =>
                      void sendMessage(
                        `${title} çok ilgimi çekti! Ona benzer atmosferde ama farklı 3 manga daha öner.`,
                      )
                    }
                  />
                ))}
              </ul>
            )}

            {msg.followUps.length > 0 && (
              <div className="border-t border-line pt-3">
                <p className="mb-2 text-[11px] font-extrabold text-muted">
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
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </article>
        ),
      )}

      {loading && (
        <div className="mag-panel space-y-4 p-4 sm:p-5" role="status">
          <div className="flex items-center gap-3 text-sm font-extrabold text-ink">
            <span
              className="inline-block size-4 shrink-0 animate-spin rounded-full border border-[var(--glass-border)] border-t-transparent"
              aria-hidden
            />
            <span>{LOADING_STEPS[loadingStep]}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-2xl border border-line bg-bg p-3 animate-pulse">
                <div className="flex gap-3">
                  <div className="h-24 w-16 shrink-0 bg-line" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 w-16 bg-line" />
                    <div className="h-4 w-3/4 bg-line" />
                    <div className="h-3 w-1/2 bg-line" />
                  </div>
                </div>
                <div className="mt-3 h-10 w-full bg-line" />
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mag-panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="font-bold text-price">{error}</p>
          {lastPrompt && (
            <button type="button" onClick={retryLast} className="glass-btn px-3 py-1.5 text-xs">
              Tekrar dene
            </button>
          )}
        </div>
      )}

      <div ref={endRef} />
    </div>

    {composerForm}
    </>
  );

  const page = (
    <>
      {/* MANGA DERGİSİ KAHRAMAN SAHNESİ */}
      <section className="mag-ast-hero">
        <div className="mag-in py-7 sm:py-9">
          <nav aria-label="Konum" className="mag-crumb text-white/80">
            <Link href="/">Ana sayfa</Link>
            <span aria-hidden>/</span>
            <span className="font-extrabold text-white">Öneri Asistanı</span>
          </nav>

          <div className="mt-4 grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
            <div className="space-y-3">
              <h1 className="mag-page-h1 text-white">
                Ne okusam?
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-[15.5px]">
                Sevdiğin serileri, canının ne çektiğini ya da bütçeni yaz. Yapay zeka asistanı {liveSeriesCount} Türkçe
                seri arasından seçip fiyatıyla önersin.
              </p>

              {hasChat && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={resetChat}
                    disabled={loading}
                    className="mag-in1 text-xs disabled:opacity-50"
                  >
                    Yeni sohbet başlat
                  </button>
                </div>
              )}
            </div>

            {/* Sağ: Canlı katalog kapakları */}
            {featuredCovers.length > 0 && (
              <div className="hidden flex-col items-end gap-3 lg:flex" aria-hidden>
                <div className="flex items-end justify-end pr-2">
                  {featuredCovers.slice(0, 3).map((c, idx) => {
                    const tilt = idx === 0 ? "-rotate-6 translate-y-2" : idx === 1 ? "z-10 -mx-3" : "rotate-6 translate-y-2";
                    return (
                      <Link
                        key={c.slug}
                        href={`/seri/${c.slug}`}
                        tabIndex={-1}
                        className={`block w-24 shrink-0 rounded-lg border-2 border-white bg-[#15152b] ${tilt}`}
                      >
                        <div className="aspect-[2/3] relative overflow-hidden">
                          <Cover title={c.title} url={c.coverUrl} fillContainer small sizes="96px" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ASİSTAN ÇALIŞMA ALANI */}
      <PageBand tone="wh" innerClassName="space-y-6">
        {!aiStatus.ready ? (
          <div className="mx-auto max-w-3xl mag-panel-hard space-y-4 p-6 sm:p-8">
            <h2 className="mag-section-h2">Öneri Asistanı şu an kapalı</h2>
            <p className="text-sm leading-relaxed text-muted">
              {aiStatus.enabled
                ? "Asistan henüz bir yapay zeka hizmetine bağlı değil. O zamana kadar serileri tür ve bütçeye göre Keşfet sayfasından süzebilirsin."
                : "Yönetici tarafından geçici olarak kapatıldı. Serileri tür ve bütçeye göre Keşfet sayfasından süzebilirsin."}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {isAdmin && (
                <Link href="/yonetim/asistan" className="btn-primary text-xs sm:text-sm">
                  Yönetim panelinden anahtar ekle
                </Link>
              )}
              <Link href="/kesfet" className="glass-btn px-4 py-2 text-xs sm:text-sm">
                Keşfet sayfasına git
              </Link>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-6">
            {/* BOŞ DURUM: Önce doğrudan sohbet kutusu, hemen altında renkli ruh hali kartları ve sevdiğin seriler */}
            {!hasChat ? (
              <>
                {composerForm}

                <div className="grid gap-x-12 gap-y-8 pt-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                {/* Hazır sorular */}
                <section aria-labelledby="ruh-hali-baslik">
                  <h2 id="ruh-hali-baslik" className="mag-section-h2 mb-3">Hazır sorular</h2>
                  <ul>
                    {MOOD_CARDS.map((card) => (
                      <li key={card.title}>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            void sendMessage(card.prompt, {
                              ...(card.scope ? { scope: card.scope } : {}),
                              ...(card.budget !== undefined ? { budget: card.budget } : {}),
                            })
                          }
                          className="mag-ast-mood"
                        >
                          <b className="block text-base font-bold">{card.title}</b>
                          <span className="block text-sm leading-snug text-muted">{card.prompt}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Sevdiğin seriye benzer bul */}
                <section aria-labelledby="benzer-bul-baslik" className="space-y-3">
                  <h2 id="benzer-bul-baslik" className="mag-section-h2">Şuna benzesin</h2>
                  <div className="flex flex-wrap gap-2">
                    {similarList.map((title) => (
                      <button
                        key={title}
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          void sendMessage(
                            `${title} serisini çok sevdim; ona benzer atmosferde ama farklı 3–4 manga önerir misin?`,
                          )
                        }
                        className="glass-btn !min-h-9 px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                </section>
                </div>
              </>
            ) : (
              chatFlow
            )}
          </div>
        )}
      </PageBand>
    </>
  );

  if (!embedded) return page;
  return (
    <section className="kf-chat" aria-labelledby="kf-sohbet">
      <div className="mag-hd">
        <h2 id="kf-sohbet">Asistanın önerileri</h2>
        <button type="button" className="kf-more" onClick={onClose}>Keşfet&apos;e dön</button>
      </div>
      {hasChat && <div className="space-y-6">{chatFlow}</div>}
    </section>
  );
}
