import { getStoreRecommendContext } from "../recommendStoreContext.js";
import { buildPostPurchaseOwnedContext } from "./postPurchaseOwned.js";
import { buildRecommendReason } from "./explain.js";
import { applyHealthBoostFilter, FEATURE_LABELS, summarizeMember, summarizeWeights } from "./debugHelpers.js";
import { buildMemberPersonalization, resolveSceneWeights } from "./personalization.js";
import {
  filterMealPlanPool,
  rankRecipes,
  selectBrowseWithSlots,
  selectMealPlanDays,
  selectTopN,
} from "./rankAndSelect.js";
import { getRecipesMatchingProducts, loadAllRecipeFeatures } from "./recipeFeatures.js";
import { filterRecipesByConstraints } from "../memberHealthMatching.js";
import { buildRecommendationContextSummary } from "../recipeRecommendLabels.js";
import type { RecommendInput, ScoredRecipe } from "./types.js";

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

function mapScoredDebug(scored: ScoredRecipe, member: ReturnType<typeof buildMemberPersonalization>, slotId?: string) {
  return {
    recipe_id: scored.recipe.recipe_id,
    recipe_name: scored.recipe.recipe_name,
    category_tags: scored.recipe.category_tags,
    health_tags: scored.recipe.health_tags,
    total_score: Math.round(scored.total_score * 100) / 100,
    health_match_count: scored.health_match_count,
    coverage: scored.coverage
      ? {
          ratio: Math.round(scored.coverage.ratio * 100),
          match_count: scored.coverage.match_count,
          missing_count: scored.coverage.missing_count,
          missing_on_sale: scored.coverage.missing_on_sale,
          main_match_count: scored.coverage.main_match_count,
          main_total: scored.coverage.main_total,
          weighted_match: scored.coverage.weighted_match,
          weighted_total: scored.coverage.weighted_total,
        }
      : null,
    top_feature: scored.top_feature,
    top_feature_label: FEATURE_LABELS[scored.top_feature],
    recommend_reason: buildRecommendReason(scored, member, slotId),
    features: scored.features
      .sort((a, b) => Math.abs(b.weighted) - Math.abs(a.weighted))
      .map((f) => ({
        key: f.key,
        label: FEATURE_LABELS[f.key],
        raw: Math.round(f.raw * 1000) / 1000,
        weighted: Math.round(f.weighted * 100) / 100,
      })),
  };
}

export function debugRecommend(input: RecommendInput) {
  const member = buildMemberPersonalization({
    user_id: input.user_id,
    health_preferences: input.health_preferences,
  });
  const weights = resolveSceneWeights(
    input.scene,
    member,
    input.meal_plan_mode
  );

  const totalRecipes = loadAllRecipeFeatures().length;
  let candidates = loadAllRecipeFeatures();
  let afterConstraints = candidates;

  if (input.scene === "post_purchase") {
    candidates = getRecipesMatchingProducts(input.product_ids ?? []);
    afterConstraints = candidates;
  }

  afterConstraints = applyHardFilters(candidates, member);
  const afterHealthBoost = applyHealthBoostFilter(
    afterConstraints,
    member,
    input.health_boost
  );

  const ownedContext =
    input.scene === "post_purchase"
      ? buildPostPurchaseOwnedContext({
          cart_product_ids: input.product_ids ?? [],
          user_id: input.user_id,
        })
      : null;

  const owned = new Set(ownedContext?.owned_product_ids ?? input.product_ids ?? []);
  const ranked = rankRecipes({
    candidates: afterHealthBoost,
    weights,
    member,
    ownedProductIds: input.scene === "post_purchase" ? owned : undefined,
    mealPlanMode: input.meal_plan_mode,
  });

  let selected: ScoredRecipe[] = [];
  const debugRankLimit = Math.min(Math.max(input.limit, 8), 25);

  if (input.scene === "browse") {
    selected =
      input.limit >= 4
        ? selectBrowseWithSlots(ranked, input.limit, member)
        : selectTopN(ranked, input.limit);
  } else if (input.scene === "post_purchase") {
    selected = selectTopN(ranked, input.limit);
  } else {
    const dayCount = Math.min(Math.max(input.day_count ?? input.limit, 3), 7);
    let mealCandidates = afterHealthBoost;
    mealCandidates = filterMealPlanPool(
      mealCandidates,
      input.meal_plan_mode ?? "family",
      member.health_preferences,
      dayCount
    );
    const mealRanked = rankRecipes({
      candidates: mealCandidates,
      weights,
      member,
      mealPlanMode: input.meal_plan_mode,
    });
    selected = selectMealPlanDays(
      mealRanked,
      dayCount,
      new Set(input.exclude_recipe_ids ?? []),
      member
    );
  }

  const slotIds = ["quick", "home", "profile", "store"];

  return {
    scene: input.scene,
    health_boost: Boolean(input.health_boost),
    store_context: getStoreRecommendContext(),
    post_purchase_owned: ownedContext,
    member: summarizeMember(member),
    weights: summarizeWeights(weights),
    pool_stats: {
      total_recipes: totalRecipes,
      initial_candidates: candidates.length,
      after_constraints: afterConstraints.length,
      after_health_boost: afterHealthBoost.length,
    },
    recommendation_context: buildRecommendationContextSummary(
      member.constraints,
      member.profile_complete
    ),
    ranked: ranked.slice(0, debugRankLimit).map((item) => mapScoredDebug(item, member)),
    selected: selected.map((item, index) =>
      mapScoredDebug(
        item,
        member,
        input.scene === "browse" && input.limit >= 4 ? slotIds[index] : undefined
      )
    ),
  };
}
