import { getDb } from "../db/connection.js";
import { getHouseholdForUser } from "./households.js";
import type { Product } from "./products.js";
import { getProductById } from "./products.js";

export interface CaregiverPurchasePolicy {
  elder_user_id: string;
  caregiver_user_id: string;
  blocked_categories: string[];
  blocked_product_ids: string[];
  notify_on_ai_order: boolean;
  updated_at: string;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // ignore
  }
  return [];
}

function mapPolicy(row: Record<string, unknown>): CaregiverPurchasePolicy {
  return {
    elder_user_id: String(row.elder_user_id),
    caregiver_user_id: String(row.caregiver_user_id),
    blocked_categories: parseJsonArray(row.blocked_categories as string),
    blocked_product_ids: parseJsonArray(row.blocked_product_ids as string),
    notify_on_ai_order: Number(row.notify_on_ai_order ?? 1) === 1,
    updated_at: String(row.updated_at),
  };
}

/** 合并同一长辈的多条子女策略（黑名单取并集） */
export function getMergedPurchasePolicyForElder(
  elderUserId: string
): CaregiverPurchasePolicy | null {
  const rows = getDb()
    .prepare(`SELECT * FROM caregiver_purchase_policies WHERE elder_user_id = ?`)
    .all(elderUserId) as Record<string, unknown>[];

  if (rows.length === 0) {
    return null;
  }

  const policies = rows.map(mapPolicy);
  const blocked_categories = [
    ...new Set(policies.flatMap((item) => item.blocked_categories)),
  ];
  const blocked_product_ids = [
    ...new Set(policies.flatMap((item) => item.blocked_product_ids)),
  ];
  const notify_on_ai_order = policies.some((item) => item.notify_on_ai_order);

  return {
    elder_user_id: elderUserId,
    caregiver_user_id: policies[0].caregiver_user_id,
    blocked_categories,
    blocked_product_ids,
    notify_on_ai_order,
    updated_at: policies.map((item) => item.updated_at).sort().at(-1) ?? "",
  };
}

export function getCaregiverPolicy(
  caregiverUserId: string,
  elderUserId: string
): CaregiverPurchasePolicy | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM caregiver_purchase_policies
       WHERE caregiver_user_id = ? AND elder_user_id = ?`
    )
    .get(caregiverUserId, elderUserId) as Record<string, unknown> | undefined;
  return row ? mapPolicy(row) : null;
}

export function upsertCaregiverPurchasePolicy(input: {
  caregiver_user_id: string;
  elder_user_id: string;
  blocked_categories?: string[];
  blocked_product_ids?: string[];
  notify_on_ai_order?: boolean;
}): CaregiverPurchasePolicy {
  const household = getHouseholdForUser(input.caregiver_user_id);
  if (!household) {
    throw new Error("请先加入家庭组");
  }
  if (household.my_role !== "caregiver" && household.my_role !== "owner") {
    throw new Error("仅关怀账号或主账号可设置采购限制");
  }
  const elderInHouse = household.members.some(
    (member) => member.user_id === input.elder_user_id
  );
  if (!elderInHouse) {
    throw new Error("对方不在同一家庭组");
  }

  const current = getCaregiverPolicy(input.caregiver_user_id, input.elder_user_id);
  const now = new Date().toISOString();
  const next: CaregiverPurchasePolicy = {
    elder_user_id: input.elder_user_id,
    caregiver_user_id: input.caregiver_user_id,
    blocked_categories:
      input.blocked_categories ?? current?.blocked_categories ?? ["营养保健"],
    blocked_product_ids:
      input.blocked_product_ids ?? current?.blocked_product_ids ?? [],
    notify_on_ai_order:
      input.notify_on_ai_order ?? current?.notify_on_ai_order ?? true,
    updated_at: now,
  };

  getDb()
    .prepare(
      `INSERT INTO caregiver_purchase_policies (
         elder_user_id, caregiver_user_id, blocked_categories, blocked_product_ids,
         notify_on_ai_order, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(elder_user_id, caregiver_user_id) DO UPDATE SET
         blocked_categories = excluded.blocked_categories,
         blocked_product_ids = excluded.blocked_product_ids,
         notify_on_ai_order = excluded.notify_on_ai_order,
         updated_at = excluded.updated_at`
    )
    .run(
      next.elder_user_id,
      next.caregiver_user_id,
      JSON.stringify(next.blocked_categories),
      JSON.stringify(next.blocked_product_ids),
      next.notify_on_ai_order ? 1 : 0,
      next.updated_at
    );

  return next;
}

export function productBlockedByPolicy(
  product: Pick<Product, "product_id" | "category" | "product_name">,
  policy: CaregiverPurchasePolicy | null
): string | null {
  if (!policy) {
    return null;
  }
  if (policy.blocked_product_ids.includes(product.product_id)) {
    return `「${product.product_name}」已被家人设置为不宜推荐`;
  }
  const category = product.category ?? "";
  if (
    category &&
    policy.blocked_categories.some(
      (blocked) => category === blocked || category.includes(blocked)
    )
  ) {
    return `「${product.category}」类商品已被家人限制，小宁不会主动推荐`;
  }
  return null;
}

export function filterProductsByElderPolicy<T extends { product_id: string }>(
  elderUserId: string,
  items: T[]
): T[] {
  const policy = getMergedPurchasePolicyForElder(elderUserId);
  if (!policy) {
    return items;
  }
  return items.filter((item) => {
    const product = getProductById(item.product_id);
    if (!product) {
      return false;
    }
    return productBlockedByPolicy(product, policy) == null;
  });
}

/** 通知对象：同家庭的 caregiver + owner（排除本人） */
export function listFamilyNotifyTargets(elderUserId: string): {
  user_id: string;
  display_name: string;
  role: string;
}[] {
  const household = getHouseholdForUser(elderUserId);
  if (!household) {
    return [];
  }
  return household.members
    .filter(
      (member) =>
        member.user_id !== elderUserId &&
        (member.role === "caregiver" || member.role === "owner")
    )
    .map((member) => ({
      user_id: member.user_id,
      display_name: member.display_name,
      role: member.role,
    }));
}
