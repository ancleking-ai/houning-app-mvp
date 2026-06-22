import { getDb } from "../db/connection.js";
import {
  approveComplaintTicket,
  getComplaintTicket,
  rejectComplaintTicket,
  type ComplaintStatus,
  type ComplaintTicket,
} from "./complaintTickets.js";
import { getUserById } from "./users.js";

export interface AdminComplaintTicket extends ComplaintTicket {
  wechat_nickname: string | null;
  phone: string | null;
}

export function listAdminComplaintTickets(input?: {
  status?: ComplaintStatus | "pending";
  limit?: number;
}): AdminComplaintTicket[] {
  const limit = Math.min(input?.limit ?? 50, 100);
  let sql = `SELECT t.*, u.wechat_nickname, u.phone
             FROM complaint_tickets t
             LEFT JOIN users u ON u.user_id = t.user_id`;
  const params: string[] = [];

  if (input?.status === "pending") {
    sql += ` WHERE t.status IN ('pending_manager', 'pending_human', 'pending_evidence', 'submitted')`;
  } else if (input?.status) {
    sql += ` WHERE t.status = ?`;
    params.push(input.status);
  }

  sql += ` ORDER BY t.created_at DESC LIMIT ?`;
  params.push(String(limit));

  const rows = getDb().prepare(sql).all(...params) as (Record<string, unknown> & {
    wechat_nickname: string | null;
    phone: string | null;
  })[];

  return rows.map((row) => {
    const base = getComplaintTicket(row.ticket_id as string)!;
    return {
      ...base,
      wechat_nickname: row.wechat_nickname,
      phone: row.phone,
    };
  });
}

export function getAdminComplaintTicket(ticketId: string): AdminComplaintTicket | null {
  const ticket = getComplaintTicket(ticketId);
  if (!ticket) {
    return null;
  }
  const user = getUserById(ticket.user_id);
  return {
    ...ticket,
    wechat_nickname: user?.wechat_nickname ?? null,
    phone: user?.phone ?? null,
  };
}

export function countPendingComplaints(): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM complaint_tickets
       WHERE status IN ('pending_manager', 'pending_human', 'pending_evidence', 'submitted')`
    )
    .get() as { n: number };
  return row.n;
}

export function revokeComplaintRedeemCode(input: {
  ticket_id: string;
  revoked_by: string;
  reason: string;
}): ComplaintTicket {
  const ticket = getComplaintTicket(input.ticket_id);
  if (!ticket) {
    throw new Error("工单不存在");
  }
  if (!ticket.redeem_code_id) {
    throw new Error("该工单没有有效换货码");
  }

  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE complaint_redeem_codes
       SET status = 'revoked', revoked_at = ?, revoked_reason = ?
       WHERE redeem_code_id = ? AND status = 'active'`
    )
    .run(now, input.reason, ticket.redeem_code_id);

  getDb()
    .prepare(
      `UPDATE complaint_tickets SET redeem_code_id = NULL, updated_at = ? WHERE ticket_id = ?`
    )
    .run(now, input.ticket_id);

  return getComplaintTicket(input.ticket_id)!;
}

export { approveComplaintTicket, rejectComplaintTicket };
