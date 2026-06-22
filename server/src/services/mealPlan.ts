import type { MealPlanMode } from "./recommendation/types.js";
import { recommendMealPlanDays as engineMealPlan } from "./recommendation/engine.js";
import type { FamilyDietaryConstraints } from "./memberHealthMatching.js";
import type { RecipeRecommendation } from "./recipes.js";

export type { MealPlanMode };

export interface MealPlanDay {
  day_index: number;
  weekday_label: string;
  recipe: RecipeRecommendation & {
    recommend_labels: string[];
    recommend_reason?: string;
    health_match_count?: number;
  };
}

export interface MealPlanResult {
  mode: MealPlanMode;
  mode_label: string;
  days: MealPlanDay[];
  recipe_ids: string[];
  recommendation_context: string | null;
  store_context?: import("./recommendStoreContext.js").StoreRecommendContext;
}

export function generateMealPlan(input: {
  mode: MealPlanMode;
  days?: number;
  health_preferences?: string[];
  exclude_recipe_ids?: string[];
  dietary_constraints?: FamilyDietaryConstraints;
  profile_complete?: boolean;
  user_id?: string;
}): MealPlanResult {
  return engineMealPlan({
    mode: input.mode,
    days: input.days,
    health_preferences: input.health_preferences,
    exclude_recipe_ids: input.exclude_recipe_ids,
    user_id: input.user_id,
    profile_complete: input.profile_complete,
  });
}

export function isMealPlanMode(value: string): value is MealPlanMode {
  return value === "quick" || value === "healthy" || value === "family";
}
