import { Router } from "express";
import {
  generateMealPlan,
  isMealPlanMode,
} from "../services/mealPlan.js";
import {
  getEffectiveHealthPreferences,
  getFamilyDietaryConstraintsForUser,
  getFamilyProfileStatus,
} from "../services/familyMembers.js";
import { validateHealthPreferences } from "../services/users.js";

const router = Router();

router.post("/generate", (req, res) => {
  const { mode, days, health_preferences, exclude_recipe_ids, user_id } = req.body ?? {};

  if (typeof mode !== "string" || !isMealPlanMode(mode)) {
    res.status(400).json({
      error: "mode 必填，且为 quick | healthy | family",
    });
    return;
  }

  if (days !== undefined && (typeof days !== "number" || !Number.isFinite(days))) {
    res.status(400).json({ error: "days 必须是有效数字" });
    return;
  }

  let preferences: string[] = [];
  if (health_preferences !== undefined) {
    const prefError = validateHealthPreferences(health_preferences);
    if (prefError) {
      res.status(400).json({ error: prefError });
      return;
    }
    preferences = health_preferences;
  } else if (typeof user_id === "string" && user_id.trim().length > 0) {
    preferences = getEffectiveHealthPreferences(user_id.trim());
  }

  const dietary_constraints =
    typeof user_id === "string" && user_id.trim().length > 0
      ? getFamilyDietaryConstraintsForUser(user_id.trim())
      : undefined;

  const profileStatus =
    typeof user_id === "string" && user_id.trim().length > 0
      ? getFamilyProfileStatus(user_id.trim())
      : null;

  if (exclude_recipe_ids !== undefined) {
    if (!Array.isArray(exclude_recipe_ids)) {
      res.status(400).json({ error: "exclude_recipe_ids 必须是字符串数组" });
      return;
    }
  }

  try {
    const result = generateMealPlan({
      mode,
      days,
      health_preferences: preferences,
      exclude_recipe_ids: exclude_recipe_ids,
      dietary_constraints,
      profile_complete: profileStatus?.profile_complete,
      user_id:
        typeof user_id === "string" && user_id.trim().length > 0
          ? user_id.trim()
          : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "生成失败",
    });
  }
});

export default router;
