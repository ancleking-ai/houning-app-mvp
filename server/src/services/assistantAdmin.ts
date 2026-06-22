import { getDb } from "../db/connection.js";
import {
  appendChatMessage,
  getSessionById,
  listChatMessages,
  type ChatMessage,
  type ChatSession,
} from "./chatSessions.js";
import { getUserById } from "./users.js";
import type { ComplaintStatus } from "./complaintTickets.js";

export type AdminAssistantInboxReason =
  | "complaint_pending_human"
  | "handoff_pending"
  | "handoff_awaiting_reply";

export interface AdminAssistantInboxItem {
  session_id: string;
  user_id: string;
  member_name: string | null;
  phone_masked: string | null;
  handoff_status: string;
  assigned_admin: string | null;
  last_message_at: string;
  last_message_preview: string;
  message_count: number;
  entry_page: string;
  reasons: AdminAssistantInboxReason[];
  complaint_ticket_id: string | null;
  complaint_product_name: string | null;
  complaint_status: ComplaintStatus | null;
  awaiting_reply: boolean;
  priority: number;
}

export interface AdminChatSessionView {
  session: ChatSession & {
    handoff_status: string;
    assigned_admin: string | null;
    member_name: string | null;
    phone_masked: string | null;
  };
  messages: ChatMessage[];
}

function maskPhone(phone: string | null): string | null {
  if (!phone) {
    return null;
  }
  if (phone.length < 7) {
    return phone;
  }
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function readHandoff(session: ChatSession): {
  handoff_status: string;
  assigned_admin: string | null;
} {
  const row = getDb()
    .prepare(`SELECT handoff_status, assigned_admin FROM chat_sessions WHERE session_id = ?`)
    .get(session.session_id) as
    | { handoff_status: string; assigned_admin: string | null }
    | undefined;
  return {
    handoff_status: row?.handoff_status ?? "none",
    assigned_admin: row?.assigned_admin ?? null,
  };
}

function isSessionAwaitingReply(sessionId: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT role FROM chat_messages
       WHERE session_id = ? AND role IN ('user', 'assistant')
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(sessionId) as { role: string } | undefined;
  return row?.role === "user";
}

function loadComplaintLinks(): Map<
  string,
  { ticket_id: string; product_name: string; status: ComplaintStatus }
> {
  const rows = getDb()
    .prepare(
      `SELECT ticket_id, chat_session_id, product_name, status
       FROM complaint_tickets
       WHERE chat_session_id IS NOT NULL
         AND status IN ('pending_human', 'pending_manager', 'submitted', 'pending_evidence')`
    )
    .all() as {
    ticket_id: string;
    chat_session_id: string;
    product_name: string;
    status: ComplaintStatus;
  }[];

  const map = new Map<
    string,
    { ticket_id: string; product_name: string; status: ComplaintStatus }
  >();
  for (const row of rows) {
    map.set(row.chat_session_id, {
      ticket_id: row.ticket_id,
      product_name: row.product_name,
      status: row.status,
    });
  }
  return map;
}

function buildInboxItem(input: {
  session: ChatSession;
  handoff_status: string;
  assigned_admin: string | null;
  member_name: string | null;
  phone: string | null;
  complaint?: { ticket_id: string; product_name: string; status: ComplaintStatus } | null;
  filter: "queue" | "human" | "all";
}): AdminAssistantInboxItem | null {
  const awaiting_reply =
    input.handoff_status === "human" && isSessionAwaitingReply(input.session.session_id);

  const reasons: AdminAssistantInboxReason[] = [];
  if (input.complaint?.status === "pending_human") {
    reasons.push("complaint_pending_human");
  }
  if (input.handoff_status === "pending") {
    reasons.push("handoff_pending");
  }
  if (awaiting_reply) {
    reasons.push("handoff_awaiting_reply");
  }

  const inQueue =
    input.complaint?.status === "pending_human" ||
    input.handoff_status === "pending" ||
    awaiting_reply;

  if (input.filter === "queue" && !inQueue) {
    return null;
  }
  if (input.filter === "human" && input.handoff_status !== "human") {
    return null;
  }

  let priority = 0;
  if (input.complaint?.status === "pending_human") priority += 100;
  if (input.handoff_status === "pending") priority += 80;
  if (awaiting_reply) priority += 60;

  return {
    session_id: input.session.session_id,
    user_id: input.session.user_id,
    member_name: input.member_name,
    phone_masked: maskPhone(input.phone),
    handoff_status: input.handoff_status,
    assigned_admin: input.assigned_admin,
    last_message_at: input.session.last_message_at,
    last_message_preview: input.session.last_message_preview,
    message_count: input.session.message_count,
    entry_page: input.session.entry_page,
    reasons,
    complaint_ticket_id: input.complaint?.ticket_id ?? null,
    complaint_product_name: input.complaint?.product_name ?? null,
    complaint_status: input.complaint?.status ?? null,
    awaiting_reply,
    priority,
  };
}

export function listAdminAssistantInbox(input?: {
  filter?: "queue" | "human" | "all";
  limit?: number;
}): AdminAssistantInboxItem[] {
  const filter = input?.filter ?? "queue";
  const limit = Math.min(input?.limit ?? 50, 100);
  const complaintLinks = loadComplaintLinks();

  const sessionIds = new Set<string>();
  if (filter === "queue" || filter === "human") {
    const handoffRows = getDb()
      .prepare(
        `SELECT session_id FROM chat_sessions
         WHERE status != 'deleted' AND handoff_status IN ('pending', 'human')`
      )
      .all() as { session_id: string }[];
    for (const row of handoffRows) {
      sessionIds.add(row.session_id);
    }
    for (const [sessionId, complaint] of complaintLinks) {
      if (complaint.status === "pending_human") {
        sessionIds.add(sessionId);
      }
    }
  }

  type SessionRow = {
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
    handoff_status: string;
    assigned_admin: string | null;
    wechat_nickname: string | null;
    phone: string | null;
  };

  let rows: SessionRow[];

  if (filter === "all") {
    rows = getDb()
      .prepare(
        `SELECT s.*, u.wechat_nickname, u.phone
         FROM chat_sessions s
         LEFT JOIN users u ON u.user_id = s.user_id
         WHERE s.status != 'deleted'
         ORDER BY s.last_message_at DESC
         LIMIT ?`
      )
      .all(limit) as SessionRow[];
  } else {
    if (sessionIds.size === 0) {
      return [];
    }
    const placeholders = [...sessionIds].map(() => "?").join(", ");
    rows = getDb()
      .prepare(
        `SELECT s.*, u.wechat_nickname, u.phone
         FROM chat_sessions s
         LEFT JOIN users u ON u.user_id = s.user_id
         WHERE s.session_id IN (${placeholders}) AND s.status != 'deleted'`
      )
      .all(...sessionIds) as SessionRow[];
  }

  const items: AdminAssistantInboxItem[] = [];
  for (const row of rows) {
    const session = getSessionById(row.session_id);
    if (!session) continue;

    const item = buildInboxItem({
      session,
      handoff_status: row.handoff_status ?? "none",
      assigned_admin: row.assigned_admin ?? null,
      member_name: row.wechat_nickname ?? null,
      phone: row.phone ?? null,
      complaint: complaintLinks.get(row.session_id) ?? null,
      filter,
    });
    if (item) {
      items.push(item);
    }
  }

  items.sort((a, b) => {
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return b.last_message_at.localeCompare(a.last_message_at);
  });

  return items.slice(0, limit);
}

export function countAdminAssistantInbox(): number {
  return listAdminAssistantInbox({ filter: "queue", limit: 100 }).length;
}

export function getAdminChatSessionView(sessionId: string): AdminChatSessionView | null {
  const session = getSessionById(sessionId);
  if (!session) {
    return null;
  }

  const user = getUserById(session.user_id);
  const handoff = readHandoff(session);

  const messages = listChatMessages(sessionId, session.user_id, {
    limit: 100,
    includeSystem: true,
  });

  return {
    session: {
      ...session,
      ...handoff,
      member_name: user?.wechat_nickname ?? null,
      phone_masked: maskPhone(user?.phone ?? null),
    },
    messages,
  };
}

export function appendAdminHumanReply(input: {
  session_id: string;
  admin_id: string;
  content: string;
}): ChatMessage {
  const session = getSessionById(input.session_id);
  if (!session) {
    throw new Error("会话不存在");
  }

  const trimmed = input.content.trim();
  if (!trimmed) {
    throw new Error("回复内容不能为空");
  }

  getDb()
    .prepare(
      `UPDATE chat_sessions
       SET handoff_status = 'human', assigned_admin = ?
       WHERE session_id = ?`
    )
    .run(input.admin_id, input.session_id);

  return appendChatMessage({
    session_id: input.session_id,
    user_id: session.user_id,
    role: "assistant",
    content_type: "text",
    content: trimmed,
    metadata: {
      human_agent: true,
      admin_id: input.admin_id,
    },
  });
}
