import { getDb } from "../db/connection.js";
import {
  HABIT_TAG_DEFINITIONS,
  HABIT_TAG_VALID_DAYS,
  type HabitTagConfidence,
  type HabitTagKey,
} from "../constants/memberHabitTags.js";
import {
  CHRONIC_CONDITION_NONE,
  FOOD_ALLERGY_NONE,
} from "../constants/memberHealthProfile.js";
import {
  getFamilyProfileStatus,
  isFamilyProfileComplete,
  listFamilyMembers,
} from "./familyMembers.js";
import { computeListMatchMetrics } from "./memberHabitListMatch.js";
import { isPreHolidayPurchaseDate } from "../constants/recommendCalendarContext.js";
import { getUserById } from "./users.js";

export interface MemberHabitTag {
  tag_key: HabitTagKey;
  tag_label: string;
  dimension: string;
  confidence: HabitTagConfidence;
  evidence: Record<string, unknown>;
  computed_at: string;
  valid_until: string;
}

export interface MemberHabitTagSnapshot {
  user_id: string;
  tags: MemberHabitTag[];
  top_staple_product_ids: string[];
  computed_at: string | null;
  list_match?: import("./memberHabitListMatch.js").ListMatchMetrics;
  plaza_recipe_ids?: string[];
}

const READY_MEAL_CATEGORY_PATTERN = /预制|快手/;

function nowIso(): string {
  return new Date().toISOString();
}

function validUntilIso(from = new Date()): string {
  const date = new Date(from);
  date.setDate(date.getDate() + HABIT_TAG_VALID_DAYS);
  return date.toISOString();
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function parseEvidence(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function daysBetween(iso: string, from = new Date()): number {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 999;
  return Math.floor((from.getTime() - date.getTime()) / (24 * 60 * 60 * 1000));
}

function sinceIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

function countEventsSince(userId: string, eventName: string, since: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM analytics_events
       WHERE user_id = ? AND event_name = ? AND datetime(created_at) >= datetime(?)`
    )
    .get(userId, eventName, since) as { n: number };
  return row.n;
}

function countPlazaSocialEvents(userId: string, since: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM analytics_events
       WHERE user_id = ? AND datetime(created_at) >= datetime(?)
         AND event_name IN (
           'plaza_post_liked', 'plaza_post_favorited', 'plaza_post_commented',
           'plaza_same_list_added', 'plaza_post_shared'
         )`
    )
    .get(userId, since) as { n: number };
  return row.n;
}

function loadPlazaRecipeIds(userId: string, since: string): string[] {
  const rows = getDb()
    .prepare(
      `SELECT properties FROM analytics_events
       WHERE user_id = ? AND event_name = 'plaza_same_list_added'
         AND datetime(created_at) >= datetime(?)`
    )
    .all(userId, since) as { properties: string }[];

  const ids = new Set<string>();
  for (const row of rows) {
    const props = parseEvidence(row.properties);
    if (typeof props.recipe_id === "string" && props.recipe_id) {
      ids.add(props.recipe_id);
    }
  }
  return [...ids];
}

function enrichSnapshot(snapshot: MemberHabitTagSnapshot): MemberHabitTagSnapshot {
  const since30 = sinceIso(30);
  return {
    ...snapshot,
    list_match: computeListMatchMetrics(snapshot.user_id, 90),
    plaza_recipe_ids: loadPlazaRecipeIds(snapshot.user_id, since30),
  };
}

function makeTag(
  key: HabitTagKey,
  confidence: HabitTagConfidence,
  evidence: Record<string, unknown>,
  computed_at: string
): MemberHabitTag {
  const def = HABIT_TAG_DEFINITIONS[key];
  return {
    tag_key: key,
    tag_label: def.label,
    dimension: def.dimension,
    confidence,
    evidence,
    computed_at,
    valid_until: validUntilIso(new Date(computed_at)),
  };
}

interface ComputeContext {
  userId: string;
  purchaseRows: { purchased_at: string; product_ids: string }[];
  productMeta: Map<string, { category: string | null; is_on_sale: number }>;
}

function buildTopStaples(ctx: ComputeContext): { productIds: string[]; freq: Map<string, number> } {
  const freq = new Map<string, number>();
  for (const row of ctx.purchaseRows) {
    for (const productId of parseJsonArray(row.product_ids)) {
      freq.set(productId, (freq.get(productId) ?? 0) + 1);
    }
  }
  const cartRow = getDb()
    .prepare(`SELECT product_ids FROM shopping_lists WHERE user_id = ?`)
    .get(ctx.userId) as { product_ids: string } | undefined;
  if (cartRow) {
    for (const productId of parseJsonArray(cartRow.product_ids)) {
      freq.set(productId, (freq.get(productId) ?? 0) + 0.5);
    }
  }

  const top = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .filter(([, count]) => count >= 1.5);

  return { productIds: top.map(([id]) => id), freq };
}

export function computeMemberHabitTags(userId: string): MemberHabitTagSnapshot {
  const computed_at = nowIso();
  const since90 = sinceIso(90);
  const since30 = sinceIso(30);

  const purchaseRows = getDb()
    .prepare(
      `SELECT purchased_at, product_ids FROM pos_purchases
       WHERE user_id = ? AND datetime(purchased_at) >= datetime(?)
       ORDER BY datetime(purchased_at) DESC`
    )
    .all(userId, since90) as { purchased_at: string; product_ids: string }[];

  const allPurchaseRows = getDb()
    .prepare(
      `SELECT purchased_at, product_ids FROM pos_purchases
       WHERE user_id = ?
       ORDER BY datetime(purchased_at) ASC`
    )
    .all(userId) as { purchased_at: string; product_ids: string }[];

  const productRows = getDb()
    .prepare(`SELECT product_id, category, is_on_sale FROM products`)
    .all() as { product_id: string; category: string | null; is_on_sale: number }[];

  const productMeta = new Map(
    productRows.map((row) => [row.product_id, { category: row.category, is_on_sale: row.is_on_sale }])
  );

  const ctx: ComputeContext = { userId, purchaseRows, productMeta };
  const tags: MemberHabitTag[] = [];

  const profile = getFamilyProfileStatus(userId);
  const members = listFamilyMembers(userId);

  if (profile && isFamilyProfileComplete(members, profile.family_size)) {
    tags.push(
      makeTag("family_profile_complete", "high", { family_size: profile.family_size }, computed_at)
    );
  }

  const hasHealthConstraint = members.some((member) => {
    const allergies = member.food_allergies.filter((a) => a !== FOOD_ALLERGY_NONE);
    const conditions = member.chronic_conditions.filter((c) => c !== CHRONIC_CONDITION_NONE);
    return (
      allergies.length > 0 ||
      conditions.length > 0 ||
      member.dietary_restrictions.length > 0 ||
      member.nutrition_focus.length > 0
    );
  });
  if (hasHealthConstraint) {
    tags.push(makeTag("health_constrained", "high", { source: "family_profile" }, computed_at));
  }

  if (members.some((m) => m.age_group === "0-6" || m.age_group === "7-12")) {
    tags.push(makeTag("household_child", "high", { source: "family_profile" }, computed_at));
  }
  if (members.some((m) => m.age_group === "60+")) {
    tags.push(makeTag("household_elder", "high", { source: "family_profile" }, computed_at));
  }

  const purchaseCount90 = purchaseRows.length;
  const lastPurchaseAt = allPurchaseRows.at(-1)?.purchased_at ?? null;
  const firstPurchaseAt = allPurchaseRows[0]?.purchased_at ?? null;
  const daysSinceLast = lastPurchaseAt ? daysBetween(lastPurchaseAt) : null;

  if (allPurchaseRows.length > 0 && daysSinceLast != null && daysSinceLast >= 60) {
    tags.push(
      makeTag(
        "rfm_dormant",
        daysSinceLast >= 90 ? "high" : "medium",
        { days_since_last_purchase: daysSinceLast, purchase_count: allPurchaseRows.length },
        computed_at
      )
    );
  } else if (
    firstPurchaseAt &&
    daysBetween(firstPurchaseAt) <= 30 &&
    allPurchaseRows.length <= 3
  ) {
    tags.push(
      makeTag(
        "rfm_new",
        "medium",
        { first_purchase_at: firstPurchaseAt, purchase_count: allPurchaseRows.length },
        computed_at
      )
    );
  } else if (purchaseCount90 >= 2 && daysSinceLast != null && daysSinceLast <= 30) {
    tags.push(
      makeTag(
        "rfm_active",
        purchaseCount90 >= 4 ? "high" : "medium",
        { purchase_count_90d: purchaseCount90, days_since_last_purchase: daysSinceLast },
        computed_at
      )
    );
  }

  const { productIds: topStaples, freq: productFreq } = buildTopStaples(ctx);
  if (topStaples.length >= 2) {
    tags.push(
      makeTag(
        "top_staples",
        topStaples.length >= 4 ? "high" : "medium",
        {
          product_ids: topStaples,
          frequencies: Object.fromEntries(
            topStaples.map((id) => [id, productFreq.get(id) ?? 0])
          ),
        },
        computed_at
      )
    );
  }

  const mealPlanCount = countEventsSince(userId, "meal_plan_generated", since30);
  const mealPlanApplied = countEventsSince(userId, "meal_plan_applied_to_list", since30);
  const listGenerated = countEventsSince(userId, "shopping_list_generated", since30);
  const listToStore = countEventsSince(userId, "shopping_list_to_store", since30);
  const recipeAdded = countEventsSince(userId, "recipe_added_to_list", since30);
  const recipeViewed30 = countEventsSince(userId, "recipe_viewed", since30);
  const plannerScore =
    mealPlanCount + mealPlanApplied + listGenerated + listToStore + Math.min(recipeAdded, 3);

  const listMatch = computeListMatchMetrics(userId, 90);
  const user = getUserById(userId);
  const hasPosData = allPurchaseRows.length > 0 || Boolean(user?.pos_member_id);
  const appActivityScore = listGenerated + recipeAdded + recipeViewed30 + mealPlanCount;

  if (!hasPosData && appActivityScore >= 3) {
    tags.push(
      makeTag(
        "shopper_app_only",
        appActivityScore >= 6 ? "medium" : "low",
        { app_activity_score: appActivityScore, note: "建议引导绑定 POS 会员卡" },
        computed_at
      )
    );
  }

  const isPlanner =
    listMatch.high_match_sessions >= 2 ||
    (plannerScore >= 3 && listMatch.avg_match_rate >= 0.45) ||
    (mealPlanApplied >= 1 && listToStore >= 1);

  const isImpulse =
    purchaseCount90 >= 2 &&
    plannerScore <= 1 &&
    listMatch.high_match_sessions === 0 &&
    listMatch.avg_match_rate < 0.35;

  const isMixed =
    !isPlanner &&
    !isImpulse &&
    purchaseCount90 >= 1 &&
    plannerScore >= 1 &&
    (listMatch.session_count > 0 || mealPlanCount >= 1);

  if (isPlanner) {
    tags.push(
      makeTag(
        "shopper_planner",
        listMatch.high_match_sessions >= 2 || plannerScore >= 4 ? "high" : "medium",
        {
          meal_plan_count: mealPlanCount,
          list_generated: listGenerated,
          list_to_store: listToStore,
          list_match_sessions: listMatch.session_count,
          high_match_sessions: listMatch.high_match_sessions,
          avg_list_match_rate: listMatch.avg_match_rate,
        },
        computed_at
      )
    );
  } else if (isMixed) {
    tags.push(
      makeTag(
        "shopper_mixed",
        "medium",
        {
          planner_score: plannerScore,
          avg_list_match_rate: listMatch.avg_match_rate,
          purchase_count_90d: purchaseCount90,
        },
        computed_at
      )
    );
  } else if (isImpulse) {
    tags.push(
      makeTag(
        "shopper_impulse",
        purchaseCount90 >= 4 ? "high" : "medium",
        {
          purchase_count_90d: purchaseCount90,
          planner_signals: plannerScore,
          avg_list_match_rate: listMatch.avg_match_rate,
        },
        computed_at
      )
    );
  }

  let purchasedProductCount = 0;
  let saleAlignedCount = 0;
  let readyMealCount = 0;
  const uniquePurchased = new Set<string>();
  for (const row of purchaseRows) {
    for (const productId of parseJsonArray(row.product_ids)) {
      uniquePurchased.add(productId);
      purchasedProductCount += 1;
      const meta = productMeta.get(productId);
      if (meta?.is_on_sale === 1) saleAlignedCount += 1;
      if (meta?.category && READY_MEAL_CATEGORY_PATTERN.test(meta.category)) {
        readyMealCount += 1;
      }
    }
  }
  if (purchasedProductCount > 0 && saleAlignedCount / purchasedProductCount >= 0.35) {
    tags.push(
      makeTag(
        "price_sensitive",
        saleAlignedCount / purchasedProductCount >= 0.5 ? "medium" : "low",
        {
          sale_ratio: Math.round((saleAlignedCount / purchasedProductCount) * 100) / 100,
          note: "基于常购 SKU 与当前特价重叠估算",
        },
        computed_at
      )
    );
  }
  if (purchasedProductCount > 0 && readyMealCount / purchasedProductCount >= 0.25) {
    tags.push(
      makeTag(
        "ready_meal_user",
        readyMealCount / purchasedProductCount >= 0.4 ? "high" : "medium",
        { ready_meal_ratio: Math.round((readyMealCount / purchasedProductCount) * 100) / 100 },
        computed_at
      )
    );
  }

  const purchaseCompleted = countEventsSince(userId, "purchase_completed", since30);
  const recipeViewed = countEventsSince(userId, "recipe_viewed", since30);
  if (purchaseCompleted >= 1) {
    tags.push(
      makeTag(
        "post_purchase_engaged",
        purchaseCompleted >= 2 ? "high" : "medium",
        { purchase_completed_30d: purchaseCompleted },
        computed_at
      )
    );
  }
  if (recipeViewed >= 5 && purchaseCompleted === 0) {
    tags.push(
      makeTag(
        "recipe_browser",
        recipeViewed >= 10 ? "high" : "medium",
        { recipe_viewed_30d: recipeViewed },
        computed_at
      )
    );
  }

  const priceWatchCount = (
    getDb()
      .prepare(`SELECT COUNT(*) AS n FROM price_watches WHERE user_id = ?`)
      .get(userId) as { n: number }
  ).n;
  if (priceWatchCount > 0) {
    const triggered = (
      getDb()
        .prepare(
          `SELECT COUNT(*) AS n FROM price_watches
           WHERE user_id = ? AND status = 'triggered'`
        )
        .get(userId) as { n: number }
    ).n;
    tags.push(
      makeTag(
        "price_watch_user",
        triggered > 0 ? "high" : "medium",
        { watch_count: priceWatchCount, triggered_count: triggered },
        computed_at
      )
    );
  }

  const couponCount = (
    getDb()
      .prepare(`SELECT COUNT(*) AS n FROM member_coupons WHERE user_id = ?`)
      .get(userId) as { n: number }
  ).n;
  if (couponCount > 0) {
    tags.push(
      makeTag(
        "coupon_user",
        couponCount >= 2 ? "medium" : "low",
        { coupon_count: couponCount },
        computed_at
      )
    );
  }

  const plazaSocial = countPlazaSocialEvents(userId, since30);
  if (plazaSocial >= 2) {
    tags.push(
      makeTag(
        "plaza_social",
        plazaSocial >= 5 ? "high" : "medium",
        { plaza_events_30d: plazaSocial, recipe_ids: loadPlazaRecipeIds(userId, since30) },
        computed_at
      )
    );
  }

  const assistantMessages = countEventsSince(userId, "assistant_message_send", since30);
  const chatSessions = (
    getDb()
      .prepare(`SELECT COUNT(*) AS n FROM chat_sessions WHERE user_id = ?`)
      .get(userId) as { n: number }
  ).n;
  if (assistantMessages >= 3 || chatSessions >= 2) {
    tags.push(
      makeTag(
        "assistant_user",
        assistantMessages >= 8 || chatSessions >= 4 ? "high" : "medium",
        { assistant_messages_30d: assistantMessages, chat_sessions: chatSessions },
        computed_at
      )
    );
  }

  let weekendPurchases = 0;
  let preHolidayPurchases = 0;
  for (const row of purchaseRows) {
    const date = new Date(row.purchased_at);
    if (Number.isNaN(date.getTime())) {
      continue;
    }
    const day = date.getDay();
    if (day === 0 || day === 6) {
      weekendPurchases += 1;
    }
    if (isPreHolidayPurchaseDate(date)) {
      preHolidayPurchases += 1;
    }
  }
  if (purchaseCount90 >= 3 && weekendPurchases / purchaseCount90 >= 0.55) {
    tags.push(
      makeTag(
        "weekend_shopper",
        weekendPurchases / purchaseCount90 >= 0.7 ? "high" : "medium",
        {
          weekend_purchase_ratio: Math.round((weekendPurchases / purchaseCount90) * 100) / 100,
          purchase_count_90d: purchaseCount90,
        },
        computed_at
      )
    );
  }
  if (preHolidayPurchases >= 1) {
    tags.push(
      makeTag(
        "pre_holiday_buyer",
        preHolidayPurchases >= 2 ? "high" : "medium",
        { pre_holiday_purchase_count_90d: preHolidayPurchases },
        computed_at
      )
    );
  }

  return enrichSnapshot({
    user_id: userId,
    tags,
    top_staple_product_ids: topStaples,
    computed_at,
  });
}

export function persistMemberHabitTags(snapshot: MemberHabitTagSnapshot): void {
  const db = getDb();
  const tx = db.transaction((data: MemberHabitTagSnapshot) => {
    db.prepare(`DELETE FROM member_habit_tags WHERE user_id = ?`).run(data.user_id);
    const insert = db.prepare(
      `INSERT INTO member_habit_tags (
         user_id, tag_key, tag_label, dimension, confidence,
         evidence_json, computed_at, valid_until
       ) VALUES (
         @user_id, @tag_key, @tag_label, @dimension, @confidence,
         @evidence_json, @computed_at, @valid_until
       )`
    );
    for (const tag of data.tags) {
      insert.run({
        user_id: data.user_id,
        tag_key: tag.tag_key,
        tag_label: tag.tag_label,
        dimension: tag.dimension,
        confidence: tag.confidence,
        evidence_json: JSON.stringify(tag.evidence),
        computed_at: tag.computed_at,
        valid_until: tag.valid_until,
      });
    }
  });
  tx(snapshot);
}

function loadPersistedTags(userId: string): MemberHabitTagSnapshot | null {
  const rows = getDb()
    .prepare(
      `SELECT tag_key, tag_label, dimension, confidence, evidence_json,
              computed_at, valid_until
       FROM member_habit_tags
       WHERE user_id = ? AND datetime(valid_until) >= datetime(?)
       ORDER BY tag_key`
    )
    .all(userId, nowIso()) as {
    tag_key: string;
    tag_label: string;
    dimension: string;
    confidence: HabitTagConfidence;
    evidence_json: string;
    computed_at: string;
    valid_until: string;
  }[];

  if (rows.length === 0) {
    return null;
  }

  let top_staple_product_ids: string[] = [];
  const tags: MemberHabitTag[] = rows.map((row) => {
    const evidence = parseEvidence(row.evidence_json);
    if (row.tag_key === "top_staples" && Array.isArray(evidence.product_ids)) {
      top_staple_product_ids = evidence.product_ids.filter(
        (id): id is string => typeof id === "string"
      );
    }
    return {
      tag_key: row.tag_key as HabitTagKey,
      tag_label: row.tag_label,
      dimension: row.dimension,
      confidence: row.confidence,
      evidence,
      computed_at: row.computed_at,
      valid_until: row.valid_until,
    };
  });

  return {
    user_id: userId,
    tags,
    top_staple_product_ids,
    computed_at: rows[0]?.computed_at ?? null,
  };
}

function isSnapshotStale(computedAt: string | null, maxAgeHours = 24): boolean {
  if (!computedAt) return true;
  const ageMs = Date.now() - new Date(computedAt).getTime();
  return ageMs > maxAgeHours * 60 * 60 * 1000;
}

export function refreshMemberHabitTags(userId: string): MemberHabitTagSnapshot {
  const snapshot = computeMemberHabitTags(userId);
  persistMemberHabitTags(snapshot);
  return snapshot;
}

export function getMemberHabitTags(
  userId: string,
  options?: { force_refresh?: boolean }
): MemberHabitTagSnapshot {
  if (!options?.force_refresh) {
    const cached = loadPersistedTags(userId);
    if (cached && !isSnapshotStale(cached.computed_at)) {
      return enrichSnapshot(cached);
    }
  }
  return refreshMemberHabitTags(userId);
}

export function getMemberHabitTagKeys(userId: string): Set<HabitTagKey> {
  const snapshot = getMemberHabitTags(userId);
  return new Set(snapshot.tags.map((tag) => tag.tag_key));
}

export function summarizeHabitTagsForDebug(snapshot: MemberHabitTagSnapshot) {
  return {
    computed_at: snapshot.computed_at,
    top_staple_product_ids: snapshot.top_staple_product_ids,
    list_match: snapshot.list_match
      ? {
          session_count: snapshot.list_match.session_count,
          high_match_sessions: snapshot.list_match.high_match_sessions,
          avg_match_rate: snapshot.list_match.avg_match_rate,
        }
      : null,
    plaza_recipe_ids: snapshot.plaza_recipe_ids ?? [],
    tags: snapshot.tags.map((tag) => ({
      tag_key: tag.tag_key,
      tag_label: tag.tag_label,
      dimension: tag.dimension,
      confidence: tag.confidence,
      evidence: tag.evidence,
    })),
  };
}
