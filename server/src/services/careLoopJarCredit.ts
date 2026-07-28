import {
  creditCareJarFromActivity,
  getActiveCareGoal,
  type CareJarActivitySourceType,
} from "./careSavings.js";
import { addPendingYuan } from "./careSavingsPending.js";
import {
  buildCareCreditHeadline,
  getEffectiveJarSplitRatio,
  splitCareLoopReward,
} from "./careLoopRewardSplit.js";

export interface CareLoopJarApplyResult {
  jar_credited_yuan: number;
  wallet_credited_yuan: number;
  pending_added_yuan: number;
  care_headline: string;
  streak_bonus_yuan: number;
}

export function applyCareLoopReward(input: {
  userId: string;
  reward_yuan: number;
  streak_day: number;
  source_type: Extract<CareJarActivitySourceType, "checkin" | "checkin_task">;
  source_ref: string;
}): CareLoopJarApplyResult {
  const split = splitCareLoopReward(input.reward_yuan, input.streak_day);
  const jarSplitRatio = getEffectiveJarSplitRatio();
  const goal = getActiveCareGoal(input.userId);
  const beneficiary = goal?.beneficiary_label ?? null;

  let jar_credited_yuan = 0;
  let pending_added_yuan = 0;

  if (split.jar_share > 0) {
    if (goal && goal.status === "active") {
      const credited = creditCareJarFromActivity({
        userId: input.userId,
        goalId: goal.goal_id,
        source_type: input.source_type,
        source_ref: input.source_ref,
        saved_yuan: split.jar_share,
        meta: {
          streak_day: input.streak_day,
          jar_split_ratio: jarSplitRatio,
          streak_bonus_yuan: split.streak_bonus_yuan,
        },
      });
      jar_credited_yuan = credited.credited_yuan;
    } else {
      pending_added_yuan = addPendingYuan(input.userId, split.jar_share);
    }
  }

  const care_headline = buildCareCreditHeadline({
    jar_credited_yuan,
    pending_added_yuan,
    beneficiary_label: beneficiary,
    streak_day: input.streak_day,
  });

  return {
    jar_credited_yuan,
    wallet_credited_yuan: split.wallet_share,
    pending_added_yuan,
    care_headline,
    streak_bonus_yuan: split.streak_bonus_yuan,
  };
}
