import { Router } from "express";
import {
  createUser,
  getUserById,
  isLayoutPreference,
  listHealthTagOptions,
  patchUser,
  validateHealthPreferences,
} from "../services/users.js";
import { assertUserAccess } from "../middleware/auth.js";
import familyMembersRouter from "./familyMembers.js";

const router = Router();

router.use(familyMembersRouter);

router.get("/health-tags", (_req, res) => {
  res.json({ tags: listHealthTagOptions() });
});

router.post("/", (req, res) => {
  const familySize =
    req.body?.family_size !== undefined ? Number(req.body.family_size) : 2;

  if (!Number.isInteger(familySize) || familySize < 1 || familySize > 8) {
    res.status(400).json({ error: "family_size 必须是 1 到 8 之间的整数" });
    return;
  }

  const user = createUser(familySize);
  res.status(201).json(user);
});

router.get("/:userId", (req, res) => {
  const user = getUserById(req.params.userId);
  if (!user) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }
  res.json(user);
});

router.patch("/:userId", (req, res) => {
  if (!assertUserAccess(req, res, req.params.userId)) {
    return;
  }

  const { family_size, layout_preference, health_preferences, list_push_enabled, price_alert_enabled } =
    req.body ?? {};

  if (
    family_size === undefined &&
    layout_preference === undefined &&
    health_preferences === undefined &&
    list_push_enabled === undefined &&
    price_alert_enabled === undefined
  ) {
    res.status(400).json({
      error:
        "请提供 family_size、layout_preference、health_preferences、list_push_enabled 或 price_alert_enabled 至少一项",
    });
    return;
  }

  const patch: {
    family_size?: number;
    layout_preference?: "family" | "elder";
    health_preferences?: string[];
    list_push_enabled?: boolean;
    price_alert_enabled?: boolean;
  } = {};

  if (family_size !== undefined) {
    const size = Number(family_size);
    if (!Number.isInteger(size) || size < 1 || size > 8) {
      res.status(400).json({ error: "family_size 必须是 1 到 8 之间的整数" });
      return;
    }
    patch.family_size = size;
  }

  if (layout_preference !== undefined) {
    if (
      typeof layout_preference !== "string" ||
      !isLayoutPreference(layout_preference)
    ) {
      res.status(400).json({
        error: "layout_preference 必须是 family 或 elder",
      });
      return;
    }
    patch.layout_preference = layout_preference;
  }

  if (health_preferences !== undefined) {
    const validationError = validateHealthPreferences(health_preferences);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }
    patch.health_preferences = health_preferences;
  }

  if (list_push_enabled !== undefined) {
    if (typeof list_push_enabled !== "boolean") {
      res.status(400).json({ error: "list_push_enabled 必须是布尔值" });
      return;
    }
    patch.list_push_enabled = list_push_enabled;
  }

  if (price_alert_enabled !== undefined) {
    if (typeof price_alert_enabled !== "boolean") {
      res.status(400).json({ error: "price_alert_enabled 必须是布尔值" });
      return;
    }
    patch.price_alert_enabled = price_alert_enabled;
  }

  const user = patchUser(req.params.userId, patch);
  if (!user) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }

  res.json(user);
});

export default router;
