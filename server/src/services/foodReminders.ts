import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import {
  estimateConsumeDays,
  getFoodStorageProfile,
  storageZoneLabel,
} from "../constants/foodStorageProfiles.js";
import { createNotification } from "./notifications.js";
import { getProductById } from "./products.js";
import { getUserById } from "./users.js";

export type FoodReminderKind =
  | "storage_summary"
  | "storage_tip"
  | "consume_by"
  | "use_by"
  | "near_expiry"
  | "replenish";

export type FoodReminderStatus = "pending" | "sent" | "cancelled";

export interface FoodReminder {
  reminder_id: string;
  user_id: string;
  product_id: string;
  product_name: string;
  purchase_batch_id: string;
  purchased_at: string;
  reminder_kind: FoodReminderKind;
  storage_zone: string;
  storage_label: string;
  target_at: string;
  notify_at: string;
  title: string;
  body: string;
  status: FoodReminderStatus;
  notified_at: string | null;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function addDays(iso: string, days: number): string {
  const date = new Date(iso);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function mapRow(row: Record<string, unknown>): FoodReminder {
  return {
    reminder_id: String(row.reminder_id),
    user_id: String(row.user_id),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    purchase_batch_id: String(row.purchase_batch_id),
    purchased_at: String(row.purchased_at),
    reminder_kind: row.reminder_kind as FoodReminderKind,
    storage_zone: String(row.storage_zone),
    storage_label: String(row.storage_label),
    target_at: String(row.target_at),
    notify_at: String(row.notify_at),
    title: String(row.title),
    body: String(row.body),
    status: row.status as FoodReminderStatus,
    notified_at: row.notified_at ? String(row.notified_at) : null,
    created_at: String(row.created_at),
  };
}

function cancelPendingReminders(userId: string): void {
  getDb()
    .prepare(
      `UPDATE food_reminders
       SET status = 'cancelled'
       WHERE user_id = ? AND status = 'pending'`
    )
    .run(userId);
}

function insertReminder(input: Omit<FoodReminder, "reminder_id" | "notified_at" | "created_at">): FoodReminder {
  const reminder_id = randomUUID();
  const created_at = nowIso();
  getDb()
    .prepare(
      `INSERT INTO food_reminders (
         reminder_id, user_id, product_id, product_name, purchase_batch_id,
         purchased_at, reminder_kind, storage_zone, storage_label,
         target_at, notify_at, title, body, status, notified_at, created_at
       ) VALUES (
         @reminder_id, @user_id, @product_id, @product_name, @purchase_batch_id,
         @purchased_at, @reminder_kind, @storage_zone, @storage_label,
         @target_at, @notify_at, @title, @body, @status, NULL, @created_at
       )`
    )
    .run({
      reminder_id,
      ...input,
      created_at,
    });
  return mapRow(
    getDb()
      .prepare(`SELECT * FROM food_reminders WHERE reminder_id = ?`)
      .get(reminder_id) as Record<string, unknown>
  );
}

function sendFoodReminderNotification(reminder: FoodReminder): void {
  createNotification({
    userId: reminder.user_id,
    eventType: "food_reminder",
    title: reminder.title,
    body: reminder.body,
    payload: {
      link_path: "/settings/food-reminders",
      product_id: reminder.product_id,
      reminder_kind: reminder.reminder_kind,
      purchase_batch_id: reminder.purchase_batch_id,
      target_at: reminder.target_at,
    },
    bypassListPushCheck: false,
  });
}

function markReminderSent(reminderId: string): void {
  getDb()
    .prepare(
      `UPDATE food_reminders
       SET status = 'sent', notified_at = ?
       WHERE reminder_id = ?`
    )
    .run(nowIso(), reminderId);
}

export function processDueFoodReminders(): number {
  const now = nowIso();
  const rows = getDb()
    .prepare(
      `SELECT * FROM food_reminders
       WHERE status = 'pending' AND notify_at <= ?
       ORDER BY datetime(notify_at) ASC
       LIMIT 50`
    )
    .all(now) as Record<string, unknown>[];

  for (const row of rows) {
    const reminder = mapRow(row);
    sendFoodReminderNotification(reminder);
    markReminderSent(reminder.reminder_id);
  }

  return rows.length;
}

export function createFoodRemindersForPurchase(
  userId: string,
  productIds: string[],
  purchasedAt: string
): FoodReminder[] {
  const user = getUserById(userId);
  if (!user) {
    return [];
  }

  cancelPendingReminders(userId);

  const purchase_batch_id = purchasedAt;
  const familySize = user.family_size;
  const created: FoodReminder[] = [];
  const summaryLines: string[] = [];

  for (const productId of productIds) {
    const product = getProductById(productId);
    if (!product) {
      continue;
    }

    const profile = getFoodStorageProfile({
      product_id: product.product_id,
      product_name: product.product_name,
      shelf_zone: product.shelf_zone,
      category: product.category,
      is_on_sale: product.is_on_sale,
    });

    const consumeDays = estimateConsumeDays(profile.consume_days_base, familySize);
    const useByDate = addDays(purchasedAt, profile.effective_shelf_life_days);
    const consumeByDate = addDays(purchasedAt, consumeDays);
    const zoneLabel = storageZoneLabel(profile.storage_zone);

    summaryLines.push(
      `${product.product_name}：${profile.storage_label}，约 ${consumeDays} 天吃完`
    );

    created.push(
      insertReminder({
        user_id: userId,
        product_id: product.product_id,
        product_name: product.product_name,
        purchase_batch_id,
        purchased_at: purchasedAt,
        reminder_kind: "storage_tip",
        storage_zone: profile.storage_zone,
        storage_label: profile.storage_label,
        target_at: purchasedAt,
        notify_at: purchasedAt,
        title: `${product.product_name} · ${profile.storage_label}`,
        body: `${profile.tip}。按 ${familySize} 人用餐估算，约 ${consumeDays} 天可吃完。`,
        status: "pending",
      })
    );

    if (consumeDays >= 2) {
      const notifyAt = addDays(purchasedAt, Math.max(1, consumeDays - 1));
      created.push(
        insertReminder({
          user_id: userId,
          product_id: product.product_id,
          product_name: product.product_name,
          purchase_batch_id,
          purchased_at: purchasedAt,
          reminder_kind: "consume_by",
          storage_zone: profile.storage_zone,
          storage_label: profile.storage_label,
          target_at: consumeByDate,
          notify_at: notifyAt,
          title: `「${product.product_name}」快吃完了`,
          body: `按 ${familySize} 人用餐估算，建议 ${formatDateLabel(consumeByDate)} 前安排食用，避免浪费。`,
          status: "pending",
        })
      );

      // 补货提醒：预计吃完日前 1 天，温和询问是否下单
      created.push(
        insertReminder({
          user_id: userId,
          product_id: product.product_id,
          product_name: product.product_name,
          purchase_batch_id,
          purchased_at: purchasedAt,
          reminder_kind: "replenish",
          storage_zone: profile.storage_zone,
          storage_label: profile.storage_label,
          target_at: consumeByDate,
          notify_at: notifyAt,
          title: `「${product.product_name}」大概快吃完了`,
          body: `您上次买的「${product.product_name}」还有大约 1–3 天该吃完了，要现在下单吗？这只是提醒，不买也可以。`,
          status: "pending",
        })
      );
    }

    const useByLeadDays = profile.dairy || profile.is_near_expiry_deal ? 1 : 2;
    if (profile.effective_shelf_life_days <= 14) {
      const useByNotify = addDays(
        purchasedAt,
        Math.max(0, profile.effective_shelf_life_days - useByLeadDays)
      );
      created.push(
        insertReminder({
          user_id: userId,
          product_id: product.product_id,
          product_name: product.product_name,
          purchase_batch_id,
          purchased_at: purchasedAt,
          reminder_kind: "use_by",
          storage_zone: profile.storage_zone,
          storage_label: profile.storage_label,
          target_at: useByDate,
          notify_at: useByNotify,
          title: `「${product.product_name}」临近最佳食用期`,
          body: `${zoneLabel}保存建议 ${formatDateLabel(useByDate)} 前食用。${profile.tip}`,
          status: "pending",
        })
      );
    }

    if (profile.is_near_expiry_deal) {
      created.push(
        insertReminder({
          user_id: userId,
          product_id: product.product_id,
          product_name: product.product_name,
          purchase_batch_id,
          purchased_at: purchasedAt,
          reminder_kind: "near_expiry",
          storage_zone: profile.storage_zone,
          storage_label: profile.storage_label,
          target_at: addDays(purchasedAt, 1),
          notify_at: addDays(purchasedAt, 1),
          title: `临期特价 · ${product.product_name}`,
          body: `您购买的是特价/临期商品，建议 1–2 天内食用。${profile.dairy ? "乳制品请冷藏并优先饮用。" : profile.snack ? "零食开封后注意密封。" : "请尽快烹饪或冷冻保存。"}`,
          status: "pending",
        })
      );
    }
  }

  if (summaryLines.length > 0) {
    const preview = summaryLines.slice(0, 3).join("；");
    const rest = summaryLines.length - 3;
    created.unshift(
      insertReminder({
        user_id: userId,
        product_id: productIds[0] ?? "batch",
        product_name: "本次采购",
        purchase_batch_id,
        purchased_at: purchasedAt,
        reminder_kind: "storage_summary",
        storage_zone: "mixed",
        storage_label: "储鲜指南",
        target_at: purchasedAt,
        notify_at: purchasedAt,
        title: "本次采购储鲜指南",
        body:
          rest > 0
            ? `${preview} 等 ${summaryLines.length} 件。冷藏/冷冻/保质期提醒已为您排期。`
            : `${preview}。冷藏/冷冻/保质期提醒已为您排期。`,
        status: "pending",
      })
    );
  }

  processDueFoodReminders();
  return created;
}

export function listFoodReminders(
  userId: string,
  options?: { batchId?: string; limit?: number }
): FoodReminder[] {
  processDueFoodReminders();

  const limit = Math.min(Math.max(options?.limit ?? 40, 1), 100);
  if (options?.batchId) {
    return (
      getDb()
        .prepare(
          `SELECT * FROM food_reminders
           WHERE user_id = ? AND purchase_batch_id = ?
           ORDER BY datetime(notify_at) ASC
           LIMIT ?`
        )
        .all(userId, options.batchId, limit) as Record<string, unknown>[]
    ).map(mapRow);
  }

  return (
    getDb()
      .prepare(
        `SELECT * FROM food_reminders
         WHERE user_id = ? AND status IN ('pending', 'sent')
         ORDER BY datetime(purchased_at) DESC, datetime(notify_at) ASC
         LIMIT ?`
      )
      .all(userId, limit) as Record<string, unknown>[]
  ).map(mapRow);
}

export function getLatestFoodReminderBatch(userId: string): {
  purchase_batch_id: string | null;
  purchased_at: string | null;
  reminders: FoodReminder[];
} {
  const row = getDb()
    .prepare(
      `SELECT purchase_batch_id, purchased_at
       FROM food_reminders
       WHERE user_id = ?
       ORDER BY datetime(purchased_at) DESC
       LIMIT 1`
    )
    .get(userId) as { purchase_batch_id: string; purchased_at: string } | undefined;

  if (!row) {
    return { purchase_batch_id: null, purchased_at: null, reminders: [] };
  }

  return {
    purchase_batch_id: row.purchase_batch_id,
    purchased_at: row.purchased_at,
    reminders: listFoodReminders(userId, { batchId: row.purchase_batch_id }),
  };
}

/** 长辈首页：已到通知时间的补货提醒 */
export function listDueReplenishReminders(userId: string, limit = 3): FoodReminder[] {
  processDueFoodReminders();
  const now = nowIso();
  return (
    getDb()
      .prepare(
        `SELECT * FROM food_reminders
         WHERE user_id = ?
           AND reminder_kind = 'replenish'
           AND status IN ('pending', 'sent')
           AND notify_at <= ?
         ORDER BY datetime(notify_at) DESC
         LIMIT ?`
      )
      .all(userId, now, Math.min(Math.max(limit, 1), 10)) as Record<string, unknown>[]
  ).map(mapRow);
}
