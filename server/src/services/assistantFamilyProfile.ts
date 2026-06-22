import { FAMILY_MEMBER_RELATION_LABELS } from "../constants/familyMembers.js";
import {
  CHRONIC_CONDITION_NONE,
  FOOD_ALLERGY_NONE,
} from "../constants/memberHealthProfile.js";
import {
  getEffectiveHealthPreferences,
  getFamilyDietaryConstraintsForUser,
  getFamilyProfileStatus,
  type FamilyMemberProfile,
} from "./familyMembers.js";
import {
  filterRecipesByConstraints,
  type FamilyDietaryConstraints,
} from "./memberHealthMatching.js";
import {
  getPersonalizedRecommendations,
  getRecommendationsByProducts,
  type RecipeRecommendation,
} from "./recipes.js";
import { buildRecipeRecommendLabels, buildRecommendationContextSummary } from "./recipeRecommendLabels.js";
import { getPurchaseStatus } from "./savedShoppingList.js";
import { buildCoverageHintClause } from "../utils/coverageHint.js";

export interface FamilyProfileSnapshot {
  family_size: number;
  health_preferences: string[];
  profile_complete: boolean;
  coupon_claimed: boolean;
  completed_count: number;
  members: Array<{
    nickname: string;
    relation_label: string;
    food_allergies: string[];
    chronic_conditions: string[];
    dietary_restrictions: string[];
    dietary_goals: string[];
    nutrition_focus: string[];
    custom_notes: string;
  }>;
  constraints_summary: string;
}

function activeTags(values: string[], noneValue: string): string[] {
  return values.filter((item) => item !== noneValue);
}

function formatConstraintsSummary(constraints: FamilyDietaryConstraints): string {
  const parts: string[] = [];
  if (constraints.allergies.length > 0) {
    parts.push(`过敏：${constraints.allergies.join("、")}`);
  }
  if (constraints.chronic_conditions.length > 0) {
    parts.push(`慢性病：${constraints.chronic_conditions.join("、")}`);
  }
  if (constraints.dietary_restrictions.length > 0) {
    parts.push(`忌口：${constraints.dietary_restrictions.join("、")}`);
  }
  if (constraints.dietary_goals.length > 0) {
    parts.push(`饮食目标：${constraints.dietary_goals.join("、")}`);
  }
  if (constraints.nutrition_focus.length > 0) {
    parts.push(`营养侧重：${constraints.nutrition_focus.join("、")}`);
  }
  return parts.length > 0 ? parts.join("；") : "暂无特殊限制";
}

function mapMember(member: FamilyMemberProfile) {
  return {
    nickname: member.nickname,
    relation_label:
      FAMILY_MEMBER_RELATION_LABELS[member.relation] ?? member.relation,
    food_allergies: activeTags(member.food_allergies, FOOD_ALLERGY_NONE),
    chronic_conditions: activeTags(member.chronic_conditions, CHRONIC_CONDITION_NONE),
    dietary_restrictions: member.dietary_restrictions,
    dietary_goals: member.dietary_goals,
    nutrition_focus: member.nutrition_focus,
    custom_notes: member.custom_notes,
  };
}

export function getFamilyProfileSnapshot(userId: string): FamilyProfileSnapshot | null {
  const status = getFamilyProfileStatus(userId);
  if (!status) {
    return null;
  }

  const constraints = status.dietary_constraints;

  return {
    family_size: status.family_size,
    health_preferences: status.aggregated_health_preferences,
    profile_complete: status.profile_complete,
    coupon_claimed: status.coupon_claimed,
    completed_count: status.completed_count,
    members: status.members.map(mapMember),
    constraints_summary: formatConstraintsSummary(constraints),
  };
}

export function getFamilyConstraintHintForAssistant(userId: string): string {
  const snapshot = getFamilyProfileSnapshot(userId);
  if (!snapshot) {
    return "";
  }
  if (snapshot.constraints_summary === "暂无特殊限制") {
    return "";
  }
  return `已按家庭档案过滤（${snapshot.constraints_summary}）。`;
}

export function toolFamilyProfileGet(userId: string) {
  const snapshot = getFamilyProfileSnapshot(userId);
  if (!snapshot) {
    throw new Error("用户不存在");
  }

  const memberLines =
    snapshot.members.length === 0
      ? ["尚未添加家庭成员"]
      : snapshot.members.map((member) => {
          const details: string[] = [];
          if (member.food_allergies.length > 0) {
            details.push(`过敏 ${member.food_allergies.join("、")}`);
          }
          if (member.chronic_conditions.length > 0) {
            details.push(`慢性病 ${member.chronic_conditions.join("、")}`);
          }
          if (member.dietary_restrictions.length > 0) {
            details.push(`忌口 ${member.dietary_restrictions.join("、")}`);
          }
          if (member.dietary_goals.length > 0) {
            details.push(`目标 ${member.dietary_goals.join("、")}`);
          }
          const note = member.custom_notes ? `（${member.custom_notes}）` : "";
          return `· ${member.nickname}（${member.relation_label}）${
            details.length > 0 ? "：" + details.join("；") : ""
          }${note}`;
        });

  return {
    ...snapshot,
    member_lines: memberLines,
    message: snapshot.profile_complete
      ? `家庭 ${snapshot.family_size} 人，档案已完善。${snapshot.constraints_summary !== "暂无特殊限制" ? `当前限制：${snapshot.constraints_summary}` : ""}`
      : `家庭 ${snapshot.family_size} 人，已完善 ${snapshot.completed_count}/${snapshot.family_size} 位成员。完善后可领 ¥5 券，推荐也会更精准。`,
  };
}

export function toolMealSuggest(input: { user_id: string; limit?: number }) {
  const limit = Math.min(Math.max(input.limit ?? 5, 1), 8);
  const snapshot = getFamilyProfileSnapshot(input.user_id);
  const constraints = getFamilyDietaryConstraintsForUser(input.user_id);
  const preferences = getEffectiveHealthPreferences(input.user_id);
  const purchase = getPurchaseStatus(input.user_id);

  let recipes: (RecipeRecommendation & {
    match_count?: number;
    coverage_ratio?: number;
    main_match_count?: number;
    main_total?: number;
  })[] = [];
  let source: "post_purchase" | "catalog" = "catalog";

  if (purchase.purchase_completed_at && purchase.product_ids.length > 0) {
    source = "post_purchase";
    recipes = getRecommendationsByProducts(
      purchase.product_ids,
      limit,
      preferences,
      constraints,
      input.user_id
    );
  } else {
    const personalized = getPersonalizedRecommendations(limit, {
      user_id: input.user_id,
      health_preferences: preferences,
    });
    recipes = personalized.recipes;
  }

  const prefHint =
    preferences.length > 0 ? `偏好 ${preferences.join("、")}` : "";
  const constraintHint =
    snapshot && snapshot.constraints_summary !== "暂无特殊限制"
      ? snapshot.constraints_summary
      : "";

  let message: string;
  if (recipes.length === 0) {
    message =
      constraintHint.length > 0
        ? `按家庭档案（${constraintHint}）暂未找到合适菜谱，建议放宽部分限制或完善档案后重试。`
        : "暂未找到合适菜谱，可以先去选购食材或浏览菜谱库。";
  } else if (source === "post_purchase") {
    const top = recipes[0];
    const coverageHint = top ? buildCoverageHintClause(top) : "";
    message = `根据刚买的 ${purchase.product_ids.length} 样商品，结合家庭档案${prefHint ? `（${prefHint}）` : ""}，为您推荐：${recipes.map((r) => r.recipe_name).join("、")}。`;
    if (coverageHint && top) {
      message += ` 首推「${top.recipe_name}」：${coverageHint}。`;
    }
  } else {
    message = `结合家庭档案${prefHint ? `（${prefHint}）` : ""}，推荐：${recipes.map((r) => r.recipe_name).join("、")}。`;
  }

  if (constraintHint) {
    message += ` 已避开${constraintHint.includes("过敏") ? "过敏食材与" : ""}忌口冲突。`;
  }

  return {
    source,
    profile_complete: snapshot?.profile_complete ?? false,
    completed_count: snapshot?.completed_count ?? 0,
    family_size: snapshot?.family_size ?? 0,
    recommendation_context: buildRecommendationContextSummary(
      constraints,
      snapshot?.profile_complete
    ),
    recipes: recipes.map((recipe) => ({
      recipe_id: recipe.recipe_id,
      recipe_name: recipe.recipe_name,
      match_count: recipe.match_count,
      coverage_ratio: recipe.coverage_ratio,
      main_match_count: recipe.main_match_count,
      main_total: recipe.main_total,
      health_tags: recipe.health_tags,
      recommend_labels: buildRecipeRecommendLabels({
        health_tags: recipe.health_tags,
        match_count: recipe.match_count,
        health_preferences: preferences,
        constraints,
      }),
    })),
    message,
    disclaimer:
      "饮食建议仅供参考，不能替代医生或营养师意见；如有疾病或过敏请咨询专业人士。",
  };
}

export function snackViolatesFamilyProfile(
  userId: string,
  productName: string
): string | null {
  const constraints = getFamilyDietaryConstraintsForUser(userId);
  const hit = filterRecipesByConstraints(
    [
      {
        recipe_id: "snack-check",
        recipe_name: productName,
        category_tags: "",
        ingredient_names: [productName],
      },
    ],
    constraints
  );
  if (hit.length === 0) {
    const summary = formatConstraintsSummary(constraints);
    return summary !== "暂无特殊限制"
      ? `注意：「${productName}」可能与家庭档案冲突（${summary}），请谨慎选择。`
      : null;
  }
  return null;
}
