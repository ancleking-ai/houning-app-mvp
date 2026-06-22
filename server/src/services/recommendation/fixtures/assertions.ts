import { isQuickDish } from "../../../utils/recipeTags.js";
import type { FeatureKey } from "../types.js";

const REASON_HINTS: Partial<Record<FeatureKey, RegExp[]>> = {
  coverage: [/主要食材|主材|现有食材/],
  missing_on_sale: [/特价食材/],
  match_count: [/买到.*食材|主要食材/],
  purchase_affinity: [/常购习惯/],
  taste_match: [/口味/],
  health_match: [/健康|适合/],
  family_fit: [/孩子|长辈|清淡选择/],
  habit_match: [/习惯/],
  featured_tag: [/主推/],
  context_match: [/推荐$/],
  season_match: [/推荐$/],
  sale: [/特价/],
  quick_bonus: [/快手|分钟|家常菜/],
};

export function reasonAlignsWithTopFeature(
  topFeature: FeatureKey,
  reason: string,
  slotId?: string,
  categoryTags?: string
): boolean {
  if (slotId === "home") {
    return /家常菜/.test(reason);
  }
  if (slotId === "quick") {
    return /快手|分钟/.test(reason) || isQuickDish(categoryTags ?? "");
  }
  if (slotId === "store" && topFeature === "sale") {
    return /特价/.test(reason);
  }

  const hints = REASON_HINTS[topFeature];
  if (!hints || hints.length === 0) {
    return reason.length > 0;
  }
  return hints.some((pattern) => pattern.test(reason));
}

export function browseSlotsAreDiverse(recipes: { category_tags: string }[]): boolean {
  if (recipes.length < 4) {
    return false;
  }
  const hasQuick = recipes.some((recipe) => isQuickDish(recipe.category_tags));
  const hasHomeStyle = recipes.some(
    (recipe) =>
      recipe.category_tags.includes("家常菜") && !isQuickDish(recipe.category_tags)
  );
  const distinctTags = new Set(
    recipes.flatMap((recipe) =>
      recipe.category_tags.split("|").map((tag) => tag.trim()).filter(Boolean)
    )
  );
  return hasQuick && hasHomeStyle && distinctTags.size >= 4;
}
