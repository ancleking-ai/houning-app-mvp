import type { FamilyDietaryConstraints } from "./memberHealthMatching.js";
import { getFeaturedTags } from "./recommendStoreContext.js";

export interface RecipeRecommendLabelInput {
  health_tags?: string;
  category_tags?: string;
  match_count?: number;
  health_preferences?: string[];
  constraints?: FamilyDietaryConstraints;
}

function parseRecipeTags(healthTags?: string): Set<string> {
  return new Set((healthTags ?? "").split("|").filter(Boolean));
}

export function buildRecipeRecommendLabels(input: RecipeRecommendLabelInput): string[] {
  const labels: string[] = [];
  const tagSet = parseRecipeTags(input.health_tags);

  if (input.match_count != null && input.match_count > 0) {
    labels.push(`匹配 ${input.match_count} 样已购`);
  }

  const categorySet = new Set((input.category_tags ?? "").split("|").filter(Boolean));
  for (const tag of getFeaturedTags()) {
    if (categorySet.has(tag)) {
      labels.push(`本周主推·${tag}`);
    }
  }

  const prefMatches = (input.health_preferences ?? []).filter((pref) => tagSet.has(pref));
  if (prefMatches.length > 0) {
    labels.push(`适合${prefMatches.join("、")}`);
  }

  const constraints = input.constraints;
  if (constraints) {
    for (const condition of constraints.chronic_conditions) {
      if (condition === "高血压" && tagSet.has("低盐")) {
        labels.push("适合高血压");
      } else if (condition === "糖尿病" && tagSet.has("低糖")) {
        labels.push("适合控糖");
      } else if (condition === "高血脂" && tagSet.has("控脂")) {
        labels.push("适合血脂管理");
      } else if (condition === "痛风") {
        labels.push("低嘌呤友好");
      } else if (condition === "胃病" && tagSet.has("清淡")) {
        labels.push("养胃清淡");
      }
    }

    if (constraints.allergies.length === 1) {
      labels.push(`已避开${constraints.allergies[0]}过敏`);
    } else if (constraints.allergies.length > 1) {
      labels.push(`已避开${constraints.allergies.slice(0, 2).join("、")}过敏`);
    }

    if (constraints.dietary_restrictions.length > 0) {
      const top = constraints.dietary_restrictions.slice(0, 2).join("、");
      labels.push(`符合${top}`);
    }

    if (labels.length < 3 && constraints.nutrition_focus.length > 0) {
      labels.push(`关注${constraints.nutrition_focus.slice(0, 2).join("、")}`);
    }
  }

  return [...new Set(labels)].slice(0, 3);
}

export function buildRecommendationContextSummary(
  constraints?: FamilyDietaryConstraints,
  profileComplete?: boolean
): string | null {
  if (!constraints) {
    return null;
  }

  const parts: string[] = [];
  if (constraints.allergies.length > 0) {
    parts.push(`避开 ${constraints.allergies.join("、")} 过敏`);
  }
  if (constraints.dietary_restrictions.length > 0) {
    parts.push(constraints.dietary_restrictions.join("、"));
  }
  if (constraints.chronic_conditions.length > 0) {
    parts.push(`关注 ${constraints.chronic_conditions.join("、")}`);
  }

  if (parts.length === 0) {
    return profileComplete === false
      ? "完善家庭档案后，推荐标注会更精准"
      : null;
  }

  const suffix = profileComplete === false ? " · 完善档案可更精准" : "";
  return `已按家庭档案推荐：${parts.join("；")}${suffix}`;
}
