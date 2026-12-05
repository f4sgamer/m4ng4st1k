import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { AI_PROVIDERS, AI_PROVIDER_LIST, type AiProviderId, type AiProviderMeta } from "./ai-providers-meta";

export { AI_PROVIDERS, AI_PROVIDER_LIST };
export type { AiProviderId, AiProviderMeta };

export type AiSettingsRow = {
  enabled: boolean;
  provider: AiProviderId;
  apiKey: string | null;
  model: string | null;
  baseUrl: string | null;
  webSearch: boolean;
  dailyLimitPerIp: number;
};

export type ResolvedAiConfig = {
  enabled: boolean;
  configured: boolean;
  provider: AiProviderId;
  providerLabel: string;
  apiKey: string | null;
  keySource: "db" | "env" | "none";
  hasDbKey: boolean;
  dbKeyMasked: string | null;
  envDetectedProvider: AiProviderId | null;
  model: string;
  customModel: string | null;
  baseUrl: string | null;
  webSearch: boolean;
  dailyLimitPerIp: number;
};

export type PublicAiStatus = {
  ready: boolean;
  enabled: boolean;
  providerLabel: string;
  webSearch: boolean;
};

export function normalizeProvider(raw: unknown): AiProviderId {
  if (typeof raw !== "string") return "gemini";
  const k = raw.trim().toLowerCase();
  if (k === "gemini" || k === "openai" || k === "groq" || k === "openrouter" || k === "custom") {
    return k;
  }
  return "gemini";
}

export function maskApiKey(key: string | null | undefined): string | null {
  const s = key?.trim();
  if (!s) return null;
  if (s.length <= 8) return "••••••••";
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

/** Özel OpenAI uyumlu Base URL güvenliği (bulut metadata / iç ağ SSRF koruması). */
export function validateCustomBaseUrl(raw: string): { url: string | null; error?: string } {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return { url: null };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: null, error: "Geçerli bir Base URL gir (örn. https://api.deepseek.com/v1)." };
  }
  if (parsed.username || parsed.password) {
    return { url: null, error: "Base URL kullanıcı adı veya parola içeremez." };
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === "localhost" || host === "127.0.0.1";
  if (parsed.protocol === "http:") {
    if (!isLoopback) {
      return { url: null, error: "Yalnızca https:// veya yerel Ollama (http://127.0.0.1 / http://localhost) kabul edilir." };
    }
    return { url: trimmed };
  }
  if (parsed.protocol !== "https:") {
    return { url: null, error: "Base URL https:// ile başlamalı." };
  }
  // Özel IP aralıklarını (SSRF) engelle
  if (
    /^169\.254\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^0\./.test(host) ||
    host === "[::1]" ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    return { url: null, error: "İç ağ veya metadata adreslerine izin verilmez." };
  }
  return { url: trimmed };
}

export function resolveEnvApiKey(
  provider: AiProviderId,
  env: Record<string, string | undefined> = process.env,
): { key: string | null; detectedProvider: AiProviderId | null } {
  const specific = env[AI_PROVIDERS[provider].envVar]?.trim();
  if (specific) return { key: specific, detectedProvider: provider };

  const generic = env.AI_API_KEY?.trim();
  if (generic) {
    const envProv = env.AI_PROVIDER ? normalizeProvider(env.AI_PROVIDER) : provider;
    return { key: generic, detectedProvider: envProv };
  }

  // Sağlayıcı açıkça seçilmediyse tanımlı ilk ortam anahtarını bul
  for (const p of AI_PROVIDER_LIST) {
    if (p.id === "custom") continue;
    const v = env[p.envVar]?.trim();
    if (v) return { key: v, detectedProvider: p.id };
  }
  return { key: null, detectedProvider: null };
}

export function resolveAiConfigFromRow(
  row: AiSettingsRow | null,
  env: Record<string, string | undefined> = process.env,
): ResolvedAiConfig {
  const envProv = env.AI_PROVIDER?.trim() ? normalizeProvider(env.AI_PROVIDER) : null;
  let provider: AiProviderId = row ? normalizeProvider(row.provider) : envProv ?? "gemini";
  const enabled = row ? Boolean(row.enabled) : true;
  const dbKey = row?.apiKey?.trim() || null;
  const baseUrl = row?.baseUrl?.trim() || env.AI_BASE_URL?.trim() || null;
  const webSearch = row ? Boolean(row.webSearch) : true;
  const dailyLimitPerIp = Math.min(500, Math.max(5, Number(row?.dailyLimitPerIp) || 30));

  let apiKey: string | null = dbKey;
  let keySource: "db" | "env" | "none" = dbKey ? "db" : "none";
  const envProbe = resolveEnvApiKey(provider, env);

  if (!apiKey) {
    // Önce seçili sağlayıcının kendi ortam değişkeni veya genel AI_API_KEY
    const exactEnv = env[AI_PROVIDERS[provider].envVar]?.trim() || (envProv === provider ? env.AI_API_KEY?.trim() : null);
    if (exactEnv) {
      apiKey = exactEnv;
      keySource = "env";
    } else if (!row?.apiKey && envProbe.key && envProbe.detectedProvider) {
      // DB'de anahtar yoksa ama sunucuda başka bir sağlayıcı anahtarı varsa otomatik onu kullan
      provider = envProbe.detectedProvider;
      apiKey = envProbe.key;
      keySource = "env";
    }
  }

  const meta = AI_PROVIDERS[provider];
  const customModel = row?.model?.trim() || env.AI_MODEL?.trim() || null;
  const model = customModel || meta.defaultModel;

  // Özel (custom) yerel uç nokta (örn. Ollama) API anahtarsız çalışabilir, ancak baseUrl zorunlu
  const configured = enabled && (provider === "custom" ? Boolean(baseUrl) : Boolean(apiKey));

  return {
    enabled,
    configured,
    provider,
    providerLabel: meta.label,
    apiKey,
    keySource,
    hasDbKey: Boolean(dbKey),
    dbKeyMasked: maskApiKey(dbKey),
    envDetectedProvider: envProbe.detectedProvider,
    model,
    customModel,
    baseUrl,
    webSearch,
    dailyLimitPerIp,
  };
}

export async function getAiConfig(): Promise<ResolvedAiConfig> {
  try {
    const [row] = await rows<AiSettingsRow>(sql`
      SELECT enabled,
             provider,
             api_key AS "apiKey",
             model,
             base_url AS "baseUrl",
             web_search AS "webSearch",
             daily_limit_per_ip AS "dailyLimitPerIp"
      FROM assistant_settings
      WHERE id = 1
      LIMIT 1
    `);
    const resolved = resolveAiConfigFromRow(row ?? null);
    if (resolved.configured || !resolved.enabled) return resolved;

    // Asistan için ayrı anahtar girilmediyse AI Eşleştirme (/yonetim/eslesmeler) anahtarını otomatik paylaş
    const [matcher] = await rows<{
      provider: string | null;
      apiKey: string | null;
      model: string | null;
      apiBaseUrl: string | null;
    }>(sql`
      SELECT provider, api_key AS "apiKey", model, api_base_url AS "apiBaseUrl"
      FROM ai_settings
      WHERE id = 1 AND api_key IS NOT NULL AND api_key <> ''
      LIMIT 1
    `);
    if (matcher?.apiKey?.trim()) {
      const mKey = matcher.apiKey.trim();
      const mProv: AiProviderId = matcher.apiBaseUrl?.trim()
        ? "custom"
        : mKey.startsWith("gsk_")
          ? "groq"
          : mKey.startsWith("sk-or-")
            ? "openrouter"
            : matcher.provider === "openai" || mKey.startsWith("sk-")
              ? "openai"
              : "gemini";
      const mergedRow: AiSettingsRow = {
        enabled: row ? Boolean(row.enabled) : true,
        provider: mProv,
        apiKey: mKey,
        model: row?.model?.trim() || matcher.model?.trim() || null,
        baseUrl: mProv === "custom" ? matcher.apiBaseUrl?.trim() || null : null,
        webSearch: row ? Boolean(row.webSearch) : true,
        dailyLimitPerIp: row?.dailyLimitPerIp ?? 30,
      };
      return {
        ...resolveAiConfigFromRow(mergedRow),
        hasDbKey: false,
        dbKeyMasked: null,
        keySource: "db",
      };
    }
    return resolved;
  } catch {
    return resolveAiConfigFromRow(null);
  }
}

export async function getPublicAiStatus(): Promise<PublicAiStatus> {
  const cfg = await getAiConfig();
  return {
    ready: cfg.configured,
    enabled: cfg.enabled,
    providerLabel: AI_PROVIDERS[cfg.provider].shortLabel,
    webSearch: cfg.webSearch,
  };
}
