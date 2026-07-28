import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { issueLeaderboardCoupon } from "./plazaCoupons.js";
import {
  getActiveCareBadgeLabel,
  getCareBadgeLabel,
  listCareUserBadges,
  type CareBadgeType,
} from "./careBadges.js";

export const BADGE_META = {
  chef: { label: "厨神", period: "week" as const, couponDiscount: [8, 5, 3] },
  frugal: { label: "勤俭持家", period: "week" as const, couponDiscount: [5, 5, 5] },
  filial: { label: "孝子贤孙", period: "month" as const, couponDiscount: [8, 8, 8] },
} as const;

export type BadgeType = keyof typeof BADGE_META;
export type MemberBadgeType = BadgeType | CareBadgeType;

export interface MemberBadge {
  badge_id: string;
  user_id: string;
  badge_type: MemberBadgeType;
  badge_label: string;
  period_key: string;
  rank: number;
  is_active: boolean;
  expires_at: string;
  created_at: string;
}

function resolveBadgeLabel(badgeType: string): string {
  if (badgeType in BADGE_META) {
    return BADGE_META[badgeType as BadgeType].label;
  }
  const careLabel = getCareBadgeLabel(badgeType);
  if (careLabel) {
    return careLabel;
  }
  return badgeType;
}

export interface LeaderboardEntry {
  user_id: string;
  display_name: string;
  score: number;
  rank: number;
  badge_label: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function currentWeekKey(date = new Date()): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function currentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function periodBounds(
  type: BadgeType,
  periodKey: string
): { start: string; end: string } {
  if (BADGE_META[type].period === "week") {
    const start = new Date(`${periodKey}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    return { start: start.toISOString(), end: end.toISOString() };
  }

  const [y, m] = periodKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

function userDisplayName(row: {
  wechat_nickname: string | null;
  phone: string | null;
  user_id: string;
}): string {
  return (
    row.wechat_nickname?.trim() ||
    row.phone?.trim() ||
    `会员${row.user_id.slice(0, 6)}`
  );
}

export function getActiveBadgeLabel(userId: string): string | null {
  const careLabel = getActiveCareBadgeLabel(userId);
  if (careLabel) {
    return careLabel;
  }

  const row = getDb()
    .prepare(
      `SELECT badge_type FROM member_badges
       WHERE user_id = ? AND is_active = 1 AND expires_at > ?
         AND badge_type IN ('chef', 'frugal', 'filial')
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId, nowIso()) as { badge_type: BadgeType } | undefined;

  return row ? BADGE_META[row.badge_type].label : null;
}

export function listLeaderboard(type: BadgeType, limit = 10): LeaderboardEntry[] {
  const periodKey =
    BADGE_META[type].period === "week" ? currentWeekKey() : currentMonthKey();
  const { start, end } = periodBounds(type, periodKey);

  type Row = {
    user_id: string;
    score: number;
    wechat_nickname: string | null;
    phone: string | null;
  };

  let rows: Row[];

  if (type === "chef") {
    rows = getDb()
      .prepare(
        `SELECT p.user_id, COUNT(*) AS score, u.wechat_nickname, u.phone
         FROM post_likes pl
         JOIN dish_posts p ON p.post_id = pl.post_id
         JOIN users u ON u.user_id = p.user_id
         WHERE p.status = 'published' AND pl.created_at >= ? AND pl.created_at < ?
         GROUP BY p.user_id
         ORDER BY score DESC
         LIMIT ?`
      )
      .all(start, end, limit) as Row[];
  } else if (type === "frugal") {
    rows = getDb()
      .prepare(
        `SELECT p.user_id, COUNT(*) AS score, u.wechat_nickname, u.phone
         FROM post_favorites pf
         JOIN dish_posts p ON p.post_id = pf.post_id
         JOIN users u ON u.user_id = p.user_id
         WHERE p.status = 'published' AND pf.created_at >= ? AND pf.created_at < ?
         GROUP BY p.user_id
         ORDER BY score DESC
         LIMIT ?`
      )
      .all(start, end, limit) as Row[];
  } else {
    const commentRows = getDb()
      .prepare(
        `SELECT p.user_id, COUNT(*) AS score, u.wechat_nickname, u.phone
         FROM post_comments c
         JOIN dish_posts p ON p.post_id = c.post_id
         JOIN users u ON u.user_id = p.user_id
         WHERE p.status = 'published' AND c.quick_tag = '适合老人'
           AND c.created_at >= ? AND c.created_at < ?
         GROUP BY p.user_id`
      )
      .all(start, end) as Row[];

    const redeemRows = getDb()
      .prepare(
        `SELECT g.user_id, COUNT(*) AS score, u.wechat_nickname, u.phone
         FROM care_savings_goals g
         JOIN users u ON u.user_id = g.user_id
         WHERE g.status = 'redeemed' AND g.audience = 'parent'
           AND g.redeemed_at >= ? AND g.redeemed_at < ?
         GROUP BY g.user_id`
      )
      .all(start, end) as Row[];

    const merged = new Map<string, Row>();
    for (const row of commentRows) {
      merged.set(row.user_id, { ...row });
    }
    for (const row of redeemRows) {
      const existing = merged.get(row.user_id);
      if (existing) {
        existing.score += row.score;
      } else {
        merged.set(row.user_id, { ...row });
      }
    }
    rows = [...merged.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  return rows.map((row, index) => ({
    user_id: row.user_id,
    display_name: userDisplayName(row),
    score: row.score,
    rank: index + 1,
    badge_label: getActiveBadgeLabel(row.user_id),
  }));
}

export function listUserBadges(
  userId: string,
  scope: "all" | "care" | "plaza" = "all"
): MemberBadge[] {
  if (scope === "care") {
    return listCareUserBadges(userId);
  }

  const rows = getDb()
    .prepare(
      `SELECT badge_id, user_id, badge_type, period_key, rank, is_active, expires_at, created_at
       FROM member_badges WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 50`
    )
    .all(userId) as {
    badge_id: string;
    user_id: string;
    badge_type: string;
    period_key: string;
    rank: number;
    is_active: number;
    expires_at: string;
    created_at: string;
  }[];

  const mapped = rows
    .filter((row) => {
      if (scope === "plaza") {
        return row.badge_type in BADGE_META;
      }
      return true;
    })
    .map((row) => ({
      badge_id: row.badge_id,
      user_id: row.user_id,
      badge_type: row.badge_type as MemberBadgeType,
      badge_label: resolveBadgeLabel(row.badge_type),
      period_key: row.period_key,
      rank: row.rank,
      is_active: row.is_active === 1 && row.expires_at > nowIso(),
      expires_at: row.expires_at,
      created_at: row.created_at,
    }));

  return mapped;
}

export function settleLeaderboard(type: BadgeType): {
  settled: boolean;
  badges: MemberBadge[];
  period_key: string;
} {
  const periodKey =
    BADGE_META[type].period === "week" ? currentWeekKey() : currentMonthKey();

  const existing = getDb()
    .prepare(
      `SELECT run_id FROM leaderboard_runs WHERE badge_type = ? AND period_key = ?`
    )
    .get(type, periodKey);
  if (existing) {
    throw new Error(`${BADGE_META[type].label} 本期已结算`);
  }

  const entries = listLeaderboard(type, 3);
  if (entries.length === 0) {
    throw new Error("本期暂无数据，无法结算");
  }

  const expiresAt = new Date();
  if (BADGE_META[type].period === "week") {
    expiresAt.setDate(expiresAt.getDate() + 7);
  } else {
    expiresAt.setMonth(expiresAt.getMonth() + 1);
  }
  const expiresIso = expiresAt.toISOString();
  const createdAt = nowIso();
  const runId = randomUUID().replace(/-/g, "").slice(0, 16);
  const db = getDb();
  const badges: MemberBadge[] = [];

  db.transaction(() => {
    for (const entry of entries) {
      const badgeId = randomUUID().replace(/-/g, "").slice(0, 16);
      db.prepare(`UPDATE member_badges SET is_active = 0 WHERE user_id = ?`).run(
        entry.user_id
      );
      db.prepare(
        `INSERT INTO member_badges (
           badge_id, user_id, badge_type, period_key, rank, is_active, expires_at, created_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(
        badgeId,
        entry.user_id,
        type,
        periodKey,
        entry.rank,
        expiresIso,
        createdAt
      );

      badges.push({
        badge_id: badgeId,
        user_id: entry.user_id,
        badge_type: type,
        badge_label: BADGE_META[type].label,
        period_key: periodKey,
        rank: entry.rank,
        is_active: true,
        expires_at: expiresIso,
        created_at: createdAt,
      });

      issueLeaderboardCoupon(entry.user_id, {
        campaign_type: `${type}_leaderboard`,
        title: `${BADGE_META[type].label} Top${entry.rank}`,
        discount_yuan:
          BADGE_META[type].couponDiscount[
            Math.min(entry.rank - 1, BADGE_META[type].couponDiscount.length - 1)
          ],
        min_spend_yuan:
          type === "filial" ? 50 : type === "frugal" ? 40 : 30,
      });
    }

    db.prepare(
      `INSERT INTO leaderboard_runs (run_id, badge_type, period_key, settled_at)
       VALUES (?, ?, ?, ?)`
    ).run(runId, type, periodKey, createdAt);
  })();

  return { settled: true, badges, period_key: periodKey };
}

export function getLeaderboardMeta(type: BadgeType) {
  const periodKey =
    BADGE_META[type].period === "week" ? currentWeekKey() : currentMonthKey();
  const settled = Boolean(
    getDb()
      .prepare(
        `SELECT 1 FROM leaderboard_runs WHERE badge_type = ? AND period_key = ?`
      )
      .get(type, periodKey)
  );

  return {
    badge_type: type,
    badge_label: BADGE_META[type].label,
    period: BADGE_META[type].period,
    period_key: periodKey,
    settled,
  };
}
