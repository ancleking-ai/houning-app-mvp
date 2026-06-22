import { getDb } from "../db/connection.js";
import { SHELF_ZONE_ORDER } from "../constants/shelfZones.js";
import { resolveProductImageUrl } from "../utils/productImagePath.js";
import {
  listAllProducts,
  productExists,
} from "./products.js";

export interface CreateProductInput {
  product_id?: string;
  product_name: string;
  shelf_zone: string;
  category?: string | null;
  unit?: string | null;
  price?: number;
  list_price?: number | null;
  is_on_sale?: boolean;
}

export function listShelfZones(): string[] {
  return [...SHELF_ZONE_ORDER];
}

export function generateNextProductId(): string {
  const row = getDb()
    .prepare(
      `SELECT product_id FROM products
       WHERE product_id GLOB 'P[0-9]*'
       ORDER BY CAST(substr(product_id, 2) AS INTEGER) DESC
       LIMIT 1`
    )
    .get() as { product_id: string } | undefined;

  if (!row) {
    return "P001";
  }

  const num = Number.parseInt(row.product_id.slice(1), 10);
  return `P${String(Number.isFinite(num) ? num + 1 : 1).padStart(3, "0")}`;
}

export function getProductRecipeUsage(productId: string): { recipe_id: string; recipe_name: string }[] {
  return getDb()
    .prepare(
      `SELECT r.recipe_id, r.recipe_name
       FROM recipe_ingredients ri
       JOIN recipes r ON r.recipe_id = ri.recipe_id
       WHERE ri.product_id = ?
       ORDER BY r.recipe_id`
    )
    .all(productId) as { recipe_id: string; recipe_name: string }[];
}

export function createProduct(input: CreateProductInput) {
  const product_id = input.product_id?.trim() || generateNextProductId();

  if (productExists(product_id)) {
    throw new Error(`商品 ID ${product_id} 已存在`);
  }

  if (!input.product_name.trim()) {
    throw new Error("product_name 不能为空");
  }

  if (!input.shelf_zone.trim()) {
    throw new Error("shelf_zone 不能为空");
  }

  getDb()
    .prepare(
      `INSERT INTO products (
         product_id, product_name, category, shelf_zone, unit,
         is_on_sale, price, list_price, image_url
       ) VALUES (
         @product_id, @product_name, @category, @shelf_zone, @unit,
         @is_on_sale, @price, @list_price, @image_url
       )`
    )
    .run({
      product_id,
      product_name: input.product_name.trim(),
      category: input.category ?? null,
      shelf_zone: input.shelf_zone.trim(),
      unit: input.unit ?? null,
      is_on_sale: input.is_on_sale ? 1 : 0,
      price: input.price ?? 0,
      list_price: input.list_price ?? null,
      image_url: resolveProductImageUrl(product_id),
    });

  const created = listAllProducts().find((item) => item.product_id === product_id);
  if (!created) {
    throw new Error("创建商品失败");
  }
  return created;
}

export function deleteProduct(productId: string): { ok: true } {
  const usage = getProductRecipeUsage(productId);
  if (usage.length > 0) {
    const names = usage.map((item) => `${item.recipe_name}(${item.recipe_id})`).join("、");
    throw new Error(`该商品被 ${usage.length} 道菜谱引用，无法删除：${names}`);
  }

  const result = getDb()
    .prepare(`DELETE FROM products WHERE product_id = ?`)
    .run(productId);

  if (result.changes === 0) {
    throw new Error(`商品 ${productId} 不存在`);
  }

  return { ok: true };
}
