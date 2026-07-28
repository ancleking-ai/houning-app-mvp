import { Router } from "express";
import { requirePosAuth, getPosCashierToken } from "../middleware/posAuth.js";
import { getPosMode } from "../services/posMember.js";
import {
  ingestPosTransaction,
  lookupPosTransactionMember,
} from "../services/posTransactions.js";
import { redeemMemberCoupon } from "../services/posCouponRedeem.js";
import {
  lookupComplaintCode,
  redeemComplaintCode,
} from "../services/complaintRedeem.js";

const router = Router();

router.get("/status", (_req, res) => {
  res.json({
    pos_mode: getPosMode(),
    cashier_configured: Boolean(getPosCashierToken()),
    pilot_store_id: process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001",
  });
});

router.post("/coupons/redeem", requirePosAuth, async (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!code) {
    res.status(400).json({ error: "请提供券码 code" });
    return;
  }

  const orderRaw = req.body?.order_amount;
  const order_amount =
    orderRaw != null && orderRaw !== "" ? Number(orderRaw) : null;

  const cashier =
    typeof req.body?.cashier === "string" && req.body.cashier.trim()
      ? req.body.cashier.trim()
      : "pos_cashier";

  try {
    const channel = getPosMode() === "live" ? "pos_live" : "pos_mock";
    const result = await redeemMemberCoupon({
      code,
      redeemedBy: cashier,
      channel,
      order_amount,
    });
    res.json({
      ok: true,
      coupon: result.coupon,
      redemption: result.redemption,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "核销失败" });
  }
});

router.get("/complaints/redeem/lookup", requirePosAuth, (req, res) => {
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

router.post("/complaints/redeem", requirePosAuth, (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!code) {
    res.status(400).json({ error: "请提供换货码 code" });
    return;
  }

  const cashier =
    typeof req.body?.cashier === "string" && req.body.cashier.trim()
      ? req.body.cashier.trim()
      : "pos_cashier";
  const note = typeof req.body?.note === "string" ? req.body.note : null;

  try {
    const channel = getPosMode() === "live" ? "pos_live" : "pos_mock";
    const result = redeemComplaintCode({
      code,
      redeemedBy: cashier,
      channel,
      note,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "核销失败" });
  }
});

router.post("/transactions", requirePosAuth, async (req, res) => {
  const {
    phone,
    member_card_no,
    pos_member_id,
    user_id,
    product_ids,
    receipt_no,
    store_id,
    limit,
  } = req.body ?? {};

  if (!Array.isArray(product_ids)) {
    res.status(400).json({ error: "product_ids 必须是字符串数组" });
    return;
  }

  try {
    const result = await ingestPosTransaction({
      phone: typeof phone === "string" ? phone : undefined,
      member_card_no: typeof member_card_no === "string" ? member_card_no : undefined,
      pos_member_id: typeof pos_member_id === "string" ? pos_member_id : undefined,
      user_id: typeof user_id === "string" ? user_id : undefined,
      product_ids,
      receipt_no: typeof receipt_no === "string" ? receipt_no : undefined,
      store_id: typeof store_id === "string" ? store_id : undefined,
      limit: limit != null ? Number(limit) : undefined,
    });
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "小票回传失败",
    });
  }
});

router.get("/transactions/lookup", requirePosAuth, (req, res) => {
  const phone = typeof req.query.phone === "string" ? req.query.phone : undefined;
  const member_card_no =
    typeof req.query.member_card_no === "string" ? req.query.member_card_no : undefined;
  const user_id = typeof req.query.user_id === "string" ? req.query.user_id : undefined;

  if (!phone && !member_card_no && !user_id) {
    res.status(400).json({ error: "请提供 phone、member_card_no 或 user_id" });
    return;
  }

  res.json(lookupPosTransactionMember({ phone, member_card_no, user_id }));
});

export default router;
