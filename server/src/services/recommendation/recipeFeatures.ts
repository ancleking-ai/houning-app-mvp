import { getDb } from "../../db/connection.js";
import { inferIngredientRole, coverageWeight } from "./ingredientRole.js";
import type { RecipeFeatures, RecipeIngredientFeature } from "./types.js";

let cachedFeatures: RecipeFeatures[] | null = null;

function parseCategorySet(categoryTags: string): Set<string> {
  return new Set(categoryTags.split("|").filter(Boolean));
}

export function loadAllRecipeFeatures(): RecipeFeatures[] {
  if (cachedFeatures) {
    return cachedFeatures;
  }

  const recipeRows = getDb()
    .prepare(
      `SELECT recipe_id, recipe_name, category_tags, base_servings,
              cooking_time_minutes, difficulty, image_url, health_tags
       FROM recipes
       ORDER BY recipe_id`
    )
    .all() as Omit<
    RecipeFeatures,
    | "ingredients"
    | "main_ingredient_count"
    | "ingredient_names"
    | "category_set"
    | "sale_ingredient_count"
  >[];

  const ingredientRows = getDb()
    .prepare(
      `SELECT ri.recipe_id, ri.product_id, ri.quantity_per_base_serving, ri.unit,
              ri.ingredient_role, p.product_name, p.category, p.is_on_sale
       FROM recipe_ingredients ri
       JOIN products p ON p.product_id = ri.product_id
       ORDER BY ri.recipe_id, p.product_id`
    )
    .all() as {
    recipe_id: string;
    product_id: string;
    product_name: string;
    category: string | null;
    is_on_sale: number;
    quantity_per_base_serving: number;
    unit: string;
    ingredient_role: string | null;
  }[];

  const byRecipe = new Map<string, RecipeIngredientFeature[]>();
  for (const row of ingredientRows) {
    const list = byRecipe.get(row.recipe_id) ?? [];
    const role =
      row.ingredient_role === "main" ||
      row.ingredient_role === "aux" ||
      row.ingredient_role === "seasoning"
        ? row.ingredient_role
        : inferIngredientRole({
            category: row.category,
            productName: row.product_name,
            unit: row.unit,
            quantity: row.quantity_per_base_serving,
          });
    list.push({
      product_id: row.product_id,
      product_name: row.product_name,
      role,
      coverage_weight: coverageWeight(role),
      is_seasoning: role === "seasoning",
      is_on_sale: row.is_on_sale,
    });
    byRecipe.set(row.recipe_id, list);
  }

  cachedFeatures = recipeRows.map((recipe) => {
    const ingredients = byRecipe.get(recipe.recipe_id) ?? [];
    const main = ingredients.filter((item) => item.role === "main");
    const sale_ingredient_count = ingredients.filter((item) => item.is_on_sale === 1).length;

    return {
      ...recipe,
      health_tags: recipe.health_tags ?? "清淡",
      ingredients,
      main_ingredient_count: main.length,
      ingredient_names: ingredients.map((item) => item.product_name),
      category_set: parseCategorySet(recipe.category_tags),
      sale_ingredient_count,
    };
  });

  return cachedFeatures;
}

export function invalidateRecipeFeatureCache(): void {
  cachedFeatures = null;
}

export function getRecipeFeaturesById(recipeId: string): RecipeFeatures | null {
  return loadAllRecipeFeatures().find((recipe) => recipe.recipe_id === recipeId) ?? null;
}

export function getRecipesMatchingProducts(productIds: string[]): RecipeFeatures[] {
  if (productIds.length === 0) {
    return [];
  }
  const idSet = new Set(productIds);
  return loadAllRecipeFeatures().filter((recipe) =>
    recipe.ingredients.some((item) => idSet.has(item.product_id))
  );
}
