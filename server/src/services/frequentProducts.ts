import { getDb } from "../db/connection.js";
import {
  ELDER_FREQUENT_LIMIT,
  ELDER_HISTORY_LOOKBACK_DAYS,
} from "../constants/elderMode.js";
import { getProductById } from "./products.js";
import { getElderModeConfig, listElderFrequentPins } from "./elderModeConfig.js";
import { filterProductsByElderPolicy } from "./caregiverPurchasePolicy.js";

export type FrequentProductSource = "history" | "store_recommended" | "pinned";

export interface FrequentProduct {
  product_id: string;
  product_name: string;
  unit_price: number;
  image_url: string | null;
  purchase_count: number;
  is_pinned: boolean;
  source: FrequentProductSource;
}

export type FrequentProductsSummary = "history" | "store_recommended" | "mixed";

function parseProductIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === "string");
    }
  } catch {
    // ignore
  }
  return [];
}

function isExcludedCategory(
  category: string | null | undefined,
  excluded: string[]
): boolean {
  if (!category) {
    return false;
  }
  return excluded.some(
    (blocked) => category === blocked || category.includes(blocked)
  );
}

function aggregateHistoricalCounts(userId: string, sinceIso: string): Map<string, number> {
  const counts = new Map<string, number>();

  const deliveryRows = getDb()
    .prepare(
      `SELECT product_ids FROM delivery_orders
       WHERE user_id = ?
         AND status IN ('paid', 'delivering', 'delivered')
         AND COALESCE(paid_at, created_at) >= ?`
    )
    .all(userId, sinceIso) as { product_ids: string }[];

  for (const row of deliveryRows) {
    for (const productId of parseProductIds(row.product_ids)) {
      counts.set(productId, (counts.get(productId) ?? 0) + 1);
    }
  }

  const posRows = getDb()
    .prepare(
      `SELECT product_ids FROM pos_purchases
       WHERE user_id = ? AND purchased_at >= ?`
    )
    .all(userId, sinceIso) as { product_ids: string }[];

  for (const row of posRows) {
    for (const productId of parseProductIds(row.product_ids)) {
      counts.set(productId, (counts.get(productId) ?? 0) + 1);
    }
  }

  return counts;
}

function buildFrequentProduct(
  productId: string,
  input: {
    purchase_count: number;
    is_pinned: boolean;
    source: FrequentProductSource;
    excluded: string[];
  }
): FrequentProduct | null {
  const product = getProductById(productId);
  if (!product) {
    return null;
  }
  if (isExcludedCategory(product.category, input.excluded)) {
    return null;
  }

  return {
    product_id: product.product_id,
    product_name: product.product_name,
    unit_price: product.price,
    image_url: product.image_url,
    purchase_count: input.purchase_count,
    is_pinned: input.is_pinned,
    source: input.source,
  };
}

export function listFrequentProductsForUser(userId: string): {
  products: FrequentProduct[];
  source_summary: FrequentProductsSummary;
} {
  const config = getElderModeConfig();
  const excluded = config.excluded_categories;
  const pinRows = listElderFrequentPins();

  const since = new Date();
  since.setDate(since.getDate() - ELDER_HISTORY_LOOKBACK_DAYS);
  const historicalCounts = aggregateHistoricalCounts(userId, since.toISOString());

  const orderedIds: string[] = [];
  const meta = new Map<
    string,
    { purchase_count: number; is_pinned: boolean; source: FrequentProductSource }
  >();

  if (historicalCounts.size === 0) {
    for (const pin of pinRows) {
      orderedIds.push(pin.product_id);
      meta.set(pin.product_id, {
        purchase_count: 0,
        is_pinned: true,
        source: "store_recommended",
      });
    }
  } else {
    for (const pin of pinRows) {
      orderedIds.push(pin.product_id);
      meta.set(pin.product_id, {
        purchase_count: historicalCounts.get(pin.product_id) ?? 0,
        is_pinned: true,
        source: "pinned",
      });
    }

    const historySorted = [...historicalCounts.entries()].sort((a, b) => {
      if (b[1] !== a[1]) {
        return b[1] - a[1];
      }
      return a[0].localeCompare(b[0]);
    });

    for (const [productId, count] of historySorted) {
      if (meta.has(productId)) {
        continue;
      }
      orderedIds.push(productId);
      meta.set(productId, {
        purchase_count: count,
        is_pinned: false,
        source: "history",
      });
    }
  }

  const products: FrequentProduct[] = [];
  for (const productId of orderedIds) {
    const itemMeta = meta.get(productId);
    if (!itemMeta) {
      continue;
    }
    const item = buildFrequentProduct(productId, {
      ...itemMeta,
      excluded,
    });
    if (item) {
      products.push(item);
    }
    if (products.length >= ELDER_FREQUENT_LIMIT * 3) {
      break;
    }
  }

  const filtered = filterProductsByElderPolicy(userId, products).slice(
    0,
    ELDER_FREQUENT_LIMIT
  );

  let source_summary: FrequentProductsSummary = "store_recommended";
  if (historicalCounts.size > 0) {
    const hasHistory = filtered.some((item) => item.source === "history");
    const hasPinned = filtered.some(
      (item) => item.source === "pinned" || item.source === "store_recommended"
    );
    source_summary = hasHistory && hasPinned ? "mixed" : "history";
  }

  return { products: filtered, source_summary };
}
