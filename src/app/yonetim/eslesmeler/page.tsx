import Link from "next/link";
import { adminAiStats, adminPendingUnified, PER } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { QuickVolumeLink } from "@/components/QuickVolumeLink";
import { getAiSettings, maskApiKey, recentAiLogs, resolveActiveEngine } from "@/ingest/ai-matcher";
import { requireAdmin } from "@/lib/auth";
import { formatPrice, volumeName } from "@/lib/text";
import { approve, createPageFromListing, reject, runAiNow, saveAiSettings, undoAiAction } from "../islemler";

const ENGINE_LABEL: Record<string, string> = {
  builtin: "Yerleşik Akıllı AI (+ AniList)",
  gemini: "Google Gemini AI",
  openai: "OpenAI / Uyumlu AI",
  manual: "Yönetici (1-Tık)",
};

const ACTION_META: Record<string, { label: string; cls: string }> = {
  matched: { label: "Eşleştirdi", cls: "mag-badge-ok" },
  created_volume: { label: "Yeni Cilt Sayfası Açtı", cls: "mag-badge-info" },
  created_series: { label: "Yeni Seri & Sayfa Açtı", cls: "mag-badge-preorder" },
  rejected: { label: "Manga Değil (Gizlendi)", cls: "mag-badge-muted" },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const tab = p.sekme === "gecmis" ? "gecmis" : "bekleyen";
  const page = Math.max(1, Math.min(9999, Number(p.sayfa) || 1));
  const q = typeof p.q === "string" ? p.q.trim().slice(0, 80) : "";

  const [cfg, stats, list, logs] = await Promise.all([
    getAiSettings(),
    adminAiStats(),
    tab === "bekleyen" ? adminPendingUnified(page, q) : Promise.resolve([]),
    tab === "gecmis" ? recentAiLogs(50) : Promise.resolve([]),
  ]);

  const active = resolveActiveEngine(cfg);
  const maskedKey = maskApiKey(cfg.apiKey);
  const total = list[0]?.total ?? 0;

  const pageUrl = (n: number) => {
    const sp = new URLSearchParams();
    if (n > 1) sp.set("sayfa", String(n));
    if (q) sp.set("q", q);
    const qs = sp.toString();
    return qs ? `/yonetim/eslesmeler?${qs}` : "/yonetim/eslesmeler";
  };

  return (
    <div className="space-y-6">
      {/* 1. TEK BAKIŞTA AI OTOMASYON KONTROL MERKEZİ */}
      <section className="mag-panel-hard p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mag-section-h2">Yapay Zeka Otomatik Eşleştirme</h2>
              <span className={`mag-badge ${cfg.autoEnabled ? "mag-badge-ok" : "mag-badge-muted"}`}>
                {cfg.autoEnabled ? "Tam Otomasyon Aktif" : "Otomasyon Kapalı"}
              </span>
              <span className="mag-badge mag-badge-info">{ENGINE_LABEL[active.engine]}</span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Mağazalardan gelen eşleşmemiş mangaları yapay zeka otomatik olarak mevcut ciltlere bağlar, katalogda olmayan yeni mangalar için{" "}
              <b className="text-ink">özel seri ve cilt sayfası açar</b>, manga dışı ürünleri gizler. Her taramada ve 30 dakikada bir kendiliğinden çalışır.
            </p>
          </div>

          <AdminForm
            action={runAiNow}
            submit="⚡ Yapay Zekayı Şimdi Çalıştır"
            pendingText="Yapay zeka eşleştiriyor…"
            values={{ adet: cfg.batchLimit }}
            className="flex flex-col items-start gap-2 sm:items-end"
          />
        </div>

        {/* 3 Net Sayaç */}
        <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-bg/50 p-3.5">
            <dt className="text-xs font-bold text-muted">Bekleyen Ürün</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">{stats.pendingTotal}</dd>
            <p className="mt-0.5 text-[11px] text-muted">Otomasyon sırasındaki veya onay bekleyenler</p>
          </div>
          <div className="rounded-2xl border border-line bg-bg/50 p-3.5">
            <dt className="text-xs font-bold text-muted">AI Eşleştirdi (30 gün)</dt>
            <dd className="mt-0.5 font-display text-2xl text-drop">{stats.matched30}</dd>
            <p className="mt-0.5 text-[11px] text-muted">Mevcut cilt sayfalarına bağlananlar</p>
          </div>
          <div className="rounded-2xl border border-line bg-bg/50 p-3.5">
            <dt className="text-xs font-bold text-muted">AI Yeni Sayfa Açtı (30 gün)</dt>
            <dd className="mt-0.5 font-display text-2xl text-accent2">{stats.createdPages30}</dd>
            <p className="mt-0.5 text-[11px] text-muted">
              Otomatik açılan seri/cilt sayfaları{stats.rejected30 ? ` · ${stats.rejected30} manga dışı gizlendi` : ""}
            </p>
          </div>
        </dl>

        {/* Son Çalışma Özeti */}
        {cfg.lastRunSummary && (
          <p className="mt-4 border-l-4 border-l-accent2 bg-bg/50 px-3 py-2 text-xs font-semibold text-ink">
            <span className="text-muted">Son çalışma{stats.lastRunAt ? ` (${stats.lastRunAt})` : ""}: </span>
            {cfg.lastRunSummary}
          </p>
        )}

        {/* Basit Aç/Kapa Otomasyon Ayarları */}
        <div className="mt-4 border-t border-line pt-4">
          <AdminForm action={saveAiSettings} submit="Ayarları Kaydet" variant="secondary" className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="oto" value="1" defaultChecked={cfg.autoEnabled} className="size-4 accent-accent2" />
              Tam otomasyon (otomatik çalış)
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="sayfa_ac" value="1" defaultChecked={cfg.autoCreatePages} className="size-4 accent-accent2" />
              Yeni mangalara otomatik özel sayfa aç
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="gizle" value="1" defaultChecked={cfg.autoRejectNonManga} className="size-4 accent-accent2" />
              Manga dışını otomatik gizle
            </label>
          </AdminForm>

          {/* İsteğe Bağlı Gelişmiş LLM Ayarları (Varsayılan Kapalı — Kalabalık Yapmaz) */}
          <details className="mt-4 rounded-2xl border border-line bg-bg/40 p-3.5">
            <summary className="cursor-pointer text-xs font-extrabold text-ink">
              ⚙️ Gelişmiş: Harici Yapay Zeka Anahtarı (İsteğe Bağlı — Gemini / OpenAI){" "}
              {maskedKey || active.fromEnv ? (
                <span className="ml-1.5 mag-badge mag-badge-ok">Bağlı</span>
              ) : (
                <span className="ml-1.5 mag-badge mag-badge-muted">Anahtarsız Yerleşik AI Aktif</span>
              )}
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Hiçbir API anahtarı girmeseniz bile <b>Yerleşik Akıllı AI + AniList</b> motoru otomatik çalışır. İsterseniz ücretsiz{" "}
              <b className="text-ink">Google Gemini</b> veya <b className="text-ink">OpenAI / Groq</b> API anahtarı ekleyerek daha karmaşık
              başlıklarda ve otomatik Türkçe özet üretiminde yapay zekayı güçlendirebilirsiniz.
            </p>
            <AdminForm action={saveAiSettings} submit="AI Motorunu Kaydet" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input type="hidden" name="oto" value={cfg.autoEnabled ? "1" : "0"} />
              <input type="hidden" name="sayfa_ac" value={cfg.autoCreatePages ? "1" : "0"} />
              <input type="hidden" name="gizle" value={cfg.autoRejectNonManga ? "1" : "0"} />

              <label>
                <span className="adm-lab">AI Motoru</span>
                <select name="saglayici" defaultValue={cfg.provider} className="adm-in w-full">
                  <option value="auto">Otomatik (Anahtar varsa LLM, yoksa Yerleşik)</option>
                  <option value="builtin">Yalnızca Yerleşik Akıllı AI (Ücretsiz)</option>
                  <option value="gemini">Google Gemini (gemini-4-hydrogen)</option>
                  <option value="openai">OpenAI / Uyumlu (GPT, Groq, OpenRouter)</option>
                </select>
              </label>

              <label>
                <span className="adm-lab">
                  API Anahtarı {maskedKey ? `(Kayıtlı: ${maskedKey})` : active.fromEnv ? "(Sunucu ortamından aktif)" : "(İsteğe bağlı)"}
                </span>
                <input
                  name="anahtar"
                  type="password"
                  autoComplete="off"
                  placeholder={maskedKey ? "Değiştirmek için yeni anahtar girin" : "AIza... veya sk-..."}
                  className="adm-in w-full font-mono md:text-xs"
                />
              </label>

              <label>
                <span className="adm-lab">Model (boşsa varsayılan)</span>
                <input
                  name="model"
                  defaultValue={cfg.model ?? ""}
                  placeholder="gemini-4-hydrogen veya gpt-6-luna"
                  className="adm-in w-full font-mono md:text-xs"
                />
              </label>

              <label>
                <span className="adm-lab">Özel API Adresi (sadece OpenAI-uyumlu için)</span>
                <input
                  name="url"
                  defaultValue={cfg.apiBaseUrl ?? ""}
                  placeholder="https://api.openai.com/v1"
                  className="adm-in w-full font-mono md:text-xs"
                />
              </label>

              <label>
                <span className="adm-lab">Güven Eşiği (%)</span>
                <input
                  name="guven"
                  type="number"
                  min={60}
                  max={99}
                  defaultValue={Math.round(cfg.minConfidence * 100)}
                  className="adm-in w-full"
                />
              </label>

              <label>
                <span className="adm-lab">Tek Seferde İşlenecek Ürün</span>
                <input
                  name="toplu"
                  type="number"
                  min={10}
                  max={200}
                  defaultValue={cfg.batchLimit}
                  className="adm-in w-full"
                />
              </label>

              {maskedKey && (
                <label className="flex min-h-9 items-center gap-2 text-xs font-bold text-price sm:col-span-2 lg:col-span-3">
                  <input type="checkbox" name="anahtar_sil" value="1" className="size-4 accent-accent2" />
                  Kayıtlı API anahtarını kaldır (yerleşik AI&apos;ya dön)
                </label>
              )}
            </AdminForm>
          </details>
        </div>
      </section>

      {/* 2. İKİ SADE SEKME: BEKLEYENLER vs AI İŞLEM GEÇMİŞİ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Eşleştirme görünümü" className="mag-tabs">
          <Link
            href="/yonetim/eslesmeler"
            aria-current={tab === "bekleyen" ? "page" : undefined}
            className={`tab text-xs sm:text-sm ${tab === "bekleyen" ? "tab-on" : ""}`}
          >
            Bekleyenler ({stats.pendingTotal})
          </Link>
          <Link
            href="/yonetim/eslesmeler?sekme=gecmis"
            aria-current={tab === "gecmis" ? "page" : undefined}
            className={`tab text-xs sm:text-sm ${tab === "gecmis" ? "tab-on" : ""}`}
          >
            AI İşlem Geçmişi ({stats.totalLogs})
          </Link>
        </nav>

        {tab === "bekleyen" && (
          <form className="mag-sf w-full max-w-sm">
            <input name="q" defaultValue={q} placeholder="Ürün, yayınevi veya mağaza ara…" aria-label="Bekleyen ürün ara" />
            <button type="submit">Ara</button>
          </form>
        )}
      </div>

      {/* SEKME 1: SADE BEKLEYENLER LİSTESİ */}
      {tab === "bekleyen" ? (
        list.length === 0 ? (
          <div className="mag-panel p-8 text-center">
            <p className="font-display text-xl text-ink">
              {q ? "Bu aramaya uyan bekleyen ürün yok." : "Harika! Bekleyen eşleşmemiş ürün kalmadı."}
            </p>
            <p className="mt-1 text-sm text-muted">
              {q
                ? "Arama filtresini temizleyip tüm listeye dönebilirsin."
                : "Yeni mağaza taramalarında gelen ürünler yapay zeka tarafından otomatik eşleştirilecek."}
            </p>
            {q && (
              <Link href="/yonetim/eslesmeler" className="glass-btn mt-4 text-xs">
                Aramayı Temizle
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <ul className="space-y-3.5">
              {list.map((l) => {
                const best = l.candidates[0] ?? null;
                return (
                  <li key={l.id} className="mag-panel p-4 sm:p-5">
                    {/* Ürün Başlığı & Fiyat */}
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <a
                          href={/^https:/.test(l.url) ? l.url : "#"}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="text-base font-extrabold underline underline-offset-4 hover:text-accent2"
                        >
                          {l.title} ↗
                        </a>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                          <span className="mag-badge mag-badge-muted">{l.store}</span>
                          {l.publisher && <span>{l.publisher}</span>}
                          {!l.inStock && <span className="mag-badge mag-badge-new">Stok Dışı</span>}
                        </p>
                      </div>
                      <span className="mag-price shrink-0 text-lg text-price">{formatPrice(l.price)}</span>
                    </div>

                    {/* Sistem Önerisi (Varsa tek net kutu) */}
                    {best && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-yl-bg)] p-3 text-[var(--mag-yl-ink)]">
                        <div className="min-w-0 text-sm">
                          <span className="text-xs font-extrabold opacity-80">Önerilen Cilt</span>
                          <p className="mt-0.5 font-extrabold">
                            <Link href={`/manga/${best.slug}`} target="_blank" className="underline underline-offset-2">
                              {volumeName(best.title, best.number, best.label)}
                            </Link>{" "}
                            <span className="mag-badge mag-badge-ink ml-1">%{Math.round(best.score * 100)} uyum</span>
                          </p>
                          <p className="mt-0.5 text-xs font-semibold opacity-85">
                            {best.publisher}
                            {best.price !== null && <> · Sitede en ucuz {formatPrice(best.price)}</>}
                          </p>
                        </div>
                        <AdminForm
                          action={approve}
                          submit="✓ Buna Bağla"
                          pendingText="Bağlanıyor…"
                          values={{ ilan: l.id, cilt: best.volumeId }}
                        />
                      </div>
                    )}

                    {/* 3 Net Tek-Tık Aksiyon */}
                    <div className="mt-3.5 flex flex-wrap items-center gap-2.5 border-t border-line pt-3">
                      <AdminForm
                        action={createPageFromListing}
                        submit="+ Yeni Sayfa Aç"
                        pendingText="Sayfa açılıyor…"
                        variant={best ? "secondary" : "primary"}
                        values={{ ilan: l.id }}
                      />
                      <AdminForm
                        action={reject}
                        submit="✕ Manga Değil"
                        pendingText="Gizleniyor…"
                        variant="danger"
                        values={{ ilan: l.id }}
                      />
                      <div className="w-full pt-1">
                        <QuickVolumeLink listingId={l.id} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {(page > 1 || page * PER < total) && (
              <div className="flex items-center gap-3 pt-2">
                {page > 1 && <Link href={pageUrl(page - 1)} className="glass-btn">← Önceki</Link>}
                <span className="text-xs font-bold text-muted">
                  Sayfa {page} / {Math.max(1, Math.ceil(total / PER))}
                </span>
                {page * PER < total && <Link href={pageUrl(page + 1)} className="glass-btn">Sonraki →</Link>}
              </div>
            )}
          </div>
        )
      ) : (
        /* SEKME 2: AI İŞLEM GEÇMİŞİ VE GERİ ALMA */
        logs.length === 0 ? (
          <div className="mag-panel p-8 text-center">
            <p className="font-display text-lg">Henüz kayıtlı yapay zeka işlemi yok.</p>
            <p className="mt-1 text-sm text-muted">
              Yukarıdaki <b>“⚡ Yapay Zekayı Şimdi Çalıştır”</b> butonuna bastığında veya otomatik tarama çalıştığında tüm kararlar burada listelenir.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => {
              const meta = ACTION_META[log.action] ?? { label: log.action, cls: "mag-badge-muted" };
              return (
                <li key={log.id} className={`mag-panel p-4 ${log.undoneAt ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`mag-badge ${meta.cls}`}>{meta.label}</span>
                        <span className="mag-badge mag-badge-muted">{ENGINE_LABEL[log.engine] ?? log.engine}</span>
                        <span className="text-xs font-bold text-muted">
                          %{Math.round(log.confidence * 100)} güven · {log.createdAt}
                        </span>
                        {log.undoneAt && <span className="mag-badge mag-badge-new">Geri Alındı ({log.undoneAt})</span>}
                      </div>

                      <p className="text-sm font-extrabold text-ink">
                        <a
                          href={/^https:/.test(log.listingUrl) ? log.listingUrl : "#"}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="underline underline-offset-2 hover:text-accent2"
                        >
                          {log.listingTitle}
                        </a>{" "}
                        <span className="text-xs font-semibold text-muted">
                          ({log.storeName} · {formatPrice(log.price)})
                        </span>
                      </p>

                      <p className="text-xs text-muted">{log.reason}</p>

                      {!log.undoneAt && (log.volumeSlug || log.seriesSlug) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold">
                          {log.volumeSlug && log.volumeTitle && (
                            <Link href={`/manga/${log.volumeSlug}`} target="_blank" className="book-a">
                              Açılan Cilt: {volumeName(log.volumeTitle, log.volumeNumber ?? 0, log.volumeLabel)} →
                            </Link>
                          )}
                          {log.seriesSlug && log.seriesTitle && (
                            <Link href={`/seri/${log.seriesSlug}`} target="_blank" className="underline underline-offset-2 hover:text-accent2">
                              Seri Sayfası: {log.seriesTitle} →
                            </Link>
                          )}
                        </div>
                      )}
                    </div>

                    {!log.undoneAt && (
                      <AdminForm
                        action={undoAiAction}
                        submit="↺ Geri Al"
                        pendingText="Geri alınıyor…"
                        variant="secondary"
                        values={{ log: log.id }}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}
    </div>
  );
}
