import { getDb } from "../db/connection.js";
import { parseHouningClosingNoteJson } from "./closingNoteStore.js";
import type { HouningClosingNote } from "./postPurchaseClosingNote.js";

export type AdminOrderChannel = "online_delivery" | "store_pos";

export interface AdminPurchaseListItem {
  purchase_id: string;
  ref_id: string;
  channel: AdminOrderChannel;
  user_id: string;
  pos_member_id: string | null;
  store_id: string | null;
  purchased_at: string;
  total_amount: number;
  product_ids: string[];
  product_names: string[];
  source: "mock_pos" | "live_pos" | "online_delivery";
  receipt_no: string | null;
  delivery_slot_label: string | null;
  member_display_name: string;
  member_phone: string | null;
  pos_member_card_no: string | null;
  has_closing_note: boolean;
  houning_closing_note: HouningClosingNote | null;
  closing_note_preview: string | null;
}

export interface AdminPurchasesListResult {
  purchases: AdminPurchaseListItem[];
  total: number;
  total_amount: number;
  closing_note_count: number;
  days: number;
  since: string;
  query: string | null;
  offset: number;
  limit: number;
}

type CombinedRow = {
  ref_id: string;
  channel: string;
  user_id: string;
  pos_member_id: string | null;
  store_id: string | null;
  purchased_at: string;
  total_amount: number;
  product_ids: string;
  product_names: string;
  source: string;
  receipt_no: string | null;
  delivery_slot_label: string | null;
  note_json: string | null;
  wechat_nickname: string | null;
  phone: string | null;
  pos_member_card_no: string | null;
};

function displayName(row: {
  wechat_nickname: string | null;
  phone: string | null;
  pos_member_card_no: string | null;
  user_id: string;
}): string {
  return (
    row.wechat_nickname?.trim() ||
    row.phone?.trim() ||
    row.pos_member_card_no?.trim() ||
    row.user_id.slice(0, 8)
  );
}

function parseStringArray(raw: string): string[] {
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

function parseLineItemNames(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.flatMap((item) =>
        item &&
        typeof item === "object" &&
        typeof (item as { product_name?: string }).product_name === "string"
          ? [(item as { product_name: string }).product_name]
          : []
      );
    }
  } catch {
    // ignore
  }
  return [];
}

function previewNote(note: HouningClosingNote | null): string | null {
  if (!note?.full_text) {
    return null;
  }
  const text = note.full_text.trim();
  return text.length <= 56 ? text : `${text.slice(0, 56)}…`;
}

function extractClosingNote(row: CombinedRow): HouningClosingNote | null {
  if (!row.note_json?.trim()) {
    return null;
  }
  if (row.channel === "online_delivery") {
    return parseHouningClosingNoteJson(row.note_json);
  }
  try {
    const postPurchase = JSON.parse(row.note_json) as {
      houning_closing_note?: HouningClosingNote;
    };
    return postPurchase.houning_closing_note
      ? parseHouningClosingNoteJson(JSON.stringify(postPurchase.houning_closing_note))
      : null;
  } catch {
    return null;
  }
}

function mapCombinedRow(row: CombinedRow): AdminPurchaseListItem {
  const channel = row.channel === "online_delivery" ? "online_delivery" : "store_pos";
  const productNames =
    channel === "online_delivery"
      ? parseLineItemNames(row.product_names)
      : parseStringArray(row.product_names);
  const closingNote = extractClosingNote(row);

  return {
    purchase_id: row.ref_id,
    ref_id: row.ref_id,
    channel,
    user_id: row.user_id,
    pos_member_id: row.pos_member_id,
    store_id: row.store_id,
    purchased_at: row.purchased_at,
    total_amount: row.total_amount,
    product_ids: parseStringArray(row.product_ids),
    product_names: productNames,
    source:
      channel === "online_delivery"
        ? "online_delivery"
        : (row.source as "mock_pos" | "live_pos"),
    receipt_no: row.receipt_no,
    delivery_slot_label: row.delivery_slot_label,
    member_display_name: displayName(row),
    member_phone: row.phone,
    pos_member_card_no: row.pos_member_card_no,
    has_closing_note: Boolean(closingNote),
    houning_closing_note: closingNote,
    closing_note_preview: previewNote(closingNote),
  };
}

function buildFilters(input: {
  since: string;
  query?: string;
  userId?: string;
}): {
  posWhere: string;
  deliveryWhere: string;
  params: (string | number)[];
} {
  const posConditions = [`datetime(p.purchased_at) >= datetime(?)`];
  const deliveryConditions = [
    `datetime(COALESCE(d.paid_at, d.created_at)) >= datetime(?)`,
    `d.status IN ('paid', 'delivering', 'delivered')`,
  ];
  const params: (string | number)[] = [input.since, input.since];

  if (input.userId) {
    posConditions.push(`p.user_id = ?`);
    deliveryConditions.push(`d.user_id = ?`);
    params.push(input.userId, input.userId);
  }

  const trimmed = input.query?.trim();
  if (trimmed) {
    const like = `%${trimmed}%`;
    posConditions.push(
      `(u.wechat_nickname LIKE ? COLLATE NOCASE
        OR u.phone LIKE ?
        OR u.pos_member_card_no LIKE ? COLLATE NOCASE
        OR p.purchase_id LIKE ? COLLATE NOCASE
        OR p.product_names LIKE ? COLLATE NOCASE
        OR p.user_id LIKE ? COLLATE NOCASE)`
    );
    deliveryConditions.push(
      `(u2.wechat_nickname LIKE ? COLLATE NOCASE
        OR u2.phone LIKE ?
        OR u2.pos_member_card_no LIKE ? COLLATE NOCASE
        OR d.order_id LIKE ? COLLATE NOCASE
        OR d.line_items LIKE ? COLLATE NOCASE
        OR d.contact_name LIKE ? COLLATE NOCASE
        OR d.user_id LIKE ? COLLATE NOCASE)`
    );
    params.push(like, like, like, like, like, like, like, like, like, like, like, like, like);
  }

  return {
    posWhere: posConditions.join(" AND "),
    deliveryWhere: deliveryConditions.join(" AND "),
    params,
  };
}

export function listAdminPurchases(input?: {
  days?: number;
  query?: string;
  user_id?: string;
  limit?: number;
  offset?: number;
}): AdminPurchasesListResult {
  const days = Math.min(Math.max(input?.days ?? 7, 1), 90);
  const limit = Math.min(Math.max(input?.limit ?? 30, 1), 100);
  const offset = Math.max(input?.offset ?? 0, 0);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const trimmed = input?.query?.trim() || null;

  const { posWhere, deliveryWhere, params } = buildFilters({
    since,
    query: trimmed ?? undefined,
    userId: input?.user_id,
  });

  const combinedSql = `
    SELECT * FROM (
      SELECT
        p.purchase_id AS ref_id,
        'store_pos' AS channel,
        p.user_id,
        p.pos_member_id,
        p.store_id,
        p.purchased_at,
        p.total_amount,
        p.product_ids,
        p.product_names,
        p.source,
        p.receipt_no,
        NULL AS delivery_slot_label,
        p.post_purchase_json AS note_json,
        u.wechat_nickname,
        u.phone,
        u.pos_member_card_no
      FROM pos_purchases p
      LEFT JOIN users u ON u.user_id = p.user_id
      WHERE ${posWhere}

      UNION ALL

      SELECT
        d.order_id AS ref_id,
        'online_delivery' AS channel,
        d.user_id,
        NULL AS pos_member_id,
        NULL AS store_id,
        COALESCE(d.paid_at, d.created_at) AS purchased_at,
        d.total_amount,
        d.product_ids,
        d.line_items AS product_names,
        'online_delivery' AS source,
        NULL AS receipt_no,
        d.delivery_slot_label,
        d.houning_closing_note_json AS note_json,
        u2.wechat_nickname,
        u2.phone,
        u2.pos_member_card_no
      FROM delivery_orders d
      LEFT JOIN users u2 ON u2.user_id = d.user_id
      WHERE ${deliveryWhere}
    )
    ORDER BY datetime(purchased_at) DESC
  `;

  const countRow = getDb()
    .prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(total_amount), 0) AS amount FROM (${combinedSql})`)
    .get(...params) as { n: number; amount: number };

  const closingNoteCount = (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS n FROM (${combinedSql}) WHERE note_json IS NOT NULL AND TRIM(note_json) != ''`
      )
      .get(...params) as { n: number }
  ).n;

  const rows = getDb()
    .prepare(`${combinedSql} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as CombinedRow[];

  return {
    purchases: rows.map(mapCombinedRow),
    total: countRow.n,
    total_amount: Math.round(countRow.amount * 100) / 100,
    closing_note_count: closingNoteCount,
    days,
    since,
    query: trimmed,
    offset,
    limit,
  };
}
