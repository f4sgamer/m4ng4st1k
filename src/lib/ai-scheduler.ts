import { countPendingAiListings, getAiSettings, runAiAutoMatcher } from "@/ingest/ai-matcher";

const INITIAL_DELAY_MS = 45_000;
const DRAIN_DELAY_MS = 2 * 60_000;
const IDLE_DELAY_MS = 30 * 60_000;

const g = globalThis as unknown as {
  __mangastikAiSchedulerStarted?: boolean;
  __mangastikAiTimer?: ReturnType<typeof setTimeout>;
};

async function tick() {
  let nextDelay = IDLE_DELAY_MS;
  try {
    const cfg = await getAiSettings();
    if (cfg.autoEnabled) {
      const pending = await countPendingAiListings();
      if (pending > 0) {
        const res = await runAiAutoMatcher({ trigger: "auto", maxItems: cfg.batchLimit });
        if (res.processed > 0) {
          console.log(`[AI Otomasyon] (${res.engine}) ${res.summary}`);
        }
        const remaining = await countPendingAiListings();
        if (remaining > 0 && res.processed > 0 && res.processed > res.skipped) {
          nextDelay = DRAIN_DELAY_MS;
        }
      }
    }
  } catch (e) {
    console.error("[AI Otomasyon] arka plan turu uyarısı:", e instanceof Error ? e.message : e);
  } finally {
    schedule(nextDelay);
  }
}

function schedule(delayMs: number) {
  if (g.__mangastikAiTimer) clearTimeout(g.__mangastikAiTimer);
  const t = setTimeout(() => {
    void tick();
  }, delayMs);
  if (typeof t.unref === "function") t.unref();
  g.__mangastikAiTimer = t;
}

/** Sunucu başladığında arka planda AI eşleştirme otomasyonunu başlatır (tekil kilitli). */
export function startAiScheduler() {
  if (g.__mangastikAiSchedulerStarted) return;
  if (process.env.VITEST || process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.DATABASE_URL && process.env.NEXT_PUBLIC_DEMO !== "0") return;

  g.__mangastikAiSchedulerStarted = true;
  schedule(INITIAL_DELAY_MS);
}
