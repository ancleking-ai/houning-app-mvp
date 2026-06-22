import { countHealthTagMatches } from "../../constants/healthTags.js";
import type { FeatureKey, RecommendInput, SceneWeights } from "./types.js";
import type { MemberPersonalization } from "./types.js";
import type { RecipeFeatures } from "./types.js";
import { summarizeHabitTagsForDebug } from "../memberHabitTags.js";

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  coverage: "主材覆盖率",
  match_count: "已购主材数",
  missing_on_sale: "缺料在特价",
  missing_penalty: "缺料惩罚",
  sale: "特价食材",
  health_match: "健康偏好",
  taste_match: "口味偏好",
  family_fit: "家庭结构",
  quick_bonus: "快手省时",
  purchase_affinity: "常购习惯",
  behavior_affinity: "浏览/清单",
  freshness_penalty: "新鲜度(减分)",
  season_match: "应季",
  context_match: "日历情境",
  featured_tag: "本周主推",
  habit_match: "习惯标签",
  mode_fit: "计划模式",
};

export function applyHealthBoostFilter(
  candidates: RecipeFeatures[],
  member: MemberPersonalization,
  healthBoost?: boolean
): RecipeFeatures[] {
  if (!healthBoost || member.health_preferences.length === 0) {
    return candidates;
  }
  return candidates.filter(
    (recipe) =>
      countHealthTagMatches(recipe.health_tags, member.health_preferences) > 0
  );
}

export function summarizeMember(member: MemberPersonalization) {
  const topPurchases = [...member.signals.purchase_product_freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([product_id, count]) => ({ product_id, count }));

  return {
    user_id: member.user_id ?? null,
    health_preferences: member.health_preferences,
    taste_preferences: member.taste_preferences,
    has_child: member.has_child,
    has_elder: member.has_elder,
    profile_complete: member.profile_complete ?? false,
    diversity_seed: member.diversity_seed,
    constraints: member.constraints
      ? {
          allergies: member.constraints.allergies,
          dietary_restrictions: member.constraints.dietary_restrictions,
          chronic_conditions: member.constraints.chronic_conditions,
        }
      : null,
    signals: {
      purchase_product_top: topPurchases,
      viewed_recipe_count: member.signals.viewed_recipe_freq.size,
      selected_recipe_ids: [...member.signals.selected_recipe_ids],
      recent_impression_count: member.signals.recent_impression_recipe_ids.size,
    },
    habit_tags: member.habit_tags ? summarizeHabitTagsForDebug(member.habit_tags) : null,
    list_match: member.habit_tags?.list_match
      ? {
          session_count: member.habit_tags.list_match.session_count,
          high_match_sessions: member.habit_tags.list_match.high_match_sessions,
          avg_match_rate: member.habit_tags.list_match.avg_match_rate,
        }
      : null,
  };
}

export function summarizeWeights(weights: SceneWeights): Record<string, number> {
  return { ...weights };
}

export function parseRecommendDebugInput(body: unknown): RecommendInput | string {
  if (!body || typeof body !== "object") {
    return "请求体无效";
  }
  const raw = body as Record<string, unknown>;
  const scene = raw.scene;
  if (scene !== "browse" && scene !== "post_purchase" && scene !== "meal_plan") {
    return "scene 必填，且为 browse | post_purchase | meal_plan";
  }

  const limitRaw = raw.limit ?? 8;
  const limit = Number(limitRaw);
  if (!Number.isFinite(limit) || limit < 1 || limit > 25) {
    return "limit 必须是 1–25 的数字";
  }

  let product_ids: string[] | undefined;
  if (raw.product_ids !== undefined) {
    if (!Array.isArray(raw.product_ids)) {
      return "product_ids 必须是字符串数组";
    }
    product_ids = raw.product_ids.filter((id): id is string => typeof id === "string");
  }

  if (scene === "post_purchase" && (!product_ids || product_ids.length === 0)) {
    return "购后场景需提供 product_ids";
  }

  let meal_plan_mode: RecommendInput["meal_plan_mode"];
  if (raw.meal_plan_mode !== undefined) {
    if (raw.meal_plan_mode !== "quick" && raw.meal_plan_mode !== "healthy" && raw.meal_plan_mode !== "family") {
      return "meal_plan_mode 无效";
    }
    meal_plan_mode = raw.meal_plan_mode;
  }

  return {
    scene,
    limit,
    user_id: typeof raw.user_id === "string" ? raw.user_id.trim() : undefined,
    health_preferences: Array.isArray(raw.health_preferences)
      ? raw.health_preferences.filter((p): p is string => typeof p === "string")
      : undefined,
    health_boost: raw.health_boost === true,
    product_ids,
    meal_plan_mode,
    day_count: raw.day_count !== undefined ? Number(raw.day_count) : undefined,
    record_impressions: false,
  };
}
