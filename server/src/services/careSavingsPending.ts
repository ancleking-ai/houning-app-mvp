import { getDb } from "../db/connection.js";

function roundYuan(value: number): number {
  return Math.round(value * 100) / 100;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function getPendingYuan(userId: string): number {
  const row = getDb()
    .prepare(`SELECT pending_yuan FROM care_savings_pending WHERE user_id = ?`)
    .get(userId) as { pending_yuan: number } | undefined;
  return row ? roundYuan(row.pending_yuan) : 0;
}

export function addPendingYuan(userId: string, amount: number): number {
  const delta = roundYuan(amount);
  if (delta <= 0) {
    return getPendingYuan(userId);
  }
  const updated_at = nowIso();
  const existing = getDb()
    .prepare(`SELECT pending_yuan FROM care_savings_pending WHERE user_id = ?`)
    .get(userId) as { pending_yuan: number } | undefined;

  if (existing) {
    const next = roundYuan(existing.pending_yuan + delta);
    getDb()
      .prepare(
        `UPDATE care_savings_pending SET pending_yuan = ?, updated_at = ? WHERE user_id = ?`
      )
      .run(next, updated_at, userId);
    return next;
  }

  getDb()
    .prepare(
      `INSERT INTO care_savings_pending (user_id, pending_yuan, updated_at) VALUES (?, ?, ?)`
    )
    .run(userId, delta, updated_at);
  return delta;
}

export function clearPendingYuan(userId: string): number {
  const before = getPendingYuan(userId);
  if (before <= 0) {
    return 0;
  }
  getDb().prepare(`DELETE FROM care_savings_pending WHERE user_id = ?`).run(userId);
  return before;
}
