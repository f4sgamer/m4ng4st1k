import Link from "next/link";
import { adminAiStats, adminPendingUnified, PER } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { AdminBulkBar } from "@/components/AdminBulkBar";
import { AdminTabs, Pager, pickTab, Stats } from "@/components/AdminTabs";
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
  const tab = pickTab(p.sekme, ["bekleyen", "gecmis", "ayarlar"] as const);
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
    <div className="space-y-4">
      <div className="yp-bar justify-between">
        <p className="max-w-3xl text-muted">
          <span className={`mag-badge ${cfg.autoEnabled ? "mag-badge-ok" : "mag-badge-yl"}`}>{cfg.autoEnabled ? "Otomasyon açık" : "Otomasyon kapalı"}</span>{" "}
          {ENGINE_LABEL[active.engine]}
          {cfg.lastRunSummary && <>. Son çalışma{stats.lastRunAt ? ` (${stats.lastRunAt})` : ""}: {cfg.lastRunSummary}</>}
        </p>
        <AdminForm action={runAiNow} submit="Yapay zekayı çalıştır" pendingText="Eşleştiriyor…" variant="secondary" values={{ adet: cfg.batchLimit }} />
      </div>

      <AdminTabs base="/yonetim/eslesmeler" active={tab} tabs={[
        { key: "bekleyen", label: "Bekleyenler", count: stats.pendingTotal }, { key: "gecmis", label: "Yapay zeka geçmişi" }, { key: "ayarlar", label: "Ayarlar" },
      ]} />

      {tab === "bekleyen" && (
        <>
          <div className="yp-bar justify-between">
            <form className="yp-search">
              <input type="search" name="q" key={q} defaultValue={q} placeholder="Ürün, yayınevi veya mağaza ara" aria-label="Bekleyen ürün ara" className="adm-in" />
              <button type="submit" className="glass-btn">Ara</button>
            </form>
            {q && <p className="text-muted">{total} sonuç · <Link href="/yonetim/eslesmeler" className="book-a">Aramayı temizle</Link></p>}
          </div>
          {!list.length ? (
            <p className="mag-panel p-4 text-muted">{q ? "Bu aramaya uyan bekleyen ürün yok." : "Bekleyen ürün yok. Yeni taramalarda gelen ürünler burada görünür."}</p>
          ) : (
            <>
              <AdminBulkBar key={`${page}-${q}`} total={total} />
              <ul className="yp-rows">
                {list.map((l) => {
                  const best = l.candidates[0] ?? null;
                  const score = best ? Math.round(best.score * 100) : 0;
                  return (
                    <li key={l.id} className="yp-match">
                      <input type="checkbox" name="secim" form="toplu" value={`${l.id}:${best?.volumeId ?? ""}`} data-uyum={score} aria-label={`Seç: ${l.title}`} />
                      <div className="min-w-0">
                        <a href={/^https:/.test(l.url) ? l.url : "#"} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold break-words hover:underline">{l.title}</a>
                        <p className="text-[13px] text-muted">
                          {l.store}{l.publisher && ` · ${l.publisher}`} · <b className="font-semibold text-ink">{formatPrice(l.price)}</b> {!l.inStock && <span className="mag-badge mag-badge-muted">Stok dışı</span>}
                        </p>
                      </div>
                      <div className="min-w-0">
                        {best ? (
                          <>
                            <span className={`mag-badge ${score >= 85 ? "mag-badge-ok" : "mag-badge-yl"}`} title={best.reasons?.join(", ")}>%{score}</span>{" "}
                            <Link href={`/manga/${best.slug}`} target="_blank" className="font-semibold hover:underline">{volumeName(best.title, best.number, best.label)}</Link>
                            <p className="text-[13px] text-muted">{best.publisher}{best.price !== null && ` · en ucuz ${formatPrice(best.price)}`}</p>
                          </>
                        ) : <p className="text-muted">Öneri yok</p>}
                        <QuickVolumeLink listingId={l.id} />
                      </div>
                      <div className="yp-match-act">
                        {best && <AdminForm action={approve} submit="Bağla" pendingText="Bağlanıyor…" values={{ ilan: l.id, cilt: best.volumeId }} />}
                        <AdminForm action={createPageFromListing} submit="Yeni sayfa" pendingText="Açılıyor…" variant="secondary" values={{ ilan: l.id }} />
                        <AdminForm action={reject} submit="Gizle" pendingText="Gizleniyor…" variant="danger" values={{ ilan: l.id }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Pager page={page} total={total} per={PER} url={pageUrl} />
            </>
          )}
        </>
      )}

      {tab === "gecmis" && (
        <>
          <Stats items={[["Eşleştirdi", stats.matched30, "son 30 gün"], ["Yeni sayfa açtı", stats.createdPages30, "son 30 gün"], ["Manga dışı gizledi", stats.rejected30, "son 30 gün"], ["Toplam işlem", stats.totalLogs]]} />
          {logs.length === 0 ? (
          <div className="mag-panel p-4">
            <p>Henüz kayıtlı yapay zeka işlemi yok.</p>
            <p className="mt-1 text-sm text-muted">
              Yukarıdaki “Yapay zekayı çalıştır” düğmesine bastığında veya otomatik tarama çalıştığında tüm kararlar burada listelenir.
            </p>
          </div>
        ) : (
          <ul className="yp-rows">
            {logs.map((log) => {
              const meta = ACTION_META[log.action] ?? { label: log.action, cls: "mag-badge-muted" };
              return (
                <li key={log.id} className={`px-4 py-3 ${log.undoneAt ? "opacity-60" : ""}`}>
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
                        submit="Geri al" confirm="Bu işlem geri alınsın mı?"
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
        )}
        </>
      )}

      {tab === "ayarlar" && (
        <section className="mag-panel p-4">
          <AdminForm action={saveAiSettings} submit="Kaydet" className="flex flex-wrap items-center gap-x-5 gap-y-3">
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
          <details className="mt-4 border-t border-line pt-4">
            <summary className="cursor-pointer text-xs font-extrabold text-ink">
              Gelişmiş: Harici Yapay Zeka Anahtarı (İsteğe Bağlı — Gemini / OpenAI){" "}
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
        </section>
      )}
    </div>
  );
}
