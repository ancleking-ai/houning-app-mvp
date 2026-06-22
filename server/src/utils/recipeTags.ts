export function isQuickDish(categoryTags: string): boolean {
  return categoryTags.includes("快手菜") || categoryTags.includes("预制菜");
}

export function matchesTagFilter(categoryTags: string, tag: string): boolean {
  if (tag === "快手菜") {
    return isQuickDish(categoryTags);
  }
  return categoryTags.includes(tag);
}
