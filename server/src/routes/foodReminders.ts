import { Router } from "express";
import {
  getLatestFoodReminderBatch,
  listDueReplenishReminders,
  listFoodReminders,
  processDueFoodReminders,
} from "../services/foodReminders.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }

  const batchId =
    typeof req.query.batch_id === "string" ? req.query.batch_id : undefined;
  res.json({ reminders: listFoodReminders(userId, { batchId }) });
});

router.get("/replenish", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  res.json({ reminders: listDueReplenishReminders(userId) });
});

router.get("/latest", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }

  res.json(getLatestFoodReminderBatch(userId));
});

router.post("/process-due", (_req, res) => {
  const sent = processDueFoodReminders();
  res.json({ sent });
});

export default router;
