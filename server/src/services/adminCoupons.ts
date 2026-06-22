import { getDb } from "../db/connection.js";
import {
  expireStaleCoupons,
  issueMemberCoupon,
  type MemberCoupon,
} from "./plazaCoupons.js";
import { getUserById } from "./users.js";

export interface AdminCouponListItem extends MemberCoupon {
  member_display_name: string;
  member_phone: string | null;
  pos_member_card_no: string | null;
}

export interface AdminCouponsListResult {
  coupons: AdminCouponListItem[];
  total: number;
  summary: {
    active: number;
    used: number;
    expired: number;
  };
  status: "active" | "used" | "expired" | null;
  campaign_type: string | null;
  query: string | null;
  user_id: string | null;
  offset: number;
  limit: number;
  campaign_types: string[];
}

export interface AdminCouponLookupResult {
  coupon: AdminCouponListItem;
}

type CouponRow = {
  coupon_id: string;
  user_id: string;
  code: string;
  campaign_type: string;
  title: string;
  discount_yuan: number;
  min_spend_yuan: number;
  status: string;
  pilot_store_id: string | null;
  issued_at: string;
  expires_at: string;
  redeemed_at: string | null;
  redeemed_by: string | null;
  wechat_nickname: string | null;
  phone: string | null;
  pos_member_card_no: string | null;
};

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

function mapCouponRow(row: CouponRow): AdminCouponListItem {
  const now = new Date().toISOString();
  let status = row.status as MemberCoupon["status"];
  if (status === "active" && row.expires_at < now) {
    status = "expired";
  }

  return {
    coupon_id: row.coupon_id,
    user_id: row.user_id,
    code: row.code,
    campaign_type: row.campaign_type,
    title: row.title,
    discount_yuan: row.discount_yuan,
    min_spend_yuan: row.min_spend_yuan,
    status,
    pilot_store_id: row.pilot_store_id,
    issued_at: row.issued_at,
    expires_at: row.expires_at,
    redeemed_at: row.redeemed_at,
    redeemed_by: row.redeemed_by,
    member_display_name: displayName(row),
    member_phone: row.phone,
    pos_member_card_no: row.pos_member_card_no,
  };
}

function listCampaignTypes(): string[] {
  const rows = getDb()
    .prepare(
      `SELECT DISTINCT campaign_type FROM member_coupons ORDER BY campaign_type ASC`
    )
    .all() as { campaign_type: string }[];
  return rows.map((row) => row.campaign_type);
}

function buildWhere(input: {
  status?: "active" | "used" | "expired";
  campaign_type?: string;
  query?: string;
  user_id?: string;
}): { sql: string; params: (string | number)[] } {
  expireStaleCoupons();
  const conditions: string[] = ["1=1"];
  const params: (string | number)[] = [];

  if (input.user_id) {
    conditions.push("c.user_id = ?");
    params.push(input.user_id);
  }

  if (input.status === "active") {
    conditions.push(`c.status = 'active' AND c.expires_at >= datetime('now')`);
  } else if (input.status === "used") {
    conditions.push(`c.status = 'used'`);
  } else if (input.status === "expired") {
    conditions.push(
      `(c.status = 'expired' OR (c.status = 'active' AND c.expires_at < datetime('now')))`
    );
  }

  if (input.campaign_type) {
    conditions.push("c.campaign_type = ?");
    params.push(input.campaign_type);
  }

  const trimmed = input.query?.trim();
  if (trimmed) {
    const like = `%${trimmed}%`;
    conditions.push(
      `(c.code LIKE ? COLLATE NOCASE
        OR c.title LIKE ? COLLATE NOCASE
        OR u.wechat_nickname LIKE ? COLLATE NOCASE
        OR u.phone LIKE ?
        OR u.pos_member_card_no LIKE ? COLLATE NOCASE
        OR c.user_id LIKE ? COLLATE NOCASE)`
    );
    params.push(like, like, like, like, like, like);
  }

  return { sql: conditions.join(" AND "), params };
}

const FROM_JOIN = `FROM member_coupons c LEFT JOIN users u ON u.user_id = c.user_id`;

export function listAdminCoupons(input?: {
  status?: "active" | "used" | "expired";
  campaign_type?: string;
  query?: string;
  user_id?: string;
  limit?: number;
  offset?: number;
}): AdminCouponsListResult {
  const limit = Math.min(Math.max(input?.limit ?? 30, 1), 100);
  const offset = Math.max(input?.offset ?? 0, 0);
  const trimmed = input?.query?.trim() || null;
  const campaign_type = input?.campaign_type?.trim() || null;
  const user_id = input?.user_id?.trim() || null;

  const { sql: whereSql, params: whereParams } = buildWhere({
    status: input?.status,
    campaign_type: campaign_type ?? undefined,
    query: trimmed ?? undefined,
    user_id: user_id ?? undefined,
  });

  const total = (
    getDb()
      .prepare(`SELECT COUNT(*) AS n ${FROM_JOIN} WHERE ${whereSql}`)
      .get(...whereParams) as { n: number }
  ).n;

  const summaryRow = getDb()
    .prepare(
      `SELECT
         SUM(CASE WHEN c.status = 'active' AND c.expires_at >= datetime('now') THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN c.status = 'used' THEN 1 ELSE 0 END) AS used,
         SUM(CASE WHEN c.status = 'expired' OR (c.status = 'active' AND c.expires_at < datetime('now')) THEN 1 ELSE 0 END) AS expired
       ${FROM_JOIN}
       WHERE ${whereSql}`
    )
    .get(...whereParams) as {
    active: number | null;
    used: number | null;
    expired: number | null;
  };

  const rows = getDb()
    .prepare(
      `SELECT c.coupon_id, c.user_id, c.code, c.campaign_type, c.title, c.discount_yuan,
              c.min_spend_yuan, c.status, c.pilot_store_id, c.issued_at, c.expires_at,
              c.redeemed_at, c.redeemed_by,
              u.wechat_nickname, u.phone, u.pos_member_card_no
       ${FROM_JOIN}
       WHERE ${whereSql}
       ORDER BY datetime(c.issued_at) DESC
       LIMIT ? OFFSET ?`
    )
    .all(...whereParams, limit, offset) as CouponRow[];

  return {
    coupons: rows.map(mapCouponRow),
    total,
    summary: {
      active: summaryRow.active ?? 0,
      used: summaryRow.used ?? 0,
      expired: summaryRow.expired ?? 0,
    },
    status: input?.status ?? null,
    campaign_type,
    query: trimmed,
    user_id,
    offset,
    limit,
    campaign_types: listCampaignTypes(),
  };
}

export function lookupAdminCoupon(code: string): AdminCouponLookupResult | null {
  expireStaleCoupons();
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const row = getDb()
    .prepare(
      `SELECT c.coupon_id, c.user_id, c.code, c.campaign_type, c.title, c.discount_yuan,
              c.min_spend_yuan, c.status, c.pilot_store_id, c.issued_at, c.expires_at,
              c.redeemed_at, c.redeemed_by,
              u.wechat_nickname, u.phone, u.pos_member_card_no
       ${FROM_JOIN}
       WHERE c.code = ?`
    )
    .get(normalized) as CouponRow | undefined;

  if (!row) {
    return null;
  }

  return { coupon: mapCouponRow(row) };
}

export function revokeAdminCoupon(input: {
  coupon_id: string;
  revoked_by: string;
  reason?: string | null;
}): AdminCouponListItem {
  expireStaleCoupons();
  const row = getDb()
    .prepare(
      `SELECT c.coupon_id, c.user_id, c.code, c.campaign_type, c.title, c.discount_yuan,
              c.min_spend_yuan, c.status, c.pilot_store_id, c.issued_at, c.expires_at,
              c.redeemed_at, c.redeemed_by,
              u.wechat_nickname, u.phone, u.pos_member_card_no
       ${FROM_JOIN}
       WHERE c.coupon_id = ?`
    )
    .get(input.coupon_id) as CouponRow | undefined;

  if (!row) {
    throw new Error("优惠券不存在");
  }

  const mapped = mapCouponRow(row);
  if (mapped.status !== "active") {
    throw new Error("仅有效券可作废");
  }

  getDb()
    .prepare(
      `UPDATE member_coupons
       SET status = 'expired', redeemed_by = ?
       WHERE coupon_id = ?`
    )
    .run(
      input.reason
        ? `${input.revoked_by}: ${input.reason}`
        : `${input.revoked_by}: revoked`,
      input.coupon_id
    );

  return {
    ...mapped,
    status: "expired",
    redeemed_by: input.revoked_by,
  };
}

export function issueAdminCoupon(input: {
  user_id: string;
  title: string;
  discount_yuan: number;
  min_spend_yuan: number;
  campaign_type?: string;
  expires_days?: number;
  issued_by?: string;
}): AdminCouponListItem {
  const user = getUserById(input.user_id);
  if (!user) {
    throw new Error("用户不存在");
  }

  if (!input.title.trim()) {
    throw new Error("请填写券标题");
  }

  const discount_yuan = Number(input.discount_yuan);
  const min_spend_yuan = Number(input.min_spend_yuan);
  if (!Number.isFinite(discount_yuan) || discount_yuan <= 0) {
    throw new Error("减免金额无效");
  }
  if (!Number.isFinite(min_spend_yuan) || min_spend_yuan <= 0) {
    throw new Error("门槛金额无效");
  }
  if (min_spend_yuan < discount_yuan) {
    throw new Error("门槛金额应不小于减免金额");
  }

  const expires_days = Math.min(Math.max(Number(input.expires_days) || 14, 1), 90);

  const coupon = issueMemberCoupon({
    user_id: input.user_id,
    campaign_type: input.campaign_type?.trim() || "admin_manual",
    title: input.title.trim(),
    discount_yuan,
    min_spend_yuan,
    expires_days,
  });

  return {
    ...coupon,
    member_display_name: displayName(user),
    member_phone: user.phone,
    pos_member_card_no: user.pos_member_card_no,
  };
}
