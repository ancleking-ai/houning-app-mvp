import { buildCheckinCalendar } from "../constants/cashRewards.js";
import { getCareLoopConfig } from "./careLoopConfig.js";
import { getCareSavingsOverview, type CareGoalView } from "./careSavings.js";
import { listCareUserBadges, streakDaysUntilCareStreak7 } from "./careBadges.js";
import { getCashRewardConfig } from "./cashRewardConfig.js";
import { getCashRewardStatus } from "./cashRewards.js";
import { getPendingYuan } from "./careSavingsPending.js";

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

function jarDisplayHeadline(goal: CareGoalView | null): string {
  if (!goal) {
    return "设个心意目标，把日常省钱攒成送给家人的礼物";
  }
  if (goal.status === "unlocked") {
    return `送给${goal.beneficiary_label}的礼物已攒满，厚宁等您来换购`;
  }
  return `为${goal.beneficiary_label}攒入 ¥${roundYuan(goal.progress_yuan).toFixed(2)}，心意罐 ${goal.progress_pct.toFixed(0)}%`;
}

function resolveNextStreakDay(input: {
  streak_days: number;
  checked_in_today: boolean;
  last_checkin_date: string | null;
}): number {
  const rewards = getCashRewardConfig().checkin_base_rewards;
  const calendar = buildCheckinCalendar({
    streak_days: input.streak_days,
    checked_in_today: input.checked_in_today,
    last_checkin_date: input.last_checkin_date,
    checkin_rewards: rewards,
  });
  const pending = calendar.find((day) => day.state === "today_pending");
  if (pending) {
    return pending.day;
  }
  if (input.checked_in_today) {
    return ((input.streak_days - 1) % rewards.length) + 1;
  }
  return 1;
}

function careLoopCalendarHeadline(input: {
  checked_in_today: boolean;
  streak_days: number;
  next_streak_day: number;
  beneficiary_label: string | null;
  progress_yuan: number;
}): string {
  const { checked_in_today, streak_days, next_streak_day, beneficiary_label, progress_yuan } =
    input;

  if (checked_in_today) {
    if (beneficiary_label && progress_yuan > 0) {
      return `今日心意已签 · 已为${beneficiary_label}攒 ¥${roundYuan(progress_yuan).toFixed(2)} · 连续 ${streak_days} 天`;
    }
    return streak_days > 0
      ? `今日心意已签 · 已连续陪伴 ${streak_days} 天，明天继续添心意`
      : "今日心意已签，明天继续添心意";
  }

  if (next_streak_day === 7) {
    return "本周第 7 天，厚宁为你多添一份心意";
  }
  if (streak_days > 0) {
    return `连续陪伴 ${streak_days} 天 · 今日心意待签`;
  }
  return "明日来签到添心意，厚宁陪您慢慢攒";
}

export interface CareLoopOverview {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  show_combined_home_banner: boolean;
  beneficiary_label: string | null;
  copy: {
    hub_title: string;
    hub_checkin_cta: string;
    hub_jar_cta: string;
    hub_goal_cta: string;
    checkin_page_title: string;
  };
  jar: {
    progress_yuan: number;
    target_yuan: number;
    progress_pct: number;
    pending_yuan: number;
    display_headline: string;
    active_goal: CareGoalView | null;
  };
  checkin: {
    checked_in_today: boolean;
    streak_days: number;
    wallet_balance_yuan: number;
    withdraw_threshold: number;
    next_streak_day: number;
    calendar_headline: string;
  };
  badges: {
    care_badges: ReturnType<typeof listCareUserBadges>;
    latest_unlock: ReturnType<typeof listCareUserBadges>[number] | null;
    streak_days_until_streak_7: number;
  };
}

export function getCareLoopOverview(userId: string): CareLoopOverview {
  const config = getCareLoopConfig();
  const savings = getCareSavingsOverview(userId);
  const cash = getCashRewardStatus(userId);
  const activeGoal = savings.active_goal;
  const beneficiaryLabel = activeGoal?.beneficiary_label ?? null;
  const progressYuan = activeGoal?.progress_yuan ?? 0;
  const pendingYuan = getPendingYuan(userId);
  const nextStreakDay = resolveNextStreakDay({
    streak_days: cash.wallet.streak_days,
    checked_in_today: cash.wallet.checked_in_today,
    last_checkin_date: cash.wallet.last_checkin_date,
  });

  const calendarHeadline =
    config.ui_skin === "care_loop"
      ? careLoopCalendarHeadline({
          checked_in_today: cash.wallet.checked_in_today,
          streak_days: cash.wallet.streak_days,
          next_streak_day: nextStreakDay,
          beneficiary_label: beneficiaryLabel,
          progress_yuan: progressYuan,
        })
      : cash.checkin_calendar_headline;

  const careBadges = listCareUserBadges(userId);
  const streakDaysUntil = streakDaysUntilCareStreak7(
    cash.wallet.streak_days,
    cash.wallet.checked_in_today
  );

  return {
    enabled: config.enabled,
    ui_skin: config.ui_skin,
    show_combined_home_banner: config.show_combined_home_banner,
    beneficiary_label: beneficiaryLabel,
    copy: {
      hub_title: config.copy.hub_title,
      hub_checkin_cta: config.copy.hub_checkin_cta,
      hub_jar_cta: config.copy.hub_jar_cta,
      hub_goal_cta: config.copy.hub_goal_cta,
      checkin_page_title: config.copy.checkin_page_title,
    },
    jar: {
      progress_yuan: progressYuan,
      target_yuan: activeGoal?.target_yuan ?? 0,
      progress_pct: activeGoal?.progress_pct ?? 0,
      pending_yuan: pendingYuan,
      display_headline: jarDisplayHeadline(activeGoal),
      active_goal: activeGoal,
    },
    checkin: {
      checked_in_today: cash.wallet.checked_in_today,
      streak_days: cash.wallet.streak_days,
      wallet_balance_yuan: cash.wallet.balance_yuan,
      withdraw_threshold: cash.wallet.withdraw_threshold,
      next_streak_day: nextStreakDay,
      calendar_headline: calendarHeadline,
    },
    badges: {
      care_badges: careBadges,
      latest_unlock: careBadges[0] ?? null,
      streak_days_until_streak_7: streakDaysUntil,
    },
  };
}
