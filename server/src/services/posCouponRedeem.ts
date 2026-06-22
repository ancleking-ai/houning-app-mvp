import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getPosMode } from "./posMember.js";
import { getUserById } from "./users.js";
import type { MemberCoupon } from "./plazaCoupons.js";
import { expireStaleCoupons } from "./plazaCoupons.js";
import { refreshMemberHabitTags } from "./memberHabitTags.js";

export type RedeemChannel = "admin" | "pos_mock" | "pos_live";

export interface CouponRedemption {
  redemption_id: string;
  coupon_id: string;
  user_id: string;
  code: string;
  channel: RedeemChannel;
  redeemed_by: string;
  store_id: string | null;
  order_amount: number | null;
  discount_yuan: number;
  points_awarded: number;
  pos_member_id: string | null;
  pos_sync_status: "ok" | "skipped" | "failed";
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getPilotStoreId(): string {
  return process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001";
}

async function syncLivePosRedemption(input: {
  code: string;
  pos_member_id: string;
  discount_yuan: number;
  order_amount: number | null;
}): Promise<{ ok: boolean; points_awarded: number }> {
  const baseUrl = process.env.POS_API_BASE_URL;
  const apiKey = process.env.POS_API_KEY;
  if (!baseUrl || !apiKey) {
    return { ok: false, points_awarded: 0 };
  }

  try {
    const response = await fetch(new URL("/coupons/redeem", baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        code: input.code,
        member_id: input.pos_member_id,
        store_id: getPilotStoreId(),
        order_amount: input.order_amount,
        discount_yuan: input.discount_yuan,
      }),
    });

    if (!response.ok) {
      return { ok: false, points_awarded: 0 };
    }

    const body = (await response.json()) as { points_awarded?: number };
    return {
      ok: true,
      points_awarded: Number(body.points_awarded) || 0,
    };
  } catch {
    return { ok: false, points_awarded: 0 };
  }
}

function awardMockPoints(userId: string, points: number): number {
  if (points <= 0) {
    return 0;
  }

  const user = getUserById(userId);
  if (!user?.pos_member_id) {
    return 0;
  }

  const current = user.pos_member_points ?? 0;
  const next = current + points;
  getDb()
    .prepare(
      `UPDATE users SET pos_member_points = ?, pos_synced_at = ? WHERE user_id = ?`
    )
    .run(next, nowIso(), userId);

  return points;
}

export async function redeemMemberCoupon(input: {
  code: string;
  redeemedBy: string;
  channel: RedeemChannel;
  order_amount?: number | null;
}): Promise<{ coupon: MemberCoupon; redemption: CouponRedemption }> {
  expireStaleCoupons();
  const normalized = input.code.trim().toUpperCase();
  const row = getDb()
    .prepare(
      `SELECT coupon_id, user_id, code, campaign_type, title, discount_yuan, min_spend_yuan,
              status, pilot_store_id, issued_at, expires_at, redeemed_at, redeemed_by
       FROM member_coupons WHERE code = ?`
    )
    .get(normalized) as {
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
  } | undefined;

  if (!row) {
    throw new Error("券码不存在");
  }
  if (row.status === "used") {
    throw new Error("券码已核销");
  }
  if (row.status === "expired" || row.expires_at < nowIso()) {
    throw new Error("券码已过期");
  }

  const orderAmount =
    input.order_amount != null && Number.isFinite(input.order_amount)
      ? Math.max(0, input.order_amount)
      : null;
  if (orderAmount != null && orderAmount < row.min_spend_yuan) {
    throw new Error(`订单金额未满 ${row.min_spend_yuan} 元，不可核销`);
  }

  const user = getUserById(row.user_id);
  const posMemberId = user?.pos_member_id ?? null;
  const redeemed_at = nowIso();
  const redemption_id = randomUUID().replace(/-/g, "").slice(0, 16);

  let points_awarded = 0;
  let pos_sync_status: CouponRedemption["pos_sync_status"] = "skipped";

  if (input.channel === "admin") {
    pos_sync_status = "skipped";
  } else if (getPosMode() === "live" && posMemberId) {
    const result = await syncLivePosRedemption({
      code: row.code,
      pos_member_id: posMemberId,
      discount_yuan: row.discount_yuan,
      order_amount: orderAmount,
    });
    if (!result.ok) {
      throw new Error("POS 核销同步失败，请稍后重试");
    }
    points_awarded = result.points_awarded || Math.floor(row.discount_yuan);
    if (points_awarded > 0) {
      awardMockPoints(row.user_id, points_awarded);
    }
    pos_sync_status = "ok";
  } else if (posMemberId) {
    points_awarded = Math.floor(row.discount_yuan);
    awardMockPoints(row.user_id, points_awarded);
    pos_sync_status = "ok";
    console.log(
      `[POS Mock] 券码核销 code=${row.code} member=${posMemberId} 减${row.discount_yuan}元 +${points_awarded}积分`
    );
  }

  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `UPDATE member_coupons SET status = 'used', redeemed_at = ?, redeemed_by = ?
       WHERE coupon_id = ?`
    ).run(redeemed_at, input.redeemedBy, row.coupon_id);

    db.prepare(
      `INSERT INTO coupon_redemptions (
         redemption_id, coupon_id, user_id, code, channel, redeemed_by,
         store_id, order_amount, discount_yuan, points_awarded,
         pos_member_id, pos_sync_status, created_at
       ) VALUES (
         @redemption_id, @coupon_id, @user_id, @code, @channel, @redeemed_by,
         @store_id, @order_amount, @discount_yuan, @points_awarded,
         @pos_member_id, @pos_sync_status, @created_at
       )`
    ).run({
      redemption_id,
      coupon_id: row.coupon_id,
      user_id: row.user_id,
      code: row.code,
      channel: input.channel,
      redeemed_by: input.redeemedBy,
      store_id: row.pilot_store_id ?? getPilotStoreId(),
      order_amount: orderAmount,
      discount_yuan: row.discount_yuan,
      points_awarded,
      pos_member_id: posMemberId,
      pos_sync_status,
      created_at: redeemed_at,
    });
  })();

  const coupon: MemberCoupon = {
    coupon_id: row.coupon_id,
    user_id: row.user_id,
    code: row.code,
    campaign_type: row.campaign_type,
    title: row.title,
    discount_yuan: row.discount_yuan,
    min_spend_yuan: row.min_spend_yuan,
    status: "used",
    pilot_store_id: row.pilot_store_id,
    issued_at: row.issued_at,
    expires_at: row.expires_at,
    redeemed_at,
    redeemed_by: input.redeemedBy,
  };

  const redemption: CouponRedemption = {
    redemption_id,
    coupon_id: row.coupon_id,
    user_id: row.user_id,
    code: row.code,
    channel: input.channel,
    redeemed_by: input.redeemedBy,
    store_id: row.pilot_store_id ?? getPilotStoreId(),
    order_amount: orderAmount,
    discount_yuan: row.discount_yuan,
    points_awarded,
    pos_member_id: posMemberId,
    pos_sync_status,
    created_at: redeemed_at,
  };

  refreshMemberHabitTags(row.user_id);
  return { coupon, redemption };
}

export function listCouponRedemptions(limit = 50): CouponRedemption[] {
  const rows = getDb()
    .prepare(
      `SELECT redemption_id, coupon_id, user_id, code, channel, redeemed_by,
              store_id, order_amount, discount_yuan, points_awarded,
              pos_member_id, pos_sync_status, created_at
       FROM coupon_redemptions
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as CouponRedemption[];

  return rows;
}

export function getPlazaAdminStats() {
  const db = getDb();
  const count = (sql: string) =>
    (db.prepare(sql).get() as { n: number }).n;

  return {
    posts_published: count(`SELECT COUNT(*) AS n FROM dish_posts WHERE status = 'published'`),
    posts_hidden: count(`SELECT COUNT(*) AS n FROM dish_posts WHERE status = 'hidden'`),
    total_likes: count(`SELECT COUNT(*) AS n FROM post_likes`),
    total_comments: count(`SELECT COUNT(*) AS n FROM post_comments`),
    coupons_issued: count(`SELECT COUNT(*) AS n FROM member_coupons`),
    coupons_active: count(
      `SELECT COUNT(*) AS n FROM member_coupons WHERE status = 'active' AND expires_at > datetime('now')`
    ),
    coupons_redeemed: count(`SELECT COUNT(*) AS n FROM member_coupons WHERE status = 'used'`),
    redemptions_pos: count(
      `SELECT COUNT(*) AS n FROM coupon_redemptions WHERE channel IN ('pos_mock', 'pos_live')`
    ),
    points_awarded_total: (
      db
        .prepare(`SELECT COALESCE(SUM(points_awarded), 0) AS n FROM coupon_redemptions`)
        .get() as { n: number }
    ).n,
  };
}
