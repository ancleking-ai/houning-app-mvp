import { getDb } from "../db/connection.js";
import { resolveRecipeImageUrl } from "../utils/entityImage.js";
import { productExists } from "./products.js";
import {
  getRecipeById,
  recipeExists,
  type RecipeDetail,
} from "./recipes.js";
import { resolveIngredientRoleForInsert } from "./recipeIngredientRoles.js";
import { invalidateRecipeFeatureCache } from "./recommendation/recipeFeatures.js";

export interface RecipeIngredientInput {
  product_id: string;
  quantity_per_base_serving: number;
  unit: string;
}

export interface CreateRecipeInput {
  recipe_id?: string;
  recipe_name: string;
  category_tags?: string;
  base_servings?: number;
  cooking_time_minutes?: number | null;
  difficulty?: string | null;
  health_tags?: string;
  steps?: string;
  ingredients?: RecipeIngredientInput[];
}

export function generateNextRecipeId(): string {
  const row = getDb()
    .prepare(
      `SELECT recipe_id FROM recipes
       WHERE recipe_id GLOB 'R[0-9]*'
       ORDER BY CAST(substr(recipe_id, 2) AS INTEGER) DESC
       LIMIT 1`
    )
    .get() as { recipe_id: string } | undefined;

  if (!row) {
    return "R001";
  }

  const num = Number.parseInt(row.recipe_id.slice(1), 10);
  return `R${String(Number.isFinite(num) ? num + 1 : 1).padStart(3, "0")}`;
}

function validateIngredients(ingredients: RecipeIngredientInput[]): void {
  if (!Array.isArray(ingredients)) {
    throw new Error("ingredients 必须是数组");
  }

  const seen = new Set<string>();
  for (const item of ingredients) {
    if (!item.product_id?.trim()) {
      throw new Error("ingredients 中 product_id 不能为空");
    }
    if (!productExists(item.product_id)) {
      throw new Error(`商品 ${item.product_id} 不存在`);
    }
    if (seen.has(item.product_id)) {
      throw new Error(`重复的商品 ${item.product_id}`);
    }
    seen.add(item.product_id);

    const qty = Number(item.quantity_per_base_serving);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`商品 ${item.product_id} 的用量无效`);
    }

    if (!item.unit?.trim()) {
      throw new Error(`商品 ${item.product_id} 的单位不能为空`);
    }
  }
}

function ingredientRoleForProduct(item: RecipeIngredientInput): string {
  const product = getDb()
    .prepare(`SELECT product_name, category FROM products WHERE product_id = ?`)
    .get(item.product_id) as { product_name: string; category: string | null } | undefined;
  return resolveIngredientRoleForInsert({
    category: product?.category ?? null,
    productName: product?.product_name ?? item.product_id,
    unit: item.unit,
    quantity: item.quantity_per_base_serving,
  });
}

export function replaceRecipeIngredients(
  recipeId: string,
  ingredients: RecipeIngredientInput[]
): RecipeDetail {
  if (!recipeExists(recipeId)) {
    throw new Error(`菜谱 ${recipeId} 不存在`);
  }

  validateIngredients(ingredients);

  const db = getDb();
  db.transaction(() => {
    db.prepare(`DELETE FROM recipe_ingredients WHERE recipe_id = ?`).run(recipeId);
    const insert = db.prepare(
      `INSERT INTO recipe_ingredients (
         recipe_id, product_id, quantity_per_base_serving, unit, ingredient_role
       ) VALUES (
         @recipe_id, @product_id, @quantity_per_base_serving, @unit, @ingredient_role
       )`
    );
    for (const item of ingredients) {
      insert.run({
        recipe_id: recipeId,
        product_id: item.product_id,
        quantity_per_base_serving: item.quantity_per_base_serving,
        unit: item.unit.trim(),
        ingredient_role: ingredientRoleForProduct(item),
      });
    }
  })();

  invalidateRecipeFeatureCache();
  return getRecipeById(recipeId)!;
}

export function createRecipe(input: CreateRecipeInput): RecipeDetail {
  const recipe_id = input.recipe_id?.trim() || generateNextRecipeId();

  if (recipeExists(recipe_id)) {
    throw new Error(`菜谱 ID ${recipe_id} 已存在`);
  }

  if (!input.recipe_name.trim()) {
    throw new Error("recipe_name 不能为空");
  }

  const ingredients = input.ingredients ?? [];
  validateIngredients(ingredients);

  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO recipes (
         recipe_id, recipe_name, category_tags, base_servings,
         cooking_time_minutes, difficulty, steps, image_url, health_tags
       ) VALUES (
         @recipe_id, @recipe_name, @category_tags, @base_servings,
         @cooking_time_minutes, @difficulty, @steps, @image_url, @health_tags
       )`
    ).run({
      recipe_id,
      recipe_name: input.recipe_name.trim(),
      category_tags: input.category_tags?.trim() || "家常菜",
      base_servings: input.base_servings ?? 2,
      cooking_time_minutes: input.cooking_time_minutes ?? null,
      difficulty: input.difficulty ?? "简单",
      steps: input.steps?.trim() || "1.待补充做法步骤。",
      image_url: resolveRecipeImageUrl(recipe_id),
      health_tags: input.health_tags?.trim() || "清淡",
    });

    const insert = db.prepare(
      `INSERT INTO recipe_ingredients (
         recipe_id, product_id, quantity_per_base_serving, unit, ingredient_role
       ) VALUES (
         @recipe_id, @product_id, @quantity_per_base_serving, @unit, @ingredient_role
       )`
    );
    for (const item of ingredients) {
      insert.run({
        recipe_id,
        product_id: item.product_id,
        quantity_per_base_serving: item.quantity_per_base_serving,
        unit: item.unit.trim(),
        ingredient_role: ingredientRoleForProduct(item),
      });
    }
  })();

  invalidateRecipeFeatureCache();
  return getRecipeById(recipe_id)!;
}

export function deleteRecipe(recipeId: string): { ok: true } {
  if (!recipeExists(recipeId)) {
    throw new Error(`菜谱 ${recipeId} 不存在`);
  }

  const db = getDb();
  db.transaction(() => {
    db.prepare(`DELETE FROM recipe_ingredients WHERE recipe_id = ?`).run(recipeId);
    db.prepare(`DELETE FROM recipes WHERE recipe_id = ?`).run(recipeId);
  })();

  return { ok: true };
}
