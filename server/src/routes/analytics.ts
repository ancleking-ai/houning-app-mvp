import { Router } from "express";
import { optionalAuth } from "../middleware/auth.js";
import {
  getAnalyticsSummary,
  recordAnalyticsEvents,
} from "../services/analytics.js";

const router = Router();

router.use(optionalAuth);

router.post("/events", (req, res) => {
  const body = req.body ?? {};
  const events = Array.isArray(body.events) ? body.events : [body];

  if (events.length === 0) {
    res.status(400).json({ error: "请提供至少一条事件" });
    return;
  }

  if (events.length > 50) {
    res.status(400).json({ error: "单次最多上报 50 条事件" });
    return;
  }

  const normalized = [];
  for (const raw of events) {
    if (typeof raw?.event_name !== "string" || !raw.event_name.trim()) {
      res.status(400).json({ error: "event_name 必须是有效字符串" });
      return;
    }
    normalized.push({
      user_id: req.authUserId ?? (typeof raw.user_id === "string" ? raw.user_id : null),
      session_id: typeof raw.session_id === "string" ? raw.session_id : null,
      event_name: raw.event_name.trim(),
      properties:
        raw.properties && typeof raw.properties === "object" && !Array.isArray(raw.properties)
          ? raw.properties
          : {},
      path: typeof raw.path === "string" ? raw.path : null,
    });
  }

  const recorded = recordAnalyticsEvents(normalized);
  res.status(201).json({ recorded });
});

router.get("/summary", (req, res) => {
  const days = Number(req.query.days) || 7;
  res.json(getAnalyticsSummary(days));
});

export default router;
