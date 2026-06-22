import { Router } from "express";
import { revokeSession } from "../services/authSessions.js";
import { getWechatMode, loginWithWechat } from "../services/wechatAuth.js";
import { requireAuth } from "../middleware/auth.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.get("/status", (_req, res) => {
  res.json({
    wechat_mode: getWechatMode(),
    wechat_configured: getWechatMode() === "live",
  });
});

router.post("/wechat/login", async (req, res) => {
  const { code, merge_user_id, nickname, avatar_url } = req.body ?? {};

  if (typeof code !== "string" || !code.trim()) {
    res.status(400).json({ error: "请提供微信登录 code" });
    return;
  }

  if (merge_user_id !== undefined && typeof merge_user_id !== "string") {
    res.status(400).json({ error: "merge_user_id 必须是字符串" });
    return;
  }

  try {
    const result = await loginWithWechat({
      code: code.trim(),
      merge_user_id: merge_user_id?.trim(),
      nickname: typeof nickname === "string" ? nickname : undefined,
      avatar_url: typeof avatar_url === "string" ? avatar_url : undefined,
    });

    res.json({
      user: result.user,
      session_token: result.session.session_token,
      expires_at: result.session.expires_at,
      merged: result.merged,
      wechat_mode: result.wechat_mode,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : "微信登录失败",
    });
  }
});

router.get("/me", requireAuth, (req, res) => {
  const user = getUserById(req.authUserId!);
  if (!user) {
    res.status(404).json({ error: "用户不存在" });
    return;
  }
  res.json(user);
});

router.post("/logout", requireAuth, (req, res) => {
  if (req.sessionToken) {
    revokeSession(req.sessionToken);
  }
  res.json({ ok: true });
});

export default router;
