import { getDb } from "../db/connection.js";
import type { HouningClosingNote } from "./postPurchaseClosingNote.js";
import {
  parseHouningClosingNoteJson,
  serializeHouningClosingNote,
  type ClosingNoteSourceType,
  type PersistedClosingNote,
} from "./closingNotePersistence.js";

export function saveDeliveryOrderClosingNote(
  orderId: string,
  note: HouningClosingNote
): void {
  getDb()
    .prepare(
      `UPDATE delivery_orders
       SET houning_closing_note_json = ?, updated_at = ?
       WHERE order_id = ?`
    )
    .run(serializeHouningClosingNote(note), new Date().toISOString(), orderId);
}

export function getLatestPersistedClosingNote(userId: string): PersistedClosingNote | null {
  const deliveryRow = getDb()
    .prepare(
      `SELECT order_id, paid_at, created_at, houning_closing_note_json
       FROM delivery_orders
       WHERE user_id = ?
         AND houning_closing_note_json IS NOT NULL
         AND TRIM(houning_closing_note_json) != ''
       ORDER BY COALESCE(paid_at, created_at) DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        order_id: string;
        paid_at: string | null;
        created_at: string;
        houning_closing_note_json: string;
      }
    | undefined;

  const posRow = getDb()
    .prepare(
      `SELECT purchase_id, purchased_at, post_purchase_json
       FROM pos_purchases
       WHERE user_id = ?
         AND post_purchase_json IS NOT NULL
         AND TRIM(post_purchase_json) != ''
       ORDER BY purchased_at DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        purchase_id: string;
        purchased_at: string;
        post_purchase_json: string;
      }
    | undefined;

  let deliveryCandidate: PersistedClosingNote | null = null;
  if (deliveryRow) {
    const note = parseHouningClosingNoteJson(deliveryRow.houning_closing_note_json);
    if (note) {
      deliveryCandidate = {
        closing_note: note,
        source_type: "delivery_order",
        source_ref: deliveryRow.order_id,
        purchased_at: deliveryRow.paid_at ?? deliveryRow.created_at,
      };
    }
  }

  let posCandidate: PersistedClosingNote | null = null;
  if (posRow) {
    try {
      const postPurchase = JSON.parse(posRow.post_purchase_json) as {
        houning_closing_note?: HouningClosingNote;
        purchase_completed_at?: string;
      };
      const note = postPurchase.houning_closing_note
        ? parseHouningClosingNoteJson(JSON.stringify(postPurchase.houning_closing_note))
        : null;
      if (note) {
        posCandidate = {
          closing_note: note,
          source_type: "pos_purchase",
          source_ref: posRow.purchase_id,
          purchased_at: postPurchase.purchase_completed_at ?? posRow.purchased_at,
        };
      }
    } catch {
      posCandidate = null;
    }
  }

  if (deliveryCandidate && posCandidate) {
    return deliveryCandidate.purchased_at >= posCandidate.purchased_at
      ? deliveryCandidate
      : posCandidate;
  }
  return deliveryCandidate ?? posCandidate;
}

export function getClosingNoteForSource(input: {
  source_type: ClosingNoteSourceType;
  source_ref: string;
}): HouningClosingNote | null {
  if (input.source_type === "delivery_order") {
    const row = getDb()
      .prepare(
        `SELECT houning_closing_note_json FROM delivery_orders WHERE order_id = ?`
      )
      .get(input.source_ref) as { houning_closing_note_json: string | null } | undefined;
    return parseHouningClosingNoteJson(row?.houning_closing_note_json);
  }

  const row = getDb()
    .prepare(`SELECT post_purchase_json FROM pos_purchases WHERE purchase_id = ?`)
    .get(input.source_ref) as { post_purchase_json: string | null } | undefined;
  if (!row?.post_purchase_json) {
    return null;
  }
  try {
    const postPurchase = JSON.parse(row.post_purchase_json) as {
      houning_closing_note?: HouningClosingNote;
    };
    return postPurchase.houning_closing_note
      ? parseHouningClosingNoteJson(JSON.stringify(postPurchase.houning_closing_note))
      : null;
  } catch {
    return null;
  }
}

// re-export helpers used by deliveryOrders
export {
  parseHouningClosingNoteJson,
  serializeHouningClosingNote,
  type ClosingNoteSourceType,
  type PersistedClosingNote,
};
