import { getDb } from "../db/connection.js";
import type { PosPurchase } from "./posMember.js";

export interface AdminPurchaseListItem extends PosPurchase {
  member_display_name: string;
  member_phone: string | null;
  pos_member_card_no: string | null;
}

export interface AdminPurchasesListResult {
  purchases: AdminPurchaseListItem[];
  total: number;
  total_amount: number;
  days: number;
  since: string;
  query: string | null;
  offset: number;
  limit: number;
}

type PurchaseRow = {
  purchase_id: string;
  user_id: string;
  pos_member_id: string;
  store_id: string;
  purchased_at: string;
  total_amount: number;
  product_ids: string;
  product_names: string;
  source: string;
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

function mapPurchaseRow(row: PurchaseRow): AdminPurchaseListItem {
  return {
    purchase_id: row.purchase_id,
    user_id: row.user_id,
    pos_member_id: row.pos_member_id,
    store_id: row.store_id,
    purchased_at: row.purchased_at,
    total_amount: row.total_amount,
    product_ids: JSON.parse(row.product_ids) as string[],
    product_names: JSON.parse(row.product_names) as string[],
    source: row.source as PosPurchase["source"],
    member_display_name: displayName(row),
    member_phone: row.phone,
    pos_member_card_no: row.pos_member_card_no,
  };
}

function buildWhereClause(input: {
  since: string;
  query?: string;
  userId?: string;
}): { sql: string; params: (string | number)[] } {
  const conditions = [`datetime(p.purchased_at) >= datetime(?)`];
  const params: (string | number)[] = [input.since];

  if (input.userId) {
    conditions.push(`p.user_id = ?`);
    params.push(input.userId);
  }

  const trimmed = input.query?.trim();
  if (trimmed) {
    const like = `%${trimmed}%`;
    conditions.push(
      `(u.wechat_nickname LIKE ? COLLATE NOCASE
        OR u.phone LIKE ?
        OR u.pos_member_card_no LIKE ? COLLATE NOCASE
        OR p.purchase_id LIKE ? COLLATE NOCASE
        OR p.product_names LIKE ? COLLATE NOCASE
        OR p.user_id LIKE ? COLLATE NOCASE)`
    );
    params.push(like, like, like, like, like, like);
  }

  return {
    sql: conditions.join(" AND "),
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

  const { sql: whereSql, params: whereParams } = buildWhereClause({
    since,
    query: trimmed ?? undefined,
    userId: input?.user_id,
  });

  const fromJoin = `FROM pos_purchases p LEFT JOIN users u ON u.user_id = p.user_id`;

  const totalRow = getDb()
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(p.total_amount), 0) AS amount
       ${fromJoin}
       WHERE ${whereSql}`
    )
    .get(...whereParams) as { n: number; amount: number };

  const rows = getDb()
    .prepare(
      `SELECT p.purchase_id, p.user_id, p.pos_member_id, p.store_id, p.purchased_at,
              p.total_amount, p.product_ids, p.product_names, p.source,
              u.wechat_nickname, u.phone, u.pos_member_card_no
       ${fromJoin}
       WHERE ${whereSql}
       ORDER BY datetime(p.purchased_at) DESC
       LIMIT ? OFFSET ?`
    )
    .all(...whereParams, limit, offset) as PurchaseRow[];

  return {
    purchases: rows.map(mapPurchaseRow),
    total: totalRow.n,
    total_amount: Math.round(totalRow.amount * 100) / 100,
    days,
    since,
    query: trimmed,
    offset,
    limit,
  };
}
