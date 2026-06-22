import { getDb } from "../db/connection.js";
import { isQuickDish } from "../utils/recipeTags.js";

export function getFirstSaleIngredientName(recipeId: string): string | null {
  const row = getDb()
    .prepare(
      `SELECT p.product_name
       FROM recipe_ingredients ri
       JOIN products p ON p.product_id = ri.product_id
       WHERE ri.recipe_id = ? AND p.is_on_sale = 1
       ORDER BY p.product_id
       LIMIT 1`
    )
    .get(recipeId) as { product_name: string } | undefined;

  return row?.product_name ?? null;
}

export interface BrowseRecommendReasonInput {
  recipe_id: string;
  category_tags: string;
  cooking_time_minutes: number | null;
  sale_ingredient_count: number;
}

export function buildBrowseRecommendReason(
  recipe: BrowseRecommendReasonInput,
  homeStyleFallbackIds: Set<string>
): string {
  if (recipe.sale_ingredient_count > 0) {
    const name = getFirstSaleIngredientName(recipe.recipe_id);
    return name ? `含今日特价食材：${name}` : "含今日特价食材";
  }

  if (homeStyleFallbackIds.has(recipe.recipe_id)) {
    return "家常菜推荐";
  }

  if (isQuickDish(recipe.category_tags)) {
    if (recipe.cooking_time_minutes != null) {
      return `快手好做，${recipe.cooking_time_minutes}分钟搞定`;
    }
    return "快手好做";
  }

  return "家常菜推荐";
}

export function buildPostPurchaseRecommendReason(matchCount: number): string {
  if (matchCount >= 2) {
    return `您已买到 ${matchCount} 样主要食材`;
  }
  return "用现有食材就能做";
}

export function detectHomeStyleFallbackId(
  before: { recipe_id: string }[],
  after: { recipe_id: string }[]
): string | null {
  if (before.length === 0 || after.length === 0 || before.length !== after.length) {
    return null;
  }
  const beforeLast = before[before.length - 1]?.recipe_id;
  const afterLast = after[after.length - 1]?.recipe_id;
  if (beforeLast !== afterLast && afterLast) {
    return afterLast;
  }
  return null;
}
