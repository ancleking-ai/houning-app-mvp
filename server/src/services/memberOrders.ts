import { getDb } from "../db/connection.js";
import type { DeliveryOrder } from "./deliveryOrders.js";
import { getDeliveryOrder } from "./deliveryOrders.js";
import {
  getClosingNoteForSource,
  parseHouningClosingNoteJson,
} from "./closingNoteStore.js";
import type { HouningClosingNote } from "./postPurchaseClosingNote.js";

export type MemberOrderChannel = "online_delivery" | "store_pos";

export interface MemberOrderSummary {
  ref_id: string;
  channel: MemberOrderChannel;
  purchased_at: string;
  total_amount: number;
  product_count: number;
  has_closing_note: boolean;
  closing_note_preview: string | null;
}

export interface MemberPosOrderDetail {
  ref_id: string;
  channel: "store_pos";
  purchased_at: string;
  total_amount: number;
  product_ids: string[];
  product_names: string[];
  receipt_no: string | null;
  houning_closing_note: HouningClosingNote | null;
}

export interface MemberDeliveryOrderDetail extends DeliveryOrder {
  channel: "online_delivery";
}

function previewNote(note: HouningClosingNote | null): string | null {
  if (!note?.full_text) {
    return null;
  }
  const text = note.full_text.trim();
  if (text.length <= 48) {
    return text;
  }
  return `${text.slice(0, 48)}…`;
}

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

function parseProductNames(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((name): name is string => typeof name === "string");
    }
  } catch {
    // ignore
  }
  return [];
}

export function listMemberOrders(userId: string, limit = 20): MemberOrderSummary[] {
  const capped = Math.min(Math.max(limit, 1), 50);

  const deliveryRows = getDb()
    .prepare(
      `SELECT order_id, paid_at, created_at, total_amount, product_ids, houning_closing_note_json
       FROM delivery_orders
       WHERE user_id = ? AND status IN ('paid', 'delivering', 'delivered')
       ORDER BY COALESCE(paid_at, created_at) DESC
       LIMIT ?`
    )
    .all(userId, capped) as {
    order_id: string;
    paid_at: string | null;
    created_at: string;
    total_amount: number;
    product_ids: string;
    houning_closing_note_json: string | null;
  }[];

  const posRows = getDb()
    .prepare(
      `SELECT purchase_id, purchased_at, total_amount, product_ids, post_purchase_json
       FROM pos_purchases
       WHERE user_id = ?
       ORDER BY purchased_at DESC
       LIMIT ?`
    )
    .all(userId, capped) as {
    purchase_id: string;
    purchased_at: string;
    total_amount: number;
    product_ids: string;
    post_purchase_json: string | null;
  }[];

  const items: MemberOrderSummary[] = [];

  for (const row of deliveryRows) {
    const note = parseHouningClosingNoteJson(row.houning_closing_note_json);
    const productIds = parseProductIds(row.product_ids);
    items.push({
      ref_id: row.order_id,
      channel: "online_delivery",
      purchased_at: row.paid_at ?? row.created_at,
      total_amount: row.total_amount,
      product_count: productIds.length,
      has_closing_note: Boolean(note),
      closing_note_preview: previewNote(note),
    });
  }

  for (const row of posRows) {
    let note: HouningClosingNote | null = null;
    if (row.post_purchase_json) {
      try {
        const postPurchase = JSON.parse(row.post_purchase_json) as {
          houning_closing_note?: HouningClosingNote;
        };
        note = postPurchase.houning_closing_note
          ? parseHouningClosingNoteJson(JSON.stringify(postPurchase.houning_closing_note))
          : null;
      } catch {
        note = null;
      }
    }
    const productIds = parseProductIds(row.product_ids);
    items.push({
      ref_id: row.purchase_id,
      channel: "store_pos",
      purchased_at: row.purchased_at,
      total_amount: row.total_amount,
      product_count: productIds.length,
      has_closing_note: Boolean(note),
      closing_note_preview: previewNote(note),
    });
  }

  return items
    .sort((a, b) => b.purchased_at.localeCompare(a.purchased_at))
    .slice(0, capped);
}

export function getMemberDeliveryOrder(
  userId: string,
  orderId: string
): MemberDeliveryOrderDetail | null {
  const order = getDeliveryOrder(orderId);
  if (!order || order.user_id !== userId) {
    return null;
  }
  return { ...order, channel: "online_delivery" };
}

export function getMemberPosOrder(
  userId: string,
  purchaseId: string
): MemberPosOrderDetail | null {
  const row = getDb()
    .prepare(
      `SELECT purchase_id, user_id, purchased_at, total_amount, product_ids, product_names, receipt_no
       FROM pos_purchases WHERE purchase_id = ?`
    )
    .get(purchaseId) as
    | {
        purchase_id: string;
        user_id: string;
        purchased_at: string;
        total_amount: number;
        product_ids: string;
        product_names: string;
        receipt_no: string | null;
      }
    | undefined;

  if (!row || row.user_id !== userId) {
    return null;
  }

  return {
    ref_id: row.purchase_id,
    channel: "store_pos",
    purchased_at: row.purchased_at,
    total_amount: row.total_amount,
    product_ids: parseProductIds(row.product_ids),
    product_names: parseProductNames(row.product_names),
    receipt_no: row.receipt_no,
    houning_closing_note: getClosingNoteForSource({
      source_type: "pos_purchase",
      source_ref: row.purchase_id,
    }),
  };
}
