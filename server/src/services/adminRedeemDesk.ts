import { lookupAdminCoupon, type AdminCouponListItem } from "./adminCoupons.js";
import { lookupComplaintCode, listComplaintRedemptions } from "./complaintRedeem.js";
import { listCouponRedemptions } from "./posCouponRedeem.js";

export type AdminRedeemLookupResult =
  | {
      type: "coupon";
      code: string;
      redeemable: boolean;
      status_message: string;
      coupon: AdminCouponListItem;
    }
  | {
      type: "complaint";
      code: string;
      redeemable: boolean;
      status_message: string;
      ticket_id: string;
      product_name: string;
      member_name: string | null;
      code_status: string;
    };

export interface AdminRedeemRecentItem {
  kind: "coupon" | "complaint";
  redemption_id: string;
  code: string;
  summary: string;
  channel: string;
  redeemed_by: string;
  created_at: string;
  ticket_id?: string;
  discount_yuan?: number;
  points_awarded?: number;
}

function couponStatusMessage(coupon: AdminCouponListItem): {
  redeemable: boolean;
  message: string;
} {
  if (coupon.status === "used") {
    return { redeemable: false, message: "优惠券已核销" };
  }
  if (coupon.status === "expired") {
    return { redeemable: false, message: "优惠券已过期或已作废" };
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    return { redeemable: false, message: "优惠券已过有效期" };
  }
  return { redeemable: true, message: "可核销" };
}

export function lookupRedeemCode(rawCode: string): AdminRedeemLookupResult | null {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return null;
  }

  const couponResult = lookupAdminCoupon(code);
  if (couponResult) {
    const { redeemable, message } = couponStatusMessage(couponResult.coupon);
    return {
      type: "coupon",
      code,
      redeemable,
      status_message: message,
      coupon: couponResult.coupon,
    };
  }

  const complaintResult = lookupComplaintCode(code);
  if (complaintResult) {
    const status = complaintResult.code.status;
    let redeemable = false;
    let status_message = "";
    if (status === "active") {
      redeemable = true;
      status_message = "可核销";
    } else if (status === "redeemed") {
      status_message = "换货码已核销";
    } else if (status === "revoked") {
      status_message = "换货码已作废";
    } else if (status === "expired") {
      status_message = "换货码已过期";
    } else {
      status_message = `状态：${status}`;
    }

    return {
      type: "complaint",
      code,
      redeemable,
      status_message,
      ticket_id: complaintResult.ticket_id,
      product_name: complaintResult.product_name,
      member_name: complaintResult.member_name,
      code_status: status,
    };
  }

  return null;
}

function channelLabel(channel: string): string {
  if (channel === "admin") return "店长台";
  if (channel === "pos_live") return "收银";
  if (channel === "pos_mock") return "收银(模拟)";
  return channel;
}

export function listRecentRedemptions(limit = 30): AdminRedeemRecentItem[] {
  const perKind = Math.max(Math.ceil(limit / 2), 10);
  const couponRows = listCouponRedemptions(perKind);
  const complaintRows = listComplaintRedemptions(perKind);

  const merged: AdminRedeemRecentItem[] = [
    ...couponRows.map((row) => ({
      kind: "coupon" as const,
      redemption_id: row.redemption_id,
      code: row.code,
      summary: `优惠券 · 减 ${row.discount_yuan} 元`,
      channel: channelLabel(row.channel),
      redeemed_by: row.redeemed_by,
      created_at: row.created_at,
      discount_yuan: row.discount_yuan,
      points_awarded: row.points_awarded,
    })),
    ...complaintRows.map((row) => ({
      kind: "complaint" as const,
      redemption_id: row.redemption_id,
      code: row.code,
      summary: `客诉换货 · 工单 ${row.ticket_id}`,
      channel: channelLabel(row.channel),
      redeemed_by: row.redeemed_by,
      created_at: row.created_at,
      ticket_id: row.ticket_id,
    })),
  ];

  return merged
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .slice(0, limit);
}
