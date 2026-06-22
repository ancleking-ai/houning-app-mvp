export function formatHealthTags(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw.split("|").filter(Boolean);
}

export function countHealthTagMatches(
  recipeHealthTags: string | undefined,
  userPreferences: string[]
): number {
  if (userPreferences.length === 0) {
    return 0;
  }
  const tags = new Set(formatHealthTags(recipeHealthTags));
  return userPreferences.filter((pref) => tags.has(pref)).length;
}

/** 至少命中一项用户偏好 */
export function matchesHealthPreferences(
  recipeHealthTags: string | undefined,
  userPreferences: string[]
): boolean {
  return countHealthTagMatches(recipeHealthTags, userPreferences) > 0;
}

export function getMatchedHealthTags(
  recipeHealthTags: string | undefined,
  userPreferences: string[]
): string[] {
  const tags = new Set(formatHealthTags(recipeHealthTags));
  return userPreferences.filter((pref) => tags.has(pref));
}
