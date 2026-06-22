import { getDb } from "../db/connection.js";
import { listPosPurchases, type PosPurchase } from "./posMember.js";
import { getFamilyProfileStatus, type FamilyProfileStatus } from "./familyMembers.js";
import { listUserCoupons, type MemberCoupon } from "./plazaCoupons.js";
import { getUserById } from "./users.js";
import { getMemberHabitTags, summarizeHabitTagsForDebug } from "./memberHabitTags.js";
import type { ComplaintStatus } from "./complaintTickets.js";

export interface AdminMemberSummary {
  user_id: string;
  display_name: string;
  auth_provider: "anonymous" | "wechat";
  phone: string | null;
  pos_member_card_no: string | null;
  pos_member_tier: string | null;
  pos_member_points: number | null;
  purchase_count: number;
  last_purchase_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminMembersOverview {
  total_users: number;
  wechat_users: number;
  pos_bound_users: number;
  members: AdminMemberSummary[];
  query: string | null;
}

export interface AdminMemberComplaintSummary {
  ticket_id: string;
  product_name: string;
  status: ComplaintStatus;
  created_at: string;
}

export interface AdminMemberDetail {
  member: AdminMemberSummary & {
    family_size: number;
    health_preferences: string[];
    family_profile_completed_at: string | null;
  };
  family_profile: FamilyProfileStatus | null;
  coupons: MemberCoupon[];
  complaints: AdminMemberComplaintSummary[];
  recent_purchases: PosPurchase[];
  habit_tags: ReturnType<typeof summarizeHabitTagsForDebug>;
}

function displayName(row: {
  wechat_nickname: string | null;
  phone: string | null;
  pos_member_card_no: string | null;
  user_id: string;
}): string {
  return (
    row.wechat_nickname?.trim() ||
    row.phone?.trim() ||
    row.pos_member_card_no?.trim() ||
    row.user_id.slice(0, 8)
  );
}

function mapMemberRow(row: {
  user_id: string;
  auth_provider: string;
  wechat_nickname: string | null;
  phone: string | null;
  pos_member_card_no: string | null;
  pos_member_tier: string | null;
  pos_member_points: number | null;
  created_at: string;
  updated_at: string;
  purchase_count: number;
  last_purchase_at: string | null;
}): AdminMemberSummary {
  return {
    user_id: row.user_id,
    display_name: displayName(row),
    auth_provider: row.auth_provider === "wechat" ? "wechat" : "anonymous",
    phone: row.phone,
    pos_member_card_no: row.pos_member_card_no,
    pos_member_tier: row.pos_member_tier,
    pos_member_points: row.pos_member_points,
    purchase_count: row.purchase_count,
    last_purchase_at: row.last_purchase_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function listMemberRows(limit: number, query?: string) {
  const capped = Math.min(Math.max(limit, 1), 200);
  const trimmed = query?.trim();

  if (trimmed) {
    const like = `%${trimmed}%`;
    return getDb()
      .prepare(
        `SELECT
           u.user_id, u.auth_provider, u.wechat_nickname, u.phone,
           u.pos_member_card_no, u.pos_member_tier, u.pos_member_points,
           u.created_at, u.updated_at,
           (SELECT COUNT(*) FROM pos_purchases pp WHERE pp.user_id = u.user_id) AS purchase_count,
           (SELECT MAX(purchased_at) FROM pos_purchases pp WHERE pp.user_id = u.user_id) AS last_purchase_at
         FROM users u
         WHERE u.wechat_nickname LIKE ? COLLATE NOCASE
            OR u.phone LIKE ?
            OR u.pos_member_card_no LIKE ? COLLATE NOCASE
            OR u.user_id LIKE ? COLLATE NOCASE
         ORDER BY datetime(u.updated_at) DESC
         LIMIT ?`
      )
      .all(like, like, like, like, capped) as Parameters<typeof mapMemberRow>[0][];
  }

  return getDb()
    .prepare(
      `SELECT
         u.user_id, u.auth_provider, u.wechat_nickname, u.phone,
         u.pos_member_card_no, u.pos_member_tier, u.pos_member_points,
         u.created_at, u.updated_at,
         (SELECT COUNT(*) FROM pos_purchases pp WHERE pp.user_id = u.user_id) AS purchase_count,
         (SELECT MAX(purchased_at) FROM pos_purchases pp WHERE pp.user_id = u.user_id) AS last_purchase_at
       FROM users u
       ORDER BY datetime(u.updated_at) DESC
       LIMIT ?`
    )
    .all(capped) as Parameters<typeof mapMemberRow>[0][];
}

export function getAdminMembersOverview(limit = 50, query?: string): AdminMembersOverview {
  const trimmed = query?.trim() || null;
  const rows = listMemberRows(limit, trimmed ?? undefined);

  const totals = getDb()
    .prepare(
      `SELECT
         COUNT(*) AS total_users,
         SUM(CASE WHEN auth_provider = 'wechat' THEN 1 ELSE 0 END) AS wechat_users,
         SUM(CASE WHEN pos_member_id IS NOT NULL THEN 1 ELSE 0 END) AS pos_bound_users
       FROM users`
    )
    .get() as {
    total_users: number;
    wechat_users: number;
    pos_bound_users: number;
  };

  const members = rows.map(mapMemberRow);

  return {
    total_users: totals.total_users,
    wechat_users: totals.wechat_users,
    pos_bound_users: totals.pos_bound_users,
    members,
    query: trimmed,
  };
}

export function getAdminMemberDetail(userId: string): AdminMemberDetail | null {
  const user = getUserById(userId);
  if (!user) {
    return null;
  }

  const purchaseStats = getDb()
    .prepare(
      `SELECT
         COUNT(*) AS purchase_count,
         MAX(purchased_at) AS last_purchase_at
       FROM pos_purchases WHERE user_id = ?`
    )
    .get(userId) as { purchase_count: number; last_purchase_at: string | null };

  const member = mapMemberRow({
    user_id: user.user_id,
    auth_provider: user.auth_provider,
    wechat_nickname: user.wechat_nickname,
    phone: user.phone,
    pos_member_card_no: user.pos_member_card_no,
    pos_member_tier: user.pos_member_tier,
    pos_member_points: user.pos_member_points,
    created_at: user.created_at,
    updated_at: user.updated_at,
    purchase_count: purchaseStats.purchase_count,
    last_purchase_at: purchaseStats.last_purchase_at,
  });

  const complaints = getDb()
    .prepare(
      `SELECT ticket_id, product_name, status, created_at
       FROM complaint_tickets
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 10`
    )
    .all(userId) as AdminMemberComplaintSummary[];

  const family_profile = getFamilyProfileStatus(userId);
  const habit_tags = summarizeHabitTagsForDebug(getMemberHabitTags(userId));

  return {
    member: {
      ...member,
      family_size: user.family_size,
      health_preferences: user.health_preferences,
      family_profile_completed_at: family_profile?.family_profile_completed_at ?? null,
    },
    family_profile,
    coupons: listUserCoupons(userId),
    complaints,
    recent_purchases: listPosPurchases(userId, 8),
    habit_tags,
  };
}

export function getAdminMemberPurchases(userId: string, limit = 10): PosPurchase[] {
  const row = getDb()
    .prepare(`SELECT user_id FROM users WHERE user_id = ?`)
    .get(userId);
  if (!row) {
    throw new Error(`用户 ${userId} 不存在`);
  }
  return listPosPurchases(userId, limit);
}
