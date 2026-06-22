import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getUserById } from "../services/users.js";
import {
  cancelPriceWatch,
  createPriceWatch,
  getPriceWatch,
  isWatchType,
  listPriceWatches,
} from "../services/priceWatches.js";
import { getProductById, searchProducts } from "../services/products.js";

const router = Router();

function requireWechat(req: Parameters<typeof requireAuth>[0], res: Parameters<typeof requireAuth>[1], next: Parameters<typeof requireAuth>[2]): void {
  requireAuth(req, res, () => {
    if (res.headersSent) return;
    const user = getUserById(req.authUserId!);
    if (!user || user.auth_provider !== "wechat") {
      res.status(403).json({ error: "ASSISTANT_WECHAT_REQUIRED", message: "请先微信登录" });
      return;
    }
    next();
  });
}

router.use(requireWechat);

router.get("/", (req, res) => {
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;
  if (
    status &&
    status !== "active" &&
    status !== "triggered" &&
    status !== "expired" &&
    status !== "cancelled"
  ) {
    res.status(400).json({ error: "status 无效" });
    return;
  }
  res.json({
    watches: listPriceWatches(
      req.authUserId!,
      status as "active" | "triggered" | "expired" | "cancelled" | undefined
    ),
  });
});

router.post("/", (req, res) => {
  const { product_id, watch_type, target_price, chat_session_id, expires_in_days } =
    req.body ?? {};

  if (typeof product_id !== "string" || !product_id.trim()) {
    res.status(400).json({ error: "product_id 必填" });
    return;
  }
  if (typeof watch_type !== "string" || !isWatchType(watch_type)) {
    res.status(400).json({ error: "watch_type 无效" });
    return;
  }

  try {
    const watch = createPriceWatch({
      user_id: req.authUserId!,
      product_id: product_id.trim(),
      watch_type,
      target_price: target_price != null ? Number(target_price) : null,
      chat_session_id: typeof chat_session_id === "string" ? chat_session_id : null,
      expires_in_days:
        expires_in_days != null ? Number(expires_in_days) : undefined,
    });
    res.status(201).json({ watch });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "创建失败" });
  }
});

router.get("/search", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!q) {
    res.status(400).json({ error: "q 必填" });
    return;
  }
  const products = searchProducts(q).slice(0, 8).map((p) => ({
    product_id: p.product_id,
    product_name: p.product_name,
    price: p.price,
    is_on_sale: p.is_on_sale,
  }));
  res.json({ products });
});

router.get("/:watchId", (req, res) => {
  const watch = getPriceWatch(req.params.watchId, req.authUserId!);
  if (!watch) {
    res.status(404).json({ error: "监控不存在" });
    return;
  }
  res.json({ watch });
});

router.post("/:watchId/cancel", (req, res) => {
  try {
    const watch = cancelPriceWatch(req.params.watchId, req.authUserId!);
    res.json({ watch });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "取消失败" });
  }
});

export default router;
