import { getDb } from "../db/connection.js";
import { CARE_BADGE_META, type CareBadgeType } from "./careBadges.js";
import { todayDateKey } from "../constants/cashRewards.js";

export interface CareLoopFunnelStats {
  purchase_completed: number;
  hub_view: number;
  goal_created: number;
  checkin_with_jar: number;
  redeemed: number;
}

export interface CareLoopStats {
  period_days: number;
  since: string;
  funnel: CareLoopFunnelStats;
  conversion: {
    purchase_to_hub_pct: number | null;
    hub_to_goal_pct: number | null;
    goal_to_checkin_pct: number | null;
    checkin_to_redeem_pct: number | null;
    purchase_to_redeem_pct: number | null;
  };
  operational: {
    active_goals: number;
    pending_users: number;
    pending_yuan_total: number;
    checkins_today: number;
    jar_credits_period_yuan: number;
    care_badges_awarded: number;
  };
  badge_distribution: Record<CareBadgeType, number>;
  daily: Array<{
    date: string;
    hub_views: number;
    goal_created: number;
    checkin_jar: number;
    redeems: number;
  }>;
  analytics_totals: Record<string, number>;
}

function pct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) {
    return null;
  }
  return Math.round((numerator / denominator) * 1000) / 10;
}

function countEventsSince(eventName: string, since: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM analytics_events
       WHERE event_name = ? AND datetime(created_at) >= datetime(?)`
    )
    .get(eventName, since) as { n: number };
  return row.n;
}

function countDailyEvents(eventName: string, since: string): Map<string, number> {
  const rows = getDb()
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS n
       FROM analytics_events
       WHERE event_name = ? AND datetime(created_at) >= datetime(?)
       GROUP BY substr(created_at, 1, 10)`
    )
    .all(eventName, since) as { date: string; n: number }[];
  return new Map(rows.map((row) => [row.date, row.n]));
}

export function getCareLoopStats(days = 7): CareLoopStats {
  const period_days = Math.min(Math.max(days, 1), 90);
  const sinceDate = new Date();
  sinceDate.setDate(sinceDate.getDate() - period_days);
  const since = sinceDate.toISOString();
  const today = todayDateKey();

  const careEventNames = [
    "care_loop_hub_view",
    "care_loop_hub_click_checkin",
    "care_loop_hub_click_jar",
    "care_checkin_jar_credit",
    "care_pending_release",
    "care_badge_unlock",
    "care_jar_goal_created",
    "care_jar_redeem",
    "cash_checkin",
    "purchase_completed",
  ];

  const analytics_totals: Record<string, number> = {};
  for (const name of careEventNames) {
    analytics_totals[name] = countEventsSince(name, since);
  }

  const hubDaily = countDailyEvents("care_loop_hub_view", since);
  const goalDaily = countDailyEvents("care_jar_goal_created", since);
  const jarCheckinDaily = countDailyEvents("care_checkin_jar_credit", since);
  const redeemDaily = countDailyEvents("care_jar_redeem", since);

  const funnel: CareLoopFunnelStats = {
    purchase_completed: analytics_totals.purchase_completed ?? 0,
    hub_view: analytics_totals.care_loop_hub_view ?? 0,
    goal_created: analytics_totals.care_jar_goal_created ?? 0,
    checkin_with_jar: analytics_totals.care_checkin_jar_credit ?? 0,
    redeemed: analytics_totals.care_jar_redeem ?? 0,
  };

  const activeGoalsRow = getDb()
    .prepare(
      `SELECT COUNT(*) AS count FROM care_savings_goals
       WHERE status IN ('active', 'unlocked')`
    )
    .get() as { count: number };

  const pendingRow = getDb()
    .prepare(
      `SELECT COUNT(*) AS users, COALESCE(SUM(pending_yuan), 0) AS total
       FROM care_savings_pending WHERE pending_yuan > 0`
    )
    .get() as { users: number; total: number };

  const checkinsTodayRow = getDb()
    .prepare(
      `SELECT COUNT(*) AS count FROM cash_reward_checkins WHERE checkin_date = ?`
    )
    .get(today) as { count: number };

  const jarPeriodRow = getDb()
    .prepare(
      `SELECT COALESCE(SUM(saved_yuan), 0) AS total FROM care_savings_ledger
       WHERE source_type IN ('checkin', 'checkin_task', 'streak_bonus', 'pending_release')
         AND datetime(created_at) >= datetime(?)`
    )
    .get(since) as { total: number };

  const badgeDistribution = {} as Record<CareBadgeType, number>;
  for (const type of Object.keys(CARE_BADGE_META) as CareBadgeType[]) {
    const row = getDb()
      .prepare(`SELECT COUNT(*) AS count FROM member_badges WHERE badge_type = ?`)
      .get(type) as { count: number };
    badgeDistribution[type] = row.count;
  }

  const careBadgesTotal = Object.values(badgeDistribution).reduce((sum, n) => sum + n, 0);

  const dates = new Set<string>([
    ...hubDaily.keys(),
    ...goalDaily.keys(),
    ...jarCheckinDaily.keys(),
    ...redeemDaily.keys(),
  ]);
  const daily = [...dates]
    .sort()
    .map((date) => ({
      date,
      hub_views: hubDaily.get(date) ?? 0,
      goal_created: goalDaily.get(date) ?? 0,
      checkin_jar: jarCheckinDaily.get(date) ?? 0,
      redeems: redeemDaily.get(date) ?? 0,
    }));

  return {
    period_days,
    since,
    funnel,
    conversion: {
      purchase_to_hub_pct: pct(funnel.hub_view, funnel.purchase_completed),
      hub_to_goal_pct: pct(funnel.goal_created, funnel.hub_view),
      goal_to_checkin_pct: pct(funnel.checkin_with_jar, funnel.goal_created),
      checkin_to_redeem_pct: pct(funnel.redeemed, funnel.checkin_with_jar),
      purchase_to_redeem_pct: pct(funnel.redeemed, funnel.purchase_completed),
    },
    operational: {
      active_goals: activeGoalsRow.count,
      pending_users: pendingRow.users,
      pending_yuan_total: Math.round(pendingRow.total * 100) / 100,
      checkins_today: checkinsTodayRow.count,
      jar_credits_period_yuan: Math.round(jarPeriodRow.total * 100) / 100,
      care_badges_awarded: careBadgesTotal,
    },
    badge_distribution: badgeDistribution,
    daily,
    analytics_totals,
  };
}
