import assert from "node:assert/strict";
import { after, beforeEach, describe, test } from "node:test";
import {
  filterRecipesByConstraints,
  getRecipeIngredientNames,
  recipeViolatesConstraints,
  type FamilyDietaryConstraints,
} from "../../memberHealthMatching.js";
import { recommend } from "../engine.js";
import { debugRecommend } from "../recommendDebug.js";
import { loadAllRecipeFeatures } from "../recipeFeatures.js";
import {
  browseSlotsAreDiverse,
  reasonAlignsWithTopFeature,
} from "./assertions.js";
import {
  bootstrapRecommendFixtureDb,
  insertFixtureFamilyAllergy,
  insertFixturePosPurchase,
  insertFixtureUser,
  teardownRecommendFixtureDb,
} from "./setupTestDb.js";

const SEAFOOD_CONSTRAINTS: FamilyDietaryConstraints = {
  allergies: ["海鲜"],
  chronic_conditions: [],
  dietary_restrictions: [],
  dietary_goals: [],
  nutrition_focus: [],
};

function seafoodBlockedRecipeIds(): Set<string> {
  const blocked = new Set<string>();
  for (const recipe of loadAllRecipeFeatures()) {
    const ctx = {
      recipe_id: recipe.recipe_id,
      recipe_name: recipe.recipe_name,
      category_tags: recipe.category_tags,
      ingredient_names: recipe.ingredient_names,
    };
    if (recipeViolatesConstraints(ctx, SEAFOOD_CONSTRAINTS)) {
      blocked.add(recipe.recipe_id);
    }
  }
  return blocked;
}

function assertNoSeafoodLeakage(recipeIds: string[], scene: string): void {
  const blocked = seafoodBlockedRecipeIds();
  for (const recipeId of recipeIds) {
    assert.ok(
      !blocked.has(recipeId),
      `${scene}: recipe ${recipeId} violates seafood allergy filter`
    );
  }
}

describe("recommendation fixture acceptance", () => {
  beforeEach(() => {
    bootstrapRecommendFixtureDb();
  });

  after(() => {
    teardownRecommendFixtureDb();
  });

  test("post_purchase: P003+P018 → R002 top1, weighted coverage ≥ 60%", () => {
    const result = recommend({
      scene: "post_purchase",
      product_ids: ["P003", "P018"],
      limit: 5,
      record_impressions: false,
    });

    assert.ok(result.recipes.length > 0, "expected at least one recommendation");
    assert.equal(result.recipes[0]!.recipe_id, "R002");
    assert.equal(result.recipes[0]!.recipe_name, "西红柿炒鸡蛋");

    const debug = debugRecommend({
      scene: "post_purchase",
      product_ids: ["P003", "P018"],
      limit: 5,
      record_impressions: false,
    });
    const top = debug.selected[0];
    assert.ok(top?.coverage, "expected coverage stats on top result");
    assert.ok(top.coverage!.ratio >= 60, `coverage ratio ${top.coverage!.ratio}% < 60%`);
    assert.equal(top.coverage!.main_match_count, top.coverage!.main_total);
  });

  test("post_purchase API 输出含 coverage_ratio 字段", () => {
    const result = recommend({
      scene: "post_purchase",
      product_ids: ["P003", "P018"],
      limit: 3,
      record_impressions: false,
    });

    const top = result.recipes[0];
    assert.ok(top, "expected top recipe");
    assert.equal(top!.recipe_id, "R002");
    assert.ok(top!.coverage_ratio != null && top!.coverage_ratio >= 60);
    assert.equal(top!.main_match_count, top!.main_total);
  });

  test("post_purchase: P003 only + POS 常购 P018 → R002 进 Top3", () => {
    const userId = "fixture_pos_boost";
    insertFixtureUser(userId);
    insertFixturePosPurchase(userId, ["P018"]);

    const result = recommend({
      scene: "post_purchase",
      user_id: userId,
      product_ids: ["P003"],
      limit: 5,
      record_impressions: false,
    });

    const topIds = result.recipes.map((item) => item.recipe_id);
    assert.ok(
      topIds.slice(0, 3).includes("R002"),
      `R002 not in top 3: ${topIds.join(", ")}`
    );

    const debug = debugRecommend({
      scene: "post_purchase",
      user_id: userId,
      product_ids: ["P003"],
      limit: 5,
      record_impressions: false,
    });
    assert.ok(
      debug.post_purchase_owned?.pos_boost_product_ids.includes("P018"),
      "expected POS boost to include P018"
    );
  });

  test("allergy: 海鲜过敏 → browse/post_purchase/meal_plan 零泄漏", () => {
    const userId = "fixture_seafood_allergy";
    insertFixtureUser(userId);
    insertFixtureFamilyAllergy(userId, ["海鲜"]);

    const blocked = seafoodBlockedRecipeIds();
    assert.ok(blocked.has("R004"), "fixture expects R004 blocked for seafood allergy");

    const browse = recommend({
      scene: "browse",
      user_id: userId,
      limit: 4,
      record_impressions: false,
    });
    assertNoSeafoodLeakage(
      browse.recipes.map((item) => item.recipe_id),
      "browse"
    );

    const postPurchase = recommend({
      scene: "post_purchase",
      user_id: userId,
      product_ids: ["P026"],
      limit: 5,
      record_impressions: false,
    });
    assertNoSeafoodLeakage(
      postPurchase.recipes.map((item) => item.recipe_id),
      "post_purchase"
    );

    const mealPlan = recommend({
      scene: "meal_plan",
      user_id: userId,
      limit: 7,
      day_count: 7,
      meal_plan_mode: "family",
      record_impressions: false,
    });
    assertNoSeafoodLeakage(
      mealPlan.recipes.map((item) => item.recipe_id),
      "meal_plan"
    );

    const filtered = filterRecipesByConstraints(
      loadAllRecipeFeatures().map((recipe) => ({
        recipe_id: recipe.recipe_id,
        recipe_name: recipe.recipe_name,
        category_tags: recipe.category_tags,
        ingredient_names: recipe.ingredient_names,
      })),
      SEAFOOD_CONSTRAINTS
    );
    for (const recipe of filtered) {
      const names = recipe.ingredient_names ?? getRecipeIngredientNames(recipe.recipe_id);
      const text = [recipe.recipe_name, recipe.category_tags, ...names].join(" ");
      assert.ok(!/虾|蟹|鱼|贝|鲈|带鱼|海鲜/.test(text), `${recipe.recipe_id} leaked seafood`);
    }
  });

  test("browse: 4 槽位 → 4 道不同菜，主分类至少 3 种", () => {
    const result = recommend({
      scene: "browse",
      user_id: "fixture_browse_slots",
      limit: 4,
      record_impressions: false,
    });

    assert.equal(result.recipes.length, 4);
    const ids = result.recipes.map((item) => item.recipe_id);
    assert.equal(new Set(ids).size, 4, "browse slots should return 4 distinct recipes");

    const distinctCategories = browseSlotsAreDiverse(result.recipes);
    assert.ok(
      distinctCategories,
      `expected browse slots with quick + home styles and diverse tags`
    );
  });

  test("freshness: 48h 内同一用户 browse 不重复已展示菜谱", () => {
    const userId = "fixture_freshness";
    insertFixtureUser(userId);

    const first = recommend({
      scene: "browse",
      user_id: userId,
      limit: 4,
      record_impressions: true,
    });
    const firstIds = first.recipes.map((item) => item.recipe_id);

    const second = recommend({
      scene: "browse",
      user_id: userId,
      limit: 4,
      record_impressions: false,
    });
    const secondIds = second.recipes.map((item) => item.recipe_id);

    const overlap = secondIds.filter((id) => firstIds.includes(id));
    assert.equal(
      overlap.length,
      0,
      `freshness leak: repeated recipes ${overlap.join(", ")}`
    );
  });

  test("reason vs ranking: post_purchase top1 top_feature 与 recommend_reason 一致", () => {
    const debug = debugRecommend({
      scene: "post_purchase",
      product_ids: ["P003", "P018"],
      limit: 3,
      record_impressions: false,
    });

    const top = debug.selected[0];
    assert.ok(top, "expected a top post_purchase selection");
    assert.ok(
      reasonAlignsWithTopFeature(top.top_feature, top.recommend_reason),
      `top_feature=${top.top_feature} reason="${top.recommend_reason}"`
    );
  });

  test("reason vs ranking: browse 4 槽位每条理由与 top_feature 对齐", () => {
    const debug = debugRecommend({
      scene: "browse",
      user_id: "fixture_reason_browse",
      limit: 4,
      record_impressions: false,
    });

    const slotIds = ["quick", "home", "profile", "store"];
    assert.equal(debug.selected.length, 4);
    for (const [index, item] of debug.selected.entries()) {
      assert.ok(
        reasonAlignsWithTopFeature(
          item.top_feature,
          item.recommend_reason,
          slotIds[index],
          item.category_tags
        ),
        `slot ${slotIds[index]}: top_feature=${item.top_feature} reason="${item.recommend_reason}"`
      );
    }
  });
});
