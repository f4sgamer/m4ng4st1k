"use client";
import { useActionState, useState } from "react";
import type { Result } from "@/app/yonetim/islemler";
import { AI_PROVIDERS, AI_PROVIDER_LIST, type AiProviderId } from "@/lib/ai-providers-meta";

type InitialSettings = {
  enabled: boolean;
  provider: AiProviderId;
  hasDbKey: boolean;
  dbKeyMasked: string | null;
  keySource: "db" | "env" | "none";
  customModel: string | null;
  baseUrl: string | null;
  webSearch: boolean;
  dailyLimitPerIp: number;
};

export function AiSettingsForm({
  initial,
  saveAction,
}: {
  initial: InitialSettings;
  saveAction: (s: Result, f: FormData) => Promise<Result>;
}) {
  const [provider, setProvider] = useState<AiProviderId>(initial.provider);
  const [model, setModel] = useState(initial.customModel ?? "");
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl ?? "");
  const [enabled, setEnabled] = useState(initial.enabled);
  const [webSearch, setWebSearch] = useState(initial.webSearch);
  const [dailyLimit, setDailyLimit] = useState(String(initial.dailyLimitPerIp));
  const [state, run, pending] = useActionState(saveAction, {});

  const meta = AI_PROVIDERS[provider];
  const switchedProviderWithDbKey = provider !== initial.provider && initial.hasDbKey;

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
                className={`flex cursor-pointer flex-col gap-1 border-2 p-3 transition-colors ${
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
          <label htmlFor="ai-model" className="adm-lab">
            Model Adı (isteğe bağlı — boşsa varsayılan: <code>{meta.defaultModel}</code>)
          </label>
          <input
            id="ai-model"
            name="model"
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={meta.defaultModel}
            className="mag-input w-full font-mono text-sm"
          />
          {meta.suggestedModels.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {meta.suggestedModels.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModel(m)}
                  className={`cursor-pointer border px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                    model === m
                      ? "border-[var(--mag-border)] bg-[var(--mag-yellow)] text-[#15152b]"
                      : "border-line bg-bg text-muted hover:border-[var(--mag-border)] hover:text-ink"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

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
      <div className="grid grid-cols-1 gap-4 border-t-2 border-line pt-4 sm:grid-cols-3">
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
