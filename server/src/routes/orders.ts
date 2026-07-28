import { Router } from "express";
import { assertUserAccess } from "../middleware/auth.js";
import {
  checkoutDeliveryOrder,
  getDeliveryConfig,
  getDeliveryOrder,
  getLatestPaidDeliveryOrder,
  getLatestPersistedClosingNote,
} from "../services/deliveryOrders.js";
import {
  getMemberDeliveryOrder,
  getMemberPosOrder,
  listMemberOrders,
} from "../services/memberOrders.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/config", (_req, res) => {
  res.json(getDeliveryConfig());
});

router.get("/latest", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  const order = getLatestPaidDeliveryOrder(userId);
  res.json({ order });
});

router.get("/closing-note/latest", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }
  if (!assertUserAccess(req, res, userId)) {
    return;
  }

  const record = getLatestPersistedClosingNote(userId);
  res.json({ record });
});

router.get("/history", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }
  if (!assertUserAccess(req, res, userId)) {
    return;
  }

  const limit = Number(req.query.limit) || 20;
  res.json({ orders: listMemberOrders(userId, limit) });
});

router.get("/pos/:purchaseId", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, userId)) {
    return;
  }

  const order = getMemberPosOrder(userId, req.params.purchaseId);
  if (!order) {
    res.status(404).json({ error: "订单不存在" });
    return;
  }
  res.json({ order });
});

router.get("/:orderId", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (userId && !assertUserAccess(req, res, userId)) {
    return;
  }

  const order = userId
    ? getMemberDeliveryOrder(userId, req.params.orderId)
    : getDeliveryOrder(req.params.orderId);
  if (!order) {
    res.status(404).json({ error: "订单不存在" });
    return;
  }
  res.json({ order });
});

router.post("/checkout", async (req, res) => {
  const {
    user_id,
    contact_name,
    contact_phone,
    delivery_address,
    delivery_slot,
    save_profile,
    limit,
  } = req.body ?? {};

  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }

  try {
    const result = await checkoutDeliveryOrder({
      user_id,
      contact_name: typeof contact_name === "string" ? contact_name : "",
      contact_phone: typeof contact_phone === "string" ? contact_phone : "",
      delivery_address: typeof delivery_address === "string" ? delivery_address : "",
      delivery_slot: typeof delivery_slot === "string" ? delivery_slot : "",
      save_profile: save_profile !== false,
      limit: limit ? Number(limit) : undefined,
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "下单失败",
    });
  }
});

export default router;
