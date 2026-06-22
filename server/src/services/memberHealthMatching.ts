import { getDb } from "../db/connection.js";
import {
  ALLERGY_NAME_PATTERNS,
  CHRONIC_CONDITION_NONE,
  FOOD_ALLERGY_NONE,
  GOAL_HEALTH_TAG_MAP,
  CONDITION_HEALTH_TAG_MAP,
  NUTRITION_FOCUS_PATTERNS,
  RESTRICTION_NAME_PATTERNS,
  type ChronicCondition,
  type DietaryGoal,
  type DietaryRestriction,
  type FoodAllergy,
  type NutritionFocus,
} from "../constants/memberHealthProfile.js";
import type { FamilyMemberProfile } from "./familyMembers.js";

export interface FamilyDietaryConstraints {
  allergies: FoodAllergy[];
  chronic_conditions: ChronicCondition[];
  dietary_restrictions: DietaryRestriction[];
  dietary_goals: DietaryGoal[];
  nutrition_focus: NutritionFocus[];
}

export interface RecipeConstraintContext {
  recipe_id: string;
  recipe_name: string;
  category_tags: string;
  ingredient_names: string[];
}

function parseActiveAllergies(allergies: string[]): FoodAllergy[] {
  return allergies.filter(
    (item): item is FoodAllergy =>
      item !== FOOD_ALLERGY_NONE && item in ALLERGY_NAME_PATTERNS
  );
}

function parseActiveConditions(conditions: string[]): ChronicCondition[] {
  return conditions.filter(
    (item): item is ChronicCondition => item !== CHRONIC_CONDITION_NONE
  );
}

export function buildFamilyDietaryConstraints(
  members: FamilyMemberProfile[]
): FamilyDietaryConstraints {
  const allergies = new Set<FoodAllergy>();
  const chronic_conditions = new Set<ChronicCondition>();
  const dietary_restrictions = new Set<DietaryRestriction>();
  const dietary_goals = new Set<DietaryGoal>();
  const nutrition_focus = new Set<NutritionFocus>();

  for (const member of members) {
    for (const item of parseActiveAllergies(member.food_allergies)) {
      allergies.add(item);
    }
    for (const item of parseActiveConditions(member.chronic_conditions)) {
      chronic_conditions.add(item);
    }
    for (const item of member.dietary_restrictions) {
      dietary_restrictions.add(item as DietaryRestriction);
    }
    for (const item of member.dietary_goals) {
      dietary_goals.add(item as DietaryGoal);
    }
    for (const item of member.nutrition_focus) {
      nutrition_focus.add(item as NutritionFocus);
    }
  }

  return {
    allergies: [...allergies],
    chronic_conditions: [...chronic_conditions],
    dietary_restrictions: [...dietary_restrictions],
    dietary_goals: [...dietary_goals],
    nutrition_focus: [...nutrition_focus],
  };
}

export function deriveHealthTagsFromMemberHealth(
  members: FamilyMemberProfile[]
): string[] {
  const merged = new Set<string>();

  for (const member of members) {
    for (const tag of member.health_tags) {
      merged.add(tag);
    }
    for (const taste of member.taste_preferences) {
      if (taste === "清淡") {
        merged.add("清淡");
      }
    }
    for (const condition of parseActiveConditions(member.chronic_conditions)) {
      for (const tag of CONDITION_HEALTH_TAG_MAP[condition] ?? []) {
        merged.add(tag);
      }
    }
    for (const goal of member.dietary_goals) {
      for (const tag of GOAL_HEALTH_TAG_MAP[goal] ?? []) {
        merged.add(tag);
      }
    }
    if (member.nutrition_focus.includes("低嘌呤")) {
      merged.add("控脂");
      merged.add("清淡");
    }
  }

  return [...merged];
}

function buildSearchText(ctx: RecipeConstraintContext): string {
  return [
    ctx.recipe_name,
    ctx.category_tags,
    ...ctx.ingredient_names,
  ].join(" ");
}

export function recipeViolatesConstraints(
  ctx: RecipeConstraintContext,
  constraints: FamilyDietaryConstraints
): boolean {
  const text = buildSearchText(ctx);

  for (const allergy of constraints.allergies) {
    const pattern = ALLERGY_NAME_PATTERNS[allergy];
    if (pattern?.test(text)) {
      return true;
    }
  }

  for (const restriction of constraints.dietary_restrictions) {
    const pattern = RESTRICTION_NAME_PATTERNS[restriction];
    if (pattern?.test(text)) {
      return true;
    }
  }

  for (const focus of constraints.nutrition_focus) {
    if (focus === "低嘌呤") {
      const pattern = NUTRITION_FOCUS_PATTERNS.低嘌呤;
      if (pattern?.test(text)) {
        return true;
      }
    }
  }

  if (constraints.chronic_conditions.includes("痛风")) {
    const goutPattern = NUTRITION_FOCUS_PATTERNS.低嘌呤;
    if (goutPattern?.test(text)) {
      return true;
    }
  }

  return false;
}

export function getRecipeIngredientNames(recipeId: string): string[] {
  const rows = getDb()
    .prepare(
      `SELECT p.product_name
       FROM recipe_ingredients ri
       JOIN products p ON p.product_id = ri.product_id
       WHERE ri.recipe_id = ?`
    )
    .all(recipeId) as { product_name: string }[];

  return rows.map((row) => row.product_name);
}

export function filterRecipesByConstraints<T extends RecipeConstraintContext>(
  recipes: T[],
  constraints: FamilyDietaryConstraints
): T[] {
  if (
    constraints.allergies.length === 0 &&
    constraints.dietary_restrictions.length === 0 &&
    constraints.nutrition_focus.length === 0 &&
    !constraints.chronic_conditions.includes("痛风")
  ) {
    return recipes;
  }

  return recipes.filter((recipe) => {
    const ctx: RecipeConstraintContext = {
      ...recipe,
      ingredient_names:
        recipe.ingredient_names ?? getRecipeIngredientNames(recipe.recipe_id),
    };
    return !recipeViolatesConstraints(ctx, constraints);
  });
}
