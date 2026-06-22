export const FAMILY_MEMBER_RELATIONS = [
  "self",
  "spouse",
  "parent",
  "child",
  "other",
] as const;

export type FamilyMemberRelation = (typeof FAMILY_MEMBER_RELATIONS)[number];

export const FAMILY_MEMBER_RELATION_LABELS: Record<FamilyMemberRelation, string> = {
  self: "本人",
  spouse: "配偶",
  parent: "父母",
  child: "孩子",
  other: "其他",
};

export const FAMILY_MEMBER_AGE_GROUPS = [
  "0-6",
  "7-12",
  "13-17",
  "18-59",
  "60+",
] as const;

export type FamilyMemberAgeGroup = (typeof FAMILY_MEMBER_AGE_GROUPS)[number];

export const FAMILY_MEMBER_AGE_GROUP_LABELS: Record<FamilyMemberAgeGroup, string> = {
  "0-6": "0–6 岁",
  "7-12": "7–12 岁",
  "13-17": "13–17 岁",
  "18-59": "18–59 岁",
  "60+": "60 岁+",
};

export const TASTE_PREFERENCE_OPTIONS = [
  "偏辣",
  "喜甜",
  "清淡",
  "重口",
  "孩子爱吃",
] as const;

export type TastePreference = (typeof TASTE_PREFERENCE_OPTIONS)[number];

export function isValidRelation(value: string): value is FamilyMemberRelation {
  return (FAMILY_MEMBER_RELATIONS as readonly string[]).includes(value);
}

export function isValidAgeGroup(value: string): value is FamilyMemberAgeGroup {
  return (FAMILY_MEMBER_AGE_GROUPS as readonly string[]).includes(value);
}

export function isValidTastePreference(value: string): value is TastePreference {
  return (TASTE_PREFERENCE_OPTIONS as readonly string[]).includes(value);
}
