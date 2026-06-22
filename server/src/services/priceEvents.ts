import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { productExists } from "./products.js";
import { evaluateWatchesForProduct } from "./priceWatches.js";

export type PriceEventSource =
  | "pos_sync"
  | "admin_patch"
  | "admin_import"
  | "seed";

export interface PriceEvent {
  event_id: string;
  product_id: string;
  store_id: string;
  source: PriceEventSource;
  old_price: number;
  new_price: number;
  old_is_on_sale: 0 | 1;
  new_is_on_sale: 0 | 1;
  price_delta: number;
  silent: boolean;
  actor: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ProductPriceSnapshot {
  price: number;
  is_on_sale: 0 | 1;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function getPilotStoreId(): string {
  return process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001";
}

export function getProductPriceSnapshot(
  productId: string
): ProductPriceSnapshot | null {
  if (!productExists(productId)) {
    return null;
  }

  const row = getDb()
    .prepare(`SELECT price, is_on_sale FROM products WHERE product_id = ?`)
    .get(productId) as { price: number; is_on_sale: number } | undefined;

  if (!row) {
    return null;
  }

  return {
    price: row.price ?? 0,
    is_on_sale: row.is_on_sale ? 1 : 0,
  };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function mapRow(row: {
  event_id: string;
  product_id: string;
  store_id: string;
  source: string;
  old_price: number;
  new_price: number;
  old_is_on_sale: number;
  new_is_on_sale: number;
  price_delta: number;
  silent: number;
  actor: string | null;
  metadata: string;
  created_at: string;
}): PriceEvent {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(row.metadata) as Record<string, unknown>;
  } catch {
    metadata = {};
  }

  return {
    event_id: row.event_id,
    product_id: row.product_id,
    store_id: row.store_id,
    source: row.source as PriceEventSource,
    old_price: row.old_price,
    new_price: row.new_price,
    old_is_on_sale: row.old_is_on_sale ? 1 : 0,
    new_is_on_sale: row.new_is_on_sale ? 1 : 0,
    price_delta: row.price_delta,
    silent: row.silent === 1,
    actor: row.actor,
    metadata,
    created_at: row.created_at,
  };
}

export function shouldRecordPriceEvent(
  before: ProductPriceSnapshot,
  after: ProductPriceSnapshot
): boolean {
  return (
    before.price !== after.price || before.is_on_sale !== after.is_on_sale
  );
}

export function recordPriceEvent(input: {
  product_id: string;
  store_id?: string;
  source: PriceEventSource;
  old_price: number;
  new_price: number;
  old_is_on_sale: 0 | 1;
  new_is_on_sale: 0 | 1;
  silent?: boolean;
  actor?: string | null;
  metadata?: Record<string, unknown>;
}): PriceEvent | null {
  if (
    input.old_price === input.new_price &&
    input.old_is_on_sale === input.new_is_on_sale
  ) {
    return null;
  }

  const event_id = `PE${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
  const created_at = nowIso();
  const price_delta = roundMoney(input.new_price - input.old_price);
  const metadata = JSON.stringify(input.metadata ?? {});

  getDb()
    .prepare(
      `INSERT INTO price_events (
         event_id, product_id, store_id, source,
         old_price, new_price, old_is_on_sale, new_is_on_sale,
         price_delta, silent, actor, metadata, created_at
       ) VALUES (
         @event_id, @product_id, @store_id, @source,
         @old_price, @new_price, @old_is_on_sale, @new_is_on_sale,
         @price_delta, @silent, @actor, @metadata, @created_at
       )`
    )
    .run({
      event_id,
      product_id: input.product_id,
      store_id: input.store_id ?? getPilotStoreId(),
      source: input.source,
      old_price: roundMoney(input.old_price),
      new_price: roundMoney(input.new_price),
      old_is_on_sale: input.old_is_on_sale,
      new_is_on_sale: input.new_is_on_sale,
      price_delta,
      silent: input.silent ? 1 : 0,
      actor: input.actor ?? null,
      metadata,
      created_at,
    });

  return mapRow(
    getDb()
      .prepare(`SELECT * FROM price_events WHERE event_id = ?`)
      .get(event_id) as Parameters<typeof mapRow>[0]
  );
}

export function recordPriceEventAndEvaluate(
  input: Parameters<typeof recordPriceEvent>[0]
): PriceEvent | null {
  const event = recordPriceEvent(input);
  if (event && !event.silent) {
    evaluateWatchesForProduct(event);
  }
  return event;
}

export function listPriceEvents(input?: {
  product_id?: string;
  store_id?: string;
  days?: number;
  limit?: number;
}): PriceEvent[] {
  const days = input?.days ?? 7;
  const limit = Math.min(input?.limit ?? 50, 200);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  let sql = `SELECT * FROM price_events WHERE created_at >= @since`;
  const params: Record<string, string | number> = { since, limit };

  if (input?.product_id) {
    sql += ` AND product_id = @product_id`;
    params.product_id = input.product_id;
  }
  if (input?.store_id) {
    sql += ` AND store_id = @store_id`;
    params.store_id = input.store_id;
  }

  sql += ` ORDER BY created_at DESC LIMIT @limit`;

  const rows = getDb().prepare(sql).all(params) as Parameters<typeof mapRow>[0][];
  return rows.map(mapRow);
}
