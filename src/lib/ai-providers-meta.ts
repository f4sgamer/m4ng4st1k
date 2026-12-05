export type AiProviderId = "gemini" | "openai" | "groq" | "openrouter" | "custom";

export type AiProviderMeta = {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  defaultModel: string;
  suggestedModels: string[];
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
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    envVar: "GEMINI_API_KEY",
    docsUrl: "https://aistudio.google.com/apikey",
    keyHint: "AIza...",
    supportsWebSearch: true,
    description: "Ücretsiz katman + Google Search canlı web araması ile yeni çıkan serileri anında bulur.",
  },
  openai: {
    id: "openai",
    label: "OpenAI (GPT)",
    shortLabel: "OpenAI",
    defaultModel: "gpt-4o-mini",
    suggestedModels: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o"],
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
    defaultModel: "llama-3.3-70b-versatile",
    suggestedModels: ["llama-3.3-70b-versatile", "meta-llama/llama-4-scout-17b-16e-instruct", "qwen/qwen3-32b"],
    envVar: "GROQ_API_KEY",
    docsUrl: "https://console.groq.com/keys",
    keyHint: "gsk_...",
    supportsWebSearch: false,
    description: "Ücretsiz katmanlı çok hızlı çıkarım (canlı AniList keşfi ile güncel serileri yakalar).",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter (Çoklu Model)",
    shortLabel: "OpenRouter",
    defaultModel: "google/gemini-2.5-flash",
    suggestedModels: [
      "google/gemini-2.5-flash",
      "openai/gpt-4o-mini",
      "anthropic/claude-3.5-haiku",
      "deepseek/deepseek-chat-v3-0324",
    ],
    envVar: "OPENROUTER_API_KEY",
    docsUrl: "https://openrouter.ai/keys",
    keyHint: "sk-or-...",
    supportsWebSearch: false,
    description: "Tek API anahtarıyla Gemini, GPT, Claude, DeepSeek ve ücretsiz modelleri kullan.",
  },
  custom: {
    id: "custom",
    label: "Özel (OpenAI Uyumlu)",
    shortLabel: "Özel AI",
    defaultModel: "llama3.2",
    suggestedModels: [],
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
