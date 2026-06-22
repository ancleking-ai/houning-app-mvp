import { processClosingSpecialPush } from "./closingSpecialPush.js";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function runClosingSpecialPushCheck(): void {
  try {
    const sent = processClosingSpecialPush();
    if (sent > 0) {
      console.log(`[closing-push] daily broadcast complete, recipients=${sent}`);
    }
  } catch (err) {
    console.error("[closing-push] failed:", err);
  }
}

export function startClosingSpecialScheduler(): void {
  runClosingSpecialPushCheck();
  setInterval(runClosingSpecialPushCheck, CHECK_INTERVAL_MS);
  console.log("[closing-push] scheduler started, interval 5 min");
}
