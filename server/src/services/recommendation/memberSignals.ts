import { getDb } from "../../db/connection.js";
import type { MemberSignals } from "./types.js";

const SIGNAL_LOOKBACK_DAYS = 90;
const IMPRESSION_LOOKBACK_HOURS = 48;

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function increment(map: Map<string, number>, key: string, amount = 1): void {
  map.set(key, (map.get(key) ?? 0) + amount);
}

function sinceIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

function sinceHoursIso(hours: number): string {
  const date = new Date();
  date.setHours(date.getHours() - hours);
  return date.toISOString();
}

export function loadMemberSignals(userId?: string): MemberSignals {
  const empty: MemberSignals = {
    purchase_product_freq: new Map(),
    viewed_recipe_freq: new Map(),
    selected_recipe_ids: new Set(),
    recent_impression_recipe_ids: new Set(),
  };

  if (!userId?.trim()) {
    return empty;
  }

  const uid = userId.trim();
  const since = sinceIso(SIGNAL_LOOKBACK_DAYS);

  const purchaseRows = getDb()
    .prepare(
      `SELECT product_ids FROM pos_purchases
       WHERE user_id = ? AND datetime(purchased_at) >= datetime(?)`
    )
    .all(uid, since) as { product_ids: string }[];

  for (const row of purchaseRows) {
    for (const productId of parseJsonArray(row.product_ids)) {
      increment(empty.purchase_product_freq, productId);
    }
  }

  const cartRow = getDb()
    .prepare(`SELECT recipe_ids, product_ids FROM shopping_lists WHERE user_id = ?`)
    .get(uid) as { recipe_ids: string; product_ids: string } | undefined;

  if (cartRow) {
    for (const recipeId of parseJsonArray(cartRow.recipe_ids)) {
      empty.selected_recipe_ids.add(recipeId);
    }
    for (const productId of parseJsonArray(cartRow.product_ids)) {
      increment(empty.purchase_product_freq, productId, 0.5);
    }
  }

  const analyticsRows = getDb()
    .prepare(
      `SELECT event_name, properties FROM analytics_events
       WHERE user_id = ? AND datetime(created_at) >= datetime(?)
         AND event_name IN ('recipe_viewed', 'recipe_added_to_list', 'meal_plan_generated', 'meal_plan_applied_to_list')`
    )
    .all(uid, since) as { event_name: string; properties: string }[];

  for (const row of analyticsRows) {
    let props: Record<string, unknown> = {};
    try {
      props = JSON.parse(row.properties) as Record<string, unknown>;
    } catch {
      props = {};
    }
    const recipeId = props.recipe_id;
    if (typeof recipeId !== "string" || !recipeId) {
      continue;
    }
    if (row.event_name === "recipe_viewed") {
      increment(empty.viewed_recipe_freq, recipeId);
    }
    if (
      row.event_name === "recipe_added_to_list" ||
      row.event_name === "meal_plan_applied_to_list"
    ) {
      empty.selected_recipe_ids.add(recipeId);
    }
  }

  const impressionSince = sinceHoursIso(IMPRESSION_LOOKBACK_HOURS);
  try {
    const impressionRows = getDb()
      .prepare(
        `SELECT recipe_id FROM recommendation_impressions
         WHERE user_id = ? AND datetime(shown_at) >= datetime(?)`
      )
      .all(uid, impressionSince) as { recipe_id: string }[];

    for (const row of impressionRows) {
      empty.recent_impression_recipe_ids.add(row.recipe_id);
    }
  } catch {
    // Table may not exist before migration on first boot
  }

  return empty;
}

export function hashUserSeed(userId: string): number {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getTopPosProductIds(
  userId: string,
  limit = 5,
  lookbackDays = 30
): string[] {
  const since = sinceIso(lookbackDays);
  const rows = getDb()
    .prepare(
      `SELECT product_ids FROM pos_purchases
       WHERE user_id = ? AND datetime(purchased_at) >= datetime(?)
       ORDER BY datetime(purchased_at) DESC`
    )
    .all(userId, since) as { product_ids: string }[];

  const freq = new Map<string, number>();
  for (const row of rows) {
    for (const productId of parseJsonArray(row.product_ids)) {
      increment(freq, productId);
    }
  }

  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([productId]) => productId);
}
