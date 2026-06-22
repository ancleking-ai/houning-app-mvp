import { parse } from "csv-parse/sync";
import { getDb } from "../db/connection.js";
import { resolveIngredientRoleForInsert } from "./recipeIngredientRoles.js";
import { invalidateRecipeFeatureCache } from "./recommendation/recipeFeatures.js";
import { getHealthTagsForRecipe } from "../constants/healthTags.js";
import { getProductPricing } from "../constants/productPrices.js";
import { resolveProductImageUrl } from "../utils/productImagePath.js";
import { resolveRecipeImageUrl } from "../utils/entityImage.js";
import { productExists } from "./products.js";
import { recipeExists } from "./recipes.js";
import {
  getProductPriceSnapshot,
  recordPriceEventAndEvaluate,
} from "./priceEvents.js";

export interface ImportRowError {
  row: number;
  message: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  failed: number;
  errors: ImportRowError[];
}

function parseCsvContent(csv: string): Record<string, string>[] {
  return parse(csv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
  }) as Record<string, string>[];
}

function parseBool(value: string | undefined, fallback = false): boolean {
  if (value === undefined || value === "") {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

function parseOptionalNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function importProductsFromCsv(
  csv: string,
  upsert = true,
  options?: { silent?: boolean }
): ImportResult {
  const silent = options?.silent ?? true;
  const rows = parseCsvContent(csv);
  const result: ImportResult = { created: 0, updated: 0, failed: 0, errors: [] };

  const insert = getDb().prepare(`
    INSERT INTO products (
      product_id, product_name, category, shelf_zone, unit,
      is_on_sale, price, list_price, image_url
    ) VALUES (
      @product_id, @product_name, @category, @shelf_zone, @unit,
      @is_on_sale, @price, @list_price, @image_url
    )
  `);

  const update = getDb().prepare(`
    UPDATE products SET
      product_name = @product_name,
      category = @category,
      shelf_zone = @shelf_zone,
      unit = @unit,
      is_on_sale = @is_on_sale,
      price = @price,
      list_price = @list_price,
      image_url = @image_url
    WHERE product_id = @product_id
  `);

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const product_id = row.product_id?.trim();
    const product_name = row.product_name?.trim();
    const shelf_zone = row.shelf_zone?.trim();

    if (!product_id || !product_name || !shelf_zone) {
      result.failed += 1;
      result.errors.push({
        row: rowNum,
        message: "缺少 product_id / product_name / shelf_zone",
      });
      return;
    }

    const pricing = getProductPricing(product_id);
    const price =
      parseOptionalNumber(row.price) ??
      (Number.isFinite(pricing.price) ? pricing.price : 0);
    const list_price =
      row.list_price !== undefined && row.list_price.trim() !== ""
        ? parseOptionalNumber(row.list_price)
        : pricing.list_price ?? null;

    const payload = {
      product_id,
      product_name,
      category: row.category?.trim() || null,
      shelf_zone,
      unit: row.unit?.trim() || null,
      is_on_sale: parseBool(row.is_on_sale) ? 1 : 0,
      price,
      list_price,
      image_url: resolveProductImageUrl(product_id),
    };

    try {
      if (productExists(product_id)) {
        if (!upsert) {
          result.failed += 1;
          result.errors.push({ row: rowNum, message: `${product_id} 已存在` });
          return;
        }
        const before = getProductPriceSnapshot(product_id);
        update.run(payload);
        const after = getProductPriceSnapshot(product_id);
        if (before && after) {
          recordPriceEventAndEvaluate({
            product_id,
            source: "admin_import",
            old_price: before.price,
            new_price: after.price,
            old_is_on_sale: before.is_on_sale,
            new_is_on_sale: after.is_on_sale,
            silent,
            actor: "admin_import",
          });
        }
        result.updated += 1;
      } else {
        insert.run(payload);
        result.created += 1;
      }
    } catch (err) {
      result.failed += 1;
      result.errors.push({
        row: rowNum,
        message: err instanceof Error ? err.message : "写入失败",
      });
    }
  });

  return result;
}

export function importRecipesFromCsv(csv: string, upsert = true): ImportResult {
  const rows = parseCsvContent(csv);
  const result: ImportResult = { created: 0, updated: 0, failed: 0, errors: [] };

  const insert = getDb().prepare(`
    INSERT INTO recipes (
      recipe_id, recipe_name, category_tags, base_servings,
      cooking_time_minutes, difficulty, steps, image_url, health_tags
    ) VALUES (
      @recipe_id, @recipe_name, @category_tags, @base_servings,
      @cooking_time_minutes, @difficulty, @steps, @image_url, @health_tags
    )
  `);

  const update = getDb().prepare(`
    UPDATE recipes SET
      recipe_name = @recipe_name,
      category_tags = @category_tags,
      base_servings = @base_servings,
      cooking_time_minutes = @cooking_time_minutes,
      difficulty = @difficulty,
      steps = @steps,
      image_url = @image_url,
      health_tags = @health_tags
    WHERE recipe_id = @recipe_id
  `);

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const recipe_id = row.recipe_id?.trim();
    const recipe_name = row.recipe_name?.trim();

    if (!recipe_id || !recipe_name) {
      result.failed += 1;
      result.errors.push({ row: rowNum, message: "缺少 recipe_id / recipe_name" });
      return;
    }

    const base_servings = Number(row.base_servings ?? "2");
    if (!Number.isInteger(base_servings) || base_servings < 1) {
      result.failed += 1;
      result.errors.push({ row: rowNum, message: "base_servings 无效" });
      return;
    }

    const cookingRaw = row.cooking_time_minutes?.trim();
    const cooking_time_minutes =
      cookingRaw === undefined || cookingRaw === "" ? null : Number(cookingRaw);

    if (
      cooking_time_minutes !== null &&
      (!Number.isInteger(cooking_time_minutes) || cooking_time_minutes < 0)
    ) {
      result.failed += 1;
      result.errors.push({ row: rowNum, message: "cooking_time_minutes 无效" });
      return;
    }

    const payload = {
      recipe_id,
      recipe_name,
      category_tags: row.category_tags?.trim() || "家常菜",
      base_servings,
      cooking_time_minutes,
      difficulty: row.difficulty?.trim() || "简单",
      steps: row.steps?.trim() || "1.待补充做法步骤。",
      image_url: resolveRecipeImageUrl(recipe_id),
      health_tags:
        row.health_tags?.trim() || getHealthTagsForRecipe(recipe_id),
    };

    try {
      if (recipeExists(recipe_id)) {
        if (!upsert) {
          result.failed += 1;
          result.errors.push({ row: rowNum, message: `${recipe_id} 已存在` });
          return;
        }
        update.run(payload);
        result.updated += 1;
      } else {
        insert.run(payload);
        result.created += 1;
      }
    } catch (err) {
      result.failed += 1;
      result.errors.push({
        row: rowNum,
        message: err instanceof Error ? err.message : "写入失败",
      });
    }
  });

  return result;
}

export function importRecipeIngredientsFromCsv(
  csv: string,
  mode: "upsert" | "replace" = "upsert"
): ImportResult {
  const rows = parseCsvContent(csv);
  const result: ImportResult = { created: 0, updated: 0, failed: 0, errors: [] };

  if (mode === "replace") {
    const recipeIds = [
      ...new Set(
        rows.map((row) => row.recipe_id?.trim()).filter(Boolean) as string[]
      ),
    ];
    const deleteStmt = getDb().prepare(
      `DELETE FROM recipe_ingredients WHERE recipe_id = ?`
    );
    for (const recipeId of recipeIds) {
      deleteStmt.run(recipeId);
    }
  }

  const insert = getDb().prepare(`
    INSERT INTO recipe_ingredients (
      recipe_id, product_id, quantity_per_base_serving, unit, ingredient_role
    ) VALUES (
      @recipe_id, @product_id, @quantity_per_base_serving, @unit, @ingredient_role
    )
    ON CONFLICT(recipe_id, product_id) DO UPDATE SET
      quantity_per_base_serving = excluded.quantity_per_base_serving,
      unit = excluded.unit,
      ingredient_role = excluded.ingredient_role
  `);

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const recipe_id = row.recipe_id?.trim();
    const product_id = row.product_id?.trim();
    const unit = row.unit?.trim();
    const qty = Number(row.quantity_per_base_serving);

    if (!recipe_id || !product_id || !unit) {
      result.failed += 1;
      result.errors.push({
        row: rowNum,
        message: "缺少 recipe_id / product_id / unit",
      });
      return;
    }

    if (!Number.isFinite(qty) || qty <= 0) {
      result.failed += 1;
      result.errors.push({ row: rowNum, message: "quantity_per_base_serving 无效" });
      return;
    }

    if (!recipeExists(recipe_id)) {
      result.failed += 1;
      result.errors.push({ row: rowNum, message: `菜谱 ${recipe_id} 不存在` });
      return;
    }

    if (!productExists(product_id)) {
      result.failed += 1;
      result.errors.push({ row: rowNum, message: `商品 ${product_id} 不存在` });
      return;
    }

    const existed = getDb()
      .prepare(
        `SELECT 1 FROM recipe_ingredients WHERE recipe_id = ? AND product_id = ?`
      )
      .get(recipe_id, product_id);

    try {
      const product = getDb()
        .prepare(`SELECT product_name, category FROM products WHERE product_id = ?`)
        .get(product_id) as { product_name: string; category: string | null } | undefined;
      const ingredient_role = resolveIngredientRoleForInsert({
        category: product?.category ?? null,
        productName: product?.product_name ?? product_id,
        unit,
        quantity: qty,
        explicitRole: row.ingredient_role?.trim(),
      });

      insert.run({
        recipe_id,
        product_id,
        quantity_per_base_serving: qty,
        unit,
        ingredient_role,
      });
      if (existed) {
        result.updated += 1;
      } else {
        result.created += 1;
      }
    } catch (err) {
      result.failed += 1;
      result.errors.push({
        row: rowNum,
        message: err instanceof Error ? err.message : "写入失败",
      });
    }
  });

  invalidateRecipeFeatureCache();
  return result;
}

export const CSV_TEMPLATES = {
  products:
    "product_id,product_name,category,shelf_zone,unit,is_on_sale,price,list_price\nP999,示例商品,蔬菜,蔬菜区,斤,0,3.5,4.5",
  recipes:
    'recipe_id,recipe_name,category_tags,base_servings,cooking_time_minutes,difficulty,steps\nR999,示例菜谱,家常菜|快手菜,2,15,简单,"1.步骤一。2.步骤二。"',
  recipe_ingredients:
    "recipe_id,product_id,quantity_per_base_serving,unit,ingredient_role\nR001,P001,0.5,棵,main",
} as const;
