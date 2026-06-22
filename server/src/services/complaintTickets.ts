import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getPilotStoreId, getProductPriceSnapshot } from "./priceEvents.js";
import { listPosPurchases, type PosPurchase } from "./posMember.js";
import { productExists } from "./products.js";
import {
  notifyComplaintApproved,
  notifyComplaintManagerPending,
  notifyComplaintSubmitted,
  notifyComplaintRejected,
} from "./complaintNotifications.js";

export const COMPLAINT_TYPES = [
  "damaged",
  "spoiled",
  "expired",
  "wrong_item",
  "short_weight",
  "other",
] as const;

export type ComplaintType = (typeof COMPLAINT_TYPES)[number];

export type ComplaintStatus =
  | "submitted"
  | "pending_evidence"
  | "pending_manager"
  | "pending_human"
  | "approved"
  | "rejected"
  | "redeemed"
  | "expired"
  | "cancelled"
  | "closed";

export type ResolutionPath = "self_service" | "manager" | "human";

const FOOD_SAFETY_KEYWORDS = ["过敏", "送医", "住院", "中毒", "小孩食用"];

const SELF_SERVICE_LIMIT = 3;
const SELF_SERVICE_WINDOW_DAYS = 30;
const MAX_ACTIVE_TICKETS = 3;
const REDEEM_CODE_TTL_DAYS = 7;
const REDEEM_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export interface ComplaintEvidence {
  evidence_id: string;
  ticket_id: string;
  image_url: string;
  uploaded_at: string;
}

export interface ComplaintRedeemCode {
  redeem_code_id: string;
  ticket_id: string;
  user_id: string;
  code: string;
  status: "active" | "redeemed" | "expired" | "revoked";
  store_id: string;
  expires_at: string;
  issued_at: string;
}

export interface ComplaintTicket {
  ticket_id: string;
  user_id: string;
  chat_session_id: string | null;
  store_id: string;
  complaint_type: ComplaintType;
  severity: "normal" | "food_safety";
  description: string;
  product_id: string | null;
  product_name: string;
  purchase_id: string | null;
  claimed_amount_yuan: number;
  amount_verified: boolean;
  resolution_path: ResolutionPath;
  status: ComplaintStatus;
  redeem_code_id: string | null;
  manager_note: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_reason: string | null;
  satisfaction_score: number | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  evidence?: ComplaintEvidence[];
  redeem_code?: ComplaintRedeemCode | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateTicketId(): string {
  return `CT${Date.now().toString(36).toUpperCase()}${randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

function generateRedeemCodeId(): string {
  return `CR${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

function generateHHCode(): string {
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += REDEEM_ALPHABET[Math.floor(Math.random() * REDEEM_ALPHABET.length)];
  }
  return `HH${suffix}`;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isValidComplaintType(value: string): value is ComplaintType {
  return (COMPLAINT_TYPES as readonly string[]).includes(value);
}

export function detectFoodSafety(description: string): boolean {
  const text = description.toLowerCase();
  return FOOD_SAFETY_KEYWORDS.some((keyword) =>
    text.includes(keyword.toLowerCase())
  );
}

function parsePurchaseRow(row: {
  purchase_id: string;
  total_amount: number;
  product_ids: string;
}): { product_ids: string[]; total_amount: number } {
  let product_ids: string[] = [];
  try {
    product_ids = JSON.parse(row.product_ids) as string[];
  } catch {
    product_ids = [];
  }
  return { product_ids, total_amount: row.total_amount };
}

export function estimateClaimedAmount(input: {
  purchase_id?: string | null;
  product_id?: string | null;
  user_id: string;
}): { amount: number; verified: boolean; purchase_id: string | null } {
  if (!input.purchase_id || !input.product_id) {
    return { amount: 0, verified: false, purchase_id: input.purchase_id ?? null };
  }

  const row = getDb()
    .prepare(
      `SELECT purchase_id, total_amount, product_ids FROM pos_purchases
       WHERE purchase_id = ? AND user_id = ?`
    )
    .get(input.purchase_id, input.user_id) as
    | { purchase_id: string; total_amount: number; product_ids: string }
    | undefined;

  if (!row) {
    return { amount: 0, verified: false, purchase_id: input.purchase_id };
  }

  const { product_ids, total_amount } = parsePurchaseRow(row);
  if (!product_ids.includes(input.product_id)) {
    return { amount: 0, verified: false, purchase_id: input.purchase_id };
  }

  if (product_ids.length === 1) {
    const snap = getProductPriceSnapshot(input.product_id);
    return {
      amount: roundMoney(snap?.price ?? total_amount),
      verified: true,
      purchase_id: input.purchase_id,
    };
  }

  const prices = product_ids.map((id) => getProductPriceSnapshot(id)?.price ?? 0);
  const sumPrices = prices.reduce((sum, p) => sum + p, 0);
  if (sumPrices <= 0) {
    return { amount: 0, verified: false, purchase_id: input.purchase_id };
  }

  const index = product_ids.indexOf(input.product_id);
  const share = prices[index] / sumPrices;
  return {
    amount: roundMoney(total_amount * share),
    verified: true,
    purchase_id: input.purchase_id,
  };
}

export function countSelfServiceRedemptions(userId: string, days = 30): number {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM complaint_tickets
       WHERE user_id = ?
         AND resolution_path = 'self_service'
         AND status IN ('approved', 'redeemed', 'closed')
         AND created_at >= ?`
    )
    .get(userId, since) as { n: number };
  return row.n;
}

export function resolvePath(input: {
  severity: "normal" | "food_safety";
  amount_verified: boolean;
  claimed_amount_yuan: number;
  user_id: string;
}): ResolutionPath {
  if (input.severity === "food_safety") {
    return "human";
  }
  if (!input.amount_verified) {
    return "manager";
  }
  if (input.claimed_amount_yuan >= 100) {
    return "manager";
  }
  if (countSelfServiceRedemptions(input.user_id) >= SELF_SERVICE_LIMIT) {
    return "manager";
  }
  return "self_service";
}

function recordTicketEvent(input: {
  ticket_id: string;
  from_status: ComplaintStatus | null;
  to_status: ComplaintStatus;
  actor_type: "user" | "agent" | "admin" | "pos" | "system";
  actor_id?: string | null;
  note?: string | null;
  metadata?: Record<string, unknown>;
}): void {
  getDb()
    .prepare(
      `INSERT INTO complaint_ticket_events (
         event_id, ticket_id, from_status, to_status,
         actor_type, actor_id, note, metadata, created_at
       ) VALUES (
         @event_id, @ticket_id, @from_status, @to_status,
         @actor_type, @actor_id, @note, @metadata, @created_at
       )`
    )
    .run({
      event_id: randomUUID().replace(/-/g, "").slice(0, 16),
      ticket_id: input.ticket_id,
      from_status: input.from_status,
      to_status: input.to_status,
      actor_type: input.actor_type,
      actor_id: input.actor_id ?? null,
      note: input.note ?? null,
      metadata: JSON.stringify(input.metadata ?? {}),
      created_at: nowIso(),
    });
}

function mapTicket(row: Record<string, unknown>): ComplaintTicket {
  return {
    ticket_id: row.ticket_id as string,
    user_id: row.user_id as string,
    chat_session_id: (row.chat_session_id as string | null) ?? null,
    store_id: row.store_id as string,
    complaint_type: row.complaint_type as ComplaintType,
    severity: row.severity as "normal" | "food_safety",
    description: row.description as string,
    product_id: (row.product_id as string | null) ?? null,
    product_name: row.product_name as string,
    purchase_id: (row.purchase_id as string | null) ?? null,
    claimed_amount_yuan: row.claimed_amount_yuan as number,
    amount_verified: (row.amount_verified as number) === 1,
    resolution_path: row.resolution_path as ResolutionPath,
    status: row.status as ComplaintStatus,
    redeem_code_id: (row.redeem_code_id as string | null) ?? null,
    manager_note: (row.manager_note as string | null) ?? null,
    approved_by: (row.approved_by as string | null) ?? null,
    approved_at: (row.approved_at as string | null) ?? null,
    rejected_reason: (row.rejected_reason as string | null) ?? null,
    satisfaction_score: (row.satisfaction_score as number | null) ?? null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    closed_at: (row.closed_at as string | null) ?? null,
  };
}

function loadEvidence(ticketId: string): ComplaintEvidence[] {
  return getDb()
    .prepare(
      `SELECT evidence_id, ticket_id, image_url, uploaded_at
       FROM complaint_evidence WHERE ticket_id = ?
       ORDER BY uploaded_at ASC`
    )
    .all(ticketId) as ComplaintEvidence[];
}

function loadRedeemCode(redeemCodeId: string | null): ComplaintRedeemCode | null {
  if (!redeemCodeId) {
    return null;
  }
  const row = getDb()
    .prepare(`SELECT * FROM complaint_redeem_codes WHERE redeem_code_id = ?`)
    .get(redeemCodeId) as ComplaintRedeemCode | undefined;
  return row ?? null;
}

export function getComplaintTicket(
  ticketId: string,
  userId?: string
): ComplaintTicket | null {
  const row = getDb()
    .prepare(`SELECT * FROM complaint_tickets WHERE ticket_id = ?`)
    .get(ticketId) as Record<string, unknown> | undefined;

  if (!row) {
    return null;
  }
  if (userId && row.user_id !== userId) {
    return null;
  }

  const ticket = mapTicket(row);
  ticket.evidence = loadEvidence(ticketId);
  ticket.redeem_code = loadRedeemCode(ticket.redeem_code_id);
  return ticket;
}

export function listComplaintTickets(userId: string, limit = 20): ComplaintTicket[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM complaint_tickets WHERE user_id = ?
       ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, Math.min(limit, 50)) as Record<string, unknown>[];

  return rows.map((row) => {
    const ticket = mapTicket(row);
    ticket.evidence = loadEvidence(ticket.ticket_id);
    ticket.redeem_code = loadRedeemCode(ticket.redeem_code_id);
    return ticket;
  });
}

function assertCanCreateTicket(userId: string, purchaseId: string | null, productId: string | null): void {
  const active = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM complaint_tickets
       WHERE user_id = ? AND status IN (
         'submitted', 'pending_evidence', 'pending_manager', 'pending_human', 'approved'
       )`
    )
    .get(userId) as { n: number };

  if (active.n >= MAX_ACTIVE_TICKETS) {
    throw new Error(`进行中的工单已达上限（${MAX_ACTIVE_TICKETS}）`);
  }

  if (purchaseId && productId) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const dup = getDb()
      .prepare(
        `SELECT ticket_id FROM complaint_tickets
         WHERE user_id = ? AND purchase_id = ? AND product_id = ?
           AND status NOT IN ('cancelled', 'rejected', 'expired')
           AND created_at >= ?`
      )
      .get(userId, purchaseId, productId, since) as { ticket_id: string } | undefined;
    if (dup) {
      throw new Error("7 天内已有同一商品的工单");
    }
  }
}

function issueRedeemCode(ticket: ComplaintTicket): ComplaintRedeemCode {
  const issued_at = nowIso();
  const expires_at = new Date(
    Date.now() + REDEEM_CODE_TTL_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  const redeem_code_id = generateRedeemCodeId();
  let code = generateHHCode();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      getDb()
        .prepare(
          `INSERT INTO complaint_redeem_codes (
             redeem_code_id, ticket_id, user_id, code, status,
             store_id, expires_at, issued_at
           ) VALUES (
             @redeem_code_id, @ticket_id, @user_id, @code, 'active',
             @store_id, @expires_at, @issued_at
           )`
        )
        .run({
          redeem_code_id,
          ticket_id: ticket.ticket_id,
          user_id: ticket.user_id,
          code,
          store_id: ticket.store_id,
          expires_at,
          issued_at,
        });
      break;
    } catch {
      code = generateHHCode();
    }
  }

  getDb()
    .prepare(`UPDATE complaint_tickets SET redeem_code_id = ? WHERE ticket_id = ?`)
    .run(redeem_code_id, ticket.ticket_id);

  return loadRedeemCode(redeem_code_id)!;
}

function transitionTicket(
  ticketId: string,
  toStatus: ComplaintStatus,
  actor: { type: "user" | "agent" | "admin" | "pos" | "system"; id?: string | null },
  note?: string | null
): ComplaintTicket {
  const current = getComplaintTicket(ticketId);
  if (!current) {
    throw new Error("工单不存在");
  }

  const updated_at = nowIso();
  getDb()
    .prepare(`UPDATE complaint_tickets SET status = ?, updated_at = ? WHERE ticket_id = ?`)
    .run(toStatus, updated_at, ticketId);

  recordTicketEvent({
    ticket_id: ticketId,
    from_status: current.status,
    to_status: toStatus,
    actor_type: actor.type,
    actor_id: actor.id ?? null,
    note,
  });

  const ticket = getComplaintTicket(ticketId)!;
  if (toStatus === "pending_human" && ticket.chat_session_id) {
    getDb()
      .prepare(
        `UPDATE chat_sessions SET handoff_status = 'pending'
         WHERE session_id = ? AND handoff_status = 'none'`
      )
      .run(ticket.chat_session_id);
  }

  return ticket;
}

function processSubmittedTicket(ticketId: string): ComplaintTicket {
  let ticket = getComplaintTicket(ticketId);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  const evidence = loadEvidence(ticketId);
  if (evidence.length === 0) {
    return transitionTicket(ticketId, "pending_evidence", { type: "system" });
  }

  if (ticket.severity === "food_safety") {
    return transitionTicket(ticketId, "pending_human", { type: "system" });
  }

  if (ticket.resolution_path === "manager" || ticket.resolution_path === "human") {
    const status =
      ticket.resolution_path === "human" ? "pending_human" : "pending_manager";
    return transitionTicket(ticketId, status, { type: "system" });
  }

  ticket = transitionTicket(ticketId, "approved", { type: "system" });
  issueRedeemCode(ticket);
  return getComplaintTicket(ticketId)!;
}

export function createComplaintTicket(input: {
  user_id: string;
  complaint_type: ComplaintType;
  description: string;
  product_id?: string | null;
  product_name: string;
  purchase_id?: string | null;
  chat_session_id?: string | null;
  evidence_image_urls?: string[];
  store_id?: string;
}): ComplaintTicket {
  assertCanCreateTicket(
    input.user_id,
    input.purchase_id ?? null,
    input.product_id ?? null
  );

  const severity = detectFoodSafety(input.description) ? "food_safety" : "normal";
  const estimate = estimateClaimedAmount({
    user_id: input.user_id,
    purchase_id: input.purchase_id ?? null,
    product_id: input.product_id ?? null,
  });

  const resolution_path = resolvePath({
    severity,
    amount_verified: estimate.verified,
    claimed_amount_yuan: estimate.amount,
    user_id: input.user_id,
  });

  const ticket_id = generateTicketId();
  const created_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO complaint_tickets (
         ticket_id, user_id, chat_session_id, store_id, complaint_type, severity,
         description, product_id, product_name, purchase_id,
         claimed_amount_yuan, amount_verified, resolution_path, status,
         created_at, updated_at
       ) VALUES (
         @ticket_id, @user_id, @chat_session_id, @store_id, @complaint_type, @severity,
         @description, @product_id, @product_name, @purchase_id,
         @claimed_amount_yuan, @amount_verified, @resolution_path, 'submitted',
         @created_at, @updated_at
       )`
    )
    .run({
      ticket_id,
      user_id: input.user_id,
      chat_session_id: input.chat_session_id ?? null,
      store_id: input.store_id ?? getPilotStoreId(),
      complaint_type: input.complaint_type,
      severity,
      description: input.description.trim(),
      product_id: input.product_id ?? null,
      product_name: input.product_name.trim(),
      purchase_id: estimate.purchase_id,
      claimed_amount_yuan: estimate.amount,
      amount_verified: estimate.verified ? 1 : 0,
      resolution_path,
      created_at,
      updated_at: created_at,
    });

  recordTicketEvent({
    ticket_id,
    from_status: null,
    to_status: "submitted",
    actor_type: "user",
    actor_id: input.user_id,
  });

  for (const image_url of input.evidence_image_urls ?? []) {
    addComplaintEvidence(ticket_id, input.user_id, image_url);
  }

  return notifyAfterSubmit(processSubmittedTicket(ticket_id));
}

function notifyAfterSubmit(ticket: ComplaintTicket): ComplaintTicket {
  notifyComplaintSubmitted(ticket);
  if (
    ticket.status === "pending_manager" ||
    ticket.status === "pending_human"
  ) {
    notifyComplaintManagerPending(ticket);
  } else if (ticket.status === "approved" && ticket.redeem_code?.code) {
    notifyComplaintApproved(ticket, ticket.redeem_code.code);
  }
  return ticket;
}

export function addComplaintEvidence(
  ticketId: string,
  userId: string,
  imageUrl: string
): ComplaintEvidence {
  const ticket = getComplaintTicket(ticketId, userId);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  if (!["submitted", "pending_evidence"].includes(ticket.status)) {
    throw new Error("当前状态不可补充凭证");
  }

  const evidence_id = randomUUID().replace(/-/g, "").slice(0, 16);
  const uploaded_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO complaint_evidence (evidence_id, ticket_id, image_url, uploaded_at)
       VALUES (@evidence_id, @ticket_id, @image_url, @uploaded_at)`
    )
    .run({ evidence_id, ticket_id: ticketId, image_url: imageUrl, uploaded_at });

  if (ticket.status === "pending_evidence") {
    getDb()
      .prepare(`UPDATE complaint_tickets SET status = 'submitted', updated_at = ? WHERE ticket_id = ?`)
      .run(uploaded_at, ticketId);
    processSubmittedTicket(ticketId);
  }

  return { evidence_id, ticket_id: ticketId, image_url: imageUrl, uploaded_at };
}

export function cancelComplaintTicket(ticketId: string, userId: string): ComplaintTicket {
  const ticket = getComplaintTicket(ticketId, userId);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  const cancellable: ComplaintStatus[] = [
    "submitted",
    "pending_evidence",
    "pending_manager",
    "pending_human",
  ];
  if (!cancellable.includes(ticket.status)) {
    throw new Error("当前状态不可撤销");
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE complaint_tickets SET status = 'cancelled', updated_at = ?, closed_at = ?
       WHERE ticket_id = ?`
    )
    .run(updated_at, updated_at, ticketId);

  recordTicketEvent({
    ticket_id: ticketId,
    from_status: ticket.status,
    to_status: "cancelled",
    actor_type: "user",
    actor_id: userId,
  });

  return getComplaintTicket(ticketId, userId)!;
}

export function submitComplaintSatisfaction(input: {
  ticket_id: string;
  user_id: string;
  score: number;
  comment?: string;
}): ComplaintTicket {
  if (!Number.isInteger(input.score) || input.score < 1 || input.score > 5) {
    throw new Error("score 必须是 1–5 的整数");
  }

  const ticket = getComplaintTicket(input.ticket_id, input.user_id);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  const closable: ComplaintStatus[] = ["redeemed", "rejected", "expired", "approved"];
  if (!closable.includes(ticket.status) && ticket.status !== "closed") {
    throw new Error("当前状态不可评价");
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE complaint_tickets
       SET satisfaction_score = ?, status = 'closed', updated_at = ?, closed_at = ?
       WHERE ticket_id = ?`
    )
    .run(input.score, updated_at, updated_at, input.ticket_id);

  recordTicketEvent({
    ticket_id: input.ticket_id,
    from_status: ticket.status,
    to_status: "closed",
    actor_type: "user",
    actor_id: input.user_id,
    note: input.comment ?? null,
  });

  return getComplaintTicket(input.ticket_id, input.user_id)!;
}

export function approveComplaintTicket(input: {
  ticket_id: string;
  approved_by: string;
  note?: string | null;
}): ComplaintTicket {
  const ticket = getComplaintTicket(input.ticket_id);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  if (!["pending_manager", "pending_human"].includes(ticket.status)) {
    throw new Error("当前状态不可批准");
  }

  const approved_at = nowIso();
  getDb()
    .prepare(
      `UPDATE complaint_tickets
       SET status = 'approved', approved_by = ?, approved_at = ?, manager_note = ?, updated_at = ?
       WHERE ticket_id = ?`
    )
    .run(
      input.approved_by,
      approved_at,
      input.note ?? null,
      approved_at,
      input.ticket_id
    );

  recordTicketEvent({
    ticket_id: input.ticket_id,
    from_status: ticket.status,
    to_status: "approved",
    actor_type: "admin",
    actor_id: input.approved_by,
    note: input.note ?? null,
  });

  issueRedeemCode(getComplaintTicket(input.ticket_id)!);
  const approved = getComplaintTicket(input.ticket_id)!;
  if (approved.redeem_code?.code) {
    notifyComplaintApproved(approved, approved.redeem_code.code);
  }
  return approved;
}

export function rejectComplaintTicket(input: {
  ticket_id: string;
  rejected_by: string;
  reason: string;
}): ComplaintTicket {
  const ticket = getComplaintTicket(input.ticket_id);
  if (!ticket) {
    throw new Error("工单不存在");
  }

  if (!["pending_manager", "pending_human"].includes(ticket.status)) {
    throw new Error("当前状态不可驳回");
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE complaint_tickets
       SET status = 'rejected', rejected_reason = ?, approved_by = ?, updated_at = ?, closed_at = ?
       WHERE ticket_id = ?`
    )
    .run(input.reason, input.rejected_by, updated_at, updated_at, input.ticket_id);

  recordTicketEvent({
    ticket_id: input.ticket_id,
    from_status: ticket.status,
    to_status: "rejected",
    actor_type: "admin",
    actor_id: input.rejected_by,
    note: input.reason,
  });

  const rejected = getComplaintTicket(input.ticket_id)!;
  notifyComplaintRejected(rejected);
  return rejected;
}

export function matchRecentPurchase(input: {
  user_id: string;
  product_id?: string | null;
  limit?: number;
}): PosPurchase[] {
  const purchases = listPosPurchases(input.user_id, input.limit ?? 10);
  if (!input.product_id) {
    return purchases;
  }
  return purchases.filter((p) => p.product_ids.includes(input.product_id!));
}

export function getProductByIdOrThrow(productId: string): {
  product_id: string;
  product_name: string;
  price: number;
} {
  if (!productExists(productId)) {
    throw new Error(`商品 ${productId} 不存在`);
  }
  const row = getDb()
    .prepare(`SELECT product_id, product_name, price FROM products WHERE product_id = ?`)
    .get(productId) as { product_id: string; product_name: string; price: number };
  return row;
}
