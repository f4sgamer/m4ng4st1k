export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAiScheduler } = await import("./lib/ai-scheduler");
    startAiScheduler();
    const { startMarketScheduler } = await import("./lib/market-jobs");
    startMarketScheduler();
    const { startCommunityScheduler } = await import("./lib/community-jobs");
    startCommunityScheduler();
  }
}
