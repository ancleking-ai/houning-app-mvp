import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { ELDER_PILOT_STORE_ID } from "../constants/elderMode.js";
import { createNotification } from "./notifications.js";
import { getUserById } from "./users.js";

export type ElderAssistSource = "help_dock" | "checkout" | "assistant" | "phone";
export type ElderAssistStatus = "pending" | "acknowledged" | "resolved" | "cancelled";

export interface ElderAssistRequest {
  request_id: string;
  store_id: string;
  user_id: string;
  display_name: string;
  phone: string | null;
  source: ElderAssistSource;
  note: string | null;
  status: ElderAssistStatus;
  created_at: string;
  updated_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function mapRow(row: Record<string, unknown>): ElderAssistRequest {
  return {
    request_id: String(row.request_id),
    store_id: String(row.store_id),
    user_id: String(row.user_id),
    display_name: String(row.display_name),
    phone: row.phone ? String(row.phone) : null,
    source: row.source as ElderAssistSource,
    note: row.note ? String(row.note) : null,
    status: row.status as ElderAssistStatus,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    acknowledged_at: row.acknowledged_at ? String(row.acknowledged_at) : null,
    resolved_at: row.resolved_at ? String(row.resolved_at) : null,
  };
}

function resolveDisplayName(userId: string): { display_name: string; phone: string | null } {
  const user = getUserById(userId);
  const display_name =
    user?.delivery_contact_name?.trim() ||
    user?.wechat_nickname?.trim() ||
    user?.phone ||
    `会员 ${userId.slice(0, 6)}`;
  const phone = user?.delivery_contact_phone || user?.phone || null;
  return { display_name, phone };
}

export function createElderAssistRequest(input: {
  user_id: string;
  source: ElderAssistSource;
  note?: string;
  store_id?: string;
}): ElderAssistRequest {
  const storeId = input.store_id ?? ELDER_PILOT_STORE_ID;
  const { display_name, phone } = resolveDisplayName(input.user_id);
  const now = nowIso();

  // 同一用户已有 pending 则刷新，避免刷屏
  const existing = getDb()
    .prepare(
      `SELECT * FROM elder_assist_requests
       WHERE user_id = ? AND store_id = ? AND status = 'pending'
       ORDER BY datetime(created_at) DESC
       LIMIT 1`
    )
    .get(input.user_id, storeId) as Record<string, unknown> | undefined;

  if (existing) {
    getDb()
      .prepare(
        `UPDATE elder_assist_requests
         SET source = ?, note = ?, updated_at = ?
         WHERE request_id = ?`
      )
      .run(input.source, input.note?.trim() || null, now, existing.request_id);
    return mapRow(
      getDb()
        .prepare(`SELECT * FROM elder_assist_requests WHERE request_id = ?`)
        .get(String(existing.request_id)) as Record<string, unknown>
    );
  }

  const request_id = randomUUID();
  getDb()
    .prepare(
      `INSERT INTO elder_assist_requests (
         request_id, store_id, user_id, display_name, phone, source, note,
         status, created_at, updated_at, acknowledged_at, resolved_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, NULL, NULL)`
    )
    .run(
      request_id,
      storeId,
      input.user_id,
      display_name,
      phone,
      input.source,
      input.note?.trim() || null,
      now,
      now
    );

  return mapRow(
    getDb()
      .prepare(`SELECT * FROM elder_assist_requests WHERE request_id = ?`)
      .get(request_id) as Record<string, unknown>
  );
}

export function listPendingElderAssistRequests(storeId = ELDER_PILOT_STORE_ID): ElderAssistRequest[] {
  return (
    getDb()
      .prepare(
        `SELECT * FROM elder_assist_requests
         WHERE store_id = ? AND status IN ('pending', 'acknowledged')
         ORDER BY
           CASE status WHEN 'pending' THEN 0 ELSE 1 END,
           datetime(created_at) DESC
         LIMIT 20`
      )
      .all(storeId) as Record<string, unknown>[]
  ).map(mapRow);
}

export function acknowledgeElderAssistRequest(requestId: string): ElderAssistRequest {
  const now = nowIso();
  const result = getDb()
    .prepare(
      `UPDATE elder_assist_requests
       SET status = 'acknowledged', acknowledged_at = COALESCE(acknowledged_at, ?), updated_at = ?
       WHERE request_id = ? AND status IN ('pending', 'acknowledged')`
    )
    .run(now, now, requestId);

  if (result.changes === 0) {
    throw new Error("协助请求不存在或已结束");
  }

  const request = mapRow(
    getDb()
      .prepare(`SELECT * FROM elder_assist_requests WHERE request_id = ?`)
      .get(requestId) as Record<string, unknown>
  );

  createNotification({
    userId: request.user_id,
    eventType: "elder_assist_update",
    title: "店员已接到您的求助",
    body: "门店店员正在准备协助您，请稍候或保持电话畅通。",
    payload: {
      link_path: "/cart",
      request_id: request.request_id,
      status: request.status,
    },
    bypassListPushCheck: true,
  });

  return request;
}

export function resolveElderAssistRequest(requestId: string): ElderAssistRequest {
  const now = nowIso();
  const result = getDb()
    .prepare(
      `UPDATE elder_assist_requests
       SET status = 'resolved', resolved_at = ?, updated_at = ?,
           acknowledged_at = COALESCE(acknowledged_at, ?)
       WHERE request_id = ? AND status IN ('pending', 'acknowledged')`
    )
    .run(now, now, now, requestId);

  if (result.changes === 0) {
    throw new Error("协助请求不存在或已结束");
  }

  const request = mapRow(
    getDb()
      .prepare(`SELECT * FROM elder_assist_requests WHERE request_id = ?`)
      .get(requestId) as Record<string, unknown>
  );

  createNotification({
    userId: request.user_id,
    eventType: "elder_assist_update",
    title: "店员协助已完成",
    body: "这次呼叫店员已处理完毕。若还需要帮助，可再点「呼叫店员」。",
    payload: {
      link_path: "/cart",
      request_id: request.request_id,
      status: request.status,
    },
    bypassListPushCheck: true,
  });

  return request;
}
