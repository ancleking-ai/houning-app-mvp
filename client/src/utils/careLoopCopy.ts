import type { CareLoopOverview, CareSavingsCreditResult } from "../types/api";
import { formatPriceYuan } from "./price";

/** 购后枢纽主文案：优先本单进罐结果，其次 overview */
export function careLoopHubHeadline(
  overview: CareLoopOverview | null,
  purchaseCredit?: CareSavingsCreditResult | null
): string {
  if (purchaseCredit?.headline?.trim()) {
    if (purchaseCredit.active_goal && purchaseCredit.credited_yuan > 0) {
      const beneficiary = purchaseCredit.active_goal.beneficiary_label;
      const amount = formatPriceYuan(purchaseCredit.credited_yuan);
      const pct = purchaseCredit.active_goal.progress_pct.toFixed(0);
      return `本单为${beneficiary}攒入 ${amount}，心意罐 ${pct}%`;
    }
    if (purchaseCredit.order_saved_yuan > 0 && !purchaseCredit.active_goal) {
      const saved = formatPriceYuan(purchaseCredit.order_saved_yuan);
      return `本单帮你省了 ${saved}，设个心意目标，下次就能攒起来`;
    }
    return purchaseCredit.headline;
  }

  if (overview?.jar.display_headline) {
    return overview.jar.display_headline;
  }

  return "把日常省钱攒成送给家人的礼物，厚宁陪您慢慢来";
}

export function careLoopHubSubline(overview: CareLoopOverview | null): string | null {
  if (!overview) {
    return null;
  }
  return overview.checkin.calendar_headline;
}
