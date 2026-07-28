import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import {
  HEALTH_TAG_OPTIONS,
  isValidHealthTag,
  type HealthTag,
} from "../constants/healthTags.js";

export type AuthProvider = "anonymous" | "wechat";
export type PosMemberTier = "普通" | "银卡" | "金卡";

export interface User {
  user_id: string;
  family_size: number;
  layout_preference: string;
  health_preferences: string[];
  list_push_enabled: boolean;
  price_alert_enabled: boolean;
  auth_provider: AuthProvider;
  wechat_openid: string | null;
  wechat_unionid: string | null;
  wechat_nickname: string | null;
  wechat_avatar_url: string | null;
  phone: string | null;
  pos_member_id: string | null;
  pos_member_card_no: string | null;
  pos_member_tier: PosMemberTier | null;
  pos_member_points: number | null;
  pos_pilot_store_id: string | null;
  pos_synced_at: string | null;
  delivery_contact_name: string | null;
  delivery_contact_phone: string | null;
  delivery_address: string | null;
  created_at: string;
  updated_at: string;
}

export type LayoutPreference = "family" | "elder";

type UserRow = {
  user_id: string;
  family_size: number;
  layout_preference: string;
  health_preferences: string;
  list_push_enabled: number;
  price_alert_enabled: number;
  auth_provider: string;
  wechat_openid: string | null;
  wechat_unionid: string | null;
  wechat_nickname: string | null;
  wechat_avatar_url: string | null;
  phone: string | null;
  pos_member_id: string | null;
  pos_member_card_no: string | null;
  pos_member_tier: string | null;
  pos_member_points: number | null;
  pos_pilot_store_id: string | null;
  pos_synced_at: string | null;
  delivery_contact_name: string | null;
  delivery_contact_phone: string | null;
  delivery_address: string | null;
  created_at: string;
  updated_at: string;
};

const USER_SELECT = `
  user_id, family_size, layout_preference, health_preferences,
  list_push_enabled, price_alert_enabled, auth_provider, wechat_openid, wechat_unionid,
  wechat_nickname, wechat_avatar_url, phone,
  pos_member_id, pos_member_card_no, pos_member_tier, pos_member_points,
  pos_pilot_store_id, pos_synced_at,
  delivery_contact_name, delivery_contact_phone, delivery_address,
  created_at, updated_at
`;

function nowIso(): string {
  return new Date().toISOString();
}

function parseHealthPreferences(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (tag): tag is string => typeof tag === "string" && isValidHealthTag(tag)
    );
  } catch {
    return [];
  }
}

function serializeHealthPreferences(preferences: string[]): string {
  const unique = [...new Set(preferences.filter(isValidHealthTag))];
  return JSON.stringify(unique);
}

function mapUserRow(row: UserRow): User {
  return {
    user_id: row.user_id,
    family_size: row.family_size,
    layout_preference: row.layout_preference,
    health_preferences: parseHealthPreferences(row.health_preferences),
    list_push_enabled: row.list_push_enabled !== 0,
    price_alert_enabled: row.price_alert_enabled !== 0,
    auth_provider: row.auth_provider === "wechat" ? "wechat" : "anonymous",
    wechat_openid: row.wechat_openid,
    wechat_unionid: row.wechat_unionid,
    wechat_nickname: row.wechat_nickname,
    wechat_avatar_url: row.wechat_avatar_url,
    phone: row.phone,
    pos_member_id: row.pos_member_id,
    pos_member_card_no: row.pos_member_card_no,
    pos_member_tier: (row.pos_member_tier as PosMemberTier | null) ?? null,
    pos_member_points: row.pos_member_points,
    pos_pilot_store_id: row.pos_pilot_store_id,
    pos_synced_at: row.pos_synced_at,
    delivery_contact_name: row.delivery_contact_name,
    delivery_contact_phone: row.delivery_contact_phone,
    delivery_address: row.delivery_address,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function isLayoutPreference(value: string): value is LayoutPreference {
  return value === "family" || value === "elder";
}

export function validateHealthPreferences(preferences: unknown): string | null {
  if (!Array.isArray(preferences)) {
    return "health_preferences 必须是字符串数组";
  }
  const invalid = preferences.filter(
    (tag) => typeof tag !== "string" || !isValidHealthTag(tag)
  );
  if (invalid.length > 0) {
    return `无效的健康标签，可选：${HEALTH_TAG_OPTIONS.join("、")}`;
  }
  return null;
}

export interface CreateUserOptions {
  auth_provider?: AuthProvider;
  wechat_openid?: string | null;
  wechat_unionid?: string | null;
  wechat_nickname?: string | null;
  wechat_avatar_url?: string | null;
  phone?: string | null;
}

export function createUser(familySize = 2, options: CreateUserOptions = {}): User {
  const row: UserRow = {
    user_id: randomUUID(),
    family_size: familySize,
    layout_preference: "family",
    health_preferences: "[]",
    list_push_enabled: 1,
    price_alert_enabled: 1,
    auth_provider: options.auth_provider ?? "anonymous",
    wechat_openid: options.wechat_openid ?? null,
    wechat_unionid: options.wechat_unionid ?? null,
    wechat_nickname: options.wechat_nickname ?? null,
    wechat_avatar_url: options.wechat_avatar_url ?? null,
    phone: options.phone ?? null,
    pos_member_id: null,
    pos_member_card_no: null,
    pos_member_tier: null,
    pos_member_points: null,
    pos_pilot_store_id: null,
    pos_synced_at: null,
    delivery_contact_name: null,
    delivery_contact_phone: null,
    delivery_address: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  };

  getDb()
    .prepare(
      `INSERT INTO users (
         user_id, family_size, layout_preference, health_preferences,
         list_push_enabled, price_alert_enabled, auth_provider, wechat_openid, wechat_unionid,
         wechat_nickname, wechat_avatar_url, phone,
         pos_member_id, pos_member_card_no, pos_member_tier, pos_member_points,
         pos_pilot_store_id, pos_synced_at, created_at, updated_at
       ) VALUES (
         @user_id, @family_size, @layout_preference, @health_preferences,
         @list_push_enabled, @price_alert_enabled, @auth_provider, @wechat_openid, @wechat_unionid,
         @wechat_nickname, @wechat_avatar_url, @phone,
         @pos_member_id, @pos_member_card_no, @pos_member_tier, @pos_member_points,
         @pos_pilot_store_id, @pos_synced_at, @created_at, @updated_at
       )`
    )
    .run(row);

  return mapUserRow(row);
}

export function getUserById(userId: string): User | null {
  const row = getDb()
    .prepare(`SELECT ${USER_SELECT} FROM users WHERE user_id = ?`)
    .get(userId) as UserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function getUserByWechatOpenId(openid: string): User | null {
  const row = getDb()
    .prepare(`SELECT ${USER_SELECT} FROM users WHERE wechat_openid = ?`)
    .get(openid) as UserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function linkWechatToUser(
  userId: string,
  input: {
    openid: string;
    unionid?: string | null;
    nickname?: string | null;
    avatar_url?: string | null;
  }
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE users
       SET auth_provider = 'wechat',
           wechat_openid = @wechat_openid,
           wechat_unionid = @wechat_unionid,
           wechat_nickname = COALESCE(@wechat_nickname, wechat_nickname),
           wechat_avatar_url = COALESCE(@wechat_avatar_url, wechat_avatar_url),
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      wechat_openid: input.openid,
      wechat_unionid: input.unionid ?? null,
      wechat_nickname: input.nickname ?? null,
      wechat_avatar_url: input.avatar_url ?? null,
      updated_at,
    });

  return getUserById(userId);
}

export function updateUserPosMember(
  userId: string,
  input: {
    pos_member_id: string;
    pos_member_card_no: string;
    pos_member_tier: PosMemberTier;
    pos_member_points: number;
    pos_pilot_store_id: string;
    phone?: string;
  }
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  const pos_synced_at = nowIso();

  getDb()
    .prepare(
      `UPDATE users
       SET pos_member_id = @pos_member_id,
           pos_member_card_no = @pos_member_card_no,
           pos_member_tier = @pos_member_tier,
           pos_member_points = @pos_member_points,
           pos_pilot_store_id = @pos_pilot_store_id,
           phone = COALESCE(@phone, phone),
           pos_synced_at = @pos_synced_at,
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      pos_member_id: input.pos_member_id,
      pos_member_card_no: input.pos_member_card_no,
      pos_member_tier: input.pos_member_tier,
      pos_member_points: input.pos_member_points,
      pos_pilot_store_id: input.pos_pilot_store_id,
      phone: input.phone ?? null,
      pos_synced_at,
      updated_at,
    });

  return getUserById(userId);
}

export function updateUserFamilySize(userId: string, familySize: number): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE users
       SET family_size = @family_size, updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({ user_id: userId, family_size: familySize, updated_at });

  return { ...existing, family_size: familySize, updated_at };
}

export function updateUserLayoutPreference(
  userId: string,
  layoutPreference: LayoutPreference
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE users
       SET layout_preference = @layout_preference, updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      layout_preference: layoutPreference,
      updated_at,
    });

  return { ...existing, layout_preference: layoutPreference, updated_at };
}

export function updateUserHealthPreferences(
  userId: string,
  preferences: string[]
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  const health_preferences = serializeHealthPreferences(preferences);

  getDb()
    .prepare(
      `UPDATE users
       SET health_preferences = @health_preferences, updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({ user_id: userId, health_preferences, updated_at });

  return {
    ...existing,
    health_preferences: parseHealthPreferences(health_preferences),
    updated_at,
  };
}

export function updateUserListPushEnabled(
  userId: string,
  enabled: boolean
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE users
       SET list_push_enabled = @list_push_enabled, updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      list_push_enabled: enabled ? 1 : 0,
      updated_at,
    });

  return { ...existing, list_push_enabled: enabled, updated_at };
}

export function updateUserPriceAlertEnabled(
  userId: string,
  enabled: boolean
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE users
       SET price_alert_enabled = @price_alert_enabled, updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      price_alert_enabled: enabled ? 1 : 0,
      updated_at,
    });

  return { ...existing, price_alert_enabled: enabled, updated_at };
}

export function updateUserDeliveryProfile(
  userId: string,
  input: {
    delivery_contact_name: string;
    delivery_contact_phone: string;
    delivery_address: string;
  }
): User | null {
  const existing = getUserById(userId);
  if (!existing) {
    return null;
  }

  const updated_at = nowIso();
  getDb()
    .prepare(
      `UPDATE users
       SET delivery_contact_name = @delivery_contact_name,
           delivery_contact_phone = @delivery_contact_phone,
           delivery_address = @delivery_address,
           updated_at = @updated_at
       WHERE user_id = @user_id`
    )
    .run({
      user_id: userId,
      delivery_contact_name: input.delivery_contact_name.trim(),
      delivery_contact_phone: input.delivery_contact_phone.replace(/\D/g, ""),
      delivery_address: input.delivery_address.trim(),
      updated_at,
    });

  return getUserById(userId);
}

export function patchUser(
  userId: string,
  patch: {
    family_size?: number;
    layout_preference?: LayoutPreference;
    health_preferences?: string[];
    list_push_enabled?: boolean;
    price_alert_enabled?: boolean;
    delivery_contact_name?: string;
    delivery_contact_phone?: string;
    delivery_address?: string;
  }
): User | null {
  let user = getUserById(userId);
  if (!user) {
    return null;
  }

  if (patch.family_size !== undefined) {
    user = updateUserFamilySize(userId, patch.family_size);
  }
  if (patch.layout_preference !== undefined) {
    user = updateUserLayoutPreference(userId, patch.layout_preference);
  }
  if (patch.health_preferences !== undefined) {
    user = updateUserHealthPreferences(userId, patch.health_preferences);
  }
  if (patch.list_push_enabled !== undefined) {
    user = updateUserListPushEnabled(userId, patch.list_push_enabled);
  }
  if (patch.price_alert_enabled !== undefined) {
    user = updateUserPriceAlertEnabled(userId, patch.price_alert_enabled);
  }
  if (
    patch.delivery_contact_name !== undefined &&
    patch.delivery_contact_phone !== undefined &&
    patch.delivery_address !== undefined
  ) {
    user = updateUserDeliveryProfile(userId, {
      delivery_contact_name: patch.delivery_contact_name,
      delivery_contact_phone: patch.delivery_contact_phone,
      delivery_address: patch.delivery_address,
    });
  }

  return user;
}

export function listHealthTagOptions(): HealthTag[] {
  return [...HEALTH_TAG_OPTIONS];
}
