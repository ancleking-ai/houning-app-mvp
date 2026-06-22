import { getDb } from "../db/connection.js";
import { compareShelfZones } from "../constants/shelfZones.js";
import { recipeExists } from "./recipes.js";

export interface ShoppingListCalculationDetail {
  recipe_id: string;
  recipe_name: string;
  base_servings: number;
  quantity_per_base_serving: number;
  unit: string;
  scaled_qty: number;
}

export interface ShoppingListItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit: string;
  is_on_sale: boolean;
  price: number;
  list_price: number | null;
  from_recipes: string[];
  calculation_detail: ShoppingListCalculationDetail[];
}

export interface ShoppingListGroup {
  shelf_zone: string;
  items: ShoppingListItem[];
}

export interface ShoppingListResult {
  family_size: number;
  groups: ShoppingListGroup[];
}

interface IngredientRow {
  recipe_id: string;
  recipe_name: string;
  product_id: string;
  product_name: string;
  quantity_per_base_serving: number;
  unit: string;
  shelf_zone: string;
  is_on_sale: number;
  price: number;
  list_price: number | null;
  base_servings: number;
}

interface MergedItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit: string;
  is_on_sale: boolean;
  price: number;
  list_price: number | null;
  from_recipes: string[];
  shelf_zone: string;
  calculation_detail: ShoppingListCalculationDetail[];
}

function scaleQuantity(
  quantityPerBaseServing: number,
  unit: string,
  familySize: number,
  baseServings: number
): number {
  if (unit === "少许") {
    return 1;
  }
  return quantityPerBaseServing * (familySize / baseServings);
}

function roundQuantity(value: number): number {
  return Math.round(value * 10) / 10;
}

export function validateRecipeIds(recipeIds: string[]): string | null {
  if (recipeIds.length === 0) {
    return "recipe_ids 不能为空数组";
  }

  const invalid = recipeIds.filter((id) => !recipeExists(id));
  if (invalid.length > 0) {
    return `以下 recipe_id 不存在: ${invalid.join(", ")}`;
  }

  return null;
}

export function generateShoppingList(
  recipeIds: string[],
  familySize: number
): ShoppingListResult {
  const placeholders = recipeIds.map(() => "?").join(", ");
  const rows = getDb()
    .prepare(
      `SELECT ri.recipe_id, r.recipe_name, ri.product_id, p.product_name,
              ri.quantity_per_base_serving, ri.unit, p.shelf_zone, p.is_on_sale,
              p.price, p.list_price, r.base_servings
       FROM recipe_ingredients ri
       JOIN products p ON p.product_id = ri.product_id
       JOIN recipes r ON r.recipe_id = ri.recipe_id
       WHERE ri.recipe_id IN (${placeholders})`
    )
    .all(...recipeIds) as IngredientRow[];

  const merged = new Map<string, MergedItem>();

  for (const row of rows) {
    const scaled = scaleQuantity(
      row.quantity_per_base_serving,
      row.unit,
      familySize,
      row.base_servings
    );
    const scaledQty =
      row.unit === "少许" ? 1 : roundQuantity(scaled);
    const detailEntry: ShoppingListCalculationDetail = {
      recipe_id: row.recipe_id,
      recipe_name: row.recipe_name,
      base_servings: row.base_servings,
      quantity_per_base_serving: row.quantity_per_base_serving,
      unit: row.unit,
      scaled_qty: scaledQty,
    };

    const existing = merged.get(row.product_id);
    if (existing) {
      existing.quantity += scaled;
      if (!existing.from_recipes.includes(row.recipe_id)) {
        existing.from_recipes.push(row.recipe_id);
      }
      existing.calculation_detail.push(detailEntry);
    } else {
      merged.set(row.product_id, {
        product_id: row.product_id,
        product_name: row.product_name,
        quantity: scaled,
        unit: row.unit,
        is_on_sale: row.is_on_sale === 1,
        price: row.price,
        list_price: row.list_price,
        from_recipes: [row.recipe_id],
        shelf_zone: row.shelf_zone,
        calculation_detail: [detailEntry],
      });
    }
  }

  const byZone = new Map<string, ShoppingListItem[]>();

  for (const item of merged.values()) {
    const listItem: ShoppingListItem = {
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: roundQuantity(item.quantity),
      unit: item.unit,
      is_on_sale: item.is_on_sale,
      price: item.price,
      list_price: item.list_price,
      from_recipes: item.from_recipes.sort(),
      calculation_detail: [...item.calculation_detail].sort((a, b) =>
        a.recipe_id.localeCompare(b.recipe_id)
      ),
    };

    const zoneItems = byZone.get(item.shelf_zone) ?? [];
    zoneItems.push(listItem);
    byZone.set(item.shelf_zone, zoneItems);
  }

  const groups: ShoppingListGroup[] = [...byZone.entries()]
    .sort(([zoneA], [zoneB]) => compareShelfZones(zoneA, zoneB))
    .map(([shelf_zone, items]) => ({
      shelf_zone,
      items: items.sort((a, b) => a.product_name.localeCompare(b.product_name, "zh-CN")),
    }));

  return {
    family_size: familySize,
    groups,
  };
}
