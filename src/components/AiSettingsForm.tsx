"use client";
import { useActionState, useState, useTransition } from "react";
import type { Result } from "@/app/yonetim/islemler";
import {
  AI_PROVIDERS,
  AI_PROVIDER_LIST,
  getDeprecatedModelNotice,
  type AiProviderId,
} from "@/lib/ai-providers-meta";
import type { LiveModelItem } from "@/lib/ai-providers";

type InitialSettings = {
  enabled: boolean;
  provider: AiProviderId;
  hasDbKey: boolean;
  dbKeyMasked: string | null;
  keySource: "db" | "env" | "none";
  customModel: string | null;
  activeModel: string;
  baseUrl: string | null;
  webSearch: boolean;
  dailyLimitPerIp: number;
};

type ListModelsAction = (input: {
  provider: string;
  apiKey?: string;
  baseUrl?: string;
}) => Promise<{ ok: boolean; models: LiveModelItem[]; error?: string }>;

const TIER_BADGE: Record<string, { text: string; cls: string }> = {
  recommended: { text: "Önerilen", cls: "mag-badge-preorder" },
  free: { text: "Ücretsiz Katman", cls: "mag-badge-ok" },
  fast: { text: "Hızlı", cls: "mag-badge-info" },
  pro: { text: "Pro / Ücretli", cls: "mag-badge-muted" },
};

export function AiSettingsForm({
  initial,
  saveAction,
  listModelsAction,
}: {
  initial: InitialSettings;
  saveAction: (s: Result, f: FormData) => Promise<Result>;
  listModelsAction: ListModelsAction;
}) {
  const [provider, setProvider] = useState<AiProviderId>(initial.provider);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [model, setModel] = useState(initial.customModel ?? "");
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl ?? "");
  const [enabled, setEnabled] = useState(initial.enabled);
  const [webSearch, setWebSearch] = useState(initial.webSearch);
  const [dailyLimit, setDailyLimit] = useState(String(initial.dailyLimitPerIp));
  const [state, run, pending] = useActionState(saveAction, {});

  const [liveModels, setLiveModels] = useState<LiveModelItem[] | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveFilter, setLiveFilter] = useState("");
  const [loadingModels, startLoadingModels] = useTransition();

  const meta = AI_PROVIDERS[provider];
  const effectiveModel = model.trim() || meta.defaultModel;
  const deprecatedNotice = getDeprecatedModelNotice(provider, effectiveModel);
  const switchedProviderWithDbKey = provider !== initial.provider && initial.hasDbKey;

  function fetchLiveModels() {
    setLiveError(null);
    startLoadingModels(async () => {
      const res = await listModelsAction({
        provider,
        apiKey: apiKeyInput.trim() || undefined,
        baseUrl: provider === "custom" ? baseUrl.trim() || undefined : undefined,
      });
      if (!res.ok) {
        setLiveError(res.error ?? "Modeller alınamadı.");
        setLiveModels(null);
        return;
      }
      if (res.models.length === 0) {
        setLiveError("Bu anahtarla uyumlu sohbet modeli dönmedi; model adını elle yazabilirsin.");
        setLiveModels([]);
        return;
      }
      setLiveModels(res.models);
      setLiveFilter("");
    });
  }

  const filteredLiveModels = liveModels
    ? liveModels.filter((m) => {
        const q = liveFilter.trim().toLowerCase();
        if (!q) return true;
        return m.id.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q);
      })
    : [];

  return (
    <form action={run} className="space-y-5">
      {/* Sağlayıcı seçimi */}
      <fieldset>
        <legend className="adm-lab">Yapay Zeka Sağlayıcısı</legend>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {AI_PROVIDER_LIST.map((p) => {
            const active = provider === p.id;
            return (
              <label
                key={p.id}
                className={`flex cursor-pointer flex-col gap-1 rounded-xl border-2 p-3 transition-colors ${
                  active
                    ? "border-[var(--mag-border)] bg-[var(--mag-yl-bg)] text-ink"
                    : "border-line bg-bg hover:border-[var(--mag-border)]"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-extrabold">
                    <input
                      type="radio"
                      name="saglayici"
                      value={p.id}
                      checked={active}
                      onChange={() => {
                        setProvider(p.id);
                        setModel(p.id === initial.provider ? (initial.customModel ?? "") : "");
                        setLiveModels(null);
                        setLiveError(null);
                      }}
                      className="accent-accent"
                    />
                    {p.label}
                  </span>
                  {p.supportsWebSearch && (
                    <span className="mag-badge mag-badge-ok !text-[10px]">Web Arama</span>
                  )}
                </span>
                <span className="text-xs leading-snug text-muted">{p.description}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Eski model uyarısı */}
      {deprecatedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--mag-yl-bg)] p-3.5 text-ink">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs font-extrabold">Eski Model Tespit Edildi</p>
            <p className="text-xs leading-relaxed sm:text-sm">{deprecatedNotice.reason}</p>
          </div>
          <button
            type="button"
            onClick={() => setModel(deprecatedNotice.replacement)}
            className="btn-primary text-xs"
          >
            {deprecatedNotice.replacement} seç →
          </button>
        </div>
      )}

      {/* API Anahtarı & Model */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ai-key" className="adm-lab !mb-0">
              API Anahtarı ({meta.shortLabel})
            </label>
            {meta.docsUrl && (
              <a
                href={meta.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-accent2 underline underline-offset-2"
              >
                Anahtar al ↗
              </a>
            )}
          </div>
          <input
            id="ai-key"
            name="api_key"
            type="password"
            autoComplete="new-password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder={
              initial.hasDbKey && !switchedProviderWithDbKey
                ? `Mevcut kayıtlı anahtar (${initial.dbKeyMasked}) korunur — değiştirmek için yeni yaz`
                : meta.keyHint
            }
            className="mag-input w-full font-mono text-sm"
          />
          {switchedProviderWithDbKey && (
            <p className="text-xs font-bold text-price">
              Sağlayıcıyı değiştirdin: {meta.label} için yeni API anahtarını gir veya mevcut kayıtlı anahtarı temizle.
            </p>
          )}
          <p className="text-xs text-muted">
            Boş bırakırsan mevcut panel anahtarı korunur; yoksa sunucu ortam değişkeni (<code>{meta.envVar}</code> veya <code>AI_API_KEY</code>) kullanılır.
          </p>
          {initial.hasDbKey && (
            <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs font-bold text-price">
              <input type="checkbox" name="anahtari_sil" value="1" />
              Paneldeki kayıtlı API anahtarını temizle
            </label>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ai-model" className="adm-lab !mb-0">
              Model Adı (boşsa: <code>{meta.defaultModel}</code>)
            </label>
            <button
              type="button"
              onClick={fetchLiveModels}
              disabled={loadingModels}
              className="glass-btn !min-h-7 px-2.5 py-1 text-[11px] disabled:opacity-50"
            >
              {loadingModels ? "Modeller çekiliyor…" : "↻ API'den Güncel Modelleri Getir"}
            </button>
          </div>
          <input
            id="ai-model"
            name="model"
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={meta.defaultModel}
            className="mag-input w-full font-mono text-sm"
          />
          <p className="text-xs text-muted">
            İstediğin güncel model kimliğini doğrudan yazabilir, aşağıdan tek tıkla seçebilir veya kendi API anahtarındaki tüm canlı modelleri çekebilirsin.
          </p>
        </div>
      </div>

      {/* Güncel Önerilen Modeller */}
      {meta.modelOptions.length > 0 && (
        <div className="space-y-2">
          <p className="adm-lab !mb-0">Güncel Önerilen {meta.shortLabel} Modelleri (Tek Tıkla Seç)</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {meta.modelOptions.map((opt) => {
              const selected = effectiveModel === opt.id;
              const badge = opt.tier ? TIER_BADGE[opt.tier] : null;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModel(opt.id)}
                  className={`flex cursor-pointer flex-col items-start gap-1 rounded-xl border-2 p-2.5 text-left transition-colors ${
                    selected
                      ? "border-[var(--mag-border)] bg-[var(--mag-yl-bg)] text-ink"
                      : "border-line bg-bg hover:border-[var(--mag-border)]"
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink">{opt.label}</span>
                    {badge && (
                      <span className={`mag-badge !px-1.5 !py-0.5 !text-[10px] ${badge.cls}`}>{badge.text}</span>
                    )}
                  </span>
                  <code className="font-mono text-[11px] font-bold text-accent2">{opt.id}</code>
                  <span className="text-[11px] leading-snug text-muted">{opt.note}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Canlı API Model Listesi */}
      {liveError && (
        <p role="status" className="rounded-xl border-2 border-price bg-bg p-3 text-xs font-bold text-price">
          {liveError}
        </p>
      )}
      {liveModels && liveModels.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-[var(--glass-border)] bg-bg p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-ink">
              API Anahtarınla Erişilebilen Canlı {meta.shortLabel} Modelleri ({liveModels.length})
            </p>
            <input
              type="search"
              value={liveFilter}
              onChange={(e) => setLiveFilter(e.target.value)}
              placeholder="Model ara (örn. gemini-4, flash, pro)…"
              className="mag-input !min-h-8 w-full sm:w-64 text-xs"
            />
          </div>
          <div className="grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLiveModels.map((m) => {
              const selected = effectiveModel === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModel(m.id)}
                  className={`flex cursor-pointer flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? "border-[var(--mag-border)] bg-[var(--mag-yellow)] text-[#15152b]"
                      : "border-line bg-card hover:border-[var(--mag-border)]"
                  }`}
                >
                  <span className="w-full truncate font-mono text-[11px] font-extrabold">{m.id}</span>
                  {m.displayName && m.displayName !== m.id && (
                    <span className={`w-full truncate text-[11px] ${selected ? "text-[#15152b]/80" : "text-muted"}`}>
                      {m.displayName}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Özel Base URL */}
      {provider === "custom" && (
        <div className="space-y-1.5">
          <label htmlFor="ai-base-url" className="adm-lab">
            Özel OpenAI Uyumlu Base URL
          </label>
          <input
            id="ai-base-url"
            name="base_url"
            type="url"
            required
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.deepseek.com/v1 veya http://127.0.0.1:11434/v1"
            className="mag-input w-full font-mono text-sm"
          />
          <p className="text-xs text-muted">
            Güvenlik gereği yalnızca <code>https://</code> veya yerel Ollama için <code>http://127.0.0.1</code> kabul edilir.
          </p>
        </div>
      )}

      {/* Davranış ve Kota */}
      <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-3">
        <label className="flex cursor-pointer items-start gap-2.5 text-sm font-bold">
          <input
            type="checkbox"
            name="etkin"
            value="1"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="mt-1"
          />
          <span>
            Asistanı etkinleştir
            <span className="mt-0.5 block text-xs font-normal text-muted">
              Kapalıyken ziyaretçilere bakım uyarısı gösterilir.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm font-bold">
          <input
            type="checkbox"
            name="web_arama"
            value="1"
            checked={webSearch}
            onChange={(e) => setWebSearch(e.target.checked)}
            className="mt-1"
          />
          <span>
            Canlı dünya &amp; web keşfi
            <span className="mt-0.5 block text-xs font-normal text-muted">
              Canlı AniList + (Gemini&apos;de) Google Search ile yarın çıkacak yeni serileri de yakalar.
            </span>
          </span>
        </label>

        <div>
          <label htmlFor="ai-limit" className="adm-lab">
            Günlük IP Sorgu Limiti (5–500)
          </label>
          <input
            id="ai-limit"
            name="gunluk_limit"
            type="number"
            min={5}
            max={500}
            value={dailyLimit}
            onChange={(e) => setDailyLimit(e.target.value)}
            className="mag-input w-full"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button type="submit" disabled={pending} className="btn-primary text-sm disabled:opacity-50">
          {pending ? "Kaydediliyor…" : "AI Ayarlarını Kaydet"}
        </button>
        {(state.error ?? state.ok) && (
          <span role="status" className={`text-sm font-bold ${state.error ? "text-price" : "text-drop"}`}>
            {state.error ?? state.ok}
          </span>
        )}
      </div>
    </form>
  );
}
