import { AI_PROVIDERS, type ResolvedAiConfig } from "./ai-config";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AiCompletionResult = {
  text: string;
  usedWebSearch: boolean;
  model: string;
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

function friendlyProviderError(providerLabel: string, status: number, rawMessage?: string): AiProviderError {
  if (status === 401 || status === 403) {
    return new AiProviderError(`${providerLabel} API anahtarı geçersiz veya yetkisiz. Yönetim panelinden anahtarı kontrol edin.`, 502);
  }
  if (status === 429) {
    return new AiProviderError(`${providerLabel} istek kotası şu an dolu. Birkaç saniye bekleyip tekrar dene.`, 429);
  }
  if (status === 404) {
    return new AiProviderError(`${providerLabel} üzerinde seçili model bulunamadı. Yönetim panelinden model adını kontrol edin.`, 502);
  }
  if (status >= 500) {
    return new AiProviderError(`${providerLabel} servisi şu an geçici olarak yanıt vermiyor. Kısa süre sonra tekrar dene.`, 502);
  }
  const safeDetail = rawMessage ? rawMessage.replace(/AIza[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]+|gsk_[A-Za-z0-9_-]+/g, "[GİZLİ]").slice(0, 140) : "";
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

  const contents = opts.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const buildBody = (useSearch: boolean) => {
    const generationConfig: Record<string, unknown> = {
      temperature: opts.temperature,
      maxOutputTokens: opts.maxTokens,
    };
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

  const runOnce = async (useSearch: boolean) => {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey!,
      },
      body: JSON.stringify(buildBody(useSearch)),
      signal: AbortSignal.timeout(32_000),
    });
    const json = (await res.json().catch(() => null)) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
        groundingMetadata?: { webSearchQueries?: string[] };
      }[];
      error?: { message?: string };
    } | null;
    return { ok: res.ok, status: res.status, json };
  };

  let usedWebSearch = false;
  let attempt = await runOnce(opts.allowSearch);

  // Seçilen Gemini modeli google_search aracını desteklemiyorsa otomatik araçsız dene
  if (!attempt.ok && opts.allowSearch && attempt.status === 400) {
    attempt = await runOnce(false);
  } else if (attempt.ok && opts.allowSearch) {
    const queries = attempt.json?.candidates?.[0]?.groundingMetadata?.webSearchQueries;
    usedWebSearch = Boolean(queries && queries.length > 0);
  }

  if (!attempt.ok) {
    throw friendlyProviderError(AI_PROVIDERS.gemini.label, attempt.status, attempt.json?.error?.message);
  }

  const parts = attempt.json?.candidates?.[0]?.content?.parts ?? [];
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

  const buildBody = (withJsonFormat: boolean) => ({
    model: config.model,
    temperature: opts.temperature,
    max_tokens: opts.maxTokens,
    messages: [
      { role: "system", content: opts.systemPrompt },
      ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    ...(withJsonFormat ? { response_format: { type: "json_object" } } : {}),
  });

  const runOnce = async (withJsonFormat: boolean) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(buildBody(withJsonFormat)),
      signal: AbortSignal.timeout(32_000),
    });
    const json = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string | null } }[];
      error?: { message?: string };
    } | null;
    return { ok: res.ok, status: res.status, json };
  };

  let attempt = await runOnce(opts.jsonMode);
  if (!attempt.ok && opts.jsonMode && attempt.status === 400) {
    // Bazı özel / OpenRouter modelleri response_format: json_object desteklemeyebilir
    attempt = await runOnce(false);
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
  const maxTokens = opts.maxTokens ?? 1600;
  const jsonMode = opts.jsonMode ?? true;

  try {
    if (config.provider === "gemini") {
      return await callGemini(config, {
        systemPrompt: opts.systemPrompt,
        messages: opts.messages,
        temperature,
        maxTokens,
        allowSearch: Boolean(opts.allowSearch && config.webSearch),
        jsonMode,
      });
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
      maxTokens: 80,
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
