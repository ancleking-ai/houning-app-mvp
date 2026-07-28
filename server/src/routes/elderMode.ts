import { Router } from "express";
import { assertUserAccess } from "../middleware/auth.js";
import { ELDER_DEFAULT_STORE_NAME } from "../constants/elderMode.js";
import { getElderModeConfig } from "../services/elderModeConfig.js";
import {
  createElderAssistRequest,
  type ElderAssistSource,
} from "../services/elderAssistRequests.js";
import { evaluateElderOrderAnomaly, notifyFamilyAiPurchase } from "../services/elderFamilySync.js";
import {
  getCaregiverPolicy,
  getMergedPurchasePolicyForElder,
  upsertCaregiverPurchasePolicy,
} from "../services/caregiverPurchasePolicy.js";
import { getUserById } from "../services/users.js";
import { getHouseholdForUser } from "../services/households.js";

const router = Router();

const ASSIST_SOURCES = new Set<ElderAssistSource>([
  "help_dock",
  "checkout",
  "assistant",
  "phone",
]);

router.get("/config", (_req, res) => {
  const config = getElderModeConfig();
  res.json({
    store_id: config.store_id,
    store_name: ELDER_DEFAULT_STORE_NAME,
    store_phone: config.store_phone,
    payment_safety_hint: config.payment_safety_hint,
    excluded_categories: config.excluded_categories,
    anomaly_amount_yuan: config.anomaly_amount_yuan,
    updated_at: config.updated_at,
  });
});

router.post("/assist-request", (req, res) => {
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id.trim() : "";
  const source = req.body?.source as ElderAssistSource;
  const note = typeof req.body?.note === "string" ? req.body.note : undefined;

  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  if (!assertUserAccess(req, res, userId)) {
    return;
  }
  if (!ASSIST_SOURCES.has(source)) {
    res.status(400).json({ error: "source 无效" });
    return;
  }

  try {
    const request = createElderAssistRequest({
      user_id: userId,
      source,
      note,
    });
    res.status(201).json({ request });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "创建协助请求失败",
    });
  }
});

router.post("/anomaly-check", (req, res) => {
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id.trim() : "";
  const payable = Number(req.body?.payable);
  const productIds = Array.isArray(req.body?.product_ids)
    ? req.body.product_ids.filter((id: unknown): id is string => typeof id === "string")
    : [];

  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  if (!assertUserAccess(req, res, userId)) {
    return;
  }
  if (!Number.isFinite(payable) || payable < 0) {
    res.status(400).json({ error: "payable 无效" });
    return;
  }

  res.json(
    evaluateElderOrderAnomaly({
      user_id: userId,
      payable,
      product_ids: productIds,
    })
  );
});

router.post("/family-notify", (req, res) => {
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id.trim() : "";
  const source = req.body?.source as "assistant" | "checkout" | "anomaly";
  const productNames = Array.isArray(req.body?.product_names)
    ? req.body.product_names.filter((name: unknown): name is string => typeof name === "string")
    : [];
  const orderId =
    typeof req.body?.order_id === "string" ? req.body.order_id.trim() : undefined;
  const amount =
    req.body?.amount != null && Number.isFinite(Number(req.body.amount))
      ? Number(req.body.amount)
      : undefined;

  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  if (!assertUserAccess(req, res, userId)) {
    return;
  }
  if (!["assistant", "checkout", "anomaly"].includes(source)) {
    res.status(400).json({ error: "source 无效" });
    return;
  }
  if (productNames.length === 0) {
    res.status(400).json({ error: "product_names 不能为空" });
    return;
  }

  const notified = notifyFamilyAiPurchase({
    elder_user_id: userId,
    product_names: productNames,
    source,
    order_id: orderId,
    amount,
  });
  res.json({ notified });
});

router.get("/purchase-policy", (req, res) => {
  const elderUserId =
    typeof req.query.elder_user_id === "string" ? req.query.elder_user_id.trim() : "";
  const caregiverUserId =
    typeof req.query.caregiver_user_id === "string"
      ? req.query.caregiver_user_id.trim()
      : "";

  if (!elderUserId) {
    res.status(400).json({ error: "elder_user_id 不能为空" });
    return;
  }

  if (caregiverUserId) {
    if (!assertUserAccess(req, res, caregiverUserId)) {
      return;
    }
    res.json({
      policy: getCaregiverPolicy(caregiverUserId, elderUserId),
      merged: getMergedPurchasePolicyForElder(elderUserId),
    });
    return;
  }

  if (!assertUserAccess(req, res, elderUserId)) {
    return;
  }
  res.json({ policy: null, merged: getMergedPurchasePolicyForElder(elderUserId) });
});

router.put("/purchase-policy", (req, res) => {
  const caregiverUserId =
    typeof req.body?.caregiver_user_id === "string"
      ? req.body.caregiver_user_id.trim()
      : "";
  const elderUserId =
    typeof req.body?.elder_user_id === "string" ? req.body.elder_user_id.trim() : "";

  if (!caregiverUserId || !elderUserId) {
    res.status(400).json({ error: "caregiver_user_id 与 elder_user_id 必填" });
    return;
  }
  if (!assertUserAccess(req, res, caregiverUserId)) {
    return;
  }

  try {
    const policy = upsertCaregiverPurchasePolicy({
      caregiver_user_id: caregiverUserId,
      elder_user_id: elderUserId,
      blocked_categories: Array.isArray(req.body?.blocked_categories)
        ? req.body.blocked_categories.filter(
            (item: unknown): item is string => typeof item === "string"
          )
        : undefined,
      blocked_product_ids: Array.isArray(req.body?.blocked_product_ids)
        ? req.body.blocked_product_ids.filter(
            (item: unknown): item is string => typeof item === "string"
          )
        : undefined,
      notify_on_ai_order:
        req.body?.notify_on_ai_order !== undefined
          ? Boolean(req.body.notify_on_ai_order)
          : undefined,
    });
    res.json({ policy });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "保存失败",
    });
  }
});

router.get("/family-elders", (req, res) => {
  const caregiverUserId =
    typeof req.query.caregiver_user_id === "string"
      ? req.query.caregiver_user_id.trim()
      : "";
  if (!caregiverUserId) {
    res.status(400).json({ error: "caregiver_user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, caregiverUserId)) {
    return;
  }

  const household = getHouseholdForUser(caregiverUserId);
  if (!household) {
    res.json({ elders: [] });
    return;
  }
  if (household.my_role !== "caregiver" && household.my_role !== "owner") {
    res.json({ elders: [] });
    return;
  }

  const elders = household.members
    .filter((member) => member.user_id !== caregiverUserId)
    .map((member) => ({
      user_id: member.user_id,
      display_name: member.display_name,
      role: member.role,
      policy: getCaregiverPolicy(caregiverUserId, member.user_id),
    }));

  res.json({ elders });
});

export default router;
