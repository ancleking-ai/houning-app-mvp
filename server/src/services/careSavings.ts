import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import {
  getCareGoalAudienceLabel,
  type CareGoalTemplateDef,
} from "../constants/careSavings.js";
import {
  getCareSavingsConfig,
  getResolvedCareGoalTemplate,
  getResolvedCareGoalTemplates,
} from "./careSavingsConfig.js";
import { listFamilyMembers } from "./familyMembers.js";
import { issueMemberCoupon } from "./plazaCoupons.js";
import { getUserById } from "./users.js";
import { saveProductIds } from "./savedShoppingList.js";
import type { DeliveryOrderLineItem } from "./deliveryOrders.js";
import { clearPendingYuan, getPendingYuan } from "./careSavingsPending.js";
import { evaluateCareGuardian, evaluateCareRedeemed } from "./careBadges.js";

export type CareSavingsSourceType = "delivery_order" | "pos_purchase";
export type CareJarActivitySourceType =
  | "checkin"
  | "checkin_task"
  | "streak_bonus"
  | "pending_release";
export type CareSavingsLedgerSourceType = CareSavingsSourceType | CareJarActivitySourceType;

export interface CareSavingsBreakdownLine {
  product_id: string;
  product_name: string;
  list_diff_yuan: number;
  promo_share_yuan: number;
  saved_yuan: number;
}

export interface CareGoalProductView {
  product_id: string;
  product_name: string;
  price: number;
  list_price: number | null;
  image_url: string | null;
  shelf_zone: string;
}

export interface CareGoalView {
  goal_id: string;
  template_id: string;
  audience: string;
  beneficiary_label: string;
  title: string;
  subtitle: string;
  compliance_note: string;
  product: CareGoalProductView;
  target_yuan: number;
  progress_yuan: number;
  progress_pct: number;
  status: "active" | "unlocked" | "redeemed" | "cancelled";
  unlocked_at: string | null;
  redeemed_at: string | null;
  coupon_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface CareSavingsLedgerEntry {
  entry_id: string;
  saved_yuan: number;
  source_type: CareSavingsLedgerSourceType;
  source_ref: string;
  purchase_at: string;
  created_at: string;
  headline: string;
}

export interface CareSavingsCreditResult {
  order_saved_yuan: number;
  credited_yuan: number;
  active_goal: CareGoalView | null;
  headline: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

function loadProductView(productId: string): CareGoalProductView | null {
  const row = getDb()
    .prepare(
      `SELECT product_id, product_name, price, list_price, image_url, shelf_zone
       FROM products WHERE product_id = ?`
    )
    .get(productId) as
    | {
        product_id: string;
        product_name: string;
        price: number;
        list_price: number | null;
        image_url: string | null;
        shelf_zone: string;
      }
    | undefined;
  if (!row) {
    return null;
  }
  return {
    product_id: row.product_id,
    product_name: row.product_name,
    price: roundYuan(row.price),
    list_price: row.list_price != null ? roundYuan(row.list_price) : null,
    image_url: row.image_url,
    shelf_zone: row.shelf_zone,
  };
}

function mapGoalRow(row: {
  goal_id: string;
  template_id: string;
  audience: string;
  beneficiary_label: string;
  product_id: string;
  target_yuan: number;
  progress_yuan: number;
  status: string;
  unlocked_at: string | null;
  redeemed_at: string | null;
  coupon_id: string | null;
  created_at: string;
  updated_at: string;
}): CareGoalView | null {
  const template = getResolvedCareGoalTemplate(row.template_id);
  const product = loadProductView(row.product_id);
  if (!template || !product) {
    return null;
  }
  let coupon_code: string | null = null;
  if (row.coupon_id) {
    const coupon = getDb()
      .prepare(`SELECT code FROM member_coupons WHERE coupon_id = ?`)
      .get(row.coupon_id) as { code: string } | undefined;
    coupon_code = coupon?.code ?? null;
  }
  const target = roundYuan(row.target_yuan);
  const progress = roundYuan(row.progress_yuan);
  return {
    goal_id: row.goal_id,
    template_id: row.template_id,
    audience: row.audience,
    beneficiary_label: row.beneficiary_label,
    title: template.title,
    subtitle: template.subtitle,
    compliance_note: template.compliance_note,
    product,
    target_yuan: target,
    progress_yuan: progress,
    progress_pct: target > 0 ? Math.min(100, Math.round((progress / target) * 1000) / 10) : 0,
    status: row.status as CareGoalView["status"],
    unlocked_at: row.unlocked_at,
    redeemed_at: row.redeemed_at,
    coupon_code,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function getGoalRow(goalId: string) {
  return getDb()
    .prepare(`SELECT * FROM care_savings_goals WHERE goal_id = ?`)
    .get(goalId) as
    | {
        goal_id: string;
        user_id: string;
        template_id: string;
        audience: string;
        beneficiary_label: string;
        product_id: string;
        target_yuan: number;
        progress_yuan: number;
        status: string;
        unlocked_at: string | null;
        redeemed_at: string | null;
        coupon_id: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;
}

export function getActiveCareGoal(userId: string): CareGoalView | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM care_savings_goals
       WHERE user_id = ? AND status IN ('active', 'unlocked')
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId) as ReturnType<typeof getGoalRow>;
  if (!row) {
    return null;
  }
  return mapGoalRow(row);
}

export function listCareGoalTemplates(userId: string): Array<
  CareGoalTemplateDef & {
    product: CareGoalProductView;
    target_yuan: number;
    recommended: boolean;
    audience_label: string;
  }
> {
  const members = listFamilyMembers(userId);
  const hasParent = members.some(
    (member) => member.relation === "parent" || member.age_group === "60+"
  );
  const hasChild = members.some(
    (member) =>
      member.relation === "child" ||
      member.age_group === "0-6" ||
      member.age_group === "7-12" ||
      member.age_group === "13-17"
  );

  return getResolvedCareGoalTemplates().flatMap((resolved) => {
    const product = loadProductView(resolved.product_id);
    if (!product) {
      return [];
    }
    const recommended = resolved.audience === "parent" ? hasParent : hasChild;
    return [
      {
        ...resolved,
        product,
        target_yuan: product.price,
        recommended,
        audience_label: getCareGoalAudienceLabel(resolved.audience),
      },
    ];
  });
}

function calcDeliveryOrderSavings(orderId: string): {
  saved_yuan: number;
  breakdown: CareSavingsBreakdownLine[];
  purchase_at: string;
} {
  const order = getDb()
    .prepare(`SELECT * FROM delivery_orders WHERE order_id = ?`)
    .get(orderId) as
    | {
        subtotal: number;
        promo_discount: number;
        line_items: string;
        paid_at: string | null;
        created_at: string;
      }
    | undefined;
  if (!order) {
    throw new Error("订单不存在");
  }

  const lineItems = JSON.parse(order.line_items) as DeliveryOrderLineItem[];
  const subtotal = roundYuan(order.subtotal);
  const promo = roundYuan(order.promo_discount);
  const breakdown: CareSavingsBreakdownLine[] = [];
  let saved = 0;

  for (const item of lineItems) {
    const product = loadProductView(item.product_id);
    const listPrice = product?.list_price ?? item.price;
    const listDiff = Math.max(0, roundYuan(listPrice - item.price));
    const promoShare =
      subtotal > 0 ? roundYuan((item.price / subtotal) * promo) : 0;
    const lineSaved = roundYuan(listDiff + promoShare);
    saved += lineSaved;
    breakdown.push({
      product_id: item.product_id,
      product_name: item.product_name,
      list_diff_yuan: listDiff,
      promo_share_yuan: promoShare,
      saved_yuan: lineSaved,
    });
  }

  const cap = roundYuan(subtotal * getCareSavingsConfig().delivery_subtotal_cap_ratio);
  saved = roundYuan(Math.min(saved, cap));

  return {
    saved_yuan: saved,
    breakdown,
    purchase_at: order.paid_at ?? order.created_at,
  };
}

export function calcPosSavingsFromProducts(
  productIds: string[],
  totalAmount: number,
  purchaseAt: string
): {
  saved_yuan: number;
  breakdown: CareSavingsBreakdownLine[];
  purchase_at: string;
} {
  const breakdown: CareSavingsBreakdownLine[] = [];
  let saved = 0;

  for (const productId of productIds) {
    const product = loadProductView(productId);
    if (!product) {
      continue;
    }
    const listDiff = Math.max(
      0,
      roundYuan((product.list_price ?? product.price) - product.price)
    );
    saved += listDiff;
    breakdown.push({
      product_id: product.product_id,
      product_name: product.product_name,
      list_diff_yuan: listDiff,
      promo_share_yuan: 0,
      saved_yuan: listDiff,
    });
  }

  const savingsConfig = getCareSavingsConfig();

  if (saved <= 0) {
    saved = roundYuan(
      Math.min(totalAmount * savingsConfig.pos_fallback_ratio, savingsConfig.pos_fallback_max_yuan)
    );
  }

  const cap = roundYuan(
    Math.min(totalAmount * savingsConfig.pos_cap_ratio, savingsConfig.pos_cap_max_yuan)
  );
  saved = roundYuan(Math.min(saved, cap));

  return {
    saved_yuan: saved,
    breakdown,
    purchase_at: purchaseAt,
  };
}

function calcPosPurchaseSavings(purchaseId: string): {
  saved_yuan: number;
  breakdown: CareSavingsBreakdownLine[];
  purchase_at: string;
} {
  const purchase = getDb()
    .prepare(`SELECT * FROM pos_purchases WHERE purchase_id = ?`)
    .get(purchaseId) as
    | {
        total_amount: number;
        product_ids: string;
        purchased_at: string;
      }
    | undefined;
  if (!purchase) {
    throw new Error("门店小票不存在");
  }

  const productIds = JSON.parse(purchase.product_ids) as string[];
  return calcPosSavingsFromProducts(
    productIds,
    purchase.total_amount,
    purchase.purchased_at
  );
}

function maybeUnlockGoal(goalId: string): CareGoalView | null {
  const row = getGoalRow(goalId);
  if (!row || row.status !== "active") {
    return row ? mapGoalRow(row) : null;
  }
  if (row.progress_yuan + 0.001 < row.target_yuan) {
    return mapGoalRow(row);
  }

  const template = getResolvedCareGoalTemplate(row.template_id);
  const product = loadProductView(row.product_id);
  if (!template || !product) {
    return mapGoalRow(row);
  }

  const savingsConfig = getCareSavingsConfig();
  const coupon = issueMemberCoupon({
    user_id: row.user_id,
    campaign_type: "care_jar_goal",
    title: `心意罐·${row.beneficiary_label}${product.product_name}`,
    discount_yuan: row.target_yuan,
    min_spend_yuan: row.target_yuan,
    expires_days: savingsConfig.unlock_coupon_expires_days,
  });

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE care_savings_goals
       SET status = 'unlocked', unlocked_at = @updated_at, coupon_id = @coupon_id, updated_at = @updated_at
       WHERE goal_id = @goal_id`
    )
    .run({
      goal_id: goalId,
      coupon_id: coupon.coupon_id,
      updated_at,
    });

  return mapGoalRow(getGoalRow(goalId)!);
}

export function creditCareJarFromActivity(input: {
  userId: string;
  goalId: string;
  source_type: CareJarActivitySourceType;
  source_ref: string;
  saved_yuan: number;
  meta?: Record<string, unknown>;
  activity_at?: string;
}): { credited_yuan: number; active_goal: CareGoalView | null } {
  const goalRow = getGoalRow(input.goalId);
  if (!goalRow || goalRow.user_id !== input.userId) {
    throw new Error("目标不存在");
  }
  if (goalRow.status !== "active") {
    return { credited_yuan: 0, active_goal: mapGoalRow(goalRow) };
  }

  const existing = getDb()
    .prepare(
      `SELECT entry_id FROM care_savings_ledger
       WHERE source_type = ? AND source_ref = ? AND goal_id = ?`
    )
    .get(input.source_type, input.source_ref, input.goalId);
  if (existing) {
    return { credited_yuan: 0, active_goal: getActiveCareGoal(input.userId) };
  }

  const room = roundYuan(Math.max(0, goalRow.target_yuan - goalRow.progress_yuan));
  const credited = roundYuan(Math.min(input.saved_yuan, room));
  if (credited <= 0) {
    return { credited_yuan: 0, active_goal: mapGoalRow(goalRow) };
  }

  const created_at = nowIso();
  const activity_at = input.activity_at ?? created_at;
  getDb()
    .prepare(
      `INSERT INTO care_savings_ledger (
         entry_id, user_id, goal_id, source_type, source_ref,
         saved_yuan, saved_breakdown_json, purchase_at, created_at, meta_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomUUID(),
      input.userId,
      input.goalId,
      input.source_type,
      input.source_ref,
      credited,
      null,
      activity_at,
      created_at,
      input.meta ? JSON.stringify(input.meta) : null
    );

  getDb()
    .prepare(
      `UPDATE care_savings_goals
       SET progress_yuan = progress_yuan + @credited, updated_at = @updated_at
       WHERE goal_id = @goal_id`
    )
    .run({
      goal_id: input.goalId,
      credited,
      updated_at: created_at,
    });

  const updated = maybeUnlockGoal(input.goalId);
  evaluateCareGuardian(input.userId);
  return {
    credited_yuan: credited,
    active_goal: updated ?? getActiveCareGoal(input.userId),
  };
}

export function releasePendingToGoal(userId: string, goalId: string): number {
  const pending = getPendingYuan(userId);
  if (pending <= 0) {
    return 0;
  }

  const result = creditCareJarFromActivity({
    userId,
    goalId,
    source_type: "pending_release",
    source_ref: `pending:${userId}:${goalId}`,
    saved_yuan: pending,
    meta: { pending_yuan: pending },
  });

  if (result.credited_yuan > 0) {
    clearPendingYuan(userId);
  }

  return result.credited_yuan;
}

export function creditCareSavingsFromPurchase(input: {
  userId: string;
  source_type: CareSavingsSourceType;
  source_ref: string;
  precomputed?: {
    saved_yuan: number;
    breakdown: CareSavingsBreakdownLine[];
    purchase_at: string;
  };
}): CareSavingsCreditResult {
  const goal = getActiveCareGoal(input.userId);
  const calc =
    input.precomputed ??
    (input.source_type === "delivery_order"
      ? calcDeliveryOrderSavings(input.source_ref)
      : calcPosPurchaseSavings(input.source_ref));

  if (!goal || goal.status !== "active") {
    return {
      order_saved_yuan: calc.saved_yuan,
      credited_yuan: 0,
      active_goal: goal,
      headline:
        calc.saved_yuan > 0
          ? `本单帮你省了 ¥${calc.saved_yuan.toFixed(2)}，设个心意目标就能攒起来`
          : "继续逛逛，省钱会自动攒进心意罐",
    };
  }

  const existing = getDb()
    .prepare(
      `SELECT entry_id FROM care_savings_ledger
       WHERE source_type = ? AND source_ref = ? AND goal_id = ?`
    )
    .get(input.source_type, input.source_ref, goal.goal_id);
  if (existing) {
    return {
      order_saved_yuan: calc.saved_yuan,
      credited_yuan: 0,
      active_goal: getActiveCareGoal(input.userId),
      headline: `已为「${goal.title}」累计进度 ${goal.progress_pct.toFixed(0)}%`,
    };
  }

  const room = roundYuan(Math.max(0, goal.target_yuan - goal.progress_yuan));
  const credited = roundYuan(Math.min(calc.saved_yuan, room));
  if (credited <= 0) {
    return {
      order_saved_yuan: calc.saved_yuan,
      credited_yuan: 0,
      active_goal: goal,
      headline: `「${goal.title}」已满，可以换购啦`,
    };
  }

  const created_at = nowIso();
  getDb()
    .prepare(
      `INSERT INTO care_savings_ledger (
         entry_id, user_id, goal_id, source_type, source_ref,
         saved_yuan, saved_breakdown_json, purchase_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomUUID(),
      input.userId,
      goal.goal_id,
      input.source_type,
      input.source_ref,
      credited,
      JSON.stringify(calc.breakdown),
      calc.purchase_at,
      created_at
    );

  getDb()
    .prepare(
      `UPDATE care_savings_goals
       SET progress_yuan = progress_yuan + @credited, updated_at = @updated_at
       WHERE goal_id = @goal_id`
    )
    .run({
      goal_id: goal.goal_id,
      credited,
      updated_at: created_at,
    });

  const updated = maybeUnlockGoal(goal.goal_id);
  const active = updated ?? getActiveCareGoal(input.userId);
  const pct = active?.progress_pct ?? 0;

  return {
    order_saved_yuan: calc.saved_yuan,
    credited_yuan: credited,
    active_goal: active,
    headline:
      active?.status === "unlocked"
        ? `心意已满！可以把${active.beneficiary_label}的礼物带回家了`
        : `本单为「${active?.title ?? goal.title}」前进了 ${pct.toFixed(0)}%`,
  };
}

export function createCareGoal(input: {
  userId: string;
  templateId: string;
  beneficiaryLabel?: string;
  retroactiveSource?: { source_type: CareSavingsSourceType; source_ref: string };
}): { goal: CareGoalView; retroactive_credit: CareSavingsCreditResult | null; pending_release_yuan: number } {
  if (!getUserById(input.userId)) {
    throw new Error("用户不存在");
  }

  const existing = getDb()
    .prepare(
      `SELECT goal_id FROM care_savings_goals
       WHERE user_id = ? AND status IN ('active', 'unlocked')`
    )
    .get(input.userId);
  if (existing) {
    throw new Error("已有进行中的心意目标，请先完成或取消");
  }

  const template = getResolvedCareGoalTemplate(input.templateId);
  const product = template ? loadProductView(template.product_id) : null;
  if (!template || !product) {
    throw new Error("目标模板无效");
  }

  const goal_id = randomUUID();
  const created_at = nowIso();
  getDb()
    .prepare(
      `INSERT INTO care_savings_goals (
         goal_id, user_id, template_id, audience, beneficiary_label,
         product_id, target_yuan, progress_yuan, status,
         unlocked_at, redeemed_at, coupon_id, created_at, updated_at
       ) VALUES (
         @goal_id, @user_id, @template_id, @audience, @beneficiary_label,
         @product_id, @target_yuan, 0, 'active',
         NULL, NULL, NULL, @created_at, @updated_at
       )`
    )
    .run({
      goal_id,
      user_id: input.userId,
      template_id: template.template_id,
      audience: template.audience,
      beneficiary_label: input.beneficiaryLabel?.trim() || template.default_beneficiary_label,
      product_id: product.product_id,
      target_yuan: product.price,
      created_at,
      updated_at: created_at,
    });

  let retroactive_credit: CareSavingsCreditResult | null = null;
  if (input.retroactiveSource) {
    retroactive_credit = creditCareSavingsFromPurchase({
      userId: input.userId,
      source_type: input.retroactiveSource.source_type,
      source_ref: input.retroactiveSource.source_ref,
    });
  }

  const pending_release_yuan = releasePendingToGoal(input.userId, goal_id);
  evaluateCareGuardian(input.userId);

  const goal = getActiveCareGoal(input.userId);
  if (!goal) {
    throw new Error("创建心意目标失败");
  }
  return { goal, retroactive_credit, pending_release_yuan };
}

export function cancelCareGoal(userId: string, goalId: string): void {
  const row = getGoalRow(goalId);
  if (!row || row.user_id !== userId) {
    throw new Error("目标不存在");
  }
  if (row.status === "redeemed") {
    throw new Error("已换购的目标无法取消");
  }
  getDb()
    .prepare(
      `UPDATE care_savings_goals SET status = 'cancelled', updated_at = ? WHERE goal_id = ?`
    )
    .run(nowIso(), goalId);
}

export function redeemCareGoalToCart(userId: string, goalId: string): {
  goal: CareGoalView;
  product_ids: string[];
} {
  const row = getGoalRow(goalId);
  if (!row || row.user_id !== userId) {
    throw new Error("目标不存在");
  }
  if (row.status !== "unlocked") {
    throw new Error("目标尚未解锁");
  }

  const product_ids = saveProductIds(userId, [row.product_id]);
  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE care_savings_goals
       SET status = 'redeemed', redeemed_at = @updated_at, updated_at = @updated_at
       WHERE goal_id = @goal_id`
    )
    .run({ goal_id: goalId, updated_at });

  const goal = mapGoalRow(getGoalRow(goalId)!);
  if (!goal) {
    throw new Error("换购失败");
  }
  evaluateCareRedeemed(userId);
  return { goal, product_ids };
}

export function listCareSavingsLedger(userId: string, limit = 20): CareSavingsLedgerEntry[] {
  const rows = getDb()
    .prepare(
      `SELECT l.entry_id, l.saved_yuan, l.source_type, l.source_ref, l.purchase_at, l.created_at,
              g.beneficiary_label, g.template_id
       FROM care_savings_ledger l
       JOIN care_savings_goals g ON g.goal_id = l.goal_id
       WHERE l.user_id = ?
       ORDER BY l.created_at DESC
       LIMIT ?`
    )
    .all(userId, limit) as Array<{
      entry_id: string;
      saved_yuan: number;
      source_type: CareSavingsLedgerSourceType;
      source_ref: string;
      purchase_at: string;
      created_at: string;
      beneficiary_label: string;
      template_id: string;
    }>;

  return rows.map((row) => ({
    entry_id: row.entry_id,
    saved_yuan: roundYuan(row.saved_yuan),
    source_type: row.source_type,
    source_ref: row.source_ref,
    purchase_at: row.purchase_at,
    created_at: row.created_at,
    headline: `为${row.beneficiary_label}攒入 ¥${roundYuan(row.saved_yuan).toFixed(2)}`,
  }));
}

export function getCareSavingsOverview(userId: string): {
  active_goal: CareGoalView | null;
  templates: ReturnType<typeof listCareGoalTemplates>;
  ledger: CareSavingsLedgerEntry[];
} {
  return {
    active_goal: getActiveCareGoal(userId),
    templates: listCareGoalTemplates(userId),
    ledger: listCareSavingsLedger(userId, 10),
  };
}
