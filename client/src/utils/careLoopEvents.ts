export const CARE_LOOP_UPDATED = "care-loop-updated";

/** 心意罐 / 签到等闭环状态变更后触发，供首页 Banner 刷新 */
export function notifyCareLoopUpdated(): void {
  window.dispatchEvent(new CustomEvent(CARE_LOOP_UPDATED));
}
