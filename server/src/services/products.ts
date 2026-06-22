import { getDb } from "../db/connection.js";
import { compareShelfZones } from "../constants/shelfZones.js";
import { getBuyingCount } from "../utils/productSocial.js";
import { getGroupBuyOffer } from "../constants/groupBuyOffers.js";
import { matchesProductSearch } from "../utils/productSearch.js";
import {
  getProductPriceSnapshot,
  recordPriceEventAndEvaluate,
  type PriceEventSource,
} from "./priceEvents.js";

export interface Product {
  product_id: string;
  product_name: string;
  category: string | null;
  shelf_zone: string;
  unit: string | null;
  is_on_sale: number;
  price: number;
  list_price: number | null;
  image_url: string | null;
  buying_count: number;
  group_price: number | null;
  group_buy_target: number | null;
  group_buy_sold_count: number;
}

export interface ProductGroup {
  shelf_zone: string;
  products: Product[];
}

const PRODUCT_COLUMNS = `product_id, product_name, category, shelf_zone, unit, is_on_sale, price, list_price, image_url`;

function countGroupBuySold(productId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM group_buys WHERE product_id = ? AND status = 'success'`
    )
    .get(productId) as { n: number } | undefined;
  return row?.n ?? 0;
}

function mapProductRow(row: Omit<Product, "buying_count" | "group_price" | "group_buy_target" | "group_buy_sold_count">): Product {
  const offer = getGroupBuyOffer(row.product_id);
  const groupSold = offer ? countGroupBuySold(row.product_id) : 0;
  const buyingCount = getBuyingCount(row.product_id) + groupSold * 3;

  return {
    ...row,
    price: row.price ?? 0,
    list_price: row.list_price ?? null,
    image_url: row.image_url ?? null,
    buying_count: buyingCount,
    group_price: offer?.group_price ?? null,
    group_buy_target: offer?.target_size ?? null,
    group_buy_sold_count: groupSold,
  };
}

export function productExists(productId: string): boolean {
  const row = getDb()
    .prepare(`SELECT 1 FROM products WHERE product_id = ?`)
    .get(productId);
  return Boolean(row);
}

export function listOnSaleProducts(): Product[] {
  return (
    getDb()
      .prepare(
        `SELECT ${PRODUCT_COLUMNS}
       FROM products
       WHERE is_on_sale = 1
       ORDER BY shelf_zone, product_name`
      )
      .all() as Omit<Product, "buying_count">[]
  ).map(mapProductRow);
}

export function listAllProducts(): Product[] {
  return (
    getDb()
      .prepare(
        `SELECT ${PRODUCT_COLUMNS}
       FROM products
       ORDER BY shelf_zone, product_name`
      )
      .all() as Omit<Product, "buying_count">[]
  ).map(mapProductRow);
}

export function listProductsGrouped(): ProductGroup[] {
  const products = listAllProducts();
  return groupProductsByShelf(products);
}

function groupProductsByShelf(products: Product[]): ProductGroup[] {
  const byZone = new Map<string, Product[]>();

  for (const product of products) {
    const list = byZone.get(product.shelf_zone) ?? [];
    list.push(product);
    byZone.set(product.shelf_zone, list);
  }

  return [...byZone.entries()]
    .sort(([zoneA], [zoneB]) => compareShelfZones(zoneA, zoneB))
    .map(([shelf_zone, zoneProducts]) => ({ shelf_zone, products: zoneProducts }));
}

export function searchProducts(query: string): Product[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  return listAllProducts().filter((product) => matchesProductSearch(product, trimmed));
}

export function searchProductsGrouped(query: string): ProductGroup[] {
  return groupProductsByShelf(searchProducts(query));
}

export function validateProductIds(productIds: string[]): string | null {
  if (!Array.isArray(productIds)) {
    return "product_ids 必须是字符串数组";
  }
  const invalid = productIds.filter((id) => !productExists(id));
  if (invalid.length > 0) {
    return `以下 product_id 不存在: ${invalid.join(", ")}`;
  }
  return null;
}

export interface ProductPatch {
  product_name?: string;
  category?: string | null;
  shelf_zone?: string;
  price?: number;
  list_price?: number | null;
  is_on_sale?: boolean;
}

export interface UpdateProductOptions {
  source?: PriceEventSource;
  silent?: boolean;
  actor?: string | null;
}

export function getProductById(productId: string): Product | null {
  const row = getDb()
    .prepare(
      `SELECT ${PRODUCT_COLUMNS} FROM products WHERE product_id = ?`
    )
    .get(productId) as Omit<Product, "buying_count"> | undefined;

  return row ? mapProductRow(row) : null;
}

export function updateProduct(
  productId: string,
  patch: ProductPatch,
  options?: UpdateProductOptions
): Product | null {
  if (!productExists(productId)) {
    return null;
  }

  const before = getProductPriceSnapshot(productId);
  if (!before) {
    return null;
  }

  const updates: string[] = [];
  const params: Record<string, string | number | null> = { product_id: productId };

  if (patch.product_name !== undefined) {
    updates.push("product_name = @product_name");
    params.product_name = patch.product_name.trim();
  }
  if (patch.category !== undefined) {
    updates.push("category = @category");
    params.category = patch.category;
  }
  if (patch.shelf_zone !== undefined) {
    updates.push("shelf_zone = @shelf_zone");
    params.shelf_zone = patch.shelf_zone.trim();
  }
  if (patch.price !== undefined) {
    updates.push("price = @price");
    params.price = patch.price;
  }
  if (patch.list_price !== undefined) {
    updates.push("list_price = @list_price");
    params.list_price = patch.list_price;
  }
  if (patch.is_on_sale !== undefined) {
    updates.push("is_on_sale = @is_on_sale");
    params.is_on_sale = patch.is_on_sale ? 1 : 0;
  }

  if (updates.length === 0) {
    return listAllProducts().find((p) => p.product_id === productId) ?? null;
  }

  getDb()
    .prepare(`UPDATE products SET ${updates.join(", ")} WHERE product_id = @product_id`)
    .run(params);

  const after = getProductPriceSnapshot(productId);
  if (after && before) {
    recordPriceEventAndEvaluate({
      product_id: productId,
      source: options?.source ?? "admin_patch",
      old_price: before.price,
      new_price: after.price,
      old_is_on_sale: before.is_on_sale,
      new_is_on_sale: after.is_on_sale,
      silent: options?.silent ?? false,
      actor: options?.actor ?? null,
    });
  }

  return listAllProducts().find((p) => p.product_id === productId) ?? null;
}
