import { Router } from "express";
import { assertUserAccess, requireAuth } from "../middleware/auth.js";
import {
  bindPosMember,
  getPosMode,
  listMockMembersForPilotStore,
  listPosPurchases,
} from "../services/posMember.js";
import { getLatestPosPostPurchase } from "../services/posTransactions.js";
import { listFrequentProductsForUser } from "../services/frequentProducts.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/pos/status", (_req, res) => {
  res.json({
    pos_mode: getPosMode(),
    pos_configured: getPosMode() === "live",
    pilot_store_id: process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001",
  });
});

router.get("/pos/demo-members", (_req, res) => {
  if (getPosMode() === "live") {
    res.status(404).json({ error: "生产环境不提供演示会员列表" });
    return;
  }

  res.json({
    members: listMockMembersForPilotStore().map((member) => ({
      phone: member.phone,
      member_card_no: member.member_card_no,
      member_name: member.member_name,
      tier: member.tier,
    })),
  });
});

router.post("/pos/bind", requireAuth, async (req, res) => {
  const { phone, member_card_no } = req.body ?? {};

  if (
    (phone === undefined || phone === "") &&
    (member_card_no === undefined || member_card_no === "")
  ) {
    res.status(400).json({ error: "请提供手机号或会员卡号" });
    return;
  }

  try {
    const result = await bindPosMember(req.authUserId!, {
      phone: typeof phone === "string" ? phone : undefined,
      member_card_no: typeof member_card_no === "string" ? member_card_no : undefined,
    });

    res.json({
      user: result.user,
      member: {
        member_name: result.member.member_name,
        member_card_no: result.member.member_card_no,
        tier: result.member.tier,
        points: result.member.points,
        store_id: result.member.store_id,
      },
      synced_purchases: result.synced_purchases,
      pos_mode: result.pos_mode,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "POS 会员绑定失败",
    });
  }
});

router.get("/pos/purchases", requireAuth, (req, res) => {
  const user = getUserById(req.authUserId!);
  if (!user) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }

  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const purchases = listPosPurchases(req.authUserId!, limit);

  res.json({
    pos_bound: Boolean(user.pos_member_id),
    pos_member_card_no: user.pos_member_card_no,
    pos_member_tier: user.pos_member_tier,
    pos_member_points: user.pos_member_points,
    pos_synced_at: user.pos_synced_at,
    purchases,
  });
});

router.get("/pos/post-purchase", requireAuth, (req, res) => {
  const result = getLatestPosPostPurchase(req.authUserId!);
  res.json(result);
});

router.get("/:userId/frequent-products", (req, res) => {
  const userId = req.params.userId?.trim();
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

  const result = listFrequentProductsForUser(userId);
  res.json(result);
});

export default router;
