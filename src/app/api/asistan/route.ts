import { allow, clientIp, currentUser } from "@/lib/auth";
import { getAiConfig } from "@/lib/ai-config";
import { AiProviderError, type ChatTurn } from "@/lib/ai-providers";
import { runMangaAssistant, type AssistantRequest, type AssistantScope, type AssistantStatusPref } from "@/lib/assistant";

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

function parseBody(raw: unknown): AssistantRequest | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.messages) || o.messages.length === 0) return null;

  const messages: ChatTurn[] = [];
  for (const item of o.messages.slice(-10)) {
    if (!item || typeof item !== "object") return null;
    const m = item as Record<string, unknown>;
    if (m.role !== "user" && m.role !== "assistant") return null;
    if (typeof m.content !== "string") return null;
    const maxLen = m.role === "user" ? 600 : 1600;
    const content = m.content.trim().slice(0, maxLen);
    if (!content) continue;
    messages.push({ role: m.role, content });
  }

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") return null;

  const scope: AssistantScope = o.scope === "tr_stock" ? "tr_stock" : "all";
  const status: AssistantStatusPref =
    o.status === "completed" || o.status === "ongoing" || o.status === "oneshot" ? o.status : "any";

  let maxBudgetTl: number | null = null;
  if (typeof o.maxBudgetTl === "number" && Number.isFinite(o.maxBudgetTl)) {
    const n = Math.round(o.maxBudgetTl);
    if (n >= 50 && n <= 50_000) maxBudgetTl = n;
  }

  const useLibrary = o.useLibrary !== false;
  return { messages, scope, status, maxBudgetTl, useLibrary };
}

const stripDefaultPort = (h: string | null) => h?.split(",")[0]?.trim().replace(/:(80|443)$/, "") || null;

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const originHost = origin ? stripDefaultPort(URL.parse(origin)?.host ?? null) : null;
  const allowedHosts = [
    stripDefaultPort(req.headers.get("host")),
    stripDefaultPort(req.headers.get("x-forwarded-host")),
  ].filter((x): x is string => Boolean(x));
  if (!originHost || !allowedHosts.includes(originHost)) {
    return json({ error: "Geçersiz istek kaynağı." }, 403);
  }
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "İstek biçimi JSON olmalı." }, 400);
  }

  const [config, user, ip] = await Promise.all([getAiConfig(), currentUser(), clientIp()]);
  if (!config.enabled) {
    return json({ error: "Öneri Asistanı şu an geçici olarak devre dışı." }, 503);
  }
  if (!config.configured) {
    return json(
      {
        error:
          user?.role === "admin"
            ? "Öneri Asistanı için henüz bir yapay zeka API anahtarı tanımlanmamış. Yönetim Paneli → AI Asistan sayfasından ekleyebilirsin."
            : "Yapay zeka öneri asistanı şu an kurulum aşamasında. Kısa süre içinde aktif olacak!",
        code: "NOT_CONFIGURED",
      },
      503,
    );
  }

  const isAdmin = user?.role === "admin";
  if (!allow(`asistan-burst:${ip}`, isAdmin ? 20 : 6, 1)) {
    return json({ error: "Çok hızlı soru soruyorsun. Birkaç saniye bekleyip tekrar dene." }, 429);
  }
  const dailyCap = isAdmin ? Math.max(200, config.dailyLimitPerIp) : config.dailyLimitPerIp;
  if (!allow(`asistan-day:${ip}`, dailyCap, 1440)) {
    return json({ error: `Günlük ${dailyCap} asistan sorgu sınırına ulaştın. Yarın tekrar bekleriz!` }, 429);
  }

  const body = parseBody(await req.json().catch(() => null));
  if (!body) {
    return json({ error: "Lütfen geçerli bir mesaj yaz." }, 400);
  }

  try {
    const result = await runMangaAssistant(body, { userId: user?.id ?? null });
    return json(result, 200);
  } catch (err) {
    if (err instanceof AiProviderError) {
      return json({ error: err.message }, err.status);
    }
    console.error("Öneri Asistanı hatası:", err instanceof Error ? err.message : err);
    return json({ error: "Asistan şu an yanıt veremedi. Lütfen birazdan tekrar dene." }, 502);
  }
}
