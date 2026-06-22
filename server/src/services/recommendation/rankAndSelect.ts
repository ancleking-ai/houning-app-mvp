import { isQuickDish } from "../../utils/recipeTags.js";
import { scoreFeaturedTagMatch } from "../recommendStoreContext.js";
import { diversityTieBreak, scoreRecipe } from "./featureScorers.js";
import type {
  MemberPersonalization,
  RecipeFeatures,
  SceneWeights,
  ScoredRecipe,
} from "./types.js";
import type { MealPlanMode } from "./types.js";

function sortScored(a: ScoredRecipe, b: ScoredRecipe, member: MemberPersonalization): number {
  if (b.total_score !== a.total_score) {
    return b.total_score - a.total_score;
  }
  return (
    diversityTieBreak(b.recipe.recipe_id, member) -
    diversityTieBreak(a.recipe.recipe_id, member)
  );
}

export function rankRecipes(input: {
  candidates: RecipeFeatures[];
  weights: SceneWeights;
  member: MemberPersonalization;
  ownedProductIds?: Set<string>;
  mealPlanMode?: MealPlanMode;
}): ScoredRecipe[] {
  const scored = input.candidates.map((recipe) => {
    const result = scoreRecipe({
      recipe,
      weights: input.weights,
      member: input.member,
      ownedProductIds: input.ownedProductIds,
      mealPlanMode: input.mealPlanMode,
    });
    return {
      recipe,
      total_score: result.total_score + diversityTieBreak(recipe.recipe_id, input.member),
      coverage: result.coverage,
      health_match_count: result.health_match_count,
      features: result.features,
      top_feature: result.top_feature,
    };
  });

  return scored.sort((a, b) => sortScored(a, b, input.member));
}

interface BrowseSlot {
  id: string;
  matches: (recipe: RecipeFeatures) => boolean;
  featureBoost: (base: number) => number;
}

const BROWSE_SLOTS: BrowseSlot[] = [
  {
    id: "quick",
    matches: (r) => isQuickDish(r.category_tags) || (r.cooking_time_minutes ?? 999) <= 20,
    featureBoost: (base) => base + 50,
  },
  {
    id: "home",
    matches: (r) => !isQuickDish(r.category_tags) && r.category_tags.includes("家常菜"),
    featureBoost: (base) => base + 40,
  },
  {
    id: "profile",
    matches: () => true,
    featureBoost: (base) => base + 30,
  },
  {
    id: "store",
    matches: (r) => r.sale_ingredient_count > 0 || scoreFeaturedTagMatch(r.category_tags) > 0,
    featureBoost: (base) => base + 35,
  },
];

function categoryOverlap(a: RecipeFeatures, b: RecipeFeatures): boolean {
  for (const tag of a.category_set) {
    if (b.category_set.has(tag) && tag !== "家常菜") {
      return true;
    }
  }
  return false;
}

function wasRecentlyShown(recipeId: string, member: MemberPersonalization): boolean {
  return member.signals.recent_impression_recipe_ids.has(recipeId);
}

function preferFresh(
  ranked: ScoredRecipe[],
  member: MemberPersonalization
): ScoredRecipe[] {
  const fresh = ranked.filter((item) => !wasRecentlyShown(item.recipe.recipe_id, member));
  return fresh.length > 0 ? fresh : ranked;
}

export function selectBrowseWithSlots(
  ranked: ScoredRecipe[],
  limit: number,
  member: MemberPersonalization
): ScoredRecipe[] {
  const pool = preferFresh(ranked, member);
  const picked: ScoredRecipe[] = [];
  const usedIds = new Set<string>();

  for (const slot of BROWSE_SLOTS) {
    if (picked.length >= limit) {
      break;
    }
    const slotCandidates = pool
      .filter((item) => slot.matches(item.recipe) && !usedIds.has(item.recipe.recipe_id))
      .map((item) => ({
        ...item,
        total_score: slot.featureBoost(item.total_score),
      }))
      .sort((a, b) => sortScored(a, b, member));

    const best = slotCandidates[0];
    if (best) {
      picked.push(best);
      usedIds.add(best.recipe.recipe_id);
    }
  }

  for (const item of pool) {
    if (picked.length >= limit) {
      break;
    }
    if (usedIds.has(item.recipe.recipe_id)) {
      continue;
    }
    const tooSimilar = picked.some((p) => categoryOverlap(p.recipe, item.recipe));
    if (tooSimilar && picked.length < limit - 1) {
      continue;
    }
    picked.push(item);
    usedIds.add(item.recipe.recipe_id);
  }

  if (picked.length < limit) {
    for (const item of ranked) {
      if (picked.length >= limit) {
        break;
      }
      if (usedIds.has(item.recipe.recipe_id)) {
        continue;
      }
      picked.push(item);
      usedIds.add(item.recipe.recipe_id);
    }
  }

  return picked.slice(0, limit);
}

export function selectTopN(
  ranked: ScoredRecipe[],
  limit: number,
  excludeIds: Set<string> = new Set()
): ScoredRecipe[] {
  const picked: ScoredRecipe[] = [];
  const used = new Set<string>();

  for (const item of ranked) {
    if (picked.length >= limit) {
      break;
    }
    if (excludeIds.has(item.recipe.recipe_id) || used.has(item.recipe.recipe_id)) {
      continue;
    }
    picked.push(item);
    used.add(item.recipe.recipe_id);
  }

  if (picked.length < limit) {
    for (const item of ranked) {
      if (picked.length >= limit) {
        break;
      }
      if (used.has(item.recipe.recipe_id)) {
        continue;
      }
      picked.push(item);
      used.add(item.recipe.recipe_id);
    }
  }

  return picked;
}

const MEAL_CATEGORY_GROUPS = ["炖菜", "汤类", "下饭菜", "主食", "快手菜", "清淡"];

export function selectMealPlanDays(
  ranked: ScoredRecipe[],
  dayCount: number,
  excludeIds: Set<string>,
  member: MemberPersonalization
): ScoredRecipe[] {
  const picked: ScoredRecipe[] = [];
  const used = new Set<string>();
  const usedGroups = new Set<string>();

  for (const item of ranked) {
    if (picked.length >= dayCount) {
      break;
    }
    if (excludeIds.has(item.recipe.recipe_id) || used.has(item.recipe.recipe_id)) {
      continue;
    }

    const groups = MEAL_CATEGORY_GROUPS.filter((g) => item.recipe.category_tags.includes(g));
    const primaryGroup = groups[0];
    if (primaryGroup && usedGroups.has(primaryGroup) && picked.length < dayCount - 2) {
      continue;
    }

    picked.push(item);
    used.add(item.recipe.recipe_id);
    if (primaryGroup) {
      usedGroups.add(primaryGroup);
    }
  }

  if (picked.length < dayCount) {
    const rest = selectTopN(ranked, dayCount - picked.length, new Set([...used, ...excludeIds]));
    for (const item of rest) {
      picked.push(item);
    }
  }

  return picked.slice(0, dayCount);
}

export function filterMealPlanPool(
  pool: RecipeFeatures[],
  mode: MealPlanMode,
  healthPreferences: string[],
  dayCount: number
): RecipeFeatures[] {
  if (mode === "quick") {
    const quickPool = pool.filter(
      (recipe) =>
        isQuickDish(recipe.category_tags) || (recipe.cooking_time_minutes ?? 999) <= 25
    );
    if (quickPool.length >= dayCount) {
      return quickPool;
    }
  }

  if (mode === "healthy" && healthPreferences.length > 0) {
    const matched = pool.filter((recipe) => {
      const tags = new Set(recipe.health_tags.split("|").filter(Boolean));
      return healthPreferences.some((pref) => tags.has(pref));
    });
    if (matched.length >= dayCount) {
      return matched;
    }
  }

  return pool;
}
