import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";

export interface AdminAuditLogEntry {
  log_id: string;
  actor_id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  summary: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminAuditLogsResult {
  logs: AdminAuditLogEntry[];
  total: number;
  days: number;
  since: string;
  action: string | null;
  query: string | null;
  offset: number;
  limit: number;
  actions: string[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function parseDetail(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function ensureAdminAuditLogTable(): void {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      log_id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL DEFAULT 'admin',
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      summary TEXT NOT NULL,
      detail_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created
      ON admin_audit_logs (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action
      ON admin_audit_logs (action, created_at DESC);
  `);
}

export function recordAdminAudit(input: {
  action: string;
  summary: string;
  actor_id?: string;
  target_type?: string | null;
  target_id?: string | null;
  detail?: Record<string, unknown> | null;
}): AdminAuditLogEntry {
  ensureAdminAuditLogTable();
  const log_id = `AL${Date.now().toString(36).toUpperCase()}${randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase()}`;
  const created_at = nowIso();
  const detail_json =
    input.detail && Object.keys(input.detail).length > 0
      ? JSON.stringify(input.detail)
      : null;

  getDb()
    .prepare(
      `INSERT INTO admin_audit_logs (
         log_id, actor_id, action, target_type, target_id, summary, detail_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      log_id,
      input.actor_id ?? "admin",
      input.action,
      input.target_type ?? null,
      input.target_id ?? null,
      input.summary.slice(0, 500),
      detail_json,
      created_at
    );

  return {
    log_id,
    actor_id: input.actor_id ?? "admin",
    action: input.action,
    target_type: input.target_type ?? null,
    target_id: input.target_id ?? null,
    summary: input.summary.slice(0, 500),
    detail: input.detail ?? null,
    created_at,
  };
}

function listDistinctActions(): string[] {
  ensureAdminAuditLogTable();
  const rows = getDb()
    .prepare(`SELECT DISTINCT action FROM admin_audit_logs ORDER BY action ASC`)
    .all() as { action: string }[];
  return rows.map((row) => row.action);
}

export function listAdminAuditLogs(input?: {
  days?: number;
  action?: string;
  query?: string;
  limit?: number;
  offset?: number;
}): AdminAuditLogsResult {
  ensureAdminAuditLogTable();
  const days = Math.min(Math.max(input?.days ?? 7, 1), 90);
  const limit = Math.min(Math.max(input?.limit ?? 50, 1), 100);
  const offset = Math.max(input?.offset ?? 0, 0);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const trimmed = input?.query?.trim() || null;
  const action = input?.action?.trim() || null;

  const conditions = [`datetime(created_at) >= datetime(?)`];
  const params: (string | number)[] = [since];

  if (action) {
    conditions.push(`action = ?`);
    params.push(action);
  }

  if (trimmed) {
    const like = `%${trimmed}%`;
    conditions.push(
      `(summary LIKE ? COLLATE NOCASE OR target_id LIKE ? COLLATE NOCASE OR action LIKE ? COLLATE NOCASE)`
    );
    params.push(like, like, like);
  }

  const whereSql = conditions.join(" AND ");

  const total = (
    getDb()
      .prepare(`SELECT COUNT(*) AS n FROM admin_audit_logs WHERE ${whereSql}`)
      .get(...params) as { n: number }
  ).n;

  const rows = getDb()
    .prepare(
      `SELECT log_id, actor_id, action, target_type, target_id, summary, detail_json, created_at
       FROM admin_audit_logs
       WHERE ${whereSql}
       ORDER BY datetime(created_at) DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as {
    log_id: string;
    actor_id: string;
    action: string;
    target_type: string | null;
    target_id: string | null;
    summary: string;
    detail_json: string | null;
    created_at: string;
  }[];

  return {
    logs: rows.map((row) => ({
      log_id: row.log_id,
      actor_id: row.actor_id,
      action: row.action,
      target_type: row.target_type,
      target_id: row.target_id,
      summary: row.summary,
      detail: parseDetail(row.detail_json),
      created_at: row.created_at,
    })),
    total,
    days,
    since,
    action,
    query: trimmed,
    offset,
    limit,
    actions: listDistinctActions(),
  };
}
