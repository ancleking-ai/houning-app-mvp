export interface ProductGroup {
  shelf_zone: string;
  products: Product[];
}

export interface ProductCatalog {
  groups: ProductGroup[];
  query?: string;
  total?: number;
  seeded?: boolean;
  promotions?: {
    tiers: SpendTier[];
    banner: string;
  };
}

export interface UserCart {
  user_id: string;
  product_ids: string[];
  purchase_completed_at: string | null;
  last_order?: DeliveryOrder | null;
}

export interface DeliverySlot {
  slot_id: string;
  label: string;
  date_label: string;
  time_range: string;
}

export interface DeliveryConfig {
  store_name: string;
  min_order: number;
  delivery_fee: number;
  free_delivery_threshold: number;
  delivery_radius_km: number;
  fulfillment_channel: "online_delivery";
  payment_mode: "mock";
  slots: DeliverySlot[];
}

export interface DeliveryOrderLineItem {
  product_id: string;
  product_name: string;
  unit: string | null;
  price: number;
  shelf_zone: string;
}

export interface DeliveryOrder {
  order_id: string;
  user_id: string;
  status: "pending_payment" | "paid" | "delivering" | "delivered" | "cancelled";
  fulfillment_channel: "online_delivery";
  product_ids: string[];
  line_items: DeliveryOrderLineItem[];
  subtotal: number;
  promo_discount: number;
  delivery_fee: number;
  total_amount: number;
  contact_name: string;
  contact_phone: string;
  delivery_address: string;
  delivery_slot: string;
  delivery_slot_label: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  houning_closing_note?: HouningClosingNote | null;
}

export interface PersistedClosingNoteRecord {
  closing_note: HouningClosingNote;
  source_type: "delivery_order" | "pos_purchase";
  source_ref: string;
  purchased_at: string;
}

export type MemberOrderChannel = "online_delivery" | "store_pos";

export interface MemberOrderSummary {
  ref_id: string;
  channel: MemberOrderChannel;
  purchased_at: string;
  total_amount: number;
  product_count: number;
  has_closing_note: boolean;
  closing_note_preview: string | null;
}

export interface MemberPosOrderDetail {
  ref_id: string;
  channel: "store_pos";
  purchased_at: string;
  total_amount: number;
  product_ids: string[];
  product_names: string[];
  receipt_no: string | null;
  houning_closing_note: HouningClosingNote | null;
}

export interface CheckoutResult extends PurchaseCompleteResult {
  order: DeliveryOrder;
  fulfillment_channel?: "online_delivery" | "store_pos" | "manual_demo";
  source_ref?: string | null;
}

export interface CashRewardWallet {
  user_id: string;
  balance_yuan: number;
  total_earned_yuan: number;
  streak_days: number;
  last_checkin_date: string | null;
  withdraw_count: number;
  checked_in_today: boolean;
  withdraw_threshold: number;
  can_withdraw: boolean;
  remaining_to_withdraw: number;
}

export interface CashRewardTaskStatus {
  task_id: string;
  title: string;
  description: string;
  link_path: string;
  completed_today: boolean;
  claimed_today: boolean;
  eligible: boolean;
}

export type CheckinCalendarDayState = "done" | "today_pending" | "today_done" | "locked";

export interface CheckinCalendarDay {
  day: number;
  state: CheckinCalendarDayState;
  label: string;
  is_big_reward: boolean;
}

export interface CashRewardShareStatus {
  share_ref: string;
  share_path: string;
  max_helps_per_day: number;
  helps_received_today: number;
  remaining_helps_today: number;
}

export interface CashRewardStatus {
  wallet: CashRewardWallet;
  checkin_calendar: CheckinCalendarDay[];
  checkin_calendar_headline: string;
  share: CashRewardShareStatus;
  tasks: CashRewardTaskStatus[];
  disclaimer: string;
  coupon_preview: {
    discount_yuan: number;
    min_spend_yuan: number;
    title: string;
  };
  care_loop?: CashRewardCareLoopView;
}

export interface CashRewardCareLoopView {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  pending_yuan: number;
  jar_progress_yuan: number;
  jar_target_yuan: number;
  progress_pct: number;
  beneficiary_label: string | null;
  jar_headline: string;
  checkin_page_title: string;
  wallet_action_label: string;
}

export interface CashCheckinResult {
  wallet: CashRewardWallet;
  reward_yuan: number;
  streak_day: number;
  balance_before: number;
  balance_after: number;
  jar_credited_yuan?: number;
  wallet_credited_yuan?: number;
  care_headline?: string;
  badge_unlocked?: MemberBadge | null;
}

export interface CashTaskClaimResult {
  wallet: CashRewardWallet;
  reward_yuan: number;
  balance_before: number;
  balance_after: number;
  jar_credited_yuan?: number;
  wallet_credited_yuan?: number;
  care_headline?: string;
  badge_unlocked?: MemberBadge | null;
}

export interface CashWithdrawResult {
  wallet: CashRewardWallet;
  coupon: {
    code: string;
    title: string;
    discount_yuan: number;
    min_spend_yuan: number;
  };
  withdrawn_yuan: number;
}

export interface CashShareHelpResult {
  wallet: CashRewardWallet;
  beneficiary_user_id: string;
  boost_yuan: number;
  balance_before: number;
  balance_after: number;
  share: CashRewardShareStatus;
}

export interface AdminCashRewardConfigTask {
  task_id: string;
  title: string;
  description: string;
  reward_yuan: number;
}

export interface AdminCashRewardConfig {
  withdraw_threshold: number;
  coupon_discount: number;
  coupon_min_spend: number;
  coupon_title: string;
  checkin_base_rewards: number[];
  share_boost_yuan: number;
  max_share_helps_per_day: number;
  initial_balance_min: number;
  initial_balance_max: number;
  task_rewards: Record<string, number>;
  updated_at: string | null;
  is_custom: boolean;
  tasks: AdminCashRewardConfigTask[];
  stats: {
    wallet_count: number;
    checkins_today: number;
    withdrawals_total: number;
    share_helps_today: number;
  };
}

export interface AdminCareSavingsTemplateConfig {
  template_id: string;
  audience: "parent" | "child";
  enabled: boolean;
  product_id: string;
  title: string;
  subtitle: string;
  default_beneficiary_label: string;
  compliance_note: string;
  sort_order: number;
}

export interface AdminCareSavingsTemplateRow extends AdminCareSavingsTemplateConfig {
  audience_label: string;
  product_name: string | null;
  product_price: number | null;
  is_custom: boolean;
}

export interface AdminCareSavingsConfig {
  delivery_subtotal_cap_ratio: number;
  pos_fallback_ratio: number;
  pos_fallback_max_yuan: number;
  pos_cap_ratio: number;
  pos_cap_max_yuan: number;
  unlock_coupon_expires_days: number;
  templates: AdminCareSavingsTemplateConfig[];
  template_rows: AdminCareSavingsTemplateRow[];
  updated_at: string | null;
  is_custom: boolean;
  stats: {
    active_goals: number;
    unlocked_goals: number;
    redeemed_goals: number;
    credits_today: number;
  };
}

export interface AdminCareSavingsConfigUpdate {
  delivery_subtotal_cap_ratio?: number;
  pos_fallback_ratio?: number;
  pos_fallback_max_yuan?: number;
  pos_cap_ratio?: number;
  pos_cap_max_yuan?: number;
  unlock_coupon_expires_days?: number;
  templates?: AdminCareSavingsTemplateConfig[];
}

export interface AdminCareLoopCopyConfig {
  checkin_page_title: string;
  wallet_action_label: string;
  hub_title: string;
  hub_checkin_cta: string;
  hub_jar_cta: string;
  hub_goal_cta: string;
}

export interface AdminCareLoopConfig {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  jar_split_ratio: number;
  streak_day7_multiplier: number;
  show_combined_home_banner: boolean;
  copy: AdminCareLoopCopyConfig;
  updated_at: string | null;
  is_custom: boolean;
}

export interface AdminCareLoopConfigUpdate {
  enabled?: boolean;
  ui_skin?: "care_loop" | "classic_cash";
  jar_split_ratio?: number;
  streak_day7_multiplier?: number;
  show_combined_home_banner?: boolean;
  copy?: Partial<AdminCareLoopCopyConfig>;
}

export interface AdminCareLoopStats {
  period_days: number;
  since: string;
  funnel: {
    purchase_completed: number;
    hub_view: number;
    goal_created: number;
    checkin_with_jar: number;
    redeemed: number;
  };
  conversion: {
    purchase_to_hub_pct: number | null;
    hub_to_goal_pct: number | null;
    goal_to_checkin_pct: number | null;
    checkin_to_redeem_pct: number | null;
    purchase_to_redeem_pct: number | null;
  };
  operational: {
    active_goals: number;
    pending_users: number;
    pending_yuan_total: number;
    checkins_today: number;
    jar_credits_period_yuan: number;
    care_badges_awarded: number;
  };
  badge_distribution: Record<
    "care_guardian" | "care_streak_7" | "care_redeemed" | "care_saver_month",
    number
  >;
  daily: Array<{
    date: string;
    hub_views: number;
    goal_created: number;
    checkin_jar: number;
    redeems: number;
  }>;
  analytics_totals: Record<string, number>;
}

export interface AdminClosingNoteTemplateConfig {
  theme_id: string;
  enabled: boolean;
  praise: string;
  insight: string;
  tip: string | null;
  closing: string;
  sort_order: number;
}

export interface AdminClosingNoteTemplateRow extends AdminClosingNoteTemplateConfig {
  label: string;
  trigger_hint: string;
  placeholders: string[];
}

export interface AdminClosingNoteConfig {
  llm_polish_enabled: boolean;
  llm_api_configured: boolean;
  llm_provider_label: string | null;
  templates: AdminClosingNoteTemplateConfig[];
  template_rows: AdminClosingNoteTemplateRow[];
  updated_at: string | null;
  is_custom: boolean;
  stats: {
    notes_today: number;
  };
}

export interface AdminClosingNoteConfigUpdate {
  templates?: AdminClosingNoteTemplateConfig[];
  llm_polish_enabled?: boolean;
}

export interface PurchaseCompleteResult {
  purchase_completed_at: string;
  purchased_product_ids: string[];
  recipes: (RecipeSummary & {
    match_count: number;
    health_match_count?: number;
    coverage_ratio?: number;
    main_match_count?: number;
    main_total?: number;
    missing_count?: number;
    missing_on_sale?: number;
    recommend_labels?: string[];
    recommend_reason?: string;
  })[];
  recommendation_context?: string | null;
  fulfillment_channel?: "online_delivery" | "store_pos" | "manual_demo";
  source_ref?: string | null;
  care_savings?: CareSavingsCreditResult;
  houning_closing_note?: HouningClosingNote;
}

export interface HouningClosingNote {
  theme: string;
  praise: string;
  insight: string;
  tip: string | null;
  closing: string;
  full_text: string;
}

export interface CareGoalProduct {
  product_id: string;
  product_name: string;
  price: number;
  list_price: number | null;
  image_url: string | null;
  shelf_zone: string;
}

export interface CareGoal {
  goal_id: string;
  template_id: string;
  audience: string;
  beneficiary_label: string;
  title: string;
  subtitle: string;
  compliance_note: string;
  product: CareGoalProduct;
  target_yuan: number;
  progress_yuan: number;
  progress_pct: number;
  status: "active" | "unlocked" | "redeemed" | "cancelled";
  unlocked_at: string | null;
  redeemed_at: string | null;
  coupon_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface CareGoalTemplate {
  template_id: string;
  audience: "parent" | "child" | string;
  audience_label?: string;
  title: string;
  subtitle: string;
  product_id: string;
  default_beneficiary_label: string;
  compliance_note: string;
  product: CareGoalProduct;
  target_yuan: number;
  recommended: boolean;
}

export interface CareSavingsLedgerEntry {
  entry_id: string;
  saved_yuan: number;
  source_type:
    | "delivery_order"
    | "pos_purchase"
    | "checkin"
    | "checkin_task"
    | "streak_bonus"
    | "pending_release";
  source_ref: string;
  purchase_at: string;
  created_at: string;
  headline: string;
}

export interface CareSavingsCreditResult {
  order_saved_yuan: number;
  credited_yuan: number;
  active_goal: CareGoal | null;
  headline: string;
}

export interface CareSavingsOverview {
  active_goal: CareGoal | null;
  templates: CareGoalTemplate[];
  ledger: CareSavingsLedgerEntry[];
}

export interface CareLoopOverview {
  enabled: boolean;
  ui_skin: "care_loop" | "classic_cash";
  show_combined_home_banner: boolean;
  beneficiary_label: string | null;
  copy: {
    hub_title: string;
    hub_checkin_cta: string;
    hub_jar_cta: string;
    hub_goal_cta: string;
    checkin_page_title: string;
  };
  jar: {
    progress_yuan: number;
    target_yuan: number;
    progress_pct: number;
    pending_yuan: number;
    display_headline: string;
    active_goal: CareGoal | null;
  };
  checkin: {
    checked_in_today: boolean;
    streak_days: number;
    wallet_balance_yuan: number;
    withdraw_threshold: number;
    next_streak_day: number;
    calendar_headline: string;
  };
  badges: {
    care_badges: MemberBadge[];
    latest_unlock: MemberBadge | null;
    streak_days_until_streak_7: number;
  };
}

export interface CreateCareGoalResult {
  goal: CareGoal;
  retroactive_credit: CareSavingsCreditResult | null;
  pending_release_yuan?: number;
}

export interface RedeemCareGoalResult {
  goal: CareGoal;
  product_ids: string[];
}

export interface RecipeSummary {
  recipe_id: string;
  recipe_name: string;
  category_tags: string;
  base_servings: number;
  cooking_time_minutes: number | null;
  difficulty: string | null;
  image_url: string | null;
  health_tags?: string;
  sale_ingredient_count?: number;
  match_count?: number;
  health_match_count?: number;
  coverage_ratio?: number;
  main_match_count?: number;
  main_total?: number;
  missing_count?: number;
  missing_on_sale?: number;
  recommend_labels?: string[];
  recommend_reason?: string;
}

export interface RecipeIngredient {
  product_id: string;
  product_name: string;
  quantity_per_base_serving: number;
  unit: string;
  shelf_zone: string;
  is_on_sale: number;
}

export interface RecipeIngredientInput {
  product_id: string;
  quantity_per_base_serving: number;
  unit: string;
}

export interface ImportRowError {
  row: number;
  message: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  failed: number;
  errors: ImportRowError[];
}

export interface RecipeDetail extends RecipeSummary {
  steps: string;
  ingredients: RecipeIngredient[];
}

export type MealPlanMode = "quick" | "healthy" | "family";

export interface MealPlanDay {
  day_index: number;
  weekday_label: string;
  recipe: RecipeSummary & { recommend_labels?: string[] };
}

export interface MealPlanResult {
  mode: MealPlanMode;
  mode_label: string;
  days: MealPlanDay[];
  recipe_ids: string[];
  recommendation_context?: string | null;
}

export interface ShoppingListCalculationDetail {
  recipe_id: string;
  recipe_name: string;
  base_servings: number;
  quantity_per_base_serving: number;
  unit: string;
  scaled_qty: number;
}

export interface ShoppingListItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit: string;
  is_on_sale: boolean;
  price: number;
  list_price: number | null;
  from_recipes: string[];
  calculation_detail?: ShoppingListCalculationDetail[];
}

export interface ShoppingListGroup {
  shelf_zone: string;
  items: ShoppingListItem[];
}

export interface ShoppingListResult {
  family_size: number;
  groups: ShoppingListGroup[];
}

export interface User {
  user_id: string;
  family_size: number;
  layout_preference: LayoutPreference;
  health_preferences: string[];
  list_push_enabled: boolean;
  price_alert_enabled: boolean;
  auth_provider: AuthProvider;
  wechat_openid: string | null;
  wechat_unionid: string | null;
  wechat_nickname: string | null;
  wechat_avatar_url: string | null;
  phone: string | null;
  pos_member_id: string | null;
  pos_member_card_no: string | null;
  pos_member_tier: PosMemberTier | null;
  pos_member_points: number | null;
  pos_pilot_store_id: string | null;
  pos_synced_at: string | null;
  delivery_contact_name: string | null;
  delivery_contact_phone: string | null;
  delivery_address: string | null;
  created_at: string;
  updated_at: string;
}

export type AuthProvider = "anonymous" | "wechat";
export type PosMemberTier = "普通" | "银卡" | "金卡";

export interface AuthLoginResult {
  user: User;
  session_token: string;
  expires_at: string;
  merged: boolean;
  wechat_mode: "mock" | "live";
}

export interface PosBindResult {
  user: User;
  member: {
    member_name: string;
    member_card_no: string;
    tier: PosMemberTier;
    points: number;
    store_id: string;
  };
  synced_purchases: number;
  pos_mode: "mock" | "live";
}

export interface PosPurchase {
  purchase_id: string;
  user_id: string;
  pos_member_id: string;
  store_id: string;
  purchased_at: string;
  total_amount: number;
  product_ids: string[];
  product_names: string[];
  source: "mock_pos" | "live_pos";
  receipt_no?: string | null;
}

export interface StorePlanStatus {
  user_id: string;
  store_plan_product_ids: string[];
  purchase_completed_at: string | null;
  last_pos_purchase?: PosPurchase | null;
  post_purchase?: PurchaseCompleteResult | null;
}

export interface PosTransactionLookup {
  user_id: string | null;
  member: PosDemoMember | null;
  store_plan_product_ids: string[];
  bound: boolean;
  display_name: string | null;
}

export interface PosTransactionResult {
  ok: boolean;
  purchase: PosPurchase;
  post_purchase: PurchaseCompleteResult & {
    fulfillment_channel?: "store_pos";
    source_ref?: string | null;
  };
}

export interface PosPurchasesResult {
  pos_bound: boolean;
  pos_member_card_no: string | null;
  pos_member_tier: PosMemberTier | null;
  pos_member_points: number | null;
  pos_synced_at: string | null;
  purchases: PosPurchase[];
}

export interface IntegrationStatus {
  wechat_mode: "mock" | "live";
  wechat_configured: boolean;
  pos_mode: "mock" | "live";
  pos_configured: boolean;
  pilot_store_id: string;
}

export interface PosDemoMember {
  phone: string;
  member_card_no: string;
  member_name: string;
  tier: PosMemberTier;
}

export type LayoutPreference = "family" | "elder";

export const HEALTH_TAG_OPTIONS = ["低盐", "低糖", "控脂", "清淡"] as const;
export type HealthTag = (typeof HEALTH_TAG_OPTIONS)[number];

export const FAMILY_MEMBER_RELATIONS = [
  "self",
  "spouse",
  "parent",
  "child",
  "other",
] as const;
export type FamilyMemberRelation = (typeof FAMILY_MEMBER_RELATIONS)[number];

export const FAMILY_MEMBER_RELATION_LABELS: Record<FamilyMemberRelation, string> = {
  self: "本人",
  spouse: "配偶",
  parent: "父母",
  child: "孩子",
  other: "其他",
};

export const FAMILY_MEMBER_AGE_GROUPS = [
  "0-6",
  "7-12",
  "13-17",
  "18-59",
  "60+",
] as const;
export type FamilyMemberAgeGroup = (typeof FAMILY_MEMBER_AGE_GROUPS)[number];

export const FAMILY_MEMBER_AGE_GROUP_LABELS: Record<FamilyMemberAgeGroup, string> = {
  "0-6": "0–6 岁",
  "7-12": "7–12 岁",
  "13-17": "13–17 岁",
  "18-59": "18–59 岁",
  "60+": "60 岁+",
};

export const TASTE_PREFERENCE_OPTIONS = [
  "偏辣",
  "喜甜",
  "清淡",
  "重口",
  "孩子爱吃",
] as const;
export type TastePreference = (typeof TASTE_PREFERENCE_OPTIONS)[number];

export interface FamilyMemberProfile {
  member_id: string;
  nickname: string;
  relation: FamilyMemberRelation;
  age_group: FamilyMemberAgeGroup;
  health_tags: string[];
  taste_preferences: string[];
  food_allergies: string[];
  chronic_conditions: string[];
  dietary_restrictions: string[];
  dietary_goals: string[];
  nutrition_focus: string[];
  custom_notes: string;
  sort_order: number;
}

export interface FamilyMemberInput {
  member_id?: string;
  nickname: string;
  relation: FamilyMemberRelation;
  age_group: FamilyMemberAgeGroup;
  health_tags: string[];
  taste_preferences: string[];
  food_allergies: string[];
  chronic_conditions: string[];
  dietary_restrictions: string[];
  dietary_goals: string[];
  nutrition_focus: string[];
  custom_notes?: string;
}

export interface FamilyDietaryConstraints {
  allergies: string[];
  chronic_conditions: string[];
  dietary_restrictions: string[];
  dietary_goals: string[];
  nutrition_focus: string[];
}

export interface FamilyProfileStatus {
  members: FamilyMemberProfile[];
  family_size: number;
  profile_complete: boolean;
  completed_count: number;
  coupon_claimed: boolean;
  aggregated_health_preferences: string[];
  dietary_constraints: FamilyDietaryConstraints;
  family_profile_completed_at: string | null;
}

export interface FamilyMemberOptions {
  relations: { value: FamilyMemberRelation; label: string }[];
  age_groups: { value: FamilyMemberAgeGroup; label: string }[];
  health_tags: HealthTag[];
  taste_preferences: TastePreference[];
  food_allergies: string[];
  chronic_conditions: string[];
  dietary_restrictions: string[];
  dietary_goals: string[];
  nutrition_focus: string[];
}

export interface SaveFamilyMembersResult {
  status: FamilyProfileStatus;
  user: User;
}

export interface ClaimFamilyProfileCouponResult {
  coupon: MemberCoupon;
  status: FamilyProfileStatus;
}

export interface SpendTier {
  threshold: number;
  discount: number;
  label: string;
}

export interface Product {
  product_id: string;
  product_name: string;
  category: string | null;
  shelf_zone: string;
  unit: string | null;
  is_on_sale: number;
  price: number;
  list_price: number | null;
  image_url: string | null;
  buying_count: number;
  group_price?: number | null;
  group_buy_target?: number | null;
  group_buy_sold_count?: number;
}

export type FrequentProductSource = "history" | "store_recommended" | "pinned";

export interface FrequentProduct {
  product_id: string;
  product_name: string;
  unit_price: number;
  image_url: string | null;
  purchase_count: number;
  is_pinned: boolean;
  source: FrequentProductSource;
}

export type FrequentProductsSummary = "history" | "store_recommended" | "mixed";

export interface FrequentProductsResponse {
  products: FrequentProduct[];
  source_summary: FrequentProductsSummary;
}

export interface ElderModeConfigResponse {
  store_id: string;
  store_name: string;
  store_phone: string;
  payment_safety_hint: string;
  excluded_categories: string[];
  anomaly_amount_yuan: number;
  updated_at: string;
}

export type ElderAssistSource = "help_dock" | "checkout" | "assistant" | "phone";
export type ElderAssistStatus = "pending" | "acknowledged" | "resolved" | "cancelled";

export interface ElderAssistRequest {
  request_id: string;
  store_id: string;
  user_id: string;
  display_name: string;
  phone: string | null;
  source: ElderAssistSource;
  note: string | null;
  status: ElderAssistStatus;
  created_at: string;
  updated_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
}

export interface ElderOrderAnomalyResult {
  is_anomaly: boolean;
  reasons: string[];
  threshold: number;
  suggest_notify_family: boolean;
}

export interface CaregiverPurchasePolicy {
  elder_user_id: string;
  caregiver_user_id: string;
  blocked_categories: string[];
  blocked_product_ids: string[];
  notify_on_ai_order: boolean;
  updated_at: string;
}

export interface ElderFamilyPolicyMember {
  user_id: string;
  display_name: string;
  role: string;
  policy: CaregiverPurchasePolicy | null;
}

export type GroupBuyStatus = "open" | "success" | "expired" | "cancelled";

export interface GroupBuyParticipant {
  user_id: string;
  display_name: string;
  is_leader: boolean;
  joined_at: string;
}

export interface GroupBuyDetail {
  group_buy_id: string;
  product_id: string;
  product_name: string;
  product_image_url: string | null;
  unit: string | null;
  solo_price: number;
  group_price: number;
  target_size: number;
  status: GroupBuyStatus;
  leader_user_id: string;
  leader_display_name: string;
  participant_count: number;
  participants: GroupBuyParticipant[];
  expires_at: string;
  created_at: string;
  succeeded_at: string | null;
  share_path: string;
  seconds_remaining: number;
}

export type HouseholdRole = "owner" | "member" | "caregiver";

export interface Household {
  household_id: string;
  name: string;
  invite_code: string;
  created_at: string;
}

export interface HouseholdMember {
  user_id: string;
  role: HouseholdRole;
  display_name: string;
  joined_at: string;
  family_size: number;
}

export interface HouseholdDetail {
  household: Household;
  members: HouseholdMember[];
  my_role: HouseholdRole | null;
}

export interface SavedShoppingList {
  user_id: string;
  recipe_ids: string[];
}

export interface InventoryStatus {
  source: "mock_pos";
  synced_at: string;
  on_sale_count: number;
  on_sale_product_ids: string[];
  on_sale_products: Product[];
  sync_interval_ms: number;
  next_sync_at: string | null;
}

export type NotificationEventType =
  | "recipe_list_updated"
  | "purchase_completed"
  | "family_size_updated"
  | "plaza_post_liked"
  | "plaza_post_commented"
  | "price_watch_triggered"
  | "complaint_submitted"
  | "complaint_approved"
  | "complaint_rejected"
  | "complaint_redeemed"
  | "complaint_manager_pending"
  | "group_buy_joined"
  | "group_buy_success"
  | "food_reminder"
  | "closing_special_deals"
  | "houning_closing_note";

export interface ClosingSpecialDeal {
  product_id: string;
  product_name: string;
  price: number;
  list_price: number | null;
  unit: string | null;
  discount_percent: number | null;
}

export interface ClosingSpecialStatus {
  store_name: string;
  close_time: string;
  push_time: string;
  minutes_until_close: number;
  in_push_window: boolean;
  push_sent_today: boolean;
  deals: ClosingSpecialDeal[];
  deal_count: number;
  title: string | null;
  message: string | null;
}

export type FoodReminderKind =
  | "storage_summary"
  | "storage_tip"
  | "consume_by"
  | "use_by"
  | "near_expiry"
  | "replenish";

export type FoodReminderStatus = "pending" | "sent" | "cancelled";

export interface FoodReminder {
  reminder_id: string;
  user_id: string;
  product_id: string;
  product_name: string;
  purchase_batch_id: string;
  purchased_at: string;
  reminder_kind: FoodReminderKind;
  storage_zone: string;
  storage_label: string;
  target_at: string;
  notify_at: string;
  title: string;
  body: string;
  status: FoodReminderStatus;
  notified_at: string | null;
  created_at: string;
}

export interface FoodReminderBatch {
  purchase_batch_id: string | null;
  purchased_at: string | null;
  reminders: FoodReminder[];
}

export interface NotificationPayload {
  actor_user_id?: string;
  actor_display_name?: string;
  target_user_id?: string;
  recipe_count?: number;
  product_count?: number;
  family_size?: number;
  link_path?: string;
  post_id?: string;
  assistant_open?: boolean;
  assistant_notify?: Record<string, unknown>;
  watch_id?: string;
  product_id?: string;
  triggered_price?: number;
  target_price?: number;
  ticket_id?: string;
  reminder_kind?: string;
  purchase_batch_id?: string;
  target_at?: string;
  group_buy_id?: string;
  closing_note_theme?: string;
}

export interface AssistantCardAction {
  id: string;
  label: string;
  style?: "primary" | "default" | "danger";
  disabled?: boolean;
}

export interface AssistantCard {
  card_type: string;
  title: string;
  subtitle?: string;
  fields: { label: string; value: string }[];
  actions: AssistantCardAction[];
  payload: Record<string, unknown>;
}

export interface AssistantQuickReply {
  id: string;
  label: string;
  action: "send_text" | "invoke_tool" | "open_url" | "dismiss";
  value?: string;
}

export interface AssistantActionResult {
  assistant_messages: ChatMessage[];
  session: ChatSession;
}

export interface AppNotification {
  notification_id: string;
  user_id: string;
  event_type: NotificationEventType;
  title: string;
  body: string;
  payload: NotificationPayload;
  channel: string;
  wechat_mock_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResult {
  notifications: AppNotification[];
  unread_count: number;
}

export interface AnalyticsSummary {
  period_days: number;
  since: string;
  totals: Record<string, number>;
  funnel: {
    recipe_browse_views: number;
    recipe_added_to_list: number;
    shopping_list_generated: number;
    shopping_list_to_store: number;
    purchase_completed: number;
  };
  plaza_funnel: {
    feed_views: number;
    follow_tab_views: number;
    post_views: number;
    interactions: number;
    same_list_added: number;
    shared: number;
  };
  daily: { date: string; events: number }[];
}

export interface SearchTermStat {
  query: string;
  search_count: number;
  no_result_count: number;
}

export interface TopRecipeStat {
  recipe_id: string;
  recipe_name: string;
  views: number;
}

export interface CatalogHealthItem {
  id: string;
  name: string;
  detail?: string;
}

export interface CatalogHealth {
  products_without_recipe: CatalogHealthItem[];
  recipes_without_ingredients: CatalogHealthItem[];
  products_missing_photo: CatalogHealthItem[];
  recipes_missing_photo: CatalogHealthItem[];
}

export interface TopPlazaRecipeStat {
  recipe_id: string;
  recipe_name: string;
  post_count: number;
  total_likes: number;
}

export interface AdminInsights {
  period_days: number;
  since: string;
  search_terms: SearchTermStat[];
  top_recipes: TopRecipeStat[];
  top_plaza_recipes: TopPlazaRecipeStat[];
  catalog: CatalogHealth;
}

export interface AdminRecommendDebugFeature {
  key: string;
  label: string;
  raw: number;
  weighted: number;
}

export interface AdminRecommendDebugRecipe {
  recipe_id: string;
  recipe_name: string;
  category_tags: string;
  health_tags: string;
  total_score: number;
  health_match_count: number;
  coverage: {
    ratio: number;
    match_count: number;
    missing_count: number;
    missing_on_sale: number;
    main_match_count: number;
    main_total: number;
    weighted_match: number;
    weighted_total: number;
  } | null;
  top_feature: string;
  top_feature_label: string;
  recommend_reason: string;
  features: AdminRecommendDebugFeature[];
}

export interface AdminRecommendDebugResult {
  scene: "browse" | "post_purchase" | "meal_plan";
  health_boost: boolean;
  store_context: StoreRecommendContext;
  post_purchase_owned?: {
    cart_product_ids: string[];
    pos_boost_product_ids: string[];
    owned_product_ids: string[];
  } | null;
  member: {
    user_id: string | null;
    health_preferences: string[];
    taste_preferences: string[];
    has_child: boolean;
    has_elder: boolean;
    profile_complete: boolean;
    diversity_seed: number;
    constraints: {
      allergies: string[];
      dietary_restrictions: string[];
      chronic_conditions: string[];
    } | null;
    signals: {
      purchase_product_top: { product_id: string; count: number }[];
      viewed_recipe_count: number;
      selected_recipe_ids: string[];
      recent_impression_count: number;
    };
    habit_tags: AdminMemberHabitTagsSnapshot | null;
    list_match: {
      session_count: number;
      high_match_sessions: number;
      avg_match_rate: number;
    } | null;
  };
  weights: Record<string, number>;
  pool_stats: {
    total_recipes: number;
    initial_candidates: number;
    after_constraints: number;
    after_health_boost: number;
  };
  recommendation_context: string | null;
  ranked: AdminRecommendDebugRecipe[];
  selected: AdminRecommendDebugRecipe[];
}

export interface StoreRecommendContext {
  featured_tags: string[];
  featured_note: string | null;
  featured_updated_at: string | null;
  season_hits: { rule_id: string; label: string; matched_tags: string[]; score: number }[];
  season_label: string | null;
  context_hits: { rule_id: string; label: string; matched_tags: string[]; score: number }[];
  context_label: string | null;
}

export interface AdminRecommendStoreContext extends StoreRecommendContext {
  tag_options: string[];
}

export type AdminAgentId =
  | "ops"
  | "complaint"
  | "catalog"
  | "member"
  | "plaza"
  | "coordinator";

export interface AdminAgentDefinition {
  id: AdminAgentId;
  label: string;
  emoji: string;
  role: string;
  specialties: string[];
}

export interface AdminAgentQuickAction {
  id: string;
  label: string;
  path: string;
}

export interface AdminAgentChatReply {
  agent_id: AdminAgentId;
  agent_label: string;
  agent_emoji: string;
  content: string;
  intent: string;
  quick_actions: AdminAgentQuickAction[];
  suggested_prompts: string[];
  llm_used?: boolean;
  llm_provider_label?: string | null;
}

export interface AdminAgentTeamInfo {
  agents: AdminAgentDefinition[];
  llm_configured: boolean;
  llm_provider_label: string | null;
}

export interface AdminAgentChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  agent_label?: string;
  agent_emoji?: string;
  quick_actions?: AdminAgentQuickAction[];
  llm_used?: boolean;
  llm_provider_label?: string | null;
}

export interface AdminAgentPageContext {
  label: string | null;
  suggested_prompts: string[];
}

export interface AdminMemberSummary {
  user_id: string;
  display_name: string;
  auth_provider: "anonymous" | "wechat";
  phone: string | null;
  pos_member_card_no: string | null;
  pos_member_tier: string | null;
  pos_member_points: number | null;
  purchase_count: number;
  last_purchase_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminMembersOverview {
  total_users: number;
  wechat_users: number;
  pos_bound_users: number;
  members: AdminMemberSummary[];
  query: string | null;
}

export interface AdminPurchasesListResult {
  purchases: AdminPurchaseListItem[];
  total: number;
  total_amount: number;
  closing_note_count: number;
  days: number;
  since: string;
  query: string | null;
  offset: number;
  limit: number;
}

export interface AdminPurchaseListItem {
  purchase_id: string;
  ref_id: string;
  channel: MemberOrderChannel;
  user_id: string;
  pos_member_id: string | null;
  store_id: string | null;
  purchased_at: string;
  total_amount: number;
  product_ids: string[];
  product_names: string[];
  source: "mock_pos" | "live_pos" | "online_delivery";
  receipt_no: string | null;
  delivery_slot_label: string | null;
  member_display_name: string;
  member_phone: string | null;
  pos_member_card_no: string | null;
  has_closing_note: boolean;
  houning_closing_note: HouningClosingNote | null;
  closing_note_preview: string | null;
}

export interface AdminCouponListItem extends MemberCoupon {
  member_display_name: string;
  member_phone: string | null;
  pos_member_card_no: string | null;
}

export interface AdminCouponsListResult {
  coupons: AdminCouponListItem[];
  total: number;
  summary: {
    active: number;
    used: number;
    expired: number;
  };
  status: "active" | "used" | "expired" | null;
  campaign_type: string | null;
  query: string | null;
  user_id: string | null;
  offset: number;
  limit: number;
  campaign_types: string[];
}

export interface AdminAuditLogEntry {
  log_id: string;
  actor_id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  summary: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminAuditLogsListResult {
  logs: AdminAuditLogEntry[];
  total: number;
  days: number;
  since: string;
  action: string | null;
  query: string | null;
  offset: number;
  limit: number;
  actions: string[];
}

export interface AdminMemberComplaintSummary {
  ticket_id: string;
  product_name: string;
  status: ComplaintStatus;
  created_at: string;
}

export interface AdminMemberHabitTagSummary {
  tag_key: string;
  tag_label: string;
  dimension: string;
  confidence: "low" | "medium" | "high";
  evidence: Record<string, unknown>;
}

export interface AdminMemberHabitTagsSnapshot {
  computed_at: string | null;
  top_staple_product_ids: string[];
  list_match: {
    session_count: number;
    high_match_sessions: number;
    avg_match_rate: number;
  } | null;
  plaza_recipe_ids: string[];
  tags: AdminMemberHabitTagSummary[];
}

export interface AdminMemberDetail {
  member: AdminMemberSummary & {
    family_size: number;
    health_preferences: string[];
    family_profile_completed_at: string | null;
  };
  family_profile: FamilyProfileStatus | null;
  coupons: MemberCoupon[];
  complaints: AdminMemberComplaintSummary[];
  recent_purchases: PosPurchase[];
  habit_tags: AdminMemberHabitTagsSnapshot;
}

export interface PlazaAuthor {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  badge_label?: string | null;
}

export interface PlazaPost {
  post_id: string;
  user_id: string;
  author: PlazaAuthor;
  recipe_id: string | null;
  recipe_name: string | null;
  caption: string | null;
  image_urls: string[];
  like_count: number;
  favorite_count: number;
  comment_count: number;
  liked_by_me: boolean;
  favorited_by_me: boolean;
  created_at: string;
  comments?: PlazaComment[];
}

export interface PlazaComment {
  comment_id: string;
  post_id: string;
  user_id: string;
  author: PlazaAuthor;
  content: string;
  quick_tag: string | null;
  created_at: string;
}

export const PLAZA_COMMENT_QUICK_TAGS = [
  "看起来很好吃",
  "学到了",
  "很省钱",
  "适合老人",
  "也想做",
] as const;

export interface PlazaFeedResult {
  posts: PlazaPost[];
  total: number;
}

export interface PlazaRecipeCluster {
  recipe_id: string;
  recipe_name: string;
  recipe_image_url: string | null;
  post_count: number;
  total_likes: number;
  total_comments: number;
  latest_post_at: string;
  sample_post_images: string[];
}

export interface PlazaRecipePostsResult {
  recipe_id: string;
  recipe_name: string;
  recipe_image_url: string | null;
  post_count: number;
  posts: PlazaPost[];
  total: number;
}

export type PlazaBadgeType = "chef" | "frugal" | "filial";

export type CareBadgeType =
  | "care_guardian"
  | "care_streak_7"
  | "care_redeemed"
  | "care_saver_month";

export type MemberBadgeType = PlazaBadgeType | CareBadgeType;

export interface PlazaLeaderboardEntry {
  user_id: string;
  display_name: string;
  score: number;
  rank: number;
  badge_label: string | null;
}

export interface PlazaLeaderboardMeta {
  badge_type: PlazaBadgeType;
  badge_label: string;
  period: "week" | "month";
  period_key: string;
  settled: boolean;
}

export interface PlazaLeaderboardResult {
  meta: PlazaLeaderboardMeta;
  entries: PlazaLeaderboardEntry[];
}

export interface MemberBadge {
  badge_id: string;
  user_id: string;
  badge_type: MemberBadgeType;
  badge_label: string;
  period_key: string;
  rank: number;
  is_active: boolean;
  expires_at: string;
  created_at: string;
}

export interface MemberCoupon {
  coupon_id: string;
  user_id: string;
  code: string;
  campaign_type: string;
  title: string;
  discount_yuan: number;
  min_spend_yuan: number;
  status: "active" | "used" | "expired";
  pilot_store_id: string | null;
  issued_at: string;
  expires_at: string;
  redeemed_at: string | null;
  redeemed_by?: string | null;
}

export type CouponRedeemChannel = "admin" | "pos_mock" | "pos_live";

export interface CouponRedemption {
  redemption_id: string;
  coupon_id: string;
  user_id: string;
  code: string;
  channel: CouponRedeemChannel;
  redeemed_by: string;
  store_id: string | null;
  order_amount: number | null;
  discount_yuan: number;
  points_awarded: number;
  pos_member_id: string | null;
  pos_sync_status: "ok" | "skipped" | "failed";
  created_at: string;
}

export interface PlazaAdminStats {
  posts_published: number;
  posts_hidden: number;
  total_likes: number;
  total_comments: number;
  coupons_issued: number;
  coupons_active: number;
  coupons_redeemed: number;
  redemptions_pos: number;
  points_awarded_total: number;
}

export interface PublishPlazaPostResult {
  post: PlazaPost;
  issued_coupon: MemberCoupon | null;
}

export type ChatSessionStatus = "active" | "archived" | "deleted";

export interface ChatSession {
  session_id: string;
  user_id: string;
  status: ChatSessionStatus;
  title: string | null;
  entry_page: string;
  entry_context: Record<string, unknown>;
  last_message_at: string;
  last_message_preview: string;
  message_count: number;
  created_at: string;
  archived_at: string | null;
}

export interface ChatMessage {
  message_id: string;
  session_id: string;
  user_id: string;
  role: "user" | "assistant" | "system" | "tool";
  content_type: string;
  content: string;
  metadata: Record<string, unknown>;
  client_message_id: string | null;
  created_at: string;
}

export interface AssistantStatus {
  enabled: boolean;
  active_session_id: string | null;
  unread_count: number;
  llm_configured?: boolean;
  llm_provider_label?: string | null;
}

export interface AssistantOpenResult {
  session: ChatSession;
  messages: ChatMessage[];
  resumed: boolean;
  unread_count: number;
}

export interface AssistantSendMessageResult {
  user_message: ChatMessage;
  assistant_messages: ChatMessage[];
  session: ChatSession;
  deduplicated?: boolean;
  handoff?: boolean;
  routed?: {
    intent: string;
    agent_id: string;
    agent_label: string;
    llm_used?: boolean;
    llm_provider_label?: string | null;
  };
}

export interface PriceInsights {
  period_days: number;
  price_events: {
    total: number;
    by_source: { source: string; count: number }[];
    daily: { date: string; count: number; avg_delta: number }[];
  };
  watches: {
    active_watches: number;
    triggered_today: number;
    top_products: { product_id: string; product_name: string; count: number }[];
  };
  recent_events: {
    event_id: string;
    product_id: string;
    product_name: string;
    old_price: number;
    new_price: number;
    source: string;
    silent: boolean;
    created_at: string;
  }[];
}

export interface AdminChatSessionView {
  session: ChatSession & {
    handoff_status: string;
    assigned_admin: string | null;
    member_name: string | null;
    phone_masked: string | null;
  };
  messages: ChatMessage[];
}

export type AdminAssistantInboxReason =
  | "complaint_pending_human"
  | "handoff_pending"
  | "handoff_awaiting_reply";

export interface AdminAssistantInboxItem {
  session_id: string;
  user_id: string;
  member_name: string | null;
  phone_masked: string | null;
  handoff_status: string;
  assigned_admin: string | null;
  last_message_at: string;
  last_message_preview: string;
  message_count: number;
  entry_page: string;
  reasons: AdminAssistantInboxReason[];
  complaint_ticket_id: string | null;
  complaint_product_name: string | null;
  complaint_status: ComplaintStatus | null;
  awaiting_reply: boolean;
  priority: number;
}

export type PriceWatchType = "price_lte" | "price_gte" | "on_sale_enter";
export type PriceWatchStatus = "active" | "triggered" | "expired" | "cancelled";

export interface PriceWatch {
  watch_id: string;
  user_id: string;
  chat_session_id: string | null;
  store_id: string;
  product_id: string;
  product_name: string;
  watch_type: PriceWatchType;
  target_price: number | null;
  drop_pct: number | null;
  baseline_price: number;
  status: PriceWatchStatus;
  triggered_at: string | null;
  triggered_price: number | null;
  trigger_event_id: string | null;
  expires_at: string;
  notify_count: number;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  current_price?: number;
}

export interface PriceWatchSearchProduct {
  product_id: string;
  product_name: string;
  price: number;
  is_on_sale: number;
}

export type ComplaintType =
  | "damaged"
  | "spoiled"
  | "expired"
  | "wrong_item"
  | "short_weight"
  | "other";

export type ComplaintStatus =
  | "submitted"
  | "pending_evidence"
  | "pending_manager"
  | "pending_human"
  | "approved"
  | "rejected"
  | "redeemed"
  | "expired"
  | "cancelled"
  | "closed";

export interface ComplaintRedeemCode {
  redeem_code_id: string;
  ticket_id: string;
  user_id: string;
  code: string;
  status: "active" | "redeemed" | "expired" | "revoked";
  store_id: string;
  expires_at: string;
  issued_at: string;
}

export interface ComplaintTicket {
  ticket_id: string;
  user_id: string;
  chat_session_id: string | null;
  store_id: string;
  complaint_type: ComplaintType;
  severity: "normal" | "food_safety";
  description: string;
  product_id: string | null;
  product_name: string;
  purchase_id: string | null;
  claimed_amount_yuan: number;
  amount_verified: boolean;
  resolution_path: "self_service" | "manager" | "human";
  status: ComplaintStatus;
  redeem_code_id: string | null;
  manager_note: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_reason: string | null;
  satisfaction_score: number | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  redeem_code?: ComplaintRedeemCode | null;
  evidence?: ComplaintEvidence[];
}

export interface ComplaintEvidence {
  evidence_id: string;
  ticket_id: string;
  image_url: string;
  uploaded_at: string;
}

export interface AdminComplaintTicket extends ComplaintTicket {
  wechat_nickname: string | null;
  phone: string | null;
}

export interface ComplaintRedemption {
  redemption_id: string;
  redeem_code_id: string;
  ticket_id: string;
  user_id: string;
  code: string;
  channel: string;
  redeemed_by: string;
  store_id: string;
  note: string | null;
  created_at: string;
}

export interface ComplaintCodeLookup {
  code: ComplaintRedeemCode;
  ticket_id: string;
  product_name: string;
  member_name: string | null;
}

export type AdminRedeemLookup =
  | {
      type: "coupon";
      code: string;
      redeemable: boolean;
      status_message: string;
      coupon: AdminCouponListItem;
    }
  | {
      type: "complaint";
      code: string;
      redeemable: boolean;
      status_message: string;
      ticket_id: string;
      product_name: string;
      member_name: string | null;
      code_status: string;
    };

export interface AdminRedeemRecentItem {
  kind: "coupon" | "complaint";
  redemption_id: string;
  code: string;
  summary: string;
  channel: string;
  redeemed_by: string;
  created_at: string;
  ticket_id?: string;
  discount_yuan?: number;
  points_awarded?: number;
}
