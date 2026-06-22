import { Router } from "express";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notifications.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  const limitRaw = req.query.limit;
  const limit =
    typeof limitRaw === "string" && Number.isFinite(Number(limitRaw))
      ? Math.min(Math.max(Number(limitRaw), 1), 100)
      : 30;

  res.json({
    notifications: listNotifications(userId, limit),
    unread_count: getUnreadCount(userId),
  });
});

router.get("/unread-count", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  res.json({ unread_count: getUnreadCount(userId) });
});

router.post("/:notificationId/read", (req, res) => {
  const { notificationId } = req.params;
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }

  const updated = markNotificationRead(userId, notificationId);
  if (!updated) {
    res.status(404).json({ error: "通知不存在" });
    return;
  }

  res.json(updated);
});

router.post("/read-all", (req, res) => {
  const userId = typeof req.body?.user_id === "string" ? req.body.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  const updated = markAllNotificationsRead(userId);
  res.json({ updated, unread_count: 0 });
});

export default router;
