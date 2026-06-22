import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";

export interface MemberCoupon {
  coupon_id: string;
  user_id: string;
  code: string;
  campaign_type: string;
  title: string;
  discount_yuan: number;
  min_spend_yuan: number;
  status: "active" | "used" | "expired";
  pilot_store_id: string | null;
  issued_at: string;
  expires_at: string;
  redeemed_at: string | null;
  redeemed_by: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function generateCouponCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "HN";
  for (let i = 0; i < 8; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function mapCouponRow(row: {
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
}): MemberCoupon {
  const now = nowIso();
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
  };
}

export function expireStaleCoupons(): void {
  getDb()
    .prepare(
      `UPDATE member_coupons SET status = 'expired'
       WHERE status = 'active' AND expires_at < ?`
    )
    .run(nowIso());
}

function insertCoupon(input: {
  user_id: string;
  campaign_type: string;
  title: string;
  discount_yuan: number;
  min_spend_yuan: number;
  expires_days: number;
}): MemberCoupon {
  const coupon_id = randomUUID().replace(/-/g, "").slice(0, 16);
  const issued_at = nowIso();
  const expires_at = addDays(input.expires_days);
  const db = getDb();

  let code = generateCouponCode();
  while (db.prepare(`SELECT 1 FROM member_coupons WHERE code = ?`).get(code)) {
    code = generateCouponCode();
  }

  db.prepare(
    `INSERT INTO member_coupons (
       coupon_id, user_id, code, campaign_type, title,
       discount_yuan, min_spend_yuan, status, pilot_store_id, issued_at, expires_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
  ).run(
    coupon_id,
    input.user_id,
    code,
    input.campaign_type,
    input.title,
    input.discount_yuan,
    input.min_spend_yuan,
    process.env.POS_PILOT_STORE_ID ?? null,
    issued_at,
    expires_at
  );

  return mapCouponRow({
    coupon_id,
    user_id: input.user_id,
    code,
    campaign_type: input.campaign_type,
    title: input.title,
    discount_yuan: input.discount_yuan,
    min_spend_yuan: input.min_spend_yuan,
    status: "active",
    pilot_store_id: process.env.POS_PILOT_STORE_ID ?? null,
    issued_at,
    expires_at,
    redeemed_at: null,
    redeemed_by: null,
  });
}

export function issueMemberCoupon(input: {
  user_id: string;
  campaign_type: string;
  title: string;
  discount_yuan: number;
  min_spend_yuan: number;
  expires_days: number;
}): MemberCoupon {
  return insertCoupon(input);
}

export function hasFamilyProfileCoupon(userId: string): boolean {
  const existing = getDb()
    .prepare(
      `SELECT coupon_id FROM member_coupons
       WHERE user_id = ? AND campaign_type = 'family_profile_complete' LIMIT 1`
    )
    .get(userId);
  return Boolean(existing);
}

export function issueFamilyProfileCoupon(userId: string): MemberCoupon | null {
  if (hasFamilyProfileCoupon(userId)) {
    return null;
  }

  return insertCoupon({
    user_id: userId,
    campaign_type: "family_profile_complete",
    title: "完善家庭资料礼",
    discount_yuan: 5,
    min_spend_yuan: 50,
    expires_days: 30,
  });
}

export function issueFirstPostCoupon(userId: string): MemberCoupon | null {
  const existing = getDb()
    .prepare(
      `SELECT coupon_id FROM member_coupons
       WHERE user_id = ? AND campaign_type = 'first_post' LIMIT 1`
    )
    .get(userId);
  if (existing) {
    return null;
  }

  const postCount = getDb()
    .prepare(`SELECT COUNT(*) AS n FROM dish_posts WHERE user_id = ?`)
    .get(userId) as { n: number };
  if (postCount.n !== 1) {
    return null;
  }

  return insertCoupon({
    user_id: userId,
    campaign_type: "first_post",
    title: "首晒礼遇",
    discount_yuan: 3,
    min_spend_yuan: 30,
    expires_days: 14,
  });
}

export function issueLeaderboardCoupon(
  userId: string,
  input: {
    campaign_type: string;
    title: string;
    discount_yuan: number;
    min_spend_yuan: number;
  }
): MemberCoupon {
  return insertCoupon({
    user_id: userId,
    campaign_type: input.campaign_type,
    title: input.title,
    discount_yuan: input.discount_yuan,
    min_spend_yuan: input.min_spend_yuan,
    expires_days: 14,
  });
}

export function listUserCoupons(userId: string): MemberCoupon[] {
  expireStaleCoupons();
  const rows = getDb()
    .prepare(
      `SELECT coupon_id, user_id, code, campaign_type, title, discount_yuan, min_spend_yuan,
              status, pilot_store_id, issued_at, expires_at, redeemed_at, redeemed_by
       FROM member_coupons WHERE user_id = ?
       ORDER BY issued_at DESC LIMIT 50`
    )
    .all(userId) as Parameters<typeof mapCouponRow>[0][];

  return rows.map(mapCouponRow);
}
