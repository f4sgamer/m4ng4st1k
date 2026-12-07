import { ensureReleaseThreads } from "./community";

const g = globalThis as unknown as { __mangastikCommunityStarted?: boolean; __mangastikCommunityTimer?: ReturnType<typeof setTimeout> };
const EVERY_MS = 60 * 60_000;

function schedule(ms: number) {
  if (g.__mangastikCommunityTimer) clearTimeout(g.__mangastikCommunityTimer);
  const t = setTimeout(async () => {
    try {
      const n = await ensureReleaseThreads();
      if (n) console.log(`[Topluluk] ${n} çıkış günü başlığı açıldı`);
    } catch (e) {
      console.error("[Topluluk zamanlayıcı] hata:", e instanceof Error ? e.message : e);
    } finally {
      schedule(EVERY_MS);
    }
  }, ms);
  if (typeof t.unref === "function") t.unref();
  g.__mangastikCommunityTimer = t;
}

/** Sunucu açılışında bir kez başlatılır (instrumentation): yeni çıkan ciltler için çıkış günü başlıkları. */
export function startCommunityScheduler() {
  if (g.__mangastikCommunityStarted) return;
  if (process.env.VITEST || process.env.NEXT_PHASE === "phase-production-build") return;
  g.__mangastikCommunityStarted = true;
  schedule(90_000);
}
