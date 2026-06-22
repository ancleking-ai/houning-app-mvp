import { getDb } from "../db/connection.js";
import { canViewMemberData } from "./households.js";
import { recipeExists } from "./recipes.js";
import { productExists, validateProductIds } from "./products.js";
import { getRecommendationsByProducts } from "./recipes.js";
import { buildRecommendationContextSummary } from "./recipeRecommendLabels.js";
import { getStoreRecommendContext } from "./recommendStoreContext.js";
import {
  getEffectiveHealthPreferences,
  getFamilyDietaryConstraintsForUser,
  getFamilyProfileStatus,
} from "./familyMembers.js";
import {
  notifyPurchaseCompleted,
  notifyRecipeListUpdated,
} from "./listPush.js";
import { createFoodRemindersForPurchase } from "./foodReminders.js";
import { refreshMemberHabitTags } from "./memberHabitTags.js";

function nowIso(): string {
  return new Date().toISOString();
}

function parseIdList(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function validateRecipeIdList(recipeIds: string[]): string | null {
  if (!Array.isArray(recipeIds)) {
    return "recipe_ids 必须是字符串数组";
  }
  const invalid = recipeIds.filter((id) => !recipeExists(id));
  if (invalid.length > 0) {
    return `以下 recipe_id 不存在: ${invalid.join(", ")}`;
  }
  return null;
}

export { validateProductIds };

interface CartRow {
  recipe_ids: string;
  product_ids: string;
  purchase_completed_at: string | null;
}

function getCartRow(userId: string): CartRow {
  const row = getDb()
    .prepare(
      `SELECT recipe_ids, product_ids, purchase_completed_at
       FROM shopping_lists WHERE user_id = ?`
    )
    .get(userId) as CartRow | undefined;

  return (
    row ?? {
      recipe_ids: "[]",
      product_ids: "[]",
      purchase_completed_at: null,
    }
  );
}

function upsertCart(
  userId: string,
  patch: Partial<{
    recipe_ids: string[];
    product_ids: string[];
    purchase_completed_at: string | null;
  }>
): void {
  const current = getCartRow(userId);
  const updated_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO shopping_lists (
         user_id, recipe_ids, product_ids, purchase_completed_at, updated_at
       ) VALUES (
         @user_id, @recipe_ids, @product_ids, @purchase_completed_at, @updated_at
       )
       ON CONFLICT(user_id) DO UPDATE SET
         recipe_ids = excluded.recipe_ids,
         product_ids = excluded.product_ids,
         purchase_completed_at = excluded.purchase_completed_at,
         updated_at = excluded.updated_at`
    )
    .run({
      user_id: userId,
      recipe_ids: JSON.stringify(
        patch.recipe_ids ?? parseIdList(current.recipe_ids)
      ),
      product_ids: JSON.stringify(
        patch.product_ids ?? parseIdList(current.product_ids)
      ),
      purchase_completed_at:
        patch.purchase_completed_at !== undefined
          ? patch.purchase_completed_at
          : current.purchase_completed_at,
      updated_at,
    });
}

export function getSavedRecipeIds(userId: string): string[] {
  return parseIdList(getCartRow(userId).recipe_ids);
}

export function getSavedRecipeIdsForActor(
  targetUserId: string,
  actorUserId: string
): string[] | null {
  if (!canViewMemberData(actorUserId, targetUserId)) {
    return null;
  }
  return getSavedRecipeIds(targetUserId);
}

export function saveRecipeIds(userId: string, recipeIds: string[]): string[] {
  const previous = getSavedRecipeIds(userId);
  const unique = [...new Set(recipeIds)];
  upsertCart(userId, { recipe_ids: unique });
  notifyRecipeListUpdated(userId, previous, unique);
  return unique;
}

export function getSavedProductIds(userId: string): string[] {
  return parseIdList(getCartRow(userId).product_ids);
}

export function saveProductIds(userId: string, productIds: string[]): string[] {
  const unique = [...new Set(productIds)];
  upsertCart(userId, { product_ids: unique });
  return unique;
}

export function getPurchaseStatus(userId: string): {
  product_ids: string[];
  purchase_completed_at: string | null;
} {
  const row = getCartRow(userId);
  return {
    product_ids: parseIdList(row.product_ids),
    purchase_completed_at: row.purchase_completed_at,
  };
}

export function completePurchase(userId: string, limit = 6) {
  const productIds = getSavedProductIds(userId);
  if (productIds.length === 0) {
    throw new Error("采购篮为空，请先选择商品");
  }

  const completed_at = nowIso();
  upsertCart(userId, { purchase_completed_at: completed_at });

  const preferences = getEffectiveHealthPreferences(userId);
  const constraints = getFamilyDietaryConstraintsForUser(userId);
  const profileStatus = getFamilyProfileStatus(userId);
  const recipes = getRecommendationsByProducts(
    productIds,
    limit,
    preferences,
    constraints,
    userId
  );

  notifyPurchaseCompleted(userId, productIds);
  createFoodRemindersForPurchase(userId, productIds, completed_at);
  refreshMemberHabitTags(userId);

  return {
    purchase_completed_at: completed_at,
    purchased_product_ids: productIds,
    recipes,
    recommendation_context: buildRecommendationContextSummary(
      constraints,
      profileStatus?.profile_complete
    ),
    store_context: getStoreRecommendContext(),
  };
}

export function resetPurchase(userId: string): void {
  upsertCart(userId, {
    product_ids: [],
    purchase_completed_at: null,
  });
}
