import { Router } from "express";
import {
  createHousehold,
  getHouseholdForUser,
  joinHousehold,
  leaveHousehold,
  type HouseholdRole,
} from "../services/households.js";
import { getUserById, updateUserFamilySize } from "../services/users.js";
import { canManageMember } from "../services/households.js";
import { notifyFamilySizeUpdated } from "../services/listPush.js";

const router = Router();

function parseRole(value: unknown): HouseholdRole {
  if (value === "member" || value === "caregiver") {
    return value;
  }
  return "member";
}

router.get("/mine", (req, res) => {
  const userId = typeof req.query.user_id === "string" ? req.query.user_id : "";
  if (!userId) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }

  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }

  const detail = getHouseholdForUser(userId);
  if (!detail) {
    res.json({ household: null });
    return;
  }

  res.json(detail);
});

router.post("/", (req, res) => {
  const { user_id, name, display_name } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (!getUserById(user_id)) {
    res.status(404).json({ error: `用户 ${user_id} 不存在` });
    return;
  }

  try {
    const detail = createHousehold(
      user_id,
      typeof name === "string" && name.trim() ? name.trim() : "我的家庭",
      typeof display_name === "string" && display_name.trim() ? display_name.trim() : "我"
    );
    res.status(201).json(detail);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "创建家庭组失败",
    });
  }
});

router.post("/join", (req, res) => {
  const { user_id, invite_code, display_name, role } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }
  if (typeof invite_code !== "string" || !invite_code.trim()) {
    res.status(400).json({ error: "invite_code 不能为空" });
    return;
  }
  if (typeof display_name !== "string" || !display_name.trim()) {
    res.status(400).json({ error: "display_name 不能为空（如：爸爸、儿子）" });
    return;
  }
  if (!getUserById(user_id)) {
    res.status(404).json({ error: `用户 ${user_id} 不存在` });
    return;
  }

  try {
    const detail = joinHousehold(
      user_id,
      invite_code.trim(),
      display_name.trim(),
      parseRole(role)
    );
    res.status(201).json(detail);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "加入家庭组失败",
    });
  }
});

router.post("/leave", (req, res) => {
  const { user_id } = req.body ?? {};
  if (typeof user_id !== "string" || !user_id) {
    res.status(400).json({ error: "user_id 不能为空" });
    return;
  }

  try {
    leaveHousehold(user_id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : "退出家庭组失败",
    });
  }
});

router.patch("/members/:targetUserId/family-size", (req, res) => {
  const { targetUserId } = req.params;
  const { actor_user_id, family_size } = req.body ?? {};

  if (typeof actor_user_id !== "string" || !actor_user_id) {
    res.status(400).json({ error: "actor_user_id 不能为空" });
    return;
  }

  const size = Number(family_size);
  if (!Number.isInteger(size) || size < 1 || size > 8) {
    res.status(400).json({ error: "family_size 必须是 1 到 8 之间的整数" });
    return;
  }

  if (!canManageMember(actor_user_id, targetUserId)) {
    res.status(403).json({ error: "无权修改该成员的家庭人数" });
    return;
  }

  const updated = updateUserFamilySize(targetUserId, size);
  if (!updated) {
    res.status(404).json({ error: `用户 ${targetUserId} 不存在` });
    return;
  }

  notifyFamilySizeUpdated(actor_user_id, targetUserId, size);

  res.json(updated);
});

export default router;
