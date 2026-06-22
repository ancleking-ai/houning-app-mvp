import { isQuickDish } from "../../utils/recipeTags.js";
import type { HabitTagKey } from "../../constants/memberHabitTags.js";
import { countHealthTagMatches } from "../../constants/healthTags.js";
import type { MemberPersonalization, RecipeFeatures } from "./types.js";

export function scoreHabitMatch(
  recipe: RecipeFeatures,
  member: MemberPersonalization
): number {
  const snapshot = member.habit_tags;
  if (!snapshot || snapshot.tags.length === 0) {
    return 0;
  }

  const tagKeys = new Set(snapshot.tags.map((tag) => tag.tag_key));
  let score = 0;

  const confidenceBoost = (key: HabitTagKey): number => {
    const tag = snapshot.tags.find((item) => item.tag_key === key);
    if (!tag) return 0;
    if (tag.confidence === "high") return 1;
    if (tag.confidence === "medium") return 0.7;
    return 0.4;
  };

  if (tagKeys.has("shopper_planner")) {
    if (recipe.category_tags.includes("家常菜")) score += 0.9 * confidenceBoost("shopper_planner");
    if ((recipe.cooking_time_minutes ?? 999) <= 45 && !isQuickDish(recipe.category_tags)) {
      score += 0.5 * confidenceBoost("shopper_planner");
    }
  }

  if (tagKeys.has("shopper_impulse")) {
    if (isQuickDish(recipe.category_tags)) score += 1 * confidenceBoost("shopper_impulse");
    if (recipe.sale_ingredient_count > 0) score += 0.7 * confidenceBoost("shopper_impulse");
  }

  if (tagKeys.has("shopper_mixed")) {
    if (recipe.category_tags.includes("家常菜")) score += 0.55 * confidenceBoost("shopper_mixed");
    if (isQuickDish(recipe.category_tags)) score += 0.45 * confidenceBoost("shopper_mixed");
    if (recipe.sale_ingredient_count > 0) score += 0.35 * confidenceBoost("shopper_mixed");
  }

  if (tagKeys.has("price_watch_user") && recipe.sale_ingredient_count > 0) {
    score += recipe.sale_ingredient_count * 0.55 * confidenceBoost("price_watch_user");
  }

  if (tagKeys.has("coupon_user") && recipe.sale_ingredient_count > 0) {
    score += recipe.sale_ingredient_count * 0.4 * confidenceBoost("coupon_user");
  }

  if (tagKeys.has("plaza_social")) {
    if (snapshot.plaza_recipe_ids?.includes(recipe.recipe_id)) {
      score += 1.2 * confidenceBoost("plaza_social");
    } else if (recipe.category_tags.includes("家常菜")) {
      score += 0.35 * confidenceBoost("plaza_social");
    }
  }

  if (tagKeys.has("assistant_user")) {
    score += 0.25 * confidenceBoost("assistant_user");
  }

  if (tagKeys.has("weekend_shopper") && recipe.category_tags.includes("家常菜")) {
    score += 0.65 * confidenceBoost("weekend_shopper");
  }

  if (tagKeys.has("pre_holiday_buyer")) {
    if (recipe.category_tags.includes("节日菜") || recipe.category_tags.includes("硬菜")) {
      score += 0.85 * confidenceBoost("pre_holiday_buyer");
    }
    if (recipe.category_tags.includes("主食")) {
      score += 0.45 * confidenceBoost("pre_holiday_buyer");
    }
  }

  if (tagKeys.has("price_sensitive") && recipe.sale_ingredient_count > 0) {
    score += recipe.sale_ingredient_count * 0.45 * confidenceBoost("price_sensitive");
  }

  if (tagKeys.has("ready_meal_user") && isQuickDish(recipe.category_tags)) {
    score += 1.1 * confidenceBoost("ready_meal_user");
  }

  if (tagKeys.has("rfm_dormant") && recipe.sale_ingredient_count > 0) {
    score += 0.8 * confidenceBoost("rfm_dormant");
  }

  if (tagKeys.has("post_purchase_engaged")) {
    score += 0.35 * confidenceBoost("post_purchase_engaged");
  }

  if (tagKeys.has("recipe_browser")) {
    const views = member.signals.viewed_recipe_freq.get(recipe.recipe_id) ?? 0;
    if (views > 0) score += Math.min(views, 4) * 0.25;
  }

  if (tagKeys.has("health_constrained")) {
    score +=
      countHealthTagMatches(recipe.health_tags, member.health_preferences) *
      0.35 *
      confidenceBoost("health_constrained");
  }

  if (tagKeys.has("household_child")) {
    if (recipe.category_tags.includes("家常菜") || recipe.category_tags.includes("主食")) {
      score += 0.6 * confidenceBoost("household_child");
    }
  }

  if (tagKeys.has("household_elder")) {
    if (recipe.category_tags.includes("清淡") || recipe.category_tags.includes("汤类")) {
      score += 0.6 * confidenceBoost("household_elder");
    }
  }

  for (const productId of snapshot.top_staple_product_ids) {
    if (
      recipe.ingredients.some(
        (item) => item.product_id === productId && item.role !== "seasoning"
      )
    ) {
      score += 0.45;
    }
  }

  return score;
}

export function matchedHabitLabels(
  recipe: RecipeFeatures,
  member: MemberPersonalization
): string[] {
  const snapshot = member.habit_tags;
  if (!snapshot) return [];

  const labels: string[] = [];
  const tagKeys = new Set(snapshot.tags.map((tag) => tag.tag_key));

  if (tagKeys.has("shopper_planner") && recipe.category_tags.includes("家常菜")) {
    labels.push("计划型爱做");
  }
  if (tagKeys.has("shopper_impulse") && isQuickDish(recipe.category_tags)) {
    labels.push("即兴快手");
  }
  if (tagKeys.has("shopper_mixed")) {
    labels.push("周末计划型");
  }
  if (tagKeys.has("plaza_social") && snapshot.plaza_recipe_ids?.includes(recipe.recipe_id)) {
    labels.push("广场跟做过");
  }
  if (tagKeys.has("pre_holiday_buyer") && recipe.category_tags.includes("节日菜")) {
    labels.push("节前常买");
  }
  if (tagKeys.has("price_sensitive") && recipe.sale_ingredient_count > 0) {
    labels.push("常购特价");
  }
  if (
    snapshot.top_staple_product_ids.some((id) =>
      recipe.ingredients.some((item) => item.product_id === id)
    )
  ) {
    labels.push("含常购食材");
  }

  return labels.slice(0, 2);
}
