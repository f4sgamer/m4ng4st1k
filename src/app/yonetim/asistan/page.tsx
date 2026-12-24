import Link from "next/link";
import { AdminForm } from "@/components/AdminForm";
import { AiSettingsForm } from "@/components/AiSettingsForm";
import { liveInStockSeriesCount } from "@/db/queries";
import { AI_PROVIDERS, AI_PROVIDER_LIST, getAiConfig } from "@/lib/ai-config";
import { requireAdmin } from "@/lib/auth";
import { listAssistantProviderModels, saveAssistantSettings, testAssistantSettings } from "../islemler";

export default async function AiAssistantAdminPage() {
  await requireAdmin();
  const [cfg, liveSeries] = await Promise.all([getAiConfig(), liveInStockSeriesCount()]);
  const keySourceLabel =
    cfg.keySource === "db"
      ? cfg.hasDbKey
        ? `Yönetim Paneli (${cfg.dbKeyMasked})`
        : "AI Eşleştirme panelinden paylaşılan anahtar"
      : cfg.keySource === "env"
        ? `Sunucu ortam değişkeni (${AI_PROVIDERS[cfg.provider].envVar})`
        : cfg.provider === "custom" && cfg.baseUrl
          ? "Özel Uç Nokta (Anahtarsız)"
          : "Tanımlı değil";

  return (
    <div className="space-y-8">
      {/* Özet Durum Kartı */}
      <div className="mag-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mag-section-h2">Yapay Zeka Öneri Asistanı</h2>
              <span
                className={`mag-badge ${
                  cfg.configured ? "mag-badge-ok" : cfg.enabled ? "mag-badge-yl" : "mag-badge-muted"
                }`}
              >
                {cfg.configured ? "Aktif & Hazır" : cfg.enabled ? "API Anahtarı Bekleniyor" : "Devre Dışı"}
              </span>
            </div>
            <p className="mt-1.5 max-w-3xl text-sm text-muted">
              Öneri Asistanı sabit site dosyalarından hazır liste okumaz; her soruda canlı PostgreSQL Türkiye kataloğunu,
              canlı AniList yeni çıkışlarını ve seçtiğin yapay zeka modelini birlikte kullanır.
            </p>
          </div>
          <Link href="/oneri-asistani" className="glass-btn px-3.5 py-2 text-xs">
            Asistan sayfasını aç →
          </Link>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-bold text-muted">Aktif Sağlayıcı</dt>
            <dd className="mt-0.5 text-sm font-extrabold text-ink">{cfg.providerLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Model</dt>
            <dd className="mt-0.5 truncate font-mono text-xs font-bold text-ink">{cfg.model}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Anahtar Kaynağı</dt>
            <dd className="mt-0.5 text-xs font-bold text-ink">{keySourceLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Canlı TR Kataloğu</dt>
            <dd className="mt-0.5 font-display text-xl text-ink">{liveSeries} seri</dd>
          </div>
        </dl>
      </div>

      {/* Ayar Formu */}
      <section className="mag-panel p-5 space-y-4">
        <h3 className="mag-section-h2">Sağlayıcı ve API Anahtarı Ayarları</h3>
        <AiSettingsForm
          initial={{
            enabled: cfg.enabled,
            provider: cfg.provider,
            hasDbKey: cfg.hasDbKey,
            dbKeyMasked: cfg.dbKeyMasked,
            keySource: cfg.keySource,
            customModel: cfg.customModel,
            activeModel: cfg.model,
            baseUrl: cfg.baseUrl,
            webSearch: cfg.webSearch,
            dailyLimitPerIp: cfg.dailyLimitPerIp,
          }}
          saveAction={saveAssistantSettings}
          listModelsAction={listAssistantProviderModels}
        />
      </section>

      {/* Canlı Bağlantı Testi */}
      <section className="mag-panel p-5 space-y-3">
        <h3 className="mag-section-h2">Canlı Bağlantı Testi</h3>
        <p className="text-sm text-muted">
          Ayarları kaydettikten sonra seçili sağlayıcı ve modele ufak bir test isteği gönderip anahtarın ve modelin sorunsuz
          çalıştığını anında doğrula.
        </p>
        <AdminForm action={testAssistantSettings} submit="Bağlantıyı Test Et" pendingText="Test ediliyor…" />
      </section>

      {/* Sunucu Env Rehberi */}
      <section className="mag-panel p-5 space-y-3">
        <h3 className="mag-section-h2">Alternatif: Sunucu Ortam Değişkeni</h3>
        <p className="text-sm text-muted">
          API anahtarını veritabanında saklamak istemezsen doğrudan sunucudaki <code>/etc/mangastik.env</code> dosyasına
          ekleyip servisi yeniden başlatabilirsin. Paneldeki API anahtarı alanı boş bırakıldığında sunucu değişkeni otomatik
          devreye girer:
        </p>
        <div className="overflow-x-auto rounded-2xl border border-line bg-bg p-3 font-mono text-xs leading-relaxed">
          {AI_PROVIDER_LIST.filter((p) => p.id !== "custom").map((p) => (
            <div key={p.id}>
              {p.envVar}=... <span className="text-muted"># {p.label} (varsayılan: {p.defaultModel})</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
