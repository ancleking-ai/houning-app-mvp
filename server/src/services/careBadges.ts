import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { todayDateKey } from "../constants/cashRewards.js";
import { currentMonthKey } from "./plazaBadges.js";
import { issueMemberCoupon } from "./plazaCoupons.js";

export interface CareMemberBadge {
  badge_id: string;
  user_id: string;
  badge_type: CareBadgeType;
  badge_label: string;
  period_key: string;
  rank: number;
  is_active: boolean;
  expires_at: string;
  created_at: string;
}

export const CARE_BADGE_META = {
  care_guardian: { label: "心意守护者", permanent: true },
  care_streak_7: { label: "坚持顾家", permanent: false, expiresDays: 30 },
  care_redeemed: { label: "礼物已送达", permanent: true },
  care_saver_month: { label: "顾家达人", permanent: false, expiresDays: 31 },
} as const;

export type CareBadgeType = keyof typeof CARE_BADGE_META;

const CARE_BADGE_TYPES = new Set<string>(Object.keys(CARE_BADGE_META));

export function isCareBadgeType(value: string): value is CareBadgeType {
  return CARE_BADGE_TYPES.has(value);
}

function nowIso(): string {
  return new Date().toISOString();
}

function farFutureIso(): string {
  return "2099-12-31T23:59:59.999Z";
}

function mapCareBadgeRow(row: {
  badge_id: string;
  user_id: string;
  badge_type: string;
  period_key: string;
  rank: number;
  is_active: number;
  expires_at: string;
  created_at: string;
}): CareMemberBadge | null {
  if (!isCareBadgeType(row.badge_type)) {
    return null;
  }
  return {
    badge_id: row.badge_id,
    user_id: row.user_id,
    badge_type: row.badge_type,
    badge_label: CARE_BADGE_META[row.badge_type].label,
    period_key: row.period_key,
    rank: row.rank,
    is_active: row.is_active === 1 && row.expires_at > nowIso(),
    expires_at: row.expires_at,
    created_at: row.created_at,
  };
}

export function getCareBadgeLabel(badgeType: string): string | null {
  if (!isCareBadgeType(badgeType)) {
    return null;
  }
  return CARE_BADGE_META[badgeType].label;
}

function hasCareBadge(userId: string, badgeType: CareBadgeType, periodKey: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM member_badges
       WHERE user_id = ? AND badge_type = ? AND period_key = ?`
    )
    .get(userId, badgeType, periodKey);
  return Boolean(row);
}

export function awardCareBadge(input: {
  userId: string;
  badgeType: CareBadgeType;
  periodKey: string;
  rank?: number;
  deactivateSameType?: boolean;
}): CareMemberBadge | null {
  if (hasCareBadge(input.userId, input.badgeType, input.periodKey)) {
    return null;
  }

  const meta = CARE_BADGE_META[input.badgeType];
  const createdAt = nowIso();
  const expiresAt = meta.permanent
    ? farFutureIso()
    : new Date(Date.now() + (meta.expiresDays ?? 30) * 86400000).toISOString();
  const badgeId = randomUUID().replace(/-/g, "").slice(0, 16);
  const db = getDb();

  db.transaction(() => {
    if (input.deactivateSameType !== false) {
      db.prepare(
        `UPDATE member_badges SET is_active = 0
         WHERE user_id = ? AND badge_type = ?`
      ).run(input.userId, input.badgeType);
    }
    db.prepare(
      `INSERT INTO member_badges (
         badge_id, user_id, badge_type, period_key, rank, is_active, expires_at, created_at
       ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      badgeId,
      input.userId,
      input.badgeType,
      input.periodKey,
      input.rank ?? 1,
      expiresAt,
      createdAt
    );
  })();

  if (input.badgeType === "care_streak_7") {
    issueMemberCoupon({
      user_id: input.userId,
      campaign_type: "care_streak_7",
      title: "坚持顾家 · 心意券",
      discount_yuan: 2,
      min_spend_yuan: 30,
      expires_days: 30,
    });
  }

  return {
    badge_id: badgeId,
    user_id: input.userId,
    badge_type: input.badgeType,
    badge_label: meta.label,
    period_key: input.periodKey,
    rank: input.rank ?? 1,
    is_active: true,
    expires_at: expiresAt,
    created_at: createdAt,
  };
}

export function listCareUserBadges(userId: string, limit = 50): CareMemberBadge[] {
  const placeholders = [...CARE_BADGE_TYPES].map(() => "?").join(", ");
  const rows = getDb()
    .prepare(
      `SELECT badge_id, user_id, badge_type, period_key, rank, is_active, expires_at, created_at
       FROM member_badges
       WHERE user_id = ? AND badge_type IN (${placeholders})
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, ...CARE_BADGE_TYPES, limit) as Array<{
    badge_id: string;
    user_id: string;
    badge_type: string;
    period_key: string;
    rank: number;
    is_active: number;
    expires_at: string;
    created_at: string;
  }>;

  return rows
    .map((row) => mapCareBadgeRow(row))
    .filter((badge): badge is CareMemberBadge => badge !== null);
}

export function getActiveCareBadgeLabel(userId: string): string | null {
  const placeholders = [...CARE_BADGE_TYPES].map(() => "?").join(", ");
  const row = getDb()
    .prepare(
      `SELECT badge_type FROM member_badges
       WHERE user_id = ? AND badge_type IN (${placeholders})
         AND is_active = 1 AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId, ...CARE_BADGE_TYPES, nowIso()) as { badge_type: string } | undefined;

  if (!row || !isCareBadgeType(row.badge_type)) {
    return null;
  }
  return CARE_BADGE_META[row.badge_type].label;
}

function countUserLedgerEntries(userId: string): number {
  const row = getDb()
    .prepare(`SELECT COUNT(*) AS count FROM care_savings_ledger WHERE user_id = ?`)
    .get(userId) as { count: number };
  return row.count;
}

function hasJarCheckinInLast7Days(userId: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS count FROM cash_reward_checkins
       WHERE user_id = ? AND jar_credited_yuan > 0
         AND checkin_date >= date('now', '-6 days', 'localtime')`
    )
    .get(userId) as { count: number };
  if (row.count > 0) {
    return true;
  }
  const ledgerRow = getDb()
    .prepare(
      `SELECT COUNT(*) AS count FROM care_savings_ledger
       WHERE user_id = ? AND source_type IN ('checkin', 'checkin_task')
         AND created_at >= datetime('now', '-7 days')`
    )
    .get(userId) as { count: number };
  return ledgerRow.count > 0;
}

export function evaluateCareGuardian(userId: string): CareMemberBadge | null {
  const goalRow = getDb()
    .prepare(
      `SELECT goal_id FROM care_savings_goals
       WHERE user_id = ? AND status IN ('active', 'unlocked', 'redeemed')
       ORDER BY created_at ASC LIMIT 1`
    )
    .get(userId);
  if (!goalRow || countUserLedgerEntries(userId) <= 0) {
    return null;
  }
  return awardCareBadge({
    userId,
    badgeType: "care_guardian",
    periodKey: "lifetime",
    deactivateSameType: false,
  });
}

export function evaluateCareStreak7(userId: string, streakDay: number): CareMemberBadge | null {
  if (streakDay < 7 || streakDay % 7 !== 0) {
    return null;
  }
  if (!hasJarCheckinInLast7Days(userId)) {
    return null;
  }
  const today = todayDateKey();
  return awardCareBadge({
    userId,
    badgeType: "care_streak_7",
    periodKey: `streak7-${today}`,
  });
}

export function evaluateCareRedeemed(userId: string): CareMemberBadge | null {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS count FROM care_savings_goals
       WHERE user_id = ? AND status = 'redeemed'`
    )
    .get(userId) as { count: number };
  if (row.count <= 0) {
    return null;
  }
  return awardCareBadge({
    userId,
    badgeType: "care_redeemed",
    periodKey: "lifetime",
    deactivateSameType: false,
  });
}

export function listCareSaverLeaderboard(periodKey: string, limit = 10): Array<{
  user_id: string;
  total_yuan: number;
  display_name: string;
}> {
  const [y, m] = periodKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1)).toISOString();
  const end = new Date(Date.UTC(y, m, 1)).toISOString();

  const rows = getDb()
    .prepare(
      `SELECT l.user_id, SUM(l.saved_yuan) AS total_yuan,
              u.wechat_nickname, u.phone
       FROM care_savings_ledger l
       JOIN users u ON u.user_id = l.user_id
       WHERE l.created_at >= ? AND l.created_at < ?
       GROUP BY l.user_id
       ORDER BY total_yuan DESC
       LIMIT ?`
    )
    .all(start, end, limit) as Array<{
    user_id: string;
    total_yuan: number;
    wechat_nickname: string | null;
    phone: string | null;
  }>;

  return rows.map((row) => ({
    user_id: row.user_id,
    total_yuan: Math.round(row.total_yuan * 100) / 100,
    display_name:
      row.wechat_nickname?.trim() ||
      row.phone?.trim() ||
      `会员${row.user_id.slice(0, 6)}`,
  }));
}

export function settleCareSaverMonthly(referenceDate = new Date()): {
  settled: boolean;
  period_key: string;
  badges: CareMemberBadge[];
} {
  const prev = new Date(referenceDate);
  prev.setMonth(prev.getMonth() - 1);
  const periodKey = currentMonthKey(prev);

  const existing = getDb()
    .prepare(
      `SELECT run_id FROM leaderboard_runs WHERE badge_type = ? AND period_key = ?`
    )
    .get("care_saver_month", periodKey);
  if (existing) {
    throw new Error(`${periodKey} 顾家达人榜已结算`);
  }

  const entries = listCareSaverLeaderboard(periodKey, 10);
  if (entries.length === 0) {
    throw new Error(`${periodKey} 暂无进罐数据，无法结算`);
  }

  const createdAt = nowIso();
  const runId = randomUUID().replace(/-/g, "").slice(0, 16);
  const badges: CareMemberBadge[] = [];

  getDb().transaction(() => {
    entries.forEach((entry, index) => {
      const rank = index + 1;
      const badge = awardCareBadge({
        userId: entry.user_id,
        badgeType: "care_saver_month",
        periodKey,
        rank,
      });
      if (badge) {
        badges.push(badge);
        issueMemberCoupon({
          user_id: entry.user_id,
          campaign_type: "care_saver_month",
          title: `顾家达人 Top${rank}`,
          discount_yuan: rank <= 3 ? 8 : rank <= 6 ? 5 : 3,
          min_spend_yuan: 50,
          expires_days: 31,
        });
      }
    });

    getDb()
      .prepare(
        `INSERT INTO leaderboard_runs (run_id, badge_type, period_key, settled_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(runId, "care_saver_month", periodKey, createdAt);
  })();

  return { settled: true, period_key: periodKey, badges };
}

export function evaluateCareBadgesAfterCheckin(
  userId: string,
  streakDay: number
): CareMemberBadge | null {
  return evaluateCareStreak7(userId, streakDay);
}

export function streakDaysUntilCareStreak7(streakDays: number, checkedInToday: boolean): number {
  if (streakDays <= 0) {
    return checkedInToday ? 6 : 7;
  }
  const mod = streakDays % 7;
  if (mod === 0 && checkedInToday) {
    return 0;
  }
  if (mod === 0) {
    return 1;
  }
  return 7 - mod;
}
