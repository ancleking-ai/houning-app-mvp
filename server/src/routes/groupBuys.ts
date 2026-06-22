import { Router } from "express";
import {
  createGroupBuy,
  getGroupBuy,
  joinGroupBuy,
  listActiveGroupBuysForProduct,
  listMyActiveGroupBuys,
} from "../services/groupBuys.js";
import { listGroupBuyProductIds } from "../constants/groupBuyOffers.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/offers", (_req, res) => {
  res.json({ product_ids: listGroupBuyProductIds() });
});

router.get("/mine", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  res.json({ group_buys: listMyActiveGroupBuys(userId) });
});

router.get("/product/:productId/active", (req, res) => {
  const { productId } = req.params;
  res.json({ group_buys: listActiveGroupBuysForProduct(productId) });
});

router.get("/:groupBuyId", (req, res) => {
  const detail = getGroupBuy(req.params.groupBuyId);
  if (!detail) {
    res.status(404).json({ error: "拼单不存在" });
    return;
  }
  res.json(detail);
});

router.post("/", (req, res) => {
  const { user_id, product_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (typeof product_id !== "string" || !product_id) {
    res.status(400).json({ error: "product_id 不能为空" });
    return;
  }
  try {
    res.status(201).json(createGroupBuy(user_id, product_id));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "发起拼单失败",
    });
  }
});

router.post("/:groupBuyId/join", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  try {
    res.json(joinGroupBuy(req.params.groupBuyId, user_id));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "参与拼单失败",
    });
  }
});

export default router;
