import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getProductById, productExists } from "./products.js";
import { getPilotStoreId, type PriceEvent } from "./priceEvents.js";
import { createPriceWatchNotification } from "./complaintNotifications.js";
import { refreshMemberHabitTags } from "./memberHabitTags.js";

export type WatchType = "price_lte" | "price_gte" | "on_sale_enter";
export type WatchStatus = "active" | "triggered" | "expired" | "cancelled";

export interface PriceWatch {
  watch_id: string;
  user_id: string;
  chat_session_id: string | null;
  store_id: string;
  product_id: string;
  product_name: string;
  watch_type: WatchType;
  target_price: number | null;
  drop_pct: number | null;
  baseline_price: number;
  status: WatchStatus;
  triggered_at: string | null;
  triggered_price: number | null;
  trigger_event_id: string | null;
  expires_at: string;
  notify_count: number;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  current_price?: number;
}

const MAX_ACTIVE_WATCHES = 20;
const DEFAULT_EXPIRE_DAYS = 30;

function nowIso(): string {
  return new Date().toISOString();
}

function generateWatchId(): string {
  return `PW${Date.now().toString(36).toUpperCase()}${randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

function mapWatch(row: Record<string, unknown>): PriceWatch {
  return {
    watch_id: row.watch_id as string,
    user_id: row.user_id as string,
    chat_session_id: (row.chat_session_id as string | null) ?? null,
    store_id: row.store_id as string,
    product_id: row.product_id as string,
    product_name: row.product_name as string,
    watch_type: row.watch_type as WatchType,
    target_price: row.target_price as number | null,
    drop_pct: row.drop_pct as number | null,
    baseline_price: row.baseline_price as number,
    status: row.status as WatchStatus,
    triggered_at: (row.triggered_at as string | null) ?? null,
    triggered_price: (row.triggered_price as number | null) ?? null,
    trigger_event_id: (row.trigger_event_id as string | null) ?? null,
    expires_at: row.expires_at as string,
    notify_count: row.notify_count as number,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    cancelled_at: (row.cancelled_at as string | null) ?? null,
  };
}

function attachCurrentPrice(watch: PriceWatch): PriceWatch {
  const product = getProductById(watch.product_id);
  return { ...watch, current_price: product?.price ?? watch.baseline_price };
}

export function isWatchType(value: string): value is WatchType {
  return value === "price_lte" || value === "price_gte" || value === "on_sale_enter";
}

function countActiveWatches(userId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM price_watches
       WHERE user_id = ? AND status = 'active'`
    )
    .get(userId) as { n: number };
  return row.n;
}

function findDuplicateActiveWatch(input: {
  user_id: string;
  product_id: string;
  watch_type: WatchType;
  target_price: number | null;
}): boolean {
  const row = getDb()
    .prepare(
      `SELECT watch_id FROM price_watches
       WHERE user_id = ? AND product_id = ? AND watch_type = ?
         AND status = 'active'
         AND (target_price IS ? OR target_price = ?)`
    )
    .get(
      input.user_id,
      input.product_id,
      input.watch_type,
      input.target_price,
      input.target_price
    );
  return Boolean(row);
}

export function createPriceWatch(input: {
  user_id: string;
  product_id: string;
  watch_type: WatchType;
  target_price?: number | null;
  store_id?: string;
  chat_session_id?: string | null;
  expires_in_days?: number;
}): PriceWatch {
  if (!productExists(input.product_id)) {
    throw new Error(`商品 ${input.product_id} 不存在`);
  }

  if (countActiveWatches(input.user_id) >= MAX_ACTIVE_WATCHES) {
    throw new Error(`最多同时监控 ${MAX_ACTIVE_WATCHES} 个商品`);
  }

  const product = getProductById(input.product_id)!;
  const target_price =
    input.target_price != null && Number.isFinite(input.target_price)
      ? Math.round(input.target_price * 100) / 100
      : null;

  if (input.watch_type === "price_lte" || input.watch_type === "price_gte") {
    if (target_price == null || target_price < 0) {
      throw new Error("请提供有效的 target_price");
    }
  }

  if (
    findDuplicateActiveWatch({
      user_id: input.user_id,
      product_id: input.product_id,
      watch_type: input.watch_type,
      target_price: input.watch_type === "on_sale_enter" ? null : target_price,
    })
  ) {
    throw new Error("已有相同的监控规则");
  }

  const watch_id = generateWatchId();
  const created_at = nowIso();
  const days = input.expires_in_days ?? DEFAULT_EXPIRE_DAYS;
  const expires_at = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  getDb()
    .prepare(
      `INSERT INTO price_watches (
         watch_id, user_id, chat_session_id, store_id, product_id, product_name,
         watch_type, target_price, drop_pct, baseline_price, status,
         expires_at, notify_count, created_at, updated_at
       ) VALUES (
         @watch_id, @user_id, @chat_session_id, @store_id, @product_id, @product_name,
         @watch_type, @target_price, NULL, @baseline_price, 'active',
         @expires_at, 0, @created_at, @updated_at
       )`
    )
    .run({
      watch_id,
      user_id: input.user_id,
      chat_session_id: input.chat_session_id ?? null,
      store_id: input.store_id ?? getPilotStoreId(),
      product_id: input.product_id,
      product_name: product.product_name,
      watch_type: input.watch_type,
      target_price: input.watch_type === "on_sale_enter" ? null : target_price,
      baseline_price: product.price,
      expires_at,
      created_at,
      updated_at: created_at,
    });

  refreshMemberHabitTags(input.user_id);
  return attachCurrentPrice(mapWatch(getWatchRow(watch_id)!));
}

function getWatchRow(watchId: string): Record<string, unknown> | undefined {
  return getDb()
    .prepare(`SELECT * FROM price_watches WHERE watch_id = ?`)
    .get(watchId) as Record<string, unknown> | undefined;
}

export function getPriceWatch(watchId: string, userId?: string): PriceWatch | null {
  const row = getWatchRow(watchId);
  if (!row) {
    return null;
  }
  if (userId && row.user_id !== userId) {
    return null;
  }
  return attachCurrentPrice(mapWatch(row));
}

export function listPriceWatches(
  userId: string,
  status?: WatchStatus
): PriceWatch[] {
  let sql = `SELECT * FROM price_watches WHERE user_id = ?`;
  const params: (string | WatchStatus)[] = [userId];
  if (status) {
    sql += ` AND status = ?`;
    params.push(status);
  }
  sql += ` ORDER BY created_at DESC LIMIT 50`;

  const rows = getDb().prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((row) => attachCurrentPrice(mapWatch(row)));
}

export function cancelPriceWatch(watchId: string, userId: string): PriceWatch {
  const watch = getPriceWatch(watchId, userId);
  if (!watch) {
    throw new Error("监控不存在");
  }
  if (watch.status !== "active") {
    throw new Error("当前状态不可取消");
  }

  const cancelled_at = nowIso();
  getDb()
    .prepare(
      `UPDATE price_watches
       SET status = 'cancelled', cancelled_at = ?, updated_at = ?
       WHERE watch_id = ?`
    )
    .run(cancelled_at, cancelled_at, watchId);

  return getPriceWatch(watchId, userId)!;
}

function matchesWatch(watch: PriceWatch, event: PriceEvent): boolean {
  if (watch.watch_type === "price_lte" && watch.target_price != null) {
    return event.new_price <= watch.target_price && event.old_price > watch.target_price;
  }
  if (watch.watch_type === "price_gte" && watch.target_price != null) {
    return event.new_price >= watch.target_price && event.old_price < watch.target_price;
  }
  if (watch.watch_type === "on_sale_enter") {
    return event.old_is_on_sale === 0 && event.new_is_on_sale === 1;
  }
  return false;
}

function triggerWatch(watch: PriceWatch, event: PriceEvent): void {
  const triggered_at = nowIso();

  getDb()
    .prepare(
      `UPDATE price_watches
       SET status = 'triggered', triggered_at = ?, triggered_price = ?,
           trigger_event_id = ?, notify_count = 1, updated_at = ?
       WHERE watch_id = ? AND notify_count = 0`
    )
    .run(triggered_at, event.new_price, event.event_id, triggered_at, watch.watch_id);

  getDb()
    .prepare(
      `INSERT INTO price_watch_triggers (
         trigger_id, watch_id, user_id, event_id, notified_at, channel
       ) VALUES (?, ?, ?, ?, ?, 'in_app')`
    )
    .run(
      randomUUID().replace(/-/g, "").slice(0, 16),
      watch.watch_id,
      watch.user_id,
      event.event_id,
      triggered_at
    );

  createPriceWatchNotification({
    userId: watch.user_id,
    watchId: watch.watch_id,
    productId: watch.product_id,
    productName: watch.product_name,
    watchType: watch.watch_type,
    targetPrice: watch.target_price,
    triggeredPrice: event.new_price,
  });
}

export function evaluateWatchesForProduct(event: PriceEvent): number {
  if (event.silent) {
    return 0;
  }

  const rows = getDb()
    .prepare(
      `SELECT * FROM price_watches
       WHERE product_id = ? AND store_id = ? AND status = 'active'
         AND expires_at > datetime('now')`
    )
    .all(event.product_id, event.store_id) as Record<string, unknown>[];

  let triggered = 0;
  for (const row of rows) {
    const watch = mapWatch(row);
    if (watch.notify_count > 0) {
      continue;
    }
    if (matchesWatch(watch, event)) {
      triggerWatch(watch, event);
      triggered += 1;
    }
  }
  return triggered;
}

export function expireStaleWatches(): number {
  const now = nowIso();
  const result = getDb()
    .prepare(
      `UPDATE price_watches
       SET status = 'expired', updated_at = ?
       WHERE status = 'active' AND expires_at <= ?`
    )
    .run(now, now);
  return result.changes;
}

export function getPriceWatchAdminStats(): {
  active_watches: number;
  triggered_today: number;
  top_products: { product_id: string; product_name: string; count: number }[];
} {
  const db = getDb();
  const active_watches = (
    db.prepare(`SELECT COUNT(*) AS n FROM price_watches WHERE status = 'active'`).get() as {
      n: number;
    }
  ).n;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const triggered_today = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM price_watches WHERE status = 'triggered' AND triggered_at >= ?`
      )
      .get(since) as { n: number }
  ).n;

  const top_products = db
    .prepare(
      `SELECT product_id, product_name, COUNT(*) AS count
       FROM price_watches WHERE status = 'active'
       GROUP BY product_id ORDER BY count DESC LIMIT 5`
    )
    .all() as { product_id: string; product_name: string; count: number }[];

  return { active_watches, triggered_today, top_products };
}
