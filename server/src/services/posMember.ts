import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getUserById, updateUserPosMember, type User } from "./users.js";
import { refreshMemberHabitTags } from "./memberHabitTags.js";

export interface MockPosMember {
  pos_member_id: string;
  member_card_no: string;
  phone: string;
  member_name: string;
  tier: "普通" | "银卡" | "金卡";
  points: number;
  store_id: string;
}

export interface PosPurchase {
  purchase_id: string;
  user_id: string;
  pos_member_id: string;
  store_id: string;
  purchased_at: string;
  total_amount: number;
  product_ids: string[];
  product_names: string[];
  source: "mock_pos" | "live_pos";
  receipt_no?: string | null;
}

export interface PosBindResult {
  user: User;
  member: MockPosMember;
  synced_purchases: number;
  pos_mode: "mock" | "live";
}

const MOCK_MEMBERS: MockPosMember[] = [
  {
    pos_member_id: "POS-M-10001",
    member_card_no: "HN20240001",
    phone: "13800001234",
    member_name: "张阿姨",
    tier: "金卡",
    points: 1280,
    store_id: "STORE-PILOT-001",
  },
  {
    pos_member_id: "POS-M-10002",
    member_card_no: "HN20240002",
    phone: "13900005678",
    member_name: "李先生",
    tier: "银卡",
    points: 520,
    store_id: "STORE-PILOT-001",
  },
  {
    pos_member_id: "POS-M-10003",
    member_card_no: "HN20240003",
    phone: "13700009876",
    member_name: "王奶奶",
    tier: "普通",
    points: 86,
    store_id: "STORE-PILOT-001",
  },
];

function getPilotStoreId(): string {
  return process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001";
}

function isPosConfigured(): boolean {
  return Boolean(process.env.POS_API_BASE_URL && process.env.POS_API_KEY);
}

export function getPosMode(): "mock" | "live" {
  return isPosConfigured() ? "live" : "mock";
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function findMockMember(input: {
  phone?: string;
  member_card_no?: string;
}): MockPosMember | null {
  const storeId = getPilotStoreId();
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const card = input.member_card_no?.trim().toUpperCase();

  return (
    MOCK_MEMBERS.find((member) => {
      if (member.store_id !== storeId) {
        return false;
      }
      if (phone && normalizePhone(member.phone) === phone) {
        return true;
      }
      if (card && member.member_card_no.toUpperCase() === card) {
        return true;
      }
      return false;
    }) ?? null
  );
}

async function lookupLiveMember(input: {
  phone?: string;
  member_card_no?: string;
}): Promise<MockPosMember | null> {
  const baseUrl = process.env.POS_API_BASE_URL;
  const apiKey = process.env.POS_API_KEY;
  if (!baseUrl || !apiKey) {
    return null;
  }

  const url = new URL("/members/lookup", baseUrl);
  if (input.phone) {
    url.searchParams.set("phone", normalizePhone(input.phone));
  }
  if (input.member_card_no) {
    url.searchParams.set("card_no", input.member_card_no.trim());
  }
  url.searchParams.set("store_id", getPilotStoreId());

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!response.ok) {
    throw new Error("POS 会员查询失败");
  }

  const body = (await response.json()) as MockPosMember | { member: MockPosMember | null };
  if ("member" in body) {
    return body.member;
  }
  return body;
}

function sampleProductIds(): { ids: string[]; names: string[]; total: number } {
  const db = getDb();
  const products = db
    .prepare(
      `SELECT product_id, product_name, price FROM products ORDER BY RANDOM() LIMIT 3`
    )
    .all() as { product_id: string; product_name: string; price: number }[];

  const ids = products.map((p) => p.product_id);
  const names = products.map((p) => p.product_name);
  const total = products.reduce((sum, p) => sum + p.price, 0);

  return { ids, names, total: Math.round(total * 100) / 100 };
}

function seedMockPurchases(userId: string, member: MockPosMember): number {
  const db = getDb();
  const existing = db
    .prepare(`SELECT COUNT(*) AS n FROM pos_purchases WHERE user_id = ?`)
    .get(userId) as { n: number };

  if (existing.n > 0) {
    return 0;
  }

  const insert = db.prepare(
    `INSERT INTO pos_purchases (
       purchase_id, user_id, pos_member_id, store_id, purchased_at,
       total_amount, product_ids, product_names, source
     ) VALUES (
       @purchase_id, @user_id, @pos_member_id, @store_id, @purchased_at,
       @total_amount, @product_ids, @product_names, @source
     )`
  );

  let count = 0;
  for (let daysAgo = 1; daysAgo <= 3; daysAgo += 1) {
    const sample = sampleProductIds();
    const purchased_at = new Date(
      Date.now() - daysAgo * 24 * 60 * 60 * 1000
    ).toISOString();

    insert.run({
      purchase_id: randomUUID(),
      user_id: userId,
      pos_member_id: member.pos_member_id,
      store_id: member.store_id,
      purchased_at,
      total_amount: sample.total,
      product_ids: JSON.stringify(sample.ids),
      product_names: JSON.stringify(sample.names),
      source: "mock_pos",
    });
    count += 1;
  }

  return count;
}

export async function bindPosMember(
  userId: string,
  input: { phone?: string; member_card_no?: string }
): Promise<PosBindResult> {
  const user = getUserById(userId);
  if (!user) {
    throw new Error("用户不存在");
  }

  if (!input.phone && !input.member_card_no) {
    throw new Error("请提供手机号或会员卡号");
  }

  const member = isPosConfigured()
    ? await lookupLiveMember(input)
    : findMockMember(input);

  if (!member) {
    throw new Error("未找到匹配的超市会员，请确认试点店已注册");
  }

  const boundToOther = getDb()
    .prepare(
      `SELECT user_id FROM users
       WHERE pos_member_id = ? AND user_id != ?`
    )
    .get(member.pos_member_id, userId) as { user_id: string } | undefined;

  if (boundToOther) {
    throw new Error("该会员卡已绑定其他账号");
  }

  const updated = updateUserPosMember(userId, {
    pos_member_id: member.pos_member_id,
    pos_member_card_no: member.member_card_no,
    pos_member_tier: member.tier,
    pos_member_points: member.points,
    pos_pilot_store_id: member.store_id,
    phone: member.phone,
  });

  if (!updated) {
    throw new Error("绑定失败");
  }

  const synced_purchases = seedMockPurchases(userId, member);

  refreshMemberHabitTags(userId);

  return {
    user: updated,
    member,
    synced_purchases,
    pos_mode: getPosMode(),
  };
}

export function listPosPurchases(userId: string, limit = 10): PosPurchase[] {
  const rows = getDb()
    .prepare(
      `SELECT purchase_id, user_id, pos_member_id, store_id, purchased_at,
              total_amount, product_ids, product_names, source, receipt_no
       FROM pos_purchases
       WHERE user_id = ?
       ORDER BY datetime(purchased_at) DESC
       LIMIT ?`
    )
    .all(userId, limit) as {
    purchase_id: string;
    user_id: string;
    pos_member_id: string;
    store_id: string;
    purchased_at: string;
    total_amount: number;
    product_ids: string;
    product_names: string;
    source: string;
    receipt_no: string | null;
  }[];

  return rows.map((row) => ({
    ...row,
    product_ids: JSON.parse(row.product_ids) as string[],
    product_names: JSON.parse(row.product_names) as string[],
    source: row.source as PosPurchase["source"],
    receipt_no: row.receipt_no,
  }));
}

export function getPosMemberPreview(input: {
  phone?: string;
  member_card_no?: string;
}): MockPosMember | null {
  return findMockMember(input);
}

export function listMockMembersForPilotStore(): MockPosMember[] {
  const storeId = getPilotStoreId();
  return MOCK_MEMBERS.filter((member) => member.store_id === storeId);
}
