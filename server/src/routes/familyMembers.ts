import { Router } from "express";
import { assertUserAccess } from "../middleware/auth.js";
import {
  claimFamilyProfileCoupon,
  getFamilyProfileStatus,
  replaceFamilyMembers,
  type FamilyMemberInput,
} from "../services/familyMembers.js";
import {
  FAMILY_MEMBER_AGE_GROUP_LABELS,
  FAMILY_MEMBER_AGE_GROUPS,
  FAMILY_MEMBER_RELATION_LABELS,
  FAMILY_MEMBER_RELATIONS,
  TASTE_PREFERENCE_OPTIONS,
} from "../constants/familyMembers.js";
import {
  CHRONIC_CONDITION_OPTIONS,
  DIETARY_GOAL_OPTIONS,
  DIETARY_RESTRICTION_OPTIONS,
  FOOD_ALLERGY_OPTIONS,
  NUTRITION_FOCUS_OPTIONS,
} from "../constants/memberHealthProfile.js";
import { HEALTH_TAG_OPTIONS } from "../constants/healthTags.js";

const router = Router();

router.get("/family-members/options", (_req, res) => {
  res.json({
    relations: FAMILY_MEMBER_RELATIONS.map((value) => ({
      value,
      label: FAMILY_MEMBER_RELATION_LABELS[value],
    })),
    age_groups: FAMILY_MEMBER_AGE_GROUPS.map((value) => ({
      value,
      label: FAMILY_MEMBER_AGE_GROUP_LABELS[value],
    })),
    health_tags: HEALTH_TAG_OPTIONS,
    taste_preferences: TASTE_PREFERENCE_OPTIONS,
    food_allergies: FOOD_ALLERGY_OPTIONS,
    chronic_conditions: CHRONIC_CONDITION_OPTIONS,
    dietary_restrictions: DIETARY_RESTRICTION_OPTIONS,
    dietary_goals: DIETARY_GOAL_OPTIONS,
    nutrition_focus: NUTRITION_FOCUS_OPTIONS,
  });
});

router.get("/:userId/family-members", (req, res) => {
  const status = getFamilyProfileStatus(req.params.userId);
  if (!status) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }
  res.json(status);
});

router.put("/:userId/family-members", (req, res) => {
  if (!assertUserAccess(req, res, req.params.userId)) {
    return;
  }

  const members = req.body?.members as FamilyMemberInput[] | undefined;
  if (!Array.isArray(members)) {
    res.status(400).json({ error: "members 必须是数组" });
    return;
  }

  try {
    const result = replaceFamilyMembers(req.params.userId, members);
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "保存失败",
    });
  }
});

router.post("/:userId/family-members/claim-coupon", (req, res) => {
  if (!assertUserAccess(req, res, req.params.userId)) {
    return;
  }

  try {
    const result = claimFamilyProfileCoupon(req.params.userId);
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "领取失败",
    });
  }
});

export default router;
