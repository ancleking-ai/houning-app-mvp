import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { validateProductIds } from "./products.js";
import {
  getPosMemberPreview,
  getPosMode,
  type MockPosMember,
  type PosPurchase,
} from "./posMember.js";
import { getUserById } from "./users.js";
import { runPostPurchaseFlow, type PostPurchaseResult } from "./postPurchase.js";
import {
  calcPosSavingsFromProducts,
  creditCareSavingsFromPurchase,
} from "./careSavings.js";
import { upsertAfterPosPurchase, getStorePlanProductIds } from "./savedShoppingList.js";
import { createNotification } from "./notifications.js";

function nowIso(): string {
  return new Date().toISOString();
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function getPilotStoreId(): string {
  return process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001";
}

function loadProductLines(productIds: string[]): {
  ids: string[];
  names: string[];
  total: number;
} {
  const db = getDb();
  const placeholders = productIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT product_id, product_name, price FROM products WHERE product_id IN (${placeholders})`
    )
    .all(...productIds) as { product_id: string; product_name: string; price: number }[];

  const byId = new Map(rows.map((row) => [row.product_id, row]));
  const ids: string[] = [];
  const names: string[] = [];
  let total = 0;

  for (const id of productIds) {
    const row = byId.get(id);
    if (row) {
      ids.push(row.product_id);
      names.push(row.product_name);
      total += row.price;
    }
  }

  return {
    ids,
    names,
    total: Math.round(total * 100) / 100,
  };
}

function findUserByPosMemberId(posMemberId: string): string | null {
  const row = getDb()
    .prepare(`SELECT user_id FROM users WHERE pos_member_id = ?`)
    .get(posMemberId) as { user_id: string } | undefined;
  return row?.user_id ?? null;
}

export interface PosTransactionLookup {
  user_id: string | null;
  member: MockPosMember | null;
  store_plan_product_ids: string[];
  bound: boolean;
  display_name: string | null;
}

export function lookupPosTransactionMember(input: {
  phone?: string;
  member_card_no?: string;
  user_id?: string;
}): PosTransactionLookup {
  if (input.user_id) {
    const user = getUserById(input.user_id);
    if (!user) {
      return {
        user_id: null,
        member: null,
        store_plan_product_ids: [],
        bound: false,
        display_name: null,
      };
    }
    const member =
      user.pos_member_id != null
        ? getPosMemberPreview({
            phone: user.phone ?? undefined,
            member_card_no: user.pos_member_card_no ?? undefined,
          })
        : null;
    const storePlan = getStorePlanProductIds(user.user_id);
    return {
      user_id: user.user_id,
      member,
      store_plan_product_ids: storePlan,
      bound: Boolean(user.pos_member_id),
      display_name: user.wechat_nickname ?? member?.member_name ?? null,
    };
  }

  const member = getPosMemberPreview(input);
  if (!member) {
    return {
      user_id: null,
      member: null,
      store_plan_product_ids: [],
      bound: false,
      display_name: null,
    };
  }

  const userId = findUserByPosMemberId(member.pos_member_id);
  const user = userId ? getUserById(userId) : null;

  return {
    user_id: userId,
    member,
    store_plan_product_ids: userId ? getStorePlanProductIds(userId) : [],
    bound: Boolean(user?.pos_member_id),
    display_name: user?.wechat_nickname ?? member.member_name,
  };
}

export interface PosTransactionIngestInput {
  phone?: string;
  member_card_no?: string;
  pos_member_id?: string;
  user_id?: string;
  product_ids: string[];
  receipt_no?: string;
  store_id?: string;
  limit?: number;
}

export interface PosTransactionIngestResult {
  purchase: PosPurchase;
  post_purchase: PostPurchaseResult;
}

function resolveUserId(input: PosTransactionIngestInput): {
  userId: string;
  member: MockPosMember;
} {
  const lookup = lookupPosTransactionMember(input);
  if (!lookup.user_id || !lookup.member) {
    throw new Error("未找到已绑定 APP 的会员，请先在「我的」绑定超市会员卡");
  }
  if (!lookup.bound) {
    throw new Error("该会员尚未在 APP 内绑定超市会员卡");
  }
  return { userId: lookup.user_id, member: lookup.member };
}

function notifyMemberPosPurchase(
  userId: string,
  productIds: string[],
  purchaseId: string
): void {
  createNotification({
    userId,
    eventType: "purchase_completed",
    title: "门店结账完成",
    body: `您刚在门店购买了 ${productIds.length} 件商品，点击查看拿手菜推荐`,
    payload: {
      product_count: productIds.length,
      link_path: "/recommendations",
      purchase_id: purchaseId,
      fulfillment_channel: "store_pos",
    },
  });
}

export async function ingestPosTransaction(
  input: PosTransactionIngestInput
): Promise<PosTransactionIngestResult> {
  const { userId, member } = resolveUserId(input);

  const rawIds = [...new Set(input.product_ids.filter(Boolean))];
  if (rawIds.length === 0) {
    throw new Error("小票商品不能为空");
  }

  const validationError = validateProductIds(rawIds);
  if (validationError) {
    throw new Error(validationError);
  }

  const lines = loadProductLines(rawIds);
  if (lines.ids.length === 0) {
    throw new Error("小票商品无效");
  }

  const purchase_id = randomUUID();
  const purchased_at = nowIso();
  const store_id = input.store_id?.trim() || member.store_id || getPilotStoreId();
  const receipt_no =
    input.receipt_no?.trim() ||
    `R${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}`;

  const postPurchaseBase = await runPostPurchaseFlow({
    userId,
    productIds: lines.ids,
    limit: input.limit,
    fulfillment_channel: "store_pos",
    source_ref: purchase_id,
  });

  const posSavings = calcPosSavingsFromProducts(lines.ids, lines.total, purchased_at);
  const care_savings = creditCareSavingsFromPurchase({
    userId,
    source_type: "pos_purchase",
    source_ref: purchase_id,
    precomputed: posSavings,
  });
  const postPurchase: PostPurchaseResult = { ...postPurchaseBase, care_savings };

  const source = getPosMode() === "live" ? "live_pos" : "mock_pos";

  getDb()
    .prepare(
      `INSERT INTO pos_purchases (
         purchase_id, user_id, pos_member_id, store_id, purchased_at,
         total_amount, product_ids, product_names, source,
         receipt_no, post_purchase_json
       ) VALUES (
         @purchase_id, @user_id, @pos_member_id, @store_id, @purchased_at,
         @total_amount, @product_ids, @product_names, @source,
         @receipt_no, @post_purchase_json
       )`
    )
    .run({
      purchase_id,
      user_id: userId,
      pos_member_id: member.pos_member_id,
      store_id,
      purchased_at,
      total_amount: lines.total,
      product_ids: JSON.stringify(lines.ids),
      product_names: JSON.stringify(lines.names),
      source,
      receipt_no,
      post_purchase_json: JSON.stringify(postPurchase),
    });

  upsertAfterPosPurchase(userId, postPurchase.purchase_completed_at);
  notifyMemberPosPurchase(userId, lines.ids, purchase_id);

  const purchase: PosPurchase = {
    purchase_id,
    user_id: userId,
    pos_member_id: member.pos_member_id,
    store_id,
    purchased_at,
    total_amount: lines.total,
    product_ids: lines.ids,
    product_names: lines.names,
    source,
    receipt_no,
  };

  return { purchase, post_purchase: postPurchase };
}

export function isDevPosSimEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.ALLOW_DEV_POS_SIM === "true"
  );
}

/** 会员端开发演示：按当前到店清单模拟 POS 小票回传 */
export async function simulateMemberStorePosCheckout(
  userId: string
): Promise<PosTransactionIngestResult> {
  if (!isDevPosSimEnabled()) {
    throw new Error("生产环境不可用，请使用真实收银回传");
  }

  const user = getUserById(userId);
  if (!user) {
    throw new Error("用户不存在");
  }
  if (!user.pos_member_id) {
    throw new Error("请先在「我的」绑定超市会员卡（演示号 13800001234）");
  }

  const productIds = getStorePlanProductIds(userId);
  if (productIds.length === 0) {
    throw new Error("到店清单为空，请先添加商品");
  }

  return await ingestPosTransaction({
    user_id: userId,
    product_ids: productIds,
    receipt_no: `DEV${Date.now()}`,
  });
}

export function getLatestPosPostPurchase(userId: string): {
  purchase: PosPurchase | null;
  post_purchase: PostPurchaseResult | null;
} {
  const row = getDb()
    .prepare(
      `SELECT purchase_id, user_id, pos_member_id, store_id, purchased_at,
              total_amount, product_ids, product_names, source, receipt_no, post_purchase_json
       FROM pos_purchases
       WHERE user_id = ? AND post_purchase_json IS NOT NULL
       ORDER BY datetime(purchased_at) DESC
       LIMIT 1`
    )
    .get(userId) as {
    purchase_id: string;
    user_id: string;
    pos_member_id: string;
    store_id: string;
    purchased_at: string;
    total_amount: number;
    product_ids: string;
    product_names: string;
    source: string;
    receipt_no: string | null;
    post_purchase_json: string | null;
  } | undefined;

  if (!row) {
    return { purchase: null, post_purchase: null };
  }

  let post_purchase: PostPurchaseResult | null = null;
  if (row.post_purchase_json) {
    try {
      post_purchase = JSON.parse(row.post_purchase_json) as PostPurchaseResult;
    } catch {
      post_purchase = null;
    }
  }

  return {
    purchase: {
      purchase_id: row.purchase_id,
      user_id: row.user_id,
      pos_member_id: row.pos_member_id,
      store_id: row.store_id,
      purchased_at: row.purchased_at,
      total_amount: row.total_amount,
      product_ids: JSON.parse(row.product_ids) as string[],
      product_names: JSON.parse(row.product_names) as string[],
      source: row.source as PosPurchase["source"],
      receipt_no: row.receipt_no,
    },
    post_purchase,
  };
}

export function listRecentPosTransactions(limit = 20): PosPurchase[] {
  const rows = getDb()
    .prepare(
      `SELECT purchase_id, user_id, pos_member_id, store_id, purchased_at,
              total_amount, product_ids, product_names, source, receipt_no
       FROM pos_purchases
       WHERE receipt_no IS NOT NULL
       ORDER BY datetime(purchased_at) DESC
       LIMIT ?`
    )
    .all(limit) as {
    purchase_id: string;
    user_id: string;
    pos_member_id: string;
    store_id: string;
    purchased_at: string;
    total_amount: number;
    product_ids: string;
    product_names: string;
    source: string;
    receipt_no: string | null;
  }[];

  return rows.map((row) => ({
    purchase_id: row.purchase_id,
    user_id: row.user_id,
    pos_member_id: row.pos_member_id,
    store_id: row.store_id,
    purchased_at: row.purchased_at,
    total_amount: row.total_amount,
    product_ids: JSON.parse(row.product_ids) as string[],
    product_names: JSON.parse(row.product_names) as string[],
    source: row.source as PosPurchase["source"],
    receipt_no: row.receipt_no,
  }));
}
