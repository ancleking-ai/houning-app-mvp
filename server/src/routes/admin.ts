import { Router } from "express";
import { getAnalyticsSummary } from "../services/analytics.js";
import {
  isAdminConfigured,
  requireAdminAuth,
} from "../middleware/adminAuth.js";
import {
  getInventoryStatus,
  syncMockInventory,
} from "../services/inventoryMock.js";
import {
  createProduct,
  deleteProduct,
  generateNextProductId,
  getProductRecipeUsage,
  listShelfZones,
} from "../services/adminProducts.js";
import {
  createRecipe,
  deleteRecipe,
  generateNextRecipeId,
  replaceRecipeIngredients,
  type RecipeIngredientInput,
} from "../services/adminRecipes.js";
import {
  CSV_TEMPLATES,
  importProductsFromCsv,
  importRecipeIngredientsFromCsv,
  importRecipesFromCsv,
} from "../services/adminImport.js";
import {
  getImageUploadMeta,
  uploadProductImage,
  uploadRecipeImage,
} from "../services/adminImages.js";
import { getAdminInsights } from "../services/adminInsights.js";
import {
  getStoreRecommendContext,
  listFeaturedTagOptions,
  setFeaturedTags,
  validateFeaturedTagsInput,
} from "../services/recommendStoreContext.js";
import { debugRecommend } from "../services/recommendation/recommendDebug.js";
import { parseRecommendDebugInput } from "../services/recommendation/debugHelpers.js";
import {
  getAdminMemberDetail,
  getAdminMemberPurchases,
  getAdminMembersOverview,
} from "../services/adminMembers.js";
import {
  getMemberHabitTags,
  refreshMemberHabitTags,
  summarizeHabitTagsForDebug,
} from "../services/memberHabitTags.js";
import { listAdminPurchases } from "../services/adminPurchases.js";
import {
  issueAdminCoupon,
  listAdminCoupons,
  lookupAdminCoupon,
  revokeAdminCoupon,
} from "../services/adminCoupons.js";
import { listAllProducts, updateProduct } from "../services/products.js";
import { listPriceEvents } from "../services/priceEvents.js";
import { getRecipeById, listRecipes, updateRecipe } from "../services/recipes.js";
import {
  hidePlazaPost,
  listPlazaPostsForAdmin,
  restorePlazaPost,
} from "../services/plazaPosts.js";
import { settleLeaderboard, type BadgeType } from "../services/plazaBadges.js";
import {
  getPlazaAdminStats,
  listCouponRedemptions,
  redeemMemberCoupon,
} from "../services/posCouponRedeem.js";
import { seedPlazaDemoContent } from "../db/seedPlazaDemo.js";
import {
  approveComplaintTicket,
  countPendingComplaints,
  getAdminComplaintTicket,
  listAdminComplaintTickets,
  rejectComplaintTicket,
  revokeComplaintRedeemCode,
} from "../services/complaintAdmin.js";
import type { ComplaintStatus } from "../services/complaintTickets.js";
import {
  lookupComplaintCode,
  redeemComplaintCode,
  listComplaintRedemptions,
} from "../services/complaintRedeem.js";
import { getPriceWatchAdminStats } from "../services/priceWatches.js";
import { getPriceInsights } from "../services/priceInsights.js";
import {
  appendAdminHumanReply,
  countAdminAssistantInbox,
  getAdminChatSessionView,
  listAdminAssistantInbox,
} from "../services/assistantAdmin.js";
import {
  ADMIN_AGENT_TEAM,
  generateAdminAgentReply,
  getAdminAgentBriefing,
  getAdminPageContext,
} from "../services/adminAgentTeam.js";
import {
  listAdminAuditLogs,
  recordAdminAudit,
} from "../services/adminAuditLog.js";
import {
  listRecentRedemptions,
  lookupRedeemCode,
} from "../services/adminRedeemDesk.js";

const router = Router();

function audit(input: Parameters<typeof recordAdminAudit>[0]): void {
  try {
    recordAdminAudit(input);
  } catch {
    // audit logging should not block admin actions
  }
}

router.get("/status", (_req, res) => {
  res.json({
    configured: isAdminConfigured(),
    pilot_store_id: process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001",
  });
});

router.post("/verify", (req, res) => {
  if (!isAdminConfigured()) {
    res.status(503).json({ ok: false, error: "未配置 ADMIN_TOKEN" });
    return;
  }

  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (!token || token !== process.env.ADMIN_TOKEN?.trim()) {
    res.status(401).json({ ok: false, error: "口令错误" });
    return;
  }

  res.json({ ok: true });
});

router.use(requireAdminAuth);

router.get("/audit-logs", (req, res) => {
  const days = Number(req.query.days) || 7;
  const action =
    typeof req.query.action === "string" ? req.query.action : undefined;
  const q = typeof req.query.q === "string" ? req.query.q : undefined;
  const limit = Number(req.query.limit) || 50;
  const offset = Number(req.query.offset) || 0;
  res.json(listAdminAuditLogs({ days, action, query: q, limit, offset }));
});

router.get("/redeem/lookup", (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const result = lookupRedeemCode(code);
  if (!result) {
    res.status(404).json({ error: "未找到该码，请核对优惠券或客诉换货码" });
    return;
  }
  res.json({ lookup: result });
});

router.get("/redeem/recent", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  res.json({ items: listRecentRedemptions(limit) });
});

router.get("/dashboard", (req, res) => {
  const days = Number(req.query.days) || 7;
  res.json({
    analytics: getAnalyticsSummary(days),
    inventory: getInventoryStatus(),
  });
});

router.get("/insights", (req, res) => {
  const days = Number(req.query.days) || 7;
  res.json(getAdminInsights(days));
});

router.post("/recommendations/debug", (req, res) => {
  const parsed = parseRecommendDebugInput(req.body);
  if (typeof parsed === "string") {
    res.status(400).json({ error: parsed });
    return;
  }
  try {
    res.json(debugRecommend(parsed));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "调试失败",
    });
  }
});

router.get("/recommendations/store-context", (_req, res) => {
  res.json({
    ...getStoreRecommendContext(),
    tag_options: listFeaturedTagOptions(),
  });
});

router.put("/recommendations/featured-tags", (req, res) => {
  const { tags, note } = req.body ?? {};
  const validationError = validateFeaturedTagsInput(tags);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  if (note !== undefined && note !== null && typeof note !== "string") {
    res.status(400).json({ error: "note 必须是字符串" });
    return;
  }

  const result = setFeaturedTags({
    tags: tags as string[],
    note: typeof note === "string" ? note : null,
  });

  audit({
    action: "recommendation.featured_tags",
    target_type: "app_meta",
    target_id: "recommend_featured_tags",
    summary: `更新本周主推标签：${result.tags.join("、") || "（清空）"}`,
    detail: { tags: result.tags, note: result.note },
  });

  res.json({
    ...getStoreRecommendContext(),
    tag_options: listFeaturedTagOptions(),
  });
});

router.get("/members", (req, res) => {
  const limit = Number(req.query.limit) || 50;
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  res.json(getAdminMembersOverview(limit, query));
});

router.get("/purchases", (req, res) => {
  const days = Number(req.query.days) || 7;
  const limit = Number(req.query.limit) || 30;
  const offset = Number(req.query.offset) || 0;
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  const user_id = typeof req.query.user_id === "string" ? req.query.user_id : undefined;
  res.json(
    listAdminPurchases({
      days,
      query,
      user_id,
      limit,
      offset,
    })
  );
});

router.get("/members/:userId", (req, res) => {
  const detail = getAdminMemberDetail(req.params.userId);
  if (!detail) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  res.json(detail);
});

router.get("/members/:userId/habit-tags", (req, res) => {
  const userId = req.params.userId;
  const detail = getAdminMemberDetail(userId);
  if (!detail) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  const snapshot = getMemberHabitTags(userId);
  res.json(summarizeHabitTagsForDebug(snapshot));
});

router.post("/members/:userId/habit-tags/refresh", (req, res) => {
  const userId = req.params.userId;
  const detail = getAdminMemberDetail(userId);
  if (!detail) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  const snapshot = refreshMemberHabitTags(userId);
  res.json(summarizeHabitTagsForDebug(snapshot));
});

router.get("/members/:userId/purchases", (req, res) => {
  try {
    const limit = Number(req.query.limit) || 10;
    res.json({ purchases: getAdminMemberPurchases(req.params.userId, limit) });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : "未找到用户" });
  }
});

router.get("/meta", (_req, res) => {
  res.json({
    shelf_zones: listShelfZones(),
    next_product_id: generateNextProductId(),
    next_recipe_id: generateNextRecipeId(),
    csv_templates: CSV_TEMPLATES,
    image_upload: {
      product: getImageUploadMeta("product"),
      recipe: getImageUploadMeta("recipe"),
    },
  });
});

router.get("/products", (_req, res) => {
  res.json({ products: listAllProducts() });
});

router.get("/price-events", (req, res) => {
  const days = Math.min(Number(req.query.days) || 7, 90);
  const product_id =
    typeof req.query.product_id === "string" ? req.query.product_id : undefined;
  res.json({
    events: listPriceEvents({ days, product_id, limit: 100 }),
  });
});

router.post("/products", (req, res) => {
  const {
    product_id,
    product_name,
    shelf_zone,
    category,
    unit,
    price,
    list_price,
    is_on_sale,
  } = req.body ?? {};

  if (typeof product_name !== "string" || !product_name.trim()) {
    res.status(400).json({ error: "product_name 必填" });
    return;
  }
  if (typeof shelf_zone !== "string" || !shelf_zone.trim()) {
    res.status(400).json({ error: "shelf_zone 必填" });
    return;
  }

  try {
    const product = createProduct({
      product_id: typeof product_id === "string" ? product_id : undefined,
      product_name,
      shelf_zone,
      category: category ?? null,
      unit: unit ?? null,
      price: price !== undefined ? Number(price) : 0,
      list_price:
        list_price === undefined || list_price === null || list_price === ""
          ? null
          : Number(list_price),
      is_on_sale: Boolean(is_on_sale),
    });
    audit({
      action: "product.create",
      target_type: "product",
      target_id: product.product_id,
      summary: `创建商品 ${product.product_name}`,
      detail: { product_id: product.product_id, shelf_zone: product.shelf_zone },
    });
    res.status(201).json(product);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "创建失败" });
  }
});

router.get("/products/:productId/usage", (req, res) => {
  res.json({ recipes: getProductRecipeUsage(req.params.productId) });
});

router.delete("/products/:productId", (req, res) => {
  try {
    deleteProduct(req.params.productId);
    audit({
      action: "product.delete",
      target_type: "product",
      target_id: req.params.productId,
      summary: `删除商品 ${req.params.productId}`,
    });
    res.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "删除失败";
    const status = message.includes("不存在") ? 404 : 409;
    res.status(status).json({ error: message });
  }
});

router.post("/products/:productId/image", (req, res) => {
  const { image_base64, content_type } = req.body ?? {};
  if (typeof image_base64 !== "string" || !image_base64.trim()) {
    res.status(400).json({ error: "image_base64 必填" });
    return;
  }
  if (typeof content_type !== "string" || !content_type.trim()) {
    res.status(400).json({ error: "content_type 必填" });
    return;
  }

  try {
    const product = uploadProductImage(
      req.params.productId,
      image_base64,
      content_type.trim()
    );
    audit({
      action: "product.image_upload",
      target_type: "product",
      target_id: req.params.productId,
      summary: `上传商品图片 ${req.params.productId}`,
    });
    res.json({ image_url: product.image_url, product });
  } catch (err) {
    const message = err instanceof Error ? err.message : "上传失败";
    const status = message.includes("不存在") ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

router.patch("/products/:productId", (req, res) => {
  const {
    product_name,
    category,
    shelf_zone,
    price,
    list_price,
    is_on_sale,
  } = req.body ?? {};

  const patch: Parameters<typeof updateProduct>[1] = {};

  if (product_name !== undefined) {
    if (typeof product_name !== "string" || !product_name.trim()) {
      res.status(400).json({ error: "product_name 无效" });
      return;
    }
    patch.product_name = product_name;
  }

  if (category !== undefined) {
    patch.category = category === null || category === "" ? null : String(category);
  }

  if (shelf_zone !== undefined) {
    if (typeof shelf_zone !== "string" || !shelf_zone.trim()) {
      res.status(400).json({ error: "shelf_zone 无效" });
      return;
    }
    patch.shelf_zone = shelf_zone;
  }

  if (price !== undefined) {
    const value = Number(price);
    if (!Number.isFinite(value) || value < 0) {
      res.status(400).json({ error: "price 必须是非负数" });
      return;
    }
    patch.price = value;
  }

  if (list_price !== undefined) {
    if (list_price === null || list_price === "") {
      patch.list_price = null;
    } else {
      const value = Number(list_price);
      if (!Number.isFinite(value) || value < 0) {
        res.status(400).json({ error: "list_price 无效" });
        return;
      }
      patch.list_price = value;
    }
  }

  if (is_on_sale !== undefined) {
    if (typeof is_on_sale !== "boolean") {
      res.status(400).json({ error: "is_on_sale 必须是布尔值" });
      return;
    }
    patch.is_on_sale = is_on_sale;
  }

  if (Object.keys(patch).length === 0) {
    res.status(400).json({ error: "请提供至少一项要更新的字段" });
    return;
  }

  const product = updateProduct(req.params.productId, patch, {
    source: "admin_patch",
    silent: req.body?.silent === true,
    actor: "admin",
  });
  if (!product) {
    res.status(404).json({ error: `商品 ${req.params.productId} 不存在` });
    return;
  }

  audit({
    action: "product.update",
    target_type: "product",
    target_id: product.product_id,
    summary: `更新商品 ${product.product_name}`,
    detail: { fields: Object.keys(patch) },
  });

  res.json(product);
});

router.get("/recipes", (_req, res) => {
  res.json({ recipes: listRecipes() });
});

router.post("/recipes", (req, res) => {
  const {
    recipe_id,
    recipe_name,
    category_tags,
    base_servings,
    cooking_time_minutes,
    difficulty,
    health_tags,
    steps,
    ingredients,
  } = req.body ?? {};

  if (typeof recipe_name !== "string" || !recipe_name.trim()) {
    res.status(400).json({ error: "recipe_name 必填" });
    return;
  }

  try {
    const recipe = createRecipe({
      recipe_id: typeof recipe_id === "string" ? recipe_id : undefined,
      recipe_name,
      category_tags,
      base_servings: base_servings !== undefined ? Number(base_servings) : undefined,
      cooking_time_minutes:
        cooking_time_minutes === undefined || cooking_time_minutes === ""
          ? null
          : Number(cooking_time_minutes),
      difficulty,
      health_tags,
      steps,
      ingredients: Array.isArray(ingredients) ? ingredients : [],
    });
    audit({
      action: "recipe.create",
      target_type: "recipe",
      target_id: recipe.recipe_id,
      summary: `创建菜谱 ${recipe.recipe_name}`,
    });
    res.status(201).json(recipe);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "创建失败" });
  }
});

router.get("/recipes/:recipeId", (req, res) => {
  const recipe = getRecipeById(req.params.recipeId);
  if (!recipe) {
    res.status(404).json({ error: `菜谱 ${req.params.recipeId} 不存在` });
    return;
  }
  res.json(recipe);
});

router.patch("/recipes/:recipeId", (req, res) => {
  const {
    recipe_name,
    category_tags,
    base_servings,
    cooking_time_minutes,
    difficulty,
    health_tags,
    steps,
  } = req.body ?? {};

  const patch: Parameters<typeof updateRecipe>[1] = {};

  if (recipe_name !== undefined) {
    if (typeof recipe_name !== "string" || !recipe_name.trim()) {
      res.status(400).json({ error: "recipe_name 无效" });
      return;
    }
    patch.recipe_name = recipe_name;
  }

  if (category_tags !== undefined) {
    if (typeof category_tags !== "string" || !category_tags.trim()) {
      res.status(400).json({ error: "category_tags 无效" });
      return;
    }
    patch.category_tags = category_tags;
  }

  if (base_servings !== undefined) {
    const value = Number(base_servings);
    if (!Number.isInteger(value) || value < 1 || value > 20) {
      res.status(400).json({ error: "base_servings 必须是 1–20 的整数" });
      return;
    }
    patch.base_servings = value;
  }

  if (cooking_time_minutes !== undefined) {
    if (cooking_time_minutes === null || cooking_time_minutes === "") {
      patch.cooking_time_minutes = null;
    } else {
      const value = Number(cooking_time_minutes);
      if (!Number.isInteger(value) || value < 0) {
        res.status(400).json({ error: "cooking_time_minutes 无效" });
        return;
      }
      patch.cooking_time_minutes = value;
    }
  }

  if (difficulty !== undefined) {
    patch.difficulty =
      difficulty === null || difficulty === "" ? null : String(difficulty);
  }

  if (health_tags !== undefined) {
    if (typeof health_tags !== "string" || !health_tags.trim()) {
      res.status(400).json({ error: "health_tags 无效" });
      return;
    }
    patch.health_tags = health_tags;
  }

  if (steps !== undefined) {
    if (typeof steps !== "string" || !steps.trim()) {
      res.status(400).json({ error: "steps 无效" });
      return;
    }
    patch.steps = steps;
  }

  if (Object.keys(patch).length === 0) {
    res.status(400).json({ error: "请提供至少一项要更新的字段" });
    return;
  }

  const recipe = updateRecipe(req.params.recipeId, patch);
  if (!recipe) {
    res.status(404).json({ error: `菜谱 ${req.params.recipeId} 不存在` });
    return;
  }

  audit({
    action: "recipe.update",
    target_type: "recipe",
    target_id: recipe.recipe_id,
    summary: `更新菜谱 ${recipe.recipe_name}`,
    detail: { fields: Object.keys(patch) },
  });

  res.json(recipe);
});

router.put("/recipes/:recipeId/ingredients", (req, res) => {
  const ingredients = req.body?.ingredients;
  if (!Array.isArray(ingredients)) {
    res.status(400).json({ error: "ingredients 必须是数组" });
    return;
  }

  try {
    const recipe = replaceRecipeIngredients(
      req.params.recipeId,
      ingredients as RecipeIngredientInput[]
    );
    audit({
      action: "recipe.ingredients_update",
      target_type: "recipe",
      target_id: req.params.recipeId,
      summary: `更新菜谱食材 ${req.params.recipeId}`,
      detail: { ingredient_count: ingredients.length },
    });
    res.json(recipe);
  } catch (err) {
    const message = err instanceof Error ? err.message : "保存食材失败";
    const status = message.includes("不存在") ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

router.delete("/recipes/:recipeId", (req, res) => {
  try {
    deleteRecipe(req.params.recipeId);
    audit({
      action: "recipe.delete",
      target_type: "recipe",
      target_id: req.params.recipeId,
      summary: `删除菜谱 ${req.params.recipeId}`,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : "删除失败" });
  }
});

router.post("/recipes/:recipeId/image", (req, res) => {
  const { image_base64, content_type } = req.body ?? {};
  if (typeof image_base64 !== "string" || !image_base64.trim()) {
    res.status(400).json({ error: "image_base64 必填" });
    return;
  }
  if (typeof content_type !== "string" || !content_type.trim()) {
    res.status(400).json({ error: "content_type 必填" });
    return;
  }

  try {
    const recipe = uploadRecipeImage(
      req.params.recipeId,
      image_base64,
      content_type.trim()
    );
    audit({
      action: "recipe.image_upload",
      target_type: "recipe",
      target_id: req.params.recipeId,
      summary: `上传菜谱图片 ${req.params.recipeId}`,
    });
    res.json({ image_url: recipe.image_url, recipe });
  } catch (err) {
    const message = err instanceof Error ? err.message : "上传失败";
    const status = message.includes("不存在") ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

router.post("/import/products", (req, res) => {
  const csv = typeof req.body?.csv === "string" ? req.body.csv : "";
  if (!csv.trim()) {
    res.status(400).json({ error: "csv 内容不能为空" });
    return;
  }
  const upsert = req.body?.upsert !== false;
  const silent = req.body?.silent !== false;
  const result = importProductsFromCsv(csv, upsert, { silent });
  audit({
    action: "import.products",
    summary: `导入商品 CSV：新建 ${result.created}，更新 ${result.updated}，失败 ${result.failed}`,
    detail: {
      created: result.created,
      updated: result.updated,
      failed: result.failed,
      upsert,
    },
  });
  res.json(result);
});

router.post("/import/recipes", (req, res) => {
  const csv = typeof req.body?.csv === "string" ? req.body.csv : "";
  if (!csv.trim()) {
    res.status(400).json({ error: "csv 内容不能为空" });
    return;
  }
  const upsert = req.body?.upsert !== false;
  const result = importRecipesFromCsv(csv, upsert);
  audit({
    action: "import.recipes",
    summary: `导入菜谱 CSV：新建 ${result.created}，更新 ${result.updated}，失败 ${result.failed}`,
    detail: {
      created: result.created,
      updated: result.updated,
      failed: result.failed,
      upsert,
    },
  });
  res.json(result);
});

router.post("/import/recipe-ingredients", (req, res) => {
  const csv = typeof req.body?.csv === "string" ? req.body.csv : "";
  if (!csv.trim()) {
    res.status(400).json({ error: "csv 内容不能为空" });
    return;
  }
  const mode = req.body?.mode === "replace" ? "replace" : "upsert";
  const result = importRecipeIngredientsFromCsv(csv, mode);
  audit({
    action: "import.recipe_ingredients",
    summary: `导入菜谱食材 CSV：新建 ${result.created}，更新 ${result.updated}，失败 ${result.failed}`,
    detail: {
      created: result.created,
      updated: result.updated,
      failed: result.failed,
      mode,
    },
  });
  res.json(result);
});

router.post("/inventory/sync", (_req, res) => {
  const result = syncMockInventory();
  audit({
    action: "inventory.sync",
    summary: `同步模拟库存，特价 ${result.on_sale_count} 件`,
    detail: {
      on_sale_count: result.on_sale_count,
      price_events_recorded: result.price_events_recorded ?? null,
    },
  });
  res.json(result);
});

router.get("/inventory/status", (_req, res) => {
  res.json(getInventoryStatus());
});

router.get("/plaza/posts", (req, res) => {
  const raw = req.query.status;
  const status =
    raw === "hidden" ? "hidden" : raw === "published" ? "published" : undefined;
  res.json({ posts: listPlazaPostsForAdmin(status) });
});

router.post("/plaza/posts/:postId/hide", (req, res) => {
  try {
    hidePlazaPost(req.params.postId);
    audit({
      action: "plaza.post_hide",
      target_type: "plaza_post",
      target_id: req.params.postId,
      summary: `下架广场帖子 ${req.params.postId}`,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : "下架失败" });
  }
});

router.post("/plaza/posts/:postId/restore", (req, res) => {
  try {
    restorePlazaPost(req.params.postId);
    audit({
      action: "plaza.post_restore",
      target_type: "plaza_post",
      target_id: req.params.postId,
      summary: `恢复广场帖子 ${req.params.postId}`,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : "恢复失败" });
  }
});

router.post("/plaza/leaderboard/settle", (req, res) => {
  const raw = req.body?.type;
  const type =
    raw === "frugal" || raw === "filial" || raw === "chef" ? (raw as BadgeType) : null;
  if (!type) {
    res.status(400).json({ error: "type 须为 chef / frugal / filial" });
    return;
  }

  try {
    const result = settleLeaderboard(type);
    audit({
      action: "plaza.leaderboard_settle",
      summary: `结算广场榜单 ${type}`,
      detail: { type, ...result },
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "结算失败" });
  }
});

router.get("/coupons", (req, res) => {
  const status =
    req.query.status === "active" ||
    req.query.status === "used" ||
    req.query.status === "expired"
      ? req.query.status
      : undefined;
  const campaign_type =
    typeof req.query.campaign_type === "string" ? req.query.campaign_type : undefined;
  const query = typeof req.query.q === "string" ? req.query.q : undefined;
  const user_id = typeof req.query.user_id === "string" ? req.query.user_id : undefined;
  const limit = Number(req.query.limit) || 30;
  const offset = Number(req.query.offset) || 0;
  res.json(
    listAdminCoupons({
      status,
      campaign_type,
      query,
      user_id,
      limit,
      offset,
    })
  );
});

router.get("/coupons/lookup", (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const result = lookupAdminCoupon(code);
  if (!result) {
    res.status(404).json({ error: "券码不存在" });
    return;
  }
  res.json(result);
});

router.post("/coupons/issue", (req, res) => {
  const user_id = typeof req.body?.user_id === "string" ? req.body.user_id.trim() : "";
  const title = typeof req.body?.title === "string" ? req.body.title : "";
  const discount_yuan = Number(req.body?.discount_yuan);
  const min_spend_yuan = Number(req.body?.min_spend_yuan);
  const campaign_type =
    typeof req.body?.campaign_type === "string" ? req.body.campaign_type : undefined;
  const expires_days = Number(req.body?.expires_days);

  if (!user_id) {
    res.status(400).json({ error: "user_id 必填" });
    return;
  }

  try {
    const coupon = issueAdminCoupon({
      user_id,
      title,
      discount_yuan,
      min_spend_yuan,
      campaign_type,
      expires_days: Number.isFinite(expires_days) ? expires_days : undefined,
      issued_by: "admin",
    });
    audit({
      action: "coupon.issue",
      target_type: "coupon",
      target_id: coupon.coupon_id,
      summary: `发券给 ${user_id}：${coupon.title}`,
      detail: {
        user_id,
        discount_yuan: coupon.discount_yuan,
        code: coupon.code,
      },
    });
    res.status(201).json({ coupon });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "发券失败" });
  }
});

router.post("/coupons/:couponId/revoke", (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : null;
  try {
    const coupon = revokeAdminCoupon({
      coupon_id: req.params.couponId,
      revoked_by: "admin",
      reason,
    });
    audit({
      action: "coupon.revoke",
      target_type: "coupon",
      target_id: coupon.coupon_id,
      summary: `作废优惠券 ${coupon.code ?? coupon.coupon_id}`,
      detail: { reason },
    });
    res.json({ coupon });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "作废失败" });
  }
});

router.post("/coupons/redeem", async (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!code) {
    res.status(400).json({ error: "请提供券码" });
    return;
  }

  try {
    const result = await redeemMemberCoupon({
      code,
      redeemedBy: "admin",
      channel: "admin",
    });
    audit({
      action: "coupon.redeem",
      target_type: "coupon",
      target_id: result.coupon.coupon_id,
      summary: `核销优惠券 ${code}`,
      detail: { code, user_id: result.coupon.user_id },
    });
    res.json({ ok: true, coupon: result.coupon, redemption: result.redemption });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "核销失败" });
  }
});

router.get("/plaza/stats", (_req, res) => {
  res.json(getPlazaAdminStats());
});

router.get("/plaza/redemptions", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  res.json({ redemptions: listCouponRedemptions(limit) });
});

router.post("/plaza/seed-demo", (_req, res) => {
  try {
    const result = seedPlazaDemoContent();
    audit({
      action: "plaza.seed_demo",
      summary: result.skipped ? "广场示范内容已存在，跳过" : "导入广场示范内容",
      detail: {
        skipped: result.skipped,
        users: result.users,
        posts: result.posts,
      },
    });
    res.json({
      ok: true,
      skipped: result.skipped,
      users: result.users,
      posts: result.posts,
      already_had_demo: result.skipped,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "导入示范晒菜失败",
    });
  }
});

router.get("/complaints/pending-count", (_req, res) => {
  res.json({ count: countPendingComplaints() });
});

router.get("/complaints/redemptions", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  res.json({ redemptions: listComplaintRedemptions(limit) });
});

router.get("/complaints/redeem/lookup", (req, res) => {
  const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
  if (!code) {
    res.status(400).json({ error: "请提供换货码 code" });
    return;
  }
  const result = lookupComplaintCode(code);
  if (!result) {
    res.status(404).json({ error: "换货码不存在" });
    return;
  }
  res.json(result);
});

router.post("/complaints/redeem", (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!code) {
    res.status(400).json({ error: "请提供换货码 code" });
    return;
  }
  const note = typeof req.body?.note === "string" ? req.body.note : null;
  try {
    const result = redeemComplaintCode({
      code,
      redeemedBy: "admin",
      channel: "admin",
      note,
    });
    audit({
      action: "complaint.redeem",
      target_type: "complaint_code",
      target_id: code,
      summary: `核销客诉换货码 ${code}`,
      detail: { ticket_id: result.ticket?.ticket_id ?? null, note },
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "核销失败" });
  }
});

router.get("/complaints", (req, res) => {
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;
  const limit = Number(req.query.limit) || 50;
  res.json({
    tickets: listAdminComplaintTickets({
      status: status as ComplaintStatus | "pending" | undefined,
      limit,
    }),
  });
});

router.get("/complaints/:ticketId", (req, res) => {
  const ticket = getAdminComplaintTicket(req.params.ticketId);
  if (!ticket) {
    res.status(404).json({ error: "工单不存在" });
    return;
  }
  res.json({ ticket });
});

router.post("/complaints/:ticketId/approve", (req, res) => {
  const note = typeof req.body?.note === "string" ? req.body.note : null;
  try {
    const ticket = approveComplaintTicket({
      ticket_id: req.params.ticketId,
      approved_by: "admin",
      note,
    });
    audit({
      action: "complaint.approve",
      target_type: "complaint_ticket",
      target_id: ticket.ticket_id,
      summary: `批准客诉 ${ticket.ticket_id}（${ticket.product_name}）`,
      detail: { note },
    });
    res.json({ ticket });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "批准失败" });
  }
});

router.post("/complaints/:ticketId/reject", (req, res) => {
  const reason =
    typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason) {
    res.status(400).json({ error: "请填写驳回原因" });
    return;
  }
  try {
    const ticket = rejectComplaintTicket({
      ticket_id: req.params.ticketId,
      rejected_by: "admin",
      reason,
    });
    audit({
      action: "complaint.reject",
      target_type: "complaint_ticket",
      target_id: ticket.ticket_id,
      summary: `驳回客诉 ${ticket.ticket_id}`,
      detail: { reason },
    });
    res.json({ ticket });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "驳回失败" });
  }
});

router.post("/complaints/:ticketId/revoke-code", (req, res) => {
  const reason =
    typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason) {
    res.status(400).json({ error: "请填写作废原因" });
    return;
  }
  try {
    const ticket = revokeComplaintRedeemCode({
      ticket_id: req.params.ticketId,
      revoked_by: "admin",
      reason,
    });
    audit({
      action: "complaint.revoke_code",
      target_type: "complaint_ticket",
      target_id: ticket.ticket_id,
      summary: `作废客诉换货码 ${ticket.ticket_id}`,
      detail: { reason },
    });
    res.json({ ticket });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "作废失败" });
  }
});

router.get("/price-watches/stats", (_req, res) => {
  res.json(getPriceWatchAdminStats());
});

router.get("/price-insights", (req, res) => {
  const days = Math.min(Number(req.query.days) || 7, 90);
  res.json(getPriceInsights(days));
});

router.get("/agent-team/agents", (_req, res) => {
  res.json({ agents: ADMIN_AGENT_TEAM });
});

router.get("/agent-team/briefing", (_req, res) => {
  res.json(getAdminAgentBriefing());
});

router.get("/agent-team/context", (req, res) => {
  const entry_page =
    typeof req.query.entry_page === "string" ? req.query.entry_page : undefined;
  res.json(getAdminPageContext(entry_page));
});

router.post("/agent-team/chat", (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) {
    res.status(400).json({ error: "message 必填" });
    return;
  }
  if (message.length > 500) {
    res.status(400).json({ error: "消息过长（最多 500 字）" });
    return;
  }

  const entry_page =
    typeof req.body?.entry_page === "string" ? req.body.entry_page : undefined;
  const history = Array.isArray(req.body?.history)
    ? (req.body.history as { role: string; content: string }[])
        .filter(
          (item) =>
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string"
        )
        .slice(-8)
        .map((item) => ({
          role: item.role as "user" | "assistant",
          content: item.content.slice(0, 2000),
        }))
    : undefined;

  const reply = generateAdminAgentReply({ message, entry_page, history });
  audit({
    action: "agent_team.chat",
    target_type: "agent",
    target_id: reply.agent_id,
    summary: `AI 对话 · ${reply.agent_label}：${message.slice(0, 120)}${message.length > 120 ? "…" : ""}`,
    detail: {
      entry_page: entry_page ?? null,
      intent: reply.intent,
      message,
      reply_preview: reply.content.slice(0, 200),
      history_turns: history?.length ?? 0,
    },
  });
  res.json(reply);
});

router.get("/assistant/inbox/count", (_req, res) => {
  res.json({ count: countAdminAssistantInbox() });
});

router.get("/assistant/inbox", (req, res) => {
  const filter =
    req.query.filter === "human" || req.query.filter === "all"
      ? req.query.filter
      : "queue";
  const limit = Number(req.query.limit) || 50;
  res.json({ items: listAdminAssistantInbox({ filter, limit }) });
});

router.get("/assistant/sessions/:sessionId", (req, res) => {
  const view = getAdminChatSessionView(req.params.sessionId);
  if (!view) {
    res.status(404).json({ error: "会话不存在" });
    return;
  }
  res.json(view);
});

router.post("/assistant/sessions/:sessionId/reply", (req, res) => {
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (!content) {
    res.status(400).json({ error: "content 必填" });
    return;
  }
  if (content.length > 2000) {
    res.status(400).json({ error: "回复过长（最多 2000 字）" });
    return;
  }

  try {
    const message = appendAdminHumanReply({
      session_id: req.params.sessionId,
      admin_id: "admin",
      content,
    });
    audit({
      action: "assistant.human_reply",
      target_type: "chat_session",
      target_id: req.params.sessionId,
      summary: `人工回复会话 ${req.params.sessionId}`,
      detail: { message_id: message.message_id, length: content.length },
    });
    res.json({ message });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "回复失败",
    });
  }
});

export default router;
