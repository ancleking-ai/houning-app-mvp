import { countHealthTagMatches } from "../../constants/healthTags.js";
import { isQuickDish } from "../../utils/recipeTags.js";
import {
  scoreFeaturedTagMatch,
  scoreSeasonMatch,
} from "../recommendStoreContext.js";
import { scoreContextMatch } from "../recommendCalendarContext.js";
import { scoreHabitMatch } from "./habitMatchScorer.js";
import type { MealPlanMode } from "./types.js";
import { coverageWeight } from "./ingredientRole.js";
import type {
  CoverageStats,
  FeatureBreakdown,
  FeatureKey,
  MemberPersonalization,
  RecipeFeatures,
  SceneWeights,
} from "./types.js";

const TASTE_CATEGORY_BOOST: Record<string, string[]> = {
  偏辣: ["下饭菜"],
  喜甜: ["主食", "节日菜"],
  清淡: ["清淡", "汤类"],
  重口: ["下饭菜", "硬菜"],
  孩子爱吃: ["家常菜", "主食", "快手菜", "下饭菜"],
};

export function computeCoverage(
  recipe: RecipeFeatures,
  ownedProductIds: Set<string>
): CoverageStats {
  let weighted_total = 0;
  let weighted_match = 0;
  let match_count = 0;
  let missing_count = 0;
  let missing_on_sale = 0;
  let main_match_count = 0;
  let main_total = 0;

  for (const item of recipe.ingredients) {
    const weight = item.coverage_weight ?? coverageWeight(item.role);
    if (weight === 0) {
      continue;
    }

    weighted_total += weight;
    if (item.role === "main") {
      main_total += 1;
    }

    if (ownedProductIds.has(item.product_id)) {
      weighted_match += weight;
      match_count += 1;
      if (item.role === "main") {
        main_match_count += 1;
      }
    } else {
      missing_count += 1;
      if (item.is_on_sale === 1) {
        missing_on_sale += 1;
      }
    }
  }

  if (weighted_total === 0) {
    return {
      ratio: 0,
      match_count: 0,
      missing_count: 0,
      missing_on_sale: 0,
      main_match_count: 0,
      main_total: 0,
      weighted_match: 0,
      weighted_total: 0,
    };
  }

  return {
    ratio: weighted_match / weighted_total,
    match_count,
    missing_count,
    missing_on_sale,
    main_match_count,
    main_total,
    weighted_match,
    weighted_total,
  };
}

function scoreTasteMatch(recipe: RecipeFeatures, tastes: string[]): number {
  if (tastes.length === 0) {
    return 0;
  }
  let score = 0;
  for (const taste of tastes) {
    const tags = TASTE_CATEGORY_BOOST[taste] ?? [];
    for (const tag of tags) {
      if (recipe.category_tags.includes(tag)) {
        score += 1;
      }
    }
  }
  return score;
}

function scoreFamilyFit(recipe: RecipeFeatures, member: MemberPersonalization): number {
  let score = 0;
  if (member.has_child) {
    if (recipe.category_tags.includes("家常菜")) score += 1.2;
    if (recipe.category_tags.includes("主食")) score += 0.8;
    if (isQuickDish(recipe.category_tags)) score += 0.6;
    if (recipe.difficulty === "简单") score += 0.5;
  }
  if (member.has_elder) {
    if (recipe.category_tags.includes("清淡") || recipe.health_tags.includes("清淡")) {
      score += 1;
    }
    if (recipe.category_tags.includes("炖菜") || recipe.category_tags.includes("汤类")) {
      score += 0.7;
    }
    const time = recipe.cooking_time_minutes ?? 999;
    if (time <= 35) score += 0.5;
  }
  return score;
}

function scoreQuickBonus(recipe: RecipeFeatures): number {
  if (isQuickDish(recipe.category_tags)) {
    return 1;
  }
  const time = recipe.cooking_time_minutes ?? 999;
  if (time <= 15) return 0.9;
  if (time <= 25) return 0.6;
  if (time <= 40) return 0.3;
  return 0;
}

function scorePurchaseAffinity(recipe: RecipeFeatures, member: MemberPersonalization): number {
  if (member.signals.purchase_product_freq.size === 0) {
    return 0;
  }
  let score = 0;
  for (const item of recipe.ingredients) {
    const freq = member.signals.purchase_product_freq.get(item.product_id) ?? 0;
    if (freq > 0) {
      score += item.is_seasoning ? freq * 0.15 : freq;
    }
  }
  return score;
}

function scoreBehaviorAffinity(recipe: RecipeFeatures, member: MemberPersonalization): number {
  let score = 0;
  if (member.signals.selected_recipe_ids.has(recipe.recipe_id)) {
    score += 2;
  }
  const views = member.signals.viewed_recipe_freq.get(recipe.recipe_id) ?? 0;
  if (views > 0) {
    score += Math.min(views, 5) * 0.35;
  }
  return score;
}

function scoreFreshnessPenalty(recipe: RecipeFeatures, member: MemberPersonalization): number {
  if (member.signals.recent_impression_recipe_ids.has(recipe.recipe_id)) {
    return 1;
  }
  if (member.signals.selected_recipe_ids.has(recipe.recipe_id)) {
    return 0.35;
  }
  return 0;
}

function scoreModeFit(recipe: RecipeFeatures, mode?: MealPlanMode): number {
  if (!mode) {
    return 0;
  }
  if (mode === "quick") {
    return scoreQuickBonus(recipe) * 10 + Math.max(0, 60 - (recipe.cooking_time_minutes ?? 999));
  }
  if (mode === "healthy") {
    const tagText = recipe.health_tags ?? "";
    let score = 0;
    if (tagText.includes("清淡")) score += 4;
    if (tagText.includes("低盐")) score += 3;
    if (tagText.includes("低糖")) score += 3;
    if (tagText.includes("控脂")) score += 2;
    return score;
  }
  if (mode === "family") {
    let score = 0;
    if (recipe.category_tags.includes("家常菜")) score += 8;
    if (recipe.category_tags.includes("主食")) score += 3;
    if (recipe.category_tags.includes("下饭菜")) score += 4;
    if (recipe.difficulty === "简单") score += 5;
    return score;
  }
  return 0;
}

function pushFeature(
  list: FeatureBreakdown[],
  key: FeatureKey,
  raw: number,
  weight: number
): void {
  if (raw === 0 || weight === 0) {
    return;
  }
  list.push({ key, raw, weighted: raw * weight });
}

export function scoreRecipe(input: {
  recipe: RecipeFeatures;
  weights: SceneWeights;
  member: MemberPersonalization;
  ownedProductIds?: Set<string>;
  mealPlanMode?: MealPlanMode;
}): {
  total_score: number;
  features: FeatureBreakdown[];
  coverage?: CoverageStats;
  health_match_count: number;
  top_feature: FeatureKey;
} {
  const { recipe, weights, member, ownedProductIds, mealPlanMode } = input;
  const features: FeatureBreakdown[] = [];
  const health_match_count = countHealthTagMatches(
    recipe.health_tags,
    member.health_preferences
  );

  let coverage: CoverageStats | undefined;
  if (ownedProductIds) {
    coverage = computeCoverage(recipe, ownedProductIds);
    pushFeature(features, "coverage", coverage.ratio, weights.coverage);
    pushFeature(features, "match_count", coverage.match_count, weights.match_count);
    pushFeature(features, "missing_on_sale", coverage.missing_on_sale, weights.missing_on_sale);
    pushFeature(features, "missing_penalty", coverage.missing_count, -weights.missing_penalty);
  }

  pushFeature(features, "sale", recipe.sale_ingredient_count, weights.sale);
  pushFeature(features, "health_match", health_match_count, weights.health_match);
  pushFeature(
    features,
    "taste_match",
    scoreTasteMatch(recipe, member.taste_preferences),
    weights.taste_match
  );
  pushFeature(features, "family_fit", scoreFamilyFit(recipe, member), weights.family_fit);
  pushFeature(features, "quick_bonus", scoreQuickBonus(recipe), weights.quick_bonus);
  pushFeature(
    features,
    "purchase_affinity",
    scorePurchaseAffinity(recipe, member),
    weights.purchase_affinity
  );
  pushFeature(
    features,
    "behavior_affinity",
    scoreBehaviorAffinity(recipe, member),
    weights.behavior_affinity
  );
  pushFeature(
    features,
    "freshness_penalty",
    scoreFreshnessPenalty(recipe, member),
    -weights.freshness_penalty
  );
  pushFeature(
    features,
    "season_match",
    scoreSeasonMatch(recipe.category_tags),
    weights.season_match
  );
  pushFeature(
    features,
    "context_match",
    scoreContextMatch(recipe.category_tags),
    weights.context_match
  );
  pushFeature(
    features,
    "featured_tag",
    scoreFeaturedTagMatch(recipe.category_tags),
    weights.featured_tag
  );
  pushFeature(
    features,
    "habit_match",
    scoreHabitMatch(recipe, member),
    weights.habit_match
  );
  pushFeature(features, "mode_fit", scoreModeFit(recipe, mealPlanMode), weights.mode_fit);

  const total_score = features.reduce((sum, item) => sum + item.weighted, 0);
  const positive = features.filter((f) => f.weighted > 0);
  const top_feature = positive.sort((a, b) => b.weighted - a.weighted)[0]?.key ?? "sale";

  return { total_score, features, coverage, health_match_count, top_feature };
}

export function diversityTieBreak(
  recipeId: string,
  member: MemberPersonalization
): number {
  const hash = member.diversity_seed ^ recipeId.split("").reduce((s, c) => s + c.charCodeAt(0), 0);
  return (hash % 1000) / 10000;
}
