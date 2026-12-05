export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAiScheduler } = await import("./lib/ai-scheduler");
    startAiScheduler();
  }
}
