import { Router } from "express";
import { assertUserAccess } from "../middleware/auth.js";
import {
  claimCashRewardTask,
  getCashRewardStatus,
  performDailyCheckin,
  performShareHelp,
  withdrawCashReward,
} from "../services/cashRewards.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/status", (req, res) => {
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
    res.json(getCashRewardStatus(userId));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "加载失败",
    });
  }
});

router.post("/checkin", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  try {
    res.json(performDailyCheckin(user_id));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "签到失败",
    });
  }
});

router.post("/tasks/:taskId/claim", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  try {
    res.json(claimCashRewardTask(user_id, req.params.taskId));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "领取失败",
    });
  }
});

router.post("/withdraw", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  try {
    res.json(withdrawCashReward(user_id));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "兑换失败",
    });
  }
});

router.post("/share/help", (req, res) => {
  const { user_id, share_ref } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (typeof share_ref !== "string" || !share_ref.trim()) {
    res.status(400).json({ error: "share_ref 不能为空" });
    return;
  }
  if (!assertUserAccess(req, res, user_id)) {
    return;
  }
  try {
    res.json(performShareHelp(user_id, share_ref.trim()));
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "助力失败",
    });
  }
});

export default router;
