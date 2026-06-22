import { getDb } from "../db/connection.js";
import { getMemberRecord } from "./households.js";
import { createNotification } from "./notifications.js";

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((value, index) => value === right[index]);
}

function getDisplayName(userId: string): string {
  return getMemberRecord(userId)?.display_name ?? "家人";
}

function getCaregiverUserIds(householdId: string): string[] {
  const rows = getDb()
    .prepare(
      `SELECT user_id FROM household_members
       WHERE household_id = ? AND role = 'caregiver'`
    )
    .all(householdId) as { user_id: string }[];
  return rows.map((row) => row.user_id);
}

function notifyCaregivers(params: {
  actorUserId: string;
  eventType: "recipe_list_updated" | "purchase_completed";
  title: string;
  body: string;
  linkPath: string;
  payloadExtra?: Record<string, unknown>;
}): void {
  const membership = getMemberRecord(params.actorUserId);
  if (!membership) {
    return;
  }
  if (membership.role === "caregiver") {
    return;
  }

  const actorName = getDisplayName(params.actorUserId);
  const caregivers = getCaregiverUserIds(membership.household_id);

  for (const caregiverId of caregivers) {
    if (caregiverId === params.actorUserId) {
      continue;
    }
    createNotification({
      userId: caregiverId,
      eventType: params.eventType,
      title: params.title,
      body: params.body,
      payload: {
        actor_user_id: params.actorUserId,
        actor_display_name: actorName,
        target_user_id: params.actorUserId,
        link_path: params.linkPath,
        ...params.payloadExtra,
      },
    });
  }
}

export function notifyRecipeListUpdated(
  actorUserId: string,
  previousIds: string[],
  nextIds: string[]
): void {
  if (sameIdSet(previousIds, nextIds)) {
    return;
  }

  const actorName = getDisplayName(actorUserId);
  const count = nextIds.length;
  const summary =
    count === 0
      ? `${actorName} 清空了做菜清单`
      : `${actorName} 更新了做菜清单（${count} 道菜）`;

  notifyCaregivers({
    actorUserId,
    eventType: "recipe_list_updated",
    title: "做菜清单更新",
    body: summary,
    linkPath: `/shopping-list?for=${encodeURIComponent(actorUserId)}&name=${encodeURIComponent(actorName)}`,
    payloadExtra: { recipe_count: count },
  });
}

export function notifyPurchaseCompleted(
  actorUserId: string,
  productIds: string[]
): void {
  const actorName = getDisplayName(actorUserId);
  const summary = `${actorName} 已完成采购（${productIds.length} 件商品），可查看菜谱推荐`;

  notifyCaregivers({
    actorUserId,
    eventType: "purchase_completed",
    title: "采购完成",
    body: summary,
    linkPath: "/recommendations",
    payloadExtra: { product_count: productIds.length },
  });
}

export function notifyFamilySizeUpdated(
  actorUserId: string,
  targetUserId: string,
  familySize: number
): void {
  if (actorUserId === targetUserId) {
    return;
  }

  const actorName = getDisplayName(actorUserId);

  createNotification({
    userId: targetUserId,
    eventType: "family_size_updated",
    title: "用餐人数已调整",
    body: `${actorName} 已将您的用餐人数调整为 ${familySize} 人`,
    payload: {
      actor_user_id: actorUserId,
      actor_display_name: actorName,
      target_user_id: targetUserId,
      family_size: familySize,
      link_path: "/shopping-list",
    },
  });
}
