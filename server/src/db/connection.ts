import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECIPE_HEALTH_TAGS } from "../constants/healthTags.js";
import { getRecipeImageUrl, RECIPE_IMAGE_META } from "../constants/recipeImages.js";
import { PRODUCT_PRICES } from "../constants/productPrices.js";
import { PRODUCT_IMAGE_META } from "../constants/productImages.js";
import { syncProductImageUrlsInDb } from "../utils/productImagePath.js";
import { backfillRecipeIngredientRoles } from "../services/recipeIngredientRoles.js";
import {
  ELDER_DEFAULT_ANOMALY_AMOUNT_YUAN,
  ELDER_DEFAULT_EXCLUDED_CATEGORIES,
  ELDER_DEFAULT_PIN_PRODUCT_IDS,
  ELDER_DEFAULT_STORE_PHONE,
  ELDER_PILOT_STORE_ID,
} from "../constants/elderMode.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DATA_DIR = path.resolve(__dirname, "../../data");
const DB_PATH = path.join(DATA_DIR, "houning.db");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    try {
      db = new Database(DB_PATH);
      db.pragma("journal_mode = WAL");
      db.pragma("foreign_keys = ON");
    } catch (err) {
      const message =
        err instanceof Error &&
        "code" in err &&
        (err as NodeJS.ErrnoException).code === "ERR_DLOPEN_FAILED"
          ? "better-sqlite3 与当前 Node 版本不匹配。请先停止所有 node 进程，再运行: npm run rebuild:native"
          : err instanceof Error
            ? err.message
            : "无法打开数据库";
      throw new Error(message);
    }
  }
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/** 测试专用：切换为内存库，避免污染本地 houning.db */
export function openInMemoryDb(): Database.Database {
  closeDb();
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  return db;
}

export function getDbPath(): string {
  return DB_PATH;
}

export function runSchema(): void {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf-8");
  getDb().exec(schema);
  runMigrations();
}

function runMigrations(): void {
  const db = getDb();
  const columns = db
    .prepare(`PRAGMA table_info(shopping_lists)`)
    .all() as { name: string }[];
  const names = new Set(columns.map((column) => column.name));

  if (!names.has("product_ids")) {
    db.exec(
      `ALTER TABLE shopping_lists ADD COLUMN product_ids TEXT NOT NULL DEFAULT '[]'`
    );
  }
  if (!names.has("purchase_completed_at")) {
    db.exec(`ALTER TABLE shopping_lists ADD COLUMN purchase_completed_at TEXT`);
  }
  if (!names.has("store_plan_product_ids")) {
    db.exec(
      `ALTER TABLE shopping_lists ADD COLUMN store_plan_product_ids TEXT NOT NULL DEFAULT '[]'`
    );
  }

  const posPurchaseColumns = db
    .prepare(`PRAGMA table_info(pos_purchases)`)
    .all() as { name: string }[];
  const posPurchaseNames = new Set(posPurchaseColumns.map((column) => column.name));
  if (posPurchaseColumns.length > 0) {
    if (!posPurchaseNames.has("receipt_no")) {
      db.exec(`ALTER TABLE pos_purchases ADD COLUMN receipt_no TEXT`);
    }
    if (!posPurchaseNames.has("post_purchase_json")) {
      db.exec(`ALTER TABLE pos_purchases ADD COLUMN post_purchase_json TEXT`);
    }
  }

  const recipeColumns = db
    .prepare(`PRAGMA table_info(recipes)`)
    .all() as { name: string }[];
  const recipeNames = new Set(recipeColumns.map((column) => column.name));
  if (!recipeNames.has("health_tags")) {
    db.exec(
      `ALTER TABLE recipes ADD COLUMN health_tags TEXT NOT NULL DEFAULT '清淡'`
    );
  }

  const userColumns = db
    .prepare(`PRAGMA table_info(users)`)
    .all() as { name: string }[];
  const userNames = new Set(userColumns.map((column) => column.name));
  if (!userNames.has("health_preferences")) {
    db.exec(
      `ALTER TABLE users ADD COLUMN health_preferences TEXT NOT NULL DEFAULT '[]'`
    );
  }
  if (!userNames.has("list_push_enabled")) {
    db.exec(
      `ALTER TABLE users ADD COLUMN list_push_enabled INTEGER NOT NULL DEFAULT 1`
    );
  }
  if (!userNames.has("family_profile_completed_at")) {
    db.exec(`ALTER TABLE users ADD COLUMN family_profile_completed_at TEXT`);
  }
  const deliveryUserColumns: [string, string][] = [
    ["delivery_contact_name", "TEXT"],
    ["delivery_contact_phone", "TEXT"],
    ["delivery_address", "TEXT"],
  ];
  for (const [name, ddl] of deliveryUserColumns) {
    if (!userNames.has(name)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${name} ${ddl}`);
    }
  }

  db.exec(`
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
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_delivery_orders_user_paid
      ON delivery_orders (user_id, paid_at DESC);
  `);

  const deliveryOrderColumns = db
    .prepare(`PRAGMA table_info(delivery_orders)`)
    .all() as { name: string }[];
  const deliveryOrderNames = new Set(deliveryOrderColumns.map((column) => column.name));
  if (deliveryOrderColumns.length > 0 && !deliveryOrderNames.has("houning_closing_note_json")) {
    db.exec(`ALTER TABLE delivery_orders ADD COLUMN houning_closing_note_json TEXT`);
  }

  const familyProfilesTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'family_member_profiles'`
    )
    .get() as { name: string } | undefined;
  if (!familyProfilesTable) {
    db.exec(`
      CREATE TABLE family_member_profiles (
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
    `);
  } else {
    const familyProfileColumns = db
      .prepare(`PRAGMA table_info(family_member_profiles)`)
      .all() as { name: string }[];
    const familyColNames = new Set(familyProfileColumns.map((column) => column.name));
    const profileColumnMigrations: [string, string][] = [
      ["food_allergies", `'[]'`],
      ["chronic_conditions", `'[]'`],
      ["dietary_restrictions", `'[]'`],
      ["dietary_goals", `'[]'`],
      ["nutrition_focus", `'[]'`],
      ["custom_notes", "NULL"],
    ];
    for (const [name, defaultExpr] of profileColumnMigrations) {
      if (!familyColNames.has(name)) {
        db.exec(
          `ALTER TABLE family_member_profiles ADD COLUMN ${name} TEXT DEFAULT ${defaultExpr}`
        );
      }
    }
  }

  const userAuthColumns: [string, string][] = [
    ["auth_provider", "TEXT NOT NULL DEFAULT 'anonymous'"],
    ["wechat_openid", "TEXT"],
    ["wechat_unionid", "TEXT"],
    ["wechat_nickname", "TEXT"],
    ["wechat_avatar_url", "TEXT"],
    ["phone", "TEXT"],
    ["pos_member_id", "TEXT"],
    ["pos_member_card_no", "TEXT"],
    ["pos_member_tier", "TEXT"],
    ["pos_member_points", "INTEGER"],
    ["pos_pilot_store_id", "TEXT"],
    ["pos_synced_at", "TEXT"],
  ];
  for (const [name, ddl] of userAuthColumns) {
    if (!userNames.has(name)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${name} ${ddl}`);
    }
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_wechat_openid ON users (wechat_openid);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_pos_member_id ON users (pos_member_id);
  `);

  const authSessionsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auth_sessions'`
    )
    .get() as { name: string } | undefined;
  if (!authSessionsTable) {
    db.exec(`
      CREATE TABLE auth_sessions (
        session_token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions (user_id);
    `);
  }

  const posPurchasesTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pos_purchases'`
    )
    .get() as { name: string } | undefined;
  if (!posPurchasesTable) {
    db.exec(`
      CREATE TABLE pos_purchases (
        purchase_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        pos_member_id TEXT NOT NULL,
        store_id TEXT NOT NULL,
        purchased_at TEXT NOT NULL,
        total_amount REAL NOT NULL,
        product_ids TEXT NOT NULL DEFAULT '[]',
        product_names TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT 'mock_pos',
        FOREIGN KEY (user_id) REFERENCES users (user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_pos_purchases_user_purchased
        ON pos_purchases (user_id, purchased_at DESC);
    `);
  }

  const analyticsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'analytics_events'`
    )
    .get() as { name: string } | undefined;
  if (!analyticsTable) {
    db.exec(`
      CREATE TABLE analytics_events (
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
    `);
  }

  const notificationTables = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notifications'`
    )
    .get() as { name: string } | undefined;
  if (!notificationTables) {
    db.exec(`
      CREATE TABLE notifications (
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
    `);
  }

  const plazaTables = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'dish_posts'`
    )
    .get() as { name: string } | undefined;
  if (!plazaTables) {
    db.exec(`
      CREATE TABLE dish_posts (
        post_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        recipe_id TEXT,
        caption TEXT,
        image_urls TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'published',
        pilot_store_id TEXT,
        like_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (user_id),
        FOREIGN KEY (recipe_id) REFERENCES recipes (recipe_id)
      );
      CREATE INDEX IF NOT EXISTS idx_dish_posts_status_created
        ON dish_posts (status, created_at DESC);
      CREATE TABLE post_likes (
        post_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, user_id),
        FOREIGN KEY (post_id) REFERENCES dish_posts (post_id),
        FOREIGN KEY (user_id) REFERENCES users (user_id)
      );
    `);
  }

  const dishPostColumns = db
    .prepare(`PRAGMA table_info(dish_posts)`)
    .all() as { name: string }[];
  const dishPostNames = new Set(dishPostColumns.map((column) => column.name));
  if (!dishPostNames.has("favorite_count")) {
    db.exec(`ALTER TABLE dish_posts ADD COLUMN favorite_count INTEGER NOT NULL DEFAULT 0`);
  }
  if (!dishPostNames.has("comment_count")) {
    db.exec(`ALTER TABLE dish_posts ADD COLUMN comment_count INTEGER NOT NULL DEFAULT 0`);
  }

  const favoritesTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'post_favorites'`
    )
    .get() as { name: string } | undefined;
  if (!favoritesTable) {
    db.exec(`
      CREATE TABLE post_favorites (
        post_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, user_id),
        FOREIGN KEY (post_id) REFERENCES dish_posts (post_id),
        FOREIGN KEY (user_id) REFERENCES users (user_id)
      );
    `);
  }

  const commentsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'post_comments'`
    )
    .get() as { name: string } | undefined;
  if (!commentsTable) {
    db.exec(`
      CREATE TABLE post_comments (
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
    `);
  }

  const badgesTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'member_badges'`
    )
    .get() as { name: string } | undefined;
  if (!badgesTable) {
    db.exec(`
      CREATE TABLE member_badges (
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
      CREATE TABLE leaderboard_runs (
        run_id TEXT PRIMARY KEY,
        badge_type TEXT NOT NULL,
        period_key TEXT NOT NULL,
        settled_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_leaderboard_runs_type_period
        ON leaderboard_runs (badge_type, period_key);
    `);
  }

  const couponsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'member_coupons'`
    )
    .get() as { name: string } | undefined;
  if (!couponsTable) {
    db.exec(`
      CREATE TABLE member_coupons (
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
    `);
  }

  const redemptionsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'coupon_redemptions'`
    )
    .get() as { name: string } | undefined;
  if (!redemptionsTable) {
    db.exec(`
      CREATE TABLE coupon_redemptions (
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
    `);
  }

  const update = db.prepare(
    `UPDATE recipes SET health_tags = @health_tags WHERE recipe_id = @recipe_id`
  );
  for (const [recipeId, tags] of Object.entries(RECIPE_HEALTH_TAGS)) {
    update.run({ recipe_id: recipeId, health_tags: tags });
  }

  const updateImages = db.prepare(
    `UPDATE recipes SET image_url = @image_url WHERE recipe_id = @recipe_id`
  );
  for (const recipeId of Object.keys(RECIPE_IMAGE_META)) {
    updateImages.run({
      recipe_id: recipeId,
      image_url: getRecipeImageUrl(recipeId),
    });
  }

  const productColumns = db
    .prepare(`PRAGMA table_info(products)`)
    .all() as { name: string }[];
  const productNames = new Set(productColumns.map((column) => column.name));
  if (!productNames.has("price")) {
    db.exec(`ALTER TABLE products ADD COLUMN price REAL NOT NULL DEFAULT 0`);
  }
  if (!productNames.has("list_price")) {
    db.exec(`ALTER TABLE products ADD COLUMN list_price REAL`);
  }
  if (!productNames.has("image_url")) {
    db.exec(`ALTER TABLE products ADD COLUMN image_url TEXT`);
  }

  const updatePrices = db.prepare(
    `UPDATE products SET price = @price, list_price = @list_price WHERE product_id = @product_id`
  );
  for (const [productId, pricing] of Object.entries(PRODUCT_PRICES)) {
    updatePrices.run({
      product_id: productId,
      price: pricing.price,
      list_price: pricing.list_price ?? null,
    });
  }

  const updateProductImages = syncProductImageUrlsInDb(
    getDb(),
    Object.keys(PRODUCT_IMAGE_META)
  );
  if (updateProductImages > 0) {
    console.log(`[products] synced ${updateProductImages} local image_url(s)`);
  }

  const impressionsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'recommendation_impressions'`
    )
    .get() as { name: string } | undefined;
  if (!impressionsTable) {
    db.exec(`
      CREATE TABLE recommendation_impressions (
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
    `);
  }

  const habitTagsTable = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'member_habit_tags'`
    )
    .get() as { name: string } | undefined;
  if (!habitTagsTable) {
    db.exec(`
      CREATE TABLE member_habit_tags (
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
    `);
  }

  const recipeIngredientColumns = db
    .prepare(`PRAGMA table_info(recipe_ingredients)`)
    .all() as { name: string }[];
  const recipeIngredientNames = new Set(
    recipeIngredientColumns.map((column) => column.name)
  );
  if (!recipeIngredientNames.has("ingredient_role")) {
    db.exec(
      `ALTER TABLE recipe_ingredients ADD COLUMN ingredient_role TEXT NOT NULL DEFAULT 'main'`
    );
    const filled = backfillRecipeIngredientRoles();
    console.log(`[recipe_ingredients] backfilled ${filled} ingredient_role(s)`);
  }

  runWave1AgentMigrations();
}

function runWave1AgentMigrations(): void {
  const db = getDb();

  const userColumns = db
    .prepare(`PRAGMA table_info(users)`)
    .all() as { name: string }[];
  const userNames = new Set(userColumns.map((column) => column.name));
  if (!userNames.has("price_alert_enabled")) {
    db.exec(
      `ALTER TABLE users ADD COLUMN price_alert_enabled INTEGER NOT NULL DEFAULT 1`
    );
  }

  const wave1Tables: string[] = [
    `CREATE TABLE IF NOT EXISTS chat_sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      title TEXT,
      entry_page TEXT NOT NULL DEFAULT '/',
      entry_context TEXT NOT NULL DEFAULT '{}',
      last_message_at TEXT NOT NULL,
      last_message_preview TEXT NOT NULL DEFAULT '',
      message_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      archived_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_status
      ON chat_sessions (user_id, status, last_message_at DESC)`,
    `CREATE TABLE IF NOT EXISTS chat_messages (
      message_id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content_type TEXT NOT NULL DEFAULT 'text',
      content TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      client_message_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES chat_sessions (session_id),
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_client_dedup
      ON chat_messages (session_id, client_message_id)
      WHERE client_message_id IS NOT NULL`,
    `CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
      ON chat_messages (session_id, created_at ASC)`,
    `CREATE TABLE IF NOT EXISTS chat_tool_logs (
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
    )`,
    `CREATE TABLE IF NOT EXISTS price_events (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_price_events_product_created
      ON price_events (product_id, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS complaint_tickets (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_complaint_tickets_user_created
      ON complaint_tickets (user_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_complaint_tickets_status_store
      ON complaint_tickets (status, store_id)`,
    `CREATE TABLE IF NOT EXISTS complaint_evidence (
      evidence_id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      image_url TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES complaint_tickets (ticket_id)
    )`,
    `CREATE TABLE IF NOT EXISTS complaint_redeem_codes (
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
    )`,
    `CREATE TABLE IF NOT EXISTS complaint_ticket_events (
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
    )`,
    `CREATE TABLE IF NOT EXISTS complaint_redemptions (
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
    )`,
  ];

  for (const sql of wave1Tables) {
    db.exec(sql);
  }

  runWave3Migrations();
}

function runWave3Migrations(): void {
  const db = getDb();

  const wave3Tables: string[] = [
    `CREATE TABLE IF NOT EXISTS price_watches (
      watch_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      chat_session_id TEXT,
      store_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      watch_type TEXT NOT NULL,
      target_price REAL,
      drop_pct REAL,
      baseline_price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      triggered_at TEXT,
      triggered_price REAL,
      trigger_event_id TEXT,
      expires_at TEXT NOT NULL,
      notify_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      cancelled_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users (user_id),
      FOREIGN KEY (product_id) REFERENCES products (product_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_price_watches_user_status
      ON price_watches (user_id, status, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_price_watches_product_active
      ON price_watches (product_id, store_id, status)`,
    `CREATE TABLE IF NOT EXISTS price_watch_triggers (
      trigger_id TEXT PRIMARY KEY,
      watch_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      notified_at TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      FOREIGN KEY (watch_id) REFERENCES price_watches (watch_id),
      FOREIGN KEY (event_id) REFERENCES price_events (event_id)
    )`,
  ];

  for (const sql of wave3Tables) {
    db.exec(sql);
  }

  runWave5Migrations();
  runGroupBuyMigrations();
}

function runGroupBuyMigrations(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS group_buys (
      group_buy_id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      leader_user_id TEXT NOT NULL,
      target_size INTEGER NOT NULL DEFAULT 2,
      status TEXT NOT NULL CHECK (status IN ('open', 'success', 'expired', 'cancelled')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      succeeded_at TEXT,
      FOREIGN KEY (product_id) REFERENCES products (product_id),
      FOREIGN KEY (leader_user_id) REFERENCES users (user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_group_buys_product_status
      ON group_buys (product_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_group_buys_status_expires
      ON group_buys (status, expires_at);

    CREATE TABLE IF NOT EXISTS group_buy_participants (
      group_buy_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at TEXT NOT NULL,
      is_leader INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (group_buy_id, user_id),
      FOREIGN KEY (group_buy_id) REFERENCES group_buys (group_buy_id),
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_group_buy_participants_user
      ON group_buy_participants (user_id);
  `);

  runFoodReminderMigrations();
}

function runFoodReminderMigrations(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS food_reminders (
      reminder_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      purchase_batch_id TEXT NOT NULL,
      purchased_at TEXT NOT NULL,
      reminder_kind TEXT NOT NULL,
      storage_zone TEXT NOT NULL,
      storage_label TEXT NOT NULL,
      target_at TEXT NOT NULL,
      notify_at TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      notified_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_food_reminders_user_notify
      ON food_reminders (user_id, status, notify_at);
    CREATE INDEX IF NOT EXISTS idx_food_reminders_batch
      ON food_reminders (user_id, purchase_batch_id);
  `);
}

function runWave5Migrations(): void {
  const db = getDb();

  const sessionColumns = db
    .prepare(`PRAGMA table_info(chat_sessions)`)
    .all() as { name: string }[];
  const sessionNames = new Set(sessionColumns.map((column) => column.name));
  if (!sessionNames.has("handoff_status")) {
    db.exec(
      `ALTER TABLE chat_sessions ADD COLUMN handoff_status TEXT NOT NULL DEFAULT 'none'`
    );
  }
  if (!sessionNames.has("assigned_admin")) {
    db.exec(`ALTER TABLE chat_sessions ADD COLUMN assigned_admin TEXT`);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      log_id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL DEFAULT 'admin',
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      summary TEXT NOT NULL,
      detail_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created
      ON admin_audit_logs (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action
      ON admin_audit_logs (action, created_at DESC);
  `);

  db.exec(`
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
  `);

  runCareSavingsMigrations();
}

function runCareSavingsMigrations(): void {
  const db = getDb();
  db.exec(`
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

    CREATE TABLE IF NOT EXISTS care_savings_pending (
      user_id TEXT PRIMARY KEY,
      pending_yuan REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    );
  `);

  const ledgerColumns = db
    .prepare(`PRAGMA table_info(care_savings_ledger)`)
    .all() as { name: string }[];
  if (!ledgerColumns.some((column) => column.name === "meta_json")) {
    db.exec(`ALTER TABLE care_savings_ledger ADD COLUMN meta_json TEXT`);
  }

  const checkinColumns = db
    .prepare(`PRAGMA table_info(cash_reward_checkins)`)
    .all() as { name: string }[];
  if (!checkinColumns.some((column) => column.name === "jar_credited_yuan")) {
    db.exec(`ALTER TABLE cash_reward_checkins ADD COLUMN jar_credited_yuan REAL NOT NULL DEFAULT 0`);
  }
  if (!checkinColumns.some((column) => column.name === "wallet_credited_yuan")) {
    db.exec(
      `ALTER TABLE cash_reward_checkins ADD COLUMN wallet_credited_yuan REAL NOT NULL DEFAULT 0`
    );
  }

  runElderModeMigrations();
}

function runElderModeMigrations(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS elder_mode_config (
      store_id TEXT PRIMARY KEY,
      store_phone TEXT NOT NULL,
      excluded_categories TEXT NOT NULL DEFAULT '["营养保健"]',
      anomaly_amount_yuan REAL NOT NULL DEFAULT 200,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS elder_frequent_pins (
      store_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      label TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (store_id, product_id),
      FOREIGN KEY (product_id) REFERENCES products (product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_elder_frequent_pins_store_sort
      ON elder_frequent_pins (store_id, sort_order ASC);

    CREATE TABLE IF NOT EXISTS elder_assist_requests (
      request_id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      phone TEXT,
      source TEXT NOT NULL,
      note TEXT,
      status TEXT NOT NULL CHECK (status IN ('pending', 'acknowledged', 'resolved', 'cancelled')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      acknowledged_at TEXT,
      resolved_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users (user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_elder_assist_store_status
      ON elder_assist_requests (store_id, status, created_at DESC);

    CREATE TABLE IF NOT EXISTS caregiver_purchase_policies (
      elder_user_id TEXT NOT NULL,
      caregiver_user_id TEXT NOT NULL,
      blocked_categories TEXT NOT NULL DEFAULT '["营养保健"]',
      blocked_product_ids TEXT NOT NULL DEFAULT '[]',
      notify_on_ai_order INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (elder_user_id, caregiver_user_id),
      FOREIGN KEY (elder_user_id) REFERENCES users (user_id),
      FOREIGN KEY (caregiver_user_id) REFERENCES users (user_id)
    );
  `);

  seedElderModeDefaults(db);
}

function seedElderModeDefaults(db: Database.Database): void {
  const configRow = db
    .prepare(`SELECT store_id FROM elder_mode_config WHERE store_id = ?`)
    .get(ELDER_PILOT_STORE_ID) as { store_id: string } | undefined;

  if (!configRow) {
    db.prepare(
      `INSERT INTO elder_mode_config (
         store_id, store_phone, excluded_categories, anomaly_amount_yuan, updated_at
       ) VALUES (?, ?, ?, ?, ?)`
    ).run(
      ELDER_PILOT_STORE_ID,
      ELDER_DEFAULT_STORE_PHONE,
      JSON.stringify(ELDER_DEFAULT_EXCLUDED_CATEGORIES),
      ELDER_DEFAULT_ANOMALY_AMOUNT_YUAN,
      new Date().toISOString()
    );
  }

  const pinCount = db
    .prepare(`SELECT COUNT(*) AS n FROM elder_frequent_pins WHERE store_id = ?`)
    .get(ELDER_PILOT_STORE_ID) as { n: number };

  if ((pinCount?.n ?? 0) === 0) {
    const now = new Date().toISOString();
    const insert = db.prepare(
      `INSERT INTO elder_frequent_pins (store_id, product_id, sort_order, label, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    ELDER_DEFAULT_PIN_PRODUCT_IDS.forEach((productId, index) => {
      insert.run(ELDER_PILOT_STORE_ID, productId, index, "店长推荐", now);
    });
  }
}

export function verifyUserSchema(): string[] {
  const db = getDb();
  const columns = db
    .prepare(`PRAGMA table_info(users)`)
    .all() as { name: string }[];
  const names = new Set(columns.map((column) => column.name));
  const required = ["auth_provider", "wechat_openid", "pos_member_id"];
  return required.filter((name) => !names.has(name));
}

export function resetTables(): void {
  const database = getDb();
  database.exec(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM family_member_profiles;
    DELETE FROM post_comments;
    DELETE FROM post_likes;
    DELETE FROM post_favorites;
    DELETE FROM dish_posts;
    DELETE FROM coupon_redemptions;
    DELETE FROM member_badges;
    DELETE FROM member_coupons;
    DELETE FROM leaderboard_runs;
    DELETE FROM notifications;
    DELETE FROM recipe_ingredients;
    DELETE FROM analytics_events;
    DELETE FROM recommendation_impressions;
    DELETE FROM member_habit_tags;
    DELETE FROM pos_purchases;
    DELETE FROM delivery_orders;
    DELETE FROM auth_sessions;
    DELETE FROM shopping_lists;
    DELETE FROM household_members;
    DELETE FROM households;
    DELETE FROM recipes;
    DELETE FROM products;
    DELETE FROM users;
    PRAGMA foreign_keys = ON;
  `);
}

export function getTableCounts(): {
  recipes: number;
  products: number;
  recipe_ingredients: number;
  users: number;
} {
  const database = getDb();
  const count = (table: string) =>
    (database.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  return {
    recipes: count("recipes"),
    products: count("products"),
    recipe_ingredients: count("recipe_ingredients"),
    users: count("users"),
  };
}
