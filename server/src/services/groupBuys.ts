import { randomUUID } from "node:crypto";
import { getGroupBuyOffer } from "../constants/groupBuyOffers.js";
import { getDb } from "../db/connection.js";
import { createNotification } from "./notifications.js";
import { getProductById } from "./products.js";
import { getSavedProductIds, saveProductIds } from "./savedShoppingList.js";
import { getUserById } from "./users.js";

export type GroupBuyStatus = "open" | "success" | "expired" | "cancelled";

export interface GroupBuyParticipant {
  user_id: string;
  display_name: string;
  is_leader: boolean;
  joined_at: string;
}

export interface GroupBuyDetail {
  group_buy_id: string;
  product_id: string;
  product_name: string;
  product_image_url: string | null;
  unit: string | null;
  solo_price: number;
  group_price: number;
  target_size: number;
  status: GroupBuyStatus;
  leader_user_id: string;
  leader_display_name: string;
  participant_count: number;
  participants: GroupBuyParticipant[];
  expires_at: string;
  created_at: string;
  succeeded_at: string | null;
  share_path: string;
  seconds_remaining: number;
}

function nowIso(): string {
  return new Date().toISOString();
}

function displayName(userId: string): string {
  const user = getUserById(userId);
  return user?.wechat_nickname?.trim() || user?.phone?.trim() || `会员${userId.slice(-4)}`;
}

function mapParticipants(groupBuyId: string): GroupBuyParticipant[] {
  const rows = getDb()
    .prepare(
      `SELECT p.user_id, p.is_leader, p.joined_at
       FROM group_buy_participants p
       WHERE p.group_buy_id = ?
       ORDER BY p.is_leader DESC, datetime(p.joined_at) ASC`
    )
    .all(groupBuyId) as {
    user_id: string;
    is_leader: number;
    joined_at: string;
  }[];

  return rows.map((row) => ({
    user_id: row.user_id,
    display_name: displayName(row.user_id),
    is_leader: row.is_leader === 1,
    joined_at: row.joined_at,
  }));
}

export function expireStaleGroupBuys(): void {
  const now = nowIso();
  getDb()
    .prepare(
      `UPDATE group_buys
       SET status = 'expired'
       WHERE status = 'open' AND expires_at <= ?`
    )
    .run(now);
}

function secondsRemaining(expiresAt: string): number {
  return Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
}

function buildDetail(row: {
  group_buy_id: string;
  product_id: string;
  leader_user_id: string;
  target_size: number;
  status: GroupBuyStatus;
  expires_at: string;
  created_at: string;
  succeeded_at: string | null;
}): GroupBuyDetail {
  const product = getProductById(row.product_id);
  const offer = getGroupBuyOffer(row.product_id);
  const participants = mapParticipants(row.group_buy_id);

  return {
    group_buy_id: row.group_buy_id,
    product_id: row.product_id,
    product_name: product?.product_name ?? row.product_id,
    product_image_url: product?.image_url ?? null,
    unit: product?.unit ?? null,
    solo_price: product?.price ?? 0,
    group_price: offer?.group_price ?? product?.price ?? 0,
    target_size: row.target_size,
    status: row.status,
    leader_user_id: row.leader_user_id,
    leader_display_name: displayName(row.leader_user_id),
    participant_count: participants.length,
    participants,
    expires_at: row.expires_at,
    created_at: row.created_at,
    succeeded_at: row.succeeded_at,
    share_path: `/share/group/${row.group_buy_id}`,
    seconds_remaining: row.status === "open" ? secondsRemaining(row.expires_at) : 0,
  };
}

function getGroupBuyRow(groupBuyId: string) {
  expireStaleGroupBuys();
  return getDb()
    .prepare(
      `SELECT group_buy_id, product_id, leader_user_id, target_size, status,
              expires_at, created_at, succeeded_at
       FROM group_buys
       WHERE group_buy_id = ?`
    )
    .get(groupBuyId) as
    | {
        group_buy_id: string;
        product_id: string;
        leader_user_id: string;
        target_size: number;
        status: GroupBuyStatus;
        expires_at: string;
        created_at: string;
        succeeded_at: string | null;
      }
    | undefined;
}

export function getGroupBuy(groupBuyId: string): GroupBuyDetail | null {
  const row = getGroupBuyRow(groupBuyId);
  return row ? buildDetail(row) : null;
}

export function listActiveGroupBuysForProduct(productId: string, limit = 5): GroupBuyDetail[] {
  expireStaleGroupBuys();
  const rows = getDb()
    .prepare(
      `SELECT group_buy_id, product_id, leader_user_id, target_size, status,
              expires_at, created_at, succeeded_at
       FROM group_buys
       WHERE product_id = ? AND status = 'open'
       ORDER BY datetime(created_at) DESC
       LIMIT ?`
    )
    .all(productId, limit) as Parameters<typeof buildDetail>[0][];

  return rows.map(buildDetail);
}

export function listMyActiveGroupBuys(userId: string): GroupBuyDetail[] {
  expireStaleGroupBuys();
  const rows = getDb()
    .prepare(
      `SELECT g.group_buy_id, g.product_id, g.leader_user_id, g.target_size, g.status,
              g.expires_at, g.created_at, g.succeeded_at
       FROM group_buys g
       INNER JOIN group_buy_participants p ON p.group_buy_id = g.group_buy_id
       WHERE p.user_id = ? AND g.status IN ('open', 'success')
       ORDER BY datetime(g.created_at) DESC
       LIMIT 20`
    )
    .all(userId) as Parameters<typeof buildDetail>[0][];

  return rows.map(buildDetail);
}

function userAlreadyInOpenGroup(userId: string, productId: string): string | null {
  expireStaleGroupBuys();
  const row = getDb()
    .prepare(
      `SELECT g.group_buy_id
       FROM group_buys g
       INNER JOIN group_buy_participants p ON p.group_buy_id = g.group_buy_id
       WHERE p.user_id = ? AND g.product_id = ? AND g.status = 'open'
       LIMIT 1`
    )
    .get(userId, productId) as { group_buy_id: string } | undefined;

  return row?.group_buy_id ?? null;
}

function notifyGroupBuySuccess(
  groupBuyId: string,
  productId: string,
  productName: string,
  participantIds: string[]
): void {
  for (const userId of participantIds) {
    createNotification({
      userId,
      eventType: "group_buy_success",
      title: "拼单成功",
      body: `「${productName}」已凑齐人数，拼单价已生效，商品已加入购物车`,
      payload: {
        link_path: "/cart",
        product_id: productId,
        group_buy_id: groupBuyId,
      },
      bypassListPushCheck: true,
    });
  }
}

function notifyGroupBuyJoined(
  leaderUserId: string,
  joinerName: string,
  productName: string,
  groupBuyId: string,
  remaining: number
): void {
  createNotification({
    userId: leaderUserId,
    eventType: "group_buy_joined",
    title: "有人加入您的拼单",
    body: `${joinerName} 加入了「${productName}」拼单，还差 ${remaining} 人`,
    payload: {
      link_path: `/group-buy/${groupBuyId}`,
      group_buy_id: groupBuyId,
    },
    bypassListPushCheck: true,
  });
}

function addProductToCart(userId: string, productId: string): void {
  const current = getSavedProductIds(userId);
  if (!current.includes(productId)) {
    saveProductIds(userId, [...current, productId]);
  }
}

function markGroupBuySuccess(groupBuyId: string, productId: string): void {
  const succeededAt = nowIso();
  getDb()
    .prepare(
      `UPDATE group_buys SET status = 'success', succeeded_at = ? WHERE group_buy_id = ?`
    )
    .run(succeededAt, groupBuyId);

  const participants = mapParticipants(groupBuyId);
  const product = getProductById(productId);
  for (const participant of participants) {
    addProductToCart(participant.user_id, productId);
  }
  notifyGroupBuySuccess(
    groupBuyId,
    productId,
    product?.product_name ?? productId,
    participants.map((p) => p.user_id)
  );
}

function insertParticipant(groupBuyId: string, userId: string, isLeader: boolean): void {
  getDb()
    .prepare(
      `INSERT INTO group_buy_participants (group_buy_id, user_id, joined_at, is_leader)
       VALUES (?, ?, ?, ?)`
    )
    .run(groupBuyId, userId, nowIso(), isLeader ? 1 : 0);
}

export function createGroupBuy(userId: string, productId: string): GroupBuyDetail {
  if (!getUserById(userId)) {
    throw new Error("用户不存在");
  }
  const offer = getGroupBuyOffer(productId);
  if (!offer) {
    throw new Error("该商品暂不支持拼单");
  }
  if (!getProductById(productId)) {
    throw new Error("商品不存在");
  }

  const existingId = userAlreadyInOpenGroup(userId, productId);
  if (existingId) {
    const existing = getGroupBuy(existingId);
    if (existing) {
      return existing;
    }
  }

  const groupBuyId = randomUUID();
  const createdAt = nowIso();
  const expiresAt = new Date(
    Date.now() + offer.duration_hours * 60 * 60 * 1000
  ).toISOString();

  getDb()
    .prepare(
      `INSERT INTO group_buys
       (group_buy_id, product_id, leader_user_id, target_size, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, 'open', ?, ?)`
    )
    .run(groupBuyId, productId, userId, offer.target_size, expiresAt, createdAt);

  insertParticipant(groupBuyId, userId, true);

  const detail = getGroupBuy(groupBuyId);
  if (!detail) {
    throw new Error("创建拼单失败");
  }
  return detail;
}

export function joinGroupBuy(groupBuyId: string, userId: string): GroupBuyDetail {
  if (!getUserById(userId)) {
    throw new Error("用户不存在");
  }

  const row = getGroupBuyRow(groupBuyId);
  if (!row) {
    throw new Error("拼单不存在");
  }
  if (row.status === "expired") {
    throw new Error("拼单已过期，请发起新拼单");
  }
  if (row.status === "success") {
    throw new Error("拼单已成功，可直接去购物车结算");
  }
  if (row.status !== "open") {
    throw new Error("拼单已结束");
  }

  const already = getDb()
    .prepare(
      `SELECT 1 FROM group_buy_participants WHERE group_buy_id = ? AND user_id = ?`
    )
    .get(groupBuyId, userId);
  if (already) {
    return getGroupBuy(groupBuyId)!;
  }

  const participants = mapParticipants(groupBuyId);
  if (participants.length >= row.target_size) {
    throw new Error("拼单人数已满");
  }

  insertParticipant(groupBuyId, userId, false);
  const updated = getGroupBuy(groupBuyId)!;

  const remaining = row.target_size - updated.participant_count;
  if (remaining > 0) {
    notifyGroupBuyJoined(
      row.leader_user_id,
      displayName(userId),
      updated.product_name,
      groupBuyId,
      remaining
    );
  }

  if (updated.participant_count >= row.target_size) {
    markGroupBuySuccess(groupBuyId, row.product_id);
    return getGroupBuy(groupBuyId)!;
  }

  return updated;
}

export function countSuccessfulGroupBuys(productId: string): number {
  expireStaleGroupBuys();
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM group_buys WHERE product_id = ? AND status = 'success'`
    )
    .get(productId) as { n: number };
  return row.n;
}
