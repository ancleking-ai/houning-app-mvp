import { Router } from "express";
import {
  generateShoppingList,
  validateRecipeIds,
} from "../services/shoppingList.js";
import {
  completePurchase,
  getPurchaseStatus,
  getSavedProductIds,
  getSavedRecipeIds,
  getSavedRecipeIdsForActor,
  resetPurchase,
  saveProductIds,
  saveRecipeIds,
  validateProductIds,
  validateRecipeIdList,
} from "../services/savedShoppingList.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/cart", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  const status = getPurchaseStatus(userId);
  res.json({ user_id: userId, ...status });
});

router.put("/cart", (req, res) => {
  const { user_id, product_ids } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!Array.isArray(product_ids)) {
    res.status(400).json({ error: "product_ids 必须是字符串数组" });
    return;
  }
  if (!getUserById(user_id)) {
    res.status(404).json({ error: `用户 ${user_id} 不存在` });
    return;
  }

  const validationError = validateProductIds(product_ids);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const saved = saveProductIds(user_id, product_ids);
  res.json({ user_id, product_ids: saved });
});

router.post("/cart/complete", (req, res) => {
  const { user_id, limit } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(user_id)) {
    res.status(404).json({ error: `用户 ${user_id} 不存在` });
    return;
  }

  try {
    const n = limit ? Number(limit) : 6;
    const result = completePurchase(user_id, n);
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "完成采购失败",
    });
  }
});

router.post("/cart/reset", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  resetPurchase(user_id);
  res.json({ ok: true });
});

router.get("/saved", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  const actorUserId =
    typeof req.query.actor_user_id === "string" ? req.query.actor_user_id : userId;

  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }

  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  const recipeIds =
    userId === actorUserId
      ? getSavedRecipeIds(userId)
      : getSavedRecipeIdsForActor(userId, actorUserId);

  if (recipeIds === null) {
    res.status(403).json({ error: "无权查看该成员购物清单" });
    return;
  }

  res.json({ user_id: userId, recipe_ids: recipeIds });
});

router.put("/saved", (req, res) => {
  const { user_id, recipe_ids } = req.body ?? {};

  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }

  if (!Array.isArray(recipe_ids)) {
    res.status(400).json({ error: "recipe_ids 必须是字符串数组" });
    return;
  }

  if (!getUserById(user_id)) {
    res.status(404).json({ error: `用户 ${user_id} 不存在` });
    return;
  }

  const validationError = validateRecipeIdList(recipe_ids);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const saved = saveRecipeIds(user_id, recipe_ids);
  res.json({ user_id, recipe_ids: saved });
});

router.post("/generate", (req, res) => {
  const { recipe_ids, family_size } = req.body ?? {};

  if (!Array.isArray(recipe_ids)) {
    res.status(400).json({ error: "recipe_ids 必须是字符串数组" });
    return;
  }

  if (typeof family_size !== "number" || !Number.isFinite(family_size)) {
    res.status(400).json({ error: "family_size 必须是有效数字" });
    return;
  }

  const validationError = validateRecipeIds(recipe_ids);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const result = generateShoppingList(recipe_ids, family_size);
  res.json(result);
});

export default router;
