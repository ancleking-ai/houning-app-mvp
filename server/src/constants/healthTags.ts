/** 可选的健康偏好标签（用户设置 + 菜谱标注） */
export const HEALTH_TAG_OPTIONS = ["低盐", "低糖", "控脂", "清淡"] as const;

export type HealthTag = (typeof HEALTH_TAG_OPTIONS)[number];

/** 各菜谱健康标签（手工标注，不修改 CSV） */
export const RECIPE_HEALTH_TAGS: Record<string, string> = {
  R001: "低盐|清淡|控脂",
  R002: "控脂|清淡",
  R003: "高蛋白",
  R004: "低盐|清淡|控脂",
  R005: "控脂|清淡|低糖",
  R006: "控脂",
  R007: "高蛋白",
  R008: "低盐|清淡",
  R009: "控脂",
  R010: "控脂",
  R011: "高蛋白",
  R012: "低盐|清淡|低糖|控脂",
  R013: "控脂|低盐",
  R014: "低盐|清淡|控脂|高蛋白",
  R015: "低盐|高蛋白",
  R016: "清淡|控脂|低盐",
  R017: "清淡|低盐",
  R018: "低盐|清淡|控脂|低糖",
  R019: "控脂",
  R020: "清淡|低糖",
  R021: "控脂",
  R022: "控脂",
  R023: "低盐|清淡|控脂",
  R024: "控脂",
  R025: "控脂",
};

export function getHealthTagsForRecipe(recipeId: string): string {
  return RECIPE_HEALTH_TAGS[recipeId] ?? "清淡";
}

export function isValidHealthTag(tag: string): tag is HealthTag {
  return (HEALTH_TAG_OPTIONS as readonly string[]).includes(tag);
}

export function countHealthTagMatches(
  recipeHealthTags: string,
  userPreferences: string[]
): number {
  if (userPreferences.length === 0) {
    return 0;
  }
  const tags = new Set(recipeHealthTags.split("|").filter(Boolean));
  return userPreferences.filter((pref) => tags.has(pref)).length;
}
