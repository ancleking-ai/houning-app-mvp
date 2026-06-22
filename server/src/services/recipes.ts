import { getDb } from "../db/connection.js";
import { matchesTagFilter } from "../utils/recipeTags.js";
import type { FamilyDietaryConstraints } from "./memberHealthMatching.js";
import { recommend } from "./recommendation/engine.js";
export interface RecipeSummary {
  recipe_id: string;
  recipe_name: string;
  category_tags: string;
  base_servings: number;
  cooking_time_minutes: number | null;
  difficulty: string | null;
  image_url: string | null;
  health_tags: string;
}

export interface RecipeRecommendation extends RecipeSummary {
  sale_ingredient_count: number;
}

export interface RecipeIngredient {
  product_id: string;
  product_name: string;
  quantity_per_base_serving: number;
  unit: string;
  shelf_zone: string;
  is_on_sale: number;
}

export interface RecipeDetail extends RecipeSummary {
  steps: string;
  ingredients: RecipeIngredient[];
}

interface RecipeRow extends RecipeSummary {
  steps?: string;
}

function mapRecipeSummary(row: RecipeRow): RecipeSummary {
  return {
    recipe_id: row.recipe_id,
    recipe_name: row.recipe_name,
    category_tags: row.category_tags,
    base_servings: row.base_servings,
    cooking_time_minutes: row.cooking_time_minutes,
    difficulty: row.difficulty,
    image_url: row.image_url,
    health_tags: row.health_tags ?? "清淡",
  };
}

export function listRecipes(tag?: string): RecipeSummary[] {
  const rows = getDb()
    .prepare(
      `SELECT recipe_id, recipe_name, category_tags, base_servings,
              cooking_time_minutes, difficulty, image_url, health_tags
       FROM recipes
       ORDER BY recipe_id`
    )
    .all() as RecipeSummary[];

  if (!tag) {
    return rows;
  }

  return rows.filter((row) => matchesTagFilter(row.category_tags, tag));
}

export function getRecipeById(recipeId: string): RecipeDetail | null {
  const recipe = getDb()
    .prepare(
      `SELECT recipe_id, recipe_name, category_tags, base_servings,
              cooking_time_minutes, difficulty, steps, image_url, health_tags
       FROM recipes
       WHERE recipe_id = ?`
    )
    .get(recipeId) as RecipeRow | undefined;

  if (!recipe) {
    return null;
  }

  const ingredients = getDb()
    .prepare(
      `SELECT ri.product_id, p.product_name, ri.quantity_per_base_serving,
              ri.unit, p.shelf_zone, p.is_on_sale
       FROM recipe_ingredients ri
       JOIN products p ON p.product_id = ri.product_id
       WHERE ri.recipe_id = ?
       ORDER BY p.shelf_zone, p.product_name`
    )
    .all(recipeId) as RecipeIngredient[];

  return {
    ...mapRecipeSummary(recipe),
    steps: recipe.steps!,
    ingredients,
  };
}

export function recipeExists(recipeId: string): boolean {
  const row = getDb()
    .prepare(`SELECT 1 FROM recipes WHERE recipe_id = ?`)
    .get(recipeId);
  return Boolean(row);
}

export interface RecipePatch {
  recipe_name?: string;
  category_tags?: string;
  base_servings?: number;
  cooking_time_minutes?: number | null;
  difficulty?: string | null;
  health_tags?: string;
  steps?: string;
}

export function updateRecipe(recipeId: string, patch: RecipePatch): RecipeDetail | null {
  if (!recipeExists(recipeId)) {
    return null;
  }

  const updates: string[] = [];
  const params: Record<string, string | number | null> = { recipe_id: recipeId };

  if (patch.recipe_name !== undefined) {
    updates.push("recipe_name = @recipe_name");
    params.recipe_name = patch.recipe_name.trim();
  }
  if (patch.category_tags !== undefined) {
    updates.push("category_tags = @category_tags");
    params.category_tags = patch.category_tags.trim();
  }
  if (patch.base_servings !== undefined) {
    updates.push("base_servings = @base_servings");
    params.base_servings = patch.base_servings;
  }
  if (patch.cooking_time_minutes !== undefined) {
    updates.push("cooking_time_minutes = @cooking_time_minutes");
    params.cooking_time_minutes = patch.cooking_time_minutes;
  }
  if (patch.difficulty !== undefined) {
    updates.push("difficulty = @difficulty");
    params.difficulty = patch.difficulty;
  }
  if (patch.health_tags !== undefined) {
    updates.push("health_tags = @health_tags");
    params.health_tags = patch.health_tags.trim();
  }
  if (patch.steps !== undefined) {
    updates.push("steps = @steps");
    params.steps = patch.steps.trim();
  }

  if (updates.length === 0) {
    return getRecipeById(recipeId);
  }

  getDb()
    .prepare(`UPDATE recipes SET ${updates.join(", ")} WHERE recipe_id = @recipe_id`)
    .run(params);

  return getRecipeById(recipeId);
}

interface RecipeWithSaleCount extends RecipeSummary {
  sale_ingredient_count: number;
}

export function getRecipesWithSaleCounts(): RecipeWithSaleCount[] {
  const rows = getDb()
    .prepare(
      `SELECT r.recipe_id, r.recipe_name, r.category_tags, r.base_servings,
              r.cooking_time_minutes, r.difficulty, r.image_url, r.health_tags,
              COUNT(CASE WHEN p.is_on_sale = 1 THEN 1 END) AS sale_ingredient_count
       FROM recipes r
       LEFT JOIN recipe_ingredients ri ON ri.recipe_id = r.recipe_id
       LEFT JOIN products p ON p.product_id = ri.product_id
       GROUP BY r.recipe_id
       ORDER BY r.recipe_id`
    )
    .all() as (RecipeSummary & { sale_ingredient_count: number })[];

  return rows.map((row) => ({
    ...mapRecipeSummary(row),
    sale_ingredient_count: row.sale_ingredient_count,
  }));
}

export function getRecommendations(limit = 4): RecipeRecommendation[] {
  return getPersonalizedRecommendations(limit).recipes;
}

export function getPersonalizedRecommendations(  limit = 4,
  options?: { user_id?: string; health_preferences?: string[]; health_boost?: boolean }
): {
  recipes: (RecipeRecommendation & { recommend_labels: string[]; recommend_reason: string; health_match_count?: number })[];
  recommendation_context: string | null;
  store_context?: import("./recommendStoreContext.js").StoreRecommendContext;
} {
  const result = recommend({
    scene: "browse",
    limit,
    user_id: options?.user_id,
    health_preferences: options?.health_preferences,
    health_boost: options?.health_boost,
  });

  return {
    recipes: result.recipes.map((recipe) => ({
      recipe_id: recipe.recipe_id,
      recipe_name: recipe.recipe_name,
      category_tags: recipe.category_tags,
      base_servings: recipe.base_servings,
      cooking_time_minutes: recipe.cooking_time_minutes,
      difficulty: recipe.difficulty,
      image_url: recipe.image_url,
      health_tags: recipe.health_tags,
      sale_ingredient_count: recipe.sale_ingredient_count,
      recommend_labels: recipe.recommend_labels,
      recommend_reason: recipe.recommend_reason,
      health_match_count: recipe.health_match_count,
    })),
    recommendation_context: result.recommendation_context,
    store_context: result.store_context,
  };
}

export function getRecommendationsByProducts(
  productIds: string[],
  limit = 6,
  userPreferences: string[] = [],
  dietaryConstraints?: FamilyDietaryConstraints,
  userId?: string,
  healthBoost?: boolean
): (RecipeRecommendation & {
  match_count: number;
  health_match_count: number;
  coverage_ratio?: number;
  main_match_count?: number;
  main_total?: number;
  missing_count?: number;
  missing_on_sale?: number;
  recommend_labels: string[];
  recommend_reason: string;
})[] {
  if (productIds.length === 0) {
    return [];
  }

  const result = recommend({
    scene: "post_purchase",
    limit,
    product_ids: productIds,
    health_preferences: userPreferences,
    user_id: userId,
    health_boost: healthBoost,
  });

  return result.recipes.map((recipe) => ({
    recipe_id: recipe.recipe_id,
    recipe_name: recipe.recipe_name,
    category_tags: recipe.category_tags,
    base_servings: recipe.base_servings,
    cooking_time_minutes: recipe.cooking_time_minutes,
    difficulty: recipe.difficulty,
    image_url: recipe.image_url,
    health_tags: recipe.health_tags,
    sale_ingredient_count: recipe.sale_ingredient_count,
    match_count: recipe.match_count ?? 0,
    health_match_count: recipe.health_match_count,
    coverage_ratio: recipe.coverage_ratio,
    main_match_count: recipe.main_match_count,
    main_total: recipe.main_total,
    missing_count: recipe.missing_count,
    missing_on_sale: recipe.missing_on_sale,
    recommend_labels: recipe.recommend_labels,
    recommend_reason: recipe.recommend_reason,
  }));
}
