import type { FamilyDietaryConstraints } from "../memberHealthMatching.js";
import type { MemberHabitTagSnapshot } from "../memberHabitTags.js";

export type MealPlanMode = "quick" | "healthy" | "family";

export type RecommendScene = "browse" | "post_purchase" | "meal_plan";

export type FeatureKey =
  | "coverage"
  | "match_count"
  | "missing_on_sale"
  | "missing_penalty"
  | "sale"
  | "health_match"
  | "taste_match"
  | "family_fit"
  | "quick_bonus"
  | "purchase_affinity"
  | "behavior_affinity"
  | "freshness_penalty"
  | "season_match"
  | "context_match"
  | "featured_tag"
  | "habit_match"
  | "mode_fit";

export interface RecipeIngredientFeature {
  product_id: string;
  product_name: string;
  role: import("./ingredientRole.js").IngredientRole;
  coverage_weight: number;
  is_seasoning: boolean;
  is_on_sale: number;
}

export interface RecipeFeatures {
  recipe_id: string;
  recipe_name: string;
  category_tags: string;
  base_servings: number;
  cooking_time_minutes: number | null;
  difficulty: string | null;
  image_url: string | null;
  health_tags: string;
  sale_ingredient_count: number;
  ingredients: RecipeIngredientFeature[];
  main_ingredient_count: number;
  ingredient_names: string[];
  category_set: Set<string>;
}

export interface MemberSignals {
  purchase_product_freq: Map<string, number>;
  viewed_recipe_freq: Map<string, number>;
  selected_recipe_ids: Set<string>;
  recent_impression_recipe_ids: Set<string>;
}

export interface MemberPersonalization {
  user_id?: string;
  health_preferences: string[];
  taste_preferences: string[];
  has_child: boolean;
  has_elder: boolean;
  constraints?: FamilyDietaryConstraints;
  profile_complete?: boolean;
  signals: MemberSignals;
  habit_tags?: MemberHabitTagSnapshot;
  /** Stable per-user tie-break seed for ranking diversity */
  diversity_seed: number;
}

export interface SceneWeights {
  coverage: number;
  match_count: number;
  missing_on_sale: number;
  missing_penalty: number;
  sale: number;
  health_match: number;
  taste_match: number;
  family_fit: number;
  quick_bonus: number;
  purchase_affinity: number;
  behavior_affinity: number;
  freshness_penalty: number;
  season_match: number;
  context_match: number;
  featured_tag: number;
  habit_match: number;
  mode_fit: number;
}

export interface CoverageStats {
  ratio: number;
  match_count: number;
  missing_count: number;
  missing_on_sale: number;
  /** 主材命中数（role=main） */
  main_match_count: number;
  main_total: number;
  weighted_match: number;
  weighted_total: number;
}

export interface FeatureBreakdown {
  key: FeatureKey;
  raw: number;
  weighted: number;
}

export interface ScoredRecipe {
  recipe: RecipeFeatures;
  total_score: number;
  coverage?: CoverageStats;
  health_match_count: number;
  features: FeatureBreakdown[];
  top_feature: FeatureKey;
}

export interface RecommendInput {
  scene: RecommendScene;
  limit: number;
  user_id?: string;
  health_preferences?: string[];
  /** 仅返回 health_tags 与用户偏好有交集的菜谱 */
  health_boost?: boolean;
  product_ids?: string[];
  meal_plan_mode?: MealPlanMode;
  exclude_recipe_ids?: string[];
  day_count?: number;
  /** 默认 true；调试接口设为 false */
  record_impressions?: boolean;
}

export interface RecommendOutputItem {
  recipe_id: string;
  recipe_name: string;
  category_tags: string;
  base_servings: number;
  cooking_time_minutes: number | null;
  difficulty: string | null;
  image_url: string | null;
  health_tags: string;
  sale_ingredient_count: number;
  match_count?: number;
  health_match_count: number;
  /** 购后场景：加权覆盖率 0–100 */
  coverage_ratio?: number;
  main_match_count?: number;
  main_total?: number;
  missing_count?: number;
  missing_on_sale?: number;
  recommend_labels: string[];
  recommend_reason: string;
}

export interface RecommendResult {
  recipes: RecommendOutputItem[];
  recommendation_context: string | null;
  store_context?: import("../recommendStoreContext.js").StoreRecommendContext;
}
