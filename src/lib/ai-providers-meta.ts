export type AiProviderId = "gemini" | "openai" | "groq" | "openrouter" | "custom";

export type AiModelOption = {
  id: string;
  label: string;
  note: string;
  tier?: "recommended" | "free" | "fast" | "pro";
};

export type AiProviderMeta = {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  defaultModel: string;
  suggestedModels: string[];
  modelOptions: AiModelOption[];
  envVar: string;
  docsUrl: string;
  keyHint: string;
  supportsWebSearch: boolean;
  description: string;
};

export const AI_PROVIDERS: Record<AiProviderId, AiProviderMeta> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    shortLabel: "Gemini",
    defaultModel: "gemini-4-hydrogen",
    suggestedModels: [
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-4-neon",
      "gemini-4-carbon",
    ],
    modelOptions: [
      {
        id: "gemini-4-hydrogen",
        label: "Gemini 4 Hydrogen",
        note: "Önerilen · Ücretsiz & Ücretli · En güncel hızlı genel model",
        tier: "recommended",
      },
      {
        id: "gemini-3.5-flash-lite",
        label: "Gemini 3.5 Flash-Lite",
        note: "Ücretsiz & Ücretli · Ultra hızlı ve en ekonomik",
        tier: "free",
      },
      {
        id: "gemini-3.8-flash",
        label: "Gemini 3.8 Flash",
        note: "Dengeli Flash akıl yürütme ve arama",
        tier: "fast",
      },
      {
        id: "gemini-4-neon",
        label: "Gemini 4 Neon",
        note: "Ücretli · Hızlı ileri seviye zekâ",
        tier: "pro",
      },
      {
        id: "gemini-4-carbon",
        label: "Gemini 4 Carbon",
        note: "Ücretli · En güçlü derin akıl yürütme",
        tier: "pro",
      },
    ],
    envVar: "GEMINI_API_KEY",
    docsUrl: "https://aistudio.google.com/apikey",
    keyHint: "AIza...",
    supportsWebSearch: true,
    description: "Ücretsiz katmanlı Gemini 4 Hydrogen + Google Search canlı web araması ile yeni çıkan serileri anında bulur.",
  },
  openai: {
    id: "openai",
    label: "OpenAI (GPT)",
    shortLabel: "OpenAI",
    defaultModel: "gpt-6-luna",
    suggestedModels: ["gpt-6-luna", "gpt-6.2-sol", "gpt-5.4-nano", "gpt-4.1-mini", "gpt-4.1"],
    modelOptions: [
      {
        id: "gpt-6-luna",
        label: "GPT-6 Luna",
        note: "Önerilen · Yeni nesil hızlı ve ekonomik",
        tier: "recommended",
      },
      {
        id: "gpt-6.2-sol",
        label: "GPT-6.2 Sol",
        note: "Güçlü günlük performans ve Türkçe kalitesi",
        tier: "pro",
      },
      {
        id: "gpt-5.4-nano",
        label: "GPT-5.4 Nano",
        note: "Ultra hızlı, düşük maliyetli",
        tier: "fast",
      },
      {
        id: "gpt-4.1-mini",
        label: "GPT-4.1 Mini",
        note: "Klasik hızlı ve tutarlı (1M bağlam)",
        tier: "fast",
      },
      {
        id: "gpt-4.1",
        label: "GPT-4.1",
        note: "Yüksek kaliteli klasik model",
        tier: "pro",
      },
    ],
    envVar: "OPENAI_API_KEY",
    docsUrl: "https://platform.openai.com/api-keys",
    keyHint: "sk-...",
    supportsWebSearch: false,
    description: "Yüksek Türkçe kalitesi ve tutarlı yapısal öneriler (canlı AniList keşfi ile desteklenir).",
  },
  groq: {
    id: "groq",
    label: "Groq (Ultra Hızlı)",
    shortLabel: "Groq",
    defaultModel: "openai/gpt-oss-120b",
    suggestedModels: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
    modelOptions: [
      {
        id: "openai/gpt-oss-120b",
        label: "GPT-OSS 120B",
        note: "Önerilen · Ultra hızlı güçlü açık ağırlıklı model",
        tier: "recommended",
      },
      {
        id: "openai/gpt-oss-20b",
        label: "GPT-OSS 20B",
        note: "En hızlı ve en ekonomik seçenek",
        tier: "fast",
      },
    ],
    envVar: "GROQ_API_KEY",
    docsUrl: "https://console.groq.com/keys",
    keyHint: "gsk_...",
    supportsWebSearch: false,
    description: "Çok hızlı çıkarım (canlı AniList keşfi ile güncel serileri yakalar; canlı listeden tüm modelleri seçebilirsin).",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter (Çoklu Model)",
    shortLabel: "OpenRouter",
    defaultModel: "google/gemini-4-hydrogen",
    suggestedModels: [
      "google/gemini-4-hydrogen",
      "google/gemini-3.8-flash",
      "openai/gpt-6-luna",
      "openai/gpt-4.1-mini",
      "anthropic/claude-sonnet-4.6",
    ],
    modelOptions: [
      {
        id: "google/gemini-4-hydrogen",
        label: "Gemini 4 Hydrogen",
        note: "Önerilen · Güncel hızlı Google modeli",
        tier: "recommended",
      },
      {
        id: "google/gemini-3.8-flash",
        label: "Gemini 3.8 Flash",
        note: "Dengeli ve hızlı Flash",
        tier: "fast",
      },
      {
        id: "openai/gpt-6-luna",
        label: "GPT-6 Luna",
        note: "Yeni nesil ekonomik OpenAI",
        tier: "fast",
      },
      {
        id: "openai/gpt-4.1-mini",
        label: "GPT-4.1 Mini",
        note: "Hızlı ve kararlı",
        tier: "fast",
      },
      {
        id: "anthropic/claude-sonnet-4.6",
        label: "Claude Sonnet 4.6",
        note: "Üst düzey Türkçe ve edebi öneri kalitesi",
        tier: "pro",
      },
    ],
    envVar: "OPENROUTER_API_KEY",
    docsUrl: "https://openrouter.ai/keys",
    keyHint: "sk-or-...",
    supportsWebSearch: false,
    description: "Tek API anahtarıyla Gemini 4, GPT-6, Claude, DeepSeek ve yüzlerce güncel modeli kullan.",
  },
  custom: {
    id: "custom",
    label: "Özel (OpenAI Uyumlu)",
    shortLabel: "Özel AI",
    defaultModel: "llama3.2",
    suggestedModels: [],
    modelOptions: [],
    envVar: "AI_API_KEY",
    docsUrl: "",
    keyHint: "Opsiyonel (Ollama için boş kalabilir)",
    supportsWebSearch: false,
    description: "DeepSeek, Together, Mistral veya sunucuda çalışan yerel Ollama (/v1) uç noktası.",
  },
};

export const AI_PROVIDER_LIST: AiProviderMeta[] = [
  AI_PROVIDERS.gemini,
  AI_PROVIDERS.openai,
  AI_PROVIDERS.groq,
  AI_PROVIDERS.openrouter,
  AI_PROVIDERS.custom,
];

/** Eski veya kullanımdan kaldırılan model ID'lerini tespit edip güncel öneriyi döndürür. */
export function getDeprecatedModelNotice(
  provider: AiProviderId,
  modelId: string | null | undefined,
): { replacement: string; reason: string } | null {
  const m = modelId?.trim().toLowerCase();
  if (!m) return null;

  if (provider === "gemini") {
    if (m.startsWith("gemini-1.") || m.startsWith("gemini-2.0") || m === "gemini-2.5-flash" || m === "gemini-2.5-pro") {
      return {
        replacement: "gemini-4-hydrogen",
        reason: `${modelId} eski / kullanımdan kaldırılıyor. Ücretsiz ve ücretli katmanda çalışan güncel Gemini 4 Hydrogen modeline geçebilirsin.`,
      };
    }
    if (m === "gemini-4-argon") {
      return {
        replacement: "gemini-4-neon",
        reason: "gemini-4-argon yerine daha hızlı gemini-4-neon veya gemini-4-carbon önerilir.",
      };
    }
  }

  if (provider === "openai" && (m === "gpt-4o" || m === "gpt-4o-mini" || m === "gpt-3.5-turbo" || m === "gpt-5-mini")) {
    return {
      replacement: "gpt-6-luna",
      reason: `${modelId} eski nesil bir model. Güncel ve ekonomik gpt-6-luna veya gpt-6.2-sol seçebilirsin.`,
    };
  }

  if (
    provider === "groq" &&
    (m === "llama-3.3-70b-versatile" || m === "llama-3.1-8b-instant" || m.includes("llama-4-scout") || m === "qwen/qwen3-32b")
  ) {
    return {
      replacement: "openai/gpt-oss-120b",
      reason: `${modelId} Groq üzerinde kullanımdan kaldırıldı. Güncel openai/gpt-oss-120b modeline geçebilirsin.`,
    };
  }

  if (provider === "openrouter" && (m === "google/gemini-2.5-flash" || m === "openai/gpt-4o-mini")) {
    return {
      replacement: "google/gemini-4-hydrogen",
      reason: `${modelId} eski nesil. Güncel google/gemini-4-hydrogen modeline geçebilirsin.`,
    };
  }

  return null;
}
