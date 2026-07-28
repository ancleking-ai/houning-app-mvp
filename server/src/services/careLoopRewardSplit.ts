import { getCareLoopConfig } from "./careLoopConfig.js";

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getEffectiveJarSplitRatio(): number {
  const config = getCareLoopConfig();
  if (!config.enabled || config.ui_skin === "classic_cash") {
    return 0;
  }
  return config.jar_split_ratio;
}

export function splitCareLoopReward(
  rewardYuan: number,
  streakDay: number
): { jar_share: number; wallet_share: number; streak_bonus_yuan: number } {
  const ratio = getEffectiveJarSplitRatio();
  const reward = roundYuan(rewardYuan);
  if (ratio <= 0 || reward <= 0) {
    return { jar_share: 0, wallet_share: reward, streak_bonus_yuan: 0 };
  }

  const baseJar = roundYuan(reward * ratio);
  let wallet_share = roundYuan(reward - baseJar);
  let jar_share = baseJar;
  let streak_bonus_yuan = 0;

  const config = getCareLoopConfig();
  if (streakDay > 0 && streakDay % 7 === 0 && config.streak_day7_multiplier > 1) {
    streak_bonus_yuan = roundYuan(baseJar * (config.streak_day7_multiplier - 1));
    jar_share = roundYuan(baseJar + streak_bonus_yuan);
  }

  if (wallet_share < 0) {
    wallet_share = 0;
  }

  return { jar_share, wallet_share, streak_bonus_yuan };
}

export function buildCareCreditHeadline(input: {
  jar_credited_yuan: number;
  pending_added_yuan: number;
  beneficiary_label: string | null;
  streak_day: number;
}): string {
  const { jar_credited_yuan, pending_added_yuan, beneficiary_label, streak_day } = input;

  if (jar_credited_yuan > 0 && beneficiary_label) {
    if (streak_day > 0 && streak_day % 7 === 0) {
      return `本周第 7 天，已为${beneficiary_label}攒入 ¥${jar_credited_yuan.toFixed(2)}`;
    }
    return `已为${beneficiary_label}攒入 ¥${jar_credited_yuan.toFixed(2)}`;
  }

  if (pending_added_yuan > 0) {
    return `今日心意 ¥${pending_added_yuan.toFixed(2)} 已暂存，选个目标后会自动并入`;
  }

  if (jar_credited_yuan > 0) {
    return `今日心意 ¥${jar_credited_yuan.toFixed(2)} 已进心意罐`;
  }

  return "今日心意已签，厚宁记住了您的坚持";
}
