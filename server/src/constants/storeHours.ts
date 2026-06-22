/** 试点店营业与关门前推送配置（Asia/Shanghai） */
export const STORE_HOURS = {
  timezone: "Asia/Shanghai",
  /** 每日关门时间 */
  closeHour: 22,
  closeMinute: 0,
  /** 关门前多少分钟推送特价提醒 */
  pushMinutesBeforeClose: 60,
  /** 推送窗口宽度（分钟），避免 scheduler 漏跑 */
  pushWindowMinutes: 10,
  storeName: "厚宁生活超市",
} as const;

export function getChinaNow(): Date {
  return new Date(new Date().toLocaleString("en-US", { timeZone: STORE_HOURS.timezone }));
}

export function getChinaDateKey(date = getChinaNow()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMinutesUntilClose(now = getChinaNow()): number {
  const close = new Date(now);
  close.setHours(STORE_HOURS.closeHour, STORE_HOURS.closeMinute, 0, 0);
  return Math.round((close.getTime() - now.getTime()) / 60_000);
}

export function getClosingPushTargetMinutes(): number {
  return STORE_HOURS.closeHour * 60 + STORE_HOURS.closeMinute - STORE_HOURS.pushMinutesBeforeClose;
}

export function formatCloseTimeLabel(): string {
  return `${String(STORE_HOURS.closeHour).padStart(2, "0")}:${String(STORE_HOURS.closeMinute).padStart(2, "0")}`;
}

export function formatPushTimeLabel(): string {
  const target = getClosingPushTargetMinutes();
  const h = Math.floor(target / 60);
  const m = target % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function isInClosingPushWindow(now = getChinaNow()): boolean {
  const minutesUntilClose = getMinutesUntilClose(now);
  const target = STORE_HOURS.pushMinutesBeforeClose;
  const window = STORE_HOURS.pushWindowMinutes;
  return minutesUntilClose <= target && minutesUntilClose > target - window;
}

export function isBeforeStoreClose(now = getChinaNow()): boolean {
  return getMinutesUntilClose(now) > 0;
}
