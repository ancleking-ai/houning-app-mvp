import { Router } from "express";
import {
  getRecipeById,
  getPersonalizedRecommendations,
  getRecommendationsByProducts,
  listRecipes,
} from "../services/recipes.js";
import { validateProductIds } from "../services/products.js";
import { getEffectiveHealthPreferences, getFamilyDietaryConstraintsForUser, getFamilyProfileStatus } from "../services/familyMembers.js";
import { buildRecommendationContextSummary } from "../services/recipeRecommendLabels.js";
import { getStoreRecommendContext } from "../services/recommendStoreContext.js";
import { validateHealthPreferences } from "../services/users.js";
import { getSaleUpdatedAtLabel } from "../services/saleUpdatedAt.js";

const router = Router();

router.post("/recommendations/by-products", (req, res) => {
  const { product_ids, limit, health_preferences, user_id, health_boost } = req.body ?? {};

  if (!Array.isArray(product_ids)) {
    res.status(400).json({ error: "product_ids 必须是字符串数组" });
    return;
  }

  const validationError = validateProductIds(product_ids);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  if (product_ids.length === 0) {
    res.status(400).json({ error: "product_ids 不能为空" });
    return;
  }

  let preferences: string[] = [];
  if (health_preferences !== undefined) {
    const prefError = validateHealthPreferences(health_preferences);
    if (prefError) {
      res.status(400).json({ error: prefError });
      return;
    }
    preferences = health_preferences;
  } else if (typeof user_id === "string" && user_id.trim().length > 0) {
    preferences = getEffectiveHealthPreferences(user_id.trim());
  }

  const constraints =
    typeof user_id === "string" && user_id.trim().length > 0
      ? getFamilyDietaryConstraintsForUser(user_id.trim())
      : undefined;

  const profileStatus =
    typeof user_id === "string" && user_id.trim().length > 0
      ? getFamilyProfileStatus(user_id.trim())
      : null;

  const n = limit ? Number(limit) : 6;
  const userId =
    typeof user_id === "string" && user_id.trim().length > 0 ? user_id.trim() : undefined;
  const recipes = getRecommendationsByProducts(
    product_ids,
    n,
    preferences,
    constraints,
    userId,
    health_boost === true
  );
  const recommendation_context = buildRecommendationContextSummary(
    constraints,
    profileStatus?.profile_complete
  );

  res.json({
    recipes,
    recommendation_context,
    store_context: getStoreRecommendContext(),
    sale_updated_at: getSaleUpdatedAtLabel(),
  });
});

router.get("/recommendations", (req, res) => {
  const limit = req.query.limit ? Number(req.query.limit) : 4;
  if (!Number.isFinite(limit) || limit < 1) {
    res.status(400).json({ error: "limit 必须是大于 0 的数字" });
    return;
  }

  const user_id =
    typeof req.query.user_id === "string" && req.query.user_id.trim()
      ? req.query.user_id.trim()
      : undefined;

  const health_boost =
    req.query.health_boost === "1" || req.query.health_boost === "true";

  const result = getPersonalizedRecommendations(limit, { user_id, health_boost });
  res.json({
    ...result,
    sale_updated_at: getSaleUpdatedAtLabel(),
  });
});

router.get("/", (req, res) => {
  const tag = typeof req.query.tag === "string" ? req.query.tag : undefined;
  const recipes = listRecipes(tag);
  res.json({ recipes });
});

router.get("/:recipeId", (req, res) => {
  const recipe = getRecipeById(req.params.recipeId);
  if (!recipe) {
    res.status(404).json({ error: `菜谱 ${req.params.recipeId} 不存在` });
    return;
  }
  res.json(recipe);
});

export default router;
