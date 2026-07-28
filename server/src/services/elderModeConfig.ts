import { getDb } from "../db/connection.js";
import {
  ELDER_DEFAULT_ANOMALY_AMOUNT_YUAN,
  ELDER_DEFAULT_EXCLUDED_CATEGORIES,
  ELDER_DEFAULT_STORE_PHONE,
  ELDER_PAYMENT_SAFETY_HINT,
  ELDER_PILOT_STORE_ID,
} from "../constants/elderMode.js";

export interface ElderModeConfig {
  store_id: string;
  store_phone: string;
  excluded_categories: string[];
  anomaly_amount_yuan: number;
  payment_safety_hint: string;
  updated_at: string;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // ignore
  }
  return [];
}

function mapConfigRow(row: Record<string, unknown>): ElderModeConfig {
  const excluded = parseJsonArray(row.excluded_categories as string);
  return {
    store_id: String(row.store_id),
    store_phone: String(row.store_phone),
    excluded_categories:
      excluded.length > 0 ? excluded : [...ELDER_DEFAULT_EXCLUDED_CATEGORIES],
    anomaly_amount_yuan:
      typeof row.anomaly_amount_yuan === "number"
        ? row.anomaly_amount_yuan
        : ELDER_DEFAULT_ANOMALY_AMOUNT_YUAN,
    payment_safety_hint: ELDER_PAYMENT_SAFETY_HINT,
    updated_at: String(row.updated_at),
  };
}

export function getElderModeConfig(storeId = ELDER_PILOT_STORE_ID): ElderModeConfig {
  const row = getDb()
    .prepare(`SELECT * FROM elder_mode_config WHERE store_id = ?`)
    .get(storeId) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      store_id: storeId,
      store_phone: ELDER_DEFAULT_STORE_PHONE,
      excluded_categories: [...ELDER_DEFAULT_EXCLUDED_CATEGORIES],
      anomaly_amount_yuan: ELDER_DEFAULT_ANOMALY_AMOUNT_YUAN,
      payment_safety_hint: ELDER_PAYMENT_SAFETY_HINT,
      updated_at: new Date().toISOString(),
    };
  }

  return mapConfigRow(row);
}

export function listElderFrequentPinProductIds(storeId = ELDER_PILOT_STORE_ID): string[] {
  const rows = getDb()
    .prepare(
      `SELECT product_id FROM elder_frequent_pins
       WHERE store_id = ?
       ORDER BY sort_order ASC, product_id ASC`
    )
    .all(storeId) as { product_id: string }[];

  return rows.map((row) => row.product_id);
}

export interface ElderFrequentPinRow {
  product_id: string;
  sort_order: number;
  label: string | null;
}

export function listElderFrequentPins(storeId = ELDER_PILOT_STORE_ID): ElderFrequentPinRow[] {
  return getDb()
    .prepare(
      `SELECT product_id, sort_order, label
       FROM elder_frequent_pins
       WHERE store_id = ?
       ORDER BY sort_order ASC, product_id ASC`
    )
    .all(storeId) as ElderFrequentPinRow[];
}

export function replaceElderFrequentPins(
  storeId: string,
  productIds: string[]
): ElderFrequentPinRow[] {
  const db = getDb();
  const now = new Date().toISOString();

  const replace = db.transaction(() => {
    db.prepare(`DELETE FROM elder_frequent_pins WHERE store_id = ?`).run(storeId);
    const insert = db.prepare(
      `INSERT INTO elder_frequent_pins (store_id, product_id, sort_order, label, updated_at)
       VALUES (?, ?, ?, NULL, ?)`
    );
    productIds.forEach((productId, index) => {
      insert.run(storeId, productId, index, now);
    });
  });

  replace();
  return listElderFrequentPins(storeId);
}

export function upsertElderModeConfig(input: {
  store_id?: string;
  store_phone?: string;
  excluded_categories?: string[];
  anomaly_amount_yuan?: number;
}): ElderModeConfig {
  const storeId = input.store_id ?? ELDER_PILOT_STORE_ID;
  const current = getElderModeConfig(storeId);
  const now = new Date().toISOString();

  const next: ElderModeConfig = {
    store_id: storeId,
    store_phone: input.store_phone?.trim() || current.store_phone,
    excluded_categories: input.excluded_categories ?? current.excluded_categories,
    anomaly_amount_yuan:
      input.anomaly_amount_yuan ?? current.anomaly_amount_yuan,
    payment_safety_hint: ELDER_PAYMENT_SAFETY_HINT,
    updated_at: now,
  };

  getDb()
    .prepare(
      `INSERT INTO elder_mode_config (
         store_id, store_phone, excluded_categories, anomaly_amount_yuan, updated_at
       ) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(store_id) DO UPDATE SET
         store_phone = excluded.store_phone,
         excluded_categories = excluded.excluded_categories,
         anomaly_amount_yuan = excluded.anomaly_amount_yuan,
         updated_at = excluded.updated_at`
    )
    .run(
      next.store_id,
      next.store_phone,
      JSON.stringify(next.excluded_categories),
      next.anomaly_amount_yuan,
      next.updated_at
    );

  return next;
}
