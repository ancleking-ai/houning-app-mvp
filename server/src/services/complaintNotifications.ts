import { createNotification } from "./notifications.js";
import type { ComplaintTicket } from "./complaintTickets.js";import { getUserById } from "./users.js";
import { getDb } from "../db/connection.js";

function isPriceAlertEnabled(userId: string): boolean {
  const row = getDb()
    .prepare(`SELECT price_alert_enabled FROM users WHERE user_id = ?`)
    .get(userId) as { price_alert_enabled: number } | undefined;
  return row?.price_alert_enabled !== 0;
}

export function createPriceWatchNotification(input: {
  userId: string;
  watchId: string;
  productId: string;
  productName: string;
  watchType: string;
  targetPrice: number | null;
  triggeredPrice: number;
}): void {
  if (!isPriceAlertEnabled(input.userId)) {
    return;
  }

  const targetLabel =
    input.watchType === "on_sale_enter"
      ? "进入特价"
      : input.targetPrice != null
        ? `≤ ¥${input.targetPrice.toFixed(2)}`
        : "";

  createNotification({
    userId: input.userId,
    eventType: "price_watch_triggered",
    title: "价格提醒",
    body: `${input.productName} 已降至 ¥${input.triggeredPrice.toFixed(2)}${targetLabel ? `（条件：${targetLabel}）` : ""}`,
    payload: {
      link_path: "/",
      assistant_open: true,
      assistant_notify: {
        product_id: input.productId,
        product_name: input.productName,
        watch_id: input.watchId,
        triggered_price: input.triggeredPrice,
        target_price: input.targetPrice ?? undefined,
      },
      watch_id: input.watchId,
      product_id: input.productId,
      triggered_price: input.triggeredPrice,
      target_price: input.targetPrice ?? undefined,
    },
    bypassListPushCheck: true,
  });
}

export function notifyComplaintSubmitted(ticket: ComplaintTicket): void {
  createNotification({
    userId: ticket.user_id,
    eventType: "complaint_submitted",
    title: "客诉已提交",
    body: `我们已收到关于「${ticket.product_name}」的反馈，正在处理中。`,
    payload: {
      link_path: "/",
      assistant_open: true,
      assistant_notify: {
        ticket_id: ticket.ticket_id,
      },
      ticket_id: ticket.ticket_id,
    },
    bypassListPushCheck: true,
  });
}

export function notifyComplaintApproved(ticket: ComplaintTicket, code: string): void {
  createNotification({
    userId: ticket.user_id,
    eventType: "complaint_approved",
    title: "换货码已生成",
    body: `请凭换货码 ${code} 在 7 日内到店服务台换货。`,
    payload: {
      link_path: "/",
      assistant_open: true,
      assistant_notify: {
        ticket_id: ticket.ticket_id,
      },
      ticket_id: ticket.ticket_id,
    },
    bypassListPushCheck: true,
  });
}

export function notifyComplaintRejected(ticket: ComplaintTicket): void {
  createNotification({
    userId: ticket.user_id,
    eventType: "complaint_rejected",
    title: "客诉未通过",
    body: ticket.rejected_reason ?? "店长已驳回您的申请，如有疑问请联系门店。",
    payload: {
      link_path: "/",
      assistant_open: true,
      assistant_notify: {
        ticket_id: ticket.ticket_id,
      },
      ticket_id: ticket.ticket_id,
    },
    bypassListPushCheck: true,
  });
}

export function notifyComplaintRedeemed(ticket: ComplaintTicket): void {
  createNotification({
    userId: ticket.user_id,
    eventType: "complaint_redeemed",
    title: "换货已完成",
    body: `「${ticket.product_name}」换货已核销，感谢您对厚宁超市的支持。`,
    payload: {
      link_path: "/",
      assistant_open: true,
      assistant_notify: {
        ticket_id: ticket.ticket_id,
      },
      ticket_id: ticket.ticket_id,
    },
    bypassListPushCheck: true,
  });
}

export function notifyComplaintManagerPending(ticket: ComplaintTicket): void {
  if (ticket.resolution_path !== "manager" && ticket.resolution_path !== "human") {
    return;
  }
  createNotification({
    userId: ticket.user_id,
    eventType: "complaint_manager_pending",
    title: "已提交店长处理",
    body: "您的申请需要店长审批，预计 24 小时内联系您。",
    payload: {
      link_path: "/",
      assistant_open: true,
      assistant_notify: {
        ticket_id: ticket.ticket_id,
      },
      ticket_id: ticket.ticket_id,
    },
    bypassListPushCheck: true,
  });
}

export function logManagerSlaOverdue(ticketId: string): void {
  const ticket = getDb()
    .prepare(`SELECT ticket_id, user_id, product_name FROM complaint_tickets WHERE ticket_id = ?`)
    .get(ticketId) as { ticket_id: string; user_id: string; product_name: string } | undefined;
  if (!ticket) {
    return;
  }
  console.log(
    `[complaint-sla] 工单 ${ticketId}（${ticket.product_name}）待店长处理已超过 24 小时`
  );
}
