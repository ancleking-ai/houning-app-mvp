import { randomUUID } from "node:crypto";
import {
  closeDb,
  getDb,
  openInMemoryDb,
  resetTables,
  runSchema,
} from "../../../db/connection.js";
import { seedCoreCatalog } from "../../../db/seed.js";
import { backfillRecipeIngredientRoles } from "../../recipeIngredientRoles.js";
import { invalidateRecipeFeatureCache } from "../recipeFeatures.js";

function nowIso(): string {
  return new Date().toISOString();
}

export function bootstrapRecommendFixtureDb(): void {
  openInMemoryDb();
  runSchema();
  resetTables();
  seedCoreCatalog();
  backfillRecipeIngredientRoles();
  invalidateRecipeFeatureCache();
}

export function teardownRecommendFixtureDb(): void {
  closeDb();
}

export function insertFixtureUser(userId: string): void {
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO users (
         user_id, family_size, layout_preference, health_preferences,
         list_push_enabled, auth_provider, created_at, updated_at
       ) VALUES (?, 2, 'family', '[]', 1, 'anonymous', ?, ?)`
    )
    .run(userId, now, now);
}

export function insertFixtureFamilyAllergy(
  userId: string,
  allergies: string[]
): void {
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO family_member_profiles (
         member_id, user_id, nickname, relation, age_group,
         health_tags, taste_preferences, food_allergies, chronic_conditions,
         dietary_restrictions, dietary_goals, nutrition_focus,
         sort_order, created_at, updated_at
       ) VALUES (?, ?, '测试成员', '本人', '成人', '[]', '[]', ?, '[]', '[]', '[]', '[]', 0, ?, ?)`
    )
    .run(randomUUID().replace(/-/g, "").slice(0, 16), userId, JSON.stringify(allergies), now, now);
}

export function insertFixturePosPurchase(
  userId: string,
  productIds: string[],
  purchasedAt?: string
): void {
  const now = purchasedAt ?? nowIso();
  getDb()
    .prepare(
      `INSERT INTO pos_purchases (
         purchase_id, user_id, pos_member_id, store_id, purchased_at,
         total_amount, product_ids, product_names, source
       ) VALUES (?, ?, 'POS001', 'store_pilot', ?, 0, ?, '[]', 'fixture')`
    )
    .run(randomUUID(), userId, now, JSON.stringify(productIds));
}
