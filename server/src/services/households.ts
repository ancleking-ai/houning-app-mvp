import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";

export type HouseholdRole = "owner" | "member" | "caregiver";

export interface Household {
  household_id: string;
  name: string;
  invite_code: string;
  created_at: string;
}

export interface HouseholdMember {
  user_id: string;
  role: HouseholdRole;
  display_name: string;
  joined_at: string;
  family_size: number;
}

export interface HouseholdDetail {
  household: Household;
  members: HouseholdMember[];
  my_role: HouseholdRole | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateInviteCode(): string {
  const db = getDb();
  let code = "";
  do {
    code = String(Math.floor(100000 + Math.random() * 900000));
  } while (
    db.prepare(`SELECT 1 FROM households WHERE invite_code = ?`).get(code)
  );
  return code;
}

export function getMemberRecord(
  userId: string
): { household_id: string; role: HouseholdRole; display_name: string } | null {
  const row = getDb()
    .prepare(
      `SELECT household_id, role, display_name
       FROM household_members
       WHERE user_id = ?`
    )
    .get(userId) as
    | { household_id: string; role: HouseholdRole; display_name: string }
    | undefined;

  return row ?? null;
}

export function userInHousehold(userId: string, householdId: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM household_members WHERE user_id = ? AND household_id = ?`
    )
    .get(userId, householdId);
  return Boolean(row);
}

export function canManageMember(actorUserId: string, targetUserId: string): boolean {
  if (actorUserId === targetUserId) {
    return true;
  }

  const actor = getMemberRecord(actorUserId);
  const target = getMemberRecord(targetUserId);
  if (!actor || !target) {
    return false;
  }
  if (actor.household_id !== target.household_id) {
    return false;
  }
  return actor.role === "owner" || actor.role === "caregiver";
}

export function canViewMemberData(actorUserId: string, targetUserId: string): boolean {
  return canManageMember(actorUserId, targetUserId);
}

export function createHousehold(
  userId: string,
  name = "我的家庭",
  displayName = "我"
): HouseholdDetail {
  const existing = getMemberRecord(userId);
  if (existing) {
    throw new Error("您已加入家庭组，无法重复创建");
  }

  const household: Household = {
    household_id: randomUUID(),
    name,
    invite_code: generateInviteCode(),
    created_at: nowIso(),
  };

  const db = getDb();
  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO households (household_id, name, invite_code, created_at)
       VALUES (@household_id, @name, @invite_code, @created_at)`
    ).run(household);

    db.prepare(
      `INSERT INTO household_members (household_id, user_id, role, display_name, joined_at)
       VALUES (@household_id, @user_id, 'owner', @display_name, @joined_at)`
    ).run({
      household_id: household.household_id,
      user_id: userId,
      display_name: displayName,
      joined_at: nowIso(),
    });
  });

  insert();

  return getHouseholdForUser(userId)!;
}

export function joinHousehold(
  userId: string,
  inviteCode: string,
  displayName: string,
  role: HouseholdRole = "member"
): HouseholdDetail {
  if (role === "owner") {
    throw new Error("无法以主账号身份加入，请创建新家庭组");
  }

  const existing = getMemberRecord(userId);
  if (existing) {
    throw new Error("您已加入家庭组，请先退出后再加入");
  }

  const household = getDb()
    .prepare(
      `SELECT household_id, name, invite_code, created_at
       FROM households
       WHERE invite_code = ?`
    )
    .get(inviteCode) as Household | undefined;

  if (!household) {
    throw new Error("邀请码无效，请检查后重试");
  }

  getDb()
    .prepare(
      `INSERT INTO household_members (household_id, user_id, role, display_name, joined_at)
       VALUES (@household_id, @user_id, @role, @display_name, @joined_at)`
    )
    .run({
      household_id: household.household_id,
      user_id: userId,
      role,
      display_name: displayName,
      joined_at: nowIso(),
    });

  return getHouseholdForUser(userId)!;
}

export function getHouseholdForUser(userId: string): HouseholdDetail | null {
  const membership = getMemberRecord(userId);
  if (!membership) {
    return null;
  }

  const household = getDb()
    .prepare(
      `SELECT household_id, name, invite_code, created_at
       FROM households
       WHERE household_id = ?`
    )
    .get(membership.household_id) as Household;

  const members = getDb()
    .prepare(
      `SELECT hm.user_id, hm.role, hm.display_name, hm.joined_at, u.family_size
       FROM household_members hm
       JOIN users u ON u.user_id = hm.user_id
       WHERE hm.household_id = ?
       ORDER BY
         CASE hm.role
           WHEN 'owner' THEN 0
           WHEN 'member' THEN 1
           WHEN 'caregiver' THEN 2
         END,
         hm.joined_at`
    )
    .all(membership.household_id) as HouseholdMember[];

  return {
    household,
    members,
    my_role: membership.role,
  };
}

export function leaveHousehold(userId: string): void {
  const membership = getMemberRecord(userId);
  if (!membership) {
    throw new Error("您尚未加入任何家庭组");
  }

  if (membership.role === "owner") {
    const count = (
      getDb()
        .prepare(
          `SELECT COUNT(*) AS n FROM household_members WHERE household_id = ?`
        )
        .get(membership.household_id) as { n: number }
    ).n;

    if (count > 1) {
      throw new Error("主账号退出前，请先将主账号转移给其他成员，或请其他成员先退出");
    }

    getDb()
      .prepare(`DELETE FROM households WHERE household_id = ?`)
      .run(membership.household_id);
  }

  getDb()
    .prepare(`DELETE FROM household_members WHERE user_id = ?`)
    .run(userId);
}
