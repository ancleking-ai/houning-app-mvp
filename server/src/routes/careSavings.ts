import { Router } from "express";
import { assertUserAccess } from "../middleware/auth.js";
import {
  cancelCareGoal,
  createCareGoal,
  getCareSavingsOverview,
  redeemCareGoalToCart,
  type CareSavingsSourceType,
} from "../services/careSavings.js";
import { getCareLoopOverview } from "../services/careLoopOverview.js";
import { listCareSaverLeaderboard } from "../services/careBadges.js";
import { currentMonthKey } from "../services/plazaBadges.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/loop-overview", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }
  try {
    res.json(getCareLoopOverview(userId));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "加载失败",
    });
  }
});

router.get("/leaderboard", (req, res) => {
  const rawPeriod = typeof req.query.period === "string" ? req.query.period : "month";
  const periodKey =
    rawPeriod === "month" && typeof req.query.period_key === "string"
      ? req.query.period_key
      : currentMonthKey();
  const limitRaw = Number(req.query.limit ?? 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 10;

  try {
    const entries = listCareSaverLeaderboard(periodKey, limit).map((entry, index) => ({
      user_id: entry.user_id,
      display_name: entry.display_name,
      score: entry.total_yuan,
      rank: index + 1,
    }));
    res.json({
      meta: { period: "month", period_key: periodKey },
      entries,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "加载失败",
    });
  }
});

router.get("/overview", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }
  try {
    res.json(getCareSavingsOverview(userId));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "加载失败",
    });
  }
});

router.post("/goals", (req, res) => {
  const {
    user_id,
    template_id,
    beneficiary_label,
    retroactive_source_type,
    retroactive_source_ref,
  } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  if (typeof template_id !== "string" || !template_id) {
    res.status(400).json({ error: "template_id 不能为空" });
    return;
  }

  let retroactiveSource: { source_type: CareSavingsSourceType; source_ref: string } | undefined;
  if (retroactive_source_type || retroactive_source_ref) {
    if (
      (retroactive_source_type !== "delivery_order" &&
        retroactive_source_type !== "pos_purchase") ||
      typeof retroactive_source_ref !== "string" ||
      !retroactive_source_ref
    ) {
      res.status(400).json({ error: "retroactive_source 无效" });
      return;
    }
    retroactiveSource = {
      source_type: retroactive_source_type,
      source_ref: retroactive_source_ref,
    };
  }

  try {
    res.json(
      createCareGoal({
        userId: user_id,
        templateId: template_id,
        beneficiaryLabel:
          typeof beneficiary_label === "string" ? beneficiary_label : undefined,
        retroactiveSource,
      })
    );
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "创建失败",
    });
  }
});

router.post("/goals/:goalId/cancel", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  try {
    cancelCareGoal(user_id, req.params.goalId);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "取消失败",
    });
  }
});

router.post("/goals/:goalId/redeem", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  try {
    res.json(redeemCareGoalToCart(user_id, req.params.goalId));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "换购失败",
    });
  }
});

export default router;
