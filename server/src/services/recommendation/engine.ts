import { filterRecipesByConstraints } from "../memberHealthMatching.js";
import { buildRecipeRecommendLabels, buildRecommendationContextSummary } from "../recipeRecommendLabels.js";
import { getStoreRecommendContext } from "../recommendStoreContext.js";
import { matchedHabitLabels } from "./habitMatchScorer.js";
import type { MealPlanMode } from "./types.js";
import { applyHealthBoostFilter } from "./debugHelpers.js";
import { buildRecommendReason } from "./explain.js";
import { recordRecommendationImpressions } from "./impressions.js";
import { buildMemberPersonalization, resolveSceneWeights } from "./personalization.js";
import {
  filterMealPlanPool,
  rankRecipes,
  selectBrowseWithSlots,
  selectMealPlanDays,
  selectTopN,
} from "./rankAndSelect.js";
import { getRecipesMatchingProducts, loadAllRecipeFeatures } from "./recipeFeatures.js";
import { buildPostPurchaseOwnedContext } from "./postPurchaseOwned.js";
import type {
  RecommendInput,
  RecommendOutputItem,
  RecommendResult,
  ScoredRecipe,
} from "./types.js";

function mapToOutput(
  scored: ScoredRecipe,
  member: ReturnType<typeof buildMemberPersonalization>,
  slotId?: string
): RecommendOutputItem {
  const { recipe, coverage, health_match_count } = scored;
  return {
    recipe_id: recipe.recipe_id,
    recipe_name: recipe.recipe_name,
    category_tags: recipe.category_tags,
    base_servings: recipe.base_servings,
    cooking_time_minutes: recipe.cooking_time_minutes,
    difficulty: recipe.difficulty,
    image_url: recipe.image_url,
    health_tags: recipe.health_tags,
    sale_ingredient_count: recipe.sale_ingredient_count,
    match_count: coverage?.match_count,
    coverage_ratio:
      coverage && coverage.weighted_total > 0
        ? Math.round(coverage.ratio * 100)
        : undefined,
    main_match_count: coverage?.main_match_count,
    main_total: coverage?.main_total,
    missing_count: coverage?.missing_count,
    missing_on_sale: coverage?.missing_on_sale,
    health_match_count,
    recommend_labels: [
      ...matchedHabitLabels(recipe, member),
      ...buildRecipeRecommendLabels({
        health_tags: recipe.health_tags,
        category_tags: recipe.category_tags,
        match_count: coverage?.match_count,
        health_preferences: member.health_preferences,
        constraints: member.constraints,
      }),
    ].slice(0, 3),
    recommend_reason: buildRecommendReason(scored, member, slotId),
  };
}

function applyHardFilters(
  candidates: ReturnType<typeof loadAllRecipeFeatures>,
  member: ReturnType<typeof buildMemberPersonalization>
) {
  if (!member.constraints) {
    return candidates;
  }
  return filterRecipesByConstraints(
    candidates.map((recipe) => ({
      recipe_id: recipe.recipe_id,
      recipe_name: recipe.recipe_name,
      category_tags: recipe.category_tags,
      ingredient_names: recipe.ingredient_names,
    })),
    member.constraints
  ).map((ctx) => candidates.find((r) => r.recipe_id === ctx.recipe_id)!);
}

function recommendBrowse(input: RecommendInput): RecommendResult {
  const member = buildMemberPersonalization({
    user_id: input.user_id,
    health_preferences: input.health_preferences,
  });
  const weights = resolveSceneWeights("browse", member);
  let candidates = applyHardFilters(loadAllRecipeFeatures(), member);
  candidates = applyHealthBoostFilter(candidates, member, input.health_boost);

  const ranked = rankRecipes({ candidates, weights, member });
  const pool =
    ranked.length > 0 || input.health_boost
      ? ranked
      : rankRecipes({ candidates: loadAllRecipeFeatures(), weights, member });
  const slotIds = ["quick", "home", "profile", "store"];
  const selected =
    input.limit >= 4
      ? selectBrowseWithSlots(pool, input.limit, member)
      : selectTopN(pool, input.limit);

  const recipes = selected.map((item, index) =>
    mapToOutput(item, member, input.limit >= 4 ? slotIds[index] : undefined)
  );

  if (input.record_impressions !== false) {
    recordRecommendationImpressions(
      input.user_id,
      "browse",
      recipes.map((r) => r.recipe_id)
    );
  }

  return {
    recipes,
    recommendation_context: buildRecommendationContextSummary(
      member.constraints,
      member.profile_complete
    ),
    store_context: getStoreRecommendContext(),
  };
}

function recommendPostPurchase(input: RecommendInput): RecommendResult {
  const ownedContext = buildPostPurchaseOwnedContext({
    cart_product_ids: input.product_ids ?? [],
    user_id: input.user_id,
  });
  const member = buildMemberPersonalization({
    user_id: input.user_id,
    health_preferences: input.health_preferences,
  });
  const weights = resolveSceneWeights("post_purchase", member);
  const owned = new Set(ownedContext.owned_product_ids);

  let candidates = getRecipesMatchingProducts(ownedContext.cart_product_ids);
  candidates = applyHardFilters(candidates, member);
  candidates = applyHealthBoostFilter(candidates, member, input.health_boost);

  const ranked = rankRecipes({
    candidates,
    weights,
    member,
    ownedProductIds: owned,
  });

  const selected = selectTopN(ranked, input.limit);
  const recipes = selected.map((item) => mapToOutput(item, member));

  if (input.record_impressions !== false) {
    recordRecommendationImpressions(
      input.user_id,
      "post_purchase",
      recipes.map((r) => r.recipe_id)
    );
  }

  return {
    recipes,
    recommendation_context: buildRecommendationContextSummary(
      member.constraints,
      member.profile_complete
    ),
    store_context: getStoreRecommendContext(),
  };
}

function recommendMealPlanScene(input: RecommendInput): RecommendResult {
  const mode = input.meal_plan_mode ?? "family";
  const dayCount = Math.min(Math.max(input.day_count ?? 7, 3), 7);
  const member = buildMemberPersonalization({
    user_id: input.user_id,
    health_preferences: input.health_preferences,
  });
  const weights = resolveSceneWeights("meal_plan", member, mode);
  const excludeIds = new Set(input.exclude_recipe_ids ?? []);

  let candidates = applyHardFilters(loadAllRecipeFeatures(), member);
  candidates = applyHealthBoostFilter(candidates, member, input.health_boost);
  candidates = filterMealPlanPool(candidates, mode, member.health_preferences, dayCount);
  const ranked = rankRecipes({
    candidates,
    weights,
    member,
    mealPlanMode: mode,
  });

  const selected = selectMealPlanDays(ranked, dayCount, excludeIds, member);

  if (selected.length === 0) {
    throw new Error("暂无合适菜谱，请稍后再试");
  }

  const recipes = selected.map((item) => mapToOutput(item, member));

  if (input.record_impressions !== false) {
    recordRecommendationImpressions(
      input.user_id,
      "meal_plan",
      recipes.map((r) => r.recipe_id)
    );
  }

  return {
    recipes,
    recommendation_context: buildRecommendationContextSummary(
      member.constraints,
      member.profile_complete
    ),
    store_context: getStoreRecommendContext(),
  };
}

export function recommend(input: RecommendInput): RecommendResult {
  switch (input.scene) {
    case "browse":
      return recommendBrowse(input);
    case "post_purchase":
      return recommendPostPurchase(input);
    case "meal_plan":
      return recommendMealPlanScene(input);
    default:
      return recommendBrowse(input);
  }
}

export function recommendMealPlanDays(input: {
  mode: MealPlanMode;
  days?: number;
  health_preferences?: string[];
  exclude_recipe_ids?: string[];
  user_id?: string;
  profile_complete?: boolean;
}) {
  const result = recommend({
    scene: "meal_plan",
    limit: input.days ?? 7,
    day_count: input.days ?? 7,
    meal_plan_mode: input.mode,
    health_preferences: input.health_preferences,
    exclude_recipe_ids: input.exclude_recipe_ids,
    user_id: input.user_id,
  });

  const WEEKDAY_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const MODE_LABELS: Record<MealPlanMode, string> = {
    quick: "省时模式",
    healthy: "健康养生",
    family: "孩子爱吃",
  };

  return {
    mode: input.mode,
    mode_label: MODE_LABELS[input.mode],
    days: result.recipes.map((recipe, index) => ({
      day_index: index + 1,
      weekday_label: WEEKDAY_LABELS[index] ?? `第 ${index + 1} 天`,
      recipe,
    })),
    recipe_ids: result.recipes.map((r) => r.recipe_id),
    recommendation_context: result.recommendation_context,
    store_context: result.store_context,
  };
}
