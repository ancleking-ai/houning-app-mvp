import { getDb } from "../db/connection.js";
import { logManagerSlaOverdue } from "./complaintNotifications.js";
import { expireStaleWatches } from "./priceWatches.js";
import { processDueFoodReminders } from "./foodReminders.js";

function nowIso(): string {
  return new Date().toISOString();
}

export function expireComplaintCodes(): number {
  const now = nowIso();
  const db = getDb();

  const codes = db
    .prepare(
      `SELECT redeem_code_id, ticket_id FROM complaint_redeem_codes
       WHERE status = 'active' AND expires_at <= ?`
    )
    .all(now) as { redeem_code_id: string; ticket_id: string }[];

  if (codes.length === 0) {
    return 0;
  }

  const expireCodes = db.prepare(
    `UPDATE complaint_redeem_codes SET status = 'expired' WHERE redeem_code_id = ?`
  );
  const expireTickets = db.prepare(
    `UPDATE complaint_tickets SET status = 'expired', updated_at = ? WHERE ticket_id = ? AND status = 'approved'`
  );

  db.transaction(() => {
    for (const row of codes) {
      expireCodes.run(row.redeem_code_id);
      expireTickets.run(now, row.ticket_id);
    }
  })();

  return codes.length;
}

export function autoCloseRedeemedTickets(): number {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const now = nowIso();
  const result = getDb()
    .prepare(
      `UPDATE complaint_tickets
       SET status = 'closed', closed_at = ?, updated_at = ?
       WHERE status = 'redeemed' AND updated_at <= ?`
    )
    .run(now, now, cutoff);
  return result.changes;
}

export function remindManagerSla(): number {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const rows = getDb()
    .prepare(
      `SELECT ticket_id FROM complaint_tickets
       WHERE status = 'pending_manager' AND created_at <= ?`
    )
    .all(cutoff) as { ticket_id: string }[];

  for (const row of rows) {
    logManagerSlaOverdue(row.ticket_id);
  }
  return rows.length;
}

export function runComplaintMaintenance(): void {
  try {
    const expiredCodes = expireComplaintCodes();
    const closed = autoCloseRedeemedTickets();
    const sla = remindManagerSla();
    const watches = expireStaleWatches();
    const foodReminders = processDueFoodReminders();
    if (expiredCodes + closed + sla + watches + foodReminders > 0) {
      console.log(
        `[maintenance] codes_expired=${expiredCodes} tickets_closed=${closed} sla=${sla} watches_expired=${watches} food_reminders=${foodReminders}`
      );
    }
  } catch (err) {
    console.error("[maintenance] failed:", err);
  }
}

export function startMaintenanceScheduler(): void {
  runComplaintMaintenance();
  setInterval(runComplaintMaintenance, 60 * 60 * 1000);
  console.log("[maintenance] scheduler started, interval 60 min");
}
