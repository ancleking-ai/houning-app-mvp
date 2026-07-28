import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";

export type ChatSessionStatus = "active" | "archived" | "deleted";

export interface ChatSession {
  session_id: string;
  user_id: string;
  status: ChatSessionStatus;
  title: string | null;
  entry_page: string;
  entry_context: Record<string, unknown>;
  last_message_at: string;
  last_message_preview: string;
  message_count: number;
  created_at: string;
  archived_at: string | null;
}

export interface ChatMessage {
  message_id: string;
  session_id: string;
  user_id: string;
  role: "user" | "assistant" | "system" | "tool";
  content_type: string;
  content: string;
  metadata: Record<string, unknown>;
  client_message_id: string | null;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateSessionId(): string {
  return `CS${Date.now().toString(36).toUpperCase()}${randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

function generateMessageId(): string {
  return `CM${Date.now().toString(36).toUpperCase()}${randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

export { generateMessageId };

function getSessionIdleMs(): number {
  const hours = Number(process.env.ASSISTANT_SESSION_IDLE_HOURS);
  if (Number.isFinite(hours) && hours > 0) {
    return hours * 60 * 60 * 1000;
  }
  return 24 * 60 * 60 * 1000;
}

function parseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function mapSession(row: {
  session_id: string;
  user_id: string;
  status: string;
  title: string | null;
  entry_page: string;
  entry_context: string;
  last_message_at: string;
  last_message_preview: string;
  message_count: number;
  created_at: string;
  archived_at: string | null;
}): ChatSession {
  return {
    session_id: row.session_id,
    user_id: row.user_id,
    status: row.status as ChatSessionStatus,
    title: row.title,
    entry_page: row.entry_page,
    entry_context: parseJsonObject(row.entry_context),
    last_message_at: row.last_message_at,
    last_message_preview: row.last_message_preview,
    message_count: row.message_count,
    created_at: row.created_at,
    archived_at: row.archived_at,
  };
}

function mapMessage(row: {
  message_id: string;
  session_id: string;
  user_id: string;
  role: string;
  content_type: string;
  content: string;
  metadata: string;
  client_message_id: string | null;
  created_at: string;
}): ChatMessage {
  return {
    message_id: row.message_id,
    session_id: row.session_id,
    user_id: row.user_id,
    role: row.role as ChatMessage["role"],
    content_type: row.content_type,
    content: row.content,
    metadata: parseJsonObject(row.metadata),
    client_message_id: row.client_message_id,
    created_at: row.created_at,
  };
}

export function getSessionById(
  sessionId: string,
  userId?: string
): ChatSession | null {
  const row = getDb()
    .prepare(`SELECT * FROM chat_sessions WHERE session_id = ?`)
    .get(sessionId) as Parameters<typeof mapSession>[0] | undefined;

  if (!row) {
    return null;
  }
  if (userId && row.user_id !== userId) {
    return null;
  }
  return mapSession(row);
}

export function findResumableSession(userId: string): ChatSession | null {
  const idleSince = new Date(Date.now() - getSessionIdleMs()).toISOString();
  const row = getDb()
    .prepare(
      `SELECT * FROM chat_sessions
       WHERE user_id = ? AND status = 'active' AND last_message_at >= ?
       ORDER BY last_message_at DESC
       LIMIT 1`
    )
    .get(userId, idleSince) as Parameters<typeof mapSession>[0] | undefined;

  return row ? mapSession(row) : null;
}

export function getSessionHandoffStatus(sessionId: string): string {
  const row = getDb()
    .prepare(`SELECT handoff_status FROM chat_sessions WHERE session_id = ?`)
    .get(sessionId) as { handoff_status: string } | undefined;
  return row?.handoff_status ?? "none";
}

export function requestSessionHandoff(
  sessionId: string,
  userId: string,
  reason?: string
): { already_requested: boolean } {
  const session = getSessionById(sessionId, userId);
  if (!session) {
    throw new Error("会话不存在");
  }

  const current = getSessionHandoffStatus(sessionId);
  if (current === "pending" || current === "human") {
    return { already_requested: true };
  }

  getDb()
    .prepare(
      `UPDATE chat_sessions
       SET handoff_status = 'pending'
       WHERE session_id = ? AND user_id = ?`
    )
    .run(sessionId, userId);

  appendChatMessage({
    session_id: sessionId,
    user_id: userId,
    role: "system",
    content_type: "text",
    content: reason?.trim() || "会员请求店长人工协助",
    metadata: { handoff_request: true },
  });

  return { already_requested: false };
}

export function isSessionHandoffActive(sessionId: string): boolean {
  const status = getSessionHandoffStatus(sessionId);
  return status === "pending" || status === "human";
}

export function resumeChatSession(sessionId: string, userId: string): ChatSession {
  const session = getSessionById(sessionId, userId);
  if (!session) {
    throw new Error("会话不存在");
  }
  if (session.status === "deleted") {
    throw new Error("会话已删除");
  }

  const archived_at = nowIso();
  getDb()
    .prepare(
      `UPDATE chat_sessions SET status = 'archived', archived_at = ?
       WHERE user_id = ? AND status = 'active' AND session_id != ?`
    )
    .run(archived_at, userId, sessionId);

  getDb()
    .prepare(
      `UPDATE chat_sessions SET status = 'active', archived_at = NULL WHERE session_id = ?`
    )
    .run(sessionId);

  return getSessionById(sessionId, userId)!;
}

export function createChatSession(input: {
  user_id: string;
  entry_page?: string;
  entry_context?: Record<string, unknown>;
  title?: string | null;
}): ChatSession {
  const db = getDb();
  const created_at = nowIso();

  db.prepare(
    `UPDATE chat_sessions SET status = 'archived', archived_at = ?
     WHERE user_id = ? AND status = 'active'`
  ).run(created_at, input.user_id);

  const session_id = generateSessionId();
  db.prepare(
    `INSERT INTO chat_sessions (
       session_id, user_id, status, title, entry_page, entry_context,
       last_message_at, last_message_preview, message_count, created_at
     ) VALUES (
       @session_id, @user_id, 'active', @title, @entry_page, @entry_context,
       @last_message_at, '', 0, @created_at
     )`
  ).run({
    session_id,
    user_id: input.user_id,
    title: input.title ?? null,
    entry_page: input.entry_page ?? "/",
    entry_context: JSON.stringify(input.entry_context ?? {}),
    last_message_at: created_at,
    created_at,
  });

  return getSessionById(session_id)!;
}

export function openAssistantSession(input: {
  user_id: string;
  entry_page?: string;
  entry_context?: Record<string, unknown>;
}): { session: ChatSession; resumed: boolean } {
  const existing = findResumableSession(input.user_id);
  if (existing) {
    if (input.entry_page || input.entry_context) {
      getDb()
        .prepare(
          `UPDATE chat_sessions
           SET entry_page = COALESCE(@entry_page, entry_page),
               entry_context = @entry_context
           WHERE session_id = @session_id`
        )
        .run({
          session_id: existing.session_id,
          entry_page: input.entry_page ?? existing.entry_page,
          entry_context: JSON.stringify({
            ...existing.entry_context,
            ...(input.entry_context ?? {}),
          }),
        });
    }
    return {
      session: getSessionById(existing.session_id, input.user_id)!,
      resumed: true,
    };
  }

  return {
    session: createChatSession(input),
    resumed: false,
  };
}

export function listChatSessions(
  userId: string,
  status?: ChatSessionStatus,
  limit = 20
): ChatSession[] {
  const capped = Math.min(limit, 50);
  let sql = `SELECT * FROM chat_sessions WHERE user_id = @user_id AND status != 'deleted'`;
  const params: Record<string, string | number> = {
    user_id: userId,
    limit: capped,
  };

  if (status) {
    sql += ` AND status = @status`;
    params.status = status;
  }

  sql += ` ORDER BY last_message_at DESC LIMIT @limit`;

  const rows = getDb().prepare(sql).all(params) as Parameters<typeof mapSession>[0][];
  return rows.map(mapSession);
}

export function archiveChatSession(sessionId: string, userId: string): ChatSession {
  const session = getSessionById(sessionId, userId);
  if (!session) {
    throw new Error("会话不存在");
  }

  const archived_at = nowIso();
  getDb()
    .prepare(
      `UPDATE chat_sessions SET status = 'archived', archived_at = ? WHERE session_id = ?`
    )
    .run(archived_at, sessionId);

  return getSessionById(sessionId, userId)!;
}

export function softDeleteChatSession(sessionId: string, userId: string): void {
  const session = getSessionById(sessionId, userId);
  if (!session) {
    throw new Error("会话不存在");
  }

  getDb()
    .prepare(`UPDATE chat_sessions SET status = 'deleted' WHERE session_id = ?`)
    .run(sessionId);
}

export function listChatMessages(
  sessionId: string,
  userId: string,
  options?: { before?: string; limit?: number; includeSystem?: boolean }
): ChatMessage[] {
  const session = getSessionById(sessionId, userId);
  if (!session) {
    throw new Error("会话不存在");
  }

  const limit = Math.min(options?.limit ?? 50, 100);
  let sql = `SELECT * FROM chat_messages WHERE session_id = @session_id`;
  const params: Record<string, string | number> = {
    session_id: sessionId,
    limit,
  };

  if (!options?.includeSystem) {
    sql += ` AND role != 'system'`;
  }
  if (options?.before) {
    sql += ` AND created_at < @before`;
    params.before = options.before;
  }

  sql += ` ORDER BY created_at ASC LIMIT @limit`;

  const rows = getDb().prepare(sql).all(params) as Parameters<typeof mapMessage>[0][];
  return rows.map(mapMessage);
}

function previewText(content: string, contentType: string): string {
  if (contentType === "text" || contentType === "markdown") {
    return content.slice(0, 80);
  }
  if (contentType === "image") {
    return "[图片]";
  }
  if (contentType === "voice") {
    try {
      const parsed = JSON.parse(content) as { transcript?: string };
      if (parsed.transcript) {
        return `[语音] ${parsed.transcript.slice(0, 40)}`;
      }
    } catch {
      // ignore
    }
    return "[语音消息]";
  }
  if (contentType === "card") {
    return "[卡片消息]";
  }
  return "[消息]";
}

export function appendChatMessage(input: {
  session_id: string;
  user_id: string;
  role: ChatMessage["role"];
  content_type?: string;
  content: string;
  metadata?: Record<string, unknown>;
  client_message_id?: string | null;
  message_id?: string;
}): ChatMessage {
  const session = getSessionById(input.session_id, input.user_id);
  if (!session) {
    throw new Error("会话不存在");
  }
  if (session.status !== "active") {
    throw new Error("会话已结束，请新建对话");
  }

  if (input.client_message_id) {
    const existing = getDb()
      .prepare(
        `SELECT * FROM chat_messages
         WHERE session_id = ? AND client_message_id = ?`
      )
      .get(input.session_id, input.client_message_id) as
      | Parameters<typeof mapMessage>[0]
      | undefined;
    if (existing) {
      return mapMessage(existing);
    }
  }

  const message_id = input.message_id ?? generateMessageId();
  const created_at = nowIso();
  const content_type = input.content_type ?? "text";

  getDb()
    .prepare(
      `INSERT INTO chat_messages (
         message_id, session_id, user_id, role, content_type, content,
         metadata, client_message_id, created_at
       ) VALUES (
         @message_id, @session_id, @user_id, @role, @content_type, @content,
         @metadata, @client_message_id, @created_at
       )`
    )
    .run({
      message_id,
      session_id: input.session_id,
      user_id: input.user_id,
      role: input.role,
      content_type,
      content: input.content,
      metadata: JSON.stringify(input.metadata ?? {}),
      client_message_id: input.client_message_id ?? null,
      created_at,
    });

  getDb()
    .prepare(
      `UPDATE chat_sessions
       SET last_message_at = @last_message_at,
           last_message_preview = @preview,
           message_count = message_count + 1
       WHERE session_id = @session_id`
    )
    .run({
      session_id: input.session_id,
      last_message_at: created_at,
      preview: previewText(input.content, content_type),
    });

  return mapMessage(
    getDb()
      .prepare(`SELECT * FROM chat_messages WHERE message_id = ?`)
      .get(message_id) as Parameters<typeof mapMessage>[0]
  );
}

export function findMessageByClientId(
  sessionId: string,
  clientMessageId: string
): ChatMessage | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM chat_messages WHERE session_id = ? AND client_message_id = ?`
    )
    .get(sessionId, clientMessageId) as Parameters<typeof mapMessage>[0] | undefined;
  return row ? mapMessage(row) : null;
}

export function getAssistantStatus(userId: string): {
  enabled: boolean;
  active_session_id: string | null;
  unread_count: number;
} {
  const session = findResumableSession(userId);
  return {
    enabled: process.env.ASSISTANT_ENABLED !== "false",
    active_session_id: session?.session_id ?? null,
    unread_count: 0,
  };
}

export function getChatMessage(
  sessionId: string,
  messageId: string,
  userId: string
): ChatMessage | null {
  const session = getSessionById(sessionId, userId);
  if (!session) {
    return null;
  }

  const row = getDb()
    .prepare(`SELECT * FROM chat_messages WHERE message_id = ? AND session_id = ?`)
    .get(messageId, sessionId) as Parameters<typeof mapMessage>[0] | undefined;

  return row ? mapMessage(row) : null;
}

export function updateChatMessageContent(messageId: string, content: string): void {
  getDb()
    .prepare(`UPDATE chat_messages SET content = ? WHERE message_id = ?`)
    .run(content, messageId);
}

export function updateChatMessageMetadata(
  messageId: string,
  metadata: Record<string, unknown>
): void {
  getDb()
    .prepare(`UPDATE chat_messages SET metadata = ? WHERE message_id = ?`)
    .run(JSON.stringify(metadata), messageId);
}

export function logChatTool(input: {
  session_id: string;
  message_id?: string | null;
  tool_name: string;
  request_json: Record<string, unknown>;
  response_json: Record<string, unknown>;
  status: "ok" | "error" | "pending_confirm";
  duration_ms?: number;
}): void {
  const tool_log_id = randomUUID().replace(/-/g, "").slice(0, 16);
  getDb()
    .prepare(
      `INSERT INTO chat_tool_logs (
         tool_log_id, session_id, message_id, tool_name,
         request_json, response_json, status, duration_ms, created_at
       ) VALUES (
         @tool_log_id, @session_id, @message_id, @tool_name,
         @request_json, @response_json, @status, @duration_ms, @created_at
       )`
    )
    .run({
      tool_log_id,
      session_id: input.session_id,
      message_id: input.message_id ?? null,
      tool_name: input.tool_name,
      request_json: JSON.stringify(input.request_json),
      response_json: JSON.stringify(input.response_json),
      status: input.status,
      duration_ms: input.duration_ms ?? null,
      created_at: nowIso(),
    });
}
