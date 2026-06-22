import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getPilotStoreId } from "./priceEvents.js";
import {
  getComplaintTicket,
  type ComplaintRedeemCode,
} from "./complaintTickets.js";
import { notifyComplaintRedeemed } from "./complaintNotifications.js";

export type ComplaintRedeemChannel = "admin" | "pos_mock" | "pos_live";

export interface ComplaintRedemption {
  redemption_id: string;
  redeem_code_id: string;
  ticket_id: string;
  user_id: string;
  code: string;
  channel: ComplaintRedeemChannel;
  redeemed_by: string;
  store_id: string;
  note: string | null;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function lookupComplaintCode(code: string): {
  code: ComplaintRedeemCode;
  ticket_id: string;
  product_name: string;
  member_name: string | null;
} | null {
  const normalized = code.trim().toUpperCase();
  const row = getDb()
    .prepare(
      `SELECT c.*, t.product_name, u.wechat_nickname, u.phone
       FROM complaint_redeem_codes c
       JOIN complaint_tickets t ON t.ticket_id = c.ticket_id
       LEFT JOIN users u ON u.user_id = c.user_id
       WHERE c.code = ?`
    )
    .get(normalized) as
    | (ComplaintRedeemCode & {
        product_name: string;
        wechat_nickname: string | null;
        phone: string | null;
      })
    | undefined;

  if (!row) {
    return null;
  }

  return {
    code: row,
    ticket_id: row.ticket_id,
    product_name: row.product_name,
    member_name: row.wechat_nickname ?? row.phone,
  };
}

export function redeemComplaintCode(input: {
  code: string;
  redeemedBy: string;
  channel: ComplaintRedeemChannel;
  note?: string | null;
}): { ticket: ReturnType<typeof getComplaintTicket>; redemption: ComplaintRedemption } {
  const normalized = input.code.trim().toUpperCase();
  const row = getDb()
    .prepare(`SELECT * FROM complaint_redeem_codes WHERE code = ?`)
    .get(normalized) as ComplaintRedeemCode | undefined;

  if (!row) {
    throw new Error("换货码不存在");
  }
  if (row.status === "redeemed") {
    throw new Error("换货码已核销");
  }
  if (row.status === "revoked") {
    throw new Error("换货码已作废");
  }
  if (row.status === "expired" || row.expires_at < nowIso()) {
    throw new Error("换货码已过期");
  }

  const redeemed_at = nowIso();
  const redemption_id = randomUUID().replace(/-/g, "").slice(0, 16);

  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `UPDATE complaint_redeem_codes SET status = 'redeemed' WHERE redeem_code_id = ?`
    ).run(row.redeem_code_id);

    db.prepare(
      `UPDATE complaint_tickets SET status = 'redeemed', updated_at = ? WHERE ticket_id = ?`
    ).run(redeemed_at, row.ticket_id);

    db.prepare(
      `INSERT INTO complaint_ticket_events (
         event_id, ticket_id, from_status, to_status, actor_type, actor_id, note, metadata, created_at
       ) VALUES (?, ?, 'approved', 'redeemed', ?, ?, ?, '{}', ?)`
    ).run(
      randomUUID().replace(/-/g, "").slice(0, 16),
      row.ticket_id,
      input.channel === "admin" ? "admin" : "pos",
      input.redeemedBy,
      input.note ?? null,
      redeemed_at
    );

    db.prepare(
      `INSERT INTO complaint_redemptions (
         redemption_id, redeem_code_id, ticket_id, user_id, code, channel,
         redeemed_by, store_id, note, created_at
       ) VALUES (
         @redemption_id, @redeem_code_id, @ticket_id, @user_id, @code, @channel,
         @redeemed_by, @store_id, @note, @created_at
       )`
    ).run({
      redemption_id,
      redeem_code_id: row.redeem_code_id,
      ticket_id: row.ticket_id,
      user_id: row.user_id,
      code: row.code,
      channel: input.channel,
      redeemed_by: input.redeemedBy,
      store_id: row.store_id ?? getPilotStoreId(),
      note: input.note ?? null,
      created_at: redeemed_at,
    });
  })();

  const ticket = getComplaintTicket(row.ticket_id);
  if (ticket) {
    notifyComplaintRedeemed(ticket);
  }

  const redemption: ComplaintRedemption = {
    redemption_id,
    redeem_code_id: row.redeem_code_id,
    ticket_id: row.ticket_id,
    user_id: row.user_id,
    code: row.code,
    channel: input.channel,
    redeemed_by: input.redeemedBy,
    store_id: row.store_id ?? getPilotStoreId(),
    note: input.note ?? null,
    created_at: redeemed_at,
  };

  return { ticket: ticket!, redemption };
}

export function listComplaintRedemptions(limit = 30): ComplaintRedemption[] {
  return getDb()
    .prepare(
      `SELECT redemption_id, redeem_code_id, ticket_id, user_id, code, channel,
              redeemed_by, store_id, note, created_at
       FROM complaint_redemptions ORDER BY created_at DESC LIMIT ?`
    )
    .all(limit) as ComplaintRedemption[];
}
