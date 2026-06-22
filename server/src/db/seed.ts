import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { fileURLToPath } from "node:url";
import {
  closeDb,
  getDb,
  getDbPath,
  getTableCounts,
  resetTables,
  runSchema,
} from "./connection.js";
import { getHealthTagsForRecipe } from "../constants/healthTags.js";
import { getRecipeImageUrl } from "../constants/recipeImages.js";
import { getProductPricing } from "../constants/productPrices.js";
import { resolveProductImageUrl } from "../utils/productImagePath.js";
import { seedPlazaDemoContent } from "./seedPlazaDemo.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DATA_DIR = path.resolve(__dirname, "../../../seed_data");

function readCsv(filename: string): Record<string, string>[] {
  const filePath = path.join(SEED_DATA_DIR, filename);
  const content = fs.readFileSync(filePath, "utf-8");
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];
}

function seedRecipes(): number {
  const rows = readCsv("recipes.csv");
  const insert = getDb().prepare(`
    INSERT INTO recipes (
      recipe_id, recipe_name, category_tags, base_servings,
      cooking_time_minutes, difficulty, steps, image_url, health_tags
    ) VALUES (
      @recipe_id, @recipe_name, @category_tags, @base_servings,
      @cooking_time_minutes, @difficulty, @steps, @image_url, @health_tags
    )
  `);

  const insertMany = getDb().transaction((records: Record<string, string>[]) => {
    for (const row of records) {
      insert.run({
        recipe_id: row.recipe_id,
        recipe_name: row.recipe_name,
        category_tags: row.category_tags,
        base_servings: Number(row.base_servings),
        cooking_time_minutes: Number(row.cooking_time_minutes),
        difficulty: row.difficulty,
        steps: row.steps,
        image_url: getRecipeImageUrl(row.recipe_id),
        health_tags: getHealthTagsForRecipe(row.recipe_id),
      });
    }
  });

  insertMany(rows);
  return rows.length;
}

function seedProducts(): number {
  const rows = readCsv("products.csv");
  const insert = getDb().prepare(`
    INSERT INTO products (
      product_id, product_name, category, shelf_zone, unit, is_on_sale, price, list_price, image_url
    ) VALUES (
      @product_id, @product_name, @category, @shelf_zone, @unit, @is_on_sale, @price, @list_price, @image_url
    )
  `);

  const insertMany = getDb().transaction((records: Record<string, string>[]) => {
    for (const row of records) {
      const pricing = getProductPricing(row.product_id);
      insert.run({
        product_id: row.product_id,
        product_name: row.product_name,
        category: row.category,
        shelf_zone: row.shelf_zone,
        unit: row.unit,
        is_on_sale: Number(row.is_on_sale),
        price: pricing.price,
        list_price: pricing.list_price ?? null,
        image_url: resolveProductImageUrl(row.product_id),
      });
    }
  });

  insertMany(rows);
  return rows.length;
}

function seedRecipeIngredients(): number {
  const rows = readCsv("recipe_ingredients.csv");
  const insert = getDb().prepare(`
    INSERT INTO recipe_ingredients (
      recipe_id, product_id, quantity_per_base_serving, unit
    ) VALUES (
      @recipe_id, @product_id, @quantity_per_base_serving, @unit
    )
  `);

  const insertMany = getDb().transaction((records: Record<string, string>[]) => {
    for (const row of records) {
      insert.run({
        recipe_id: row.recipe_id,
        product_id: row.product_id,
        quantity_per_base_serving: Number(row.quantity_per_base_serving),
        unit: row.unit,
      });
    }
  });

  insertMany(rows);
  return rows.length;
}

/** 推荐 fixture 测试：仅导入菜谱 / 商品 / 食材关联 */
export function seedCoreCatalog(): {
  recipes: number;
  products: number;
  recipe_ingredients: number;
} {
  return {
    recipes: seedRecipes(),
    products: seedProducts(),
    recipe_ingredients: seedRecipeIngredients(),
  };
}

export function seedDatabase(): void {
  console.log("Database path:", getDbPath());
  console.log("Seed data dir:", SEED_DATA_DIR);

  runSchema();
  resetTables();

  const recipeCount = seedRecipes();
  const productCount = seedProducts();
  const ingredientCount = seedRecipeIngredients();
  const plazaDemo = seedPlazaDemoContent();

  const counts = getTableCounts();

  console.log("\nSeed import complete:");
  console.log(`  recipes:            ${counts.recipes} (imported ${recipeCount})`);
  console.log(`  products:           ${counts.products} (imported ${productCount})`);
  console.log(
    `  recipe_ingredients: ${counts.recipe_ingredients} (imported ${ingredientCount})`
  );
  console.log(`  users:              ${counts.users}`);
  if (plazaDemo.skipped) {
    console.log("  plaza demo:         skipped (already present)");
  } else {
    console.log(
      `  plaza demo:         ${plazaDemo.posts} posts, ${plazaDemo.users} demo users`
    );
  }

  const expected = { recipes: 25, products: 60, recipe_ingredients: 104 };
  const ok =
    counts.recipes === expected.recipes &&
    counts.products === expected.products &&
    counts.recipe_ingredients === expected.recipe_ingredients;

  if (ok) {
    console.log("\nVerification passed.");
  } else {
    console.warn("\nVerification mismatch — expected:", expected);
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  try {
    seedDatabase();
  } finally {
    closeDb();
  }
}
