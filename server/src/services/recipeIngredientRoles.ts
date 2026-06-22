import { getDb } from "../db/connection.js";
import { inferIngredientRole } from "./recommendation/ingredientRole.js";
import { invalidateRecipeFeatureCache } from "./recommendation/recipeFeatures.js";

export function backfillRecipeIngredientRoles(): number {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ri.recipe_id, ri.product_id, ri.quantity_per_base_serving, ri.unit,
              p.product_name, p.category
       FROM recipe_ingredients ri
       JOIN products p ON p.product_id = ri.product_id`
    )
    .all() as {
    recipe_id: string;
    product_id: string;
    quantity_per_base_serving: number;
    unit: string;
    product_name: string;
    category: string | null;
  }[];

  const update = db.prepare(
    `UPDATE recipe_ingredients SET ingredient_role = ? WHERE recipe_id = ? AND product_id = ?`
  );

  let count = 0;
  const tx = db.transaction(() => {
    for (const row of rows) {
      const role = inferIngredientRole({
        category: row.category,
        productName: row.product_name,
        unit: row.unit,
        quantity: row.quantity_per_base_serving,
      });
      update.run(role, row.recipe_id, row.product_id);
      count += 1;
    }
  });
  tx();

  invalidateRecipeFeatureCache();
  return count;
}

export function resolveIngredientRoleForInsert(input: {
  category: string | null | undefined;
  productName: string;
  unit: string;
  quantity: number;
  explicitRole?: string | null;
}): "main" | "aux" | "seasoning" {
  if (
    input.explicitRole === "main" ||
    input.explicitRole === "aux" ||
    input.explicitRole === "seasoning"
  ) {
    return input.explicitRole;
  }
  return inferIngredientRole({
    category: input.category,
    productName: input.productName,
    unit: input.unit,
    quantity: input.quantity,
  });
}
