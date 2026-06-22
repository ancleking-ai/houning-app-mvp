import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import {
  isValidAgeGroup,
  isValidRelation,
  isValidTastePreference,
  type FamilyMemberAgeGroup,
  type FamilyMemberRelation,
} from "../constants/familyMembers.js";
import {
  CHRONIC_CONDITION_NONE,
  FOOD_ALLERGY_NONE,
  isValidChronicCondition,
  isValidDietaryGoal,
  isValidDietaryRestriction,
  isValidFoodAllergy,
  isValidNutritionFocus,
} from "../constants/memberHealthProfile.js";
import { isValidHealthTag } from "../constants/healthTags.js";
import { issueFamilyProfileCoupon, hasFamilyProfileCoupon } from "./plazaCoupons.js";
import {
  buildFamilyDietaryConstraints,
  deriveHealthTagsFromMemberHealth,
  type FamilyDietaryConstraints,
} from "./memberHealthMatching.js";
import { getUserById, updateUserFamilySize, updateUserHealthPreferences, type User } from "./users.js";
import { refreshMemberHabitTags } from "./memberHabitTags.js";
import type { MemberCoupon } from "./plazaCoupons.js";

export interface FamilyMemberProfile {
  member_id: string;
  nickname: string;
  relation: FamilyMemberRelation;
  age_group: FamilyMemberAgeGroup;
  health_tags: string[];
  taste_preferences: string[];
  food_allergies: string[];
  chronic_conditions: string[];
  dietary_restrictions: string[];
  dietary_goals: string[];
  nutrition_focus: string[];
  custom_notes: string;
  sort_order: number;
}

export interface FamilyMemberInput {
  member_id?: string;
  nickname: string;
  relation: string;
  age_group: string;
  health_tags?: string[];
  taste_preferences?: string[];
  food_allergies?: string[];
  chronic_conditions?: string[];
  dietary_restrictions?: string[];
  dietary_goals?: string[];
  nutrition_focus?: string[];
  custom_notes?: string;
}

export interface FamilyProfileStatus {
  members: FamilyMemberProfile[];
  family_size: number;
  profile_complete: boolean;
  completed_count: number;
  coupon_claimed: boolean;
  aggregated_health_preferences: string[];
  dietary_constraints: FamilyDietaryConstraints;
  family_profile_completed_at: string | null;
}

type MemberRow = {
  member_id: string;
  user_id: string;
  nickname: string;
  relation: string;
  age_group: string;
  health_tags: string;
  taste_preferences: string;
  food_allergies: string;
  chronic_conditions: string;
  dietary_restrictions: string;
  dietary_goals: string;
  nutrition_focus: string;
  custom_notes: string | null;
  sort_order: number;
};

function nowIso(): string {
  return new Date().toISOString();
}

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function sanitizeFoodAllergies(values: string[]): string[] {
  const filtered = values.filter(isValidFoodAllergy);
  if (filtered.includes(FOOD_ALLERGY_NONE)) {
    return [FOOD_ALLERGY_NONE];
  }
  return [...new Set(filtered)];
}

function sanitizeChronicConditions(values: string[]): string[] {
  const filtered = values.filter(isValidChronicCondition);
  if (filtered.includes(CHRONIC_CONDITION_NONE)) {
    return [CHRONIC_CONDITION_NONE];
  }
  return [...new Set(filtered)];
}

function mapMemberRow(row: MemberRow): FamilyMemberProfile {
  return {
    member_id: row.member_id,
    nickname: row.nickname,
    relation: row.relation as FamilyMemberRelation,
    age_group: row.age_group as FamilyMemberAgeGroup,
    health_tags: parseStringArray(row.health_tags).filter(isValidHealthTag),
    taste_preferences: parseStringArray(row.taste_preferences).filter(isValidTastePreference),
    food_allergies: sanitizeFoodAllergies(parseStringArray(row.food_allergies)),
    chronic_conditions: sanitizeChronicConditions(parseStringArray(row.chronic_conditions)),
    dietary_restrictions: parseStringArray(row.dietary_restrictions).filter(
      isValidDietaryRestriction
    ),
    dietary_goals: parseStringArray(row.dietary_goals).filter(isValidDietaryGoal),
    nutrition_focus: parseStringArray(row.nutrition_focus).filter(isValidNutritionFocus),
    custom_notes: row.custom_notes?.trim() ?? "",
    sort_order: row.sort_order,
  };
}

export function isMemberProfileComplete(member: FamilyMemberProfile): boolean {
  const nicknameOk = member.nickname.trim().length >= 1;
  const preferenceOk =
    member.health_tags.length >= 1 || member.taste_preferences.length >= 1;
  const allergyOk = member.food_allergies.length >= 1;
  const conditionOk = member.chronic_conditions.length >= 1;

  return (
    nicknameOk &&
    isValidRelation(member.relation) &&
    isValidAgeGroup(member.age_group) &&
    preferenceOk &&
    allergyOk &&
    conditionOk
  );
}

export function isFamilyProfileComplete(
  members: FamilyMemberProfile[],
  familySize: number
): boolean {
  if (members.length !== familySize || familySize < 1) {
    return false;
  }
  return members.every(isMemberProfileComplete);
}

export function aggregateHealthPreferences(
  members: FamilyMemberProfile[]
): string[] {
  return deriveHealthTagsFromMemberHealth(members);
}

export function getFamilyDietaryConstraintsForUser(
  userId: string
): FamilyDietaryConstraints {
  return buildFamilyDietaryConstraints(listFamilyMembers(userId));
}

function getFamilyProfileCompletedAt(userId: string): string | null {
  const row = getDb()
    .prepare(`SELECT family_profile_completed_at FROM users WHERE user_id = ?`)
    .get(userId) as { family_profile_completed_at: string | null } | undefined;
  return row?.family_profile_completed_at ?? null;
}

function setFamilyProfileCompletedAt(userId: string, at: string): void {
  getDb()
    .prepare(
      `UPDATE users SET family_profile_completed_at = ?, updated_at = ? WHERE user_id = ?`
    )
    .run(at, nowIso(), userId);
}

export function listFamilyMembers(userId: string): FamilyMemberProfile[] {
  const rows = getDb()
    .prepare(
      `SELECT member_id, user_id, nickname, relation, age_group, health_tags,
              taste_preferences, food_allergies, chronic_conditions,
              dietary_restrictions, dietary_goals, nutrition_focus, custom_notes,
              sort_order
       FROM family_member_profiles
       WHERE user_id = ?
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all(userId) as MemberRow[];

  return rows.map(mapMemberRow);
}

export function getFamilyProfileStatus(userId: string): FamilyProfileStatus | null {
  const user = getUserById(userId);
  if (!user) {
    return null;
  }

  const members = listFamilyMembers(userId);
  const completedCount = members.filter(isMemberProfileComplete).length;
  const profileComplete = isFamilyProfileComplete(members, user.family_size);
  const aggregated = aggregateHealthPreferences(members);
  const dietary_constraints = buildFamilyDietaryConstraints(members);

  return {
    members,
    family_size: user.family_size,
    profile_complete: profileComplete,
    completed_count: completedCount,
    coupon_claimed: hasFamilyProfileCoupon(userId),
    aggregated_health_preferences:
      aggregated.length > 0 ? aggregated : user.health_preferences,
    dietary_constraints,
    family_profile_completed_at: getFamilyProfileCompletedAt(userId),
  };
}

export function getEffectiveHealthPreferences(userId: string): string[] {
  const status = getFamilyProfileStatus(userId);
  if (!status) {
    return [];
  }
  return status.aggregated_health_preferences;
}

function validateMemberInput(
  input: FamilyMemberInput,
  index: number
): string | null {
  if (typeof input.nickname !== "string" || input.nickname.trim().length === 0) {
    return `第 ${index + 1} 位成员：请填写昵称`;
  }
  if (input.nickname.trim().length > 20) {
    return `第 ${index + 1} 位成员：昵称不超过 20 字`;
  }
  if (!isValidRelation(input.relation)) {
    return `第 ${index + 1} 位成员：关系无效`;
  }
  if (!isValidAgeGroup(input.age_group)) {
    return `第 ${index + 1} 位成员：年龄段无效`;
  }

  const healthTags = Array.isArray(input.health_tags)
    ? input.health_tags.filter(isValidHealthTag)
    : [];
  const tastePrefs = Array.isArray(input.taste_preferences)
    ? input.taste_preferences.filter(isValidTastePreference)
    : [];
  const foodAllergies = sanitizeFoodAllergies(
    Array.isArray(input.food_allergies)
      ? input.food_allergies.filter(isValidFoodAllergy)
      : []
  );
  const chronicConditions = sanitizeChronicConditions(
    Array.isArray(input.chronic_conditions)
      ? input.chronic_conditions.filter(isValidChronicCondition)
      : []
  );

  if (healthTags.length === 0 && tastePrefs.length === 0) {
    return `第 ${index + 1} 位成员：请至少选择一项健康或口味偏好`;
  }
  if (foodAllergies.length === 0) {
    return `第 ${index + 1} 位成员：请选择过敏食物（无过敏请选「无已知过敏」）`;
  }
  if (chronicConditions.length === 0) {
    return `第 ${index + 1} 位成员：请选择慢性病情况（无请选「无」）`;
  }

  if (typeof input.custom_notes === "string" && input.custom_notes.length > 100) {
    return `第 ${index + 1} 位成员：补充说明不超过 100 字`;
  }

  return null;
}

const MAX_FAMILY_MEMBERS = 8;

export function replaceFamilyMembers(
  userId: string,
  inputs: FamilyMemberInput[]
): { status: FamilyProfileStatus; user: User } {
  const user = getUserById(userId);
  if (!user) {
    throw new Error(`用户 ${userId} 不存在`);
  }

  if (!Array.isArray(inputs)) {
    throw new Error("members 必须是数组");
  }

  if (inputs.length > MAX_FAMILY_MEMBERS) {
    throw new Error(`家庭成员最多 ${MAX_FAMILY_MEMBERS} 人`);
  }

  const toSave = inputs.filter((input) => input.nickname.trim().length > 0);

  for (let i = 0; i < toSave.length; i += 1) {
    const error = validateMemberInput(toSave[i], i);
    if (error) {
      throw new Error(error);
    }
  }

  const db = getDb();
  const now = nowIso();

  const replaceAll = db.transaction(() => {
    db.prepare(`DELETE FROM family_member_profiles WHERE user_id = ?`).run(userId);

    const insert = db.prepare(
      `INSERT INTO family_member_profiles (
         member_id, user_id, nickname, relation, age_group,
         health_tags, taste_preferences, food_allergies, chronic_conditions,
         dietary_restrictions, dietary_goals, nutrition_focus, custom_notes,
         sort_order, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    toSave.forEach((input, index) => {
      const memberId =
        typeof input.member_id === "string" && input.member_id.trim().length > 0
          ? input.member_id.trim()
          : randomUUID().replace(/-/g, "").slice(0, 16);

      const healthTags = (input.health_tags ?? []).filter(isValidHealthTag);
      const tastePrefs = (input.taste_preferences ?? []).filter(isValidTastePreference);
      const foodAllergies = sanitizeFoodAllergies(
        (input.food_allergies ?? []).filter(isValidFoodAllergy)
      );
      const chronicConditions = sanitizeChronicConditions(
        (input.chronic_conditions ?? []).filter(isValidChronicCondition)
      );
      const dietaryRestrictions = (input.dietary_restrictions ?? []).filter(
        isValidDietaryRestriction
      );
      const dietaryGoals = (input.dietary_goals ?? []).filter(isValidDietaryGoal);
      const nutritionFocus = (input.nutrition_focus ?? []).filter(isValidNutritionFocus);
      const customNotes =
        typeof input.custom_notes === "string" ? input.custom_notes.trim().slice(0, 100) : "";

      insert.run(
        memberId,
        userId,
        input.nickname.trim(),
        input.relation,
        input.age_group,
        JSON.stringify([...new Set(healthTags)]),
        JSON.stringify([...new Set(tastePrefs)]),
        JSON.stringify(foodAllergies),
        JSON.stringify(chronicConditions),
        JSON.stringify([...new Set(dietaryRestrictions)]),
        JSON.stringify([...new Set(dietaryGoals)]),
        JSON.stringify([...new Set(nutritionFocus)]),
        customNotes || null,
        index,
        now,
        now
      );
    });
  });

  replaceAll();

  if (toSave.length > 0) {
    const nextFamilySize = Math.min(MAX_FAMILY_MEMBERS, Math.max(toSave.length, 1));
    if (nextFamilySize !== user.family_size) {
      updateUserFamilySize(userId, nextFamilySize);
    }
  }

  const members = listFamilyMembers(userId);
  const aggregated = aggregateHealthPreferences(members);

  if (aggregated.length > 0) {
    updateUserHealthPreferences(userId, aggregated);
  }

  const profileComplete = isFamilyProfileComplete(members, user.family_size);
  if (profileComplete && !getFamilyProfileCompletedAt(userId)) {
    setFamilyProfileCompletedAt(userId, now);
  }

  const updatedUser = getUserById(userId);
  if (!updatedUser) {
    throw new Error(`用户 ${userId} 不存在`);
  }

  const status = getFamilyProfileStatus(userId);
  if (!status) {
    throw new Error(`用户 ${userId} 不存在`);
  }

  refreshMemberHabitTags(userId);

  return { status, user: updatedUser };
}

export function claimFamilyProfileCoupon(
  userId: string
): { coupon: MemberCoupon; status: FamilyProfileStatus } {
  const status = getFamilyProfileStatus(userId);
  if (!status) {
    throw new Error(`用户 ${userId} 不存在`);
  }

  if (!status.profile_complete) {
    throw new Error("请先完善全部家庭成员信息后再领取优惠券");
  }

  if (status.coupon_claimed) {
    throw new Error("完善资料券已领取");
  }

  const coupon = issueFamilyProfileCoupon(userId);
  if (!coupon) {
    throw new Error("完善资料券已领取");
  }

  const refreshed = getFamilyProfileStatus(userId);
  if (!refreshed) {
    throw new Error(`用户 ${userId} 不存在`);
  }

  return { coupon, status: refreshed };
}
