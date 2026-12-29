import { cleanChatMedia } from "./chat-media";
import { drainBotQueue, runCommunityBotCycle } from "./community-bots";
import { istanbulHour, nextTickDelayMs } from "./community-bots-personas";
import { ensureReleaseThreads } from "./community";
import { cleanMarketPhotos } from "./market-photos";

const g = globalThis as unknown as {
  __mangastikCommunityStarted?: boolean;
  __mangastikCommunityTimer?: ReturnType<typeof setTimeout>;
  __mangastikBotTimer?: ReturnType<typeof setTimeout>;
  __mangastikBotQueueTimer?: ReturnType<typeof setTimeout>;
};

const EVERY_MS = 60 * 60_000;
const QUEUE_POLL_MS = 10_000;

function scheduleMaintenance(ms: number) {
  if (g.__mangastikCommunityTimer) clearTimeout(g.__mangastikCommunityTimer);
  const t = setTimeout(async () => {
    try {
      const n = await ensureReleaseThreads();
      if (n) console.log(`[Topluluk] ${n} çıkış günü başlığı açıldı`);
      const m = await cleanChatMedia();
      if (m) console.log(`[Topluluk] ${m} kullanılmayan sohbet görseli silindi`);
      const p = await cleanMarketPhotos();
      if (p) console.log(`[Pazar] ${p} kullanılmayan ilan fotoğrafı silindi`);
    } catch (e) {
      console.error("[Topluluk zamanlayıcı] hata:", e instanceof Error ? e.message : e);
    } finally {
      scheduleMaintenance(EVERY_MS);
    }
  }, ms);
  if (typeof t.unref === "function") t.unref();
  g.__mangastikCommunityTimer = t;
}

function scheduleBotCycle(ms: number) {
  if (g.__mangastikBotTimer) clearTimeout(g.__mangastikBotTimer);
  const t = setTimeout(async () => {
    try {
      const res = await runCommunityBotCycle();
      if (res.posted > 0 || res.queued > 0 || res.action === "reaction" || res.action === "profile") {
        console.log(`[Topluluk Üyeleri] ${res.summary}`);
      }
    } catch (e) {
      console.error("[Topluluk Üyeleri] tur hatası:", e instanceof Error ? e.message : e);
    } finally {
      scheduleBotCycle(nextTickDelayMs(istanbulHour()));
    }
  }, ms);
  if (typeof t.unref === "function") t.unref();
  g.__mangastikBotTimer = t;
}

function scheduleBotQueue(ms: number) {
  if (g.__mangastikBotQueueTimer) clearTimeout(g.__mangastikBotQueueTimer);
  const t = setTimeout(async () => {
    try {
      await drainBotQueue();
    } catch (e) {
      console.error("[Topluluk Üyeleri] kuyruk hatası:", e instanceof Error ? e.message : e);
    } finally {
      scheduleBotQueue(QUEUE_POLL_MS);
    }
  }, ms);
  if (typeof t.unref === "function") t.unref();
  g.__mangastikBotQueueTimer = t;
}

/** Sunucu açılışında bir kez başlatılır (instrumentation): çıkış günü başlıkları, temizlik ve topluluk sohbet aktifliği. */
export function startCommunityScheduler() {
  if (g.__mangastikCommunityStarted) return;
  if (process.env.VITEST || process.env.NEXT_PHASE === "phase-production-build") return;
  g.__mangastikCommunityStarted = true;
  scheduleMaintenance(90_000);
  // Açılıştan kısa süre sonra 50 üyeyi (ve ilk kurulumsa başlangıç sohbetini) hazırla, sonra doğal aralıklarla devam et.
  scheduleBotCycle(35_000);
  scheduleBotQueue(25_000);
}
