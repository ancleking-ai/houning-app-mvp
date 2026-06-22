import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { fileURLToPath } from "node:url";
import { getProductImageUrl as getProductSvgUrl } from "../constants/productImages.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** 与 client/public/products 对应，开发/生产静态资源均从此目录读取 */
export const PUBLIC_PRODUCTS_DIR = path.resolve(
  __dirname,
  "../../../client/public/products"
);

const LOCAL_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".webp", ".png"] as const;

export function isRemoteProductImageUrl(url: string | null | undefined): boolean {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

/** 优先使用 SVG 插画；public/products 下的 jpg 为早期 Picsum 演示图，与商品不符 */
export function resolveProductImageUrl(productId: string): string {
  return getProductSvgUrl(productId);
}

export function listLocalProductImageFiles(): string[] {
  if (!fs.existsSync(PUBLIC_PRODUCTS_DIR)) {
    return [];
  }
  return fs
    .readdirSync(PUBLIC_PRODUCTS_DIR)
    .filter((name) =>
      LOCAL_IMAGE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext))
    )
    .sort();
}

export function syncProductImageUrlsInDb(
  db: Database.Database,
  productIds: string[]
): number {
  const select = db.prepare(`SELECT image_url FROM products WHERE product_id = ?`);
  const update = db.prepare(
    `UPDATE products SET image_url = @image_url WHERE product_id = @product_id`
  );

  let changed = 0;
  for (const productId of productIds) {
    const row = select.get(productId) as { image_url: string | null } | undefined;
    if (!row) {
      continue;
    }
    const resolved = resolveProductImageUrl(productId);
    if (resolved !== row.image_url) {
      update.run({ product_id: productId, image_url: resolved });
      changed += 1;
    }
  }
  return changed;
}
