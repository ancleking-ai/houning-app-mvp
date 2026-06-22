import type { TastePreference } from "../../constants/familyMembers.js";
import {
  getEffectiveHealthPreferences,
  getFamilyDietaryConstraintsForUser,
  getFamilyProfileStatus,
  listFamilyMembers,
} from "../familyMembers.js";
import { getFeaturedTags } from "../recommendStoreContext.js";
import { getActiveCalendarContextHits, getHabitKeysBoostedByCalendar } from "../recommendCalendarContext.js";
import { getMemberHabitTags } from "../memberHabitTags.js";
import { isValidHabitTagKey } from "../../constants/memberHabitTags.js";
import { hashUserSeed, loadMemberSignals } from "./memberSignals.js";
import type { MemberPersonalization, RecommendScene, SceneWeights } from "./types.js";

const BASE_WEIGHTS: Record<RecommendScene, SceneWeights> = {
  browse: {
    coverage: 0,
    match_count: 0,
    missing_on_sale: 8,
    missing_penalty: 0,
    sale: 12,
    health_match: 35,
    taste_match: 40,
    family_fit: 25,
    quick_bonus: 30,
    purchase_affinity: 45,
    behavior_affinity: 20,
    freshness_penalty: 25,
    season_match: 18,
    context_match: 22,
    featured_tag: 32,
    habit_match: 38,
    mode_fit: 0,
  },
  post_purchase: {
    coverage: 120,
    match_count: 25,
    missing_on_sale: 22,
    missing_penalty: 18,
    sale: 6,
    health_match: 15,
    taste_match: 8,
    family_fit: 10,
    quick_bonus: 12,
    purchase_affinity: 5,
    behavior_affinity: 8,
    freshness_penalty: 15,
    season_match: 0,
    context_match: 12,
    featured_tag: 5,
    habit_match: 18,
    mode_fit: 0,
  },
  meal_plan: {
    coverage: 10,
    match_count: 0,
    missing_on_sale: 10,
    missing_penalty: 0,
    sale: 8,
    health_match: 50,
    taste_match: 35,
    family_fit: 40,
    quick_bonus: 25,
    purchase_affinity: 30,
    behavior_affinity: 15,
    freshness_penalty: 30,
    season_match: 15,
    context_match: 18,
    featured_tag: 22,
    habit_match: 28,
    mode_fit: 80,
  },
};

function aggregateTastePreferences(userId: string): TastePreference[] {
  const members = listFamilyMembers(userId);
  const merged = new Set<TastePreference>();
  for (const member of members) {
    for (const taste of member.taste_preferences) {
      merged.add(taste as TastePreference);
    }
  }
  return [...merged];
}

export function buildMemberPersonalization(input: {
  user_id?: string;
  health_preferences?: string[];
}): MemberPersonalization {
  const userId = input.user_id?.trim() || undefined;
  const signals = loadMemberSignals(userId);

  if (!userId) {
    return {
      health_preferences: input.health_preferences ?? [],
      taste_preferences: [],
      has_child: false,
      has_elder: false,
      signals,
      diversity_seed: 0,
    };
  }

  const profile = getFamilyProfileStatus(userId);
  const members = profile?.members ?? [];
  const health_preferences =
    input.health_preferences ??
    profile?.aggregated_health_preferences ??
    getEffectiveHealthPreferences(userId);

  const habit_tags = getMemberHabitTags(userId);

  return {
    user_id: userId,
    health_preferences,
    taste_preferences: aggregateTastePreferences(userId),
    has_child: members.some((m) => m.age_group === "0-6" || m.age_group === "7-12"),
    has_elder: members.some((m) => m.age_group === "60+"),
    constraints: profile?.dietary_constraints ?? getFamilyDietaryConstraintsForUser(userId),
    profile_complete: profile?.profile_complete,
    signals,
    habit_tags,
    diversity_seed: hashUserSeed(userId),
  };
}

/** Per-user weight multipliers — core of 千人千面 */
export function resolveSceneWeights(
  scene: RecommendScene,
  member: MemberPersonalization,
  mealPlanMode?: "quick" | "healthy" | "family"
): SceneWeights {
  const weights = { ...BASE_WEIGHTS[scene] };

  if (member.health_preferences.length > 0) {
    weights.health_match *= 1.45;
  }
  if (member.taste_preferences.length > 0) {
    weights.taste_match *= 1.55;
  }
  if (member.has_child) {
    weights.family_fit *= 1.7;
    weights.taste_match *= 1.2;
  }
  if (member.has_elder) {
    weights.health_match *= 1.25;
    weights.quick_bonus *= 0.85;
  }
  if (member.signals.purchase_product_freq.size > 0) {
    weights.purchase_affinity *= 1.85;
  }
  if (member.signals.selected_recipe_ids.size > 0) {
    weights.behavior_affinity *= 1.4;
  }
  if (member.signals.viewed_recipe_freq.size > 0) {
    weights.freshness_penalty *= 1.35;
  }
  if (member.profile_complete) {
    weights.health_match *= 1.15;
    weights.taste_match *= 1.1;
  }

  if (member.habit_tags && member.habit_tags.tags.length > 0) {
    weights.habit_match *= 1.65;
  }

  if (getFeaturedTags().length > 0) {
    weights.featured_tag *= 1.5;
  }

  const contextHits = getActiveCalendarContextHits();
  if (contextHits.length > 0) {
    weights.context_match *= 1.35;
  }

  const hasHabit = (key: string): boolean =>
    member.habit_tags?.tags.some((tag) => tag.tag_key === key) ?? false;

  const boostedHabitKeys = getHabitKeysBoostedByCalendar();
  const habitContextOverlap = [...boostedHabitKeys].filter(
    (key) => isValidHabitTagKey(key) && hasHabit(key)
  );
  if (habitContextOverlap.length > 0) {
    weights.habit_match *= 1 + habitContextOverlap.length * 0.12;
    weights.context_match *= 1 + habitContextOverlap.length * 0.1;
  }

  if (contextHits.some((hit) => hit.rule_id.startsWith("pre_")) && hasHabit("shopper_planner")) {
    weights.context_match *= 1.25;
    weights.family_fit *= 1.1;
  }

  if (contextHits.some((hit) => hit.rule_id === "weekday_quick") && hasHabit("shopper_impulse")) {
    weights.quick_bonus *= 1.2;
  }

  if (contextHits.some((hit) => hit.rule_id === "weekend_cooking") && hasHabit("weekend_shopper")) {
    weights.family_fit *= 1.15;
  }

  if (scene === "meal_plan" && mealPlanMode) {
    if (mealPlanMode === "quick") {
      weights.quick_bonus *= 2.2;
      weights.mode_fit *= 1.5;
    } else if (mealPlanMode === "healthy") {
      weights.health_match *= 2;
      weights.mode_fit *= 1.5;
    } else if (mealPlanMode === "family") {
      weights.family_fit *= 2;
      weights.taste_match *= 1.4;
      weights.mode_fit *= 1.5;
    }
  }

  return weights;
}
