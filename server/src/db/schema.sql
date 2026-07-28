-- recipes (fields align with seed_data/recipes.csv + optional image_url)
CREATE TABLE IF NOT EXISTS recipes (
  recipe_id TEXT PRIMARY KEY,
  recipe_name TEXT NOT NULL,
  category_tags TEXT NOT NULL,
  base_servings INTEGER NOT NULL,
  cooking_time_minutes INTEGER,
  difficulty TEXT,
  steps TEXT NOT NULL,
  image_url TEXT,
  health_tags TEXT NOT NULL DEFAULT '清淡'
);

-- products (fields align with seed_data/products.csv)
CREATE TABLE IF NOT EXISTS products (
  product_id TEXT PRIMARY KEY,
  product_name TEXT NOT NULL,
  category TEXT,
  shelf_zone TEXT NOT NULL,
  unit TEXT,
  is_on_sale INTEGER NOT NULL DEFAULT 0,
  price REAL NOT NULL DEFAULT 0,
  list_price REAL,
  image_url TEXT
);

CREATE INDEX IF NOT EXISTS idx_products_is_on_sale ON products (is_on_sale);
CREATE INDEX IF NOT EXISTS idx_products_shelf_zone ON products (shelf_zone);

-- recipe_ingredients (fields align with seed_data/recipe_ingredients.csv)
CREATE TABLE IF NOT EXISTS recipe_ingredients (
  recipe_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  quantity_per_base_serving REAL NOT NULL,
  unit TEXT NOT NULL,
  ingredient_role TEXT NOT NULL DEFAULT 'main',
  PRIMARY KEY (recipe_id, product_id),
  FOREIGN KEY (recipe_id) REFERENCES recipes (recipe_id),
  FOREIGN KEY (product_id) REFERENCES products (product_id)
);

-- users (anonymous or WeChat; optional POS member binding)
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  family_size INTEGER NOT NULL DEFAULT 2,
  layout_preference TEXT NOT NULL DEFAULT 'family',
  health_preferences TEXT NOT NULL DEFAULT '[]',
  list_push_enabled INTEGER NOT NULL DEFAULT 1,
  auth_provider TEXT NOT NULL DEFAULT 'anonymous',
  wechat_openid TEXT UNIQUE,
  wechat_unionid TEXT,
  wechat_nickname TEXT,
  wechat_avatar_url TEXT,
  phone TEXT,
  pos_member_id TEXT UNIQUE,
  pos_member_card_no TEXT,
  pos_member_tier TEXT,
  pos_member_points INTEGER,
  pos_pilot_store_id TEXT,
  pos_synced_at TEXT,
  family_profile_completed_at TEXT,
  delivery_contact_name TEXT,
  delivery_contact_phone TEXT,
  delivery_address TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- indexes for auth/POS columns are created in runMigrations() for upgrade compatibility

CREATE TABLE IF NOT EXISTS family_member_profiles (
  member_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  nickname TEXT NOT NULL,
  relation TEXT NOT NULL,
  age_group TEXT NOT NULL,
  health_tags TEXT NOT NULL DEFAULT '[]',
  taste_preferences TEXT NOT NULL DEFAULT '[]',
  food_allergies TEXT NOT NULL DEFAULT '[]',
  chronic_conditions TEXT NOT NULL DEFAULT '[]',
  dietary_restrictions TEXT NOT NULL DEFAULT '[]',
  dietary_goals TEXT NOT NULL DEFAULT '[]',
  nutrition_focus TEXT NOT NULL DEFAULT '[]',
  custom_notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_family_member_profiles_user
  ON family_member_profiles (user_id);

-- auth sessions (Bearer token after WeChat login)
CREATE TABLE IF NOT EXISTS auth_sessions (
  session_token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions (user_id);

-- POS purchase history (pilot store sync)
CREATE TABLE IF NOT EXISTS pos_purchases (
  purchase_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pos_member_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  purchased_at TEXT NOT NULL,
  total_amount REAL NOT NULL,
  product_ids TEXT NOT NULL DEFAULT '[]',
  product_names TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT 'mock_pos',
  receipt_no TEXT,
  post_purchase_json TEXT,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_pos_purchases_user_purchased
  ON pos_purchases (user_id, purchased_at DESC);

-- analytics events (client-side funnel tracking)
CREATE TABLE IF NOT EXISTS analytics_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT,
  session_id TEXT,
  event_name TEXT NOT NULL,
  properties TEXT NOT NULL DEFAULT '{}',
  path TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_name_created
  ON analytics_events (event_name, created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user
  ON analytics_events (user_id);

-- recommendation impressions (personalization freshness)
CREATE TABLE IF NOT EXISTS recommendation_impressions (
  impression_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  scene TEXT NOT NULL,
  shown_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  FOREIGN KEY (recipe_id) REFERENCES recipes (recipe_id)
);

CREATE INDEX IF NOT EXISTS idx_recommendation_impressions_user_shown
  ON recommendation_impressions (user_id, shown_at DESC);
CREATE INDEX IF NOT EXISTS idx_recommendation_impressions_user_recipe
  ON recommendation_impressions (user_id, recipe_id, shown_at DESC);

-- member habit tags (recommendation personalization v0.2)
CREATE TABLE IF NOT EXISTS member_habit_tags (
  user_id TEXT NOT NULL,
  tag_key TEXT NOT NULL,
  tag_label TEXT NOT NULL,
  dimension TEXT NOT NULL,
  confidence TEXT NOT NULL,
  evidence_json TEXT NOT NULL DEFAULT '{}',
  computed_at TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  PRIMARY KEY (user_id, tag_key),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_member_habit_tags_user_valid
  ON member_habit_tags (user_id, valid_until);

-- households (family care: shared family group)
CREATE TABLE IF NOT EXISTS households (
  household_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_households_invite_code ON households (invite_code);

-- household_members (owner / member / caregiver)
CREATE TABLE IF NOT EXISTS household_members (
  household_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member', 'caregiver')),
  display_name TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (household_id, user_id),
  FOREIGN KEY (household_id) REFERENCES households (household_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_household_members_user_id ON household_members (user_id);

-- shopping_lists (product cart + recipe picks per user)
CREATE TABLE IF NOT EXISTS shopping_lists (
  user_id TEXT PRIMARY KEY,
  recipe_ids TEXT NOT NULL DEFAULT '[]',
  product_ids TEXT NOT NULL DEFAULT '[]',
  store_plan_product_ids TEXT NOT NULL DEFAULT '[]',
  purchase_completed_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

-- online delivery orders (authoritative purchase for online channel)
CREATE TABLE IF NOT EXISTS delivery_orders (
  order_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  fulfillment_channel TEXT NOT NULL DEFAULT 'online_delivery',
  product_ids TEXT NOT NULL DEFAULT '[]',
  line_items TEXT NOT NULL DEFAULT '[]',
  subtotal REAL NOT NULL DEFAULT 0,
  promo_discount REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_slot TEXT NOT NULL,
  delivery_slot_label TEXT NOT NULL,
  paid_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  houning_closing_note_json TEXT,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_delivery_orders_user_paid
  ON delivery_orders (user_id, paid_at DESC);

-- app_meta (key-value settings for mock inventory sync etc.)
CREATE TABLE IF NOT EXISTS app_meta (
  meta_key TEXT PRIMARY KEY,
  meta_value TEXT NOT NULL
);

-- notifications (in-app + mock WeChat template messages)
CREATE TABLE IF NOT EXISTS notifications (
  notification_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  channel TEXT NOT NULL DEFAULT 'in_app',
  wechat_mock_id TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, read_at);

-- plaza: dish showcase posts (Phase A)
CREATE TABLE IF NOT EXISTS dish_posts (
  post_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  recipe_id TEXT,
  caption TEXT,
  image_urls TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  pilot_store_id TEXT,
  like_count INTEGER NOT NULL DEFAULT 0,
  favorite_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  FOREIGN KEY (recipe_id) REFERENCES recipes (recipe_id)
);

CREATE INDEX IF NOT EXISTS idx_dish_posts_status_created
  ON dish_posts (status, created_at DESC);

CREATE TABLE IF NOT EXISTS post_likes (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id) REFERENCES dish_posts (post_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS post_favorites (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id),
  FOREIGN KEY (post_id) REFERENCES dish_posts (post_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS post_comments (
  comment_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  quick_tag TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (post_id) REFERENCES dish_posts (post_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post_created
  ON post_comments (post_id, created_at ASC);

-- plaza: badges & leaderboard (Phase B)
CREATE TABLE IF NOT EXISTS member_badges (
  badge_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  badge_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  rank INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_member_badges_user_active
  ON member_badges (user_id, is_active);

CREATE UNIQUE INDEX IF NOT EXISTS idx_member_badges_user_type_period
  ON member_badges (user_id, badge_type, period_key);

CREATE TABLE IF NOT EXISTS leaderboard_runs (
  run_id TEXT PRIMARY KEY,
  badge_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  settled_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_leaderboard_runs_type_period
  ON leaderboard_runs (badge_type, period_key);

-- plaza: app coupon codes (Phase B)
CREATE TABLE IF NOT EXISTS member_coupons (
  coupon_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  campaign_type TEXT NOT NULL,
  title TEXT NOT NULL,
  discount_yuan REAL NOT NULL,
  min_spend_yuan REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  pilot_store_id TEXT,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  redeemed_at TEXT,
  redeemed_by TEXT,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_member_coupons_user_status
  ON member_coupons (user_id, status);

-- plaza: coupon redemption audit (Phase D)
CREATE TABLE IF NOT EXISTS coupon_redemptions (
  redemption_id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  code TEXT NOT NULL,
  channel TEXT NOT NULL,
  redeemed_by TEXT NOT NULL,
  store_id TEXT,
  order_amount REAL,
  discount_yuan REAL NOT NULL,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  pos_member_id TEXT,
  pos_sync_status TEXT NOT NULL DEFAULT 'skipped',
  created_at TEXT NOT NULL,
  FOREIGN KEY (coupon_id) REFERENCES member_coupons (coupon_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_created
  ON coupon_redemptions (created_at DESC);

-- assistant: chat sessions (Wave 1)
CREATE TABLE IF NOT EXISTS chat_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  title TEXT,
  entry_page TEXT NOT NULL DEFAULT '/',
  entry_context TEXT NOT NULL DEFAULT '{}',
  last_message_at TEXT NOT NULL,
  last_message_preview TEXT NOT NULL DEFAULT '',
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  archived_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_status
  ON chat_sessions (user_id, status, last_message_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  message_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content_type TEXT NOT NULL DEFAULT 'text',
  content TEXT NOT NULL,
  metadata TEXT NOT NULL DEFAULT '{}',
  client_message_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES chat_sessions (session_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_client_dedup
  ON chat_messages (session_id, client_message_id)
  WHERE client_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
  ON chat_messages (session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS chat_tool_logs (
  tool_log_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  message_id TEXT,
  tool_name TEXT NOT NULL,
  request_json TEXT NOT NULL DEFAULT '{}',
  response_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'ok',
  duration_ms INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES chat_sessions (session_id)
);

-- price watch: price events (Wave 1)
CREATE TABLE IF NOT EXISTS price_events (
  event_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  source TEXT NOT NULL,
  old_price REAL NOT NULL,
  new_price REAL NOT NULL,
  old_is_on_sale INTEGER NOT NULL,
  new_is_on_sale INTEGER NOT NULL,
  price_delta REAL NOT NULL,
  silent INTEGER NOT NULL DEFAULT 0,
  actor TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products (product_id)
);

CREATE INDEX IF NOT EXISTS idx_price_events_product_created
  ON price_events (product_id, created_at DESC);

-- complaints: tickets + redeem codes (Wave 1)
CREATE TABLE IF NOT EXISTS complaint_tickets (
  ticket_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  chat_session_id TEXT,
  store_id TEXT NOT NULL,
  complaint_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'normal',
  description TEXT NOT NULL,
  product_id TEXT,
  product_name TEXT NOT NULL,
  purchase_id TEXT,
  claimed_amount_yuan REAL NOT NULL DEFAULT 0,
  amount_verified INTEGER NOT NULL DEFAULT 0,
  resolution_path TEXT NOT NULL,
  status TEXT NOT NULL,
  redeem_code_id TEXT,
  manager_note TEXT,
  approved_by TEXT,
  approved_at TEXT,
  rejected_reason TEXT,
  satisfaction_score INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  closed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE INDEX IF NOT EXISTS idx_complaint_tickets_user_created
  ON complaint_tickets (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_tickets_status_store
  ON complaint_tickets (status, store_id);

CREATE TABLE IF NOT EXISTS complaint_evidence (
  evidence_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  image_url TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  FOREIGN KEY (ticket_id) REFERENCES complaint_tickets (ticket_id)
);

CREATE TABLE IF NOT EXISTS complaint_redeem_codes (
  redeem_code_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  store_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  revoked_at TEXT,
  revoked_reason TEXT,
  FOREIGN KEY (ticket_id) REFERENCES complaint_tickets (ticket_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS complaint_ticket_events (
  event_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  note TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (ticket_id) REFERENCES complaint_tickets (ticket_id)
);

CREATE TABLE IF NOT EXISTS complaint_redemptions (
  redemption_id TEXT PRIMARY KEY,
  redeem_code_id TEXT NOT NULL,
  ticket_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  code TEXT NOT NULL,
  channel TEXT NOT NULL,
  redeemed_by TEXT NOT NULL,
  store_id TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (redeem_code_id) REFERENCES complaint_redeem_codes (redeem_code_id),
  FOREIGN KEY (ticket_id) REFERENCES complaint_tickets (ticket_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

-- cash check-in rewards (签到领现金 MVP)
CREATE TABLE IF NOT EXISTS cash_reward_wallets (
  user_id TEXT PRIMARY KEY,
  balance_yuan REAL NOT NULL DEFAULT 0,
  total_earned_yuan REAL NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  last_checkin_date TEXT,
  withdraw_count INTEGER NOT NULL DEFAULT 0,
  initialized INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS cash_reward_checkins (
  checkin_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  checkin_date TEXT NOT NULL,
  reward_yuan REAL NOT NULL,
  streak_day INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  UNIQUE(user_id, checkin_date)
);

CREATE TABLE IF NOT EXISTS cash_reward_task_completions (
  completion_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  task_date TEXT NOT NULL,
  reward_yuan REAL NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  UNIQUE(user_id, task_id, task_date)
);

CREATE TABLE IF NOT EXISTS cash_reward_withdrawals (
  withdrawal_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount_yuan REAL NOT NULL,
  coupon_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS cash_reward_share_helps (
  help_id TEXT PRIMARY KEY,
  beneficiary_user_id TEXT NOT NULL,
  helper_user_id TEXT NOT NULL,
  help_date TEXT NOT NULL,
  boost_yuan REAL NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (beneficiary_user_id) REFERENCES users (user_id),
  FOREIGN KEY (helper_user_id) REFERENCES users (user_id),
  UNIQUE(beneficiary_user_id, helper_user_id, help_date)
);

CREATE TABLE IF NOT EXISTS care_savings_goals (
  goal_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  audience TEXT NOT NULL,
  beneficiary_label TEXT NOT NULL,
  product_id TEXT NOT NULL,
  target_yuan REAL NOT NULL,
  progress_yuan REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('active', 'unlocked', 'redeemed', 'cancelled')),
  unlocked_at TEXT,
  redeemed_at TEXT,
  coupon_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  FOREIGN KEY (product_id) REFERENCES products (product_id)
);

CREATE INDEX IF NOT EXISTS idx_care_savings_goals_user_status
  ON care_savings_goals (user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS care_savings_ledger (
  entry_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  goal_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_ref TEXT NOT NULL,
  saved_yuan REAL NOT NULL,
  saved_breakdown_json TEXT,
  purchase_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  FOREIGN KEY (goal_id) REFERENCES care_savings_goals (goal_id),
  UNIQUE(source_type, source_ref, goal_id)
);

CREATE INDEX IF NOT EXISTS idx_care_savings_ledger_user
  ON care_savings_ledger (user_id, created_at DESC);
