import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getUserById } from "./users.js";
import {
  buildShoppingListTemplate,
  sendWechatTemplateMessage,
} from "./wechatMock.js";
import { getWechatTouser } from "./wechatAuth.js";

export type NotificationEventType =
  | "recipe_list_updated"
  | "purchase_completed"
  | "family_size_updated"
  | "plaza_post_liked"
  | "plaza_post_commented"
  | "price_watch_triggered"
  | "complaint_submitted"
  | "complaint_approved"
  | "complaint_rejected"
  | "complaint_redeemed"
  | "complaint_manager_pending"
  | "group_buy_joined"
  | "group_buy_success"
  | "food_reminder"
  | "closing_special_deals"
  | "houning_closing_note"
  | "elder_family_sync"
  | "elder_assist_update";

export interface NotificationPayload {
  actor_user_id?: string;
  actor_display_name?: string;
  target_user_id?: string;
  recipe_count?: number;
  product_count?: number;
  family_size?: number;
  link_path?: string;
  post_id?: string;
  watch_id?: string;
  product_id?: string;
  ticket_id?: string;
  triggered_price?: number;
  target_price?: number;
  group_buy_id?: string;
  reminder_kind?: string;
  purchase_batch_id?: string;
  target_at?: string;
  minutes_until_close?: number;
  close_time?: string;
  deal_product_ids?: string[];
  push_date?: string;
  closing_note_theme?: string;
  assistant_open?: boolean;
  assistant_notify?: Record<string, unknown>;
  purchase_id?: string;
  fulfillment_channel?: string;
  request_id?: string;
  status?: string;
}

export interface Notification {
  notification_id: string;
  user_id: string;
  event_type: NotificationEventType;
  title: string;
  body: string;
  payload: NotificationPayload;
  channel: string;
  wechat_mock_id: string | null;
  read_at: string | null;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function parsePayload(raw: string): NotificationPayload {
  try {
    return JSON.parse(raw) as NotificationPayload;
  } catch {
    return {};
  }
}

function mapRow(row: {
  notification_id: string;
  user_id: string;
  event_type: string;
  title: string;
  body: string;
  payload: string;
  channel: string;
  wechat_mock_id: string | null;
  read_at: string | null;
  created_at: string;
}): Notification {
  return {
    ...row,
    event_type: row.event_type as NotificationEventType,
    payload: parsePayload(row.payload),
  };
}

function isPushEnabled(userId: string): boolean {
  const row = getDb()
    .prepare(`SELECT list_push_enabled FROM users WHERE user_id = ?`)
    .get(userId) as { list_push_enabled: number } | undefined;
  return row?.list_push_enabled !== 0;
}

export function createNotification(input: {
  userId: string;
  eventType: NotificationEventType;
  title: string;
  body: string;
  payload?: NotificationPayload;
  sendWechat?: boolean;
  bypassListPushCheck?: boolean;
}): Notification | null {
  if (!getUserById(input.userId)) {
    return null;
  }
  if (!input.bypassListPushCheck && !isPushEnabled(input.userId)) {
    return null;
  }

  const notification_id = randomUUID();
  const created_at = nowIso();
  let wechat_mock_id: string | null = null;

  if (input.sendWechat !== false) {
    const linkPath = input.payload?.link_path ?? "/settings";
    const mock = sendWechatTemplateMessage(
      buildShoppingListTemplate({
        recipientUserId: getWechatTouser(input.userId),
        actorName: input.payload?.actor_display_name ?? "家人",
        summary: input.body,
        linkPath,
      })
    );
    wechat_mock_id = mock.message_id;
  }

  getDb()
    .prepare(
      `INSERT INTO notifications (
         notification_id, user_id, event_type, title, body, payload,
         channel, wechat_mock_id, read_at, created_at
       ) VALUES (
         @notification_id, @user_id, @event_type, @title, @body, @payload,
         @channel, @wechat_mock_id, NULL, @created_at
       )`
    )
    .run({
      notification_id,
      user_id: input.userId,
      event_type: input.eventType,
      title: input.title,
      body: input.body,
      payload: JSON.stringify(input.payload ?? {}),
      channel: wechat_mock_id ? "mock_wechat" : "in_app",
      wechat_mock_id,
      created_at,
    });

  return mapRow(
    getDb()
      .prepare(`SELECT * FROM notifications WHERE notification_id = ?`)
      .get(notification_id) as Parameters<typeof mapRow>[0]
  );
}

export function listNotifications(
  userId: string,
  limit = 30
): Notification[] {
  const rows = getDb()
    .prepare(
      `SELECT notification_id, user_id, event_type, title, body, payload,
              channel, wechat_mock_id, read_at, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC
       LIMIT ?`
    )
    .all(userId, limit) as Parameters<typeof mapRow>[0][];

  return rows.map(mapRow);
}

export function getUnreadCount(userId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM notifications
       WHERE user_id = ? AND read_at IS NULL`
    )
    .get(userId) as { n: number };
  return row.n;
}

export function markNotificationRead(
  userId: string,
  notificationId: string
): Notification | null {
  const existing = getDb()
    .prepare(
      `SELECT notification_id FROM notifications
       WHERE notification_id = ? AND user_id = ?`
    )
    .get(notificationId, userId);

  if (!existing) {
    return null;
  }

  const read_at = nowIso();
  getDb()
    .prepare(
      `UPDATE notifications SET read_at = @read_at
       WHERE notification_id = @notification_id AND user_id = @user_id`
    )
    .run({ notification_id: notificationId, user_id: userId, read_at });

  const row = getDb()
    .prepare(`SELECT * FROM notifications WHERE notification_id = ?`)
    .get(notificationId) as Parameters<typeof mapRow>[0];

  return mapRow(row);
}

export function markAllNotificationsRead(userId: string): number {
  const read_at = nowIso();
  const result = getDb()
    .prepare(
      `UPDATE notifications SET read_at = @read_at
       WHERE user_id = @user_id AND read_at IS NULL`
    )
    .run({ user_id: userId, read_at });
  return result.changes;
}
