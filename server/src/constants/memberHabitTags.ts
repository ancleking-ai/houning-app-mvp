/** T1 最小习惯标签集（v0.2） */
export const HABIT_TAG_KEYS = [
  "family_profile_complete",
  "health_constrained",
  "household_child",
  "household_elder",
  "rfm_new",
  "rfm_active",
  "rfm_dormant",
  "top_staples",
  "shopper_planner",
  "shopper_impulse",
  "price_sensitive",
  "post_purchase_engaged",
  "recipe_browser",
  "ready_meal_user",
  "shopper_mixed",
  "shopper_app_only",
  "price_watch_user",
  "coupon_user",
  "plaza_social",
  "assistant_user",
  "weekend_shopper",
  "pre_holiday_buyer",
] as const;

export type HabitTagKey = (typeof HABIT_TAG_KEYS)[number];

export type HabitTagDimension = "D1" | "D2" | "D3" | "D4" | "D5";

export type HabitTagConfidence = "low" | "medium" | "high";

export interface HabitTagDefinition {
  key: HabitTagKey;
  label: string;
  dimension: HabitTagDimension;
}

export const HABIT_TAG_DEFINITIONS: Record<HabitTagKey, HabitTagDefinition> = {
  family_profile_complete: { key: "family_profile_complete", label: "家庭档案完整", dimension: "D1" },
  health_constrained: { key: "health_constrained", label: "有饮食约束", dimension: "D1" },
  household_child: { key: "household_child", label: "家有儿童", dimension: "D1" },
  household_elder: { key: "household_elder", label: "家有长辈", dimension: "D1" },
  rfm_new: { key: "rfm_new", label: "新会员", dimension: "D2" },
  rfm_active: { key: "rfm_active", label: "活跃会员", dimension: "D2" },
  rfm_dormant: { key: "rfm_dormant", label: "沉睡会员", dimension: "D2" },
  top_staples: { key: "top_staples", label: "常购单品", dimension: "D2" },
  shopper_planner: { key: "shopper_planner", label: "计划型采购", dimension: "D3" },
  shopper_impulse: { key: "shopper_impulse", label: "即兴采购", dimension: "D3" },
  price_sensitive: { key: "price_sensitive", label: "特价敏感", dimension: "D4" },
  post_purchase_engaged: { key: "post_purchase_engaged", label: "购后跟做", dimension: "D5" },
  recipe_browser: { key: "recipe_browser", label: "爱逛菜谱", dimension: "D5" },
  ready_meal_user: { key: "ready_meal_user", label: "快手预制偏好", dimension: "D2" },
  shopper_mixed: { key: "shopper_mixed", label: "混合采购", dimension: "D3" },
  shopper_app_only: { key: "shopper_app_only", label: "App活跃未绑POS", dimension: "D3" },
  price_watch_user: { key: "price_watch_user", label: "降价关注", dimension: "D4" },
  coupon_user: { key: "coupon_user", label: "券包用户", dimension: "D4" },
  plaza_social: { key: "plaza_social", label: "广场跟做", dimension: "D5" },
  assistant_user: { key: "assistant_user", label: "小宁活跃", dimension: "D5" },
  weekend_shopper: { key: "weekend_shopper", label: "周末采购", dimension: "D3" },
  pre_holiday_buyer: { key: "pre_holiday_buyer", label: "节前备货型", dimension: "D3" },
};

export const HABIT_TAG_VALID_DAYS = 90;
export const HABIT_TAG_REFRESH_HOURS = 24;

export function isValidHabitTagKey(key: string): key is HabitTagKey {
  return (HABIT_TAG_KEYS as readonly string[]).includes(key);
}
