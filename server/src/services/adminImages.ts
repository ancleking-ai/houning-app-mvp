import { getDb } from "../db/connection.js";
import {
  saveEntityImage,
  type ImageEntity,
} from "../utils/entityImage.js";
import { listAllProducts } from "./products.js";
import { getRecipeById, recipeExists } from "./recipes.js";

export function uploadProductImage(
  productId: string,
  dataBase64: string,
  contentType: string
) {
  const row = getDb()
    .prepare(`SELECT product_id FROM products WHERE product_id = ?`)
    .get(productId);
  if (!row) {
    throw new Error(`商品 ${productId} 不存在`);
  }

  const imageUrl = saveEntityImage("product", productId, dataBase64, contentType);
  getDb()
    .prepare(`UPDATE products SET image_url = ? WHERE product_id = ?`)
    .run(imageUrl, productId);

  return listAllProducts().find((item) => item.product_id === productId)!;
}

export function uploadRecipeImage(
  recipeId: string,
  dataBase64: string,
  contentType: string
) {
  if (!recipeExists(recipeId)) {
    throw new Error(`菜谱 ${recipeId} 不存在`);
  }

  const imageUrl = saveEntityImage("recipe", recipeId, dataBase64, contentType);
  getDb()
    .prepare(`UPDATE recipes SET image_url = ? WHERE recipe_id = ?`)
    .run(imageUrl, recipeId);

  return getRecipeById(recipeId)!;
}

export function getImageUploadMeta(entity: ImageEntity) {
  return {
    entity,
    max_bytes: 2 * 1024 * 1024,
    allowed_types: ["image/jpeg", "image/png", "image/webp"],
  };
}
