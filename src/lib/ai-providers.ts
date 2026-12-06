import { AI_PROVIDERS, type AiProviderId, type ResolvedAiConfig } from "./ai-config";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AiCompletionResult = {
  text: string;
  usedWebSearch: boolean;
  model: string;
};

export type LiveModelItem = {
  id: string;
  displayName: string;
  description?: string;
};

export class AiProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "AiProviderError";
    this.status = status;
  }
}

const OPENAI_ENDPOINTS: Record<"openai" | "groq" | "openrouter", string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
};

const OPENAI_MODELS_ENDPOINTS: Record<"openai" | "groq" | "openrouter", string> = {
  openai: "https://api.openai.com/v1/models",
  groq: "https://api.groq.com/openai/v1/models",
  openrouter: "https://openrouter.ai/api/v1/models",
};

/** Gemini 3.x / 4.x modelleri `temperature` yerine `thinkingConfig.thinkingLevel` kullanır. */
export function isGeminiThinkingLevelModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return /^gemini-(?:4|3(?:\.\d+)?)(?:-|$)/.test(m) && !/(?:image|tts|live|embedding|robotics|decision)/i.test(m);
}

/** OpenAI GPT-5/6 ve o-serisi akıl yürütme modelleri `max_completion_tokens` ister. */
export function isOpenAiReasoningModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return /^(?:gpt-[56](?:\.\d+)?|o[134])(?:-|$)/.test(m);
}

function sanitizeDetail(rawMessage?: string): string {
  if (!rawMessage) return "";
  return rawMessage
    .replace(/AIza[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]+|gsk_[A-Za-z0-9_-]+/g, "[GİZLİ]")
    .slice(0, 160);
}

function friendlyProviderError(providerLabel: string, status: number, rawMessage?: string): AiProviderError {
  if (status === 401 || status === 403) {
    return new AiProviderError(`${providerLabel} API anahtarı geçersiz veya yetkisiz. Yönetim panelinden anahtarı kontrol edin.`, 502);
  }
  if (status === 429) {
    if (rawMessage && /limit:\s*0\b/i.test(rawMessage)) {
      return new AiProviderError(
        `${providerLabel}: seçili model bu API anahtarının ücretsiz katmanında kullanılamıyor (kota 0). Faturalandırmayı aç veya yönetim panelinden başka bir model seç.`,
        429,
      );
    }
    return new AiProviderError(`${providerLabel} istek kotası şu an dolu. Birkaç saniye bekleyip tekrar dene.`, 429);
  }
  if (status === 404) {
    return new AiProviderError(`${providerLabel} üzerinde seçili model bulunamadı. Yönetim panelinden güncel bir model seçin.`, 502);
  }
  if (status >= 500) {
    return new AiProviderError(`${providerLabel} servisi şu an geçici olarak yanıt vermiyor. Kısa süre sonra tekrar dene.`, 502);
  }
  const safeDetail = sanitizeDetail(rawMessage);
  return new AiProviderError(
    safeDetail ? `${providerLabel} yanıt üretemedi: ${safeDetail}` : `${providerLabel} yanıt üretemedi (HTTP ${status}).`,
    502,
  );
}

async function callGemini(
  config: ResolvedAiConfig,
  opts: { systemPrompt: string; messages: ChatTurn[]; temperature: number; maxTokens: number; allowSearch: boolean; jsonMode: boolean },
): Promise<AiCompletionResult> {
  if (!config.apiKey) {
    throw new AiProviderError("Gemini API anahtarı tanımlanmamış.", 503);
  }
  const model = encodeURIComponent(config.model);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const nextGen = isGeminiThinkingLevelModel(config.model);

  const contents = opts.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const buildBody = (useSearch: boolean, useThinkingConfig: boolean) => {
    // Gemini 3.x / 4.x düşünme tokenları da maxOutputTokens kotasına dahildir
    const effectiveMaxTokens = nextGen ? Math.max(opts.maxTokens, opts.maxTokens <= 512 ? 512 : 3072) : opts.maxTokens;
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: effectiveMaxTokens,
    };
    if (!nextGen) {
      generationConfig.temperature = opts.temperature;
    } else if (useThinkingConfig) {
      generationConfig.thinkingConfig = { thinkingLevel: "LOW" };
    }
    // Gemini bazı modellerde google_search + responseMimeType: application/json ikilisini birlikte reddeder
    if (opts.jsonMode && !useSearch) {
      generationConfig.responseMimeType = "application/json";
    }
    return {
      system_instruction: { parts: [{ text: opts.systemPrompt }] },
      contents,
      generationConfig,
      ...(useSearch ? { tools: [{ google_search: {} }] } : {}),
    };
  };

  const runOnce = async (useSearch: boolean, useThinkingConfig: boolean) => {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey!,
      },
      body: JSON.stringify(buildBody(useSearch, useThinkingConfig)),
      signal: AbortSignal.timeout(45_000),
    });
    const json = (await res.json().catch(() => null)) as {
      candidates?: {
        content?: { parts?: { text?: string; thought?: boolean }[] };
        groundingMetadata?: { webSearchQueries?: string[] };
      }[];
      error?: { message?: string };
    } | null;
    return { ok: res.ok, status: res.status, json };
  };

  let usedWebSearch = false;
  let attempt = await runOnce(opts.allowSearch, nextGen);

  // Model google_search aracını desteklemiyorsa (400) veya arama (grounding) kotası dolduysa (429) araçsız dene
  if (!attempt.ok && opts.allowSearch && (attempt.status === 400 || attempt.status === 429)) {
    attempt = await runOnce(false, nextGen);
  } else if (attempt.ok && opts.allowSearch) {
    const queries = attempt.json?.candidates?.[0]?.groundingMetadata?.webSearchQueries;
    usedWebSearch = Boolean(queries && queries.length > 0);
  }

  // Model thinkingConfig parametresini reddederse (örn. deneysel veya farklı alt model) onsuz tekrar dene
  if (!attempt.ok && nextGen && attempt.status === 400) {
    attempt = await runOnce(false, false);
  }

  if (!attempt.ok) {
    throw friendlyProviderError(AI_PROVIDERS.gemini.label, attempt.status, attempt.json?.error?.message);
  }

  const parts = (attempt.json?.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought);
  const text = parts.map((p) => p.text ?? "").join("\n").trim();
  if (!text) {
    throw new AiProviderError("Gemini boş yanıt döndürdü. Lütfen tekrar dene.", 502);
  }

  return { text, usedWebSearch, model: config.model };
}

async function callOpenAiCompatible(
  config: ResolvedAiConfig,
  opts: { systemPrompt: string; messages: ChatTurn[]; temperature: number; maxTokens: number; jsonMode: boolean },
): Promise<AiCompletionResult> {
  const provider = config.provider;
  const meta = AI_PROVIDERS[provider];

  let endpoint: string;
  if (provider === "custom") {
    if (!config.baseUrl) {
      throw new AiProviderError("Özel AI sağlayıcısı için Base URL tanımlanmamış.", 503);
    }
    const clean = config.baseUrl.replace(/\/+$/, "");
    endpoint = clean.endsWith("/chat/completions") ? clean : `${clean}/chat/completions`;
  } else if (provider === "openai" || provider === "groq" || provider === "openrouter") {
    if (!config.apiKey) {
      throw new AiProviderError(`${meta.label} API anahtarı tanımlanmamış.`, 503);
    }
    endpoint = OPENAI_ENDPOINTS[provider];
  } else {
    throw new AiProviderError("Desteklenmeyen AI sağlayıcısı.", 500);
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = "https://mangastik.com";
    headers["X-Title"] = "Mangastik Oneri Asistani";
  }

  const reasoningOpenAi = provider === "openai" && isOpenAiReasoningModel(config.model);

  const buildBody = (withJsonFormat: boolean, useCompletionTokens: boolean) => {
    const body: Record<string, unknown> = {
      model: config.model,
      messages: [
        { role: "system", content: opts.systemPrompt },
        ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    };
    if (useCompletionTokens) {
      body.max_completion_tokens = Math.max(opts.maxTokens, opts.maxTokens <= 512 ? 512 : 3072);
    } else {
      body.temperature = opts.temperature;
      body.max_tokens = opts.maxTokens;
    }
    if (withJsonFormat) {
      body.response_format = { type: "json_object" };
    }
    return body;
  };

  const runOnce = async (withJsonFormat: boolean, useCompletionTokens: boolean) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(buildBody(withJsonFormat, useCompletionTokens)),
      signal: AbortSignal.timeout(45_000),
    });
    const json = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string | null } }[];
      error?: { message?: string };
    } | null;
    return { ok: res.ok, status: res.status, json };
  };

  let attempt = await runOnce(opts.jsonMode, reasoningOpenAi);
  if (!attempt.ok && attempt.status === 400 && !reasoningOpenAi) {
    // Bazı yeni OpenAI/uyumlu modeller max_tokens yerine max_completion_tokens isteyebilir
    const errMsg = attempt.json?.error?.message?.toLowerCase() ?? "";
    if (errMsg.includes("max_completion_tokens") || errMsg.includes("temperature")) {
      attempt = await runOnce(opts.jsonMode, true);
    }
  }
  if (!attempt.ok && opts.jsonMode && attempt.status === 400) {
    // Bazı özel / OpenRouter modelleri response_format: json_object desteklemeyebilir
    attempt = await runOnce(false, reasoningOpenAi);
  }

  if (!attempt.ok) {
    throw friendlyProviderError(meta.label, attempt.status, attempt.json?.error?.message);
  }

  const text = attempt.json?.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new AiProviderError(`${meta.label} boş yanıt döndürdü. Lütfen tekrar dene.`, 502);
  }

  return { text, usedWebSearch: false, model: config.model };
}

export async function callAiModel(
  config: ResolvedAiConfig,
  opts: {
    systemPrompt: string;
    messages: ChatTurn[];
    temperature?: number;
    maxTokens?: number;
    allowSearch?: boolean;
    jsonMode?: boolean;
  },
): Promise<AiCompletionResult> {
  if (!config.configured) {
    throw new AiProviderError(
      "Yapay zeka öneri asistanı henüz yapılandırılmamış. Yönetici panelinden bir AI sağlayıcısı ve API anahtarı tanımlanmalı.",
      503,
    );
  }

  const temperature = opts.temperature ?? 0.65;
  const maxTokens = opts.maxTokens ?? 1800;
  const jsonMode = opts.jsonMode ?? true;

  try {
    if (config.provider === "gemini") {
      const geminiOpts = {
        systemPrompt: opts.systemPrompt,
        messages: opts.messages,
        temperature,
        maxTokens,
        allowSearch: Boolean(opts.allowSearch && config.webSearch),
        jsonMode,
      };
      const chain = geminiModelChain(config.model);
      let firstError: AiProviderError | null = null;
      for (let i = 0; i < chain.length; i++) {
        try {
          return await callGemini({ ...config, model: chain[i] }, geminiOpts);
        } catch (err) {
          if (!(err instanceof AiProviderError)) throw err;
          firstError ??= err;
          // Yalnızca kota (429) veya yedek modelin bulunamaması (404'ten gelen 502) durumunda sıradaki modele geç
          const quota = err.status === 429;
          const missingFallback = i > 0 && /bulunamadı/.test(err.message);
          if (!quota && !missingFallback) throw i === 0 ? err : firstError;
        }
      }
      throw firstError ?? new AiProviderError("Gemini yanıt üretemedi.", 502);
    }
    return await callOpenAiCompatible(config, {
      systemPrompt: opts.systemPrompt,
      messages: opts.messages,
      temperature,
      maxTokens,
      jsonMode,
    });
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new AiProviderError("Yapay zeka yanıtı zaman aşımına uğradı. Lütfen tekrar dene.", 504);
    }
    throw new AiProviderError("Yapay zeka servisine bağlanılamadı. Lütfen birazdan tekrar dene.", 502);
  }
}

/** Seçili model kota hatası verirse sırayla denenecek yedek Gemini modelleri (en akıllıdan en ekonomiğe). */
export const GEMINI_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-2.5-flash"];

/** Seçili modeli başa alıp tekrarsız yedek model zincirini döndürür. */
export function geminiModelChain(selected: string): string[] {
  const first = selected.trim();
  return [first, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== first.toLowerCase())];
}

/** Gemini model listesini güncellik önceliğine göre sıralar (Gemini 4 → 3 → 2.5). */
export function sortGeminiModelIds(models: LiveModelItem[]): LiveModelItem[] {
  const rank = (id: string): number => {
    const m = id.toLowerCase();
    if (m === "gemini-4-hydrogen") return 0;
    if (m === "gemini-4-neon") return 1;
    if (m === "gemini-4-carbon") return 2;
    if (m.startsWith("gemini-4")) return 5;
    if (m === "gemini-3.8-flash") return 10;
    if (m === "gemini-3.5-flash-lite") return 11;
    if (m.startsWith("gemini-3.8")) return 12;
    if (m.startsWith("gemini-3.6")) return 14;
    if (m.startsWith("gemini-3.5")) return 15;
    if (m.startsWith("gemini-3")) return 20;
    if (m === "gemini-2.5-flash") return 40;
    if (m === "gemini-2.5-flash-lite") return 41;
    if (m === "gemini-2.5-pro") return 42;
    if (m.startsWith("gemini-2.5")) return 45;
    if (m.startsWith("gemma-4")) return 50;
    if (m.startsWith("gemma-3")) return 55;
    return 90;
  };
  return [...models].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
}

/** Sağlayıcının canlı API'sinden mevcut anahtarla erişilebilen güncel sohbet modellerini listeler. */
export async function listLiveProviderModels(opts: {
  provider: AiProviderId;
  apiKey: string | null;
  baseUrl?: string | null;
}): Promise<{ ok: boolean; models: LiveModelItem[]; error?: string }> {
  const meta = AI_PROVIDERS[opts.provider];
  if (opts.provider !== "custom" && !opts.apiKey) {
    return {
      ok: false,
      models: [],
      error: `${meta.label} modellerini çekmek için önce bir API anahtarı gir veya mevcut anahtarı kaydet.`,
    };
  }

  try {
    if (opts.provider === "gemini") {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
        headers: { "x-goog-api-key": opts.apiKey! },
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json().catch(() => null)) as {
        models?: {
          name?: string;
          displayName?: string;
          description?: string;
          supportedGenerationMethods?: string[];
        }[];
        error?: { message?: string };
      } | null;

      if (!res.ok) {
        const err = friendlyProviderError(meta.label, res.status, json?.error?.message);
        return { ok: false, models: [], error: err.message };
      }

      const excluded = /(?:embedding|imagen|veo|lyria|aqa|tts|transcribe|robotics|decision|image|audio|live|computer-use|deep-research|nano-banana|gemini-1\.|gemini-2\.0|gemma-2)/i;
      const items: LiveModelItem[] = [];
      for (const m of json?.models ?? []) {
        if (!m.name || !m.supportedGenerationMethods?.includes("generateContent")) continue;
        const id = m.name.replace(/^models\//, "");
        if (excluded.test(id)) continue;
        items.push({
          id,
          displayName: m.displayName?.trim() || id,
          description: m.description?.trim().slice(0, 110),
        });
      }
      return { ok: true, models: sortGeminiModelIds(items).slice(0, 30) };
    }

    let endpoint: string;
    if (opts.provider === "custom") {
      if (!opts.baseUrl) {
        return { ok: false, models: [], error: "Özel sağlayıcı için önce Base URL gir." };
      }
      const clean = opts.baseUrl.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
      endpoint = `${clean}/models`;
    } else {
      endpoint = OPENAI_MODELS_ENDPOINTS[opts.provider];
    }

    const headers: Record<string, string> = {};
    if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;

    const res = await fetch(endpoint, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as {
      data?: { id?: string; name?: string; description?: string }[];
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      const err = friendlyProviderError(meta.label, res.status, json?.error?.message);
      return { ok: false, models: [], error: err.message };
    }

    const raw = (json?.data ?? []).filter((m): m is { id: string; name?: string; description?: string } => Boolean(m.id));
    let filtered = raw;

    if (opts.provider === "openai") {
      filtered = raw.filter(
        (m) =>
          /^(?:gpt-|o[134]|chatgpt-)/i.test(m.id) &&
          !/(?:audio|realtime|transcribe|tts|image|search|instruct|davinci|babbage|embedding|whisper|moderation|codex|sora)/i.test(m.id),
      );
      filtered.sort((a, b) => b.id.localeCompare(a.id));
    } else if (opts.provider === "groq") {
      filtered = raw.filter((m) => !/(?:whisper|guard|orpheus|tts|playai)/i.test(m.id));
      filtered.sort((a, b) => a.id.localeCompare(b.id));
    } else if (opts.provider === "openrouter") {
      const preferred = /^(?:google\/gemini-(?:4|3)|openai\/gpt-(?:6|5|4\.1)|anthropic\/claude-(?:sonnet|opus|haiku)-4|deepseek\/)/i;
      const top = raw.filter((m) => preferred.test(m.id));
      filtered = (top.length > 0 ? top : raw).slice(0, 40);
    }

    const models: LiveModelItem[] = filtered.slice(0, 40).map((m) => ({
      id: m.id,
      displayName: m.name?.trim() || m.id,
      description: m.description?.trim().slice(0, 110),
    }));
    return { ok: true, models };
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return { ok: false, models: [], error: "Model listesi alınırken zaman aşımı oluştu." };
    }
    return { ok: false, models: [], error: "Canlı model listesi alınamadı. Bağlantı ve API anahtarını kontrol edin." };
  }
}

/** Model çıktısındaki JSON nesnesini (kod bloğu veya düz metin içinden) güvenle ayrıştırır. */
export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tryParse = (candidate: string): Record<string, unknown> | null => {
    try {
      const v = JSON.parse(candidate) as unknown;
      return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  // 1. Doğrudan JSON
  const direct = tryParse(trimmed);
  if (direct) return direct;

  // 2. ```json ... ``` kod bloğu
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    const parsed = tryParse(fenced[1].trim());
    if (parsed) return parsed;
  }

  // 3. İlk '{' ile son '}' arası dengeli tarama
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const sliced = tryParse(trimmed.slice(start, end + 1));
    if (sliced) return sliced;
  }

  return null;
}

/** Yönetim paneli için hızlı canlı bağlantı testi. */
export async function testAiConnection(
  config: ResolvedAiConfig,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const t0 = Date.now();
  try {
    const res = await callAiModel(config, {
      systemPrompt: 'Yalnızca geçerli JSON dön: {"ok": true, "msg": "hazir"}',
      messages: [{ role: "user", content: "Bağlantı testi." }],
      temperature: 0,
      maxTokens: 512,
      allowSearch: false,
      jsonMode: true,
    });
    const latencyMs = Date.now() - t0;
    const parsed = extractJsonObject(res.text);
    return {
      ok: true,
      latencyMs,
      message: `${AI_PROVIDERS[config.provider].label} (${res.model}) başarıyla yanıt verdi (${latencyMs} ms${parsed ? ", JSON geçerli" : ""}).`,
    };
  } catch (err) {
    const latencyMs = Date.now() - t0;
    return {
      ok: false,
      latencyMs,
      message: err instanceof Error ? err.message : "Bağlantı testi başarısız.",
    };
  }
}
