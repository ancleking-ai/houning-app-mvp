import { isQuickDish } from "../../utils/recipeTags.js";
import { getFeaturedTags, getStoreRecommendContext } from "../recommendStoreContext.js";
import { getFirstSaleIngredientName } from "../recommendReason.js";
import type { CoverageStats, FeatureKey, MemberPersonalization, ScoredRecipe } from "./types.js";

function tasteLabel(member: MemberPersonalization): string | null {
  if (member.taste_preferences.length === 0) {
    return null;
  }
  return member.taste_preferences.slice(0, 2).join("、");
}

function healthLabel(member: MemberPersonalization): string | null {
  if (member.health_preferences.length === 0) {
    return null;
  }
  return member.health_preferences.slice(0, 2).join("、");
}

export function buildRecommendReason(
  scored: ScoredRecipe,
  member: MemberPersonalization,
  slotId?: string
): string {
  const { recipe, coverage, top_feature } = scored;

  if (top_feature === "coverage" && coverage && coverage.ratio >= 0.75) {
    return "主要食材您都有了，今晚就能做";
  }
  if (
    top_feature === "coverage" &&
    coverage &&
    coverage.main_match_count >= 1 &&
    coverage.ratio >= 0.55
  ) {
    return `已备齐 ${coverage.main_match_count} 样主材，再补少量辅料即可`;
  }
  if (top_feature === "missing_on_sale" && coverage && coverage.missing_on_sale >= 1) {
    return `再补 ${coverage.missing_on_sale} 样特价食材即可开做`;
  }
  if (top_feature === "match_count" && coverage && coverage.match_count >= 2) {
    return `您已买到 ${coverage.match_count} 样主要食材`;
  }
  if (top_feature === "coverage" && coverage && coverage.match_count >= 1) {
    return "用现有食材就能做";
  }
  if (top_feature === "purchase_affinity") {
    return "根据您的常购习惯推荐";
  }
  if (top_feature === "taste_match") {
    const taste = tasteLabel(member);
    return taste ? `符合您家「${taste}」口味` : "符合家庭口味偏好";
  }
  if (top_feature === "health_match") {
    const health = healthLabel(member);
    return health ? `适合${health}需求` : "适合您的健康偏好";
  }
  if (top_feature === "family_fit") {
    if (member.has_child) {
      return "孩子也会喜欢";
    }
    if (member.has_elder) {
      return "适合长辈的清淡选择";
    }
  }
  if (top_feature === "habit_match") {
    const snapshot = member.habit_tags;
    if (snapshot && snapshot.tags.length > 0) {
      const labels = snapshot.tags.slice(0, 2).map((tag) => tag.tag_label);
      return `贴合您的习惯：${labels.join("、")}`;
    }
    return "贴合您的购物习惯";
  }
  if (top_feature === "featured_tag") {
    const featured = getFeaturedTags().filter((tag) => recipe.category_tags.includes(tag));
    if (featured.length > 0) {
      return `本周主推：${featured.join("、")}`;
    }
    return "本周主推菜谱";
  }
  if (top_feature === "context_match") {
    const ctx = getStoreRecommendContext();
    return ctx.context_label ? `${ctx.context_label}推荐` : "当下情境推荐";
  }
  if (top_feature === "season_match") {
    const ctx = getStoreRecommendContext();
    return ctx.season_label ? `${ctx.season_label}推荐` : "当季推荐";
  }
  if (top_feature === "sale" && recipe.sale_ingredient_count > 0) {
    const name = getFirstSaleIngredientName(recipe.recipe_id);
    return name ? `含今日特价食材：${name}` : "含今日特价食材";
  }
  if (slotId === "home" || (top_feature === "quick_bonus" && !isQuickDish(recipe.category_tags))) {
    return "家常菜推荐";
  }
  if (isQuickDish(recipe.category_tags)) {
    if (recipe.cooking_time_minutes != null) {
      return `快手好做，${recipe.cooking_time_minutes}分钟搞定`;
    }
    return "快手好做";
  }

  return "为您精选";
}

export function detectBrowseSlotReason(
  scored: ScoredRecipe,
  index: number,
  slotIds: string[]
): string | undefined {
  return slotIds[index];
}

export function formatCoverageForLabels(coverage?: CoverageStats): number | undefined {
  return coverage?.match_count;
}

export function topFeatureKey(scored: ScoredRecipe): FeatureKey {
  return scored.top_feature;
}
