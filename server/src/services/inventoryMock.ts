import { getDb } from "../db/connection.js";
import { invalidateRecipeFeatureCache } from "./recommendation/recipeFeatures.js";
import { listOnSaleProducts, updateProduct, type Product } from "./products.js";
import {
  getPilotStoreId,
  getProductPriceSnapshot,
  recordPriceEventAndEvaluate,
  shouldRecordPriceEvent,
} from "./priceEvents.js";

const META_LAST_SYNC = "inventory_last_sync_at";
const META_SYNC_COUNT = "inventory_sync_count";
const META_LAST_PRICE_DROP = "inventory_last_price_drop_at";

export interface InventorySyncResult {
  source: "mock_pos";
  synced_at: string;
  on_sale_count: number;
  on_sale_product_ids: string[];
  on_sale_products: Product[];
  price_events_recorded?: number;
  mock_price_drops?: number;
}

export interface InventoryStatus extends InventorySyncResult {
  sync_interval_ms: number;
  next_sync_at: string | null;
}

interface ProductCandidate {
  product_id: string;
  category: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function getMeta(key: string): string | null {
  const row = getDb()
    .prepare(`SELECT meta_value FROM app_meta WHERE meta_key = ?`)
    .get(key) as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function setMeta(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_meta (meta_key, meta_value) VALUES (?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`
    )
    .run(key, value);
}

export function getSyncIntervalMs(): number {
  const fromEnv = Number(process.env.INVENTORY_SYNC_INTERVAL_MS);
  if (Number.isFinite(fromEnv) && fromEnv >= 60_000) {
    return fromEnv;
  }
  return 60 * 60 * 1000;
}

function categoryWeight(category: string | null): number {
  if (!category) {
    return 1;
  }
  if (category.includes("蔬菜") || category.includes("肉类") || category.includes("水产")) {
    return 3;
  }
  if (category.includes("蛋类") || category.includes("豆制品")) {
    return 2;
  }
  if (category.includes("调味") || category.includes("香料")) {
    return 0.2;
  }
  return 1;
}

function pickOnSaleIds(candidates: ProductCandidate[]): string[] {
  const saleCount = 5 + Math.floor(Math.random() * 3);

  const weighted = candidates
    .map((product) => ({
      product_id: product.product_id,
      weight: categoryWeight(product.category) * (0.5 + Math.random()),
    }))
    .sort((a, b) => b.weight - a.weight);

  const selected = new Set<string>();
  for (const item of weighted) {
    if (selected.size >= saleCount) {
      break;
    }
    selected.add(item.product_id);
  }

  return [...selected];
}

function recordOnSaleChangeEvents(
  beforeSnapshots: Map<string, { price: number; is_on_sale: 0 | 1 }>,
  selectedIds: string[]
): number {
  const selected = new Set(selectedIds);
  let recorded = 0;
  const storeId = getPilotStoreId();

  for (const [productId, before] of beforeSnapshots) {
    const nextOnSale = selected.has(productId) ? 1 : 0;
    if (before.is_on_sale === nextOnSale) {
      continue;
    }

    const after = { price: before.price, is_on_sale: nextOnSale as 0 | 1 };
    if (shouldRecordPriceEvent(before, after)) {
      recordPriceEventAndEvaluate({
        product_id: productId,
        store_id: storeId,
        source: "pos_sync",
        old_price: before.price,
        new_price: after.price,
        old_is_on_sale: before.is_on_sale,
        new_is_on_sale: after.is_on_sale,
        silent: false,
        actor: "inventory_mock",
        metadata: { reason: "on_sale_rotation" },
      });
      recorded += 1;
    }
  }

  return recorded;
}

export function applyMockPriceDrops(maxDrops = 2): number {
  const db = getDb();
  const candidates = db
    .prepare(
      `SELECT product_id, price FROM products
       WHERE price > 1
       ORDER BY RANDOM() LIMIT ?`
    )
    .all(maxDrops + 2) as { product_id: string; price: number }[];

  let applied = 0;
  for (const product of candidates) {
    if (applied >= maxDrops) {
      break;
    }
    const dropPct = 0.05 + Math.random() * 0.1;
    const newPrice = roundMoney(product.price * (1 - dropPct));
    if (newPrice >= product.price || newPrice <= 0) {
      continue;
    }

    updateProduct(
      product.product_id,
      { price: newPrice },
      { source: "pos_sync", silent: false, actor: "inventory_mock" }
    );
    applied += 1;
  }

  if (applied > 0) {
    setMeta(META_LAST_PRICE_DROP, nowIso());
    console.log(`[inventory-mock] applied ${applied} mock price drop(s)`);
  }

  return applied;
}

export function syncMockInventory(): InventorySyncResult {
  const db = getDb();
  const candidates = db
    .prepare(`SELECT product_id, category FROM products ORDER BY product_id`)
    .all() as ProductCandidate[];

  const selectedIds = pickOnSaleIds(candidates);
  const synced_at = nowIso();

  const beforeSnapshots = new Map<string, { price: number; is_on_sale: 0 | 1 }>();
  for (const candidate of candidates) {
    const snap = getProductPriceSnapshot(candidate.product_id);
    if (snap) {
      beforeSnapshots.set(candidate.product_id, snap);
    }
  }

  const apply = db.transaction((ids: string[]) => {
    db.prepare(`UPDATE products SET is_on_sale = 0`).run();
    const mark = db.prepare(`UPDATE products SET is_on_sale = 1 WHERE product_id = ?`);
    for (const id of ids) {
      mark.run(id);
    }
  });

  apply(selectedIds);
  const price_events_recorded = recordOnSaleChangeEvents(beforeSnapshots, selectedIds);
  const mock_price_drops = applyMockPriceDrops();

  const syncCount = Number(getMeta(META_SYNC_COUNT) ?? "0") + 1;
  setMeta(META_LAST_SYNC, synced_at);
  setMeta(META_SYNC_COUNT, String(syncCount));

  invalidateRecipeFeatureCache();

  const on_sale_products = listOnSaleProducts();

  console.log(
    `[inventory-mock] synced ${on_sale_products.length} sale items at ${synced_at}, events=${price_events_recorded}, drops=${mock_price_drops}`
  );

  return {
    source: "mock_pos",
    synced_at,
    on_sale_count: on_sale_products.length,
    on_sale_product_ids: selectedIds,
    on_sale_products,
    price_events_recorded,
    mock_price_drops,
  };
}

export function getInventoryStatus(): InventoryStatus {
  const interval = getSyncIntervalMs();
  const lastSync = getMeta(META_LAST_SYNC);
  let next_sync_at: string | null = null;

  if (lastSync) {
    next_sync_at = new Date(new Date(lastSync).getTime() + interval).toISOString();
  }

  const on_sale_products = listOnSaleProducts();

  return {
    source: "mock_pos",
    synced_at: lastSync ?? "",
    on_sale_count: on_sale_products.length,
    on_sale_product_ids: on_sale_products.map((p) => p.product_id),
    on_sale_products,
    sync_interval_ms: interval,
    next_sync_at,
  };
}

export function startInventorySyncScheduler(): void {
  const interval = getSyncIntervalMs();

  try {
    syncMockInventory();
  } catch (err) {
    console.warn("[inventory-mock] initial sync skipped:", err);
  }

  setInterval(() => {
    try {
      syncMockInventory();
    } catch (err) {
      console.error("[inventory-mock] scheduled sync failed:", err);
    }
  }, interval);

  console.log(
    `[inventory-mock] scheduler started, interval ${Math.round(interval / 60000)} min`
  );
}
